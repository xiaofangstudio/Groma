import fs from 'node:fs';

const port = process.env.CDP_PORT || '9264';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = targets.find((t) => t.type === 'page' && /tauri|127\.0\.0\.1|localhost/.test(t.url)) ?? targets.find((t) => t.type === 'page');
  if (!page) throw new Error('没有 Groma 页面');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let seq = 0;
  const pending = new Map();
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (!msg.id) return;
    const slot = pending.get(msg.id);
    if (!slot) return;
    pending.delete(msg.id);
    msg.error ? slot.reject(new Error(msg.error.message)) : slot.resolve(msg.result);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    return res.result?.value;
  };
  const shot = async (path) => {
    const result = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    fs.writeFileSync(path, Buffer.from(result.data, 'base64'));
  };
  const setField = async (labelText, value) => evaluate(`(() => {
    const label = [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === ${JSON.stringify(labelText)});
    const input = label?.querySelector('.field-input');
    if (!input) return false;
    input.focus();
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, ${JSON.stringify(String(value))});
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.blur();
    return true;
  })()`);
  const state = () => evaluate(`(() => {
    const val = (label) => [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === label)?.querySelector('.field-input')?.value ?? null;
    return {
      selected: [...document.querySelectorAll('.layer-row.is-selected .layer-name')].map((el) => el.textContent.trim()),
      selectedRows: document.querySelectorAll('.layer-row.is-selected').length,
      type: document.querySelector('.inspector-sel .type-chip')?.textContent.trim() ?? null,
      rotation: val('旋转'),
      w: val('W'),
      h: val('H'),
    };
  })()`);
  const shapeBox = () => evaluate(`(() => {
    const canvas = document.querySelector('canvas.canvas');
    const c = canvas.getContext('2d');
    const { width, height } = canvas;
    const data = c.getImageData(0, 0, width, height).data;
    let minX = width, maxX = -1, minY = height, maxY = -1;
    for (let y = 0; y < height; y += 2) for (let x = 0; x < width; x += 2) {
      const i = (y * width + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (r === 217 && g === 217 && b === 217) {
        if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
    if (maxX < 0) return null;
    const sx = canvas.getBoundingClientRect().width / width;
    return {
      left: minX,
      top: minY,
      width: (maxX - minX) * sx,
      height: (maxY - minY) * sx,
    };
  })()`);

  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(900);
  await evaluate(`(() => {
    const frame = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '旋转演示');
    if (frame && frame.querySelector('.layer-caret')) frame.querySelector('.layer-caret').click();
  })()`);
  await sleep(250);
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '椭圆 1');
    row?.querySelector('.layer-name')?.click();
  })()`);
  await sleep(500);
  const before = await state();
  if (before.selectedRows !== 1 || before.type !== '椭圆') throw new Error(`椭圆未选中：${JSON.stringify(before)}`);
  if (before.rotation !== '0') throw new Error(`初始旋转应为 0：${before.rotation}`);
  const boxBefore = await shapeBox();
  if (!boxBefore) throw new Error('画布上找不到椭圆');
  await shot('shots/shape-rotate-before.png');

  const changed = await setField('旋转', 30);
  if (!changed) throw new Error('找不到旋转输入框');
  await sleep(450);
  const after = await state();
  if (after.rotation !== '30') throw new Error(`旋转未提交：${after.rotation}`);
  const boxAfter = await shapeBox();
  if (!boxAfter) throw new Error('旋转后画布上找不到椭圆');
  if (Math.abs(boxAfter.height - boxBefore.height) < 3) {
    throw new Error(`椭圆本体没有随旋转改变包围盒：${JSON.stringify({ before: boxBefore, after: boxAfter })}`);
  }
  await shot('shots/shape-rotate-after.png');

  console.log('ROTATE', JSON.stringify({ before, after, boxBefore, boxAfter }));
  ws.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

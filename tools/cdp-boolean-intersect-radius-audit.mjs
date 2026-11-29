import fs from 'node:fs';

const port = process.env.CDP_PORT || '9254';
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
      w: val('W'), h: val('H'), radius: val('圆角'),
      bar: document.querySelector('.boolean-bar')?.textContent.trim() ?? null,
      barActive: document.querySelector('.boolean-bar-item.is-active')?.textContent.trim() ?? null,
      rightActive: document.querySelector('.boolean-op-btn.is-active')?.textContent.trim() ?? null,
    };
  })()`);
  const corner = () => evaluate(`(() => {
    const canvas = document.querySelector('canvas.canvas');
    const c = canvas.getContext('2d');
    const { width, height } = canvas;
    const data = c.getImageData(0, 0, width, height).data;
    let minX = width, maxX = -1, minY = height, maxY = -1;
    for (let y = 0; y < height; y += 2) for (let x = 0; x < width; x += 2) {
      const i = (y * width + x) * 4;
      if (data[i] > 185 && data[i + 1] < 115 && data[i + 2] < 115 && data[i + 3] > 200) {
        if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
    if (maxX < 0) return null;
    const at = (x, y) => {
      const i = (Math.round(y) * width + Math.round(x)) * 4;
      return data[i] > 185 && data[i + 1] < 115 && data[i + 2] < 115 && data[i + 3] > 200;
    };
    const sx = canvas.getBoundingClientRect().width / width;
    return {
      left: minX, top: minY,
      width: (maxX - minX) * sx,
      height: (maxY - minY) * sx,
      cornerFilled: at(minX + 4, minY + 4),
      unit: (maxX - minX) * sx / 220,
    };
  })()`);

  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(900);
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '交集演示');
    row?.querySelector('.layer-caret')?.click();
  })()`);
  await sleep(300);
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '红块');
    row?.querySelector('.layer-name')?.click();
  })()`);
  await sleep(180);
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '蓝块');
    row?.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
  })()`);
  await sleep(400);
  const before = await state();
  if (before.selectedRows !== 2) throw new Error(`多选失败：${JSON.stringify(before)}`);
  if (!before.bar?.includes('交集')) throw new Error('底部布尔条没有交集');

  await evaluate(`(() => {
    const btn = [...document.querySelectorAll('.boolean-bar-item')].find((el) => el.textContent.trim() === '交集');
    btn?.click();
  })()`);
  await sleep(700);
  const created = await state();
  if (created.selectedRows !== 1 || created.type !== '布尔组') throw new Error(`交集组没有生成：${JSON.stringify(created)}`);
  if (created.barActive !== '交集') throw new Error(`布尔条未激活交集：${created.barActive}`);
  if (created.radius !== '0') throw new Error(`新组圆角应为 0：${created.radius}`);

  const sharp = await corner();
  if (!sharp) throw new Error('画布上找不到交集结果');
  // 两个源矩形都带 30 圆角；若源圆角被带进交集，结果左上角会是空的。
  if (!sharp.cornerFilled) throw new Error(`源矩形圆角仍被带进交集，左上角为空：${JSON.stringify(sharp)}`);
  if (Math.abs(sharp.width - 220 * sharp.unit) > 14) throw new Error(`交集宽度不对：${sharp.width} vs 220×${sharp.unit}`);
  await shot('shots/boolean-intersect-sharp.png');

  await setField('圆角', 40);
  await sleep(450);
  const rounded = await state();
  if (rounded.radius !== '40') throw new Error(`交集整体圆角未生效：${rounded.radius}`);
  const roundCorner = await corner();
  if (roundCorner.cornerFilled) throw new Error(`交集整体圆角 40 后左上角仍有颜色：${JSON.stringify(roundCorner)}`);
  await shot('shots/boolean-intersect-rounded.png');

  console.log('SHARP', JSON.stringify({ state: created, corner: sharp }));
  console.log('ROUNDED', JSON.stringify({ state: rounded, corner: roundCorner }));
  ws.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

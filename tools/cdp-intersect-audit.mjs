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
  const state = () => evaluate(`(() => {
    const val = (label) => [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === label)?.querySelector('.field-input')?.value ?? null;
    return {
      selected: [...document.querySelectorAll('.layer-row.is-selected .layer-name')].map((el) => el.textContent.trim()),
      selectedRows: document.querySelectorAll('.layer-row.is-selected').length,
      type: document.querySelector('.inspector-sel .type-chip')?.textContent.trim() ?? null,
      w: val('W'), h: val('H'),
      barActive: document.querySelector('.boolean-bar-item.is-active')?.textContent.trim() ?? null,
    };
  })()`);
  // 灰色形状（#8E8E8E）在画布上的像素包围盒；白色画板与米色底都远亮于 142。
  const greyBox = () => evaluate(`(() => {
    const canvas = document.querySelector('canvas.canvas');
    const c = canvas.getContext('2d');
    const { width, height } = canvas;
    const data = c.getImageData(0, 0, width, height).data;
    let minX = width, maxX = -1, minY = height, maxY = -1, count = 0;
    for (let y = 0; y < height; y += 2) for (let x = 0; x < width; x += 2) {
      const i = (y * width + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (Math.abs(r - 142) < 26 && Math.abs(g - 142) < 26 && Math.abs(b - 142) < 26 && data[i + 3] > 200) {
        count += 1;
        if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
    if (maxX < 0) return null;
    const sx = canvas.getBoundingClientRect().width / width;
    return { count, left: Math.round(minX * sx), top: Math.round(minY * sx), w: Math.round((maxX - minX) * sx), h: Math.round((maxY - minY) * sx) };
  })()`);

  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(900);
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '交集板');
    row?.querySelector('.layer-caret')?.click();
  })()`);
  await sleep(300);
  const beforeBox = await greyBox();
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '竖椭圆');
    row?.querySelector('.layer-name')?.click();
  })()`);
  await sleep(160);
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '横椭圆');
    row?.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
  })()`);
  await sleep(380);
  const before = await state();
  if (before.selectedRows !== 2) throw new Error(`多选失败：${JSON.stringify(before)}`);
  await shot('shots/intersect-before.png');

  await evaluate(`(() => {
    const btn = [...document.querySelectorAll('.boolean-bar-item')].find((el) => el.textContent.trim() === '交集');
    btn?.click();
  })()`);
  await sleep(700);
  const after = await state();
  const afterBox = await greyBox();
  await shot('shots/intersect-after.png');
  console.log('BEFORE', JSON.stringify({ state: before, box: beforeBox }));
  console.log('AFTER', JSON.stringify({ state: after, box: afterBox }));
  if (!afterBox) throw new Error('画布上找不到交集结果');
  // 两个同尺寸椭圆（第二个转 90°）应得圆角方块状交集 ~229×229，绝不是 229×337 的整椭圆。
  if (after.w === '229' && after.h === '337') throw new Error(`交集仍按未旋转的椭圆计算：${JSON.stringify(after)}`);
  if (Number(after.w) > 300 || Number(after.h) > 300) throw new Error(`交集尺寸偏大：${JSON.stringify(after)}`);

  // 切到并集再切回交集：布尔组必须重算缓存路径，不能沿用旧结果。
  const clickOp = (label) => evaluate(`(() => {
    const btn = [...document.querySelectorAll('.boolean-op-btn')].find((el) => el.textContent.trim() === ${JSON.stringify(label)});
    btn?.click();
  })()`);
  await clickOp('并集');
  await sleep(500);
  const union = await state();
  await shot('shots/intersect-switch-union.png');
  await clickOp('交集');
  await sleep(500);
  const back = await state();
  await shot('shots/intersect-switch-back.png');
  console.log('SWITCH', JSON.stringify({ union: { w: union.w, h: union.h, active: union.barActive }, back: { w: back.w, h: back.h, active: back.barActive } }));
  if (union.w === '229' && union.h === '229') throw new Error(`切到并集后仍是交集尺寸：${JSON.stringify(union)}`);
  if (Number(back.w) > 300 || Number(back.h) > 300) throw new Error(`切回交集后尺寸不对：${JSON.stringify(back)}`);
  console.log('OK');
  ws.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

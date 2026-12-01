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
  const click = async (x, y, shift = false) => {
    const modifiers = shift ? 8 : 0;
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, modifiers });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1, modifiers });
    await sleep(40);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1, modifiers });
    await sleep(260);
  };
  const state = () => evaluate(`(() => ({
    names: [...document.querySelectorAll('.layer-row.is-selected .layer-name')].map((el) => el.textContent.trim()),
    rows: document.querySelectorAll('.layer-row.is-selected').length,
    type: document.querySelector('.inspector-sel .type-chip')?.textContent.trim() ?? null,
  }))()`);

  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(900);
  // 展开画板图层
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '交集板');
    row?.querySelector('.layer-caret')?.click();
  })()`);
  await sleep(300);
  const geo = await evaluate(`(() => {
    const rect = document.querySelector('canvas.canvas').getBoundingClientRect();
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  })()`);
  const scale = (1341 - 328) / 900;
  const sx = (wx) => 328 + wx * scale;
  const sy = (wy) => 190 + wy * scale;
  console.log('GEO', JSON.stringify(geo));

  // 先点竖椭圆独有区域（画板 0,0 映射到屏幕 328,190，缩放按 114% 实测）
  await click(sx(440), sy(170));
  const one = await state();
  console.log('ONE', JSON.stringify(one));
  if (one.rows !== 1) throw new Error(`单击竖椭圆失败：${JSON.stringify(one)}`);
  await shot('shots/multiselect-one.png');

  // Shift 点横椭圆独有区域：应追加为两个选中，而不是替换
  await click(sx(300), sy(318), true);
  const two = await state();
  console.log('TWO', JSON.stringify(two));
  await shot('shots/multiselect-two.png');
  if (two.rows !== 2) throw new Error(`Shift 追加多选失败：${JSON.stringify(two)}`);

  // 再 Shift 点已选中的横椭圆：应移除它，保留竖椭圆
  await click(sx(300), sy(318), true);
  const toggled = await state();
  console.log('TOGGLE', JSON.stringify(toggled));
  if (toggled.rows !== 1 || !toggled.names.includes('竖椭圆')) throw new Error(`Shift 再点未取消：${JSON.stringify(toggled)}`);

  // Ctrl 点也应追加（Windows 习惯），且不清掉已有选区
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sx(300), y: sy(320), modifiers: 2 });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: sx(300), y: sy(320), button: 'left', clickCount: 1, modifiers: 2 });
  await sleep(40);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: sx(300), y: sy(320), button: 'left', clickCount: 1, modifiers: 2 });
  await sleep(300);
  const ctrlAdd = await state();
  console.log('CTRL', JSON.stringify(ctrlAdd));
  if (ctrlAdd.rows !== 2) throw new Error(`Ctrl 追加多选失败：${JSON.stringify(ctrlAdd)}`);
  await shot('shots/multiselect-ctrl.png');

  // 点击画板外空白处清空（Figma 同款）
  await click(1360, 420);
  const cleared = await state();
  console.log('CLEARED', JSON.stringify(cleared));
  if (cleared.rows !== 0) throw new Error(`点空白未清空：${JSON.stringify(cleared)}`);

  // 多选后整体拖动：两个元素一起移动
  await click(sx(440), sy(170));
  await click(sx(300), sy(318), true);
  const dragStart = await state();
  if (dragStart.rows !== 2) throw new Error(`拖动前多选失败：${JSON.stringify(dragStart)}`);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: sx(440), y: sy(170), button: 'left', clickCount: 1 });
  await sleep(80);
  for (let step = 1; step <= 6; step += 1) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sx(440) + step * 8, y: sy(170) + step * 4, button: 'left', buttons: 1 });
    await sleep(30);
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: sx(440) + 48, y: sy(170) + 24, button: 'left', clickCount: 1 });
  await sleep(400);
  const val = (label) => evaluate(`(() => {
    const field = [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === ${JSON.stringify(label)});
    return field?.querySelector('.field-input')?.value ?? null;
  })()`);
  const moved = await state();
  console.log('MOVED', JSON.stringify({ state: moved }));
  await shot('shots/multiselect-drag.png');
  console.log('OK');
  ws.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

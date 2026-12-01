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
  const state = () => evaluate(`(() => ({
    names: [...document.querySelectorAll('.layer-row.is-selected .layer-name')].map((el) => el.textContent.trim()),
    rows: document.querySelectorAll('.layer-row.is-selected').length,
    rotation: [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === '旋转')?.querySelector('.field-input')?.value ?? null,
  }))()`);
  const pick = async (name) => {
    await evaluate(`(() => {
      const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === ${JSON.stringify(name)});
      row?.querySelector('.layer-name')?.click();
    })()`);
    await sleep(220);
  };
  const pressShift = async (key, code, vk) => {
    await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(key)}, code: ${JSON.stringify(code)}, shiftKey: true, bubbles: true }))`);
    await sleep(320);
  };
  // 画布上字母 F 区域的深色墨量左右分布；翻转后应左右互换。
  const ink = () => evaluate(`(() => {
    const canvas = document.querySelector('canvas.canvas');
    const c = canvas.getContext('2d');
    const { width, height } = canvas;
    const data = c.getImageData(0, 0, width, height).data;
    const sx = canvas.getBoundingClientRect().width / width;
    // 画板白色区域：逐行找最长连续纯白游程，取最长的那一行定左右；再用中线列定上下
    const isWhite = (x, y) => {
      const i = ((y | 0) * width + (x | 0)) * 4;
      return data[i] > 249 && data[i + 1] > 249 && data[i + 2] > 249;
    };
    let bestCol = { len: 0 };
    for (let x = 0; x < width; x += 2) {
      let start = -1;
      for (let y = 0; y <= height; y += 1) {
        const white = y < height && isWhite(x, y);
        if (white && start < 0) start = y;
        if (!white && start >= 0) {
          if (y - start > bestCol.len) bestCol = { len: y - start, x, y0: start, y1: y - 1 };
          start = -1;
        }
      }
    }
    if (bestCol.len < 200) return null;
    const minY = bestCol.y0, maxY = bestCol.y1;
    const rowY = minY + 8;
    let minX = bestCol.x, maxX = bestCol.x;
    while (minX > 0 && isWhite(minX - 1, rowY)) minX -= 1;
    while (maxX < width - 1 && isWhite(maxX + 1, rowY)) maxX += 1;
    if (maxX - minX < 100) return null;
    if (maxX < 0) return null;
    const rect = canvas.getBoundingClientRect();
    const left = Math.round(rect.left + minX * sx), top = Math.round(rect.top + minY * sx);
    const bw = Math.round((maxX - minX) * sx), bh = Math.round((maxY - minY) * sx);
    const scale = bw / 760;
    const toScreen = (wx, wy) => ({ x: left + wx * scale, y: top + wy * scale });
    let leftInk = 0, rightInk = 0;
    const box = toScreen(90, 90);
    for (let y = Math.round(box.y); y < Math.round(box.y + 240 * scale); y += 2) {
      for (let x = Math.round(box.x); x < Math.round(box.x + 220 * scale); x += 2) {
        const cx = Math.round((x - rect.left) / sx), cy = Math.round((y - rect.top) / sx);
        const i = (cy * width + cx) * 4;
        if (data[i] < 120 && data[i + 1] < 120 && data[i + 2] < 120) {
          if (x < box.x + 110 * scale) leftInk += 1; else rightInk += 1;
        }
      }
    }
    return { left, top, bw, bh, scale: Math.round(scale * 1000) / 1000, leftInk, rightInk };
  })()`);
  const click = async (x, y) => {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await sleep(40);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    await sleep(260);
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(1000);
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '翻转板');
    row?.querySelector('.layer-caret')?.click();
  })()`);
  await sleep(300);

  await pick('字母 F');
  const geo = await ink();
  if (!geo) throw new Error('找不到画板白色区域');
  await shot('shots/flip-before.png');
  const before = await ink();

  await pressShift('H', 'KeyH', 72);
  const after = await ink();
  await shot('shots/flip-after.png');
  console.log('FLIP', JSON.stringify({ geo: { left: geo.left, top: geo.top, bw: geo.bw, bh: geo.bh }, before: { l: before.leftInk, r: before.rightInk }, after: { l: after.leftInk, r: after.rightInk } }));
  if (Math.abs(before.leftInk + before.rightInk) < 50) throw new Error('画布上找不到字母 F 的墨迹');
  if (after.leftInk >= before.leftInk) throw new Error(`Shift+H 后 F 没有镜像：${JSON.stringify({ before, after })}`);

  // 拖手旋转：默认应停在整数度
  await pick('待旋转矩形');
  const map = (wx, wy) => ({ x: geo.left + wx * geo.scale, y: geo.top + wy * geo.scale });
  const center = map(270, 425);
  const corner = map(420, 380);
  const outside = { x: corner.x + 14, y: corner.y - 14 };
  const angleOf = (p) => Math.atan2(p.y - center.y, p.x - center.x);
  const radius = Math.hypot(outside.x - center.x, outside.y - center.y);
  const atAngle = (a) => ({ x: center.x + Math.cos(a) * radius, y: center.y + Math.sin(a) * radius });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: outside.x, y: outside.y, button: 'left', clickCount: 1 });
  await sleep(60);
  const start = angleOf(outside);
  for (let step = 1; step <= 8; step += 1) {
    const p = atAngle(start + (step * (27 * Math.PI / 180)) / 8);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y, button: 'left', buttons: 1 });
    await sleep(30);
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: atAngle(start + 27 * Math.PI / 180).x, y: atAngle(start + 27 * Math.PI / 180).y, button: 'left', clickCount: 1 });
  await sleep(400);
  const free = await state();
  await shot('shots/rotate-integer.png');
  console.log('ROTATE', JSON.stringify(free));
  if (free.rows !== 1 || free.rotation === null) throw new Error(`旋转后没选中矩形：${JSON.stringify(free)}`);
  if (!/^\d+$/.test(String(free.rotation))) throw new Error(`旋转不是整数度：${free.rotation}`);

  // 撤销回 0°，再按住 Shift 拖同一处：10° 档
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', ctrlKey: true, bubbles: true }))`);
  await sleep(350);
  const reset = await state();
  console.log('RESET', JSON.stringify(reset));
  if (Number(reset.rotation) !== 0) throw new Error(`撤销没回到 0°：${JSON.stringify(reset)}`);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: outside.x, y: outside.y, button: 'left', clickCount: 1, modifiers: 8 });
  await sleep(60);
  for (let step = 1; step <= 6; step += 1) {
    const p = atAngle(start + (step * (37 * Math.PI / 180)) / 6);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y, button: 'left', buttons: 1, modifiers: 8 });
    await sleep(30);
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: atAngle(start + 37 * Math.PI / 180).x, y: atAngle(start + 37 * Math.PI / 180).y, button: 'left', clickCount: 1, modifiers: 8 });
  await sleep(400);
  const snapped = await state();
  await shot('shots/rotate-shift.png');
  console.log('SNAP', JSON.stringify(snapped));
  if (Number(snapped.rotation) % 10 !== 0) throw new Error(`Shift 旋转没有 10° 档：${snapped.rotation}`);
  console.log('OK');
  ws.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

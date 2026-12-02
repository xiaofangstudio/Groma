import fs from 'node:fs';

const port = process.env.CDP_PORT || '9266';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = targets.find((t) => t.type === 'page' && /tauri|127\.0\.0\.1|localhost/.test(t.url)) ?? targets.find((t) => t.type === 'page');
  if (!page) throw new Error('没有 Groma 页面');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0;
  const pending = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (!m.id) return;
    const slot = pending.get(m.id);
    if (!slot) return;
    pending.delete(m.id);
    m.error ? slot.reject(new Error(m.error.message)) : slot.resolve(m.result);
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const id = ++seq;
    pending.set(id, { resolve: res, reject: rej });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result?.value;
  };
  const shot = async (path) => {
    const r = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    fs.writeFileSync(path, Buffer.from(r.data, 'base64'));
  };
  const pick = async (name) => {
    await evaluate(`(() => {
      const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === ${JSON.stringify(name)});
      row?.querySelector('.layer-name')?.click();
    })()`);
    await sleep(260);
  };
  const key = async (k, code, extra = '') => {
    await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(k)}, code: ${JSON.stringify(code)}${extra ? `, ${extra}` : ''}, bubbles: true }))`);
    await sleep(320);
  };
  const setField = async (label, value) => {
    await evaluate(`(() => {
      const field = [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === ${JSON.stringify(label)});
      const input = field?.querySelector('.field-input');
      if (!input) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, ${JSON.stringify(String(value))});
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      input.blur();
      return true;
    })()`);
    await sleep(320);
  };
  const hex = () => evaluate(`(() => {
    const input = [...document.querySelectorAll('.right-panel input, aside input')].find((el) => /^#[0-9a-f]{6}$/i.test(el.value) && el.offsetParent);
    return input?.value ?? null;
  })()`);
  const circle = () => evaluate(`(() => {
    const c = document.querySelector('svg.rotation-origin-overlay circle');
    if (!c) return null;
    const rect = document.querySelector('canvas.canvas').getBoundingClientRect();
    return { cx: Number(c.getAttribute('cx')), cy: Number(c.getAttribute('cy')), left: rect.left, top: rect.top };
  })()`);
  const ink = () => evaluate(`(() => {
    const canvas = document.querySelector('canvas.canvas');
    const ctx = canvas.getContext('2d');
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let sum = 0, sx = 0, sy = 0;
    for (let y = 0; y < canvas.height; y += 2) {
      for (let x = 0; x < canvas.width; x += 2) {
        const i = (y * canvas.width + x) * 4;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        if (Math.abs(r - 142) < 5 && Math.abs(g - 142) < 5 && Math.abs(b - 142) < 5) {
          sum += 1; sx += x; sy += y;
        }
      }
    }
    return sum ? { count: sum, x: sx / sum, y: sy / sum } : null;
  })()`);

  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(1000);
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '翻转板');
    row?.querySelector('.layer-caret')?.click();
  })()`);
  await sleep(300);

  // 1) 旋转原点 Alt+R
  await pick('待旋转矩形');
  const bounds = await evaluate(`(() => {
    const canvas = document.querySelector('canvas.canvas');
    const ctx = canvas.getContext('2d');
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let minX = 1e9, minY = 1e9, maxX = -1, maxY = -1;
    for (let y = 0; y < canvas.height; y += 2) {
      for (let x = 0; x < canvas.width; x += 2) {
        const i = (y * canvas.width + x) * 4;
        if (data[i] >= 250 && data[i + 1] >= 250 && data[i + 2] >= 250) {
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
    }
    const rect = canvas.getBoundingClientRect();
    const kx = rect.width / canvas.width;
    const ky = rect.height / canvas.height;
    return { left: rect.left + minX * kx, top: rect.top + minY * ky, scale: ((maxX - minX) * kx) / 760 };
  })()`);
  const map = (wx, wy) => ({ x: bounds.left + wx * bounds.scale, y: bounds.top + wy * bounds.scale });
  const center = map(270, 425);
  const outside = { x: map(420, 380).x + 14, y: map(420, 380).y - 14 };
  const start = Math.atan2(outside.y - center.y, outside.x - center.x);
  const radius = Math.hypot(outside.x - center.x, outside.y - center.y);
  const atAngle = (a) => ({ x: center.x + Math.cos(a) * radius, y: center.y + Math.sin(a) * radius });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: outside.x, y: outside.y, button: 'left', clickCount: 1 });
  await sleep(60);
  for (let step = 1; step <= 8; step += 1) {
    const p = atAngle(start + (step * (30 * Math.PI / 180)) / 8);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y, button: 'left', buttons: 1 });
    await sleep(30);
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: atAngle(start + 30 * Math.PI / 180).x, y: atAngle(start + 30 * Math.PI / 180).y, button: 'left', clickCount: 1 });
  await sleep(400);
  await key('r', 'KeyR', 'altKey: true');
  const opened = await circle();
  if (!opened) throw new Error('Alt+R 没有显示旋转原点');
  const rotBefore = await evaluate(`(() => [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === '旋转')?.querySelector('.field-input')?.value ?? null)()`);
  const before = await ink();
  const startX = opened.left + 40 + opened.cx;
  const startY = opened.top + 40 + opened.cy;
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: startX, y: startY });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: startX, y: startY, button: 'left', clickCount: 1 });
  for (let step = 1; step <= 6; step += 1) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: startX + step * 14, y: startY + step * 6, button: 'left', buttons: 1 });
    await sleep(40);
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: startX + 84, y: startY + 36, button: 'left', clickCount: 1 });
  await sleep(400);
  const moved = await circle();
  const after = await ink();
  if (!moved) throw new Error('拖完原点后标记消失');
  if (Math.hypot(moved.cx - opened.cx, moved.cy - opened.cy) < 40) throw new Error(`原点没移动：${JSON.stringify({ opened, moved })}`);
  const rotAfter = await evaluate(`(() => [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === '旋转')?.querySelector('.field-input')?.value ?? null)()`);
  console.log('ROT', JSON.stringify({ rotBefore, rotAfter }));
  if (!before || !after || Math.hypot(before.x - after.x, before.y - after.y) < 2) throw new Error(`旋转中心变了但画面没跟着转：${JSON.stringify({ before, after })}`);
  await shot('shots/pivot-marker.png');
  await key('r', 'KeyR', 'altKey: true');
  const closed = await circle();
  if (closed) throw new Error('再按 Alt+R 原点标记没收起');
  console.log('PIVOT', JSON.stringify({ opened, moved, before, after }));

  // 2) 画板名双击就地改名：先找画板白色区域，再点它上方标签
  const board = await evaluate(`(() => {
    const canvas = document.querySelector('canvas.canvas');
    const ctx = canvas.getContext('2d');
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let minX = 1e9, minY = 1e9, maxX = -1, maxY = -1;
    for (let y = 0; y < canvas.height; y += 2) {
      for (let x = 0; x < canvas.width; x += 2) {
        const i = (y * canvas.width + x) * 4;
        if (data[i] >= 250 && data[i + 1] >= 250 && data[i + 2] >= 250) {
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
    }
    const rect = canvas.getBoundingClientRect();
    const kx = rect.width / canvas.width;
    const ky = rect.height / canvas.height;
    return { left: rect.left + minX * kx, top: rect.top + minY * ky, right: rect.left + maxX * kx, bottom: rect.top + maxY * ky };
  })()`);
  const dx = board.left + 30;
  const dy = board.top - 10;
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: dx, y: dy });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: dx, y: dy, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: dx, y: dy, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: dx, y: dy, button: 'left', clickCount: 2 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: dx, y: dy, button: 'left', clickCount: 2 });
  await sleep(400);
  const editing = await evaluate(`Boolean(document.querySelector('input.canvas-board-rename'))`);
  if (!editing) throw new Error(`双击画板名没进输入态（${JSON.stringify(board)}）`);
  await evaluate(`(() => {
    const input = document.querySelector('input.canvas-board-rename');
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, '画板改名验收');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  })()`);
  await sleep(400);
  const renamed = await evaluate(`[...document.querySelectorAll('.layer-name')].some((el) => el.textContent.trim() === '画板改名验收')`);
  if (!renamed) throw new Error('画板改名没有写进图层树');
  await shot('shots/board-rename.png');
  console.log('BOARD', JSON.stringify({ board, renamed }));

  // 3) 单个属性复制：右栏点“填充”标题聚焦，Ctrl+C / Ctrl+V
  await pick('缺角矩形');
  const sourceHex = await hex();
  await evaluate(`(() => {
    const h = [...document.querySelectorAll('.prop-focus')].find((el) => el.textContent.trim() === '填充');
    h?.focus();
    h?.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', code: 'KeyC', ctrlKey: true, bubbles: true }));
  })()`);
  await sleep(250);
  await pick('待旋转矩形');
  const beforeHex = await hex();
  await evaluate(`(() => {
    const h = [...document.querySelectorAll('.prop-focus')].find((el) => el.textContent.trim() === '填充');
    h?.focus();
    h?.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', code: 'KeyV', ctrlKey: true, bubbles: true }));
  })()`);
  await sleep(350);
  const afterHex = await hex();
  if (!sourceHex || !beforeHex) throw new Error('读不到填充颜色');
  if (afterHex?.toLowerCase() !== sourceHex.toLowerCase()) throw new Error(`单属性粘贴没生效：${beforeHex} → ${afterHex}`);
  await shot('shots/property-copy.png');
  console.log('PROP', JSON.stringify({ sourceHex, beforeHex, afterHex }));
  console.log('OK');
  ws.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

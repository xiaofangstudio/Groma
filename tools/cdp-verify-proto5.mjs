import fs from 'node:fs';

const port = process.env.CDP_PORT || '9375';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = targets.filter((t) => t.type === 'page').pop();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (!m.id) return;
  const s = pending.get(m.id);
  if (!s) return;
  pending.delete(m.id);
  m.error ? s.reject(new Error(m.error.message)) : s.resolve(m.result);
};
const send = (method, params = {}) => new Promise((res, rej) => {
  const id = ++seq;
  pending.set(id, { resolve: res, reject: rej });
  ws.send(JSON.stringify({ id, method, params }));
});
const ev = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result?.value;
};
const shot = async (name) => {
  const r = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  fs.writeFileSync(`shots/${name}`, Buffer.from(r.data, 'base64'));
};
const key = async (k, code, vk) => {
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  await sleep(800);
};
await send('Runtime.enable');
await send('Page.enable');
await sleep(1200);
for (let i = 0; i < 40; i += 1) {
  if (await ev(`document.querySelectorAll('.layer-row').length >= 3`)) break;
  await sleep(300);
}
const out = {};
await ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '桌面官网');
  row?.querySelector('.layer-name')?.click();
})()`);
await sleep(500);
out.linkValue = await ev(`(() => {
  const s = [...document.querySelectorAll('.inspector-scroll select')].find((x) => x.getAttribute('aria-label') === '原型跳转目标');
  return s ? (s.selectedOptions[0]?.textContent ?? '') : 'no-select';
})()`);
await ev(`(() => {
  const b = [...document.querySelectorAll('button[title]')].find((x) => /从画板开始演示/.test(x.title));
  b?.click();
})()`);
await sleep(1600);
out.index = [];
for (let i = 0; i < 4; i += 1) {
  const state = await ev(`(() => {
    const t = (document.querySelector('.pv-main, .pv-shell, body')?.innerText ?? '').replace(/\\s+/g, ' ');
    const m = t.match(/(\\d)\\s*\\/\\s*(\\d)/);
    return { spots: document.querySelectorAll('.proto-hotspot').length, idx: m ? m[0] : null };
  })()`);
  out.index.push(state);
  if (state.spots > 0) break;
  await key('ArrowLeft', 'ArrowLeft', 37);
}
await shot('t-proto-before.png');
const box = await ev(`(() => {
  const el = [...document.querySelectorAll('.proto-hotspot')].sort((a, b) => {
    const ra = a.getBoundingClientRect(); const rb = b.getBoundingClientRect();
    return rb.width * rb.height - ra.width * ra.height;
  })[0];
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height, title: el.title };
})()`);
out.hotspot = box;
if (box) {
  const x = Math.round((box.x + Math.min(box.w, 700) / 2) / 1.5);
  const y = Math.round((box.y + 40) / 1.5);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await sleep(200);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(1500);
  out.afterClick = await ev(`(() => {
    const t = (document.querySelector('.pv-main, .pv-shell, body')?.innerText ?? '').replace(/\\s+/g, ' ');
    const m = t.match(/(\\d)\\s*\\/\\s*(\\d)/);
    return { idx: m ? m[0] : null };
  })()`);
  await shot('t-proto-after.png');
}
console.log(JSON.stringify(out, null, 1));
ws.close();

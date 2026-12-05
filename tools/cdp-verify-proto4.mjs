import fs from 'node:fs';

const port = process.env.CDP_PORT || '9374';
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
  await sleep(700);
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
  const b = [...document.querySelectorAll('button[title]')].find((x) => /从画板开始演示/.test(x.title));
  b?.click();
})()`);
await sleep(1500);
out.start = await ev(`(() => {
  const t = document.querySelector('.pv-flow-item.is-on, .pv-page-indicator, .pv-footer')?.textContent ?? '';
  return { spots: document.querySelectorAll('.proto-hotspot').length, text: t.slice(0, 40) };
})()`);
await key('ArrowLeft', 'ArrowLeft', 37);
await key('ArrowLeft', 'ArrowLeft', 37);
out.mid = await ev(`(() => ({
  spots: document.querySelectorAll('.proto-hotspot').length,
  footer: (document.querySelector('.pv-footer')?.textContent ?? '').replace(/\\s+/g, ' ').slice(0, 30),
  title: document.querySelector('.pv-title, .pv-page-name')?.textContent ?? null,
}))()`);
await shot('s-proto-1.png');
const spot = await ev(`(() => {
  const s = [...document.querySelectorAll('.proto-hotspot')].map((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  }).sort((a, b) => b.w * b.h - a.w * a.h)[0];
  return s ?? null;
})()`);
out.spot = spot;
if (spot) {
  const x = Math.round((spot.x + spot.w / 2) / 1.5);
  const y = Math.round((spot.y + spot.h / 2) / 1.5);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(1400);
  out.after = await ev(`(() => ({
    footer: (document.querySelector('.pv-footer')?.textContent ?? '').replace(/\\s+/g, ' ').slice(0, 30),
  }))()`);
  await shot('s-proto-2.png');
}
console.log(JSON.stringify(out, null, 1));
ws.close();

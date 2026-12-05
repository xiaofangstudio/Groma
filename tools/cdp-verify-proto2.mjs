import fs from 'node:fs';

const port = process.env.CDP_PORT || '9372';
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
out.buttons = await ev(`[...document.querySelectorAll('.wide-action')].map((b) => ({ t: b.textContent.trim(), d: b.disabled }))`);
out.topPresent = await ev(`(() => {
  const btns = [...document.querySelectorAll('button[title]')].filter((b) => /演示|预览/.test(b.title));
  return btns.map((b) => b.title);
})()`);
// 点顶栏演示按钮（title 含演示）
out.clicked = await ev(`(() => {
  const b = [...document.querySelectorAll('button[title]')].find((x) => /演示/.test(x.title));
  if (!b) return false;
  b.click();
  return true;
})()`);
await sleep(1200);
out.after = await ev(`({
  pv: document.querySelectorAll('[class*="pv-"]').length,
  hotspots: document.querySelectorAll('.proto-hotspot').length,
  stage: !!document.querySelector('.proto-scroll-content'),
})`);
await shot('r-proto-1.png');
out.hotspotInfo = await ev(`(() => {
  const spot = document.querySelector('.proto-hotspot');
  if (!spot) return null;
  const r = spot.getBoundingClientRect();
  return { x: +r.x.toFixed(0), y: +r.y.toFixed(0), w: +r.width.toFixed(0), h: +r.height.toFixed(0), label: spot.getAttribute('aria-label') };
})()`);
if (out.hotspotInfo) {
  const cx = out.hotspotInfo.x + out.hotspotInfo.w / 2;
  const cy = out.hotspotInfo.y + out.hotspotInfo.h / 2;
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: Math.round(cx / 1.5), y: Math.round(cy / 1.5), button: 'left', buttons: 1, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: Math.round(cx / 1.5), y: Math.round(cy / 1.5), button: 'left', buttons: 0, clickCount: 1 });
  await sleep(1200);
  await shot('r-proto-2.png');
  out.afterClickText = await ev(`document.body.innerText.replace(/\\s+/g, ' ').slice(0, 120)`);
}
console.log(JSON.stringify(out, null, 1));
ws.close();

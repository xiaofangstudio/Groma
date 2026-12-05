import fs from 'node:fs';

const port = process.env.CDP_PORT || '9373';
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
out.link = await ev(`(() => {
  const selects = [...document.querySelectorAll('.inspector-scroll select')];
  const target = selects.find((s) => [...s.options].some((o) => o.textContent.includes('手机落地页')));
  if (!target) return { ok: false };
  const opt = [...target.options].find((o) => o.textContent.includes('手机落地页'));
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
  setter.call(target, opt.value);
  target.dispatchEvent(new Event('change', { bubbles: true }));
  return { ok: true, label: opt.textContent, sel: target.getAttribute('aria-label') };
})()`);
await sleep(500);
await ev(`(() => {
  const b = [...document.querySelectorAll('button[title]')].find((x) => /从画板开始演示/.test(x.title));
  b?.click();
})()`);
await sleep(1500);
out.player = await ev(`({ spots: document.querySelectorAll('.proto-hotspot').length, stage: !!document.querySelector('.proto-scroll-content') })`);
await shot('r-proto-1.png');
out.spot = await ev(`(() => {
  const s = document.querySelector('.proto-hotspot');
  if (!s) return null;
  const r = s.getBoundingClientRect();
  return { x: +r.x.toFixed(0), y: +r.y.toFixed(0), w: +r.width.toFixed(0), h: +r.height.toFixed(0), label: s.getAttribute('aria-label'), title: s.getAttribute('title') };
})()`);
if (out.spot) {
  const x = Math.round((out.spot.x + out.spot.w / 2) / 1.5);
  const y = Math.round((out.spot.y + out.spot.h / 2) / 1.5);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(1300);
  await shot('r-proto-2.png');
}
console.log(JSON.stringify(out, null, 1));
ws.close();

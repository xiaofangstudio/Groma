import fs from 'node:fs';

const port = process.env.CDP_PORT || '9365';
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
const report = {};
report.aboutBtn = await ev(`(() => {
  const btn = [...document.querySelectorAll('button')].find((b) => (b.textContent ?? '').trim() === '关于');
  if (!btn) return false;
  btn.click();
  return true;
})()`);
await sleep(600);
report.about = await ev(`(() => {
  const card = document.querySelector('.about-card, .modal-card');
  if (!card) return null;
  const r = card.getBoundingClientRect();
  return { cls: card.className, w: +r.width.toFixed(1), h: +r.height.toFixed(1) };
})()`);
await shot('q-about.png');
console.log(JSON.stringify(report));
ws.close();

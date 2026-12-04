import fs from 'node:fs';

const port = process.env.CDP_PORT || '9343';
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
await send('Runtime.enable');
await send('Page.enable');
await sleep(1200);
const info = await ev(`(() => {
  const sel = ['.home-shell', '.home-top', '.home-top-right', '.home-main', '.home-hero', '.home-quick', '.home-facts', '.home-shelf', '.shelf-head', '.home-count', '.shelf-list', '.home-foot'];
  const r = {};
  for (const s of sel) {
    const el = document.querySelector(s);
    if (!el) { r[s] = null; continue; }
    const b = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    r[s] = { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height), w: Math.round(b.width), pos: cs.position, fs: cs.fontSize, of: cs.overflowY };
  }
  r.viewport = { w: innerWidth, h: innerHeight };
  r.scrollY = scrollY;
  return r;
})()`);
const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
fs.writeFileSync('shots/w-measure.png', Buffer.from(shot.data, 'base64'));
console.log(JSON.stringify(info, null, 1));
ws.close();

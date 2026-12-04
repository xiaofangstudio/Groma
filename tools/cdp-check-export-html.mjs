import fs from 'node:fs';

const port = process.env.CDP_PORT || '9501';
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
const shot = async (file) => {
  const result = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  fs.writeFileSync(file, Buffer.from(result.data, 'base64'));
};
await send('Runtime.enable');
await send('Page.enable');
await sleep(700);
const before = await ev(`({ plain: document.body.classList.contains('is-plain'), inScreen: document.getElementById('groma-artboard')?.parentElement?.id ?? '', label: document.getElementById('groma-toggle')?.textContent })`);
await ev(`document.getElementById('groma-toggle').click()`);
await sleep(500);
const after = await ev(`({ plain: document.body.classList.contains('is-plain'), inPlain: document.getElementById('groma-artboard')?.parentElement?.id ?? '', label: document.getElementById('groma-toggle')?.textContent, rect: (() => { const r = document.getElementById('groma-artboard').getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; })() })`);
await shot('shots/batch7-html-plain.png');
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await sleep(400);
const back = await ev(`({ plain: document.body.classList.contains('is-plain'), inScreen: document.getElementById('groma-artboard')?.parentElement?.id ?? '', label: document.getElementById('groma-toggle')?.textContent })`);
console.log(JSON.stringify({ before, after, back }));
ws.close();

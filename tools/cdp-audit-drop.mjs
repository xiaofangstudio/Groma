import fs from 'node:fs';

const port = process.env.CDP_PORT || '9391';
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
  if (await ev(`document.querySelectorAll('.layer-row').length >= 1`)) break;
  await sleep(300);
}
const out = {};
out.before = await ev(`(() => document.querySelectorAll('.layer-row').length)`);
out.drop = await ev(`(() => {
  const canvas = document.querySelector('.canvas-area canvas');
  const r = canvas.getBoundingClientRect();
  window.dispatchEvent(new CustomEvent('groma:drop-files', {
    detail: { paths: ['D:\\\\20533\\\\deskbox\\\\fangwork\\\\Groma\\\\shots\\\\ab-color-picker.png'], x: r.left + r.width * 0.62, y: r.top + r.height * 0.55 },
  }));
  return { x: r.left + r.width * 0.62, y: r.top + r.height * 0.55 };
})()`);
await sleep(3000);
out.after = await ev(`(() => document.querySelectorAll('.layer-row').length)`);
out.imageLayers = await ev(`(() => [...document.querySelectorAll('.layer-row')].filter((row) => /ab-color-picker/.test(row.innerText)).map((row) => row.innerText.replace(/\\n/g, ' ').slice(0, 60)))()`);
out.toast = await ev(`(() => document.querySelector('.toast, .pen-hint, .canvas-hint')?.textContent?.trim() ?? null)()`);
await shot('ac-drop-image.png');
console.log(JSON.stringify(out, null, 1));
ws.close();

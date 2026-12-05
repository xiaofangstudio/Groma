import fs from 'node:fs';

const port = process.env.CDP_PORT || '9383';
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
await ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '布尔测试板');
  row?.querySelector('.layer-caret')?.click();
})()`);
await sleep(500);
out.rows = await ev(`[...document.querySelectorAll('.layer-row .layer-name')].map((el) => el.textContent.trim()).slice(0, 12)`);
out.picked = await ev(`(() => {
  const rows = [...document.querySelectorAll('.layer-row')];
  const row = rows.find((el) => /布尔/.test(el.querySelector('.layer-name')?.textContent ?? '') && el.querySelector('.layer-name')?.textContent.trim() !== '布尔测试板');
  if (!row) return false;
  row.querySelector('.layer-name')?.click();
  return row.querySelector('.layer-name')?.textContent.trim();
})()`);
await sleep(800);
out.bar = await ev(`(() => {
  const bar = document.querySelector('.boolean-bar');
  if (!bar) return null;
  const r = bar.getBoundingClientRect();
  const cs = getComputedStyle(bar);
  return {
    w: +r.width.toFixed(0), h: +r.height.toFixed(0), bg: cs.backgroundColor,
    left: +r.left.toFixed(0), top: +r.top.toFixed(0),
    buttons: [...bar.querySelectorAll('button')].map((b) => ({ t: b.title || b.textContent.trim(), bg: getComputedStyle(b).backgroundColor, on: b.className })),
  };
})()`);
await shot('v-bool-1.png');
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 560, y: 380, button: 'right', buttons: 2, clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 560, y: 380, button: 'right', buttons: 0, clickCount: 1 });
await sleep(500);
await shot('v-bool-2.png');
console.log(JSON.stringify(out, null, 1));
ws.close();

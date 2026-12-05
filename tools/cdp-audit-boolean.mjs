import fs from 'node:fs';

const port = process.env.CDP_PORT || '9381';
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
  if (await ev(`document.querySelectorAll('.layer-row').length >= 2`)) break;
  await sleep(300);
}
const out = {};
out.rows = await ev(`[...document.querySelectorAll('.layer-row .layer-name')].map((el) => el.textContent.trim()).slice(0, 12)`);
// 选中布尔组行
await ev(\(() => { const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '布尔测试板'); row?.querySelector('.layer-caret')?.click(); })()\);
await sleep(400);
out.rows2 = await ev(\[...document.querySelectorAll('.layer-row .layer-name')].map((el) => el.textContent.trim()).slice(0, 12)\);
out.picked = await ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim().includes('布尔'));
  if (!row) return false;
  row.querySelector('.layer-name')?.click();
  return true;
})()`);
await sleep(700);
out.bar = await ev(`(() => {
  const bar = document.querySelector('.boolean-bar');
  if (!bar) return null;
  const r = bar.getBoundingClientRect();
  const cs = getComputedStyle(bar);
  return {
    w: +r.width.toFixed(0), h: +r.height.toFixed(0),
    bg: cs.backgroundColor, left: +r.left.toFixed(0), top: +r.top.toFixed(0),
    buttons: [...bar.querySelectorAll('button')].map((b) => ({ t: b.title || b.textContent.trim(), bg: getComputedStyle(b).backgroundColor })),
  };
})()`);
await shot('v-bool-1.png');
// 右键菜单（布尔组）
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 560, y: 380, button: 'right', buttons: 2, clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 560, y: 380, button: 'right', buttons: 0, clickCount: 1 });
await sleep(500);
out.menu = await ev(`(() => {
  const el = document.querySelector('.canvas-context-menu');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { h: +r.height.toFixed(0), bottom: +r.bottom.toFixed(0), vh: innerHeight, items: el.querySelectorAll('.canvas-context-item').length };
})()`);
await shot('v-bool-2.png');
console.log(JSON.stringify(out, null, 1));
ws.close();


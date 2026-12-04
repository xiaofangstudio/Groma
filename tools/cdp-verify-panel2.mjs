import fs from 'node:fs';

const port = process.env.CDP_PORT || '9364';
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
await sleep(900);
for (let i = 0; i < 40; i += 1) {
  if (await ev(`document.querySelectorAll('.layer-row').length >= 3`)) break;
  await sleep(300);
}
const report = {};

await ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '桌面官网');
  row?.querySelector('.layer-caret')?.click();
})()`);
await sleep(300);
await ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '副标题');
  row?.querySelector('.layer-name')?.click();
})()`);
await sleep(450);
await ev(`(() => { const el = document.querySelector('.inspector-scroll'); if (el) el.scrollTop = 380; })()`);
await sleep(400);
report.align = await ev(`(() => [...document.querySelectorAll('.text-align-row')].map((row) => ({
  n: row.children.length,
  h: +row.getBoundingClientRect().height.toFixed(1),
  widths: [...row.children].map((c) => +c.getBoundingClientRect().width.toFixed(1)),
})))()`);
await shot('q-text.png');

// 重命名图层弹窗
await ev(`window.dispatchEvent(new CustomEvent('groma:rename'))`);
await sleep(450);
report.rename = await ev(`(() => {
  const card = document.querySelector('.modal-card');
  if (!card) return null;
  const r = card.getBoundingClientRect();
  return {
    cls: card.className,
    w: +r.width.toFixed(1),
    h: +r.height.toFixed(1),
    spans: [...card.querySelectorAll('.rename-input > span')].map((s) => +s.getBoundingClientRect().height.toFixed(1)),
    inputs: [...card.querySelectorAll('input')].map((i) => +i.getBoundingClientRect().width.toFixed(1)),
  };
})()`);
await shot('q-rename.png');
await ev(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
console.log(JSON.stringify(report, null, 1));
ws.close();

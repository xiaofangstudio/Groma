import fs from 'node:fs';

const port = process.env.CDP_PORT || '9367';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = targets.filter((t) => t.type === 'page').pop();
if (!page) throw new Error('no page target');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0;
const pending = new Map();
ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  if (!message.id) return;
  const entry = pending.get(message.id);
  if (!entry) return;
  pending.delete(message.id);
  message.error ? entry.reject(new Error(message.error.message)) : entry.resolve(message.result);
};
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++seq;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});
const ev = async (expression) => {
  const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result?.value;
};
const shot = async (name) => {
  const result = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  fs.writeFileSync(`shots/${name}`, Buffer.from(result.data, 'base64'));
};

await send('Runtime.enable');
await send('Page.enable');
await sleep(900);
await ev(`document.querySelector('.layer-row[data-node-id="frame-1"] .layer-caret')?.click()`);
await sleep(450);
await ev(`document.querySelector('.layer-row[data-node-id="glass-1"]')?.click()`);
await sleep(700);
await ev(`(() => { const tab = [...document.querySelectorAll('.inspector-tab')].find((item) => item.title.startsWith('样式')); tab?.click(); })()`);
await sleep(600);
await ev(`document.querySelector('.material-add-btn')?.click()`);
await sleep(400);
const added = await ev(`(() => {
  const tile = [...document.querySelectorAll('.material-preset-tile')].find((item) => item.textContent?.includes('全息箔'));
  tile?.click();
  return Boolean(tile);
})()`);
await sleep(900);
const state = await ev(`(() => ({
  cards: document.querySelectorAll('.material-card').length,
  names: [...document.querySelectorAll('.material-card-title')].map((item) => item.textContent?.trim()),
  body: document.querySelector('.material-section')?.innerText?.slice(0, 600) ?? '',
}))()`);
await shot('material-stack.png');
console.log(JSON.stringify({ added, state }, null, 2));
ws.close();

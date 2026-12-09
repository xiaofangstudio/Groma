import fs from 'node:fs';

const port = process.env.CDP_PORT || '9364';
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
await sleep(500);
await ev(`document.querySelector('.layer-row[data-node-id="path-profile"]')?.click()`);
await sleep(800);
await ev(`(() => {
  const section = [...document.querySelectorAll('.ins-section')].find((item) => item.querySelector('.ins-title')?.textContent?.trim() === '描边');
  section?.scrollIntoView({ block: 'start' });
})()`);
await sleep(700);

const state = await ev(`(() => ({
  title: document.querySelector('.ins-title')?.textContent?.trim() ?? '',
  body: document.querySelector('.inspector-scroll')?.innerText?.slice(0, 900) ?? '',
  profileRow: [...document.querySelectorAll('.text-fit-row')].find((item) => item.innerText?.includes('宽度轮廓'))?.innerText ?? '',
}))()`);
await shot('path-stroke-inspector.png');
console.log(JSON.stringify(state));
ws.close();

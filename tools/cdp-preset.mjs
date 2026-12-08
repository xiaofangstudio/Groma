import fs from 'node:fs';

const port = process.env.CDP_PORT || '9368';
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
await sleep(700);
await ev(`(() => {
  const button = [...document.querySelectorAll('.material-preset-save .mini-action')].find((item) => item.textContent?.includes('存为预设'));
  button?.click();
})()`);
await sleep(450);
await ev(`(() => {
  const input = document.querySelector('.material-preset-name-row .field-input');
  if (!input) return false;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, '玻璃叠箔');
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
})()`);
await sleep(350);
const saved = await ev(`(() => {
  const buttons = [...document.querySelectorAll('.material-preset-name-row .mini-action')];
  const button = buttons.find((item) => item.textContent?.trim() === '保存');
  button?.click();
  return Boolean(button);
})()`);
await sleep(800);
const state = await ev(`(() => ({
  users: document.querySelectorAll('.material-user-preset').length,
  names: [...document.querySelectorAll('.material-user-preset .material-preset-tile')].map((item) => item.textContent?.trim()),
  note: document.querySelector('.material-save-note')?.textContent?.trim() ?? '',
}))()`);
await shot('material-preset.png');
console.log(JSON.stringify({ saved, state }, null, 2));
ws.close();

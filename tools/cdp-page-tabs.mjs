import fs from 'node:fs';

const port = process.env.CDP_PORT || '9369';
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
await ev(`document.querySelector('.page-row.is-current')?.click()`);
await sleep(700);

const switchTab = async (label) => {
  await ev(`(() => {
    const tab = [...document.querySelectorAll('.inspector-tab')].find((item) => item.title.startsWith(${JSON.stringify(label)}));
    tab?.click();
  })()`);
  await sleep(650);
};

await switchTab('样式');
const styles = await ev(`(() => ({
  tab: document.querySelector('.panel-tab-label')?.textContent?.trim() ?? '',
  title: [...document.querySelectorAll('.ins-title')].map((item) => item.textContent?.trim()).join('|'),
  tiles: document.querySelectorAll('.material-lib-tile').length,
  empty: Boolean(document.querySelector('.inspector-empty')),
}))()`);
await shot('page-styles.png');

await switchTab('变量');
const variables = await ev(`(() => ({
  tab: document.querySelector('.panel-tab-label')?.textContent?.trim() ?? '',
  empty: Boolean(document.querySelector('.inspector-empty')),
  text: document.querySelector('.inspector-empty')?.innerText ?? '',
}))()`);
await shot('page-variables.png');

console.log(JSON.stringify({ styles, variables }, null, 2));
ws.close();

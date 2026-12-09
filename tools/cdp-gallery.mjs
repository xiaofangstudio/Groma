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

// 展开画板并选中玻璃卡；不依赖画布坐标，直接走图层树。
await ev(`document.querySelector('.layer-row[data-node-id="frame-1"] .layer-caret')?.click()`);
await sleep(500);
await ev(`document.querySelector('.layer-row[data-node-id="glass-1"]')?.click()`);
await sleep(900);

const selection = await ev(`(() => ({
  title: document.querySelector('.ins-title')?.textContent?.trim() ?? '',
  tab: document.querySelector('.panel-tab-label')?.textContent?.trim() ?? '',
  materialTitle: [...document.querySelectorAll('.ins-title')].find((item) => item.textContent?.includes('空间材质'))?.textContent?.trim() ?? '',
  cards: document.querySelectorAll('.material-card').length,
  body: document.querySelector('.inspector-scroll')?.innerText?.slice(0, 700) ?? '',
}))()`);

await ev(`(() => {
  const tab = [...document.querySelectorAll('.inspector-tab')].find((item) => item.title.startsWith('样式'));
  tab?.click();
})()`);
await sleep(900);
const state = await ev(`(() => ({
  title: document.querySelector('.ins-title')?.textContent?.trim() ?? '',
  tab: document.querySelector('.panel-tab-label')?.textContent?.trim() ?? '',
  materialTitle: [...document.querySelectorAll('.ins-title')].find((item) => item.textContent?.includes('空间材质'))?.textContent?.trim() ?? '',
  cards: document.querySelectorAll('.material-card').length,
  body: document.querySelector('.inspector-scroll')?.innerText?.slice(0, 700) ?? '',
}))()`);
await shot('material-selected.png');

// 先回到 100%，再缩三档到 51%，让整张画板和底部八材质都在视野里。
await ev(`document.querySelector('.zoom-value')?.click()`);
await sleep(700);
for (let step = 0; step < 3; step += 1) {
  await ev(`document.querySelector('button[title="缩小"]')?.click()`);
  await sleep(500);
}
await sleep(700);
await ev(`document.querySelector('.minimap')?.style.setProperty('display', 'none')`);
await sleep(300);
await shot('material-gallery.png');
console.log(JSON.stringify({ selection, state }, null, 2));
ws.close();

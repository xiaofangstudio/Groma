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

// 若启动时停在欢迎页，直接从最近工程进入路径自检工程。
for (let i = 0; i < 20; i += 1) {
  if (!(await ev(`Boolean(document.querySelector('.welcome'))`))) break;
  const opened = await ev(`(() => {
    const card = [...document.querySelectorAll('.recent-card')]
      .find((item) => item.querySelector('.recent-name')?.textContent?.includes('路径自检'));
    if (!card) return false;
    card.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    return true;
  })()`);
  if (opened) {
    await sleep(700);
    break;
  }
  await sleep(250);
}

await ev(`document.querySelector('.layer-row[data-node-id="frame-1"] .layer-caret')?.click()`);
await sleep(500);
await ev(`document.querySelector('.layer-row[data-node-id="path-glass"]')?.click()`);
await sleep(800);
await ev(`(() => {
  const tab = [...document.querySelectorAll('.inspector-tab')].find((item) => item.title.startsWith('样式'));
  tab?.click();
})()`);
await sleep(900);

if (process.env.MATERIAL_FIT === '1') {
  await ev(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2', key: '2', shiftKey: true, bubbles: true }))`);
  await sleep(700);
}

const zoomLevel = Number(process.env.MATERIAL_ZOOM || 0);
if (zoomLevel > 0) {
  await ev(`document.querySelector('.zoom-value')?.click()`);
  await sleep(250);
  const steps = Math.round(Math.log(zoomLevel / 100) / Math.log(1.25));
  for (let i = 0; i < steps; i += 1) {
    await ev(`[...document.querySelectorAll('.zoom-btn')].find((b) => b.title === '放大')?.click()`);
    await sleep(180);
  }
  await sleep(500);
}

const state = await ev(`(() => ({
  title: document.querySelector('.ins-title')?.textContent?.trim() ?? '',
  material: [...document.querySelectorAll('.ins-title')].find((item) => item.textContent?.includes('空间材质'))?.textContent?.trim() ?? '',
  cards: document.querySelectorAll('.material-card').length,
  body: document.querySelector('.inspector-scroll')?.innerText?.slice(0, 700) ?? '',
}))()`);
await shot('path-material-inspector.png');
console.log(JSON.stringify(state));
ws.close();

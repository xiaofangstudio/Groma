import fs from 'node:fs';

const port = process.env.CDP_PORT || '9387';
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
await send('Runtime.enable');
await sleep(1200);
await ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '布尔测试板');
  row?.querySelector('.layer-caret')?.click();
})()`);
await sleep(400);
await ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '并集 1');
  row?.querySelector('.layer-name')?.click();
})()`);
await sleep(800);
const out = await ev(`(() => {
  const els = [...document.querySelectorAll('.canvas-area *')].filter((el) => {
    const r = el.getBoundingClientRect();
    return r.bottom > 500 && r.top < 540 && r.width > 100 && r.width < 500 && getComputedStyle(el).backgroundColor === 'rgb(255, 255, 255)';
  }).slice(0, 6).map((el) => {
    const r = el.getBoundingClientRect();
    return { cls: el.className?.toString().slice(0, 60), text: (el.textContent ?? '').trim().slice(0, 20), top: +r.top.toFixed(0), h: +r.height.toFixed(0), w: +r.width.toFixed(0) };
  });
  const tips = [...document.querySelectorAll('.canvas-tip')].map((el) => ({ cls: el.className, display: getComputedStyle(el).display, text: el.textContent.trim().slice(0, 24) }));
  return { els, tips };
})()`);
console.log(JSON.stringify(out, null, 1));
ws.close();

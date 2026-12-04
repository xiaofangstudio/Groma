import fs from 'node:fs';
import path from 'node:path';

// 列出当前窗口里所有按钮/可点入口，用于定位 UI 审计选择器。
const port = process.env.CDP_PORT || '9330';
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
await send('Page.enable');
await sleep(900);

const buttons = await ev(`(() => [...document.querySelectorAll('button')].map((b) => ({
  cls: b.className,
  title: b.title || '',
  text: (b.textContent || '').trim().slice(0, 24),
  aria: b.getAttribute('aria-label') || '',
})))()`);
fs.writeFileSync(path.resolve('shots', '_buttons.json'), JSON.stringify(buttons, null, 1));
console.log(JSON.stringify({ count: buttons.length }));
ws.close();

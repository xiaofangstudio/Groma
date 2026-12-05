import fs from 'node:fs';

const port = process.env.CDP_PORT || '9384';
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
  if (await ev(`document.querySelectorAll('.layer-row').length >= 1`)) break;
  await sleep(300);
}
const out = {};
await ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '布尔测试板');
  row?.querySelector('.layer-caret')?.click();
})()`);
await sleep(500);
out.multi = await ev(`(() => {
  const pick = (name, ctrl) => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === name);
    row?.querySelector('.layer-name')?.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: ctrl }));
  };
  pick('矩形 A', false);
  pick('矩形 B', true);
  pick('圆形 C', true);
  return true;
})()`);
await sleep(900);
out.bar = await ev(`(() => {
  const bar = document.querySelector('.boolean-bar');
  if (!bar) return null;
  const r = bar.getBoundingClientRect();
  return {
    w: +r.width.toFixed(0), h: +r.height.toFixed(0), top: +r.top.toFixed(0), left: +r.left.toFixed(0),
    bg: getComputedStyle(bar).backgroundColor,
    labels: [...bar.querySelectorAll('button')].map((b) => (b.title || b.textContent || '').trim().slice(0, 8)),
    selected: document.querySelectorAll('.layer-row.is-selected, .layer-row[aria-selected="true"]').length,
  };
})()`);
await shot('w-bool-1.png');
out.union = await ev(`(() => {
  const bar = document.querySelector('.boolean-bar');
  const btn = bar ? [...bar.querySelectorAll('button')].find((b) => /联合|合并|union/i.test(b.title + b.textContent)) ?? bar.querySelector('button') : null;
  if (!btn) return false;
  btn.click();
  return btn.title || btn.textContent.trim();
})()`);
await sleep(1200);
out.afterUnion = await ev(`(() => ({
  rows: [...document.querySelectorAll('.layer-row .layer-name')].map((el) => el.textContent.trim()).slice(0, 8),
  bar: !!document.querySelector('.boolean-bar'),
}))()`);
await shot('w-bool-2.png');
console.log(JSON.stringify(out, null, 1));
ws.close();

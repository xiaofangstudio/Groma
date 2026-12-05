import fs from 'node:fs';

const port = process.env.CDP_PORT || '9390';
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
  for (const name of ['电视开屏', '桌面官网', '手机落地页']) {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === name);
    row?.querySelector('.layer-caret')?.click();
  }
})()`);
await sleep(500);
await ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '主图');
  row?.querySelector('.layer-name')?.click();
})()`);
await sleep(600);

// 效果面板
out.addEffect = await ev(`(() => {
  const el = document.querySelector('.inspector-scroll');
  if (el) el.scrollTop = el.scrollHeight;
  return true;
})()`);
await sleep(300);
await ev(`(() => {
  const btn = [...document.querySelectorAll('.inspector-scroll button')].find((b) => /添加效果|添加阴影/.test(b.textContent ?? ''));
  btn?.click();
})()`);
await sleep(600);
await ev(`(() => { const el = document.querySelector('.inspector-scroll'); if (el) el.scrollTop = el.scrollHeight; })()`);
await sleep(300);
out.effectPanel = await ev(`(() => {
  const secs = [...document.querySelectorAll('.ins-section')].map((s) => s.querySelector('.ins-title')?.textContent?.trim()).filter(Boolean);
  return secs.slice(0, 14);
})()`);
await shot('z-effect.png');

// 变量弹窗 → 导入
await ev(`(() => {
  const btn = [...document.querySelectorAll('.version-btn')].find((b) => (b.textContent ?? '').includes('变量'));
  btn?.click();
})()`);
await sleep(700);
out.varDialog = await ev(`(() => {
  const card = document.querySelector('.variables-card, .modal-card');
  if (!card) return null;
  const r = card.getBoundingClientRect();
  return { w: +r.width.toFixed(0), h: +r.height.toFixed(0), buttons: [...card.querySelectorAll('button')].map((b) => b.textContent.trim()).slice(0, 14) };
})()`);
await shot('z-vars.png');
await ev(`(() => {
  const card = document.querySelector('.variables-card, .modal-card');
  const btn = card ? [...card.querySelectorAll('button')].find((b) => /导入/.test(b.textContent ?? '')) : null;
  btn?.click();
})()`);
await sleep(700);
out.importDialog = await ev(`(() => {
  const cards = [...document.querySelectorAll('.modal-card')];
  const top = cards[cards.length - 1];
  if (!top) return null;
  const r = top.getBoundingClientRect();
  return { cls: top.className, w: +r.width.toFixed(0), h: +r.height.toFixed(0), text: top.textContent.replace(/\\s+/g, ' ').slice(0, 90) };
})()`);
await shot('z-import.png');
console.log(JSON.stringify(out, null, 1));
ws.close();

import fs from 'node:fs';

const port = process.env.CDP_PORT || '9391';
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
await sleep(700);
// 把「描边」整块滚到视口中部
const scrolled = await ev(`(() => {
  const secs = [...document.querySelectorAll('.ins-section')];
  const sec = secs.find((s) => /描边/.test(s.querySelector('.ins-title')?.textContent ?? ''));
  if (!sec) return null;
  sec.scrollIntoView({ block: 'center' });
  return sec.querySelector('.ins-title')?.textContent ?? '';
})()`);
await sleep(400);
const info = await ev(`(() => {
  const btn = document.querySelector('.wide-action.is-add');
  if (!btn) return null;
  const cs = getComputedStyle(btn);
  const r = btn.getBoundingClientRect();
  return {
    text: btn.textContent.trim(),
    borderStyle: cs.borderTopStyle,
    borderColor: cs.borderTopColor,
    justify: cs.justifyContent,
    color: cs.color,
    fontSize: cs.fontSize,
    w: +r.width.toFixed(1),
    h: +r.height.toFixed(1),
    top: +r.top.toFixed(1),
    bottom: +r.bottom.toFixed(1),
    inView: r.top >= 0 && r.bottom <= innerHeight,
    viewport: [innerWidth, innerHeight],
  };
})()`);
await shot('z-stroke-add.png');
console.log(JSON.stringify({ scrolled, info }, null, 1));
ws.close();

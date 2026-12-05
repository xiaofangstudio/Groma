import fs from 'node:fs';

const port = process.env.CDP_PORT || '9380';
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
for (let i = 0; i < 40; i += 1) {
  if (await ev(`document.querySelectorAll('.layer-row').length >= 3`)) break;
  await sleep(300);
}
await ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '桌面官网');
  row?.querySelector('.layer-name')?.click();
})()`);
await sleep(600);
const out = await ev(`(() => {
  const secs = [...document.querySelectorAll('.ins-section')];
  return {
    count: secs.length,
    items: secs.slice(0, 10).map((s) => {
      const title = s.querySelector('.ins-title, .ins-title-row .ins-title');
      const cs = title ? getComputedStyle(title) : null;
      const scs = getComputedStyle(s);
      return {
        title: title?.textContent?.trim().slice(0, 12) ?? null,
        fs: cs?.fontSize, fw: cs?.fontWeight, color: cs?.color, ls: cs?.letterSpacing,
        pad: scs.padding, border: scs.borderBottomWidth + ' ' + scs.borderBottomColor,
        headInRow: !!s.querySelector('.ins-title-row'),
      };
    }),
  };
})()`);
console.log(JSON.stringify(out, null, 1));
ws.close();

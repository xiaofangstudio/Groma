import fs from 'node:fs';

const port = process.env.CDP_PORT || '9363';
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
await sleep(900);
for (let i = 0; i < 40; i += 1) {
  if (await ev(`document.querySelectorAll('.layer-row').length >= 3`)) break;
  await sleep(300);
}
const report = {};

// 1) 右键菜单
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 620, y: 430, button: 'right', buttons: 2, clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 620, y: 430, button: 'right', buttons: 0, clickCount: 1 });
await sleep(500);
report.menu = await ev(`(() => {
  const el = document.querySelector('.canvas-context-menu');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const k = el.querySelector('kbd');
  const ks = k ? getComputedStyle(k) : null;
  const first = el.querySelector('.canvas-context-head');
  const fr = first?.getBoundingClientRect();
  return {
    top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1), h: +r.height.toFixed(1),
    vh: innerHeight, scrollH: el.scrollHeight,
    headVisible: fr ? fr.top >= r.top - 0.5 : null,
    parent: el.parentElement?.tagName,
    kbdBorder: ks?.borderTopWidth, kbdHeight: ks?.height,
    items: el.querySelectorAll('.canvas-context-item').length,
  };
})()`);
await shot('n-ctx.png');
await ev(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
await sleep(250);

// 2) 文本对齐组
await ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '桌面官网');
  row?.querySelector('.layer-caret')?.click();
})()`);
await sleep(300);
await ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '副标题');
  row?.querySelector('.layer-name')?.click();
})()`);
await sleep(500);
await ev(`(() => {
  const el = document.querySelector('.inspector-scroll');
  const target = [...document.querySelectorAll('.inspector-scroll *')].find((n) => n.textContent?.trim() === '文本');
  if (el) el.scrollTop = 380;
})()`);
await sleep(400);
report.align = await ev(`(() => {
  const rows = [...document.querySelectorAll('.text-align-row')];
  return rows.map((row) => ({
    cols: getComputedStyle(row).gridTemplateColumns,
    n: row.children.length,
    rowTop: +row.getBoundingClientRect().top.toFixed(1),
    rowH: +row.getBoundingClientRect().height.toFixed(1),
  }));
})()`);
await shot('n-text.png');

// 3) 微调步长
await ev(`window.dispatchEvent(new CustomEvent('groma:nudge'))`);
await sleep(450);
report.nudge = await ev(`(() => {
  const card = document.querySelector('.nudge-card');
  if (!card) return null;
  return {
    w: +card.getBoundingClientRect().width.toFixed(1),
    fields: [...card.querySelectorAll('.rename-input')].map((f) => {
      const span = f.querySelector('span');
      const input = f.querySelector('input');
      return {
        label: span?.textContent?.trim(),
        spanW: +span.getBoundingClientRect().width.toFixed(1),
        spanH: +span.getBoundingClientRect().height.toFixed(1),
        inputX: +input.getBoundingClientRect().left.toFixed(1),
        inputW: +input.getBoundingClientRect().width.toFixed(1),
      };
    }),
  };
})()`);
await shot('n-nudge.png');
console.log(JSON.stringify(report, null, 1));
ws.close();

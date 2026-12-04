import fs from 'node:fs';

const port = process.env.CDP_PORT || '9361';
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
await ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '桌面官网');
  row?.querySelector('.layer-caret')?.click();
})()`);
await sleep(300);
await ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '主图');
  row?.querySelector('.layer-name')?.click();
})()`);
await sleep(400);

const report = {};
report.viewport = await ev(`({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio })`);
report.swatch = await ev(`(() => {
  const el = document.querySelector('.fill-row-swatch');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  return { w: +r.width.toFixed(1), h: +r.height.toFixed(1), radius: cs.borderRadius, bg: cs.backgroundImage.slice(0, 60) };
})()`);
report.textAlign = await ev(`(() => {
  const rows = [...document.querySelectorAll('.text-align-row')];
  return rows.map((row) => ({ cols: getComputedStyle(row).gridTemplateColumns, n: row.children.length }));
})()`);
report.toast = await ev(`(() => {
  const el = document.querySelector('.toast');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  return { w: +r.width.toFixed(1), h: +r.height.toFixed(1), bg: cs.backgroundColor, color: getComputedStyle(el.querySelector('strong') ?? el).color };
})()`);

// 打开右键菜单，测量裁切与祖先链
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 620, y: 430, button: 'right', buttons: 2, clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 620, y: 430, button: 'right', buttons: 0, clickCount: 1 });
await sleep(450);
report.menu = await ev(`(() => {
  const el = document.querySelector('.canvas-context-menu');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const chain = [];
  let p = el.parentElement;
  while (p && chain.length < 6) {
    const cs = getComputedStyle(p);
    chain.push({ cls: p.className?.toString().slice(0, 40), overflow: cs.overflow, transform: cs.transform === 'none' ? 'none' : 'yes', pos: cs.position });
    p = p.parentElement;
  }
  return {
    top: +r.top.toFixed(1), left: +r.left.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1),
    scrollTop: el.scrollTop, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight,
    items: el.querySelectorAll('.canvas-context-item').length, chain,
  };
})()`);
await ev(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);

// 微调弹窗
await ev(`window.dispatchEvent(new CustomEvent('groma:nudge'))`);
await sleep(450);
report.nudge = await ev(`(() => {
  const card = document.querySelector('.nudge-card');
  if (!card) return null;
  const grid = card.querySelector('.nudge-grid');
  return {
    gridCols: grid ? getComputedStyle(grid).gridTemplateColumns : null,
    fields: [...card.querySelectorAll('.field')].map((f) => {
      const label = f.querySelector('.field-label');
      const input = f.querySelector('input');
      const lr = label?.getBoundingClientRect();
      const ir = input?.getBoundingClientRect();
      return {
        text: label?.textContent?.trim(),
        labelW: lr ? +lr.width.toFixed(1) : null,
        labelH: lr ? +lr.height.toFixed(1) : null,
        inputW: ir ? +ir.width.toFixed(1) : null,
        inputH: ir ? +ir.height.toFixed(1) : null,
      };
    }),
  };
})()`);
await shot('m-nudge.png');
console.log(JSON.stringify(report, null, 1));
ws.close();

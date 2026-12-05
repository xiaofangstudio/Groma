import fs from 'node:fs';

const port = process.env.CDP_PORT || '9416';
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
const mouse = async (type, x, y, buttons = 0) => {
  await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 });
};
const drag = async (from, to) => {
  await mouse('mousePressed', from.x, from.y, 1);
  for (let i = 1; i <= 10; i += 1) {
    await mouse('mouseMoved', from.x + ((to.x - from.x) * i) / 10, from.y + ((to.y - from.y) * i) / 10, 1);
    await sleep(24);
  }
  await mouse('mouseReleased', to.x, to.y, 0);
  await sleep(240);
};
const rect = (sel) => ev(`(() => { const el = document.querySelector('${sel}'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);

await send('Runtime.enable');
await send('Page.enable');
await sleep(1500);
for (let i = 0; i < 50; i += 1) {
  if (await ev(`document.querySelectorAll('.layer-row').length >= 1`)) break;
  await sleep(300);
}
await ev(`['variables','find','export','version','rename','nudge'].forEach((k) => localStorage.removeItem('groma.window.' + k)); true`);
await ev(`document.querySelectorAll('.layer-row')[0]?.click(); true`);
await sleep(300);
await ev(`document.querySelector('button[title="变量与多 Mode"]')?.click(); true`);
await sleep(800);
let win = await rect('.float-window');
const corner = { x: win.x + win.w - 4, y: win.y + win.h - 4 };
await drag(corner, { x: corner.x - 150, y: corner.y - 90 });
await drag({ x: win.x + 300, y: win.y + 26 }, { x: win.x + 560, y: win.y + 160 });
await sleep(300);
const out = {};
out.vars = await rect('.float-window');
out.varsOverflow = await ev(`(() => { const w = document.querySelector('.float-window'); return { x: w.scrollWidth - w.clientWidth, y: w.scrollHeight - w.clientHeight }; })()`);
await shot('fx-float-vars.png');
await ev(`document.querySelector('.float-window .dialog-close')?.click(); true`);
await sleep(400);
await ev(`document.querySelector('button[title^="导出"]')?.click(); true`);
await sleep(800);
out.export = await rect('.float-window');
out.exportOpened = await ev(`!!document.querySelector('.export-card')`);
out.exportOverflow = await ev(`(() => { const w = document.querySelector('.float-window'); const b = w?.querySelector('.export-body'); return { winX: w ? w.scrollWidth - w.clientWidth : null, bodyY: b ? b.scrollHeight - b.clientHeight : null }; })()`);
await shot('fx-float-export.png');
await ev(`window.dispatchEvent(new CustomEvent('groma:find-replace')); true`);
await sleep(600);
win = await rect('.float-window:last-of-type');
out.windows = await ev(`document.querySelectorAll('.float-window').length`);
await shot('fx-float-export-find.png');
console.log(JSON.stringify(out, null, 2));
ws.close();

import fs from 'node:fs';

const port = process.env.CDP_PORT || '9406';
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
  for (let i = 1; i <= 8; i += 1) {
    const x = from.x + ((to.x - from.x) * i) / 8;
    const y = from.y + ((to.y - from.y) * i) / 8;
    await mouse('mouseMoved', x, y, 1);
    await sleep(30);
  }
  await mouse('mouseReleased', to.x, to.y, 0);
  await sleep(250);
};
const rectOf = (sel) => ev(`(() => { const el = document.querySelector('${sel}'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);

await send('Runtime.enable');
await send('Page.enable');
await sleep(1400);
for (let i = 0; i < 50; i += 1) {
  if (await ev(`document.querySelectorAll('.layer-row').length >= 1`)) break;
  await sleep(300);
}
await ev(`localStorage.removeItem('groma.window.variables'); localStorage.removeItem('groma.window.find'); true`);
const out = {};
out.opened = await ev(`(() => { const btn = document.querySelector('button[title="变量与多 Mode"]'); if (!btn) return false; btn.click(); return true; })()`);
await sleep(900);
out.backdrop = await ev(`document.querySelectorAll('.modal-backdrop').length`);
out.before = await rectOf('.float-window');
out.drag = await drag(
  { x: out.before.x + 300, y: out.before.y + 28 },
  { x: out.before.x + 300 - 190, y: out.before.y + 28 + 96 },
);
out.afterDrag = await rectOf('.float-window');
const corner = { x: out.afterDrag.x + out.afterDrag.w - 4, y: out.afterDrag.y + out.afterDrag.h - 4 };
await drag(corner, { x: corner.x + 120, y: corner.y + 90 });
out.afterResize = await rectOf('.float-window');
await drag({ x: out.afterResize.x + 260, y: out.afterResize.y + 26 }, { x: out.afterResize.x + 760, y: out.afterResize.y + 426 });
out.afterMoveDown = await rectOf('.float-window');
out.stored = await ev(`(() => { try { return JSON.parse(localStorage.getItem('groma.window.variables') || 'null'); } catch { return 'bad'; } })()`);
out.overflow = await ev(`(() => {
  const win = document.querySelector('.float-window');
  if (!win) return null;
  const body = win.querySelector('.variables-body');
  return {
    winX: win.scrollWidth - win.clientWidth,
    bodyX: body ? body.scrollWidth - body.clientWidth : null,
    head: !!win.querySelector('.variables-head'),
  };
})()`);
await shot('fx-vars-window.png');
out.findOpened = await ev(`(() => { window.dispatchEvent(new CustomEvent('groma:find-replace')); return true; })()`);
await sleep(700);
out.windows = await ev(`document.querySelectorAll('.float-window').length`);
out.noBackdrop = await ev(`document.querySelectorAll('.modal-backdrop').length`);
out.canvasHit = await ev(`(() => {
  const canvas = document.querySelector('canvas');
  if (!canvas) return null;
  const r = canvas.getBoundingClientRect();
  const el = document.elementFromPoint(r.x + 40, r.y + 110);
  return { inWindow: !!el?.closest('.float-window'), tag: el?.className ?? el?.tagName ?? null };
})()`);
await shot('fx-two-windows.png');
console.log(JSON.stringify(out, null, 2));
ws.close();

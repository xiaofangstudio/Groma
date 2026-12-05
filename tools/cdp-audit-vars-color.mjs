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
const out = {};
out.opened = await ev(`(() => {
  const btn = document.querySelector('button[title="变量与多 Mode"]');
  btn?.click();
  return !!btn;
})()`);
await sleep(800);
out.dialog = await ev(`(() => !!document.querySelector('.variables-dialog, .variables-shell, .variables-body, .variables-row, .variables-add-row'))()`);
out.collection = await ev(`(() => { const btn = [...document.querySelectorAll('button')].find((b) => /新建变量集合/.test(b.textContent ?? '')); if (!btn) return false; btn.click(); return true; })()`);
await sleep(700);
// 没变量就先建一个颜色变量
out.created = await ev(`(() => {
  const input = document.querySelector('.variables-add-row input');
  if (!input) return 'no-input';
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, '品牌色');
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return 'typed';
})()`);
await sleep(200);
out.added = await ev(`(() => {
  const btn = [...document.querySelectorAll('.variables-add-row button')].find((b) => /新增变量/.test(b.textContent ?? ''));
  if (!btn) return false;
  btn.click();
  return true;
})()`);
await sleep(700);
out.rows = await ev(`(() => ({ n: document.querySelectorAll('.variables-row').length, code: document.querySelector('.variables-color code')?.textContent ?? null }))()`);
out.clicked = await ev(`(() => {
  const el = document.querySelector('.variables-swatch');
  if (!el) return false;
  el.click();
  return true;
})()`);
await sleep(600);
out.popover = await ev(`(() => {
  const box = document.querySelector('.color-popover');
  if (!box) return null;
  const r = box.getBoundingClientRect();
  return { w: Math.round(r.width), h: Math.round(r.height), l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight };
})()`);
out.sv = await ev(`(() => {
  const el = document.querySelector('.color-sv');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { l: r.left, t: r.top, w: r.width, h: r.height };
})()`);
if (out.sv) {
  const from = { x: out.sv.l + out.sv.w * 0.8, y: out.sv.t + out.sv.h * 0.25 };
  const to = { x: out.sv.l + out.sv.w * 0.3, y: out.sv.t + out.sv.h * 0.8 };
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: from.x, y: from.y, button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 6; i += 1) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x + ((to.x - from.x) * i) / 6, y: from.y + ((to.y - from.y) * i) / 6, button: 'left', buttons: 1 });
    await sleep(40);
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: to.x, y: to.y, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(400);
}
out.afterDrag = await ev(`(() => ({ popHex: document.querySelector('.color-pop-hex')?.value ?? null, row: document.querySelector('.variables-color code')?.textContent ?? null }))()`);
await shot('ad-vars-color.png');
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await sleep(500);
out.afterClose = await ev(`(() => ({ closed: !document.querySelector('.color-popover'), row: document.querySelector('.variables-color code')?.textContent ?? null }))()`);
console.log(JSON.stringify(out, null, 1));
ws.close();


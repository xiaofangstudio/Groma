import fs from 'node:fs';

const port = process.env.CDP_PORT || '9360';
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
const key = async (k, code, vk, modifiers = 0) => {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk, modifiers });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, modifiers });
  await sleep(300);
};
const scrollInspector = async (to) => {
  await ev(`(() => { const el = document.querySelector('.inspector-scroll'); if (!el) return false; el.scrollTop = ${to === 'end' ? 'el.scrollHeight' : to}; return el.scrollTop; })()`);
  await sleep(300);
};
const selectRow = async (name) => ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === ${JSON.stringify(name)});
  if (!row) return false;
  row.querySelector('.layer-name')?.click();
  return true;
})()`);

await send('Runtime.enable');
await send('Page.enable');
await sleep(900);
for (let i = 0; i < 40; i += 1) {
  if (await ev(`document.querySelectorAll('.layer-row').length >= 3`)) break;
  await sleep(300);
}

const report = {};

// 画板：设计面板上下两屏
report.frame = await selectRow('桌面官网');
await sleep(500);
await scrollInspector(0);
await shot('p-frame-top.png');
await scrollInspector(420);
await shot('p-frame-mid.png');
await scrollInspector('end');
await shot('p-frame-end.png');

// 矩形：填充/描边/效果
await ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '桌面官网');
  row?.querySelector('.layer-caret')?.click();
  return true;
})()`);
await sleep(350);
report.rect = await selectRow('主图');
await sleep(500);
await scrollInspector(0);
await shot('p-rect-top.png');
await scrollInspector(360);
await shot('p-rect-mid.png');
await scrollInspector('end');
await shot('p-rect-end.png');

// 文本：文字面板
report.text = await selectRow('副标题');
await sleep(500);
await scrollInspector(0);
await shot('p-text-top.png');
await scrollInspector(340);
await shot('p-text-mid.png');
await scrollInspector('end');
await shot('p-text-end.png');

// 微调步长弹窗
await ev(`window.dispatchEvent(new CustomEvent('groma:nudge'))`);
await sleep(500);
report.nudge = await ev(`!!document.querySelector('.nudge-card')`);
await shot('p-nudge.png');
await key('Escape', 'Escape', 27);

// 画布右键菜单
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 620, y: 430, button: 'right', buttons: 2, clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 620, y: 430, button: 'right', buttons: 0, clickCount: 1 });
await sleep(450);
report.ctx = await ev(`!!document.querySelector('.canvas-context-menu')`);
await shot('p-ctx.png');
await key('Escape', 'Escape', 27);

// toast
await ev(`window.dispatchEvent(new CustomEvent('groma:toast', { detail: '已复制 PNG 2x · 主图' }))`);
await sleep(400);
report.toast = await ev(`!!document.querySelector('.toast')`);
await shot('p-toast.png');

console.log(JSON.stringify(report));
ws.close();

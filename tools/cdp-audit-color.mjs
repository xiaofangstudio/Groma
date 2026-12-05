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
const drag = async (from, to) => {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x, y: from.y, button: 'none', buttons: 0 });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: from.x, y: from.y, button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 6; i += 1) {
    await send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: from.x + ((to.x - from.x) * i) / 6,
      y: from.y + ((to.y - from.y) * i) / 6,
      button: 'left',
      buttons: 1,
    });
    await sleep(40);
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: to.x, y: to.y, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(300);
};
const pickerDrag = async (selector, from, to) => ev(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)});
  if (!el) return false;
  const r = el.getBoundingClientRect();
  const pt = (rx, ry) => ({ clientX: r.left + r.width * rx, clientY: r.top + r.height * ry, pointerId: 1, bubbles: true, cancelable: true });
  el.dispatchEvent(new PointerEvent('pointerdown', pt(${from.x}, ${from.y})));
  for (let i = 1; i <= 6; i += 1) {
    const rx = ${from.x} + ((${to.x} - ${from.x}) * i) / 6;
    const ry = ${from.y} + ((${to.y} - ${from.y}) * i) / 6;
    el.dispatchEvent(new PointerEvent('pointermove', pt(rx, ry)));
  }
  el.dispatchEvent(new PointerEvent('pointerup', pt(${to.x}, ${to.y})));
  return true;
})()`);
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
  const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '按钮');
  row?.querySelector('.layer-name')?.click();
})()`);
await sleep(700);
const out = {};
out.fillTitle = await ev(`(() => {
  const secs = [...document.querySelectorAll('.ins-section')];
  const sec = secs.find((s) => /填充/.test(s.querySelector('.ins-title')?.textContent ?? ''));
  if (!sec) return null;
  sec.scrollIntoView({ block: 'center' });
  return sec.querySelector('.ins-title')?.textContent ?? '';
})()`);
await sleep(350);
const before = await ev(`(() => {
  const input = document.querySelector('.hex-input');
  return input ? input.value : null;
})()`);
out.opened = await ev(`(() => {
  const el = document.querySelector('.color-swatch');
  if (!el) return false;
  el.click();
  return true;
})()`);
if (!out.opened) throw new Error('没有找到取色块');
await sleep(600);
out.popover = await ev(`(() => {
  const box = document.querySelector('.color-popover');
  if (!box) return null;
  const r = box.getBoundingClientRect();
  const sv = box.querySelector('.color-sv').getBoundingClientRect();
  const hue = box.querySelector('.color-hue').getBoundingClientRect();
  return {
    w: Math.round(r.width), h: Math.round(r.height),
    l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom),
    inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
    sv: { l: sv.left, t: sv.top, w: sv.width, h: sv.height },
    hue: { l: hue.left, t: hue.top, w: hue.width, h: hue.height },
    alpha: !!box.querySelector('.color-alpha-track'),
    recentEmpty: !!box.querySelector('.color-recent-empty'),
  };
})()`);
if (!out.popover) throw new Error('取色浮层没有打开');
// 在饱和度面板里拖到偏左下 → 深一些的蓝色
out.svDrag = await pickerDrag('.color-sv', { x: 0.85, y: 0.2 }, { x: 0.42, y: 0.72 });
await sleep(300);
out.afterSv = await ev(`(() => ({
  hex: document.querySelector('.color-pop-hex')?.value ?? null,
  field: document.querySelector('.hex-input')?.value ?? null,
  swatch: getComputedStyle(document.querySelector('.color-swatch-fill')).backgroundColor,
}))()`);
await shot('ab-color-picker.png');
// 拖色相条
out.hueDrag = await pickerDrag('.color-hue', { x: 0.15, y: 0.5 }, { x: 0.62, y: 0.5 });
await sleep(300);
out.afterHue = await ev(`(() => ({
  hex: document.querySelector('.color-pop-hex')?.value ?? null,
  field: document.querySelector('.hex-input')?.value ?? null,
}))()`);
// 点最近使用里的第一个色块
out.recentCount = await ev(`(() => ({ n: document.querySelectorAll('.color-recent-item').length }))()`);
// Esc 关闭并确认节点色值已经落到检查器
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await sleep(400);
out.closed = await ev(`(() => !document.querySelector('.color-popover'))()`);
out.before = before;
out.final = await ev(`(() => ({ hex: document.querySelector('.hex-input')?.value ?? null, row: (() => { const sec = [...document.querySelectorAll('.ins-section')].find((s) => /填充/.test(s.querySelector('.ins-title')?.textContent ?? '')); return sec?.innerText.replace(/\\n+/g, ' | ').slice(0, 80); })() }))()`);
await shot('ab-color-after.png');
console.log(JSON.stringify(out, null, 1));
ws.close();



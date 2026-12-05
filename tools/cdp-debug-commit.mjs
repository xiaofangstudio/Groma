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
const fillText = () => ev(`(() => {
  const sec = [...document.querySelectorAll('.ins-section')].find((s) => /填充/.test(s.querySelector('.ins-title')?.textContent ?? ''));
  return sec?.innerText.replace(/\\n+/g, ' | ').slice(0, 120) ?? null;
})()`);
await send('Runtime.enable');
await sleep(1000);
for (let i = 0; i < 40; i += 1) {
  if (await ev(`document.querySelectorAll('.layer-row').length >= 1`)) break;
  await sleep(250);
}
await ev(`(() => {
  for (const name of ['电视开屏', '桌面官网', '手机落地页']) {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === name);
    row?.querySelector('.layer-caret')?.click();
  }
})()`);
await sleep(500);
const pick = (name) => ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === ${JSON.stringify(name)});
  row?.querySelector('.layer-name')?.click();
  return !!row;
})()`);
await pick('按钮');
await sleep(600);
const out = { before: await fillText() };
out.clicked = await ev(`(() => { const el = document.querySelector('.color-swatch'); el?.click(); return !!el; })()`);
await sleep(500);
out.commit = await ev(`(() => {
  const el = document.querySelector('.color-sv');
  if (!el) return 'no-sv';
  const r = el.getBoundingClientRect();
  const pt = (rx, ry) => ({ clientX: r.left + r.width * rx, clientY: r.top + r.height * ry, pointerId: 1, bubbles: true, cancelable: true });
  el.dispatchEvent(new PointerEvent('pointerdown', pt(0.9, 0.1)));
  el.dispatchEvent(new PointerEvent('pointermove', pt(0.5, 0.5)));
  el.dispatchEvent(new PointerEvent('pointerup', pt(0.2, 0.9)));
  return document.querySelector('.color-pop-hex')?.value ?? 'none';
})()`);
await sleep(500);
out.afterDrag = await fillText();
out.escape = await ev(`(() => {
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  return !document.querySelector('.color-popover');
})()`);
await pick('副标题');
await sleep(400);
await pick('按钮');
await sleep(500);
out.afterReselect = await fillText();
console.log(JSON.stringify(out, null, 1));
ws.close();

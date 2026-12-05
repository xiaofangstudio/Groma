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
  return sec?.innerText.replace(/\\n+/g, ' | ').slice(0, 110) ?? null;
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
await sleep(400);
await ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '按钮');
  row?.querySelector('.layer-name')?.click();
})()`);
await sleep(500);
const out = { before: await fillText() };
const box = await ev(`(() => {
  const input = document.querySelector('.hex-input');
  if (!input) return null;
  input.scrollIntoView({ block: 'center' });
  const r = input.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
})()`);
await sleep(300);
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', buttons: 1, clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', buttons: 0, clickCount: 1 });
await sleep(200);
out.focused = await ev(`(() => document.activeElement?.className ?? null)()`);
await ev(`(() => document.activeElement?.select?.())()`);
await send('Input.insertText', { text: '#123456' });
await sleep(200);
out.typedValue = await ev(`(() => document.querySelector('.hex-input')?.value ?? null)()`);
await ev(`(() => document.activeElement?.blur?.())()`);
await sleep(700);
out.after = await fillText();
await ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '副标题');
  row?.querySelector('.layer-name')?.click();
})()`);
await sleep(300);
await ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '按钮');
  row?.querySelector('.layer-name')?.click();
})()`);
await sleep(500);
out.afterReselect = await fillText();
console.log(JSON.stringify(out, null, 1));
ws.close();

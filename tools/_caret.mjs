const port = process.env.CDP_PORT || '9364';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0;
const pending = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const send = (method, params = {}) => new Promise((res) => { const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
const click = async (x, y) => {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
};
const dblclick = async (x, y) => {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 2 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 2 });
};
await sleep(2600);
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 't', code: 'KeyT', windowsVirtualKeyCode: 84 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 't', code: 'KeyT', windowsVirtualKeyCode: 84 });
await click(400, 300);
await sleep(400);
await send('Input.insertText', { text: '小方字体工作室' });
await sleep(360);
await evaluate(`(() => { document.querySelector('.canvas-text-edit')?.blur(); return true; })()`);
await sleep(420);
const rect = await evaluate(`(() => {
  const name = [...document.querySelectorAll('.layer-row')].find((r) => /小方/.test(r.textContent || ''));
  name?.querySelector('.layer-name, .layer-row-name')?.click();
  return true;
})()`);
await sleep(260);
const box = await evaluate(`(() => {
  const panel = document.querySelector('.right-panel');
  return panel ? { w: Math.round(panel.getBoundingClientRect().width) } : null;
})()`);
// 点在文字中段（按比例估算屏幕坐标）
await dblclick(424, 302);
await sleep(480);
const caret = await evaluate(`(() => {
  const a = document.querySelector('.canvas-text-edit');
  return a ? { start: a.selectionStart, end: a.selectionEnd, len: a.value.length, active: document.activeElement === a } : null;
})()`);
console.log(JSON.stringify({ box, caret }));
ws.close();

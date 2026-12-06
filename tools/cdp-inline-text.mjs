const port = process.env.CDP_PORT || '9485';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = targets.find((t) => t.type === 'page');
  if (!page) throw new Error('没有页面目标');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let seq = 0;
  const pending = new Map();
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (!msg.id) return;
    const slot = pending.get(msg.id);
    if (!slot) return;
    pending.delete(msg.id);
    if (msg.error) slot.reject(new Error(msg.error.message)); else slot.resolve(msg.result);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    return res.result?.value;
  };
  const mouse = (type, x, y, clickCount, buttons = 1) => send('Input.dispatchMouseEvent', {
    type,
    x,
    y,
    button: 'left',
    buttons,
    clickCount,
  });
  await send('Runtime.enable');
  await sleep(2600);

  const point = await evaluate(`(() => {
    const host = document.querySelector('.canvas-host')?.getBoundingClientRect();
    if (!host) return null;
    const scale = Number((document.querySelector('.zoom-value')?.textContent ?? '100').replace('%', '')) / 100;
    const frame = { x: 80, y: 120, w: 386, h: 328 };
    const cx = host.left + (host.width + 20) / 2;
    const cy = host.top + (host.height + 20) / 2;
    return { scale, x: cx + (214 - (frame.x + frame.w / 2)) * scale, y: cy + (307 - (frame.y + frame.h / 2)) * scale };
  })()`);
  console.log('POINT', JSON.stringify(point));

  for (const clickCount of [1, 2]) {
    await mouse('mousePressed', point.x, point.y, clickCount);
    await mouse('mouseReleased', point.x, point.y, clickCount, 0);
    await sleep(120);
  }
  await sleep(500);
  console.log('EDITOR', JSON.stringify(await evaluate(`(() => {
    const el = document.querySelector('.canvas-text-edit');
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    return { value: el.value.slice(0, 30), w: Math.round(rect.width), h: Math.round(rect.height), focused: document.activeElement === el };
  })()`)));

  await send('Input.insertText', {
    text: '画布内直接双击就能改字，不用去右栏找输入框。输入时卡片会逐帧变高，松手后仍然完整换行。再补一句，让自动高度继续长高，验证实时回流；再加最后一句，观察画板底边跟着文字一起向下推。',
  });
  await sleep(900);
  console.log('LIVE', JSON.stringify(await evaluate(`(() => {
    const el = document.querySelector('.canvas-text-edit');
    const fields = Object.fromEntries([...document.querySelectorAll('.field')].filter((field) => ['X', 'Y', 'W', 'H'].includes(field.querySelector('.field-label')?.textContent ?? '')).map((field) => [field.querySelector('.field-label')?.textContent, field.querySelector('input')?.value]));
    return { value: el?.value ?? '', editorH: el ? Math.round(el.getBoundingClientRect().height) : 0, focused: document.activeElement === el, fields };
  })()`)));

  // 保持输入框聚焦，让截图直接看到画布内联编辑框与实时撑高的画板。
  console.log('FINAL', JSON.stringify(await evaluate(`(() => ({
    editor: !!document.querySelector('.canvas-text-edit'),
    selectionChrome: getComputedStyle(document.querySelector('.canvas-selection')).display,
    focused: document.activeElement === document.querySelector('.canvas-text-edit'),
  }))()`)));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

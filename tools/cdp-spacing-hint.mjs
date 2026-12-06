const port = process.env.CDP_PORT || '9241';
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
  await send('Runtime.enable');
  await sleep(2600);

  console.log('GEOM', JSON.stringify(await evaluate(`(() => {
    const c = document.querySelector('canvas.canvas');
    const r = c.getBoundingClientRect();
    return { left: r.left, top: r.top, w: r.width, h: r.height };
  })()`)));

  const started = await evaluate(`(() => {
    const canvas = document.querySelector('canvas.canvas');
    if (!canvas) return false;
    canvas.setPointerCapture = () => {};
    canvas.releasePointerCapture = () => {};
    canvas.hasPointerCapture = () => false;
    const fire = (type, x, y, buttons) => canvas.dispatchEvent(new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: y,
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
      button: 0,
      buttons,
    }));
    const sx = 863;
    const sy = 268;
    fire('pointerdown', sx, sy, 1);
    for (let i = 1; i <= 20; i += 1) fire('pointermove', sx, sy + i * 2.4, 1);
    return true;
  })()`);
  console.log('DRAG_HOLD', started);
  await sleep(700);
  console.log('STATE', JSON.stringify(await evaluate(`(() => ({
    selected: document.querySelector('.layer-row.is-selected')?.textContent?.trim() ?? null,
    hints: [...document.querySelectorAll('.spacing-hint-label')].map((el) => el.textContent),
  }))()`)));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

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

  const drag = await evaluate(`(() => {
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
    const sx = 940;
    const sy = 420;
    fire('pointerdown', sx, sy, 1);
    const steps = 24;
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps;
      fire('pointermove', sx + (340 - sx) * t, sy + (310 - sy) * t, 1);
    }
    fire('pointerup', 340, 310, 0);
    return true;
  })()`);
  console.log('DRAG', drag);
  await sleep(1000);
  console.log('SELECTED', await evaluate(`(() => {
    const row = document.querySelector('.layer-row.is-selected');
    return row ? row.textContent.trim() : null;
  })()`));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });


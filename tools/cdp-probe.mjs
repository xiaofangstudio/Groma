const port = process.env.CDP_PORT || '9241';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = targets.find((t) => t.type === 'page');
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
  console.log('LEFT', await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('网格行距验收'));
    row?.querySelector('.layer-caret')?.click();
    return true;
  })()`));
  await sleep(400);
  for (const y of [380, 400, 420, 440, 460]) {
    for (const x of [820, 860, 900, 940, 980]) {
      const picked = await evaluate(`(() => {
        const canvas = document.querySelector('canvas.canvas');
        canvas.setPointerCapture = () => {};
        canvas.releasePointerCapture = () => {};
        canvas.hasPointerCapture = () => false;
        const fire = (type, x, y, buttons) => canvas.dispatchEvent(new PointerEvent(type, {
          bubbles: true, cancelable: true, clientX: x, clientY: y,
          pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons,
        }));
        fire('pointerdown', ${x}, ${y}, 1);
        fire('pointerup', ${x}, ${y}, 0);
        const row = document.querySelector('.layer-row.is-selected');
        return row ? row.textContent.trim() : null;
      })()`);
      console.log(x, y, picked);
      await sleep(80);
    }
  }
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

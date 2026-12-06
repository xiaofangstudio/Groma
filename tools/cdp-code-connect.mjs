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
  await send('Runtime.enable');
  await sleep(2600);

  const point = await evaluate(`(() => {
    const host = document.querySelector('.canvas-host')?.getBoundingClientRect();
    if (!host) return null;
    const scale = Number((document.querySelector('.zoom-value')?.textContent ?? '100').replace('%', '')) / 100;
    return {
      scale,
      x: host.left + (host.width + 20) / 2 + (480 - 430) * scale,
      y: host.top + (host.height + 20) / 2 + (95 - 140) * scale,
    };
  })()`);
  console.log('POINT', JSON.stringify(point));
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', buttons: 1, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(800);

  const panel = await evaluate(`(() => {
    const section = document.querySelector('.code-connect-section');
    return {
      title: section?.querySelector('.ins-title')?.textContent ?? '',
      badge: section?.querySelector('.code-connect-badge')?.textContent ?? '',
      name: section?.querySelector('.code-connect-name')?.textContent ?? '',
      path: section?.querySelector('.code-connect-path')?.textContent ?? '',
      code: section?.querySelector('.code-connect-preview code')?.textContent ?? '',
      note: section?.querySelector('.ins-note')?.textContent ?? '',
    };
  })()`);
  console.log('PANEL', JSON.stringify(panel));

  await evaluate(`document.querySelector('.code-connect-actions .wide-action')?.click()`);
  await sleep(300);
  console.log('COPY', JSON.stringify(await evaluate(`document.querySelector('.code-connect-actions .wide-action')?.textContent ?? ''`)));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

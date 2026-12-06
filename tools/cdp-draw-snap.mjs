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
  const mouse = (type, x, y, buttons = 1) => send('Input.dispatchMouseEvent', {
    type,
    x,
    y,
    button: 'left',
    buttons,
    clickCount: 1,
  });
  await send('Runtime.enable');
  await sleep(2800);

  const points = await evaluate(`(() => {
    const host = document.querySelector('.canvas-host')?.getBoundingClientRect();
    if (!host) return null;
    const pad = 48;
    const scale = Math.min((host.width - pad * 2) / 900, (host.height - pad * 2) / 620);
    const vx = (host.width - 900 * scale) / 2;
    const vy = (host.height - 620 * scale) / 2;
    const at = (wx, wy) => ({ x: host.left + 20 + wx * scale + vx, y: host.top + 20 + wy * scale + vy });
    return { scale, start: at(120, 210), end: at(268, 148) };
  })()`);
  console.log('VIEW', JSON.stringify(points));

  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', code: 'KeyR', bubbles: true }))`);
  await sleep(350);
  console.log('TOOL', await evaluate(`document.querySelector('.tool-btn.is-active')?.getAttribute('aria-label') ?? ''`));

  await mouse('mousePressed', points.start.x, points.start.y);
  for (let step = 1; step <= 6; step += 1) {
    const t = step / 6;
    await mouse('mouseMoved', points.start.x + (points.end.x - points.start.x) * t, points.start.y + (points.end.y - points.start.y) * t);
    await sleep(80);
  }
  await sleep(250);
  console.log('PREVIEW', await evaluate(`(() => ({
    guides: document.querySelectorAll('.snap-guide, [class*="snap-guide"]').length,
    preview: !!document.querySelector('.draw-preview, [class*="draw-preview"]'),
  }))()`));
  await mouse('mouseReleased', points.end.x, points.end.y, 0);
  await sleep(700);

  const fields = await evaluate(`(() => Object.fromEntries([...document.querySelectorAll('.field')].filter((field) => ['X', 'Y', 'W', 'H'].includes(field.querySelector('.field-label')?.textContent ?? '')).map((field) => [field.querySelector('.field-label')?.textContent, field.querySelector('input')?.value])))()`);
  console.log('NEW-RECT', JSON.stringify(fields));
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: '1', code: 'Digit1', shiftKey: true, bubbles: true }))`);
  await sleep(500);
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

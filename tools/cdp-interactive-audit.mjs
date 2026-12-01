import fs from 'node:fs';

const port = process.env.CDP_PORT || '9266';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = targets.find((t) => t.type === 'page' && /tauri|127\.0\.0\.1|localhost/.test(t.url)) ?? targets.find((t) => t.type === 'page');
  if (!page) throw new Error('没有 Groma 页面');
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
    msg.error ? slot.reject(new Error(msg.error.message)) : slot.resolve(msg.result);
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
  const shot = async (path) => {
    const result = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    fs.writeFileSync(path, Buffer.from(result.data, 'base64'));
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.bringToFront');
  await sleep(1200);
  for (let i = 0; i < 30; i += 1) {
    if (await evaluate(`document.querySelectorAll('.layer-row').length > 0`)) break;
    await sleep(400);
  }

  const result = {};
  result.opened = await evaluate(`(() => {
    const button = document.querySelector('.present-split > .export-btn');
    if (!button) return false;
    button.click();
    return true;
  })()`);
  if (!result.opened) throw new Error('找不到演示按钮');
  await sleep(1500);

  result.hotspots = await evaluate(`(() => [...document.querySelectorAll('.proto-hotspot')].map((el) => ({
    title: el.getAttribute('title'),
    rect: (() => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; })(),
  })))()`);
  result.beforeSwap = await evaluate(`document.querySelector('.proto-frame')?.getAttribute('data-variant-swap') ?? null`);
  await shot('shots/interactive-before.png');

  const spot = result.hotspots.find((item) => (item.title || '').includes('切换到'));
  if (spot) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: spot.rect.x, y: spot.rect.y, button: 'none', buttons: 0 });
    await sleep(900);
    result.afterSwap = await evaluate(`document.querySelector('.proto-frame')?.getAttribute('data-variant-swap') ?? null`);
    result.labelsAfter = await evaluate(`document.querySelectorAll('.proto-hotspot').length`);
    await shot('shots/interactive-after.png');
  }

  console.log(JSON.stringify({ ok: Boolean(spot) && Boolean(result.afterSwap), result }, null, 2));
  ws.close();
  if (!spot || !result.afterSwap) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

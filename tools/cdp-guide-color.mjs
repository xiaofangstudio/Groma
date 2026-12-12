import fs from 'node:fs';

const port = process.env.CDP_PORT || '9489';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`, { signal: AbortSignal.timeout(5000) })).json();
  const page = targets.find((t) => t.type === 'page' && /tauri|127\.0\.0\.1|localhost/.test(t.url)) ?? targets.find((t) => t.type === 'page');
  if (!page) throw new Error('没有找到 Groma 页面');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('WebSocket 打开超时')), 5000);
    ws.onopen = () => {
      clearTimeout(timer);
      resolve();
    };
    ws.onerror = () => reject(new Error('WebSocket 失败'));
  });
  let seq = 0;
  const pending = new Map();
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (!msg.id) return;
    const slot = pending.get(msg.id);
    if (!slot) return;
    pending.delete(msg.id);
    if (msg.error) slot.reject(new Error(msg.error.message));
    else slot.resolve(msg.result);
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      const timer = setTimeout(() => reject(new Error(`超时: ${method}`)), 15000);
      pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description ?? res.exceptionDetails.text);
    return res.result?.value;
  };

  await send('Runtime.enable');
  await send('Page.bringToFront');
  await sleep(1200);

  const box = await evaluate(`(() => {
    const c = document.querySelector('.canvas-host canvas.canvas');
    if (!c) return null;
    const r = c.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  })()`);
  if (!box) throw new Error('找不到画布');

  const dragX = box.left + 260;
  const dragFromY = box.top + 8;
  const dragToY = box.top + 300;
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: dragX, y: dragFromY, buttons: 0 });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: dragX, y: dragFromY, button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 8; i += 1) {
    await send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: dragX,
      y: dragFromY + ((dragToY - dragFromY) * i) / 8,
      button: 'left',
      buttons: 1,
    });
    await sleep(25);
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: dragX, y: dragToY, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(700);

  const guide = await evaluate(`(() => {
    const el = document.querySelector('.manual-guide-y');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, color: getComputedStyle(el).getPropertyValue('--guide-color').trim() };
  })()`);
  console.log('GUIDE', JSON.stringify(guide));
  if (!guide) throw new Error('没有创建出参考线');

  const menuX = guide.left + Math.min(120, guide.width / 3);
  const menuY = guide.top + 0.5;
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: menuX, y: menuY, buttons: 0 });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: menuX, y: menuY, button: 'right', buttons: 2, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: menuX, y: menuY, button: 'right', buttons: 0, clickCount: 1 });
  await sleep(500);

  const menu = await evaluate(`(() => {
    const el = document.querySelector('.canvas-context-menu');
    return el ? el.innerText.trim().slice(0, 40) : 'none';
  })()`);
  const picked = await evaluate(`(() => {
    const swatch = document.querySelectorAll('.guide-color-swatch')[1];
    if (!swatch) return 'no-swatch';
    swatch.click();
    return 'clicked';
  })()`);
  await sleep(500);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1000, y: 700, buttons: 0 });
  await sleep(500);
  const after = await evaluate(`(() => {
    const el = document.querySelector('.manual-guide-y');
    return {
      color: el ? getComputedStyle(el).getPropertyValue('--guide-color').trim() : 'none',
      background: el ? getComputedStyle(el).backgroundColor : 'none',
    };
  })()`);
  console.log('MENU', JSON.stringify({ menu, picked, after }));

  const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  const shotPath = process.env.FEATURE_SHOT_OUT;
  if (shotPath) fs.writeFileSync(shotPath, Buffer.from(shot.data, 'base64'));
  console.log('DONE');
  ws.close();
}

main().catch((error) => {
  console.error('CDP ERROR', error.message);
  process.exitCode = 1;
});

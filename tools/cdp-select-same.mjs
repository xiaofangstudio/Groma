import fs from 'node:fs';

const port = process.env.CDP_PORT || '9486';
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

  const draw = async (tool, x0, y0, x1, y1) => {
    await evaluate(`(() => { document.querySelector('[aria-label="${tool}工具"]')?.click(); return 1; })()`);
    await sleep(300);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0, y: y0, buttons: 0 });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 1; i <= 6; i += 1) {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0 + ((x1 - x0) * i) / 6, y: y0 + ((y1 - y0) * i) / 6, button: 'left', buttons: 1 });
      await sleep(20);
    }
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x1, y: y1, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(450);
  };

  const baseX = box.left + 90;
  const baseY = box.top + 110;
  await draw('矩形', baseX, baseY, baseX + 120, baseY + 90);
  await draw('矩形', baseX + 160, baseY, baseX + 280, baseY + 90);
  await draw('矩形', baseX, baseY + 130, baseX + 120, baseY + 220);
  await draw('椭圆', baseX + 160, baseY + 130, baseX + 280, baseY + 220);

  const picked = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((item) => item.innerText.trim().startsWith('矩形'));
    row?.click();
    return row ? row.innerText.trim() : 'no-row';
  })()`);
  await sleep(400);
  const before = await evaluate(`(() => document.querySelectorAll('.layer-row.is-selected').length)()`);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, modifiers: 3 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, modifiers: 3 });
  await sleep(600);
  const after = await evaluate(`(() => ({
    selected: document.querySelectorAll('.layer-row.is-selected').length,
    names: [...document.querySelectorAll('.layer-row.is-selected')].map((row) => row.innerText.trim()),
  }))()`);
  console.log('SELECT_SAME', JSON.stringify({ picked, before, after }));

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

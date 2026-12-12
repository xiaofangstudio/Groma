import fs from 'node:fs';

const port = process.env.CDP_PORT || '9491';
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

  // 新建第二页，再回到第一页画一个矩形
  const created = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? '').includes('新建页面') || (b.title ?? '').includes('新建页面'));
    if (!btn) return 'no-btn';
    btn.click();
    return 'ok';
  })()`);
  await sleep(500);
  await evaluate(`(() => { const rows = document.querySelectorAll('.page-row'); rows[0]?.click(); return rows.length; })()`);
  await sleep(400);

  await evaluate(`(() => { document.querySelector('[aria-label="矩形工具"]')?.click(); return 1; })()`);
  await sleep(300);
  const x0 = box.left + 120;
  const y0 = box.top + 160;
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0, y: y0, buttons: 0 });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 6; i += 1) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0 + (180 * i) / 6, y: y0 + (120 * i) / 6, button: 'left', buttons: 1 });
    await sleep(20);
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x0 + 180, y: y0 + 120, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(600);

  const before = await evaluate(`(() => ({
    pages: [...document.querySelectorAll('.page-row')].map((row) => row.innerText.trim().replace(/\\s+/g, ' ')),
    layers: [...document.querySelectorAll('.layer-row')].map((row) => row.innerText.trim()),
  }))()`);

  const dragged = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((item) => item.dataset.nodeId);
    const pages = [...document.querySelectorAll('.page-row')];
    if (!row || pages.length < 2) return 'missing';
    const dt = new DataTransfer();
    row.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
    const target = pages[1];
    target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    const highlighted = target.className.includes('is-drop-target');
    target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    row.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
    return { highlighted, name: row.innerText.trim() };
  })()`);
  await sleep(600);

  const switched = await evaluate(`(() => { document.querySelectorAll('.page-row')[1]?.click(); return 1; })()`);
  await sleep(700);
  const after = await evaluate(`(() => ({
    pages: [...document.querySelectorAll('.page-row')].map((row) => row.innerText.trim().replace(/\\s+/g, ' ')),
    layers: [...document.querySelectorAll('.layer-row')].map((row) => row.innerText.trim()),
  }))()`);
  console.log('CROSS_PAGE', JSON.stringify({ created, before, dragged, switched, after }));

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

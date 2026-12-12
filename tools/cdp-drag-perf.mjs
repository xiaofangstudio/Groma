import fs from 'node:fs';

const port = process.env.CDP_PORT || '9497';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`, { signal: AbortSignal.timeout(5000) })).json();
  const page = targets.find((t) => t.type === 'page' && /tauri|127\.0\.0\.1|localhost/.test(t.url)) ?? targets.find((t) => t.type === 'page');
  if (!page) throw new Error('没有找到 Groma 页面');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('WebSocket 打开超时')), 5000);
    ws.onopen = () => { clearTimeout(timer); resolve(); };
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
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.text);
    return res.result?.value;
  };

  await send('Runtime.enable');
  await send('Page.bringToFront');
  await sleep(1000);

  const box = await evaluate(`(() => { const c = document.querySelector('canvas.canvas'); const r = c.getBoundingClientRect(); return { left: r.left, top: r.top }; })()`);

  // 造 300 个矩形铺满画布，模拟真实工程拖动时的候选量。
  await evaluate(`(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return 1;
  })()`);
  await evaluate(`(() => { document.querySelector('[aria-label="矩形工具"]')?.click(); return 1; })()`);
  await sleep(300);
  const x0 = box.left + 60;
  const y0 = box.top + 80;
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0, y: y0, buttons: 0 });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button: 'left', buttons: 1, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0 + 200, y: y0 + 120, button: 'left', buttons: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x0 + 200, y: y0 + 120, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(500);
  // Ctrl+D 复制若干次，把候选堆起来
  for (let i = 0; i < 40; i += 1) {
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'd', code: 'KeyD', windowsVirtualKeyCode: 68, modifiers: 2 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'd', code: 'KeyD', windowsVirtualKeyCode: 68, modifiers: 2 });
  }
  await sleep(800);
  const count = await evaluate(`(() => document.querySelector('.status-bar')?.innerText.match(/(\\d+) 个图层/)?.[1] ?? 'unknown')()`);

  // 只选一个，用 60 帧拖动并记录每帧间隔
  await evaluate(`(() => {
    const rows = [...document.querySelectorAll('.layer-row')];
    rows[0]?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    return rows.length;
  })()`);
  await sleep(300);

  const px = box.left + 220;
  const py = box.top + 160;
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px, y: py, buttons: 0 });
  await evaluate(`(() => { window.__frames = []; let last = performance.now(); let n = 0;
    window.__rafProbe = () => { const now = performance.now(); window.__frames.push(now - last); last = now; if (++n < 90) requestAnimationFrame(window.__rafProbe); };
    requestAnimationFrame(window.__rafProbe); return 1; })()`);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: px, y: py, button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 60; i += 1) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px + i * 3, y: py + i * 1.5, button: 'left', buttons: 1 });
    await sleep(8);
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: px + 180, y: py + 90, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(900);
  const stats = await evaluate(`(() => { const f = window.__frames.slice(5); const sorted = [...f].sort((a,b)=>a-b);
    const avg = f.reduce((a,b)=>a+b,0)/Math.max(1,f.length);
    return { frames: f.length, avg: +avg.toFixed(1), p50: +sorted[Math.floor(sorted.length*0.5)]?.toFixed(1), p95: +sorted[Math.floor(sorted.length*0.95)]?.toFixed(1), max: +Math.max(...f).toFixed(1) }; })()`);
  console.log('DRAGPERF', JSON.stringify({ count, stats }));
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  if (process.env.FEATURE_SHOT_OUT) fs.writeFileSync(process.env.FEATURE_SHOT_OUT, Buffer.from(shot.data, 'base64'));
  ws.close();
}

main().catch((error) => { console.error('CDP ERROR', error.message); process.exitCode = 1; });

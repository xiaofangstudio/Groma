import fs from 'node:fs';

const port = process.env.CDP_PORT || '9499';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
  const send = (method, params = {}) => new Promise((resolve, reject) => {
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
  await sleep(1200);

  const box = await evaluate(`(() => { const c = document.querySelector('canvas.canvas'); const r = c.getBoundingClientRect(); return { left: r.left, top: r.top }; })()`);
  const tool = 'keyT';
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 't', code: 'KeyT', windowsVirtualKeyCode: 84 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 't', code: 'KeyT', windowsVirtualKeyCode: 84 });
  await sleep(400);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.left + 120, y: box.top + 160, buttons: 0 });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.left + 120, y: box.top + 160, button: 'left', buttons: 1, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.left + 120, y: box.top + 160, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(500);
  await send('Input.insertText', { text: 'H2O x2' });
  await sleep(400);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(500);

  const script = await evaluate(`(() => {
    const panel = document.querySelector('.right-panel');
    const btn = [...panel.querySelectorAll('button')].find((b) => b.textContent?.trim() === '上标');
    if (!btn) return 'no-button';
    btn.click();
    return 'clicked';
  })()`);
  await sleep(600);
  await evaluate(`(() => { document.querySelector('button[aria-label="适应画板或选区"]')?.click(); return 1; })()`);
  await sleep(300);
  await evaluate(`(() => { const p = document.querySelector('.right-panel .right-panel-scroll, .right-panel'); if (p) p.scrollTop = 1200; return 1; })()`);
  await sleep(400);
  const zoom = await evaluate(`(() => document.querySelector('.status-zoom')?.textContent ?? '')()`);
  const pressed = await evaluate(`(() => {
    const panel = document.querySelector('.right-panel');
    const btn = [...panel.querySelectorAll('button')].find((b) => b.textContent?.trim() === '上标');
    return btn ? btn.getAttribute('aria-pressed') : 'none';
  })()`);
  await sleep(200);
  await evaluate(`(() => {
    const canvas = document.querySelector('canvas.canvas');
    const r = canvas.getBoundingClientRect();
    canvas.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 130, clientY: r.top + 170, button: 2 }));
    return 1;
  })()`);
  await sleep(400);
  const copied = await evaluate(`(() => {
    const item = [...document.querySelectorAll('.canvas-context-item')].find((el) => el.textContent?.includes('复制为 SVG'));
    item?.click();
    return item ? 'clicked' : 'no-item';
  })()`);
  await sleep(700);
  console.log('TEXTSCRIPT', JSON.stringify({ tool, script, pressed, copied }));

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  if (process.env.FEATURE_SHOT_OUT) fs.writeFileSync(process.env.FEATURE_SHOT_OUT, Buffer.from(shot.data, 'base64'));
  console.log('DONE');
  ws.close();
}

main().catch((error) => { console.error('CDP ERROR', error.message); process.exitCode = 1; });

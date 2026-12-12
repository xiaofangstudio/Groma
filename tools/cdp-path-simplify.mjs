import fs from 'node:fs';

const port = process.env.CDP_PORT || '9495';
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

  // 画矩形
  await evaluate(`(() => { document.querySelector('[aria-label="矩形工具"]')?.click(); return 1; })()`);
  await sleep(350);
  const x0 = box.left + 100;
  const y0 = box.top + 150;
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0, y: y0, buttons: 0 });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 6; i += 1) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0 + (240 * i) / 6, y: y0 + (160 * i) / 6, button: 'left', buttons: 1 });
    await sleep(20);
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x0 + 240, y: y0 + 160, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(600);

  // 加描边并把宽度改成 20
  await evaluate(`(() => {
    const panel = document.querySelector('.right-panel');
    [...panel.querySelectorAll('button')].find((b) => b.textContent?.trim() === '添加描边')?.click();
    return 1;
  })()`);
  await sleep(500);
  const widthReady = await evaluate(`(() => {
    const panel = document.querySelector('.right-panel');
    const field = [...panel.querySelectorAll('.field')].find((item) => item.querySelector('.field-label')?.innerText === '宽度');
    const input = field?.querySelector('input');
    if (!input) return 'no-input';
    input.focus();
    input.select();
    return document.activeElement === input ? 'focused' : 'not-focused';
  })()`);
  await sleep(120);
  await send('Input.insertText', { text: '20' });
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await sleep(600);

  const converted = await evaluate(`(() => {
    const panel = document.querySelector('.right-panel');
    const btn = [...panel.querySelectorAll('button')].find((b) => b.textContent?.trim() === '转轮廓');
    if (!btn) return 'no-btn';
    if (btn.disabled) return 'disabled';
    btn.click();
    return 'clicked';
  })()`);
  await sleep(900);

  const readAnchors = () => evaluate(`(() => {
    const panel = document.querySelector('.right-panel');
    const match = panel ? panel.innerText.match(/锚点\\s*(\\d+)\\s*个/) : null;
    return match ? Number(match[1]) : null;
  })()`);
  const before = await readAnchors();

  // 右键画布中心打开路径菜单，点“简化路径”
  await evaluate(`(() => {
    const canvas = document.querySelector('canvas.canvas');
    const r = canvas.getBoundingClientRect();
    canvas.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 100 + 120, clientY: r.top + 150 + 80, button: 2 }));
    return 1;
  })()`);
  await sleep(400);
  const menuText = await evaluate(`(() => document.querySelector('.canvas-context-menu')?.innerText.trim().replace(/\\n/g, ' | ').slice(0, 120) ?? 'none')()`);
  const clicked = await evaluate(`(() => {
    const item = [...document.querySelectorAll('.canvas-context-item')].find((el) => el.textContent?.includes('简化路径'));
    item?.click();
    return item ? 'clicked' : 'no-item';
  })()`);
  await sleep(800);
  const after = await readAnchors();
  console.log('SIMPLIFY', JSON.stringify({ widthReady, converted, before, menuText, clicked, after }));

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

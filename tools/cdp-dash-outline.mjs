import fs from 'node:fs';

const port = process.env.CDP_PORT || '9331';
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
    ws.onerror = (event) => {
      clearTimeout(timer);
      reject(new Error(`WebSocket 失败: ${event.message ?? ''}`));
    };
  });
  console.log('WS OPEN');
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
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`超时: ${method}`));
      }, 10000);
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

  console.log('STEP enable');
  await send('Runtime.enable');
  await send('Page.bringToFront');
  await sleep(1200);

  console.log('STEP box');
  const box = await evaluate(`(() => {
    const c = document.querySelector('.canvas-host canvas.canvas');
    if (!c) return null;
    const r = c.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  })()`);
  if (!box) throw new Error('找不到画布');
  console.log('BOX', JSON.stringify(box));

  await evaluate(`(() => { document.querySelector('[aria-label="矩形工具"]')?.click(); return 'rect-tool'; })()`);
  await sleep(400);

  const x0 = box.left + 90;
  const y0 = box.top + 90;
  const x1 = x0 + 260;
  const y1 = y0 + 170;
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0, y: y0, buttons: 0 });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 8; i += 1) {
    await send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: x0 + ((x1 - x0) * i) / 8,
      y: y0 + ((y1 - y0) * i) / 8,
      button: 'left',
      buttons: 1,
    });
    await sleep(30);
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x1, y: y1, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(700);

  console.log('STEP drawn');
  const before = await evaluate(`(() => {
    const panel = document.querySelector('.right-panel');
    return {
      selected: panel?.querySelector('.inspector-name-input')?.value ?? '',
      stroke: [...(panel?.querySelectorAll('.ins-section') ?? [])].find((s) => s.querySelector('.ins-title')?.textContent === '描边')?.innerText ?? '',
    };
  })()`);
  console.log('BEFORE', JSON.stringify(before));

  const changed = await evaluate(`(() => {
    const panel = document.querySelector('.right-panel');
    const add = [...panel.querySelectorAll('button')].find((b) => b.textContent?.trim() === '添加描边');
    if (add) add.click();
    return add ? 'added' : 'no-add';
  })()`);
  await sleep(600);
  console.log('ADD', changed);

  const changed2 = await evaluate(`(() => {
    const panel = document.querySelector('.right-panel');
    const setSelect = (label, value) => {
      const field = [...panel.querySelectorAll('.select-field')].find((item) => item.querySelector('.field-label')?.innerText === label);
      const select = field?.querySelector('select');
      if (!select) return 'no ' + label;
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
      setter.call(select, value);
      select.dispatchEvent(new Event('change', { bubbles: true }));
      return select.value;
    };
    const result = { dash: setSelect('线型', 'dashed'), cap: setSelect('端点', 'round') };
    const field = [...panel.querySelectorAll('.field')].find((item) => item.querySelector('.field-label')?.innerText === '宽度');
    const input = field?.querySelector('input');
    if (input) {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, '8');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      input.blur();
      result.width = input.value;
    }
    return result;
  })()`);
  await sleep(700);
  console.log('CHANGED', JSON.stringify(changed2));

  console.log('STEP outline');
  const outline = await evaluate(`(() => {
    const panel = document.querySelector('.right-panel');
    const section = [...panel.querySelectorAll('.ins-section')].find((s) => s.querySelector('.ins-title')?.textContent === '描边');
    const button = [...(section?.querySelectorAll('button') ?? [])].find((b) => b.textContent?.trim() === '转轮廓');
    if (button?.disabled) return 'disabled:' + button.title;
    button?.click();
    return button ? 'clicked' : 'no-button';
  })()`);
  await sleep(1500);

  const after = await evaluate(`(() => {
    const rows = [...document.querySelectorAll('.layer-row')].map((row) => row.innerText.trim());
    const panel = document.querySelector('.right-panel');
    return {
      rows,
      selected: panel?.querySelector('.inspector-name-input')?.value ?? '',
      contours: (() => {
        const data = panel?.__gromaState;
        return null;
      })(),
      toast: document.querySelector('.toast')?.textContent ?? '',
    };
  })()`);
  console.log('OUTLINE', outline, 'AFTER', JSON.stringify(after));

  const pickedOutline = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((item) => item.innerText.includes('描边'));
    row?.click();
    return row?.innerText.trim() ?? 'no-row';
  })()`);
  console.log('PICKED', pickedOutline);
  await sleep(600);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', modifiers: 8, key: '!', code: 'Digit2', windowsVirtualKeyCode: 50, nativeVirtualKeyCode: 50 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', modifiers: 8, key: '!', code: 'Digit2', windowsVirtualKeyCode: 50, nativeVirtualKeyCode: 50 });
  await sleep(700);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
  console.log('DESELECTED');
  await sleep(900);
  await sleep(300);

  console.log('STEP shot');
  const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  const shotPath = process.env.FEATURE_SHOT_OUT;
  if (shotPath) {
    fs.writeFileSync(shotPath, Buffer.from(shot.data, 'base64'));
    console.log('SHOT', shotPath, fs.statSync(shotPath).size);
  }
  ws.close();
}

main().catch((error) => {
  console.error('CDP ERROR', error.message);
  process.exitCode = 1;
});


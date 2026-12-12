import fs from 'node:fs';

const port = process.env.CDP_PORT || '9484';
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

  await evaluate(`(() => { document.querySelector('[aria-label="矩形工具"]')?.click(); return 'tool'; })()`);
  await sleep(350);
  const x0 = box.left + 80;
  const y0 = box.top + 90;
  const x1 = x0 + 240;
  const y1 = y0 + 160;
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0, y: y0, buttons: 0 });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 8; i += 1) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0 + ((x1 - x0) * i) / 8, y: y0 + ((y1 - y0) * i) / 8, button: 'left', buttons: 1 });
    await sleep(25);
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x1, y: y1, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(600);

  const setup = await evaluate(`(() => {
    const panel = document.querySelector('.right-panel');
    const add = [...panel.querySelectorAll('button')].find((b) => b.textContent?.trim() === '添加描边');
    add?.click();
    return add ? 'added' : 'no-add';
  })()`);
  await sleep(500);

  const applied = await evaluate(`(() => {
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
    const result = { align: setSelect('对齐', 'outside'), dash: setSelect('线型', 'solid') };
    const field = [...panel.querySelectorAll('.field')].find((item) => item.querySelector('.field-label')?.innerText === '宽度');
    const input = field?.querySelector('input');
    if (input) {
      input.focus();
      input.select();
      result.widthFocused = document.activeElement === input;
    }
    const read = (label) => {
      const f = [...panel.querySelectorAll('.field')].find((item) => item.querySelector('.field-label')?.innerText === label);
      return f?.querySelector('input')?.value ?? '';
    };
    result.w = read('W');
    result.h = read('H');
    return result;
  })()`);
  await sleep(700);
  await send('Input.insertText', { text: '40' });
  await sleep(150);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await sleep(600);
  const after = await evaluate(`(() => {
    const panel = document.querySelector('.right-panel');
    const f = [...panel.querySelectorAll('.field')].find((item) => item.querySelector('.field-label')?.innerText === '宽度');
    return f?.querySelector('input')?.value ?? '';
  })()`);
  console.log('SETUP', setup, JSON.stringify(applied), 'widthAfter', after);

  const copied = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((item) => item.innerText.trim() === '矩形 1');
    if (!row) return 'no-row';
    const r = row.getBoundingClientRect();
    row.click();
    row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 40, clientY: r.top + 10, button: 2 }));
    return 'menu';
  })()`);
  await sleep(500);
  const clicked = await evaluate(`(() => {
    const item = [...document.querySelectorAll('button, .menu-item, [role="menuitem"]')].find((el) => el.textContent?.includes('复制为 PNG'));
    item?.click();
    return item ? 'copy' : 'no-item';
  })()`);
  await sleep(2500);
  console.log('COPY', copied, clicked);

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

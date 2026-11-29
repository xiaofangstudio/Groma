import fs from 'node:fs';

const port = process.env.CDP_PORT || '9250';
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
  const state = () => evaluate(`(() => {
    const fields = [...document.querySelectorAll('.field')];
    const val = (label) => fields.find((el) => el.querySelector('.field-label')?.textContent.trim() === label)?.querySelector('.field-input')?.value ?? null;
    return {
      selected: [...document.querySelectorAll('.layer-row.is-selected .layer-name')].map((el) => el.textContent.trim()),
      type: document.querySelector('.inspector-sel .type-chip')?.textContent.trim() ?? null,
      x: val('X'), y: val('Y'), w: val('W'), h: val('H'), radius: val('圆角'), opacity: val('透明'),
    };
  })()`);
  const setField = async (labelText, value) => evaluate(`(() => {
    const label = [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === ${JSON.stringify(labelText)});
    const input = label?.querySelector('.field-input');
    if (!input) return false;
    input.focus();
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, ${JSON.stringify(String(value))});
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.blur();
    return true;
  })()`);
  const redStats = () => evaluate(`(() => {
    const canvas = document.querySelector('canvas.canvas');
    const c = canvas.getContext('2d');
    const { width, height } = canvas;
    const data = c.getImageData(0, 0, width, height).data;
    let count = 0, minX = width, maxX = -1, minY = height, maxY = -1;
    for (let y = 0; y < height; y += 2) for (let x = 0; x < width; x += 2) {
      const i = (y * width + x) * 4;
      if (data[i] > 190 && data[i + 1] < 110 && data[i + 2] < 110 && data[i + 3] > 200) {
        count++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    const at = (x, y) => {
      const i = (Math.round(y) * width + Math.round(x)) * 4;
      return data[i] > 190 && data[i + 1] < 110 && data[i + 2] < 110 && data[i + 3] > 200;
    };
    const sx = canvas.getBoundingClientRect().width / width;
    return {
      count,
      width: (maxX - minX) * sx,
      height: (maxY - minY) * sx,
      cornerRed: at(minX + 3, minY + 3),
      left: canvas.getBoundingClientRect().left + minX * sx,
      top: canvas.getBoundingClientRect().top + minY * sx,
      unit: (maxX - minX) * sx / 220,
    };
  })()`);
  const scrubLabel = (labelText, dx) => evaluate(`(() => {
    const field = [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === ${JSON.stringify(labelText)});
    const label = field?.querySelector('.field-label');
    const input = field?.querySelector('.field-input');
    if (!label || !input) return false;
    const rect = label.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    label.setPointerCapture = () => {};
    label.releasePointerCapture = () => {};
    const fire = (type, px, buttons) => label.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, composed: true, pointerId: 91, pointerType: 'mouse', isPrimary: true,
      clientX: px, clientY: y, button: 0, buttons,
    }));
    fire('pointerdown', x, 1);
    for (let i = 1; i <= 10; i++) fire('pointermove', x + (${dx} * i) / 10, 1);
    fire('pointerup', x + ${dx}, 0);
    return true;
  })()`);

  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(900);
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '数值拖拽演示');
    row?.querySelector('.layer-caret')?.click();
  })()`);
  await sleep(250);
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '红块');
    row?.querySelector('.layer-name')?.click();
  })()`);
  await sleep(300);
  const selected = await state();
  if (selected.type !== '矩形') throw new Error(`没有选中红块：${JSON.stringify(selected)}`);
  await shot('shots/number-radius-before.png');

  const before = await redStats();
  await setField('圆角', 36);
  await sleep(500);
  const rounded = await state();
  const after = await redStats();
  if (rounded.radius !== '36') throw new Error(`圆角输入未生效：${rounded.radius}`);
  if (after.cornerRed) throw new Error(`圆角 36 后左上角仍是红色：${JSON.stringify(after)}`);
  if (after.count >= before.count) throw new Error(`圆角后红色像素没有减少：${before.count}→${after.count}`);
  await shot('shots/number-radius-36.png');

  const wBefore = Number((await state()).w);
  await scrubLabel('W', 60);
  await sleep(500);
  const scrubbedW = await state();
  if (!(Number(scrubbedW.w) > wBefore + 20)) throw new Error(`W 标签横向拖拽未生效：${wBefore}→${scrubbedW.w}`);
  await shot('shots/number-scrub-w.png');

  const radiusBefore = Number((await state()).radius);
  await scrubLabel('圆角', 40);
  await sleep(500);
  const scrubbedRadius = await state();
  if (!(Number(scrubbedRadius.radius) > radiusBefore + 10)) throw new Error(`圆角标签横向拖拽未生效：${radiusBefore}→${scrubbedRadius.radius}`);
  await shot('shots/number-scrub-radius.png');

  const wFieldPoint = await evaluate(`(() => {
    const field = [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === 'W');
    const input = field?.querySelector('.field-input');
    const rect = input?.getBoundingClientRect();
    return rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null;
  })()`);
  if (!wFieldPoint) throw new Error('找不到 W 输入框');
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: wFieldPoint.x, y: wFieldPoint.y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: wFieldPoint.x, y: wFieldPoint.y, button: 'left', clickCount: 1 });
  await sleep(120);
  const active = await evaluate(`(() => ({
    tag: document.activeElement?.tagName ?? null,
    cls: document.activeElement?.className ?? null,
    value: document.activeElement?.value ?? null,
  }))()`);
  if (active.tag !== 'INPUT' || !String(active.cls).includes('field-input')) throw new Error(`真实点击 W 数字框没有聚焦输入：${JSON.stringify(active)}`);
  await send('Input.insertText', { text: '180' });
  await sleep(300);
  const typed = await state();
  if (typed.w !== '180') throw new Error(`真实点击后键入 W 未生效：${typed.w}`);
  await shot('shots/number-click-type.png');

  console.log('BEFORE', JSON.stringify({ state: selected, red: before }));
  console.log('ROUNDED', JSON.stringify({ state: rounded, red: after }));
  console.log('SCRUB_W', JSON.stringify({ before: wBefore, state: scrubbedW }));
  console.log('SCRUB_RADIUS', JSON.stringify({ before: radiusBefore, state: scrubbedRadius }));
  console.log('CLICK_TYPE', JSON.stringify({ active, state: typed }));
  ws.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

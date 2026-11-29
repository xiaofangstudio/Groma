import fs from 'node:fs';

const port = process.env.CDP_PORT || '9264';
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
  const clickLayer = async (name) => evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === ${JSON.stringify(name)});
    if (!row) return false;
    row.querySelector('.layer-name')?.click();
    return true;
  })()`);
  const expand = async (name) => evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === ${JSON.stringify(name)});
    const caret = row?.querySelector('.layer-caret');
    if (!caret) return false;
    caret.click();
    return true;
  })()`);
  const scrollToTitle = async (title) => evaluate(`(() => {
    const el = [...document.querySelectorAll('.ins-title')].find((n) => n.textContent.trim() === ${JSON.stringify(title)});
    if (!el) return false;
    el.scrollIntoView({ block: 'center' });
    return true;
  })()`);
  const field = (label) => `([...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === ${JSON.stringify(label)})?.querySelector('.field-input')?.value ?? null)`;

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.bringToFront');
  await sleep(1000);
  for (let i = 0; i < 24; i += 1) {
    if (await evaluate(`document.querySelectorAll('.layer-row').length > 0`)) break;
    await sleep(400);
  }

  if (!(await clickLayer('教程能力验收 2'))) throw new Error('找不到验收画板图层');
  await sleep(500);
  await expand('教程能力验收 2');
  await sleep(300);
  await expand('测量区');
  await sleep(300);
  if (!(await clickLayer('测量目标'))) throw new Error('找不到测量目标');
  await sleep(500);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: '2', code: 'Digit2', shiftKey: true, bubbles: true }))`);
  await sleep(300);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: '0', code: 'Digit0', shiftKey: true, bubbles: true }))`);
  await sleep(300);
  const pixelBtn = await evaluate(`(() => { const b = document.querySelector('.status-pixel-btn'); if (!b) return false; b.click(); return true; })()`);
  if (!pixelBtn) throw new Error('找不到像素开关');
  await sleep(400);
  for (let i = 0; i < 9; i += 1) {
    await evaluate(`document.querySelector('button[title="放大"]')?.click()`);
    await sleep(140);
  }
  const pixelState = await evaluate(`(() => ({
    on: document.querySelector('.status-pixel-btn')?.classList.contains('is-on') ?? null,
    zoom: document.querySelector('.zoom-value')?.textContent?.trim() ?? document.querySelector('.zoom-pct')?.textContent?.trim() ?? null,
    selected: [...document.querySelectorAll('.layer-row.is-selected .layer-name')].map((el) => el.textContent.trim()),
  }))()`);
  if (!pixelState.on) throw new Error(`像素开关未开启：${JSON.stringify(pixelState)}`);
  if (!pixelState.selected.includes('测量目标')) throw new Error(`像素网格目标未选中：${JSON.stringify(pixelState)}`);
  await shot('shots/tutorial2-pixel.png');

  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: '1', code: 'Digit1', shiftKey: true, bubbles: true }))`);
  await sleep(500);
  await expand('尺寸约束');
  await sleep(300);
  if (!(await clickLayer('自适应按钮组'))) throw new Error('找不到自适应按钮组');
  await sleep(500);
  const limitState = await evaluate(`(async () => {
    const el = [...document.querySelectorAll('.ins-title')].find((n) => n.textContent.trim() === '自动布局');
    el?.scrollIntoView({ block: 'center' });
    return {
      selected: [...document.querySelectorAll('.layer-row.is-selected .layer-name')].map((el) => el.textContent.trim()),
      minW: ${field('最小宽')}, maxW: ${field('最大宽')}, minH: ${field('最小高')}, maxH: ${field('最大高')},
      head: document.querySelector('.auto-layout-limit-head')?.textContent?.trim() ?? null,
    };
  })()`);
  if (!limitState.selected.includes('自适应按钮组')) throw new Error(`自适应按钮组未选中：${JSON.stringify(limitState)}`);
  if (limitState.minW !== '360' || limitState.maxW !== '392' || limitState.minH !== '120') throw new Error(`Min/Max 字段不对：${JSON.stringify(limitState)}`);
  await shot('shots/tutorial2-limits.png');

  await expand('组件属性');
  await sleep(300);
  if (!(await clickLayer('Button / Save 实例'))) throw new Error('找不到按钮实例');
  await sleep(500);
  const propState = await evaluate(`(async () => {
    const sec = document.querySelector('.component-property-section');
    sec?.scrollIntoView({ block: 'center' });
    return {
      selected: [...document.querySelectorAll('.layer-row.is-selected .layer-name')].map((el) => el.textContent.trim()),
      section: Boolean(sec),
      rows: sec ? [...sec.querySelectorAll('.component-prop-row, .component-prop-text')].map((row) => ({
        label: row.querySelector('span')?.textContent?.trim() ?? null,
        boolean: Boolean(row.querySelector('input[type="checkbox"]')),
        text: row.querySelector('input:not([type="checkbox"])')?.value ?? null,
      })) : [],
    };
  })()`);
  if (!propState.section) throw new Error(`实例没有组件属性区：${JSON.stringify(propState)}`);
  if (propState.rows.length !== 2) throw new Error(`组件属性行数不对：${JSON.stringify(propState)}`);
  if (!propState.rows.some((r) => r.boolean) || !propState.rows.some((r) => r.text === '保存')) throw new Error(`属性类型不对：${JSON.stringify(propState)}`);
  await shot('shots/tutorial2-component-props.png');

  if (!(await clickLayer('起始块'))) throw new Error('找不到起始块');
  await sleep(400);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: '2', code: 'Digit2', shiftKey: true, bubbles: true }))`);
  await sleep(400);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: '0', code: 'Digit0', shiftKey: true, bubbles: true }))`);
  await sleep(1200);
  await shot('shots/tutorial2-size.png');
  await sleep(600);

  const measurePoint = await evaluate(`(() => {
    const canvas = document.querySelector('.canvas');
    const rect = canvas.getBoundingClientRect();
    return {
      x: rect.left + rect.width * 0.645,
      y: rect.top + rect.height * 0.514,
      rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
    };
  })()`);
  await evaluate(`(() => {
    const canvas = document.querySelector('.canvas');
    canvas.dispatchEvent(new PointerEvent('pointermove', {
      clientX: ${measurePoint.x}, clientY: ${measurePoint.y},
      pointerId: 1, pointerType: 'mouse', bubbles: true,
    }));
  })()`);
  await sleep(260);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', code: 'AltLeft', bubbles: true }))`);
  await sleep(400);
  await shot('shots/tutorial2-measure.png');
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Alt', code: 'AltLeft', bubbles: true }))`);

  console.log('AUDIT', JSON.stringify({ pixelState, limitState, propState, measurePoint }));
  ws.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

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
  const setField = async (labelText, value) => evaluate(`(() => {
    const label = [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === ${JSON.stringify(labelText)});
    const input = label?.querySelector('.field-input');
    if (!input) return;
    input.focus();
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, ${JSON.stringify(String(value))});
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.blur();
  })()`);
  const state = () => evaluate(`(() => {
    const selectedRow = document.querySelector('.layer-row.is-selected');
    return {
      selected: [...document.querySelectorAll('.layer-row.is-selected .layer-name')].map((el) => el.textContent.trim()),
      selectedRows: document.querySelectorAll('.layer-row.is-selected').length,
      selectedType: document.querySelector('.inspector-sel .type-chip')?.textContent.trim() ?? null,
      selectedCaret: Boolean(selectedRow?.querySelector('.layer-caret:not(.is-empty)')),
      layerNames: [...document.querySelectorAll('.layer-row .layer-name')].map((el) => el.textContent.trim()).slice(0, 18),
      bar: document.querySelector('.boolean-bar')?.textContent.trim() ?? null,
      barLabel: document.querySelector('.boolean-bar-label')?.textContent.trim() ?? null,
      barActive: document.querySelector('.boolean-bar-item.is-active')?.textContent.trim() ?? null,
      rightActive: document.querySelector('.boolean-op-btn.is-active')?.textContent.trim() ?? null,
      rightGrid: [...document.querySelectorAll('.boolean-op-btn')].map((el) => el.textContent.trim()),
      topLabel: [...document.querySelectorAll('.bool-btn')].map((el) => el.textContent.trim()),
      toast: document.querySelector('.toast strong')?.textContent.trim() ?? null,
      w: [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === 'W')?.querySelector('.field-input')?.value ?? null,
      h: [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === 'H')?.querySelector('.field-input')?.value ?? null,
      radius: [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === '圆角')?.querySelector('.field-input')?.value ?? null,
      rotation: [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === '旋转')?.querySelector('.field-input')?.value ?? null,
    };
  })()`);
  const dragPointer = async (x, y, dx, dy) => evaluate(`(() => {
    const canvas = document.querySelector('canvas.canvas');
    if (!canvas) return false;
    canvas.setPointerCapture = () => {};
    canvas.releasePointerCapture = () => {};
    const fire = (type, px, py, buttons) => canvas.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, composed: true, pointerId: 77, pointerType: 'mouse', isPrimary: true,
      clientX: px, clientY: py, button: 0, buttons,
    }));
    fire('pointerdown', ${x}, ${y}, 1);
    for (let i = 1; i <= 8; i++) fire('pointermove', ${x} + (${dx} * i) / 8, ${y} + (${dy} * i) / 8, 1);
    fire('pointerup', ${x} + ${dx}, ${y} + ${dy}, 0);
    return true;
  })()`);

  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(900);
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '布尔演示');
    row?.querySelector('.layer-caret')?.click();
  })()`);
  await sleep(350);
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '红块');
    row?.click();
  })()`);
  await sleep(180);
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '蓝块');
    row?.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
  })()`);
  await sleep(450);
  const before = await state();
  if (before.selectedRows !== 2) throw new Error(`多选失败：${JSON.stringify(before.selected)}`);
  if (!before.bar) throw new Error('布尔快捷条没有出现');

  await evaluate(`(() => {
    const btn = [...document.querySelectorAll('.boolean-bar-item')].find((el) => el.textContent.trim() === '差集');
    btn?.click();
  })()`);
  await sleep(650);
  const created = await state();
  if (created.selectedRows !== 1) throw new Error(`布尔组没有收成单层：${JSON.stringify(created.selected)}`);
  if (created.selected[0] !== '差集 1') throw new Error(`布尔组命名不对：${created.selected[0]}`);
  if (created.selectedType !== '布尔组') throw new Error(`右栏类型不是布尔组：${created.selectedType}`);
  if (!created.selectedCaret) throw new Error('布尔组图层没有展开箭头');
  if (created.barLabel !== '布尔类型' || created.barActive !== '差集') throw new Error(`切换条不对：${created.barLabel}/${created.barActive}`);
  if (created.rightActive !== '差集') throw new Error(`右栏布尔类型未激活差集：${created.rightActive}`);

  await evaluate(`(() => {
    const row = document.querySelector('.layer-row.is-selected');
    row?.querySelector('.layer-caret')?.click();
  })()`);
  await sleep(350);
  const expanded = await state();
  if (!expanded.layerNames.includes('红块') || !expanded.layerNames.includes('蓝块')) throw new Error(`布尔组子层未展开：${expanded.layerNames.join('/')}`);
  await shot('shots/boolean-group.png');

  // 右边缘中点真实拖拽：从画布红色像素包围盒推算手柄位置，避免猜坐标。
  const edge = await evaluate(`(() => {
    const canvases = [...document.querySelectorAll('canvas')];
    const c = canvases.sort((a, b) => b.width * b.height - a.width * a.height)[0];
    if (!c) return null;
    const rect = c.getBoundingClientRect();
    const ctx = c.getContext('2d');
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    let minX = c.width, maxX = -1, minY = c.height, maxY = -1;
    for (let y = 0; y < c.height; y += 1) {
      for (let x = 0; x < c.width; x += 1) {
        const i = (y * c.width + x) * 4;
        if (data[i] > 200 && data[i + 1] < 110 && data[i + 2] < 110 && data[i + 3] > 150) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return null;
    const sx = rect.width / c.width;
    const sy = rect.height / c.height;
    const cssLeft = rect.left + minX * sx;
    const cssTop = rect.top + minY * sy;
    const unit = ((maxX - minX) * sx) / 220;
    const cssX = rect.left + maxX * sx;
    const cssY = rect.top + ((minY + maxY) / 2) * sy;
    return {
      x: cssX,
      y: cssY,
      left: cssLeft,
      top: cssTop,
      unit,
      cssScale: sx,
      dpr: window.devicePixelRatio,
      rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
      canvas: { width: c.width, height: c.height },
      inner: { width: innerWidth, height: innerHeight },
      hit: document.elementFromPoint(cssX, cssY)?.tagName ?? null,
    };
  })()`);
  if (!edge) throw new Error('画布上找不到红色布尔形状');
  console.log('EDGE', JSON.stringify(edge));
  const dragDx = 68;
  await dragPointer(edge.x, edge.y, dragDx, 0);
  await sleep(420);
  const edgeResized = await state();
  const edgeBox = await evaluate(`(() => {
    const canvas = document.querySelector('canvas.canvas');
    const c = canvas.getContext('2d');
    const { width, height } = canvas;
    const data = c.getImageData(0, 0, width, height).data;
    const sx = canvas.getBoundingClientRect().width / width;
    let minX = width, maxX = -1, minY = height, maxY = -1;
    for (let y = 0; y < height; y += 2) for (let x = 0; x < width; x += 2) {
      const i = (y * width + x) * 4;
      if (data[i] > 190 && data[i + 1] < 110 && data[i + 2] < 110 && data[i + 3] > 200) {
        if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
    return { width: (maxX - minX) * sx, height: (maxY - minY) * sx };
  })()`);
  console.log('EDGE_BOX', JSON.stringify(edgeBox));
  if (Math.abs(edgeBox.width - Number(edgeResized.w) * edge.unit) > 14) {
    throw new Error(`边拖后画布形状宽度与 W 不一致：shape=${edgeBox.width} W=${edgeResized.w}`);
  }
  if (edgeResized.selectedType !== '布尔组') throw new Error(`边中点拖拽后选区丢失：${edgeResized.selectedType} ${JSON.stringify(edge)}`);
  if (!(Number(edgeResized.w) > 230 && Number(edgeResized.w) < 290)) throw new Error(`右边中点拖拽未改变 W：${edgeResized.w} (${JSON.stringify(edge)})`);
  if (edgeResized.rotation !== '0') throw new Error(`边中点拖拽不应改变旋转：${edgeResized.rotation}`);
  await shot('shots/boolean-edge-resize.png');
  await setField('W', 220);
  await sleep(350);

  await dragPointer(edge.left + 11, edge.top + 11, 20, 20);
  await sleep(420);
  const radiusDragged = await state();
  if (!(Number(radiusDragged.radius) > 0)) throw new Error(`圆角手柄未改变圆角：${radiusDragged.radius}`);
  if (radiusDragged.selectedType !== '布尔组') throw new Error(`圆角手柄拖拽后选区丢失：${radiusDragged.selectedType}`);
  await shot('shots/boolean-radius-handle.png');
  await setField('圆角', 0);
  await sleep(350);

  await setField('W', 330);
  await sleep(500);
  const resized = await state();
  if (resized.w !== '330') throw new Error(`布尔组 W 未改成 330：${resized.w}`);
  await shot('shots/boolean-resized.png');
  await setField('W', 220);
  await sleep(450);

  await setField('圆角', 24);
  await sleep(450);
  const rounded = await state();
  if (rounded.radius !== '24') throw new Error(`布尔组圆角未生效：${rounded.radius}`);
  await shot('shots/boolean-rounded.png');

  await setField('旋转', 30);
  await sleep(450);
  const rotatedState = await state();
  if (rotatedState.rotation !== '30') throw new Error(`布尔组旋转未生效：${rotatedState.rotation}`);
  await shot('shots/boolean-rotated.png');

  const theta = Math.PI / 6;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const centerX = edge.left + 110 * edge.unit;
  const centerY = edge.top + 100 * edge.unit;
  const rightX = centerX + 110 * edge.unit * cos;
  const rightY = centerY + 110 * edge.unit * sin;
  await dragPointer(rightX, rightY, 42 * edge.unit * cos, 42 * edge.unit * sin);
  await sleep(420);
  const rotatedResized = await state();
  if (!(Number(rotatedResized.w) > 230 && Number(rotatedResized.w) < 290)) throw new Error(`旋转后右边中点拖拽未按局部轴改 W：${rotatedResized.w}`);
  if (rotatedResized.h !== '200') throw new Error(`旋转后边拖不应改 H：${rotatedResized.h}`);
  if (rotatedResized.rotation !== '30') throw new Error(`旋转后边拖不应改角度：${rotatedResized.rotation}`);
  await shot('shots/boolean-rotated-resize.png');
  await setField('W', 220);
  await setField('旋转', 0);
  await setField('圆角', 0);
  await sleep(450);

  await evaluate(`(() => {
    const btn = [...document.querySelectorAll('.boolean-bar-item')].find((el) => el.textContent.trim() === '并集');
    btn?.click();
  })()`);
  await sleep(500);
  const switched = await state();
  if (switched.barActive !== '并集' || switched.rightActive !== '并集') throw new Error(`切换并集失败：${switched.barActive}/${switched.rightActive}`);
  await shot('shots/boolean-union.png');

  await evaluate(`(() => {
    const btn = [...document.querySelectorAll('.boolean-bar-item')].find((el) => el.textContent.trim() === '差集');
    btn?.click();
  })()`);
  await sleep(450);

  await evaluate(`(() => {
    document.querySelector('.bool-btn')?.click();
  })()`);
  await sleep(200);
  await evaluate(`(() => {
    const btn = [...document.querySelectorAll('.bool-menu-item')].find((el) => el.textContent.trim().startsWith('拍平'));
    btn?.click();
  })()`);
  await sleep(550);
  const flattened = await state();
  if (flattened.selected[0] !== '拍平 1') throw new Error(`拍平结果不对：${flattened.selected[0]}`);
  if (flattened.selectedType !== '矢量' && flattened.selectedType !== '钢笔') throw new Error(`拍平后类型不对：${flattened.selectedType}`);
  if (flattened.selectedCaret) throw new Error('拍平后仍有展开箭头');
  if (flattened.layerNames.includes('红块') || flattened.layerNames.includes('蓝块')) throw new Error(`拍平后子层仍残留：${flattened.layerNames.join('/')}`);
  await shot('shots/boolean-flattened.png');

  await evaluate(`(() => document.querySelector('[aria-label="撤销"]')?.click())()`);
  await sleep(450);
  const undone = await state();
  if (undone.selectedType !== '布尔组' || !undone.selectedCaret) throw new Error(`撤销未恢复布尔组：${undone.selectedType}`);

  console.log('EDGE_RESIZED', JSON.stringify(edgeResized));
  console.log('RADIUS_DRAGGED', JSON.stringify(radiusDragged));
  console.log('ROTATED_RESIZED', JSON.stringify(rotatedResized));
  console.log('BEFORE', JSON.stringify(before));
  console.log('CREATED', JSON.stringify(created));
  console.log('EXPANDED', JSON.stringify(expanded));
  console.log('RESIZED', JSON.stringify(resized));
  console.log('ROUNDED', JSON.stringify(rounded));
  console.log('ROTATED', JSON.stringify(rotatedState));
  console.log('SWITCHED', JSON.stringify(switched));
  console.log('FLATTENED', JSON.stringify(flattened));
  console.log('UNDONE', JSON.stringify(undone));
  ws.close();
}

main().catch((error) => { console.error(error); process.exit(1); });


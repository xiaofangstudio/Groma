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
  await sleep(1100);
  for (let i = 0; i < 30; i += 1) {
    if (await evaluate(`document.querySelectorAll('.layer-row').length > 0`)) break;
    await sleep(400);
  }

  if (!(await clickLayer('四项收尾验收'))) throw new Error('找不到主验收画板');
  await sleep(400);
  await expand('四项收尾验收');
  await sleep(250);
  await expand('网格列宽卡');
  await sleep(250);
  if (!(await clickLayer('跨列网格'))) throw new Error('找不到跨列网格');
  await sleep(500);
  await scrollToTitle('自动布局');
  await sleep(350);
  const gridState = await evaluate(`(() => ({
    selected: [...document.querySelectorAll('.layer-row.is-selected .layer-name')].map((el) => el.textContent.trim()),
    mode: [...document.querySelectorAll('.auto-layout-mode-btn.is-on')].map((el) => el.textContent.trim()),
    col1: ${field('列1')}, col2: ${field('列2')}, col3: ${field('列3')},
    widthHead: [...document.querySelectorAll('.auto-layout-limit-head')].find((el) => el.textContent.includes('逐列宽'))?.textContent?.trim() ?? null,
  }))()`);
  if (!gridState.selected.includes('跨列网格')) throw new Error(`跨列网格未选中：${JSON.stringify(gridState)}`);
  if (gridState.mode.join('') !== '网格') throw new Error(`自动布局不是网格：${JSON.stringify(gridState)}`);
  if (gridState.col1 !== '140' || gridState.col2 !== '0' || gridState.col3 !== '0') {
    throw new Error(`逐列宽字段不对：${JSON.stringify(gridState)}`);
  }
  await shot('shots/final4-grid.png');

  await expand('跨列网格');
  await sleep(300);
  if (!(await clickLayer('横跨三列'))) throw new Error('找不到横跨三列');
  await sleep(500);
  const spanState = await evaluate(`(() => ({
    selected: [...document.querySelectorAll('.layer-row.is-selected .layer-name')].map((el) => el.textContent.trim()),
    span: ${field('跨列')},
  }))()`);
  if (spanState.span !== '3') throw new Error(`跨列字段不对：${JSON.stringify(spanState)}`);
  await shot('shots/final4-span.png');

  await expand('组件属性卡');
  await sleep(250);
  if (!(await clickLayer('Button / Save 实例'))) throw new Error('找不到按钮实例');
  await sleep(600);
  await scrollToTitle('组件属性');
  await sleep(350);
  const propState = await evaluate(`(() => {
    const sec = document.querySelector('.component-property-section');
    const rows = sec ? [...sec.querySelectorAll('.component-prop-text')].map((row) => ({
      label: row.querySelector('span')?.textContent?.trim() ?? null,
      select: row.querySelector('select')?.value ?? null,
      number: row.querySelector('input[type="number"]')?.value ?? null,
      text: row.querySelector('input:not([type="number"])')?.value ?? null,
    })) : [];
    return {
      selected: [...document.querySelectorAll('.layer-row.is-selected .layer-name')].map((el) => el.textContent.trim()),
      rows,
    };
  })()`);
  if (propState.rows.length < 3) throw new Error(`组件属性行数不对：${JSON.stringify(propState)}`);
  if (!propState.rows.some((row) => row.select === 'icon-b')) throw new Error(`Instance swap 当前值不对：${JSON.stringify(propState)}`);
  if (!propState.rows.some((row) => row.number === '0.55')) throw new Error(`Numeric 当前值不对：${JSON.stringify(propState)}`);
  if (!propState.rows.some((row) => row.text === '已保存')) throw new Error(`Text 当前值不对：${JSON.stringify(propState)}`);
  await shot('shots/final4-props.png');

  await evaluate(`document.querySelector('button[title^="导出"]')?.click()`);
  await sleep(500);
  await shot('shots/final4-export-open.png');
  const formatButtons = await evaluate(`[...document.querySelectorAll('.export-seg-btn')].map((el) => el.textContent.trim())`);
  const pdfBtn = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('.export-seg-btn')].find((el) => el.textContent.trim() === 'PDF');
    if (!btn) return false;
    btn.click();
    return true;
  })()`);
  if (!pdfBtn) throw new Error(`导出弹窗没有 PDF 选项：${JSON.stringify(formatButtons)}`);
  await sleep(400);
  const exportState = await evaluate(`(() => ({
    note: document.querySelector('.export-note')?.textContent?.trim() ?? null,
    summary: document.querySelector('.export-summary')?.textContent?.replace(/\\s+/g, ' ').trim() ?? null,
    scaleVisible: Boolean(document.querySelector('.export-scale-row')),
    transparentText: document.querySelector('.export-toggle-copy em')?.textContent?.trim() ?? null,
  }))()`);
  if (!exportState.note?.includes('PDF')) throw new Error(`PDF 说明缺失：${JSON.stringify(exportState)}`);
  if (exportState.scaleVisible) throw new Error(`PDF 不应显示倍数：${JSON.stringify(exportState)}`);
  await shot('shots/final4-export.png');
  await evaluate(`document.querySelector('.export-card .btn-primary')?.click()`);
  await sleep(2200);
  await shot('shots/final4-pdf-done.png');
  await evaluate(`document.querySelector('.modal-actions .btn-quiet')?.click()`);
  await sleep(300);

  if (!(await clickLayer('智能动画·起点'))) throw new Error('找不到智能动画起点');
  await sleep(350);
  await evaluate(`document.querySelector('button[title*="演示原型"]')?.click()`);
  await sleep(600);
  const started = await evaluate(`Boolean(document.querySelector('.proto-backdrop'))`);
  if (!started) throw new Error('原型演示没有打开');
  const hotspot = await evaluate(`(() => {
    const el = document.querySelector('.proto-hotspot');
    if (!el) return false;
    el.click();
    return true;
  })()`);
  if (!hotspot) throw new Error('找不到播放热区');
  await sleep(220);
  const smartState = await evaluate(`(() => ({
    layers: document.querySelectorAll('.proto-smart-layer').length,
    source: Boolean(document.querySelector('.proto-smart-source')),
    names: [...document.querySelectorAll('.proto-smart-layer')].map((el) => el.getAttribute('title')),
    transform: document.querySelector('.proto-smart-layer')?.style.transform ?? null,
  }))()`);
  if (smartState.layers === 0) throw new Error(`没有按图层匹配的动画层：${JSON.stringify(smartState)}`);
  if (!smartState.names.includes('会动的卡片')) throw new Error(`动画层没有匹配卡片：${JSON.stringify(smartState)}`);
  await shot('shots/final4-smart.png');
  await sleep(700);
  await shot('shots/final4-smart-end.png');
  await sleep(100);

  console.log('AUDIT', JSON.stringify({ gridState, spanState, propState, exportState, smartState }));
  ws.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

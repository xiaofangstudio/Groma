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

  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(1200);
  for (let i = 0; i < 20; i += 1) {
    if (await evaluate(`document.querySelectorAll('.layer-row').length > 0`)) break;
    await sleep(400);
  }

  if (!(await clickLayer('教程能力验收'))) throw new Error('找不到验收画板图层');
  await sleep(600);
  await scrollToTitle('布局网格');
  await sleep(350);
  const gridState = await evaluate(`(() => ({
    grids: document.querySelector('.style-count')?.textContent?.trim() ?? null,
    section: [...document.querySelectorAll('.ins-title')].some((n) => n.textContent.trim() === '布局网格'),
    cards: document.querySelectorAll('.layout-grid-card').length,
    type: document.querySelector('.layout-grid-type')?.value ?? null,
    count: [...document.querySelectorAll('.layout-grid-numbers .field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === '列数')?.querySelector('.field-input')?.value ?? null,
    gutter: [...document.querySelectorAll('.layout-grid-numbers .field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === '间距')?.querySelector('.field-input')?.value ?? null,
    selected: [...document.querySelectorAll('.layer-row.is-selected .layer-name')].map((el) => el.textContent.trim()),
  }))()`);
  if (!gridState.section || gridState.cards !== 1) throw new Error(`布局网格面板不完整：${JSON.stringify(gridState)}`);
  if (gridState.type !== 'columns' || gridState.count !== '4' || gridState.gutter !== '16') throw new Error(`布局网格字段不对：${JSON.stringify(gridState)}`);
  await shot('shots/tutorial-grid.png');
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'g', code: 'KeyG', shiftKey: true, bubbles: true }))`);
  await sleep(400);
  const gridHidden = await evaluate(`document.querySelector('.layout-grid-card input[type="checkbox"]')?.checked`);
  if (gridHidden !== false) throw new Error(`Shift+G 未隐藏布局网格：${gridHidden}`);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'g', code: 'KeyG', shiftKey: true, bubbles: true }))`);
  await sleep(400);
  const gridShown = await evaluate(`document.querySelector('.layout-grid-card input[type="checkbox"]')?.checked`);
  if (gridShown !== true) throw new Error(`Shift+G 未恢复布局网格：${gridShown}`);

  await expand('教程能力验收');
  await sleep(350);
  if (!(await clickLayer('网格容器'))) throw new Error('找不到网格容器图层');
  await sleep(600);
  await scrollToTitle('自动布局');
  await sleep(350);
  const layoutState = await evaluate(`(() => {
    const active = [...document.querySelectorAll('.auto-layout-mode-btn')].find((b) => b.classList.contains('is-on'))?.textContent.trim() ?? null;
    const field = (label) => [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === label)?.querySelector('.field-input')?.value ?? null;
    const checks = [...document.querySelectorAll('.auto-layout-check')].map((el) => ({
      label: el.textContent.trim(),
      checked: Boolean(el.querySelector('input')?.checked),
      disabled: Boolean(el.querySelector('input')?.disabled),
    }));
    return { active, columns: field('列数'), gap: field('间距'), checks };
  })()`);
  if (layoutState.active !== '网格') throw new Error(`自动布局未处于网格模式：${JSON.stringify(layoutState)}`);
  if (layoutState.columns !== '3') throw new Error(`网格列数不对：${JSON.stringify(layoutState)}`);
  const wrap = layoutState.checks.find((c) => c.label === '换行');
  if (!wrap || !wrap.disabled) throw new Error(`网格模式应禁用换行：${JSON.stringify(layoutState.checks)}`);
  await shot('shots/tutorial-autolayout-grid.png');

  await expand('描边对齐');
  await sleep(300);
  if (!(await clickLayer('描边内'))) throw new Error('找不到描边内图层');
  await sleep(500);
  const strokeState = await evaluate(`(() => {
    const section = [...document.querySelectorAll('.ins-section')].find((el) => el.querySelector('.ins-title')?.textContent.trim().startsWith('描边'));
    return {
      selected: [...document.querySelectorAll('.layer-row.is-selected .layer-name')].map((el) => el.textContent.trim()),
      aligns: section ? [...section.querySelectorAll('select')].map((el) => el.value) : [],
    };
  })()`);
  if (!strokeState.selected.includes('描边内')) throw new Error(`描边内未选中：${JSON.stringify(strokeState)}`);

  await expand('混合模式');
  await sleep(300);
  if (!(await clickLayer('混合层'))) throw new Error('找不到混合层图层');
  await sleep(500);
  const blendState = await evaluate(`(() => {
    const field = [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === '混合');
    return {
      selected: [...document.querySelectorAll('.layer-row.is-selected .layer-name')].map((el) => el.textContent.trim()),
      blend: document.querySelector('select[aria-label="混合"]')?.value ?? null,
      labels: [...document.querySelectorAll('select')].map((el) => el.getAttribute('aria-label')).filter(Boolean),
    };
  })()`);
  if (!blendState.selected.includes('混合层') || blendState.blend !== 'multiply') throw new Error(`混合模式未生效：${JSON.stringify(blendState)}`);

  console.log('AUDIT', JSON.stringify({ gridState, layoutState, strokeState, blendState }));
  ws.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

import fs from 'node:fs';

const port = process.env.CDP_PORT || '9304';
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
  const visibleNames = () => evaluate(`[...document.querySelectorAll('.layer-row .layer-name')].map((el) => el.textContent.trim())`);
  const expand = async (name) => {
    const ok = await evaluate(`(() => {
      const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === ${JSON.stringify(name)});
      const caret = row?.querySelector('.layer-caret');
      if (!caret || caret.classList.contains('is-open')) return false;
      caret.click();
      return true;
    })()`);
    if (ok) await sleep(350);
    return ok;
  };
  const clickLayer = async (name) => {
    if (!(await visibleNames()).includes(name)) await expand('阴影板');
    const clicked = await evaluate(`(() => {
      const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === ${JSON.stringify(name)});
      if (!row) return false;
      row.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: false, shiftKey: false, altKey: false }));
      return true;
    })()`);
    if (!clicked) throw new Error(`点击失败：${name}`);
    await sleep(320);
  };
  const effectFields = () => evaluate(`(() => {
    const area = [...document.querySelectorAll('.ins-section')].find((el) => el.querySelector('.ins-title')?.textContent.trim() === '效果');
    if (!area) return null;
    const cards = [...area.querySelectorAll('.effect-card')];
    return {
      types: cards.map((card) => card.querySelector('.effect-type')?.textContent.trim() ?? ''),
      fields: cards.map((card) => [...card.querySelectorAll('.field-label')].map((el) => ({ label: el.textContent.trim(), value: el.parentElement.querySelector('input')?.value ?? '' }))),
    };
  })()`);
  const scrollToSection = async (title) => {
    const ok = await evaluate(`(() => {
      const area = [...document.querySelectorAll('.ins-section')].find((el) => el.querySelector('.ins-title')?.textContent.trim() === ${JSON.stringify(title)});
      const scroller = document.querySelector('.inspector-scroll');
      if (!area || !scroller) return false;
      const delta = area.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 16;
      scroller.scrollTop = Math.max(0, scroller.scrollTop + delta);
      return true;
    })()`);
    await sleep(320);
    return ok;
  };
  const canvasHash = () => evaluate(`(() => {
    const el = document.querySelector('.canvas');
    if (!el) return null;
    const ctx = el.getContext('2d');
    const data = ctx.getImageData(0, 0, Math.min(el.width, 1800), Math.min(el.height, 1100)).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 97) sum = (sum * 31 + data[i] + data[i + 3] * 7) % 1000000007;
    return sum;
  })()`);

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.bringToFront');
  await sleep(1000);
  for (let i = 0; i < 30; i += 1) {
    if (await evaluate(`document.querySelectorAll('.layer-row').length > 0`)) break;
    await sleep(400);
  }
  await expand('阴影板');
  await sleep(300);
  // 先把视口对到阴影板，17% 总览看不清扩散效果。
  await clickLayer('阴影板');
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: '2', code: 'Digit2', shiftKey: true, bubbles: true }))`);
  await sleep(600);

  // 1. 投影扩散：0 / 26 / -14 三种，右栏「扩散」字段要跟着变。
  await clickLayer('扩散外');
  const spreadOut = await effectFields();
  const outField = spreadOut.fields[0]?.find((item) => item.label === '扩散');
  if (!outField || outField.value !== '26') throw new Error(`投影扩散应为 26，实际 ${JSON.stringify(spreadOut)}`);
  const blurField = spreadOut.fields[0]?.find((item) => item.label === '模糊');
  if (!blurField || blurField.value !== '24') throw new Error(`模糊应为 24，实际 ${JSON.stringify(spreadOut.fields[0])}`);
  await scrollToSection('效果');
  await shot('shots/batch5-spread.png');

  await clickLayer('扩散零');
  const spreadZero = await effectFields();
  const zeroField = spreadZero.fields[0]?.find((item) => item.label === '扩散');
  if (!zeroField || zeroField.value !== '0') throw new Error(`零扩散应为 0，实际 ${JSON.stringify(spreadZero.fields[0])}`);

  await clickLayer('扩散内');
  const spreadInset = await effectFields();
  const insetField = spreadInset.fields[0]?.find((item) => item.label === '扩散');
  if (!insetField || insetField.value !== '-14') throw new Error(`负扩散应为 -14，实际 ${JSON.stringify(spreadInset.fields[0])}`);
  await scrollToSection('效果');
  await shot('shots/batch5-spread-inset.png');

  // 2. 内阴影扩散。
  await clickLayer('内阴影扩散');
  const inner = await effectFields();
  if (inner.types[0] !== '内阴影') throw new Error(`效果卡类型应为内阴影，实际 ${inner.types[0]}`);
  const innerField = inner.fields[0]?.find((item) => item.label === '扩散');
  if (!innerField || innerField.value !== '12') throw new Error(`内阴影扩散应为 12，实际 ${JSON.stringify(inner.fields[0])}`);
  await scrollToSection('效果');
  await shot('shots/batch5-inner-spread.png');

  // 3. 小地图：存在、可点击跳转、快捷键隐藏/恢复。
  const hasMap = await evaluate(`Boolean(document.querySelector('.minimap-canvas'))`);
  if (!hasMap) throw new Error('画布右下角没有小地图');
  const before = await canvasHash();
  const moved = await evaluate(`(() => {
    const map = document.querySelector('.minimap-canvas');
    if (!map) return null;
    const rect = map.getBoundingClientRect();
    map.setPointerCapture?.(1);
    map.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 1, clientX: rect.left + rect.width * 0.86, clientY: rect.top + rect.height * 0.5 }));
    map.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, pointerId: 1, clientX: rect.left + rect.width * 0.86, clientY: rect.top + rect.height * 0.5 }));
    return { x: rect.left + rect.width * 0.86, y: rect.top + rect.height * 0.5 };
  })()`);
  if (!moved) throw new Error('小地图点击未触发');
  await sleep(600);
  const after = await canvasHash();
  if (before === after) throw new Error(`小地图点击后画布没有移动：${before}`);
  await shot('shots/batch5-minimap.png');

  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', code: 'KeyM', shiftKey: true, bubbles: true }))`);
  await sleep(350);
  const hidden = await evaluate(`!document.querySelector('.minimap-canvas')`);
  if (!hidden) throw new Error('Shift+M 没隐藏小地图');
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', code: 'KeyM', shiftKey: true, bubbles: true }))`);
  await sleep(350);
  const shown = await evaluate(`Boolean(document.querySelector('.minimap-canvas'))`);
  if (!shown) throw new Error('Shift+M 没恢复小地图');

  // 4. ZIP 打包导出：本页全部 + 打包开关。
  await evaluate(`(() => {
    const btn = [...document.querySelectorAll('.topbar .export-btn, .export-btn')].find((el) => el.textContent.trim() === '导出');
    btn?.click();
    return Boolean(btn);
  })()`);
  await sleep(500);
  const scopeOk = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('.export-seg-btn')].find((el) => el.textContent.includes('本页全部'));
    btn?.click();
    return Boolean(btn);
  })()`);
  if (!scopeOk) throw new Error('导出弹窗没有「本页全部」');
  await sleep(400);
  const zipToggle = await evaluate(`(() => {
    const label = [...document.querySelectorAll('.export-toggle')].find((el) => el.textContent.includes('打包为 ZIP'));
    const input = label?.querySelector('input');
    if (!input) return false;
    input.click();
    return input.checked;
  })()`);
  if (!zipToggle) throw new Error('打包为 ZIP 开关没打开');
  await sleep(350);
  await shot('shots/batch5-zip-dialog.png');
  const summary = await evaluate(`document.querySelector('.export-summary')?.textContent.trim() ?? ''`);
  if (!summary.includes('打包 ZIP')) throw new Error(`导出摘要没有 ZIP 说明：${summary}`);
  await evaluate(`(() => {
    const btn = [...document.querySelectorAll('.export-actions .btn')].find((el) => el.textContent.includes('打包'));
    btn?.click();
    return Boolean(btn);
  })()`);
  for (let i = 0; i < 40; i += 1) {
    if (await evaluate(`Boolean(document.querySelector('.toast-path'))`)) break;
    await sleep(500);
  }
  const toast = await evaluate(`(() => {
    const path = document.querySelector('.toast-path')?.textContent.trim() ?? '';
    const title = document.querySelector('.toast strong')?.textContent.trim() ?? '';
    return { path, title };
  })()`);
  if (!toast.path.toLowerCase().endsWith('.zip')) throw new Error(`导出提示不是 ZIP：${JSON.stringify(toast)}`);
  await shot('shots/batch5-zip-toast.png');

  console.log(JSON.stringify({
    ok: true,
    spread: { zero: zeroField.value, out: outField.value, inset: insetField.value, blur: blurField.value, inner: innerField.value },
    minimap: { present: hasMap, movedHash: [before, after], toggle: 'ok' },
    zip: toast,
  }));
  ws.close();
}

main().catch((error) => {
  console.log(JSON.stringify({ ok: false, error: String(error?.message ?? error) }));
  process.exit(1);
});


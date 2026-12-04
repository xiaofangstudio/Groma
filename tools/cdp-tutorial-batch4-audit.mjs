import fs from 'node:fs';

const port = process.env.CDP_PORT || '9266';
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
  const findLayer = async (name) => {
    if ((await visibleNames()).includes(name)) return true;
    await expand('第四板');
    if ((await visibleNames()).includes(name)) return true;
    for (const group of ['羽化组', '扩边组', '收边组']) {
      await expand(group);
      if ((await visibleNames()).includes(name)) return true;
    }
    return false;
  };
  const clickLayer = async (name) => {
    if (!(await findLayer(name))) throw new Error(`找不到图层：${name}`);
    const clicked = await evaluate(`(() => {
      const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === ${JSON.stringify(name)});
      if (!row) return false;
      row.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: false, shiftKey: false, altKey: false }));
      return true;
    })()`);
    if (!clicked) throw new Error(`点击失败：${name}`);
    await sleep(320);
  };
  const maskFields = () => evaluate(`(() => {
    const area = [...document.querySelectorAll('.ins-section')].find((el) => el.querySelector('.ins-title')?.textContent.trim() === '蒙版');
    if (!area) return null;
    return {
      fields: [...area.querySelectorAll('.field-label')].map((el) => ({ label: el.textContent.trim(), value: el.parentElement.querySelector('input')?.value ?? '' })),
      buttons: [...area.querySelectorAll('.fill-type-btn')].map((el) => el.textContent.trim()),
      hint: area.querySelector('.mask-hint')?.textContent.trim() ?? '',
    };
  })()`);
  const fillState = () => evaluate(`(() => {
    const area = [...document.querySelectorAll('.ins-section')].find((el) => el.querySelector('.ins-title')?.textContent.trim() === '填充');
    if (!area) return null;
    const row = area.querySelector('.fill-row.is-on .fill-row-value')?.textContent.trim() ?? '';
    return {
      row,
      types: [...area.querySelectorAll('.fill-type-switch:not(.pattern-kind-switch) .fill-type-btn')].map((el) => el.textContent.trim()),
      kinds: [...area.querySelectorAll('.pattern-kind-switch .fill-type-btn')].map((el) => el.textContent.trim()),
      fields: [...area.querySelectorAll('.field-label')].map((el) => ({ label: el.textContent.trim(), value: el.parentElement.querySelector('input')?.value ?? '' })),
    };
  })()`);
  const clickKind = async (label) => {
    const ok = await evaluate(`(() => {
      const btn = [...document.querySelectorAll('.pattern-kind-switch .fill-type-btn')].find((el) => el.textContent.trim() === ${JSON.stringify(label)});
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
    if (!ok) throw new Error(`图案种类点不到：${label}`);
    await sleep(400);
  };
  const setField = async (label, value) => {
    const ok = await evaluate(`(() => {
      const input = [...document.querySelectorAll('.field-label')].find((el) => el.textContent.trim() === ${JSON.stringify(label)})?.parentElement?.querySelector('input');
      if (!input) return false;
      input.focus();
      input.select();
      return true;
    })()`);
    if (!ok) throw new Error(`字段不存在：${label}`);
    await send('Input.insertText', { text: value });
    await sleep(400);
  };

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

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.bringToFront');
  await sleep(1000);
  for (let i = 0; i < 30; i += 1) {
    if (await evaluate(`document.querySelectorAll('.layer-row').length > 0`)) break;
    await sleep(400);
  }
  await expand('第四板');
  await sleep(300);

  // 1. 羽化蒙版：右栏出现羽化/扩展输入，羽化 14。
  await clickLayer('羽化蒙版');
  const feather = await maskFields();
  if (!feather) throw new Error('右栏没有蒙版段');
  const featherField = feather.fields.find((item) => item.label === '羽化');
  const expandField = feather.fields.find((item) => item.label === '扩展');
  if (!featherField || featherField.value !== '14') throw new Error(`羽化字段应为 14，实际 ${JSON.stringify(feather.fields)}`);
  if (!expandField || expandField.value !== '0') throw new Error(`扩展字段应为 0，实际 ${JSON.stringify(feather.fields)}`);
  if (!feather.hint.includes('羽化')) throw new Error(`蒙版提示缺羽化说明：${feather.hint}`);
  await scrollToSection('蒙版');
  await shot('shots/batch4-mask-feather.png');

  // 2. 扩展 22 的蒙版。
  await clickLayer('扩边蒙版');
  const grow = await maskFields();
  const growField = grow.fields.find((item) => item.label === '扩展');
  if (!growField || growField.value !== '22') throw new Error(`扩展字段应为 22，实际 ${JSON.stringify(grow.fields)}`);
  await scrollToSection('蒙版');
  await shot('shots/batch4-mask-expand.png');

  // 3. 收缩 -18 的蒙版。
  await clickLayer('收边蒙版');
  const inset = await maskFields();
  const insetField = inset.fields.find((item) => item.label === '扩展');
  if (!insetField || insetField.value !== '-18') throw new Error(`扩展字段应为 -18，实际 ${JSON.stringify(inset.fields)}`);
  await scrollToSection('蒙版');
  await shot('shots/batch4-mask-inset.png');

  // 4. 图案填充：类型四个、五种类、参数与当前值。
  await clickLayer('图案圆点');
  const patternState = await fillState();
  if (!patternState) throw new Error('右栏没有填充段');
  for (const label of ['纯色', '线性', '径向', '图案']) {
    if (!patternState.types.includes(label)) throw new Error(`填充类型缺 ${label}：${JSON.stringify(patternState.types)}`);
  }
  for (const label of ['条纹', '圆点', '网格', '棋盘', '斜纹']) {
    if (!patternState.kinds.includes(label)) throw new Error(`图案种类缺 ${label}：${JSON.stringify(patternState.kinds)}`);
  }
  if (!patternState.row.includes('圆点') || !patternState.row.includes('26px')) throw new Error(`填充行摘要不对：${patternState.row}`);
  const sizeField = patternState.fields.find((item) => item.label === '单元');
  if (!sizeField || sizeField.value !== '26') throw new Error(`单元字段应为 26，实际 ${JSON.stringify(patternState.fields)}`);
  await scrollToSection('填充');
  await shot('shots/batch4-pattern.png');

  // 5. 切成网格：填充行摘要同步。
  await clickKind('网格');
  const switched = await fillState();
  if (!switched.row.includes('网格')) throw new Error(`切网格后摘要未变：${switched.row}`);
  await shot('shots/batch4-pattern-switch.png');

  // 6. 改单元尺寸 26 → 40。
  await setField('单元', '40');
  const resized = await fillState();
  const sizeAfter = resized.fields.find((item) => item.label === '单元');
  if (!sizeAfter || sizeAfter.value !== '40') throw new Error(`改尺寸后单元字段应为 40，实际 ${JSON.stringify(resized.fields)}`);
  await shot('shots/batch4-pattern-size.png');

  // 7. 结束态：撤两步回到圆点，整板截图。
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', bubbles: true, ctrlKey: true }))`);
  await sleep(300);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', bubbles: true, ctrlKey: true }))`);
  await sleep(400);
  await evaluate(`(() => { const el = document.querySelector('.canvas'); el?.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 0 })); return true; })()`);
  await shot('shots/batch4-final.png');

  console.log(JSON.stringify({
    ok: true,
    mask: { feather: featherField.value, expand0: expandField.value, expand22: growField.value, expand18: insetField.value, buttons: feather.buttons },
    pattern: { types: patternState.types, kinds: patternState.kinds, row: patternState.row, size: sizeField.value, switched: switched.row, resized: sizeAfter.value },
  }));
  ws.close();
}

main().catch((error) => {
  console.log(JSON.stringify({ ok: false, error: String(error?.message ?? error) }));
  process.exit(1);
});

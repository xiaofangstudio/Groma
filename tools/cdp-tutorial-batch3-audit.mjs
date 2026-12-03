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
  const key = async (keyName, code, extra = {}) => {
    await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(keyName)}, code: ${JSON.stringify(code)}, bubbles: true, ctrlKey: ${Boolean(extra.ctrl)}, metaKey: false, shiftKey: ${Boolean(extra.shift)}, altKey: ${Boolean(extra.alt)} }))`);
    await sleep(320);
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
    await expand('第三板');
    return (await visibleNames()).includes(name);
  };
  const clickLayer = async (name, modifiers = 0) => {
    if (!(await findLayer(name))) throw new Error(`找不到图层：${name}`);
    const clicked = await evaluate(`(() => {
      const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === ${JSON.stringify(name)});
      if (!row) return false;
      row.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: ${modifiers === 2}, shiftKey: false, altKey: false }));
      return true;
    })()`);
    if (!clicked) throw new Error(`点击失败：${name}`);
    await sleep(300);
  };
  const selectedNames = () => evaluate(`[...document.querySelectorAll('.layer-row.is-selected .layer-name')].map((el) => el.textContent.trim())`);
  const openLayerMenu = async (name) => {
    if (!(await findLayer(name))) throw new Error(`找不到图层：${name}`);
    const ok = await evaluate(`(() => {
      const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === ${JSON.stringify(name)});
      if (!row) return false;
      const r = row.getBoundingClientRect();
      row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: r.left + 24, clientY: r.top + 10 }));
      return true;
    })()`);
    if (!ok) throw new Error(`右键失败：${name}`);
    await sleep(350);
  };
  const menuItems = () => evaluate(`[...document.querySelectorAll('.layer-menu [role="menuitem"]')].map((el) => ({ text: el.textContent.trim(), disabled: el.disabled === true }))`);
  const clickMenu = async (text) => {
    const ok = await evaluate(`(() => {
      const btn = [...document.querySelectorAll('.layer-menu [role="menuitem"]')].find((el) => el.textContent.trim().startsWith(${JSON.stringify(text)}));
      if (!btn || btn.disabled) return false;
      btn.click();
      return true;
    })()`);
    if (!ok) throw new Error(`右键项不可点：${text}`);
    await sleep(600);
  };
  const closeMenu = async () => {
    // 左栏右键菜单只认真实指针事件，合成事件关不掉，这里点面板底部空白处。
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 250, y: 900, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 250, y: 900, button: 'left', clickCount: 1 });
    await sleep(300);
  };
  const toastText = () => evaluate(`document.querySelector('.toast strong')?.textContent?.trim() ?? ''`);
  const setInput = async (selector, value) => {
    const ok = await evaluate(`(() => {
      const input = document.querySelector(${JSON.stringify(selector)});
      if (!input) return false;
      input.focus();
      input.select();
      return true;
    })()`);
    if (!ok) throw new Error(`输入框不存在：${selector}`);
    // 走真实输入事件，React 受控组件才会收到 onChange。
    await send('Input.insertText', { text: value });
    await sleep(400);
  };
  const textField = () => evaluate(`(() => {
    const area = [...document.querySelectorAll('.ins-section')].find((el) => el.querySelector('.ins-title')?.textContent.trim() === '文本');
    const input = area?.querySelector('textarea, input');
    return input?.value ?? null;
  })()`);

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.bringToFront');
  await sleep(1000);
  for (let i = 0; i < 30; i += 1) {
    if (await evaluate(`document.querySelectorAll('.layer-row').length > 0`)) break;
    await sleep(400);
  }
  await expand('第三板');
  await sleep(300);

  // 1. 右键菜单新增项齐全（单选一个矩形）。
  await clickLayer('色调甲');
  await openLayerMenu('色调甲');
  const menu = await menuItems();
  const menuTexts = menu.map((item) => item.text);
  for (const label of ['复制为 SVG', '复制为 PNG 2x', '查找与替换文本', '选择所有相同文本', '选择所有实例', '重置全部实例覆盖']) {
    if (!menuTexts.some((text) => text.startsWith(label))) throw new Error(`右键菜单缺项：${label}`);
  }
  const textItem = menu.find((item) => item.text.startsWith('选择所有相同文本'));
  if (!textItem?.disabled) throw new Error('非文本层时「选择所有相同文本」应禁用');
  await evaluate(`(() => { const menu = document.querySelector('.layer-menu'); if (menu) menu.scrollTop = 168; return true; })()`);
  await sleep(200);
  await shot('shots/batch3-menu.png');
  await closeMenu();

  // 2. 多选颜色：右栏「选区颜色」统计到 #F2B705 共 4 处（含渐变 stop，忽略隐藏填充）。
  await clickLayer('色调乙', 2);
  await clickLayer('色调丙', 2);
  await clickLayer('色调丁', 2);
  const colorRows = await evaluate(`[...document.querySelectorAll('.sel-color-row')].map((el) => ({
    hex: el.querySelector('.sel-color-hex')?.textContent?.trim() ?? '',
    count: el.querySelector('.sel-color-count')?.textContent?.trim() ?? '',
  }))`);
  const amberRow = colorRows.find((row) => row.hex.toLowerCase() === '#f2b705');
  if (!amberRow) throw new Error(`选区颜色没有 #F2B705：${JSON.stringify(colorRows)}`);
  if (amberRow.count !== '×4') throw new Error(`#F2B705 计数应为 ×4，实际 ${amberRow.count}`);
  const colorNote = await evaluate(`(() => {
    const area = [...document.querySelectorAll('.ins-section')].find((el) => el.querySelector('.ins-title')?.textContent.trim() === '选区颜色');
    return area?.querySelector('.ins-note')?.textContent?.trim() ?? '';
  })()`);
  if (!(colorNote.includes('填充 3') && colorNote.includes('渐变 2') && colorNote.includes('描边 1'))) throw new Error(`颜色统计副标题不对：${colorNote}`);
  await shot('shots/batch3-sel-color.png');

  // 3. 批量改色：点色块 → 输入新色 → 应用。
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.sel-color-row')].find((el) => el.dataset.color?.toLowerCase() === '#f2b705');
    row?.querySelector('.sel-color-chip')?.click();
    return true;
  })()`);
  await sleep(300);
  await setInput('.sel-color-input', '#00A06A');
  await evaluate(`document.querySelector('.sel-color-apply')?.click()`);
  await sleep(500);
  const afterReplace = await evaluate(`(() => {
    const area = [...document.querySelectorAll('.ins-section')].find((el) => el.querySelector('.ins-title')?.textContent.trim() === '选区颜色');
    return {
      note: area?.querySelector('.ins-note')?.textContent?.trim() ?? '',
      hexes: [...document.querySelectorAll('.sel-color-hex')].map((el) => el.textContent.trim().toLowerCase()),
    };
  })()`);
  if (!afterReplace.hexes.includes('#00a06a')) throw new Error(`批量改色后没有出现 #00a06a：${JSON.stringify(afterReplace)}`);
  await shot('shots/batch3-color-apply.png');

  // 4. 复制为 SVG / PNG：走右键，读右下角提示条。
  await clickLayer('色调甲');
  await openLayerMenu('色调甲');
  await clickMenu('复制为 SVG');
  const svgToast = await toastText();
  if (!svgToast.includes('已复制 SVG')) throw new Error(`复制 SVG 提示不对：${svgToast}`);
  await shot('shots/batch3-copy-svg.png');
  await openLayerMenu('色调甲');
  await clickMenu('复制为 PNG 2x');
  const pngToast = await toastText();
  await shot('shots/batch3-copy-png.png');

  // 5. 相同文本：全页 3 个「同款标题」一起选中。
  await clickLayer('同文标题');
  await openLayerMenu('同文标题');
  await clickMenu('选择所有相同文本');
  const sameText = await selectedNames();
  if (sameText.length !== 3) throw new Error(`相同文本应 3 层，实际 ${JSON.stringify(sameText)}`);
  await shot('shots/batch3-same-text.png');

  // 6. 所有实例：主卡 → 甲卡 / 乙卡。
  await clickLayer('主卡');
  await openLayerMenu('主卡');
  await clickMenu('选择所有实例');
  const instances = await selectedNames();
  if (instances.length !== 2 || !instances.includes('甲卡') || !instances.includes('乙卡')) {
    throw new Error(`选中所有实例结果不对：${JSON.stringify(instances)}`);
  }
  await shot('shots/batch3-instances.png');

  // 7. 重置全部覆盖：甲卡改过底色，重置后菜单项应变灰。
  await clickLayer('甲卡');
  await openLayerMenu('甲卡');
  await clickMenu('重置全部实例覆盖');
  await openLayerMenu('甲卡');
  const afterReset = await menuItems();
  const resetItem = afterReset.find((item) => item.text.startsWith('重置全部实例覆盖'));
  if (!resetItem) throw new Error('重置后菜单项消失，找不到判定位');
  if (!resetItem.disabled) throw new Error('重置后「重置全部实例覆盖」应禁用');
  await closeMenu();
  await shot('shots/batch3-reset-overrides.png');

  // 8. Ctrl+Shift+F 查找替换：命中 3 处，全部替换后提示 3 处。
  await key('F', 'KeyF', { ctrl: true, shift: true });
  await sleep(400);
  if (!(await evaluate(`Boolean(document.querySelector('.find-card'))`))) throw new Error('查找替换弹窗没打开');
  await setInput('.find-card input[aria-label="查找文字"]', '同款标题');
  const hitCount = await evaluate(`document.querySelectorAll('.find-hit-row').length`);
  if (hitCount !== 4) throw new Error(`命中图层行应 4 行，实际 ${hitCount}`);
  await shot('shots/batch3-find.png');
  await setInput('.find-card input[aria-label="替换文字"]', '新版标题');
  await evaluate(`(() => {
    const btns = [...document.querySelectorAll('.find-card .modal-actions .btn')];
    const all = btns.find((btn) => btn.textContent.trim() === '全部替换');
    if (!all || all.disabled) return false;
    all.click();
    return true;
  })()`);
  await sleep(600);
  const findNotice = await evaluate(`document.querySelector('.find-card .ins-note')?.textContent?.trim() ?? ''`);
  if (!findNotice.includes('已替换 4 处')) throw new Error(`替换结果提示不对：${findNotice}`);
  await shot('shots/batch3-find-replaced.png');
  await evaluate(`(() => {
    const close = document.querySelector('.find-card .dialog-close');
    close?.click();
    return true;
  })()`);
  await sleep(300);

  await clickLayer('同文标题');
  const newText = await textField();
  if (newText !== '新版标题') throw new Error(`替换后文本应为「新版标题」，实际 ${newText}`);

  await key('Escape', 'Escape');
  await evaluate(`(() => {
    const scroll = document.querySelector('.layer-scroll');
    if (scroll) scroll.scrollTop = 0;
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '第三板');
    const caret = row?.querySelector('.layer-caret');
    if (caret?.classList.contains('is-open')) caret.click();
  })()`);
  await sleep(350);
  await shot('shots/batch3-final.png');

  console.log(JSON.stringify({
    ok: true,
    menuTexts,
    colorRows,
    colorNote,
    afterReplace,
    svgToast,
    pngToast,
    sameText,
    instances,
    findNotice,
    newText,
  }));
  ws.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

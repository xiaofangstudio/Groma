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
  const visibleNames = () => evaluate(`[...document.querySelectorAll('.layer-row .layer-name')].map((el) => el.textContent.trim())`);
  const findLayer = async (name) => {
    if ((await visibleNames()).includes(name)) return true;
    await expand('验收板');
    if ((await visibleNames()).includes(name)) return true;
    await expand('小组');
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
  const field = (label) => evaluate(`(() => {
    const box = [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === ${JSON.stringify(label)});
    return box?.querySelector('input')?.value ?? null;
  })()`);
  const selectedNames = () => evaluate(`[...document.querySelectorAll('.layer-row.is-selected .layer-name')].map((el) => el.textContent.trim())`);
  const selectedCount = async () => (await selectedNames()).length;
  const quickOpen = async (query = '') => {
    await key('/', 'Slash', { ctrl: true });
    await sleep(250);
    if (!(await evaluate(`Boolean(document.querySelector('.quick-actions'))`))) throw new Error('快速操作没打开');
    if (query) {
      await evaluate(`(() => {
        const input = document.querySelector('.quick-actions input');
        if (!input) return false;
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(input, ${JSON.stringify(query)});
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      })()`);
      await sleep(250);
    }
  };
  const quickAction = async (id) => {
    const ok = await evaluate(`(() => {
      const btn = document.querySelector('.quick-action[data-action-id="${id}"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
    if (!ok) throw new Error(`快速操作不存在：${id}`);
    await sleep(500);
  };
  const closeQuick = async () => {
    await evaluate(`(() => {
      const shade = document.querySelector('.quick-actions-shade');
      if (!shade) return false;
      shade.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      return true;
    })()`);
    await sleep(220);
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.bringToFront');
  await sleep(1000);
  for (let i = 0; i < 30; i += 1) {
    if (await evaluate(`document.querySelectorAll('.layer-row').length > 0`)) break;
    await sleep(400);
  }
  await expand('验收板');
  await sleep(300);

  // 快速操作面板：查询“选择”，确认第二批命令全部出现。
  await clickLayer('描边甲');
  await quickOpen();
  const quickLabels = await evaluate(`[...document.querySelectorAll('.quick-action-label')].map((el) => el.textContent.trim())`);
  for (const label of ['粘贴并替换', '选择所有相同描边', '选择所有相同效果', '选择所有相同字体', '选择匹配图层', '反选图层', '选择所有兄弟层', '选择父级图层', '选择下一个兄弟层', '选择上一个兄弟层', '反转图层顺序']) {
    if (!quickLabels.includes(label)) throw new Error(`快速操作缺项：${label}`);
  }
  await shot('shots/batch2-quick.png');
  await closeQuick();

  await clickLayer('描边甲');
  await quickOpen();
  await quickAction('same-stroke');
  const sameStroke = await selectedNames();
  if (sameStroke.length !== 2 || !sameStroke.includes('描边乙')) throw new Error(`相同描边结果不对：${JSON.stringify(sameStroke)}`);
  await shot('shots/batch2-same-stroke.png');

  await clickLayer('效果甲');
  await quickOpen();
  await quickAction('same-effect');
  const sameEffect = await selectedNames();
  if (sameEffect.length !== 2 || !sameEffect.includes('效果乙')) throw new Error(`相同效果结果不对：${JSON.stringify(sameEffect)}`);

  await clickLayer('标题甲');
  await quickOpen();
  await quickAction('same-font');
  const sameFont = await selectedNames();
  if (sameFont.length !== 2 || !sameFont.includes('标题乙')) throw new Error(`相同字体结果不对：${JSON.stringify(sameFont)}`);
  await shot('shots/batch2-same-font.png');

  await clickLayer('匹配卡');
  await quickOpen();
  await quickAction('matching-layers');
  const matching = await selectedCount();
  if (matching !== 2) throw new Error(`匹配图层应 2 个，实际 ${matching}`);

  // 反选：选中画板后，其余顶层 3 个外置图层应被选中。
  await clickLayer('验收板');
  await key('A', 'KeyA', { ctrl: true, shift: true });
  const inverse = await selectedNames();
  if (inverse.length !== 3 || inverse.includes('验收板')) throw new Error(`反选结果不对：${JSON.stringify(inverse)}`);
  await shot('shots/batch2-inverse.png');

  // 兄弟 / 父级 / Tab 切换。
  await clickLayer('子块甲');
  await quickOpen();
  await quickAction('select-siblings');
  const siblings = await selectedCount();
  if (siblings !== 3) throw new Error(`兄弟层应 3 个，实际 ${siblings}`);
  await shot('shots/batch2-siblings.png');

  await clickLayer('子块甲');
  await key('Enter', 'Enter', { shift: true });
  const parent = await selectedNames();
  if (parent.length !== 1 || parent[0] !== '小组') throw new Error(`选择父级结果不对：${JSON.stringify(parent)}`);

  await clickLayer('子块乙');
  await key('Tab', 'Tab');
  const nextSibling = await selectedNames();
  if (nextSibling.length !== 1 || nextSibling[0] !== '子块甲') throw new Error(`Tab 下一个兄弟不对：${JSON.stringify(nextSibling)}`);
  await key('Tab', 'Tab', { shift: true });
  const prevSibling = await selectedNames();
  if (prevSibling.length !== 1 || prevSibling[0] !== '子块乙') throw new Error(`Shift+Tab 上一个兄弟不对：${JSON.stringify(prevSibling)}`);

  // 反转图层顺序：顺序甲/乙 槽位互换。
  await clickLayer('顺序甲');
  await clickLayer('顺序乙', 2);
  await quickOpen();
  await quickAction('reverse-order');
  const order = (await visibleNames()).filter((name) => name.startsWith('顺序'));
  if (order.join(',') !== '顺序丙,顺序甲,顺序乙') throw new Error(`反转顺序不对：${JSON.stringify(order)}`);
  await shot('shots/batch2-order.png');

  // 图层名双击就地改名。
  await clickLayer('描边甲');
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '描边甲');
    row?.querySelector('.layer-name')?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    return true;
  })()`);
  await sleep(300);
  const inputReady = await evaluate(`(() => {
    const input = document.querySelector('.layer-name-input');
    if (!input) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, '描边甲改');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
    return true;
  })()`);
  if (!inputReady) throw new Error('双击没有进入改名输入');
  await sleep(450);
  const renamed = (await visibleNames()).includes('描边甲改');
  if (!renamed) throw new Error('图层改名没有生效');
  await shot('shots/batch2-rename.png');

  // 粘贴并替换：复制源块，替换目标块，保留目标坐标。
  await clickLayer('源块');
  await key('c', 'KeyC', { ctrl: true });
  await clickLayer('目标块');
  const beforePaste = { x: await field('X'), y: await field('Y') };
  await key('R', 'KeyR', { ctrl: true, shift: true });
  await sleep(400);
  const afterPaste = { names: await selectedNames(), x: await field('X'), y: await field('Y') };
  if (afterPaste.names.length !== 1 || afterPaste.names[0] !== '源块') throw new Error(`粘贴替换后选择不对：${JSON.stringify(afterPaste.names)}`);
  if (afterPaste.x !== beforePaste.x || afterPaste.y !== beforePaste.y) throw new Error(`粘贴替换坐标漂移：${JSON.stringify(beforePaste)} → ${JSON.stringify(afterPaste)}`);
  await shot('shots/batch2-paste-replace.png');

  await key('Escape', 'Escape');
  await evaluate(`(() => {
    const scroll = document.querySelector('.layer-scroll');
    if (scroll) scroll.scrollTop = 0;
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '验收板');
    const caret = row?.querySelector('.layer-caret');
    if (caret?.classList.contains('is-open')) caret.click();
    return true;
  })()`);
  await sleep(350);
  await shot('shots/batch2-final.png');

  console.log(JSON.stringify({
    ok: true,
    quickLabels,
    sameStroke,
    sameEffect,
    sameFont,
    matching,
    inverse,
    siblings,
    parent,
    nextSibling,
    prevSibling,
    order,
    renamed,
    paste: { beforePaste, afterPaste },
  }));
  ws.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

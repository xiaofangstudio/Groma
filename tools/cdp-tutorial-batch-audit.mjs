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
  const mouse = async (type, x, y, modifiers = 0) =>
    send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, modifiers });
  const key = async (keyName, code, extra = {}) => {
    await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(keyName)}, code: ${JSON.stringify(code)}, bubbles: true, ctrlKey: ${Boolean(extra.ctrl)}, metaKey: false, shiftKey: ${Boolean(extra.shift)}, altKey: ${Boolean(extra.alt)} }))`);
    await sleep(320);
  };
  const rowSpot = (name) => evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === ${JSON.stringify(name)});
    if (!row) return null;
    const label = row.querySelector('.layer-name');
    const rect = (label ?? row).getBoundingClientRect();
    return { x: rect.left + Math.min(rect.width / 2, 36), y: rect.top + rect.height / 2 };
  })()`);
  const clickLayer = async (name, modifiers = 0) => {
    const clickName = async () => evaluate(`(() => {
      const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === ${JSON.stringify(name)});
      if (!row) return false;
      row.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: ${modifiers === 2}, shiftKey: false, altKey: false }));
      return true;
    })()`);
    let clicked = await clickName();
    if (!clicked) {
      await evaluate(`(() => {
        const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '批量板');
        row?.querySelector('.layer-caret')?.click();
        return true;
      })()`);
      await sleep(350);
      clicked = await clickName();
    }
    if (!clicked) throw new Error(`找不到图层：${name}`);
    await sleep(300);
  };
  const field = (label) => evaluate(`(() => {
    const box = [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === ${JSON.stringify(label)});
    return box?.querySelector('input')?.value ?? null;
  })()`);
  const selectedCount = () => evaluate(`document.querySelectorAll('.layer-row.is-selected').length`);
  const quickOpen = async () => {
    await key('/', 'Slash', { ctrl: true });
    await sleep(250);
    if (!(await evaluate(`Boolean(document.querySelector('.quick-actions'))`))) throw new Error('快速操作没打开');
  };
  const quickAction = async (id) => {
    const ok = await evaluate(`(() => {
      const btn = document.querySelector('.quick-action[data-action-id="${id}"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
    if (!ok) throw new Error(`快速操作不存在：${id}`);
    await sleep(450);
  };
  const closeQuick = async () => {
    await evaluate(`(() => {
      const shade = document.querySelector('.quick-actions-shade');
      if (!shade) return false;
      shade.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      return true;
    })()`);
    await sleep(250);
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.bringToFront');
  await sleep(1200);
  for (let i = 0; i < 30; i += 1) {
    if (await evaluate(`document.querySelectorAll('.layer-row').length > 0`)) break;
    await sleep(400);
  }

  await clickLayer('批量板');
  await clickLayer('金色 A');

  await quickOpen();
  const quickLabels = await evaluate(`[...document.querySelectorAll('.quick-action-label')].map((el) => el.textContent.trim())`);
  for (const label of ['粘贴到原位', '整理所选图层', '选择所有相同填充', '不透明度设为 50%']) {
    if (!quickLabels.includes(label)) throw new Error(`快速操作缺项：${label}`);
  }
  await shot('shots/batch-quick.png');
  await closeQuick();

  await key('5', 'Digit5');
  const opacity50 = await field('透明');
  if (opacity50 !== '50') throw new Error(`不透明度没变成 50：${opacity50}`);
  await key('R', 'KeyR', { shift: true });
  const rotation = await field('旋转');
  if (rotation !== '-90') throw new Error(`顺时针旋转不是 -90：${rotation}`);
  await shot('shots/batch-rotate.png');

  await clickLayer('金色 B');
  await quickOpen();
  await quickAction('same-fill');
  const sameSelected = await selectedCount();
  if (sameSelected !== 2) throw new Error(`相同填充应选中 2 层，实际 ${sameSelected}`);

  await clickLayer('小数卡');
  const beforePixel = { x: await field('X'), y: await field('Y'), w: await field('W'), h: await field('H') };
  await quickOpen();
  await quickAction('pixel-grid');
  const afterPixel = { x: await field('X'), y: await field('Y'), w: await field('W'), h: await field('H') };
  if (afterPixel.x !== '40' || afterPixel.y !== '121' || afterPixel.w !== '81' || afterPixel.h !== '60') {
    throw new Error(`像素对齐结果不对：${JSON.stringify(afterPixel)}`);
  }
  await shot('shots/batch-pixel.png');

  await clickLayer('整理 A');
  await clickLayer('整理 B', 2);
  await clickLayer('整理 C', 2);
  await quickOpen();
  await quickAction('tidy');
  await clickLayer('整理 B');
  const tidyB = await field('X');
  await clickLayer('整理 C');
  const tidyC = await field('X');
  if (tidyB !== '96' || tidyC !== '172') throw new Error(`整理结果不对：B=${tidyB} C=${tidyC}`);
  await shot('shots/batch-tidy.png');

  await clickLayer('旋转卡');
  const beforePasteX = await field('X');
  const beforePasteY = await field('Y');
  await key('c', 'KeyC', { ctrl: true });
  await key('v', 'KeyV', { ctrl: true, shift: true });
  const pasteX = await field('X');
  const pasteY = await field('Y');
  if (pasteX !== beforePasteX || pasteY !== beforePasteY) throw new Error(`粘贴到原位坐标漂移：${beforePasteX},${beforePasteY} → ${pasteX},${pasteY}`);

  await clickLayer('批量板');
  await quickOpen();
  await quickAction('select-children');
  const childSelected = await selectedCount();
  if (childSelected !== 9) throw new Error(`容器子层应有 9 个，实际 ${childSelected}`);
  await shot('shots/batch-children.png');

  await clickLayer('墨色卡');
  const eyeClicked = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '墨色卡');
    const btn = row?.querySelector('.layer-act');
    if (!btn) return false;
    btn.dispatchEvent(new MouseEvent('click', { bubbles: true, altKey: true }));
    return true;
  })()`);
  if (!eyeClicked) throw new Error('找不到眼睛按钮');
  await sleep(400);
  const hidden = await evaluate(`[...document.querySelectorAll('.layer-row')].filter((el) => el.classList.contains('is-hidden') && el.querySelector('.layer-name')?.textContent.trim() !== '批量板').map((el) => el.querySelector('.layer-name')?.textContent.trim())`);
  if (hidden.length !== 8 || hidden.includes('墨色卡')) throw new Error(`隐藏其他结果不对：${JSON.stringify(hidden)}`);
  await shot('shots/batch-hide-others.png');

  await clickLayer('金色 A');
  const lockClicked = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '金色 A');
    const buttons = row?.querySelectorAll('.layer-act');
    const btn = buttons?.[1];
    if (!btn) return false;
    btn.dispatchEvent(new MouseEvent('click', { bubbles: true, altKey: true }));
    return true;
  })()`);
  if (!lockClicked) throw new Error('找不到锁按钮');
  await sleep(400);
  const locked = await evaluate(`[...document.querySelectorAll('.layer-row')].filter((el) => el.querySelectorAll('.layer-act')[1]?.title?.startsWith('解锁')).map((el) => el.querySelector('.layer-name')?.textContent.trim())`);
  if (locked.length !== 8 || locked.includes('金色 A')) throw new Error(`锁定其他结果不对：${JSON.stringify(locked)}`);
  await key('Escape', 'Escape');
  await shot('shots/batch-lock-others.png');

  console.log(JSON.stringify({
    ok: true,
    quickCount: quickLabels.length,
    opacity50,
    rotation,
    sameSelected,
    beforePixel,
    afterPixel,
    tidyB,
    tidyC,
    paste: { beforePasteX, beforePasteY, pasteX, pasteY },
    childSelected,
    hidden,
    locked,
  }));
  ws.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

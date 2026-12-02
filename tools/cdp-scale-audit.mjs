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
  const mouse = async (type, x, y, extra = {}) =>
    send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...extra });
  const clickLayer = async (name) => {
    const findRow = () => evaluate(`(() => {
      const row = [...document.querySelectorAll('.layer-row')].find((el) => el.textContent.trim().includes(${JSON.stringify(name)}));
      if (!row) return null;
      const rect = row.getBoundingClientRect();
      return { x: rect.left + 40, y: rect.top + rect.height / 2 };
    })()`);
    let spot = await findRow();
    if (!spot) {
      const caret = await evaluate(`(() => {
        const row = [...document.querySelectorAll('.layer-row')].find((el) => el.textContent.trim().includes('缩放板'));
        const btn = row?.querySelector('.layer-caret');
        if (!btn) return null;
        const rect = btn.getBoundingClientRect();
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      })()`);
      if (caret) {
        await mouse('mousePressed', caret.x, caret.y);
        await mouse('mouseReleased', caret.x, caret.y);
        await sleep(450);
        spot = await findRow();
      }
    }
    if (!spot) throw new Error(`找不到图层：${name}`);
    await mouse('mousePressed', spot.x, spot.y);
    await mouse('mouseReleased', spot.x, spot.y);
    await sleep(450);
  };
  const field = (label, scope = 'body') =>
    evaluate(`(() => {
      const root = document.querySelector(${JSON.stringify(scope)}) ?? document;
      const el = [...root.querySelectorAll('.scrub-field')].find((item) => item.querySelector('.field-label')?.textContent.trim() === ${JSON.stringify(label)});
      return el?.querySelector('input')?.value ?? null;
    })()`);

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.bringToFront');
  await sleep(1200);
  for (let i = 0; i < 30; i += 1) {
    if (await evaluate(`document.querySelectorAll('.layer-row').length > 0`)) break;
    await sleep(400);
  }

  await clickLayer('缩放板');
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', bubbles: true }))`);
  await sleep(500);
  const before = await evaluate(`(() => {
    const panel = Boolean(document.querySelector('.scale-panel'));
    const box = document.querySelector('.scale-overlay')?.getBoundingClientRect();
    return { panel, box: box ? { left: box.left, top: box.top, width: box.width, height: box.height } : null };
  })()`);
  if (!before.panel || !before.box) throw new Error(`缩放工具没就绪：${JSON.stringify(before)}`);
  await shot('shots/scale-before.png');

  const { left, top, width, height } = before.box;
  const fromX = left + width;
  const fromY = top + height;
  const toX = left + width * 2;
  const toY = top + height * 2;
  await mouse('mousePressed', fromX, fromY);
  for (let i = 1; i <= 6; i += 1) {
    await mouse('mouseMoved', fromX + ((toX - fromX) * i) / 6, fromY + ((toY - fromY) * i) / 6);
    await sleep(60);
  }
  await mouse('mouseReleased', toX, toY);
  await sleep(700);

  const after = {
    w: await field('W', '.scale-panel'),
    h: await field('H', '.scale-panel'),
    panelW: await field('W', '.scale-panel'),
  };
  if (after.w !== '800' || after.h !== '600') throw new Error(`画板缩放后尺寸不对：${JSON.stringify(after)}`);
  await shot('shots/scale-after.png');

  const boardBox = await evaluate(`(() => {
    const box = document.querySelector('.scale-overlay')?.getBoundingClientRect();
    return box ? { left: box.left, top: box.top, width: box.width, height: box.height } : null;
  })()`);
  if (!boardBox) throw new Error('缩放后找不到画板缩放框');

  const clickCanvasAt = async (fx, fy) => {
    const spot = { x: boardBox.left + boardBox.width * fx, y: boardBox.top + boardBox.height * fy };
    await mouse('mousePressed', spot.x, spot.y);
    await mouse('mouseReleased', spot.x, spot.y);
    await sleep(450);
  };

  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: '!', code: 'Digit1', shiftKey: true, bubbles: true }))`);
  await sleep(600);

  await clickLayer('圆角卡');
  const card = {
    radius: await field('圆角'),
    w: await field('W'),
  };
  if (card.radius !== '48') throw new Error(`圆角没跟着缩：${JSON.stringify(card)}`);
  await shot('shots/scale-card.png');

  await evaluate(`document.querySelector('.scale-anchor-dot[title="左上"]')?.click()`);
  await evaluate(`[...document.querySelectorAll('.scale-preset')].find((el) => el.textContent.trim() === '0.5×')?.click()`);
  await sleep(450);
  const anchored = {
    x: await field('X'),
    y: await field('Y'),
    w: await field('W', '.scale-panel'),
    h: await field('H', '.scale-panel'),
  };
  if (anchored.x !== '80' || anchored.y !== '80' || anchored.w !== '200' || anchored.h !== '120') {
    throw new Error(`左上锚点缩放位置漂了：${JSON.stringify(anchored)}`);
  }
  await shot('shots/scale-anchor.png');
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', ctrlKey: true, bubbles: true }))`);
  await sleep(450);

  await clickLayer('标题');
  const title = {
    size: await field('字号'),
    w: await field('W'),
  };
  if (title.size !== '40') throw new Error(`字号没跟着缩：${JSON.stringify(title)}`);
  await evaluate(`(() => { const el = document.querySelector('.inspector-scroll'); if (el) el.scrollTop = 560; })()`);
  await sleep(300);
  await shot('shots/scale-text.png');

  console.log(JSON.stringify({ ok: true, before, after, card, title }));
  ws.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

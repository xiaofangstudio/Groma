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
  const key = async (keyName, code) => {
    await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(keyName)}, code: ${JSON.stringify(code)}, bubbles: true }))`);
    await sleep(350);
  };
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
        const row = [...document.querySelectorAll('.layer-row')].find((el) => el.textContent.trim().includes('吸管板'));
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
  const selectedBox = () => evaluate(`(() => {
    const box = document.querySelector('.scale-overlay')?.getBoundingClientRect();
    return box ? { left: box.left, top: box.top, width: box.width, height: box.height } : null;
  })()`);
  const fillValue = () => evaluate(`document.querySelector('.fill-row-value')?.textContent?.trim() ?? null`);

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.bringToFront');
  await sleep(1200);
  for (let i = 0; i < 30; i += 1) {
    if (await evaluate(`document.querySelectorAll('.layer-row').length > 0`)) break;
    await sleep(400);
  }

  await clickLayer('来源块');
  await key('k', 'KeyK');
  const sourceBox = await selectedBox();
  if (!sourceBox) throw new Error('读不到来源块位置');
  const sourcePoint = { x: sourceBox.left + sourceBox.width / 2, y: sourceBox.top + sourceBox.height / 2 };

  await clickLayer('目标卡');
  const before = await fillValue();
  if (before !== '#D9D9D9') throw new Error(`目标卡初值不对：${before}`);

  await key('i', 'KeyI');
  await mouse('mouseMoved', sourcePoint.x, sourcePoint.y);
  await sleep(350);
  const hud = await evaluate(`document.querySelector('.eyedropper-value')?.textContent?.trim() ?? null`);
  if (hud !== '#27AE60') throw new Error(`吸管 HUD 颜色不对：${hud}`);
  await shot('shots/eye-hover.png');

  await mouse('mousePressed', sourcePoint.x, sourcePoint.y);
  await mouse('mouseReleased', sourcePoint.x, sourcePoint.y);
  await sleep(450);
  const after = await fillValue();
  if (after !== '#27AE60') throw new Error(`目标卡没变色：${after}`);
  await shot('shots/eye-after.png');

  await clickLayer('文字');
  const textBefore = await fillValue();
  if (textBefore !== '#221C00') throw new Error(`文字初值不对：${textBefore}`);
  await mouse('mousePressed', sourcePoint.x, sourcePoint.y);
  await mouse('mouseReleased', sourcePoint.x, sourcePoint.y);
  await sleep(450);
  const textAfter = await fillValue();
  if (textAfter !== '#27AE60') throw new Error(`文字没变色：${textAfter}`);
  await shot('shots/eye-text.png');

  console.log(JSON.stringify({ ok: true, before, after, textBefore, textAfter, hud }));
  ws.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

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
  const key = (keyName) => evaluate(`(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(keyName)}, bubbles: true }));
    return true;
  })()`);

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.bringToFront');
  await sleep(1200);
  for (let i = 0; i < 30; i += 1) {
    if (await evaluate(`document.querySelectorAll('.layer-row').length > 0`)) break;
    await sleep(400);
  }

  const opened = await evaluate(`(() => {
    const button = document.querySelector('.present-split > .export-btn');
    if (!button) return false;
    button.click();
    return true;
  })()`);
  if (!opened) throw new Error('找不到演示按钮');
  await sleep(1400);

  const geometry = () => evaluate(`(() => {
    const design = document.querySelector('.pv-design')?.getBoundingClientRect();
    const frame = document.querySelector('.pv-overlay-frame');
    const scrim = document.querySelector('.pv-overlay-scrim');
    if (!design || !frame) return null;
    const r = frame.getBoundingClientRect();
    return {
      count: document.querySelectorAll('.pv-overlay-frame').length,
      left: Math.round(((r.left - design.left) / design.width) * 1000) / 1000,
      top: Math.round(((r.top - design.top) / design.height) * 1000) / 1000,
      width: Math.round((r.width / design.width) * 1000) / 1000,
      height: Math.round((r.height / design.height) * 1000) / 1000,
      scrim: scrim ? Number(getComputedStyle(scrim).opacity) : null,
      blur: scrim ? getComputedStyle(scrim).backdropFilter : null,
    };
  })()`);

  const clickHotspot = (label) => evaluate(`(() => {
    const el = [...document.querySelectorAll('.proto-hotspot')].find((node) => (node.title || '').includes(${JSON.stringify(label)}));
    if (!el) return [...document.querySelectorAll('.proto-hotspot')].map((node) => node.title);
    el.click();
    return true;
  })()`);

  const result = {};

  // 1. 打开浮层：居中、尺寸 300×220、遮罩 0.45
  result.opened = await clickHotspot('菜单浮层');
  await sleep(500);
  result.menu = await geometry();
  await shot('shots/overlay-menu.png');

  // 2. 交换浮层：仍是 300×180 居中，遮罩换成模糊
  result.swapped = await clickHotspot('删除确认浮层');
  await sleep(500);
  result.confirm = await geometry();
  await shot('shots/overlay-swap.png');

  // 3. 关闭浮层：浮层全部消失
  result.closed = await clickHotspot('关闭浮层');
  await sleep(400);
  result.afterClose = await evaluate(`document.querySelectorAll('.pv-overlay-frame').length`);

  // 4. 重新打开后点外部关闭
  await clickHotspot('菜单浮层');
  await sleep(400);
  result.reopen = await evaluate(`document.querySelectorAll('.pv-overlay-frame').length`);
  await evaluate(`(() => {
    const scrim = document.querySelector('.pv-overlay-scrim');
    scrim.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    return true;
  })()`);
  await sleep(400);
  result.outsideClose = await evaluate(`document.querySelectorAll('.pv-overlay-frame').length`);

  // 5. Esc 关闭浮层但不退出演示
  await clickHotspot('菜单浮层');
  await sleep(400);
  await key('Escape');
  await sleep(300);
  result.escClose = await evaluate(`({ overlays: document.querySelectorAll('.pv-overlay-frame').length, present: Boolean(document.querySelector('.pv-backdrop')) })`);

  // 6. 检查器里的浮层设置（先退出演示，选菜单浮层）
  for (let i = 0; i < 3; i += 1) {
    if (!(await evaluate(`Boolean(document.querySelector('.pv-backdrop'))`))) break;
    await key('Escape');
    await sleep(400);
  }
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.textContent.includes('菜单浮层'));
    row?.click();
    return Boolean(row);
  })()`);
  await sleep(600);
  result.inspector = await evaluate(`(() => {
    const section = [...document.querySelectorAll('.ins-section')].find((el) => el.textContent.includes('浮层'));
    const text = section ? section.textContent.replace(/\\s+/g, ' ') : '';
    const selects = section ? [...section.querySelectorAll('select')].map((el) => el.value) : [];
    return { found: Boolean(section), text: text.slice(0, 240), selects };
  })()`);
  await shot('shots/overlay-inspector.png');

  const ok =
    result.opened === true &&
    result.menu?.count === 1 &&
    Math.abs(result.menu.left - 0.115) < 0.02 &&
    Math.abs(result.menu.top - 0.359) < 0.02 &&
    Math.abs(result.menu.width - 0.769) < 0.02 &&
    Math.abs(result.menu.height - 0.282) < 0.02 &&
    result.menu.scrim > 0.4 &&
    result.swapped === true &&
    result.confirm?.count === 1 &&
    Math.abs(result.confirm.width - 0.769) < 0.02 &&
    Math.abs(result.confirm.height - 0.23) < 0.02 &&
    (result.confirm.blur || '').includes('blur') &&
    result.afterClose === 0 &&
    result.reopen === 1 &&
    result.outsideClose === 0 &&
    result.escClose?.overlays === 0 &&
    result.escClose?.present === true &&
    result.inspector?.found === true;

  console.log(JSON.stringify({ ok, result }, null, 2));
  ws.close();
  if (!ok) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});





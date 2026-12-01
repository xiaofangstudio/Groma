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
  const key = (keyName, extra = {}) => evaluate(`(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', ${JSON.stringify({ key: keyName, bubbles: true, ...extra })}));
    return true;
  })()`);
  const menuTexts = () => evaluate(`[...document.querySelectorAll('.pv-menu .pv-menu-item')].map((el) => el.textContent.trim().replace(/\\s+/g, ' '))`);
  const counter = () => evaluate(`document.querySelector('.pv-counter')?.textContent.trim() ?? null`);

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

  const layout = await evaluate(`(() => ({
    present: Boolean(document.querySelector('.pv-backdrop')),
    top: Boolean(document.querySelector('.pv-top')),
    sidebar: Boolean(document.querySelector('.pv-side')),
    flows: [...document.querySelectorAll('.pv-flow-name')].map((el) => el.textContent.trim()),
    description: document.querySelector('.pv-flow-desc')?.textContent.trim() ?? null,
    counter: document.querySelector('.pv-counter')?.textContent.trim() ?? null,
    device: document.querySelector('.pv-device-btn')?.textContent.trim() ?? null,
    stage: (() => {
      const el = document.querySelector('.pv-screen');
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      return { w: Math.round(rect.width), h: Math.round(rect.height) };
    })(),
  }))()`);
  if (!layout.present || !layout.top) throw new Error(`演示视图没打开：${JSON.stringify(layout)}`);
  if (!layout.flows.includes('欢迎页')) throw new Error(`流程列表不对：${JSON.stringify(layout)}`);
  if (layout.counter !== '1 / 3') throw new Error(`计数不对：${JSON.stringify(layout)}`);
  if (!layout.stage || layout.stage.w < 200) throw new Error(`舞台没有尺寸：${JSON.stringify(layout)}`);
  await shot('shots/present-view.png');

  // 选项菜单
  await evaluate(`document.querySelector('[title="演示选项"]')?.click()`);
  await sleep(450);
  const options = await menuTexts();
  for (const label of ['实际尺寸 (100%)', '响应式', '适应宽度', '适应宽高', '填满屏幕', '高级设置', '隐藏界面']) {
    if (!options.some((text) => text.includes(label))) throw new Error(`选项菜单缺「${label}」：${JSON.stringify(options)}`);
  }
  await shot('shots/present-options.png');

  // 高级设置子菜单
  await evaluate(`[...document.querySelectorAll('.pv-menu .pv-menu-item')].find((el) => el.textContent.includes('高级设置'))?.click()`);
  await sleep(400);
  const advanced = await menuTexts();
  for (const label of ['启用快捷键', '点击时显示提示', '辅助功能控制…', '离线可用']) {
    if (!advanced.some((text) => text.includes(label))) throw new Error(`高级设置缺「${label}」：${JSON.stringify(advanced)}`);
  }
  await shot('shots/present-advanced.png');
  await evaluate(`document.querySelector('.pv-veil')?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))`);
  await sleep(250);

  // 设备菜单
  await evaluate(`document.querySelector('.pv-device-btn')?.click()`);
  await sleep(450);
  const devices = await menuTexts();
  for (const label of ['MacBook Air', 'MacBook Pro 14"', 'TV', '适应屏幕', '放大到填满屏幕', '设备 100%', '显示设备框']) {
    if (!devices.some((text) => text.includes(label))) throw new Error(`设备菜单缺「${label}」：${JSON.stringify(devices)}`);
  }
  await shot('shots/present-device.png');
  await evaluate(`[...document.querySelectorAll('.pv-menu .pv-menu-item')].find((el) => el.textContent.includes('MacBook Air'))?.click()`);
  await sleep(800);
  const withDevice = await evaluate(`(() => ({
    device: document.querySelector('.pv-device-btn')?.textContent.trim() ?? null,
    frame: Boolean(document.querySelector('.pv-device.has-frame')),
  }))()`);
  if (!withDevice.frame) throw new Error(`设备框没出现：${JSON.stringify(withDevice)}`);
  await shot('shots/present-device-mac.png');

  // 缩放轮换 + 翻屏 + 重新开始
  const beforeWidth = await evaluate(`Math.round(document.querySelector('.pv-screen').getBoundingClientRect().width)`);
  await key('z');
  await sleep(500);
  const afterWidth = await evaluate(`Math.round(document.querySelector('.pv-screen').getBoundingClientRect().width)`);
  if (beforeWidth === afterWidth) throw new Error(`Z 没有切换缩放：${beforeWidth}`);
  await key('ArrowRight');
  await sleep(700);
  if ((await counter()) !== '2 / 3') throw new Error(`→ 没翻到第二屏：${await counter()}`);
  await key('z');
  await sleep(400);
  await shot('shots/present-next.png');
  await key('r');
  await sleep(600);
  if ((await counter()) !== '1 / 3') throw new Error(`R 没回到起点：${await counter()}`);

  // 隐藏界面
  await key('\\', { ctrlKey: true });
  await sleep(600);
  const bare = await evaluate(`(() => ({ top: Boolean(document.querySelector('.pv-top')), tip: Boolean(document.querySelector('.pv-bare-tip')), restore: Boolean(document.querySelector('.pv-restore')) }))()`);
  if (bare.top || !bare.tip || !bare.restore) throw new Error(`隐藏界面不完整：${JSON.stringify(bare)}`);
  await shot('shots/present-bare.png');
  await key('Escape');
  await sleep(500);
  if (!(await evaluate(`Boolean(document.querySelector('.pv-top'))`))) throw new Error('Esc 没恢复工具栏');

  // 提示点击
  await evaluate(`document.querySelector('[title="演示选项"]')?.click()`);
  await sleep(300);
  await evaluate(`[...document.querySelectorAll('.pv-menu .pv-menu-item')].find((el) => el.textContent.includes('高级设置'))?.click()`);
  await sleep(300);
  await evaluate(`[...document.querySelectorAll('.pv-menu .pv-menu-item')].find((el) => el.textContent.includes('点击时显示提示'))?.click()`);
  await sleep(300);
  await evaluate(`document.querySelector('.pv-veil')?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))`);
  await sleep(250);
  await evaluate(`(() => {
    const stage = document.querySelector('.pv-screen .proto-frame');
    if (!stage) return false;
    stage.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    return true;
  })()`);
  await sleep(300);
  const hints = await evaluate(`document.querySelectorAll('.proto-hotspot.is-hint').length`);
  if (!hints) throw new Error('点击时没有出现热区提示');
  await shot('shots/present-hints.png');

  // 关闭演示，打开内联预览
  await key('Escape');
  await sleep(600);
  if (await evaluate(`Boolean(document.querySelector('.pv-backdrop'))`)) throw new Error('演示没关闭');
  await key(' ', { shiftKey: true, code: 'Space' });
  await sleep(1000);
  const inline = await evaluate(`(() => ({
    open: Boolean(document.querySelector('.pv-inline')),
    bar: Boolean(document.querySelector('.pv-inline-bar')),
    name: document.querySelector('.pv-inline-name')?.textContent.trim() ?? null,
  }))()`);
  if (!inline.open || !inline.name) throw new Error(`内联预览没打开：${JSON.stringify(inline)}`);
  await shot('shots/preview-inline.png');

  await evaluate(`document.querySelector('.pv-inline [title="缩放与预览选项"]')?.click()`);
  await sleep(400);
  const more = await menuTexts();
  for (const label of ['适应宽度', '响应式', '跟随原型', '窗口缩到 100%', '重置宽高比']) {
    if (!more.some((text) => text.includes(label))) throw new Error(`预览菜单缺「${label}」：${JSON.stringify(more)}`);
  }
  await shot('shots/preview-more.png');

  console.log('present audit ok', JSON.stringify({ layout, options: options.length, devices: devices.length, hints }));
  await shot('shots/present-final.png');
  ws.close();
}

await main();

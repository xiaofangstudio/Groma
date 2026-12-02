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
  const clickLayer = (name) => evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.textContent.trim().includes(${JSON.stringify(name)}));
    if (!row) return false;
    row.click();
    return true;
  })()`);
  const setFlow = async (desc) => {
    const toggled = await evaluate(`(() => {
      const label = [...document.querySelectorAll('label.auto-layout-check')].find((el) => el.textContent.includes('流程起点'));
      const box = label?.querySelector('input[type=checkbox]');
      if (!box) return 'no-box';
      if (!box.checked) box.click();
      return box.checked;
    })()`);
    if (toggled !== true) throw new Error(`流程起点勾选失败：${toggled}`);
    await sleep(300);
    const typed = await evaluate(`(() => {
      const input = document.querySelector('.flow-desc-input');
      if (!input) return false;
      input.focus();
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, ${JSON.stringify(desc)});
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.blur();
      return true;
    })()`);
    if (!typed) throw new Error('流程描述输入框没出现');
    await sleep(300);
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.bringToFront');
  await sleep(1200);
  for (let i = 0; i < 30; i += 1) {
    if (await evaluate(`document.querySelectorAll('.layer-row').length > 0`)) break;
    await sleep(400);
  }

  if (!(await clickLayer('欢迎页'))) throw new Error('找不到欢迎页图层');
  await sleep(500);
  await setFlow('注册主流程');
  const homeState = await evaluate(`(() => ({
    checked: Boolean([...document.querySelectorAll('label.auto-layout-check')].find((el) => el.textContent.includes('流程起点'))?.querySelector('input')?.checked),
    desc: document.querySelector('.flow-desc-input')?.value ?? null,
  }))()`);
  if (!homeState.checked || homeState.desc !== '注册主流程') throw new Error(`欢迎页流程状态不对：${JSON.stringify(homeState)}`);
  await shot('shots/flow-start.png');

  if (!(await clickLayer('列表页'))) throw new Error('找不到列表页图层');
  await sleep(500);
  await setFlow('浏览流程');
  await sleep(400);
  await shot('shots/flow-canvas.png');

  const opened = await evaluate(`(() => {
    const button = document.querySelector('.present-split > .export-btn');
    if (!button) return false;
    button.click();
    return true;
  })()`);
  if (!opened) throw new Error('找不到演示按钮');
  await sleep(1500);

  const present = await evaluate(`(() => ({
    names: [...document.querySelectorAll('.pv-flow-name')].map((el) => el.textContent.trim()),
    side: Boolean(document.querySelector('.pv-side')),
  }))()`);
  if (!present.names.includes('欢迎页') || !present.names.includes('列表页')) {
    throw new Error(`流程列表缺项：${JSON.stringify(present)}`);
  }
  const openFlow = async (name) => {
    const spot = await evaluate(`(() => {
      const el = [...document.querySelectorAll('.pv-flow-name')].find((item) => item.textContent.trim() === ${JSON.stringify(name)});
      const button = el?.closest('button.pv-flow');
      if (!button) return null;
      const rect = button.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    })()`);
    if (!spot) throw new Error(`点不到流程：${name}`);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: spot.x, y: spot.y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: spot.x, y: spot.y, button: 'left', clickCount: 1 });
    await sleep(600);
    return evaluate(`document.querySelector('.pv-flow-desc')?.textContent.trim() ?? null`);
  };
  const homeDesc = await openFlow('欢迎页');
  if (homeDesc !== '注册主流程') {
    const debug = await evaluate(`(() => ({
      pressed: [...document.querySelectorAll('.pv-flow')].map((el) => [el.textContent.trim(), el.getAttribute('aria-pressed')]),
      label: document.querySelector('.pv-flow-label')?.textContent.trim() ?? null,
      desc: document.querySelector('.pv-flow-desc')?.textContent.trim() ?? null,
      counter: document.querySelector('.pv-counter')?.textContent.trim() ?? null,
    }))()`);
    throw new Error(`欢迎页描述不对：${homeDesc} ${JSON.stringify(debug)}`);
  }
  await shot('shots/flow-present.png');
  const listDesc = await openFlow('列表页');
  if (listDesc !== '浏览流程') throw new Error(`列表页描述不对：${listDesc}`);
  await shot('shots/flow-present-list.png');
  console.log(JSON.stringify({ ok: true, homeState, present, homeDesc, listDesc }));
  ws.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

import fs from 'node:fs';

const port = process.env.CDP_PORT || '9257';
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

  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(900);
  const box = await evaluate(`(() => {
    const card = document.querySelector('.recent-card');
    if (!card) return null;
    const rect = card.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  })()`);
  if (!box) throw new Error('没有最近工程卡片');
  await evaluate(`(() => {
    const card = document.querySelector('.recent-card');
    card?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: ${box.x}, clientY: ${box.y} }));
    return true;
  })()`);
  await sleep(300);
  const menu = await evaluate(`(() => {
    const menu = document.querySelector('.home-context-menu');
    const rect = menu?.getBoundingClientRect();
    return {
      items: [...(menu?.querySelectorAll('.canvas-context-item span') ?? [])].map((el) => el.textContent.trim()),
      height: rect?.height ?? 0,
      top: rect?.top ?? 0,
      bottom: rect?.bottom ?? 0,
      viewport: innerHeight,
    };
  })()`);
  if (!menu.items.includes('在文件夹中打开')) throw new Error(`工程右键菜单没有“在文件夹中打开”：${JSON.stringify(menu)}`);
  if (menu.bottom > menu.viewport) throw new Error(`工程右键菜单溢出视口：${JSON.stringify(menu)}`);
  await shot('shots/welcome-context-reveal.png');
  console.log('WELCOME_MENU', JSON.stringify(menu));
  ws.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

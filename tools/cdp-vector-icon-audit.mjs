import fs from 'node:fs';

const port = process.env.CDP_PORT || '9272';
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

  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(900);
  await evaluate(`(() => {
    const frame = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '旋转演示');
    frame?.querySelector('.layer-caret')?.click();
  })()`);
  await sleep(300);
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '椭圆 1');
    row?.querySelector('.layer-name')?.click();
  })()`);
  await sleep(500);
  const state = await evaluate(`(() => {
    const btn = document.querySelector('.bool-btn');
    const label = btn?.querySelector('span:not(.tool-caret)')?.textContent?.trim() ?? '';
    return {
      exists: Boolean(btn),
      label,
      hasIcon: Boolean(btn?.querySelector('svg')),
      width: btn ? Math.round(btn.getBoundingClientRect().width) : 0,
      title: btn?.getAttribute('title') ?? '',
      selected: [...document.querySelectorAll('.layer-row.is-selected .layer-name')].map((el) => el.textContent.trim()),
    };
  })()`);
  if (!state.exists || !state.hasIcon) throw new Error(`矢量菜单没有图标：${JSON.stringify(state)}`);
  if (state.label.includes('矢量') || state.label.includes('布尔')) throw new Error(`矢量菜单仍带文字：${JSON.stringify(state)}`);
  if (state.width > 40) throw new Error(`图标按钮过宽：${JSON.stringify(state)}`);
  const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  fs.writeFileSync('shots/topbar-vector-icon.png', Buffer.from(shot.data, 'base64'));
  console.log('VECTOR_ICON', JSON.stringify(state));
  ws.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

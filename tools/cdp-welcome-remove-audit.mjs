import fs from 'node:fs';

const port = process.env.CDP_PORT || '9252';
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
  const state = () => evaluate(`(() => ({
    names: [...document.querySelectorAll('.recent-card .recent-name')].map((el) => el.textContent.trim()),
    cards: document.querySelectorAll('.recent-card').length,
    disabled: [...document.querySelectorAll('.recent-delete')].map((el) => el.disabled),
    toast: document.querySelector('.welcome-toast')?.textContent.trim() ?? null,
    error: document.querySelector('.welcome-toast .is-error')?.textContent.trim() ?? null,
  }))()`);

  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(1000);
  const before = await state();
  if (before.cards === 0) throw new Error('欢迎页没有最近工程，无法测试删除');
  await evaluate(`(() => document.querySelector('.recent-delete')?.click())()`);
  await sleep(1400);
  const after = await state();
  if (after.cards !== before.cards - 1) throw new Error(`点击删除后卡片数没减少：${before.cards}→${after.cards} ${JSON.stringify(after)}`);
  await shot('shots/welcome-remove-after.png');
  console.log('WELCOME_BEFORE', JSON.stringify(before));
  console.log('WELCOME_AFTER', JSON.stringify(after));
  ws.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

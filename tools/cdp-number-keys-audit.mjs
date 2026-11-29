import fs from 'node:fs';

const port = process.env.CDP_PORT || '9256';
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
  const valueOf = (label) => evaluate(`(() => [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === ${JSON.stringify(label)})?.querySelector('.field-input')?.value ?? null)()`);

  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(850);
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '数值拖拽演示');
    row?.querySelector('.layer-caret')?.click();
  })()`);
  await sleep(250);
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '红块');
    row?.querySelector('.layer-name')?.click();
  })()`);
  await sleep(250);
  const before = Number(await valueOf('W'));
  if (!Number.isFinite(before)) throw new Error('找不到 W 字段');
  await evaluate(`(() => {
    const input = [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === 'W')?.querySelector('.field-input');
    input?.focus();
    return !!input;
  })()`);
  for (let i = 0; i < 3; i += 1) {
    await evaluate(`(() => {
      const input = [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === 'W')?.querySelector('.field-input');
      input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', code: 'ArrowUp', bubbles: true, cancelable: true }));
      return true;
    })()`);
    await sleep(120);
  }
  const afterUp = Number(await valueOf('W'));
  if (!(afterUp > before)) throw new Error(`↑ 没有增加 W：${before}→${afterUp}`);
  await evaluate(`(() => {
    const input = [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === 'W')?.querySelector('.field-input');
    input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown', bubbles: true, cancelable: true }));
    return true;
  })()`);
  await sleep(180);
  const afterDown = Number(await valueOf('W'));
  if (!(afterDown < afterUp)) throw new Error(`↓ 没有减少 W：${afterUp}→${afterDown}`);
  await shot('shots/number-arrow-key.png');
  console.log('ARROW_W', JSON.stringify({ before, afterUp, afterDown }));
  ws.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

import fs from 'node:fs';

const port = process.env.CDP_PORT || '9266';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = targets.find((t) => t.type === 'page' && /tauri|127\.0\.0\.1|localhost/.test(t.url)) ?? targets.find((t) => t.type === 'page');
  if (!page) throw new Error('没有 Groma 页面');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0;
  const pending = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (!m.id) return;
    const slot = pending.get(m.id);
    if (!slot) return;
    pending.delete(m.id);
    m.error ? slot.reject(new Error(m.error.message)) : slot.resolve(m.result);
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const id = ++seq;
    pending.set(id, { resolve: res, reject: rej });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result?.value;
  };
  const shot = async (path) => {
    const r = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    fs.writeFileSync(path, Buffer.from(r.data, 'base64'));
  };
  const pick = async (name) => {
    await evaluate(`(() => {
      const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === ${JSON.stringify(name)});
      row?.querySelector('.layer-name')?.click();
    })()`);
    await sleep(240);
  };
  const key = async (key, code, extra = '') => {
    await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(key)}, code: ${JSON.stringify(code)}${extra ? `, ${extra}` : ''}, bubbles: true }))`);
    await sleep(300);
  };
  const hex = () => evaluate(`(() => {
    const input = [...document.querySelectorAll('.right-panel input, aside input, .inspector input')].find((el) => /^#[0-9a-f]{6}$/i.test(el.value) && el.offsetParent);
    return input?.value ?? null;
  })()`);

  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(900);
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '翻转板');
    row?.querySelector('.layer-caret')?.click();
  })()`);
  await sleep(250);

  await pick('缺角矩形');
  const sourceHex = await hex();
  await key('c', 'KeyC', 'altKey: true, ctrlKey: true');
  await pick('待旋转矩形');
  const beforeHex = await hex();
  await key('v', 'KeyV', 'altKey: true, ctrlKey: true');
  const afterHex = await hex();
  await shot('shots/style-paste.png');
  console.log('STYLE', JSON.stringify({ sourceHex, beforeHex, afterHex }));
  if (!sourceHex || !beforeHex) throw new Error('读不到填充颜色');
  if (afterHex?.toLowerCase() !== sourceHex.toLowerCase()) throw new Error(`粘贴样式后颜色没变：${beforeHex} → ${afterHex}`);
  console.log('OK');
  ws.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

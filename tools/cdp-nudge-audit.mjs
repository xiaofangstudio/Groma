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
  const xField = () => evaluate(`(() => [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === 'X')?.querySelector('.field-input')?.value ?? null)()`);

  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(900);
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '翻转板');
    row?.querySelector('.layer-caret')?.click();
  })()`);
  await sleep(250);
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '待旋转矩形');
    row?.querySelector('.layer-name')?.click();
  })()`);
  await sleep(250);

  await evaluate(`window.dispatchEvent(new CustomEvent('groma:nudge'))`);
  await sleep(300);
  const inputs = await evaluate(`(() => [...document.querySelectorAll('.nudge-grid input')].map((el) => el.value))()`);
  if (inputs.length !== 2) throw new Error('微调步长弹窗没出现');
  await evaluate(`(() => {
    const [small, big] = document.querySelectorAll('.nudge-grid input');
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    set.call(small, '5'); small.dispatchEvent(new Event('input', { bubbles: true }));
    set.call(big, '50'); big.dispatchEvent(new Event('input', { bubbles: true }));
    [...document.querySelectorAll('.modal-actions .btn')].find((el) => el.textContent.trim() === '保存')?.click();
  })()`);
  await sleep(300);
  const opened = await evaluate(`Boolean(document.querySelector('.nudge-card'))`);
  if (opened) throw new Error('保存后弹窗没关');

  const x0 = Number(await xField());
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true }))`);
  await sleep(320);
  const x1 = Number(await xField());
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', shiftKey: true, bubbles: true }))`);
  await sleep(320);
  const x2 = Number(await xField());
  await shot('shots/nudge-step.png');
  console.log('NUDGE', JSON.stringify({ inputs, x0, x1, x2 }));
  if (x1 - x0 !== 5) throw new Error(`小步不是 5：${x0} → ${x1}`);
  if (x2 - x1 !== 50) throw new Error(`大步不是 50：${x1} → ${x2}`);
  console.log('OK');
  ws.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

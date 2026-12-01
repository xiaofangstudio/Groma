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
  const read = (label) => evaluate(`(() => {
    const f = [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === ${JSON.stringify(label)});
    return f?.querySelector('input')?.value ?? null;
  })()`);
  const type = async (label, text) => {
    await evaluate(`(() => {
      const f = [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === ${JSON.stringify(label)});
      const input = f.querySelector('input');
      input.focus();
      input.select();
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, ${JSON.stringify(text)});
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await sleep(120);
    await evaluate(`(() => {
      const f = [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === ${JSON.stringify(label)});
      const input = f.querySelector('input');
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      input.blur();
    })()`);
    await sleep(320);
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(800);
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '翻转板');
    row?.querySelector('.layer-caret')?.click();
  })()`);
  await sleep(250);
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '待旋转矩形');
    row?.querySelector('.layer-name')?.click();
  })()`);
  await sleep(300);

  const before = { x: await read('X'), rotation: await read('旋转') };
  await type('X', '+10');
  const afterX = await read('X');
  await type('旋转', '27');
  const rotated = await read('旋转');
  await type('旋转', '*2');
  const afterMul = await read('旋转');
  await type('W', '(x/2)+6');
  const afterHalf = await read('W');
  await type('Y', 'mixed+100');
  const afterMixed = await read('Y');
  await shot('shots/equation-check.png');
  console.log('EQ', JSON.stringify({ before, afterX, rotated, afterMul, afterHalf, afterMixed }));

  if (Number(before.x) !== 120) throw new Error(`初始 X 不是 120：${before.x}`);
  if (Number(afterX) !== 130) throw new Error(`+10 没算成 130：${afterX}`);
  if (Number(rotated) !== 27) throw new Error(`旋转 27 没生效：${rotated}`);
  if (Number(afterMul) !== 54) throw new Error(`*2 没算成 54：${afterMul}`);
  if (Number(afterHalf) !== 156) throw new Error(`(x/2)+6 没算成 156：${afterHalf}`);
  if (Number(afterMixed) !== 480) throw new Error(`mixed+100 没算成 480：${afterMixed}`);
  console.log('OK');
  ws.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

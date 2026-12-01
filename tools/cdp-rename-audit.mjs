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
  const layerNames = () => evaluate(`[...document.querySelectorAll('.layer-row .layer-name')].map((el) => el.textContent.trim())`);

  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(900);
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '翻转板');
    row?.querySelector('.layer-caret')?.click();
  })()`);
  await sleep(250);

  // 依次追加选中三个子层
  const pickRow = async (name, modifiers) => {
    await evaluate(`(() => {
      const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === ${JSON.stringify(name)});
      const target = row?.querySelector('.layer-name');
      target?.dispatchEvent(new MouseEvent('click', { bubbles: true, ${modifiers} }));
    })()`);
    await sleep(220);
  };
  await pickRow('待旋转矩形', '');
  await pickRow('缺角矩形', 'shiftKey: true');
  await pickRow('字母 F', 'shiftKey: true');

  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', code: 'KeyR', ctrlKey: true, bubbles: true }))`);
  await sleep(350);
  const dialogOpen = await evaluate(`Boolean(document.querySelector('.rename-card'))`);
  if (!dialogOpen) throw new Error('Ctrl+R 没打开重命名弹窗');
  await shot('shots/rename-dialog.png');

  const previewRows = await evaluate(`[...document.querySelectorAll('.rename-preview-row')].map((el) => el.textContent.trim())`);
  await evaluate(`(() => {
    const input = document.querySelector('.rename-input input');
    input.focus();
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, '图标 {n}');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await sleep(200);
  const previewAfter = await evaluate(`[...document.querySelectorAll('.rename-preview-row')].map((el) => el.textContent.trim())`);
  await evaluate(`(() => {
    const input = document.querySelector('.rename-input input');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  })()`);
  await sleep(420);
  const names = await layerNames();
  await shot('shots/rename-after.png');
  console.log('RENAME', JSON.stringify({ previewRows, previewAfter, names }));
  if (!names.includes('图标 1') || !names.includes('图标 2') || !names.includes('图标 3')) {
    throw new Error(`改名结果不对：${JSON.stringify(names)}`);
  }
  if (await evaluate(`Boolean(document.querySelector('.rename-card'))`)) throw new Error('改名后弹窗没关');
  console.log('OK');
  ws.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

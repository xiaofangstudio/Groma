import fs from 'node:fs';
const port = process.env.CDP_PORT || '9485';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = targets.find((t) => t.type === 'page');
  if (!page) throw new Error('没有页面目标');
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
    if (msg.error) slot.reject(new Error(msg.error.message)); else slot.resolve(msg.result);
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
    const result = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path, Buffer.from(result.data, 'base64'));
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(3000);

  console.log('SELECT', await evaluate(`(() => {
    const row = document.querySelector('.layer-row[data-node-id="cc-master"]');
    if (!row) return 'no-row';
    row.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return 'ok';
  })()`));
  await sleep(900);

  console.log('TYPE', await evaluate(`(() => {
    const input = document.querySelector('.component-description-field textarea');
    if (!input) return 'no-textarea';
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    input.focus();
    setter.call(input, '边输入边 Ctrl+S 验收：描述无需失焦即可落盘。');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return { active: document.activeElement?.tagName, value: input.value };
  })()`));
  await sleep(300);
  console.log('SAVE', await evaluate(`(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true }));
    return 'sent';
  })()`));
  await sleep(2200);
  console.log('STATE', JSON.stringify(await evaluate(`(() => ({
    active: document.activeElement?.tagName,
    value: document.querySelector('.component-description-field textarea')?.value ?? '',
    saveText: document.querySelector('.status-save')?.textContent?.trim() ?? document.querySelector('.status-bar')?.textContent?.trim() ?? '',
    toast: document.querySelector('.toast')?.textContent?.trim() ?? '',
  }))()`)));
  await evaluate(`document.querySelector('.component-description-field')?.scrollIntoView({ block: 'center' })`);
  await sleep(300);
  await shot('shots/final-save-while-typing.png');
  ws.close();
}

main().catch((error) => { console.error(error); process.exit(1); });

const port = process.env.CDP_PORT || '9241';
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
  await send('Runtime.enable');
  await sleep(2600);

  await evaluate(`(() => {
    const row = document.querySelector('.layer-row[data-node-id="frame-1"]');
    row?.querySelector('.layer-caret')?.click();
    return Boolean(row);
  })()`);
  await sleep(350);
  console.log('SELECT', await evaluate(`(() => {
    const ids = ['cell-1', 'cell-2', 'cell-3'];
    const rows = ids.map((id) => document.querySelector('.layer-row[data-node-id="' + id + '"]'));
    if (rows.some((row) => !row)) return 'missing';
    rows[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    rows[1].dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
    rows[2].dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
    return rows.map((row) => row.querySelector('.layer-name')?.textContent?.trim() ?? '');
  })()`));
  await sleep(500);
  console.log('BEFORE', JSON.stringify(await evaluate(`(() => {
    const fields = [...document.querySelectorAll('.ins-section')].find((section) => section.querySelector('.ins-title')?.textContent === '共同属性');
    return [...(fields?.querySelectorAll('.field') ?? [])].map((field) => ({
      label: field.querySelector('.field-label')?.textContent,
      value: field.querySelector('input')?.value,
    }));
  })()`)));

  await evaluate(`(() => {
    const field = [...document.querySelectorAll('.field')].find((item) => item.querySelector('.field-label')?.textContent === '旋转');
    const input = field?.querySelector('input');
    if (!input) return false;
    input.focus();
    input.select();
    return true;
  })()`);
  await send('Input.insertText', { text: '12' });
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await sleep(600);
  console.log('AFTER', JSON.stringify(await evaluate(`(() => ({
    toast: document.querySelector('.pen-hint')?.textContent ?? document.body.innerText.match(/已更新 \\d+ 个图层的旋转/)?.[0] ?? '',
    rotation: [...document.querySelectorAll('.field')].find((item) => item.querySelector('.field-label')?.textContent === '旋转')?.querySelector('input')?.value ?? '',
  }))()`)));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

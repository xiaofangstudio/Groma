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

  const frameSize = `(() => {
    const fields = [...document.querySelectorAll('.field')].map((field) => ({
      label: field.querySelector('.field-label')?.textContent,
      value: field.querySelector('input')?.value,
    }));
    return fields.filter((item) => ['W', 'H'].includes(item.label ?? ''));
  })()`;

  console.log('LOAD', JSON.stringify(await evaluate(`(() => {
    const row = document.querySelector('.layer-row[data-node-id="frame-1"]');
    row?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return Boolean(row);
  })()`)));
  await sleep(500);
  console.log('SIZE-BEFORE', JSON.stringify(await evaluate(frameSize)));

  await evaluate(`(() => {
    const row = document.querySelector('.layer-row[data-node-id="frame-1"]');
    row?.querySelector('.layer-caret')?.click();
  })()`);
  await sleep(350);
  console.log('TEXT', await evaluate(`(() => {
    const row = document.querySelector('.layer-row[data-node-id="text-2"]');
    row?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return document.querySelector('.inspector-name')?.textContent ?? '';
  })()`));
  await sleep(400);

  await evaluate(`(() => {
    const field = [...document.querySelectorAll('.field')].find((item) => item.querySelector('.field-label')?.textContent === '字号');
    const input = field?.querySelector('input');
    if (!input) return false;
    input.focus();
    input.select();
    return true;
  })()`);
  await send('Input.insertText', { text: '20' });
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await sleep(700);
  await evaluate(`(() => {
    const row = document.querySelector('.layer-row[data-node-id="frame-1"]');
    row?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  })()`);
  await sleep(450);
  console.log('SIZE-AFTER', JSON.stringify(await evaluate(frameSize)));
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: '2', code: 'Digit2', shiftKey: true, bubbles: true }));`);
  await sleep(500);
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

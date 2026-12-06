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
  await send('Runtime.enable');
  await sleep(2800);

  const frameSize = `(() => Object.fromEntries([...document.querySelectorAll('.field')].filter((field) => ['W', 'H'].includes(field.querySelector('.field-label')?.textContent ?? '')).map((field) => [field.querySelector('.field-label')?.textContent, field.querySelector('input')?.value])))()`;

  await evaluate(`document.querySelector('.layer-row[data-node-id="frame-1"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
  await sleep(500);
  console.log('FRAME-BEFORE', JSON.stringify(await evaluate(frameSize)));

  await evaluate(`document.querySelector('.layer-row[data-node-id="frame-1"] .layer-caret')?.click()`);
  await sleep(300);
  await evaluate(`document.querySelector('.layer-row[data-node-id="text-2"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
  await sleep(450);
  console.log('TEXT-SELECTED', await evaluate(`document.querySelector('.inspector-name')?.textContent ?? ''`));

  console.log('FOCUS', await evaluate(`(() => {
    const editor = document.querySelector('#text-editor');
    if (!editor) return false;
    editor.focus();
    editor.select();
    return true;
  })()`));
  await send('Input.insertText', { text: '这段正文固定宽度，输入更多文字时会自动换行。现在继续补充第二句，让换行真实发生。' });
  await sleep(220);
  await evaluate(`(() => {
    const editor = document.querySelector('#text-editor');
    if (!editor) return;
    const end = editor.value.length;
    editor.setSelectionRange(end, end);
  })()`);
  await send('Input.insertText', { text: '第三句再长一点：卡片高度应该在输入的同时不断向下生长，而不是等失焦。' });
  await sleep(220);
  await evaluate(`(() => {
    const editor = document.querySelector('#text-editor');
    if (!editor) return;
    const end = editor.value.length;
    editor.setSelectionRange(end, end);
  })()`);
  await send('Input.insertText', { text: '最后一句用于确认 Hug 高度已经覆盖完整段落，文字不会溢出卡片底部。' });
  await sleep(600);
  console.log('LIVE', JSON.stringify(await evaluate(`(() => ({
    focused: document.activeElement?.id === 'text-editor',
    length: document.querySelector('#text-editor')?.value.length ?? 0,
    textFields: Object.fromEntries([...document.querySelectorAll('.field')].filter((field) => ['W', 'H'].includes(field.querySelector('.field-label')?.textContent ?? '')).map((field) => [field.querySelector('.field-label')?.textContent, field.querySelector('input')?.value])),
  }))()`)));

  await evaluate(`document.querySelector('.layer-row[data-node-id="frame-1"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
  await sleep(700);
  console.log('FRAME-AFTER', JSON.stringify(await evaluate(frameSize)));
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: '2', code: 'Digit2', shiftKey: true, bubbles: true }))`);
  await sleep(450);
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

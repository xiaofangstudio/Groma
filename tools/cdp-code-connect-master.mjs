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
  await sleep(2600);
  const point = await evaluate(`(() => {
    const host = document.querySelector('.canvas-host')?.getBoundingClientRect();
    const scale = Number((document.querySelector('.zoom-value')?.textContent ?? '100').replace('%', '')) / 100;
    return { x: host.left + (host.width + 20) / 2 + (90 - 430) * scale, y: host.top + (host.height + 20) / 2 + (95 - 140) * scale };
  })()`);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', buttons: 1, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(700);
  console.log('MASTER', JSON.stringify(await evaluate(`(() => ({
    selected: document.querySelector('.code-connect-name')?.textContent ?? '',
    actions: [...document.querySelectorAll('.code-connect-actions button')].map((button) => button.getAttribute('title') || button.textContent?.trim()),
  }))()`)));
  await evaluate(`document.querySelector('.code-connect-actions .auto-layout-icon-btn[title="编辑 Code Connect"]')?.click()`);
  await sleep(400);
  console.log('FORM', JSON.stringify(await evaluate(`(() => ({
    fields: [...document.querySelectorAll('.code-connect-field')].map((field) => ({
      label: field.querySelector('span')?.textContent ?? '',
      value: field.querySelector('input, select, textarea')?.value ?? '',
    })),
    tokens: [...document.querySelectorAll('.code-connect-tokens button')].map((button) => button.textContent),
  }))()`)));
  await evaluate(`[...document.querySelectorAll('.code-connect-actions button')].find((button) => button.textContent?.trim() === '保存映射')?.click()`);
  await sleep(500);
  console.log('SAVED', JSON.stringify(await evaluate(`(() => ({
    badge: document.querySelector('.code-connect-badge')?.textContent ?? '',
    code: document.querySelector('.code-connect-preview code')?.textContent ?? '',
    editorOpen: !!document.querySelector('.code-connect-form'),
  }))()`)));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

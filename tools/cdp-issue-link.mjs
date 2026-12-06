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

  console.log('SELECT', await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.querySelector('.layer-name')?.textContent?.includes('内阴影验收'));
    row?.querySelector('.layer-name')?.click();
    return Boolean(row);
  })()`));
  await sleep(550);
  const point = await evaluate(`(() => {
    const input = document.querySelector('input[aria-label="Issue 链接"]');
    if (!input) return null;
    const r = input.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  })()`);
  if (!point) throw new Error('没有 Issue 链接输入框');
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', buttons: 1, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(250);
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', modifiers: 2, key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', modifiers: 2, key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65 });
  await send('Input.insertText', { text: 'https://github.com/xiaofang/groma/issues/43' });
  await sleep(300);
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await sleep(700);
  console.log('TYPE true');
  await sleep(600);
  await evaluate(`document.querySelector('input[aria-label="Issue 链接"]')?.scrollIntoView({ block: 'center' })`);
  await sleep(350);
  console.log('STATE', JSON.stringify(await evaluate(`(() => {
    const input = document.querySelector('input[aria-label="Issue 链接"]');
    return {
      value: input?.value ?? null,
      buttons: [...document.querySelectorAll('.link-field .link-clear')].map((b) => b.textContent.trim()),
      selected: document.querySelector('.inspector-sel')?.textContent?.trim() ?? null,
    };
  })()`)));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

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
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('内阴影验收'));
    row?.querySelector('.layer-caret')?.click();
  })()`);
  await sleep(400);
  console.log('SELECT', await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('内阴影方块'));
    row?.querySelector('.layer-name')?.click();
    return Boolean(row);
  })()`));
  await sleep(450);
  console.log('CREATE', await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '存为样式');
    btn?.click();
    return Boolean(btn);
  })()`));
  await sleep(550);
  console.log('RENAME_OPEN', await evaluate(`(() => {
    const btn = [...document.querySelectorAll('.style-status-row .link-btn')].find((b) => b.textContent.trim() === '重命名');
    btn?.click();
    return Boolean(btn);
  })()`));
  await sleep(350);
  console.log('TYPE', await evaluate(`(() => {
    const input = document.querySelector('.style-rename-input');
    if (!input) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, '内阴影主色');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    return true;
  })()`));
  await sleep(550);
  console.log('STATE', JSON.stringify(await evaluate(`(() => ({
    options: [...document.querySelectorAll('.style-select option')].map((o) => o.textContent),
    status: document.querySelector('.style-status')?.textContent?.trim() ?? null,
    renameInputGone: !document.querySelector('.style-rename-input'),
  }))()`)));
  await evaluate(`(() => {
    const sec = [...document.querySelectorAll('.ins-section')].find((s) => s.querySelector('h3')?.textContent?.trim() === '样式');
    sec?.scrollIntoView({ block: 'center' });
  })()`);
  await sleep(350);
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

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

  console.log('EXPAND', await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('桌面官网'));
    row?.querySelector('.layer-caret')?.click();
    return Boolean(row);
  })()`));
  await sleep(600);
  console.log('SELECT', await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('主标题'));
    row?.click();
    return Boolean(row);
  })()`));
  await sleep(500);
  console.log('FIELD', await evaluate(`(() => {
    const input = document.querySelector('.link-input');
    if (!input) return { found: false };
    input.scrollIntoView({ block: 'center' });
    return { found: true, value: input.value };
  })()`));
  console.log('TYPE', await evaluate(`(() => {
    const input = document.querySelector('.link-input');
    input.focus();
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, 'groma.design');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.blur();
    return true;
  })()`));
  await sleep(800);
  const after = await evaluate(`(() => {
    const input = document.querySelector('.link-input');
    return { value: input?.value, clear: Boolean(document.querySelector('.link-clear')) };
  })()`);
  console.log('AFTER', JSON.stringify(after));
  console.log('SCROLL', await evaluate(`(() => {
    document.querySelector('.link-field')?.scrollIntoView({ block: 'center' });
    return true;
  })()`));
  await sleep(500);
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

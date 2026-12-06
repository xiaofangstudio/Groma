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

  console.log('OPEN', await evaluate(`(() => {
    const button = document.querySelector('button[aria-label="资源库：组件与样式"]');
    if (!button) return 'no-library';
    button.click();
    return 'ok';
  })()`));
  await sleep(900);
  console.log('TAB', JSON.stringify(await evaluate(`(() => ({
    tabs: [...document.querySelectorAll('.component-library-tab')].map((tab) => ({ text: tab.textContent?.trim(), active: tab.classList.contains('is-active') })),
    placeholder: document.querySelector('.page-search-input')?.getAttribute('placeholder') ?? '',
    rows: [...document.querySelectorAll('.component-library-row')].map((row) => row.textContent?.trim()),
  }))()`)));

  console.log('SEARCH', await evaluate(`(() => {
    const input = document.querySelector('.page-search-input');
    if (!input) return 'no-input';
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    input.focus();
    setter.call(input, '表单提交');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return input.value;
  })()`));
  await sleep(900);
  console.log('RESULT', JSON.stringify(await evaluate(`(() => ({
    rows: [...document.querySelectorAll('.component-library-row')].map((row) => ({ title: row.getAttribute('title'), text: row.textContent?.trim() })),
    hint: document.querySelector('.page-search-hint')?.textContent?.trim() ?? '',
  }))()`)));
  await shot('shots/final-component-desc-visible.png');
  ws.close();
}

main().catch((error) => { console.error(error); process.exit(1); });

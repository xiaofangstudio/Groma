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
  await sleep(2800);

  console.log('OPEN', await evaluate(`(() => {
    const button = document.querySelector('[aria-label="资源库：组件与样式"]');
    if (!button) return 'no-library-button';
    button.click();
    return 'clicked';
  })()`));
  await sleep(600);
  console.log('TAB', await evaluate(`(() => {
    const tab = [...document.querySelectorAll('.component-library-tab')].find((item) => item.textContent?.includes('本机样式'));
    if (!tab) return 'no-style-tab';
    tab.click();
    return 'clicked';
  })()`));
  let rows = [];
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await sleep(400);
    rows = await evaluate(`(() => [...document.querySelectorAll('.component-library-row')].map((row) => ({
      name: row.querySelector('.page-search-name')?.textContent?.trim() ?? '',
      path: row.querySelector('.page-search-path')?.textContent?.trim() ?? '',
    })))()`);
    if (rows.length > 0) break;
  }
  console.log('STYLES', JSON.stringify(rows));

  console.log('QUERY', await evaluate(`(() => {
    const input = document.querySelector('.component-library .page-search-input');
    if (!input) return 'no-input';
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    input.focus();
    setter.call(input, '布局');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return input.value;
  })()`));
  await sleep(700);

  console.log('BEFORE', JSON.stringify(await evaluate(`(() => ({
    rows: [...document.querySelectorAll('.component-library-row')].map((row) => row.querySelector('.page-search-name')?.textContent?.trim() ?? ''),
    bulk: document.querySelector('.component-library-publish')?.textContent?.trim() ?? '',
    localCount: [...document.querySelectorAll('.component-library-tab')].map((tab) => tab.textContent?.trim() ?? ''),
  }))()`)));

  console.log('CLICK', await evaluate(`(() => {
    const button = document.querySelector('.component-library-publish');
    if (!button) return 'no-bulk';
    button.click();
    return button.textContent?.trim() ?? '';
  })()`));
  await sleep(1400);
  console.log('AFTER', JSON.stringify(await evaluate(`(() => ({
    notice: document.querySelector('.component-library-notice')?.textContent?.trim() ?? '',
    rows: [...document.querySelectorAll('.component-library-row')].map((row) => row.querySelector('.page-search-name')?.textContent?.trim() ?? ''),
    localCount: [...document.querySelectorAll('.component-library-tab')].map((tab) => tab.textContent?.trim() ?? ''),
  }))()`)));
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true }))`);
  await sleep(1400);
  await shot('shots/final-style-import-all.png');
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

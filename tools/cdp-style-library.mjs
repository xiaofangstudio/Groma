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
  await sleep(2700);

  console.log('OPEN', await evaluate(`(() => {
    const button = document.querySelector('[aria-label="资源库：组件与样式"]');
    if (!button) return 'no-library-button';
    button.click();
    return 'clicked';
  })()`));
  await sleep(400);

  console.log('TAB', await evaluate(`(() => {
    const tab = [...document.querySelectorAll('.component-library-tab')].find((item) => item.textContent?.includes('本机样式'));
    if (!tab) return 'no-style-tab';
    tab.click();
    return tab.textContent?.trim();
  })()`));

  for (let attempt = 0; attempt < 30; attempt += 1) {
    await sleep(500);
    const ready = await evaluate(`(() => {
      const hint = document.querySelector('.page-search-hint')?.textContent ?? '';
      return hint.includes('正在读取') ? '' : (document.querySelectorAll('.component-library-row').length > 0 ? 'rows' : 'empty:' + hint);
    })()`);
    if (ready) {
      console.log('LOADED', ready);
      break;
    }
  }

  console.log('FILTER', await evaluate(`(() => {
    const input = document.querySelector('.page-search-input');
    if (!input) return 'no-input';
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, '旧版栅格');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return input.value;
  })()`));
  await sleep(500);

  console.log('ROWS', JSON.stringify(await evaluate(`(() => {
    const tabs = [...document.querySelectorAll('.component-library-tab')].map((item) => item.textContent?.trim());
    const rows = [...document.querySelectorAll('.component-library-row')].map((row) => ({
      name: row.querySelector('.page-search-name')?.textContent?.trim() ?? '',
      path: row.querySelector('.page-search-path')?.textContent?.trim() ?? '',
      badge: row.querySelector('.component-library-badge')?.textContent?.trim() ?? '',
    }));
    return { tabs, rows };
  })()`)));

  console.log('IMPORT', await evaluate(`(() => {
    const row = [...document.querySelectorAll('.component-library-row')].find((item) => item.querySelector('.page-search-path')?.textContent?.includes('样式命名空间验收'));
    if (!row) return 'no-source-row';
    row.click();
    return 'clicked';
  })()`));
  await sleep(700);
  console.log('NOTICE', await evaluate(`document.querySelector('.component-library-notice')?.textContent?.trim() ?? ''`));
  await shot('shots/final-style-library.png');

  await evaluate(`document.querySelector('[aria-label="资源库：组件与样式"]')?.click()`);
  await sleep(500);
  await evaluate(`document.querySelector('.layer-row[data-node-id="frame-1"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
  await sleep(600);
  await evaluate(`(() => {
    const title = [...document.querySelectorAll('.ins-title-row')].find((row) => row.querySelector('.ins-title')?.textContent?.trim() === '样式');
    [...(title?.querySelectorAll('button') ?? [])].find((item) => item.textContent?.trim() === '排序')?.click();
  })()`);
  await sleep(500);

  console.log('RESULT', JSON.stringify(await evaluate(`(() => {
    const block = [...document.querySelectorAll('.style-block')].find((item) => item.querySelector('.style-label')?.textContent === '布局网格');
    const select = block?.querySelector('select');
    return {
      count: document.querySelector('.style-count')?.textContent?.trim() ?? '',
      rows: [...document.querySelectorAll('.style-manager-row')].map((row) => row.querySelector('.style-manager-name')?.textContent?.trim() ?? ''),
      options: [...(select?.querySelectorAll('option') ?? [])].map((item) => item.textContent?.trim()),
    };
  })()`)));
  await evaluate(`(() => {
    const title = [...document.querySelectorAll('.ins-title-row')].find((row) => row.querySelector('.ins-title')?.textContent?.trim() === '样式');
    title?.scrollIntoView({ block: 'start' });
  })()`);
  await sleep(500);
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

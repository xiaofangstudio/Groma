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
  await sleep(400);

  console.log('TAB', await evaluate(`(() => {
    const tab = [...document.querySelectorAll('.component-library-tab')].find((item) => item.textContent?.includes('本机库'));
    if (!tab) return 'no-external-tab';
    tab.click();
    return tab.textContent?.trim();
  })()`));

  let rows = [];
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await sleep(500);
    rows = await evaluate(`(() => [...document.querySelectorAll('.component-library-row')].map((row) => ({
      name: row.querySelector('.page-search-name')?.textContent?.trim() ?? '',
      path: row.querySelector('.page-search-path')?.textContent?.trim() ?? '',
      badge: row.querySelector('.component-library-badge')?.textContent?.trim() ?? '',
      blocked: row.classList.contains('is-blocked'),
    })))()`);
    if (rows.length > 0) break;
  }
  console.log('ROWS', JSON.stringify(rows));

  const imported = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.component-library-row')].find((item) =>
      (item.querySelector('.page-search-path')?.textContent ?? '').includes('组件样式来源') &&
      (item.querySelector('.page-search-name')?.textContent ?? '').includes('带样式按钮'));
    if (!row) return 'no-source-row';
    if (row.getAttribute('aria-disabled') === 'true') return 'blocked:' + (row.querySelector('.component-library-badge')?.textContent ?? '');
    row.click();
    return 'clicked';
  })()`);
  console.log('IMPORT', imported);
  await sleep(1400);

  const layer = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((item) => (item.textContent ?? '').includes('带样式按钮'));
    if (!row) return null;
    row.click();
    return { id: row.dataset.nodeId, text: row.textContent?.trim() ?? '' };
  })()`);
  console.log('LAYER', JSON.stringify(layer));
  await sleep(900);

  await evaluate(`(() => {
    const title = [...document.querySelectorAll('.ins-title-row')].find((row) => row.querySelector('.ins-title')?.textContent?.trim() === '样式');
    title?.scrollIntoView({ block: 'start' });
  })()`);
  await sleep(500);

  console.log('STYLE', JSON.stringify(await evaluate(`(() => {
    const block = [...document.querySelectorAll('.style-block')].find((item) => item.querySelector('.style-label')?.textContent === '填充');
    const select = block?.querySelector('select');
    const option = select?.selectedOptions?.[0];
    return {
      nodeName: document.querySelector('.ins-node-name')?.textContent?.trim() ?? '',
      status: block?.querySelector('.style-status')?.textContent?.trim() ?? '',
      selectedId: select?.value ?? '',
      selectedText: option?.textContent?.trim() ?? '',
      options: [...(select?.querySelectorAll('option') ?? [])].map((item) => item.textContent?.trim()),
      count: [...document.querySelectorAll('.style-count')].map((item) => item.textContent?.trim()).find((text) => text?.includes('个')) ?? '',
      blocked: [...document.querySelectorAll('.component-library-row.is-blocked')].length,
    };
  })()`)));

  await shot('shots/final-component-style-import.png');
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

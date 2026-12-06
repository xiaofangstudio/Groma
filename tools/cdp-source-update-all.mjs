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

  let before = null;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    await sleep(500);
    before = await evaluate(`(() => ({
      update: document.querySelector('.component-library-publish')?.textContent?.trim() ?? '',
      rows: [...document.querySelectorAll('.component-library-row')].length,
      hint: document.querySelector('.page-search-hint')?.textContent?.trim() ?? '',
    }))()`);
    if (before.update || before.rows > 0) break;
  }
  console.log('BEFORE', JSON.stringify(before));

  console.log('CLICK', await evaluate(`(() => {
    const button = document.querySelector('.component-library-publish');
    if (!button) return 'no-update-button';
    button.click();
    return button.textContent?.trim() ?? '';
  })()`));
  await sleep(1800);

  console.log('AFTER', JSON.stringify(await evaluate(`(() => ({
    notice: document.querySelector('.component-library-notice')?.textContent?.trim() ?? '',
    update: document.querySelector('.component-library-publish')?.textContent?.trim() ?? '',
  }))()`)));

  await evaluate(`document.querySelector('[aria-label="资源库：组件与样式"]')?.click()`);
  await sleep(600);
  console.log('LAYER', JSON.stringify(await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((item) => (item.textContent ?? '').includes('带样式按钮'));
    if (!row) return null;
    row.click();
    return { id: row.dataset.nodeId, text: row.textContent?.trim() ?? '' };
  })()`)));
  await sleep(900);

  console.log('DETAIL', JSON.stringify(await evaluate(`(() => {
    const text = document.body.innerText;
    const at = text.indexOf('来源状态');
    return {
      snippet: at >= 0 ? text.slice(at, at + 90) : '',
      hasLatest: text.includes('已是最新'),
      hasUpdatedText: text.includes('来源已更新'),
      w: [...document.querySelectorAll('.ins-row')].find((row) => row.textContent?.includes('W'))?.textContent?.trim() ?? '',
    };
  })()`)));

  await evaluate(`(() => {
    const title = [...document.querySelectorAll('.ins-title-row')].find((row) => row.querySelector('.ins-title')?.textContent?.trim() === '组件');
    title?.scrollIntoView({ block: 'start' });
  })()`);
  await sleep(500);
  await shot('shots/final-source-update-all.png');
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

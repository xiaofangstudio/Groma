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

  console.log('EXPAND', await evaluate(`(() => {
    const caret = document.querySelector('.layer-row[data-node-id="gap-frame"] .layer-caret');
    if (!caret) return 'no-caret';
    caret.click();
    return 'ok';
  })()`));
  await sleep(500);

  console.log('SELECT', await evaluate(`(() => {
    const click = (id, shift) => {
      const row = document.querySelector('.layer-row[data-node-id="' + id + '"]');
      if (!row) return id + ':missing';
      row.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: shift }));
      return id + ':ok';
    };
    return [click('gap-a', false), click('gap-b', true), click('gap-c', true)].join(',');
  })()`));
  await sleep(700);

  const before = await evaluate(`(() => ({
    selected: [...document.querySelectorAll('.layer-row.is-selected')].map((row) => row.getAttribute('data-node-id')),
    scope: document.querySelector('.align-scope-toggle')?.textContent?.trim() ?? '',
    disabled: document.querySelector('.align-scope-toggle')?.disabled ?? null,
  }))()`);
  console.log('BEFORE', JSON.stringify(before));

  await evaluate(`document.querySelector('.align-grid')?.scrollIntoView({ block: 'center' })`);
  await sleep(400);

  console.log('TOGGLE', await evaluate(`(() => {
    const button = document.querySelector('.align-scope-toggle');
    if (!button) return 'no-toggle';
    button.click();
    return button.textContent?.trim() ?? '';
  })()`));
  await sleep(400);
  console.log('ON', JSON.stringify(await evaluate(`(() => ({
    scope: document.querySelector('.align-scope-toggle')?.textContent?.trim() ?? '',
    on: document.querySelector('.align-scope-toggle')?.classList.contains('is-on') ?? false,
  }))()`)));

  console.log('RIGHT', await evaluate(`(() => {
    const button = document.querySelector('.align-btn[aria-label="右对齐"]');
    if (!button) return 'no-right';
    button.click();
    return button.getAttribute('aria-label');
  })()`));
  await sleep(1200);

  await evaluate(`document.querySelector('.align-grid')?.scrollIntoView({ block: 'center' })`);
  await sleep(400);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true }))`);
  await sleep(1600);
  console.log('ERRORS', JSON.stringify(await evaluate(`(() => ({
    toast: document.querySelector('.toast')?.textContent?.trim() ?? '',
    scope: document.querySelector('.align-scope-toggle')?.textContent?.trim() ?? '',
  }))()`)));
  await shot('shots/final-align-frame.png');
  ws.close();
}

main().catch((error) => { console.error(error); process.exit(1); });

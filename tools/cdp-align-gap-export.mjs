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

  console.log('BEFORE', JSON.stringify(await evaluate(`(() => ({
    selected: [...document.querySelectorAll('.layer-row.is-selected')].map((row) => row.getAttribute('data-node-id')),
    gapRow: document.querySelector('.align-gap-row')?.textContent?.trim() ?? '',
  }))()`)));

  await evaluate(`document.querySelector('.align-gap-row')?.scrollIntoView({ block: 'center' })`);
  await sleep(500);

  console.log('GAP24', await evaluate(`(() => {
    const input = document.querySelector('.align-gap-row input');
    if (!input) return 'no-input';
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    input.focus();
    setter.call(input, '24');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.blur();
    return input.value;
  })()`));
  await sleep(500);
  console.log('DISTRIBUTE', await evaluate(`(() => {
    const button = document.querySelector('.align-gap-btn');
    if (!button) return 'no-button';
    button.click();
    return button.textContent?.trim() ?? '';
  })()`));
  await sleep(1200);

  const positions = await evaluate(`(() => {
    const rows = ['gap-a', 'gap-b', 'gap-c'].map((id) => {
      const el = document.querySelector('.layer-row[data-node-id="' + id + '"] .layer-row-meta');
      return null;
    });
    return document.querySelector('.ins-note')?.textContent ?? '';
  })()`);
  console.log('NOTE', positions);

  // 保存，确保位置落盘可核对。
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true }))`);
  await sleep(1600);
  await shot('shots/final-align-gap.png');

  console.log('OPEN_EXPORT', await evaluate(`(() => {
    const button = [...document.querySelectorAll('.export-btn')].find((node) => node.textContent?.trim() === '导出');
    if (!button) return 'no-export';
    button.click();
    return 'clicked';
  })()`));
  await sleep(1200);

  console.log('SCOPE', await evaluate(`(() => {
    const buttons = [...document.querySelectorAll('.export-seg-scope .export-seg-btn')];
    const all = buttons.find((button) => button.textContent?.includes('全部页面'));
    if (!all) return JSON.stringify(buttons.map((button) => button.textContent?.trim()));
    all.click();
    return 'clicked:' + all.textContent?.trim();
  })()`));
  await sleep(800);
  console.log('DIALOG', JSON.stringify(await evaluate(`(() => ({
    scope: [...document.querySelectorAll('.export-seg-scope .export-seg-btn')].map((button) => ({ text: button.textContent?.trim(), on: button.classList.contains('is-on') })),
    summary: document.querySelector('.export-summary')?.textContent?.trim() ?? '',
    action: document.querySelector('.export-actions .btn-primary')?.textContent?.trim() ?? '',
  }))()`)));
  await shot('shots/final-export-document.png');

  console.log('RUN', await evaluate(`(() => {
    const button = document.querySelector('.export-actions .btn-primary');
    if (!button) return 'no-action';
    button.click();
    return button.textContent?.trim() ?? '';
  })()`));
  await sleep(5000);
  console.log('DONE', JSON.stringify(await evaluate(`(() => ({
    toast: document.querySelector('.toast')?.textContent?.trim() ?? '',
    dialog: Boolean(document.querySelector('.export-card')),
  }))()`)));
  await shot('shots/final-export-document-done.png');
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

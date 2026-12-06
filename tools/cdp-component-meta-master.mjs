import fs from 'node:fs';
const port = process.env.CDP_PORT || '9485';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = targets.find((t) => t.type === 'page');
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
  await send('Page.enable');
  await sleep(2800);
  console.log('MASTER', await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((item) => item.querySelector('.layer-name')?.textContent?.trim() === 'PrimaryButton');
    if (!row) return 'no-row';
    row.click();
    return 'clicked';
  })()`));
  await sleep(700);
  console.log('NOTE', await evaluate(`(() => {
    const input = document.querySelector('.component-publish-note-row input');
    if (!input) return 'no-input';
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, '补充组件描述与发布说明，验证实例只读展示。');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return input.value;
  })()`));
  console.log('HISTORY', await evaluate(`(() => {
    const button = document.querySelector('.component-history-toggle');
    if (!button) return 'no-toggle';
    button.click();
    return button.textContent?.trim() ?? '';
  })()`));
  await sleep(700);
  console.log('STATE', JSON.stringify(await evaluate(`(() => ({
    panel: document.querySelector('.ins-title-row .style-count')?.textContent?.trim() ?? '',
    desc: document.querySelector('.component-description-field textarea')?.value ?? '',
    note: document.querySelector('.component-publish-note-row input')?.value ?? '',
    history: [...document.querySelectorAll('.component-history-row')].map((row) => ({
      version: row.querySelector('.component-history-version')?.textContent?.trim() ?? '',
      summary: row.querySelector('.component-history-summary')?.textContent?.trim() ?? '',
      note: row.querySelector('.component-history-note')?.textContent?.trim() ?? '',
    })),
  }))()`)));
  console.log('SCROLL', await evaluate(`(() => {
    const target = document.querySelector('.component-description-field');
    if (!target) return 'no-target';
    target.scrollIntoView({ block: 'center' });
    return 'centered';
  })()`));
  await sleep(500);
  const result = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('shots/final-component-meta.png', Buffer.from(result.data, 'base64'));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

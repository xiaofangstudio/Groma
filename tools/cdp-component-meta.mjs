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
  const clickRow = (name) => evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((item) => item.querySelector('.layer-name')?.textContent?.trim() === ${JSON.stringify(name)});
    if (!row) return 'no-row';
    row.click();
    return 'clicked';
  })()`);
  const setValue = (selector, value) => evaluate(`(() => {
    const input = document.querySelector(${JSON.stringify(selector)});
    if (!input) return 'no-input';
    const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(input, ${JSON.stringify(value)});
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus();
    input.blur();
    return input.value;
  })()`);

  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(2800);
  console.log('ROWS', JSON.stringify(await evaluate(`(() => [...document.querySelectorAll('.layer-row')].map((row) => row.querySelector('.layer-name')?.textContent?.trim() ?? ''))()`)));
  console.log('MASTER', await clickRow('PrimaryButton'));
  await sleep(700);
  console.log('DESC_BEFORE', await evaluate(`(() => document.querySelector('.component-description-field textarea')?.value ?? 'no-textarea')()`));
  console.log('DESC_SET', await setValue('.component-description-field textarea', '主按钮组件：用于表单提交与落地页主行动；圆角 12，主色 #2563EB，禁用态降低透明度。'));
  await sleep(500);

  console.log('NOTE_SET', await setValue('.component-publish-note-row input', '补充组件描述与发布说明，验证实例只读展示。'));
  await sleep(250);
  console.log('PUBLISH', await evaluate(`(() => {
    const button = document.querySelector('.component-publish');
    if (!button) return 'no-publish';
    button.click();
    return button.textContent?.trim() ?? '';
  })()`));
  await sleep(1200);
  console.log('HISTORY_TOGGLE', await evaluate(`(() => {
    const button = document.querySelector('.component-history-toggle');
    if (!button) return 'no-toggle';
    button.click();
    return button.textContent?.trim() ?? '';
  })()`));
  await sleep(600);
  console.log('AFTER', JSON.stringify(await evaluate(`(() => ({
    state: document.querySelector('.component-publish-state')?.textContent?.trim() ?? '',
    desc: document.querySelector('.component-description-field textarea')?.value ?? '',
    note: document.querySelector('.component-publish-note-row input')?.value ?? '',
    history: [...document.querySelectorAll('.component-history-row')].map((row) => ({
      version: row.querySelector('.component-history-version')?.textContent?.trim() ?? '',
      summary: row.querySelector('.component-history-summary')?.textContent?.trim() ?? '',
      note: row.querySelector('.component-history-note')?.textContent?.trim() ?? '',
    })),
  }))()`)));
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true }))`);
  await sleep(1200);
  await shot('shots/final-component-meta.png');

  console.log('INSTANCE', await clickRow('PrimaryButton 实例'));
  await sleep(700);
  console.log('INSTANCE_VIEW', JSON.stringify(await evaluate(`(() => ({
    read: document.querySelector('.component-description-read')?.textContent?.trim() ?? '',
    controls: document.querySelectorAll('.component-description-field textarea').length,
  }))()`)));
  await shot('shots/final-component-description-instance.png');
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

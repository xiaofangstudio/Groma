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
  await evaluate(`(() => {
    window.__gromaErrs = [];
    const original = console.error;
    console.error = (...args) => {
      window.__gromaErrs.push(args.map((item) => {
        if (item instanceof Error) return item.message;
        try { return typeof item === 'string' ? item : JSON.stringify(item); } catch { return String(item); }
      }).join(' '));
      original.apply(console, args);
    };
    return 'hooked';
  })()`);
  console.log('MASTER', await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((item) => item.querySelector('.layer-name')?.textContent?.trim() === 'PrimaryButton');
    if (!row) return 'no-row';
    row.click();
    return 'clicked';
  })()`));
  await sleep(600);
  console.log('EDIT', await evaluate(`(() => {
    const button = document.querySelector('button[aria-label="编辑 Code Connect"]');
    if (!button) return 'no-edit';
    button.click();
    return 'clicked';
  })()`));
  await sleep(600);
  const story = `import type { Meta } from '@storybook/react';
const meta = {
  title: 'Components/PrimaryButton',
  component: PrimaryButton,
  argTypes: {
    label: { control: 'text', description: '按钮文案' },
    onClick: { action: 'clicked' },
  },
} satisfies Meta<typeof PrimaryButton>;
export default meta;
`;
  console.log('FILE', await evaluate(`(() => {
    const input = document.querySelector('input[aria-label="选择 Storybook 文件"]');
    if (!input) return 'no-input';
    const file = new File([${JSON.stringify(story)}], 'PrimaryButton.stories.tsx', { type: 'text/plain' });
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return input.files.length;
  })()`));
  await sleep(1200);
  console.log('AFTER', JSON.stringify(await evaluate(`(() => ({
    note: document.querySelector('.code-connect-source-note')?.textContent?.trim() ?? '',
    name: document.querySelectorAll('.code-connect-field input')[0]?.value ?? '',
    path: document.querySelectorAll('.code-connect-field input')[1]?.value ?? '',
    template: document.querySelector('.code-connect-field textarea')?.value ?? '',
    buttons: [...document.querySelectorAll('.code-connect-source-actions button')].map((item) => item.textContent?.trim() ?? ''),
  }))()`)));
  await evaluate(`document.querySelector('.code-connect-section')?.scrollIntoView({ block: 'center' })`);
  await sleep(400);
  const result = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('shots/final-storybook-import.png', Buffer.from(result.data, 'base64'));
  console.log('SAVE', await evaluate(`(() => {
    const button = [...document.querySelectorAll('.code-connect-actions button')].find((item) => item.textContent?.includes('保存映射'));
    if (!button) return 'no-save';
    button.click();
    return 'clicked';
  })()`));
  await sleep(500);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true }))`);
  await sleep(1200);
  console.log('PREVIEW', await evaluate(`document.querySelector('.code-connect-preview')?.textContent?.trim() ?? 'no-preview'`));
  console.log('ERRORS', JSON.stringify(await evaluate('window.__gromaErrs')));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

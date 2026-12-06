import fs from 'node:fs';
import path from 'node:path';

const port = process.env.CDP_PORT || '9485';
const sourceFile = path.resolve('tools/fixtures/PrimaryButton.tsx');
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
    if (msg.method === 'Runtime.consoleAPICalled') {
      console.log('CONSOLE', msg.params.type, msg.params.args.map((item) => item.value ?? item.description ?? '').join(' '));
    }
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
  const shot = async (file) => {
    const result = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(file, Buffer.from(result.data, 'base64'));
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('DOM.enable');
  await sleep(2700);

  console.log('SELECT', await evaluate(`(() => {
    const row = document.querySelector('.layer-row[data-node-id="cc-master"]');
    if (!row) return 'no-row';
    row.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return row.textContent?.trim();
  })()`));
  await sleep(700);

  console.log('EDIT', await evaluate(`(() => {
    const button = document.querySelector('[aria-label="编辑 Code Connect"]');
    if (!button) return 'no-edit';
    button.click();
    return 'clicked';
  })()`));
  await sleep(400);

  const doc = await send('DOM.getDocument', { depth: -1 });
  const input = await send('DOM.querySelector', {
    nodeId: doc.root.nodeId,
    selector: 'input[aria-label="选择 Code Connect 源文件"]',
  });
  console.log('INPUT', input.nodeId);
  if (!input.nodeId) throw new Error('找不到源文件输入框');
  await send('DOM.setFileInputFiles', { files: [sourceFile], nodeId: input.nodeId });
  await evaluate(`document.querySelector('input[aria-label="选择 Code Connect 源文件"]')?.dispatchEvent(new Event('change', { bubbles: true }))`);
  await sleep(800);

  console.log('FORM', JSON.stringify(await evaluate(`(() => {
    const section = document.querySelector('.code-connect-section');
    const inputs = [...section.querySelectorAll('.code-connect-field input')].map((item) => item.value);
    return {
      framework: section.querySelector('.code-connect-field select')?.value ?? '',
      componentName: inputs[0] ?? '',
      filePath: inputs[1] ?? '',
      template: section.querySelector('.code-connect-field textarea')?.value ?? '',
      note: section.querySelector('.code-connect-source-note')?.textContent?.trim() ?? '',
    };
  })()`)));
  await evaluate(`document.querySelector('.code-connect-section')?.scrollIntoView({ block: 'center' })`);
  await sleep(400);
  await shot('shots/final-code-connect-source.png');

  console.log('SAVE', await evaluate(`(() => {
    const button = [...document.querySelectorAll('.code-connect-section .code-connect-actions .wide-action')].find((item) => item.textContent?.trim() === '保存映射');
    if (!button) return 'no-save';
    button.click();
    return 'clicked';
  })()`));
  await sleep(1700);
  console.log('PREVIEW', JSON.stringify(await evaluate(`(() => {
    const section = document.querySelector('.code-connect-section');
    return {
      badge: section.querySelector('.code-connect-badge')?.textContent ?? '',
      name: section.querySelector('.code-connect-name')?.textContent ?? '',
      path: section.querySelector('.code-connect-path')?.textContent ?? '',
      code: section.querySelector('.code-connect-preview code')?.textContent ?? '',
    };
  })()`)));
  await evaluate(`document.querySelector('.code-connect-section')?.scrollIntoView({ block: 'center' })`);
  await sleep(400);
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

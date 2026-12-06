import fs from 'node:fs';
const port = process.env.CDP_PORT || '9485';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = targets.find((t) => t.type === 'page' && /Groma/i.test(t.title ?? ''));
  if (!page) throw new Error('没有 Groma 页面目标');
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
  await sleep(3200);

  console.log('EXPAND', await evaluate(`(() => {
    const caret = document.querySelector('.layer-row[data-node-id="frame-a"] .layer-caret');
    if (!caret) return 'missing-caret';
    caret.click();
    return 'ok';
  })()`));
  await sleep(500);
  console.log('SELECT', await evaluate(`(() => {
    const row = document.querySelector('.layer-row[data-node-id="home-sub"]');
    if (!row) return 'missing-home-sub';
    row.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return 'ok';
  })()`));
  await sleep(600);
  console.log('INSPECT', await evaluate(`(() => {
    const button = document.querySelector('.inspect-toggle');
    if (!button) return 'missing-toggle';
    button.click();
    return button.textContent?.trim() ?? '';
  })()`));
  await sleep(700);
  console.log('ROWS', JSON.stringify(await evaluate(`(() => ({
    toggle: document.querySelector('.inspect-toggle')?.textContent?.trim() ?? '',
    rows: [...document.querySelectorAll('.inspect-spec-row')].map((row) => ({
      label: row.querySelector('span')?.textContent?.trim(),
      value: row.querySelector('code')?.textContent?.trim(),
    })),
  }))()`)));
  await evaluate(`document.querySelector('.inspect-spec')?.scrollIntoView({ block: 'center' })`);
  await sleep(300);
  await shot('shots/tmp-inspect-text.png');
  ws.close();
}

main().catch((error) => { console.error(error); process.exit(1); });

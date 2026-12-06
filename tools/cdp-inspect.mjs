const port = process.env.CDP_PORT || '9241';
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
  await send('Runtime.enable');
  await sleep(2600);

  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('内阴影验收'));
    row?.querySelector('.layer-caret')?.click();
  })()`);
  await sleep(450);
  console.log('SELECT', await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('内阴影方块'));
    row?.querySelector('.layer-name')?.click();
    return Boolean(row);
  })()`));
  await sleep(450);
  console.log('TOGGLE', await evaluate(`(() => {
    const btn = document.querySelector('.inspect-toggle');
    btn?.click();
    return Boolean(btn);
  })()`));
  await sleep(500);
  console.log('PANEL', JSON.stringify(await evaluate(`(() => ({
    title: document.querySelector('.inspect-readonly .ins-title')?.textContent ?? null,
    rows: [...document.querySelectorAll('.inspect-spec-row')].map((r) => r.textContent.trim()),
    css: document.querySelector('.inspect-css-code')?.textContent?.slice(0, 80) ?? null,
    editingGone: !document.querySelector('.scrub-field'),
  }))()`)));
  console.log('COPY', await evaluate(`(() => {
    const row = [...document.querySelectorAll('.inspect-spec-row')].find((r) => r.textContent.includes('尺寸'));
    row?.click();
    return Boolean(row);
  })()`));
  await sleep(450);
  console.log('TOAST', JSON.stringify(await evaluate(`document.querySelector('.toast')?.textContent ?? ''`)));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

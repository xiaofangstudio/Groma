const port = process.env.CDP_PORT || '9508';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`, { signal: AbortSignal.timeout(5000) })).json();
  const page = targets.find((t) => t.type === 'page' && /tauri|127\.0\.0\.1|localhost/.test(t.url)) ?? targets.find((t) => t.type === 'page');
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
    msg.error ? slot.reject(new Error(msg.error.message)) : slot.resolve(msg.result);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;

  await send('Runtime.enable');
  await send('Page.bringToFront');
  await sleep(1200);
  const opened = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? '').includes('快捷键'));
    btn?.click();
    return btn ? 'clicked' : 'no-button';
  })()`);
  await sleep(700);
  const info = await evaluate(`(() => {
    const dialog = document.querySelector('.floating-window, .modal-card');
    return { opened: Boolean(dialog), conflicts: dialog?.innerText.includes('快捷键冲突') ?? false, text: dialog?.innerText.slice(0, 60) ?? '' };
  })()`);
  console.log('SHORTCUTS', JSON.stringify({ opened, info }));
  ws.close();
}

main().catch((error) => { console.error('CDP ERROR', error.message); process.exitCode = 1; });

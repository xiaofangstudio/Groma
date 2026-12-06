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

  console.log('OPEN_MENU', await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('网格行距验收'));
    if (!row) return false;
    const box = row.getBoundingClientRect();
    row.dispatchEvent(new MouseEvent('contextmenu', { clientX: box.left + 80, clientY: box.top + 12, bubbles: true, cancelable: true }));
    return true;
  })()`));
  await sleep(500);
  const changed = await evaluate(`(() => {
    const item = [...document.querySelectorAll('.layer-status-option')].find((b) => b.textContent.trim() === '已阻塞');
    item?.click();
    return Boolean(item);
  })()`);
  console.log('SET_BLOCKED', changed);
  await sleep(700);
  const state = await evaluate(`(() => {
    const select = document.querySelector('select[aria-label="画板状态"]');
    return { value: select?.value, dot: Boolean(document.querySelector('.layer-status-dot.is-blocked')) };
  })()`);
  console.log('STATE', JSON.stringify(state));
  await sleep(300);
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

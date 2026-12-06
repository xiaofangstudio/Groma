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

  console.log('SELECT_FRAME', await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('网格行距验收'));
    row?.click();
    return Boolean(row);
  })()`));
  await sleep(600);
  const changed = await evaluate(`(() => {
    const select = document.querySelector('select[aria-label="画板状态"]');
    if (!select) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
    setter.call(select, 'review');
    select.dispatchEvent(new Event('change', { bubbles: true }));
    select.closest('.ins-section')?.scrollIntoView({ block: 'center' });
    return true;
  })()`);
  console.log('SET_REVIEW', changed);
  await sleep(700);
  const state = await evaluate(`(() => {
    const select = document.querySelector('select[aria-label="画板状态"]');
    return { value: select?.value, note: select?.closest('.ins-section')?.textContent?.includes('不会进入导出') };
  })()`);
  console.log('STATE', JSON.stringify(state));
  await sleep(300);
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

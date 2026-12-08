const port = process.env.CDP_PORT || '9533';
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
  await sleep(3300);

  const result = await evaluate(`(async () => {
    const setInput = (el, value) => {
      const desc = Object.getOwnPropertyDescriptor(el.constructor.prototype, 'value');
      desc.set.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const searchBtn = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('title') || '').includes('搜索图层'));
    if (!searchBtn) return { ok: false, why: 'no search button' };
    searchBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 600));
    const panel = document.querySelector('.page-search');
    if (!panel) return { ok: false, why: 'no panel' };
    setInput(panel.querySelectorAll('input')[0], '方块');
    await new Promise((r) => setTimeout(r, 600));
    const rows = [...panel.querySelectorAll('.page-search-row')].length;
    const selectAll = [...panel.querySelectorAll('.page-search-foot button')].find((b) => b.textContent.includes('全选本页'));
    const label = selectAll ? selectAll.textContent.trim() : '';
    if (selectAll) selectAll.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 700));
    const selected = [...document.querySelectorAll('.layer-row.is-selected')].map((r) => r.dataset.nodeId);
    return { ok: true, rows, label, selected };
  })()`);
  console.log('SEARCHALL', JSON.stringify(result));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

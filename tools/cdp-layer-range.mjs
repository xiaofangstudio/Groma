const port = process.env.CDP_PORT || '9522';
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
    const el = (id) => document.querySelector('.layer-row[data-node-id="' + id + '"]');
    const click = (row, shift) => row.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: shift }));
    const a = el('blk-1');
    const d = el('blk-4');
    if (!a || !d) return { ok: false, why: 'rows missing', ids: [...document.querySelectorAll('.layer-row')].map((r) => r.dataset.nodeId) };
    click(a, false);
    await new Promise((r) => setTimeout(r, 350));
    const afterOne = [...document.querySelectorAll('.layer-row.is-selected')].map((r) => r.dataset.nodeId);
    click(d, true);
    await new Promise((r) => setTimeout(r, 450));
    const afterShift = [...document.querySelectorAll('.layer-row.is-selected')].map((r) => r.dataset.nodeId);
    const status = document.querySelector('.statusbar, .status-bar');
    return { ok: true, afterOne, afterShift, status: status ? status.textContent.trim().slice(0, 90) : '' };
  })()`);
  console.log('RANGE', JSON.stringify(result));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

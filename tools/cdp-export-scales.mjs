const port = process.env.CDP_PORT || '9549';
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
  await sleep(3600);

  const result = await evaluate(`(async () => {
    const btn = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '导出');
    if (!btn) return { ok: false, why: 'no export button' };
    btn.click();
    await new Promise((r) => setTimeout(r, 900));
    const seg = [...document.querySelectorAll('.export-seg-scale .export-seg-btn')].map((b) => b.textContent.trim());
    const active = document.querySelector('.export-seg-scale .is-on')?.textContent.trim() ?? '';
    const size = document.querySelector('.export-output-size')?.textContent.trim() ?? '';
    return { ok: true, seg, active, size, dialog: Boolean(document.querySelector('.export-dialog')) };
  })()`);
  console.log('EXPORT', JSON.stringify(result));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

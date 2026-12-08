const port = process.env.CDP_PORT || '9516';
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
  await sleep(3400);

  const result = await evaluate(`(async () => {
    const rows = [...document.querySelectorAll('.layer-row')];
    const card = rows.find((r) => r.textContent.includes('卡片容器'));
    if (card) card.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 300));
    const exportBtn = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '导出');
    if (!exportBtn) return { ok: false, why: 'no export button' };
    exportBtn.click();
    await new Promise((r) => setTimeout(r, 1200));
    const summary = document.querySelector('.export-summary')?.textContent?.trim() ?? '';
    await new Promise((r) => setTimeout(r, 1500));
    const later = document.querySelector('.export-summary')?.textContent?.trim() ?? '';
    return { ok: true, summary, later };
  })()`);
  console.log('EXPORT', JSON.stringify(result));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

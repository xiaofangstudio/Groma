const port = process.env.CDP_PORT || '9560';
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
    let row = document.querySelector('.layer-row[data-node-id="title"]');
    if (!row) {
      const caret = document.querySelector('.layer-row[data-node-id="board"] .layer-caret');
      if (caret) caret.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 700));
      row = document.querySelector('.layer-row[data-node-id="title"]');
    }
    if (!row) return { ok: false, why: 'no title row' };
    row.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 800));
    const label = [...document.querySelectorAll('.field-label')].find((el) => el.textContent.trim() === '行高 %');
    if (label) label.closest('.scrub-field')?.scrollIntoView({ block: 'center' });
    await new Promise((r) => setTimeout(r, 400));
    const field = label?.closest('.scrub-field');
    return {
      ok: true,
      labels: [...document.querySelectorAll('.field-label')].map((el) => el.textContent.trim()).slice(-8),
      value: field?.querySelector('.field-input')?.value ?? '',
    };
  })()`);
  console.log('LINEHEIGHT', JSON.stringify(result));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

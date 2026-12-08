const port = process.env.CDP_PORT || '9567';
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
    const click = (el) => el && el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    let row = document.querySelector('.layer-row[data-node-id="body"]');
    if (!row) {
      click(document.querySelector('.layer-row[data-node-id="board"] .layer-caret'));
      await new Promise((r) => setTimeout(r, 700));
      row = document.querySelector('.layer-row[data-node-id="body"]');
    }
    if (!row) return { ok: false, why: 'no body row' };
    click(row);
    await new Promise((r) => setTimeout(r, 800));
    const section = [...document.querySelectorAll('.ins-section')].find((el) => el.textContent.includes('变量') && el.querySelector('.ins-title')?.textContent.trim() === '变量');
    if (section) section.scrollIntoView({ block: 'center' });
    await new Promise((r) => setTimeout(r, 500));
    const labels = section ? [...section.querySelectorAll('.field-label')].map((el) => el.textContent.trim()) : [];
    const values = section ? [...section.querySelectorAll('.select-field, .field-select, select')].map((el) => el.value ?? el.textContent.trim()) : [];
    return { ok: !!section, labels, values, note: section?.querySelector('.ins-note')?.textContent.trim() ?? '' };
  })()`);
  console.log('VARTEXT', JSON.stringify(result));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

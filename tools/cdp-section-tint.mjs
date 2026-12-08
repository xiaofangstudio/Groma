const port = process.env.CDP_PORT || '9544';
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
    const expand = async () => {
      const caret = document.querySelector('.layer-row[data-node-id="root-a"] .layer-caret');
      if (caret) {
        caret.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await new Promise((r) => setTimeout(r, 600));
      }
    };
    await expand();
    const row = document.querySelector('.layer-row[data-node-id="sec-b"]');
    if (!row) return { ok: false, why: 'no row' };
    row.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 900));
    const section = document.querySelector('.section-tint-row');
    if (!section) return { ok: false, why: 'no tint section' };
    section.scrollIntoView({ block: 'center' });
    const swatches = [...section.querySelectorAll('.section-tint')].map((b) => ({
      name: b.getAttribute('aria-label'),
      color: b.style.background,
      active: b.classList.contains('is-on'),
    }));
    const purple = [...section.querySelectorAll('.section-tint')].find((b) => b.getAttribute('aria-label') === '紫');
    if (purple) purple.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 900));
    const after = [...section.querySelectorAll('.section-tint')].map((b) => (b.classList.contains('is-on') ? b.getAttribute('aria-label') : null)).filter(Boolean);
    const toast = document.querySelector('.toast, .toast-stack')?.textContent?.trim() ?? '';
    return { ok: true, swatches, after, toast };
  })()`);
  console.log('SECTION', JSON.stringify(result));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

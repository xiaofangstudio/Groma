const port = process.env.CDP_PORT || '9536';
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
    const section = [...document.querySelectorAll('.lint-section')].pop();
    if (!section) return { ok: false, why: 'no lint section' };
    section.scrollIntoView({ block: 'center' });
    await new Promise((r) => setTimeout(r, 500));
    const idle = section.querySelector('.lint-idle');
    const idleBefore = idle ? idle.textContent.trim() : '';
    const skipDelete = ${process.env.SKIP_DELETE === '1'};
    const chips = [...section.querySelectorAll('.lint-chip')].map((c) => c.textContent.trim());
    const del = skipDelete || !idle ? null : [...idle.querySelectorAll('button')].find((b) => b.textContent.includes('删未用样式'));
    if (del) del.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 900));
    const toast = document.querySelector('.toast, .toast-stack')?.textContent?.trim() ?? '';
    const idleAfter = section.querySelector('.lint-idle') ? section.querySelector('.lint-idle').textContent.trim() : '无';
    const chipsAfter = [...section.querySelectorAll('.lint-chip')].map((c) => c.textContent.trim());
    section.scrollIntoView({ block: 'center' });
    return { ok: true, idleBefore, chips, del: del ? del.textContent.trim() : '', toast, idleAfter, chipsAfter };
  })()`);
  console.log('HYGIENE', JSON.stringify(result));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

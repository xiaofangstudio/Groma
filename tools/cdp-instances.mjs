const port = process.env.CDP_PORT || '9521';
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
    const pageChips = [...document.querySelectorAll('[class*="page"]')].filter((el) => el.textContent.trim().startsWith('主组件库') && el.childElementCount <= 3);
    if (pageChips.length) pageChips.sort((a, b) => a.textContent.length - b.textContent.length)[0].click();
    await new Promise((r) => setTimeout(r, 900));
    const rows = [...document.querySelectorAll('.layer-row')];
    const main = rows.find((r) => r.textContent.includes('主组件')) ?? rows.find((r) => r.textContent.includes('按钮'));
    if (!main) return { ok: false, why: 'no main row', rows: rows.map((r) => r.textContent.trim().slice(0, 10)) };
    main.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 500));
    const details = document.querySelector('.component-instances');
    if (!details) return { ok: false, why: 'no instance section' };
    const summary = details.querySelector('summary')?.textContent?.trim() ?? '';
    details.querySelector('summary')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 500));
    const items = [...details.querySelectorAll('li button')].map((b) => b.textContent.trim());
    return { ok: true, summary, items };
  })()`);
  console.log('INSTANCES', JSON.stringify(result));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

const port = process.env.CDP_PORT || '9509';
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
  await sleep(3200);

  const result = await evaluate(`(async () => {
    const rows = [...document.querySelectorAll('.layer-row')];
    const target = rows.find((r) => r.textContent.includes('卡片容器'));
    if (!target) return { ok: false, why: 'no card row', rows: rows.map((r) => r.textContent.trim().slice(0, 10)) };
    target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 300));
    const row = document.querySelector('.layer-row.is-selected');
    const box = row.getBoundingClientRect();
    row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: box.left + 40, clientY: box.top + 12 }));
    await new Promise((r) => setTimeout(r, 400));
    const items = [...document.querySelectorAll('[role="menuitem"]')].map((b) => b.textContent.trim());
    const entry = [...document.querySelectorAll('[role="menuitem"]')].find((b) => b.textContent.includes('复制子树 CSS'));
    if (!entry) return { ok: false, why: 'no tree item', items };
    entry.click();
    await new Promise((r) => setTimeout(r, 800));
    return { ok: true, toast: document.querySelector('.toast')?.textContent?.trim() ?? '', items };
  })()`);
  console.log('TREE', JSON.stringify(result));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

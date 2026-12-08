const port = process.env.CDP_PORT || '9505';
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

  const switched = await evaluate(`(async () => {
    const cands = [...document.querySelectorAll('[class*="page"]')].filter((el) => el.textContent.trim().startsWith('实例页') && el.childElementCount <= 3);
    if (cands.length) cands.sort((a, b) => a.textContent.length - b.textContent.length)[0].click();
    await new Promise((r) => setTimeout(r, 900));
    return { pages: [...document.querySelectorAll('[class*="page"]')].map((p) => p.textContent.trim().slice(0, 12)) };
  })()`);
  console.log('PAGE', JSON.stringify(switched));

  const result = await evaluate(`(async () => {
    const rows = [...document.querySelectorAll('.layer-row')];
    if (rows.length < 2) return { ok: false, why: 'not enough layers' };
    rows[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 200));
    rows[1].dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
    await new Promise((r) => setTimeout(r, 400));
    const row = document.querySelector('.layer-row.is-selected');
    const box = row.getBoundingClientRect();
    row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: box.left + 40, clientY: box.top + 12 }));
    await new Promise((r) => setTimeout(r, 400));
    const css = [...document.querySelectorAll('[role="menuitem"]')].find((b) => b.textContent.includes('复制为 CSS'));
    if (!css) return { ok: false, why: 'no css item', selected: document.querySelectorAll('.layer-row.is-selected').length };
    css.click();
    await new Promise((r) => setTimeout(r, 700));
    return { ok: true, selected: document.querySelectorAll('.layer-row.is-selected').length, toast: document.querySelector('.toast')?.textContent?.trim() ?? '' };
  })()`);
  console.log('CSS', JSON.stringify(result));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

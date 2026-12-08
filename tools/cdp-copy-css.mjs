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
    const canvas = document.querySelector('.canvas-host canvas');
    if (!canvas) return { ok: false, why: 'no canvas' };
    const box = canvas.getBoundingClientRect();
    canvas.dispatchEvent(new MouseEvent('contextmenu', {
      bubbles: true, cancelable: true, button: 2, buttons: 2,
      clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 - 27,
    }));
    await new Promise((r) => setTimeout(r, 400));
    const css = [...document.querySelectorAll('.canvas-context-item')].find((b) => b.textContent.includes('复制为 CSS'));
    if (!css) return { ok: false, why: 'no css item' };
    css.click();
    await new Promise((r) => setTimeout(r, 700));
    return { ok: true, toast: document.querySelector('.toast')?.textContent?.trim() ?? '', right: document.querySelector('.ins-title')?.textContent?.trim() ?? '' };
  })()`);
  console.log('CSS', JSON.stringify(result));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

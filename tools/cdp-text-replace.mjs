const port = process.env.CDP_PORT || '9523';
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
    const setInput = (el, value) => {
      const desc = Object.getOwnPropertyDescriptor(el.constructor.prototype, 'value');
      desc.set.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const searchBtn = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('title') || '').includes('搜索图层'));
    if (!searchBtn) return { ok: false, why: 'no search button' };
    searchBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 600));
    const panel = document.querySelector('.page-search');
    if (!panel) return { ok: false, why: 'no panel' };
    const inputs = panel.querySelectorAll('input');
    setInput(inputs[0], '继续');
    await new Promise((r) => setTimeout(r, 400));
    setInput(inputs[1], '申请');
    await new Promise((r) => setTimeout(r, 500));
    const buttons = [...panel.querySelectorAll('.page-search-replace button')].map((b) => ({ label: b.textContent.trim(), disabled: b.disabled }));
    const before = document.querySelector('.canvas-host')?.textContent ?? '';
    if (buttons[0] && !buttons[0].disabled) panel.querySelectorAll('.page-search-replace button')[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 900));
    const toast = document.querySelector('.toast, .toast-stack')?.textContent?.trim() ?? '';
    setInput(inputs[0], '申请');
    await new Promise((r) => setTimeout(r, 400));
    setInput(inputs[1], '继续');
    await new Promise((r) => setTimeout(r, 500));
    const afterButtons = [...panel.querySelectorAll('.page-search-replace button')].map((b) => ({ label: b.textContent.trim(), disabled: b.disabled }));
    const hint = panel.querySelector('.page-search-text-hint')?.textContent?.trim() ?? '';
    return { ok: true, buttons, before: before.slice(0, 40), toast, afterButtons, hint, hits: [...document.querySelectorAll('.page-search-row')].map((r) => r.textContent.trim().slice(0, 30)) };
  })()`);
  console.log('REPLACE', JSON.stringify(result));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

const port = process.env.CDP_PORT || '9241';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = targets.find((t) => t.type === 'page');
  if (!page) throw new Error('没有页面目标');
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
  await sleep(2600);

  const openExport = async () => {
    const ok = await evaluate(`(() => {
      const btn = document.querySelector('.export-btn[title^="导出"]');
      btn?.click();
      return Boolean(btn);
    })()`);
    await sleep(900);
    return ok;
  };
  const readState = () => evaluate(`(() => {
    const fmt = [...document.querySelectorAll('.export-seg[aria-label="导出格式"] .export-seg-btn')].find((b) => b.classList.contains('is-on'))?.textContent?.trim();
    const range = document.querySelector('.export-quality');
    const value = document.querySelector('.export-quality-value')?.textContent?.trim();
    return { fmt, range: range?.value ?? null, value, prefs: localStorage.getItem('groma.export.prefs.v1') };
  })()`);

  console.log('OPEN1', await openExport());
  console.log('BEFORE', JSON.stringify(await readState()));
  const jpg = await evaluate(`(() => {
    const b = [...document.querySelectorAll('.export-seg[aria-label="导出格式"] .export-seg-btn')].find((x) => x.textContent.trim() === 'JPG');
    b?.click();
    return Boolean(b);
  })()`);
  await sleep(600);
  const quality = await evaluate(`(() => {
    const inp = document.querySelector('.export-quality');
    if (!inp) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(inp, '45');
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await sleep(600);
  console.log('JPG', jpg, 'QUALITY', quality);
  console.log('AFTER_SET', JSON.stringify(await readState()));
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }))`);
  await sleep(800);
  console.log('OPEN2', await openExport());
  console.log('REOPENED', JSON.stringify(await readState()));
  const reset = await evaluate(`(() => {
    const b = document.querySelector('.export-reset');
    b?.click();
    return Boolean(b);
  })()`);
  await sleep(800);
  console.log('RESET', reset);
  console.log('AFTER_RESET', JSON.stringify(await readState()));
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }))`);
  await sleep(500);
  await openExport();
  console.log('PERSISTED_RESET', JSON.stringify(await readState()));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

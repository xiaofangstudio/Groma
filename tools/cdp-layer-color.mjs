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

  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('网格行距验收'));
    row?.querySelector('.layer-caret')?.click();
    return true;
  })()`);
  await sleep(500);
  const menu = async () => evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('格子 2'));
    if (!row) return false;
    const box = row.getBoundingClientRect();
    row.dispatchEvent(new MouseEvent('contextmenu', { clientX: box.left + 80, clientY: box.top + 12, bubbles: true, cancelable: true }));
    return true;
  })()`);
  console.log('OPEN_MENU', await menu());
  await sleep(500);
  console.log('MENU_UI', JSON.stringify(await evaluate(`(() => ({
    open: Boolean(document.querySelector('.layer-color-menu')),
    swatches: [...document.querySelectorAll('.layer-color-swatch')].length,
  }))()`)));
  const picked = await evaluate(`(() => {
    const b = [...document.querySelectorAll('.layer-color-swatch')].find((x) => x.getAttribute('title') === '设为 #F24822');
    b?.click();
    return Boolean(b);
  })()`);
  await sleep(700);
  console.log('PICK_RED', picked);
  console.log('AFTER', JSON.stringify(await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('格子 2'));
    const dot = row?.querySelector('.layer-color-dot');
    return { dot: dot ? getComputedStyle(dot).backgroundColor : null };
  })()`)));
  await menu();
  await sleep(500);
  console.log('MENU_AGAIN', JSON.stringify(await evaluate(`(() => ({
    on: [...document.querySelectorAll('.layer-color-swatch.is-on')].map((x) => x.getAttribute('title')),
    dot: getComputedStyle([...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('格子 2')).querySelector('.layer-color-dot')).backgroundColor,
  }))()`)));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

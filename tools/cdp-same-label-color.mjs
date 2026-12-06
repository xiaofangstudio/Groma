const port = process.env.CDP_PORT || '9241';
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
  await sleep(2600);

  console.log('EXPAND', await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('网格行距验收'));
    row?.querySelector('.layer-caret')?.click();
    return true;
  })()`));
  await sleep(500);

  const openTag = async (name) => evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes(${JSON.stringify(name)}));
    if (!row) return false;
    const box = row.getBoundingClientRect();
    row.dispatchEvent(new MouseEvent('contextmenu', { clientX: box.left + 80, clientY: box.top + 12, bubbles: true, cancelable: true }));
    return true;
  })()`);
  const pickRed = async () => evaluate(`(() => {
    const swatch = [...document.querySelectorAll('.layer-color-swatch')].find((x) => x.getAttribute('title') === '设为 #F24822');
    swatch?.click();
    return Boolean(swatch);
  })()`);
  console.log('OPEN3', await openTag('格子 3'));
  await sleep(400);
  console.log('TAG3', await pickRed());
  await sleep(400);
  console.log('OPEN5', await openTag('格子 5'));
  await sleep(400);
  console.log('TAG5', await pickRed());
  await sleep(500);
  console.log('SELECT2', await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('格子 3'));
    row?.click();
    return Boolean(row);
  })()`));
  await sleep(400);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: '/', code: 'Slash', ctrlKey: true, bubbles: true }))`);
  await sleep(500);
  const found = await evaluate(`(() => {
    const input = document.querySelector('.quick-actions-search input');
    if (!input) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, '颜色标签');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  console.log('SEARCH', found);
  await sleep(300);
  const clicked = await evaluate(`(() => {
    const item = [...document.querySelectorAll('.quick-actions button')].find((b) => b.textContent.includes('选中所有相同颜色标签'));
    item?.click();
    return Boolean(item);
  })()`);
  console.log('RUN', clicked);
  await sleep(700);
  console.log('STATE', JSON.stringify(await evaluate(`(() => ({
    selected: document.querySelectorAll('.layer-row.is-selected').length,
    panel: document.querySelector('.inspector-sel')?.textContent?.trim() ?? null,
  }))()`)));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });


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

  const caret = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('网格行距验收'));
    row?.querySelector('.layer-caret')?.click();
    return Boolean(row);
  })()`);
  await sleep(500);
  console.log('CARET', caret);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: '/', code: 'Slash', ctrlKey: true, bubbles: true }))`);
  await sleep(700);
  const palette = await evaluate(`(() => {
    const items = [...document.querySelectorAll('.quick-item, .quick-action, button')]
      .map((b) => (b.textContent || '').trim())
      .filter((t) => t.includes('显示本页全部图层') || t.includes('解锁本页全部图层'));
    return { open: Boolean(document.querySelector('.quick-panel, .quick-actions, .command-panel')), items };
  })()`);
  console.log('PALETTE', JSON.stringify(palette));
  const clicked = await evaluate(`(() => {
    const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').includes('显示本页全部图层'));
    b?.click();
    return Boolean(b);
  })()`);
  await sleep(700);
  console.log('CLICK_SHOW_ALL', clicked);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: '/', code: 'Slash', ctrlKey: true, bubbles: true }))`);
  await sleep(500);
  const clicked2 = await evaluate(`(() => {
    const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').includes('解锁本页全部图层'));
    b?.click();
    return Boolean(b);
  })()`);
  await sleep(700);
  console.log('CLICK_UNLOCK_ALL', clicked2);
  console.log('AFTER', JSON.stringify(await evaluate(`(() => ({
    hidden: document.querySelectorAll('.layer-act.is-on').length,
    rows: [...document.querySelectorAll('.layer-row')].length,
  }))()`)));
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: '/', code: 'Slash', ctrlKey: true, bubbles: true }))`);
  await sleep(500);
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

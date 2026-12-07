const port = process.env.CDP_PORT || '9485';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = targets.find((t) => t.type === 'page' && /Groma/i.test(t.title ?? ''));
  if (!page) throw new Error('没有 Groma 页面目标');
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
  await send('Page.enable');
  await sleep(3200);

  console.log('EXPAND', await evaluate(`(() => {
    const caret = document.querySelector('.layer-row[data-node-id="select-frame"] .layer-caret');
    if (!caret) return 'missing-caret';
    caret.click();
    return 'ok';
  })()`));
  await sleep(500);
  console.log('SELECT', await evaluate(`(() => {
    const click = (id, shift) => {
      const row = document.querySelector('.layer-row[data-node-id="' + id + '"]');
      if (!row) return id + ':missing';
      row.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: shift }));
      return id + ':ok';
    };
    return [click('multi-a', false), click('multi-b', true), click('multi-c', true)].join(',');
  })()`));
  await sleep(900);
  console.log('STATE', JSON.stringify(await evaluate(`(() => ({
    selected: [...document.querySelectorAll('.layer-row.is-selected')].map((row) => row.getAttribute('data-node-id')),
    count: document.querySelector('.selection-count')?.textContent?.trim() ?? null,
  }))()`)));
  ws.close();
}

main().catch((error) => { console.error(error); process.exit(1); });

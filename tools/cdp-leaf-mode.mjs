const port = process.env.CDP_PORT || '9497';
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

  const expanded = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent?.trim() === '组级模式同屏');
    if (!row) return { ok: false };
    row.querySelector('.layer-caret')?.click();
    return { ok: true };
  })()`);
  if (!expanded.ok) throw new Error('没找到组级模式画板');
  await sleep(400);

  const group = await evaluate(`(() => {
    const row = document.querySelector('.layer-row[data-node-id="group-dark"]');
    if (!row) return { ok: false };
    row.querySelector('.layer-caret')?.click();
    return { ok: true };
  })()`);
  if (!group.ok) throw new Error('没找到右组');
  await sleep(400);

  const picked = await evaluate(`(() => {
    const row = document.querySelector('.layer-row[data-node-id="g-dark-bg"]');
    if (!row) return { ok: false };
    row.click();
    return { ok: true };
  })()`);
  if (!picked.ok) throw new Error('没找到右组金卡图层');
  await sleep(600);

  const scrolled = await evaluate(`(() => {
    const title = [...document.querySelectorAll('h3.ins-title')].find((el) => el.textContent.trim() === '变量模式');
    if (!title) return { ok: false };
    title.scrollIntoView({ block: 'start' });
    let scroller = title.closest('.ins-section')?.parentElement;
    while (scroller && scroller.scrollHeight <= scroller.clientHeight + 1) scroller = scroller.parentElement;
    if (scroller) scroller.scrollTop -= 24;
    return { ok: true };
  })()`);
  if (!scrolled.ok) throw new Error('没有变量模式区块');
  await sleep(700);

  const audit = await evaluate(`(() => {
    const title = [...document.querySelectorAll('h3.ins-title')].find((el) => el.textContent.trim() === '变量模式');
    const section = title?.closest('.ins-section');
    return {
      chip: section?.querySelector('.type-chip')?.textContent ?? '',
      value: section?.querySelector('select')?.value ?? '',
      label: section?.querySelector('select')?.selectedOptions?.[0]?.textContent ?? '',
      rect: document.querySelector('.layer-row[data-node-id="g-dark-bg"]')?.textContent?.trim() ?? '',
    };
  })()`);
  console.log('LEAF_MODE', JSON.stringify(audit));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

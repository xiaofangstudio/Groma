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
    const row = document.querySelector('.layer-row[data-node-id="frame-1"]');
    row?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return Boolean(row);
  })()`);
  await sleep(500);
  console.log('CREATE', await evaluate(`(() => {
    const block = [...document.querySelectorAll('.style-block')].find((item) => item.querySelector('.style-label')?.textContent === '布局网格');
    if (!block) return 'no-grid-row';
    block.scrollIntoView({ block: 'center' });
    const button = [...block.querySelectorAll('button')].find((item) => item.textContent?.includes('存为样式'));
    if (!button || button.disabled) return 'create-disabled';
    button.click();
    return 'created';
  })()`));
  await sleep(500);

  console.log('BIND', await evaluate(`(() => {
    const row = document.querySelector('.layer-row[data-node-id="frame-2"]');
    row?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return Boolean(row);
  })()`));
  await sleep(500);
  console.log('APPLY', await evaluate(`(() => {
    const block = [...document.querySelectorAll('.style-block')].find((item) => item.querySelector('.style-label')?.textContent === '布局网格');
    if (!block) return 'no-grid-row';
    block.scrollIntoView({ block: 'center' });
    const select = block.querySelector('select');
    const option = [...(select?.options ?? [])].find((item) => item.value);
    if (!select || !option) return 'no-option';
    select.value = option.value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return option.textContent;
  })()`));
  await sleep(900);
  console.log('STATE', JSON.stringify(await evaluate(`(() => {
    const block = [...document.querySelectorAll('.style-block')].find((item) => item.querySelector('.style-label')?.textContent === '布局网格');
    return {
      status: block?.querySelector('.style-status')?.textContent?.trim() ?? '',
      select: block?.querySelector('select')?.selectedOptions?.[0]?.textContent ?? '',
      grids: document.querySelector('.grid-count')?.textContent ?? '',
    };
  })()`)));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

const port = process.env.CDP_PORT || '9485';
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
  await sleep(2700);

  await evaluate(`document.querySelector('.layer-row[data-node-id="frame-1"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
  await sleep(500);
  console.log('BEFORE', JSON.stringify(await evaluate(`(() => {
    const block = [...document.querySelectorAll('.style-block')].find((item) => item.querySelector('.style-label')?.textContent === '布局网格');
    const select = block?.querySelector('select');
    return {
      selected: select?.selectedOptions?.[0]?.textContent?.trim() ?? '',
      group: block?.querySelector('.style-group')?.textContent?.trim() ?? '',
      status: block?.querySelector('.style-status')?.textContent?.trim() ?? '',
      optgroups: [...(select?.querySelectorAll('optgroup') ?? [])].map((item) => item.label),
      options: [...(select?.querySelectorAll('option') ?? [])].map((item) => item.textContent?.trim()),
    };
  })()`)));

  console.log('SWITCH', await evaluate(`(() => {
    const block = [...document.querySelectorAll('.style-block')].find((item) => item.querySelector('.style-label')?.textContent === '布局网格');
    const select = block?.querySelector('select');
    if (!select) return 'no-select';
    select.value = 'style-ns-c';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return select.value;
  })()`));
  await sleep(700);
  console.log('AFTER', JSON.stringify(await evaluate(`(() => {
    const block = [...document.querySelectorAll('.style-block')].find((item) => item.querySelector('.style-label')?.textContent === '布局网格');
    return {
      selected: block?.querySelector('select')?.selectedOptions?.[0]?.textContent?.trim() ?? '',
      group: block?.querySelector('.style-group')?.textContent?.trim() ?? '',
      status: block?.querySelector('.style-status')?.textContent?.trim() ?? '',
    };
  })()`)));
  await evaluate(`(() => {
    const block = [...document.querySelectorAll('.style-block')].find((item) => item.querySelector('.style-label')?.textContent === '布局网格');
    block?.scrollIntoView({ block: 'center' });
  })()`);
  await sleep(500);
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

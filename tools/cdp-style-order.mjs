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
  await sleep(600);

  console.log('OPEN', await evaluate(`(() => {
    const title = [...document.querySelectorAll('.ins-title-row')].find((row) => row.querySelector('.ins-title')?.textContent?.trim() === '样式');
    const button = [...(title?.querySelectorAll('button') ?? [])].find((item) => item.textContent?.trim() === '排序');
    if (!button) return 'no-sort-button';
    button.click();
    return 'clicked';
  })()`));
  await sleep(500);

  const readRows = `
    [...document.querySelectorAll('.style-manager-row')].map((row) => ({
      name: row.querySelector('.style-manager-name')?.textContent?.trim() ?? '',
      kind: row.querySelector('.style-manager-kind')?.textContent?.trim() ?? '',
      up: row.querySelectorAll('.mini-icon-btn')[0]?.disabled ?? null,
      down: row.querySelectorAll('.mini-icon-btn')[1]?.disabled ?? null,
    }))
  `;
  console.log('BEFORE', JSON.stringify(await evaluate(readRows)));

  console.log('MOVE', await evaluate(`(() => {
    const row = [...document.querySelectorAll('.style-manager-row')].find((item) => item.querySelector('.style-manager-name')?.textContent?.trim() === '布局/网格/八列');
    const button = row?.querySelectorAll('.mini-icon-btn')[1];
    if (!button) return 'no-row';
    button.click();
    return 'clicked';
  })()`));
  await sleep(600);

  console.log('AFTER', JSON.stringify(await evaluate(readRows)));
  console.log('DROPDOWN', JSON.stringify(await evaluate(`(() => {
    const block = [...document.querySelectorAll('.style-block')].find((item) => item.querySelector('.style-label')?.textContent === '布局网格');
    const select = block?.querySelector('select');
    return [...(select?.querySelectorAll('optgroup') ?? [])].map((group) => ({
      label: group.label,
      options: [...group.querySelectorAll('option')].map((item) => item.textContent?.trim()),
    }));
  })()`)));

  await evaluate(`document.querySelector('.style-manager')?.scrollIntoView({ block: 'center' })`);
  await sleep(500);
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

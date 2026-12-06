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
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('桌面官网'));
    row?.querySelector('.layer-caret')?.click();
    return true;
  })()`);
  await sleep(500);
  const picked = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('主标题'));
    row?.click();
    return Boolean(row);
  })()`);
  await sleep(500);
  console.log('PICKED', picked);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: '/', code: 'Slash', ctrlKey: true, bubbles: true }))`);
  await sleep(500);
  await evaluate(`(() => {
    const inp = document.querySelector('.quick-search input, .quick-panel input, .command-input');
    if (!inp) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(inp, '复制文本');
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(500);
  console.log('ITEM', await evaluate(`(() => [...document.querySelectorAll('button')].some((b) => (b.textContent || '').includes('复制文本内容')))()`));
  const clicked = await evaluate(`(() => {
    const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').includes('复制文本内容'));
    b?.click();
    return Boolean(b);
  })()`);
  await sleep(900);
  console.log('CLICKED', clicked);
  console.log('CLIP', JSON.stringify(await evaluate(`navigator.clipboard.readText().catch((e) => 'ERR ' + e.message)`)));
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: '/', code: 'Slash', ctrlKey: true, bubbles: true }))`);
  await sleep(500);
  await evaluate(`(() => {
    const inp = document.querySelector('.quick-actions-search input');
    if (!inp) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(inp, '复制文本');
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(600);
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

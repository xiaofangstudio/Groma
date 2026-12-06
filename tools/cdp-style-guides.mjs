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

  const runCommand = async (query, label) => {
    await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: '/', code: 'Slash', ctrlKey: true, bubbles: true }))`);
    await sleep(400);
    await evaluate(`(() => {
      const input = document.querySelector('.quick-actions-search input');
      if (!input) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, ${JSON.stringify(query)});
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await sleep(300);
    return evaluate(`(() => {
      const item = [...document.querySelectorAll('.quick-actions button')].find((b) => b.textContent.includes(${JSON.stringify(label)}));
      const text = item?.querySelector('.quick-action-label')?.textContent ?? null;
      item?.click();
      return text;
    })()`);
  };
  const selectLayer = async (name) => {
    const found = await evaluate(`(() => {
      const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes(${JSON.stringify(name)}));
      row?.querySelector('.layer-name')?.click();
      return Boolean(row);
    })()`);
    await sleep(350);
    return found;
  };

  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('间距验收'));
    row?.querySelector('.layer-caret')?.click();
  })()`);
  await sleep(500);
  console.log('SELECT1', await selectLayer('格子 1'));
  console.log('COPY', await runCommand('复制图层属性', '复制图层属性'));
  await sleep(500);
  console.log('SELECT6', await selectLayer('格子 6'));
  console.log('PASTE', await runCommand('粘贴图层属性', '粘贴图层属性'));
  await sleep(700);
  console.log('CLEAR', await runCommand('清空本页参考线', '清空本页参考线'));
  await sleep(900);
  console.log('STATE', JSON.stringify(await evaluate(`(() => ({
    toast: document.querySelector('.toast')?.textContent?.trim() ?? null,
    selected: document.querySelector('.layer-row.is-selected')?.textContent?.trim() ?? null,
    guides: document.querySelectorAll('.manual-guide').length,
  }))()`)));
  await sleep(300);
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

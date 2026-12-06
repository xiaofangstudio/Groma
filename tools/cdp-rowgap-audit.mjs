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

  const selectRow = async (text) => {
    const ok = await evaluate(`(() => {
      const el = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('${text}'));
      el?.click();
      return Boolean(el);
    })()`);
    await sleep(450);
    return ok;
  };
  const fieldValue = (label) => evaluate(`(() => {
    const inp = [...document.querySelectorAll('.right-panel input')].find((i) => i.type === 'text' && i.closest('label')?.innerText.trim() === '${label}');
    return inp?.value ?? null;
  })()`);
  const setField = async (label, value) => {
    const ok = await evaluate(`(() => {
      const inp = [...document.querySelectorAll('.right-panel input')].find((i) => i.type === 'text' && i.closest('label')?.innerText.trim() === '${label}');
      if (!inp) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      inp.focus();
      setter.call(inp, '${value}');
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.dispatchEvent(new Event('change', { bubbles: true }));
      inp.blur();
      return true;
    })()`);
    await sleep(500);
    return ok;
  };

  console.log('SELECT_FRAME', await selectRow('网格行距验收'));
  console.log('ROWGAP_BEFORE', await fieldValue('行距'));
  console.log('FRAME_H_BEFORE', await fieldValue('H'));
  console.log('SET_ROWGAP', await setField('行距', '96'));
  console.log('ROWGAP_AFTER', await fieldValue('行距'));
  console.log('FRAME_H_AFTER', await fieldValue('H'));
  await selectRow('格子 4');
  console.log('CELL4_Y_AFTER', await fieldValue('Y'));
  await selectRow('网格行距验收');
  await sleep(400);
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

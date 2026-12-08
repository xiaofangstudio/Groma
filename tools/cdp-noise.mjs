const port = process.env.CDP_PORT || '9538';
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
  await sleep(3600);

  const result = await evaluate(`(async () => {
    const pick = async (id) => {
      let row = document.querySelector('.layer-row[data-node-id="' + id + '"]');
      if (!row) {
        const caret = document.querySelector('.layer-row[data-node-id="board"] .layer-caret');
        if (caret) caret.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await new Promise((r) => setTimeout(r, 700));
        row = document.querySelector('.layer-row[data-node-id="' + id + '"]');
      }
      if (!row) return false;
      row.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 700));
      return true;
    };
    const readEffects = () => {
      const cards = [...document.querySelectorAll('.effect-card')];
      return cards.map((card) => {
        const type = card.querySelector('.effect-type')?.textContent?.trim() ?? '';
        const labels = [...card.querySelectorAll('.field-label')].map((l) => l.textContent.trim());
        const values = [...card.querySelectorAll('.field-input')].map((i) => i.value);
        return type + '|' + labels.join('/') + '|' + values.join('/');
      });
    };
    const okStrong = await pick('strong');
    const card = document.querySelector('.effect-card');
    if (card) {
      card.scrollIntoView({ block: 'center' });
      await new Promise((r) => setTimeout(r, 500));
    }
    const strongEffects = readEffects();
    const addButtons = [...document.querySelectorAll('.effect-add-row .mini-action')].map((b) => b.textContent.trim());
    const panelText = [...document.querySelectorAll('.effect-card')].map((c) => c.textContent.replace(/\\s+/g, ' ').trim());
    const lastBtn = [...document.querySelectorAll('.effect-add-row .mini-action')].pop();
    const btnDebug = lastBtn
      ? {
          matches: lastBtn.matches('.mini-action:last-child:nth-child(odd)'),
          flex: getComputedStyle(lastBtn).flex,
          width: Math.round(lastBtn.getBoundingClientRect().width),
          row: Math.round(document.querySelector('.effect-add-row').getBoundingClientRect().width),
        }
      : null;
    return { okStrong, strongEffects, addButtons, panelText, btnDebug };
  })()`);
  console.log('NOISE', JSON.stringify(result));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

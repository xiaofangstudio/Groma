const port = process.env.CDP_PORT || '9563';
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
    const click = (el) => el && el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    let row = document.querySelector('.layer-row[data-node-id="blue"]');
    if (!row) {
      click(document.querySelector('.layer-row[data-node-id="board"] .layer-caret'));
      await new Promise((r) => setTimeout(r, 700));
      row = document.querySelector('.layer-row[data-node-id="blue"]');
    }
    if (!row) return { ok: false, why: 'no blue row' };
    click(row);
    await new Promise((r) => setTimeout(r, 800));
    const swatch = document.querySelector('.color-swatch');
    if (!swatch) return { ok: false, why: 'no swatch' };
    click(swatch);
    await new Promise((r) => setTimeout(r, 700));
    const modes = [...document.querySelectorAll('.color-pop-mode')];
    const rgb = modes.find((el) => el.textContent.trim() === 'RGB');
    click(rgb);
    await new Promise((r) => setTimeout(r, 500));
    const rgbValues = [...document.querySelectorAll('.color-pop-channel input')].map((el) => el.value);
    const finalMode = ${JSON.stringify(process.env.PICKER_MODE || 'HSL')};
    const hsl = modes.find((el) => el.textContent.trim() === finalMode);
    click(hsl);
    await new Promise((r) => setTimeout(r, 500));
    const hslValues = [...document.querySelectorAll('.color-pop-channel input')].map((el) => el.value);
    return {
      ok: true,
      modes: modes.map((el) => el.textContent.trim()),
      selected: document.querySelector('.color-pop-mode.is-on')?.textContent.trim(),
      rgbValues,
      hslValues,
      popover: !!document.querySelector('.color-popover'),
    };
  })()`);
  console.log('COLORPICKER', JSON.stringify(result));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });


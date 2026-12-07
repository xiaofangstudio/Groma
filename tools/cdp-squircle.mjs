const port = process.env.CDP_PORT || '9499';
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

  const picked = await evaluate(`(() => {
    let row = document.querySelector('.layer-row[data-node-id="card-60"]');
    if (!row) {
      const parent = document.querySelector('.layer-row[data-node-id="frame-corner"]');
      parent?.querySelector('.layer-caret')?.click();
      return { ok: false, expanded: !!parent };
    }
    row.click();
    return { ok: true };
  })()`);
  if (!picked.ok) {
    await sleep(500);
    const retried = await evaluate(`(() => {
      const row = document.querySelector('.layer-row[data-node-id="card-60"]');
      if (!row) return { ok: false, rows: [...document.querySelectorAll('.layer-row')].map((el) => el.textContent.trim()) };
      row.click();
      return { ok: true };
    })()`);
    if (!retried.ok) throw new Error('没找到 60% 卡片: ' + JSON.stringify(retried.rows));
  }
  await sleep(600);

  const scrolled = await evaluate(`(() => {
    const area = document.querySelector('.corner-smoothing-presets');
    if (!area) return { ok: false };
    area.scrollIntoView({ block: 'center' });
    return { ok: true, chips: [...area.querySelectorAll('button')].map((el) => el.textContent.trim()) };
  })()`);
  if (!scrolled.ok) throw new Error('没有平滑预设');
  await sleep(500);

  const audit = await evaluate(`(() => {
    const value = [...document.querySelectorAll('.field-grid label')]
      .find((el) => el.textContent.trim() === '平滑')
      ?.parentElement?.querySelector('input')?.value ?? '';
    return {
      value,
      chips: [...document.querySelectorAll('.corner-smoothing-chip')].map((el) => ({ text: el.textContent.trim(), on: el.classList.contains('is-on') })),
      note: document.querySelector('.corner-smoothing-presets')?.nextElementSibling?.textContent?.trim() ?? '',
    };
  })()`);
  console.log('SQUIRCLE_UI', JSON.stringify(audit));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

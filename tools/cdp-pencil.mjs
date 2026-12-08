const port = process.env.CDP_PORT || '9546';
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

  const rect = await evaluate(`(() => {
    const btn = document.querySelector('button[aria-label="铅笔工具"]');
    if (btn) btn.click();
    const c = document.querySelector('canvas.canvas');
    const r = c.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height, tool: btn ? btn.getAttribute('aria-label') : null };
  })()`);
  await sleep(400);

  const press = (x, y) => send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  const move = (x, y, buttons = 1) => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons });
  const release = (x, y) => send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
  const tap = (x, y) => send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
    .then(() => send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }));

  // 波形：一条开放笔画
  const x0 = rect.left + rect.width * 0.30;
  const y0 = rect.top + rect.height * 0.46;
  const amp = Math.min(90, rect.height * 0.09);
  await press(x0, y0);
  for (let i = 1; i <= 46; i += 1) {
    const x = x0 + i * (Math.min(360, rect.width * 0.40) / 46);
    const y = y0 + Math.sin((i / 46) * Math.PI * 4) * amp;
    await move(x, y);
    await sleep(6);
  }
  await release(x0 + Math.min(360, rect.width * 0.40), y0);

  // 闭环：首尾重合，应变成填充路径
  const cx = rect.left + rect.width * 0.62;
  const cy = rect.top + rect.height * 0.55;
  const radius = Math.min(95, rect.height * 0.10);
  await press(cx + radius, cy);
  for (let i = 1; i <= 56; i += 1) {
    const angle = (i / 56) * Math.PI * 2;
    const wobble = 1 + Math.sin(angle * 3) * 0.12;
    await move(cx + Math.cos(angle) * radius * wobble, cy + Math.sin(angle) * radius * wobble);
    await sleep(6);
  }
  await release(cx + radius, cy + 1);

  await sleep(900);
  const result = await evaluate(`(async () => {
    const rows = [...document.querySelectorAll('.layer-row')].map((r) => r.textContent.trim());
    const names = [...document.querySelectorAll('.layer-row .layer-name')].map((n) => n.textContent.trim());
    const selected = document.querySelector('.layer-row.is-selected')?.textContent?.trim() ?? '';
    return {
      names,
      rowCount: rows.length,
      selected,
      previewGone: !document.querySelector('.pencil-preview'),
      rightPanel: [...document.querySelectorAll('.section-title')].map((t) => t.textContent.trim()).slice(0, 10),
    };
  })()`);
  console.log('PENCIL', JSON.stringify(result));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

const port = process.env.CDP_PORT || '9490';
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
  await sleep(3000);

  const picked = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent?.trim() === '响应式落地页');
    if (!row) return { ok: false, rows: [...document.querySelectorAll('.layer-row')].map((el) => el.textContent.trim()) };
    row.click();
    return { ok: true };
  })()`);
  if (!picked.ok) throw new Error('没找到响应式落地页画板: ' + JSON.stringify(picked.rows));
  await sleep(600);

  const opened = await evaluate(`(() => {
    const button = [...document.querySelectorAll('button')].find((el) => el.textContent.trim() === '预览宽高');
    if (!button) return { ok: false, buttons: [...document.querySelectorAll('button')].map((el) => el.textContent.trim()).filter(Boolean) };
    button.click();
    return { ok: true };
  })()`);
  if (!opened.ok) throw new Error('没找到预览宽高按钮: ' + JSON.stringify(opened.buttons));
  await sleep(2800);

  const audit = await evaluate(`(() => {
    const panel = document.querySelector('.responsive-panel');
    const cards = [...document.querySelectorAll('.responsive-card')].map((card) => ({
      head: card.querySelector('.responsive-card-head')?.textContent?.trim() ?? '',
      meta: card.querySelector('.responsive-meta')?.textContent?.trim() ?? '',
      alt: card.querySelector('img')?.getAttribute('alt') ?? '',
      natural: [card.querySelector('img')?.naturalWidth ?? 0, card.querySelector('img')?.naturalHeight ?? 0],
    }));
    return {
      cards,
      header: panel?.querySelector('.responsive-head p')?.textContent ?? '',
      loading: Boolean(document.querySelector('.responsive-loading')),
      error: document.querySelector('.responsive-error')?.textContent ?? '',
    };
  })()`);
  console.log('RESPONSIVE_HEIGHT', JSON.stringify(audit));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

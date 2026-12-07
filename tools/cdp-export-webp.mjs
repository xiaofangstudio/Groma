const port = process.env.CDP_PORT || '9501';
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
  await sleep(2800);

  const opened = await evaluate(`(() => {
    const btn = document.querySelector('.export-btn[title^="导出"]');
    btn?.click();
    return Boolean(btn);
  })()`);
  await sleep(900);

  const clicked = await evaluate(`(() => {
    const b = [...document.querySelectorAll('.export-seg[aria-label="导出格式"] .export-seg-btn')]
      .find((x) => x.textContent.trim() === 'WEBP');
    b?.click();
    return Boolean(b);
  })()`);
  await sleep(500);

  const audit = await evaluate(`(() => {
    const segs = [...document.querySelectorAll('.export-seg[aria-label="导出格式"] .export-seg-btn')].map((b) => ({
      text: b.textContent.trim(),
      on: b.classList.contains('is-on'),
      w: Math.round(b.getBoundingClientRect().width),
    }));
    const seg = document.querySelector('.export-seg[aria-label="导出格式"]');
    const card = document.querySelector('.export-card');
    return {
      segs,
      overflow: seg ? seg.scrollWidth > seg.clientWidth + 1 : null,
      cardW: card ? Math.round(card.getBoundingClientRect().width) : 0,
      note: document.querySelector('.export-note')?.textContent?.trim() ?? '',
      qualityLabel: [...document.querySelectorAll('.export-label')].map((el) => el.textContent.trim()).find((t) => t.includes('质量')) ?? '',
      qualityValue: document.querySelector('.export-quality-value')?.textContent?.trim() ?? '',
      summary: document.querySelector('.export-output')?.textContent?.trim() ?? '',
    };
  })()`);
  console.log('EXPORT_WEBP', JSON.stringify(audit));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

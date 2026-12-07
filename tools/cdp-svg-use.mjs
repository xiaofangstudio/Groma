const port = process.env.CDP_PORT || '9503';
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

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 900 620">
<defs>
  <symbol id="badge" viewBox="0 0 100 100">
    <circle cx="50" cy="50" r="46" fill="#F2B705"/>
    <path d="M50 22 L58 44 L82 44 L63 58 L70 82 L50 68 L30 82 L37 58 L18 44 L42 44 Z" fill="#221C00"/>
  </symbol>
  <symbol id="offsetbadge" viewBox="200 300 120 120">
    <circle cx="260" cy="360" r="58" fill="#0E7490"/>
    <circle cx="260" cy="360" r="30" fill="#FBFAF6"/>
  </symbol>
  <g id="row">
    <rect x="0" y="0" width="120" height="40" rx="10" fill="#0E7490"/>
    <text x="12" y="26" font-size="16" fill="#FFFFFF">复用组</text>
  </g>
</defs>
<use xlink:href="#badge" x="60" y="120"/>
<use href="#badge" x="240" y="120" width="140" height="140"/>
<use href="#offsetbadge" x="470" y="110" width="180" height="180"/>
<use href="#row" x="60" y="330"/>
<use href="#row" x="260" y="330"/>
<use href="#row" x="460" y="330"/>
</svg>`;

  const injected = await evaluate(`(async () => {
    const input = document.querySelector('.topbar-right input[type="file"]');
    if (!input) return { ok: false, why: 'no input' };
    const file = new File([${JSON.stringify(svg)}], 'use-demo.svg', { type: 'image/svg+xml' });
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return { ok: true, size: file.size };
  })()`);
  console.log('INJECT', JSON.stringify(injected));
  await sleep(2200);

  const audit = await evaluate(`(() => {
    const rows = [...document.querySelectorAll('.layer-row')].map((r) => r.textContent.trim().slice(0, 24));
    const toast = document.querySelector('.toast')?.textContent?.trim() ?? '';
    const title = document.querySelector('.toast-title')?.textContent?.trim() ?? '';
    return { rows: rows.slice(0, 20), count: rows.length, toast, title };
  })()`);
  console.log('IMPORT', JSON.stringify(audit));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

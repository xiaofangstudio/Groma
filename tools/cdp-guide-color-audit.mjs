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
  console.log('BEFORE', JSON.stringify(await evaluate(`(() => {
    const dots = [...document.querySelectorAll('.status-guide-color')];
    return { count: document.querySelector('.status-guide-count')?.textContent, dots: dots.map((d) => ({ color: d.style.getPropertyValue('--swatch'), on: d.classList.contains('is-on') })), guides: [...document.querySelectorAll('.manual-guide')].map((g) => g.style.getPropertyValue('--guide-color')) };
  })()`)));
  const clicked = await evaluate(`(() => {
    const dot = [...document.querySelectorAll('.status-guide-color')].find((d) => d.style.getPropertyValue('--swatch') === '#DC2626');
    dot?.click();
    return Boolean(dot);
  })()`);
  await sleep(900);
  console.log('CLICK_RED', clicked);
  console.log('AFTER', JSON.stringify(await evaluate(`(() => {
    const dots = [...document.querySelectorAll('.status-guide-color')];
    return { dots: dots.map((d) => ({ color: d.style.getPropertyValue('--swatch'), on: d.classList.contains('is-on') })), guides: [...document.querySelectorAll('.manual-guide')].map((g) => g.style.getPropertyValue('--guide-color')) };
  })()`)));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

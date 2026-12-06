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

  console.log('DROP', await evaluate(`(() => {
    const rect = document.querySelector('.canvas-area canvas')?.getBoundingClientRect();
    if (!rect) return false;
    window.dispatchEvent(new CustomEvent('groma:drop-files', {
      detail: {
        paths: [
          'D:/20533/deskbox/fangwork/Groma/tools/fixtures/drop-a.svg',
          'D:/20533/deskbox/fangwork/Groma/tools/fixtures/drop-b.svg',
          'D:/20533/deskbox/fangwork/Groma/tools/fixtures/drop-a.txt',
          'D:/20533/deskbox/fangwork/Groma/tools/fixtures/drop-b.txt',
        ],
        x: Math.round(rect.left + rect.width * 0.72),
        y: Math.round(rect.top + rect.height * 0.66),
      },
    }));
    return true;
  })()`));
  await sleep(1200);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keydown', { key: '!', code: 'Digit1', shiftKey: true, bubbles: true }));`);
  await sleep(200);
  console.log('STATE', JSON.stringify(await evaluate(`(() => ({
    toast: document.querySelector('.toast')?.textContent ?? '',
    layers: document.querySelectorAll('.layer-row').length,
    names: [...document.querySelectorAll('.layer-row .layer-name')].slice(0, 8).map((n) => n.textContent.trim()),
  }))()`)));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

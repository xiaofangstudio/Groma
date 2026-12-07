const port = process.env.CDP_PORT || '9489';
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

  const opened = await evaluate(`(() => {
    const buttons = [...document.querySelectorAll('button')];
    const button = buttons.find((el) => el.textContent.trim() === '演示') || buttons.find((el) => el.textContent.trim().startsWith('演示'));
    if (!button) return { ok: false, buttons: buttons.map((el) => el.textContent.trim()).filter(Boolean).slice(0, 40) };
    button.click();
    return { ok: true, label: button.textContent.trim() };
  })()`);
  if (!opened.ok) throw new Error('没找到演示按钮: ' + JSON.stringify(opened.buttons));
  await sleep(2200);

  const before = await evaluate(`(() => {
    const image = document.querySelector('.proto-base-frame');
    const counter = document.querySelector('.pv-counter')?.textContent?.trim() ?? '';
    const hotspots = [...document.querySelectorAll('.proto-hotspot')].map((el) => el.getAttribute('aria-label'));
    return { frame: image?.getAttribute('alt') ?? '', counter, hotspots };
  })()`);

  const clicked = await evaluate(`(() => {
    const hotspots = [...document.querySelectorAll('.proto-hotspot')];
    const spot = hotspots.find((el) => (el.getAttribute('aria-label') || '').includes('跳转到 会员内容')) || hotspots.find((el) => (el.getAttribute('aria-label') || '').includes('会员内容'));
    if (!spot) return { ok: false, labels: hotspots.map((el) => el.getAttribute('aria-label')) };
    spot.click();
    return { ok: true, label: spot.getAttribute('aria-label') };
  })()`);
  if (!clicked.ok) throw new Error('没找到打开会员内容热区: ' + JSON.stringify(clicked.labels));
  await sleep(1800);

  const after = await evaluate(`(() => {
    const image = document.querySelector('.proto-base-frame');
    const counter = document.querySelector('.pv-counter')?.textContent?.trim() ?? '';
    const names = [...document.querySelectorAll('.proto-base-frame')].map((el) => el.getAttribute('alt'));
    return { frame: image?.getAttribute('alt') ?? '', counter, names };
  })()`);
  console.log('PROTO_BRANCH_DEMO', JSON.stringify({ opened, before, clicked, after }));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

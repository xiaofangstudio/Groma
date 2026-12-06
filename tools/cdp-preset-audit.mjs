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

  const caret = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('桌面官网'));
    row?.querySelector('.layer-caret')?.click();
    return Boolean(row);
  })()`);
  await sleep(600);
  console.log('CARET', caret);
  const row = await evaluate(`(() => {
    const el = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('调色样张'));
    el?.click();
    return Boolean(el);
  })()`);
  await sleep(700);
  console.log('ROW', row);
  console.log('PRESET_BEFORE', JSON.stringify(await evaluate(`(() => {
    const box = document.querySelector('.image-adjust-presets');
    return box ? [...box.querySelectorAll('button')].map((b) => ({ text: b.textContent.trim(), on: b.classList.contains('is-on') })) : null;
  })()`)));
  const clicked = await evaluate(`(() => {
    const box = document.querySelector('.image-adjust-presets');
    const b = box ? [...box.querySelectorAll('button')].find((x) => x.textContent.trim() === '暖阳') : null;
    b?.click();
    return Boolean(b);
  })()`);
  await sleep(1400);
  await evaluate(`(() => { document.querySelector('.image-adjust-presets')?.scrollIntoView({ block: 'center' }); return true; })()`);
  await sleep(600);
  console.log('CLICK_WARM', clicked);
  console.log('PRESET_AFTER', JSON.stringify(await evaluate(`(() => {
    const box = document.querySelector('.image-adjust-presets');
    const rows = [...document.querySelectorAll('.image-adjust-row')].map((r) => r.innerText.replace(/\\n/g, ':'));
    return {
      buttons: box ? [...box.querySelectorAll('button')].map((b) => ({ text: b.textContent.trim(), on: b.classList.contains('is-on') })) : null,
      rows,
    };
  })()`)));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

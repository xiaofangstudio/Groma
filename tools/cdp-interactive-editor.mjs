import fs from 'node:fs';

const port = process.env.CDP_PORT || '9266';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = targets.find((t) => t.type === 'page' && /tauri|127\.0\.0\.1|localhost/.test(t.url)) ?? targets.find((t) => t.type === 'page');
  if (!page) throw new Error('没有 Groma 页面');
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
    msg.error ? slot.reject(new Error(msg.error.message)) : slot.resolve(msg.result);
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
  const shot = async (path) => {
    const result = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    fs.writeFileSync(path, Buffer.from(result.data, 'base64'));
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.bringToFront');
  for (let i = 0; i < 30; i += 1) {
    if (await evaluate(`document.querySelectorAll('.layer-row').length > 0`)) break;
    await sleep(400);
  }

  // 展开实例所在的画板，再按 node id 选中实例。
  await evaluate(`(() => {
    const row = document.querySelector('.layer-row[data-node-id="home"]');
    row?.querySelector('svg')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return Boolean(row);
  })()`);
  await sleep(600);

  const picked = await evaluate(`(() => {
    const row = document.querySelector('.layer-row[data-node-id="btn-inst"]');
    if (!row) return { ok: false, rows: [...document.querySelectorAll('.layer-row')].map((el) => el.textContent.trim()) };
    row.click();
    return { ok: true };
  })()`);
  await sleep(900);

  const inspector = await evaluate(`(() => {
    const section = [...document.querySelectorAll('.ins-section')].find((el) => el.textContent.includes('原型'));
    if (!section) return { found: false };
    const selects = [...section.querySelectorAll('select')].map((el) => ({ label: el.getAttribute('aria-label'), value: el.value, text: el.options[el.selectedIndex]?.textContent }));
    return { found: true, text: section.textContent.replace(/\\s+/g, ' ').slice(0, 300), selects };
  })()`);
  await shot('shots/interactive-inspector.png');
  const action = inspector.selects?.find((item) => item.label === '动作');
  const ok = picked.ok && inspector.found && action?.value === 'change-variant';
  console.log(JSON.stringify({ ok, picked, inspector }, null, 2));
  ws.close();
  if (!ok) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

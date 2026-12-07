const port = process.env.CDP_PORT || '9502';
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
    const root = document.querySelector('.layer-row[data-node-id="frame-fonts"]');
    root?.querySelector('.layer-caret')?.click();
    return Boolean(root);
  })()`);
  await sleep(400);
  const pickedText = await evaluate(`(() => {
    const row = document.querySelector('.layer-row[data-node-id="t-title"]');
    row?.click();
    return Boolean(row);
  })()`);
  await sleep(500);
  const button = await evaluate(`(() => {
    const b = document.querySelector('.text-fonts-open');
    b?.click();
    return Boolean(b);
  })()`);
  await sleep(900);

  const audit = await evaluate(`(() => {
    const rows = [...document.querySelectorAll('.fonts-row')].map((row) => ({
      name: row.querySelector('.fonts-name')?.textContent?.trim() ?? '',
      count: row.querySelector('.fonts-count')?.textContent?.trim() ?? '',
      missing: row.classList.contains('is-missing'),
      hasInput: Boolean(row.querySelector('.fonts-input')),
    }));
    return {
      subtitle: document.querySelector('.float-subtitle')?.textContent?.trim()
        ?? document.querySelector('.floating-subtitle')?.textContent?.trim() ?? '',
      rows,
      title: document.querySelector('.floating-title')?.textContent?.trim() ?? '',
    };
  })()`);
  console.log('FONTS_UI', JSON.stringify(audit));

  // 用第一行的替换框把缺失字体换成本机可用字体，验证一键替换生效
  const applied = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.fonts-row')].find((r) => r.classList.contains('is-missing'));
    if (!row) return { ok: false };
    const input = row.querySelector('.fonts-input');
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, 'Microsoft YaHei');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    row.querySelector('.fonts-apply')?.click();
    return { ok: true };
  })()`);
  await sleep(700);
  const after = await evaluate(`(() => ({
    rows: [...document.querySelectorAll('.fonts-row')].map((r) => ({
      name: r.querySelector('.fonts-name')?.textContent?.trim() ?? '',
      count: r.querySelector('.fonts-count')?.textContent?.trim() ?? '',
      missing: r.classList.contains('is-missing'),
    })),
    toast: document.querySelector('.toast')?.textContent?.trim() ?? '',
  }))()`);
  console.log('FONTS_APPLY', applied.ok, JSON.stringify(after));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

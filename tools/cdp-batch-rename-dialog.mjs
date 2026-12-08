const port = process.env.CDP_PORT || '9508';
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

  const run = await evaluate(`(async () => {
    const chip = [...document.querySelectorAll('[class*="page"]')].filter((el) => el.textContent.trim().startsWith('实例页') && el.childElementCount <= 3);
    if (chip.length) chip.sort((a, b) => a.textContent.length - b.textContent.length)[0].click();
    await new Promise((r) => setTimeout(r, 900));

    const rows = [...document.querySelectorAll('.layer-row')];
    const first = rows.find((r) => r.textContent.includes('按钮 实例'));
    const second = rows.find((r) => r.textContent.includes('说明'));
    if (!first) return { ok: false, why: 'no rows', rows: rows.map((r) => r.textContent.trim().slice(0, 12)) };
    first.click();
    if (second) second.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
    await new Promise((r) => setTimeout(r, 700));

    window.dispatchEvent(new CustomEvent('groma:batch-rename'));
    await new Promise((r) => setTimeout(r, 700));
    const input = document.querySelector('.batch-rename-input');
    if (!input) return { ok: false, why: 'no dialog' };
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, '图层 #');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 600));
    const preview = [...document.querySelectorAll('.batch-rename-line')].map((line) => line.textContent.trim());
    const apply = document.querySelector('.batch-rename-apply');
    const label = apply?.textContent?.trim() ?? ''; const shots = document.querySelectorAll('.batch-rename-line').length;
    if (!apply) return { ok: false, why: 'no apply', preview };
    void 0;
    await new Promise((r) => setTimeout(r, 700));\n    return {
      ok: true,
      preview,
      label,
      toast: document.querySelector('.toast')?.textContent?.trim() ?? '',
      rows: [...document.querySelectorAll('.layer-row')].map((r) => r.textContent.trim().slice(0, 12)),
    };
  })()`);
  console.log('BATCH', JSON.stringify(run));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });


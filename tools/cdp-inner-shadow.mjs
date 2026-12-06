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

  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('内阴影验收'));
    row?.querySelector('.layer-caret')?.click();
  })()`);
  await sleep(450);
  const selected = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('内阴影方块'));
    row?.querySelector('.layer-name')?.click();
    return Boolean(row);
  })()`);
  await sleep(500);
  console.log('SELECT', selected);
  console.log('EFFECT', JSON.stringify(await evaluate(`(() => {
    const sec = [...document.querySelectorAll('.ins-section')].find((s) => s.querySelector('h3')?.textContent?.trim() === '效果');
    return sec ? sec.textContent.replace(/\\s+/g, ' ').slice(0, 200) : null;
  })()`)));

  const copy = await evaluate(`(() => {
    const label = [...document.querySelectorAll('.scrub-field .field-label')].find((el) => el.textContent.trim() === 'X');
    if (!label) return false;
    label.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 20 }));
    return true;
  })()`);
  await sleep(450);
  console.log('COPY', copy, JSON.stringify(await evaluate(`document.querySelector('.toast')?.textContent ?? ''`)));

  await evaluate(`[...document.querySelectorAll('.export-btn')].find((b) => b.title.includes('导出 PNG'))?.click()`);
  await sleep(650);
  console.log('MODAL', await evaluate(`Boolean(document.querySelector('.export-body'))`));
  const picked = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('.export-body .export-seg-btn')].find((b) => b.textContent.trim() === 'SVG');
    btn?.click();
    return Boolean(btn);
  })()`);
  await sleep(450);
  await evaluate(`document.querySelector('.modal-actions .btn-primary')?.click()`);
  await sleep(2600);
  console.log('EXPORT', picked, JSON.stringify(await evaluate(`(() => ({
    toast: document.querySelector('.toast')?.textContent ?? '',
    path: document.querySelector('.toast-path')?.textContent ?? '',
    error: document.querySelector('.export-error')?.textContent ?? '',
  }))()`)));
  await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));`);
  await sleep(350);
  const reselect = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('内阴影方块'));
    row?.querySelector('.layer-name')?.click();
    return Boolean(row);
  })()`);
  await sleep(450);
  await evaluate(`(() => {
    const label = [...document.querySelectorAll('.scrub-field .field-label')].find((el) => el.textContent.trim() === 'X');
    label?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 20 }));
  })()`);
  await sleep(450);
  console.log('RESELECT', reselect, JSON.stringify(await evaluate(`document.querySelector('.toast')?.textContent ?? ''`)));
  await evaluate(`(() => {
    const sec = [...document.querySelectorAll('.ins-section')].find((s) => s.querySelector('h3')?.textContent?.trim() === '效果');
    sec?.scrollIntoView({ block: 'center' });
  })()`);
  await sleep(400);
  console.log('STATE', JSON.stringify(await evaluate(`(() => ({
    selected: document.querySelector('.inspector-sel')?.textContent?.trim() ?? null,
    effect: [...document.querySelectorAll('.ins-section')].find((s) => s.textContent.includes('内阴影'))?.textContent?.replace(/\\s+/g, ' ').slice(0, 100) ?? null,
  }))()`)));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

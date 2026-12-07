const port = process.env.CDP_PORT || '9498';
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

  const picked = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent?.trim() === '响应式落地页');
    if (!row) return { ok: false };
    row.click();
    return { ok: true };
  })()`);
  if (!picked.ok) throw new Error('没找到响应式画板');
  await sleep(500);

  const open = async () => {
    const opened = await evaluate(`(() => {
      const btn = [...document.querySelectorAll('button')].find((el) => el.textContent.trim() === '预览宽高');
      if (!btn) return { ok: false };
      btn.click();
      return { ok: true };
    })()`);
    if (!opened.ok) throw new Error('没有预览宽高按钮');
    await sleep(2600);
  };

  await open();

  const filled = await evaluate(`(() => {
    const setV = (el, v) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const w = document.querySelector('input[aria-label="自定义预览宽度"]');
    const h = document.querySelector('input[aria-label="自定义预览高度"]');
    if (!w || !h) return { ok: false };
    setV(w, '620');
    setV(h, '920');
    return { ok: true };
  })()`);
  if (!filled.ok) throw new Error('没有自定义尺寸输入框');
  await sleep(300);

  const added = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('.responsive-custom button')].find((el) => el.textContent.trim() === '加一档');
    if (!btn || btn.disabled) return { ok: false };
    btn.click();
    return { ok: true };
  })()`);
  if (!added.ok) throw new Error('加一档不可用');
  await sleep(2400);

  const stored = await evaluate(`(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('groma.responsive.custom.'));
    return { ok: !!key, key: key ?? '', value: key ? localStorage.getItem(key) : '' };
  })()`);

  const closed = await evaluate(`(() => {
    const btn = document.querySelector('.responsive-close');
    if (!btn) return false;
    btn.click();
    return true;
  })()`);
  if (!closed) throw new Error('没有关闭按钮');
  await sleep(500);
  await open();

  const audit = await evaluate(`(() => {
    const cards = [...document.querySelectorAll('.responsive-card')];
    const w = document.querySelector('input[aria-label="自定义预览宽度"]');
    const h = document.querySelector('input[aria-label="自定义预览高度"]');
    return {
      count: cards.length,
      heads: cards.map((el) => el.querySelector('.responsive-card-head')?.textContent?.trim() ?? ''),
      inputW: w?.value ?? '',
      inputH: h?.value ?? '',
      customOn: cards.some((el) => el.querySelector('.responsive-card-head')?.textContent?.includes('自定义')),
      imgs: cards.map((el) => el.querySelector('img')?.complete ?? false),
    };
  })()`);
  console.log('RESPONSIVE_PERSIST', JSON.stringify({ stored, audit }));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

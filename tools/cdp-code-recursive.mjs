const port = process.env.CDP_PORT || '9485';
const tabName = process.env.CODE_TAB || 'SwiftUI';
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
  const selected = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.textContent.includes('代码递归画板'));
    if (!row) return { ok: false, rows: [...document.querySelectorAll('.layer-row')].map((el) => el.textContent) };
    row.click();
    return { ok: true };
  })()`);
  if (!selected.ok) throw new Error('没找到代码递归画板图层: ' + JSON.stringify(selected.rows));
  await sleep(700);
  const section = await evaluate(`(() => {
    const sec = [...document.querySelectorAll('.ins-section')].find((s) => s.querySelector('.ins-title')?.textContent === '代码');
    if (!sec) return { ok: false };
    sec.scrollIntoView({ block: 'start' });
    const tab = [...sec.querySelectorAll('button')].find((b) => b.textContent.trim() === '${tabName}');
    if (tab) tab.click();
    return { ok: true, text: sec.querySelector('pre')?.textContent?.slice(0, 120) ?? '' };
  })()`);
  if (!section.ok) throw new Error('没有代码区块');
  await sleep(800);
  const audit = await evaluate(`(() => {
    const sec = [...document.querySelectorAll('.ins-section')].find((s) => s.querySelector('.ins-title')?.textContent === '代码');
    const preview = sec?.querySelector('.css-preview');
    return {
      active: sec?.querySelector('.code-tab.is-on')?.textContent,
      chars: preview?.textContent?.length ?? 0,
      hasRecursiveZStack: (preview?.textContent ?? '').includes('ZStack {'),
      hasChildText: (preview?.textContent ?? '').includes('组件结构直接对应代码'),
      scrollTop: sec?.getBoundingClientRect().top,
    };
  })()`);
  console.log('CODE_RECURSIVE', JSON.stringify(audit));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

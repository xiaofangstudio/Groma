const port = process.env.CDP_PORT || '9495';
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

  const expanded = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent?.trim() === '访客首页');
    if (!row) return { ok: false, rows: [...document.querySelectorAll('.layer-row')].map((el) => el.textContent.trim()) };
    row.querySelector('.layer-caret')?.click();
    return { ok: true };
  })()`);
  if (!expanded.ok) throw new Error('没找到访客首页: ' + JSON.stringify(expanded.rows));
  await sleep(500);

  const picked = await evaluate(`(() => {
    const row = document.querySelector('.layer-row[data-node-id="btn-open"]');
    if (!row) return { ok: false, rows: [...document.querySelectorAll('.layer-row')].map((el) => el.textContent.trim()) };
    row.click();
    return { ok: true };
  })()`);
  if (!picked.ok) throw new Error('没找到按钮图层: ' + JSON.stringify(picked.rows));
  await sleep(700);

  const scrolled = await evaluate(`(() => {
    const subtitle = [...document.querySelectorAll('.ins-subtitle')].find((el) => el.textContent.trim() === '条件');
    if (!subtitle) return { ok: false };
    subtitle.scrollIntoView({ block: 'start' });
    let scroller = subtitle.parentElement;
    while (scroller && scroller.scrollHeight <= scroller.clientHeight + 1) scroller = scroller.parentElement;
    if (scroller) scroller.scrollTop -= 20;
    return { ok: true };
  })()`);
  if (!scrolled.ok) throw new Error('没有条件区块');
  await sleep(500);

  const moved = await evaluate(`(() => {
    const btn = document.querySelector('button[aria-label="下移分支 1"]');
    if (!btn) return { ok: false, buttons: [...document.querySelectorAll('.proto-branch-move')].map((el) => el.getAttribute('aria-label')) };
    btn.click();
    return { ok: true };
  })()`);
  if (!moved.ok) throw new Error('没有下移按钮: ' + JSON.stringify(moved));
  await sleep(900);

  const audit = await evaluate(`(() => {
    const rows = [...document.querySelectorAll('.proto-branch')];
    return {
      heads: rows.map((row) => row.querySelector('.proto-branch-head')?.textContent?.replace(/\\s+/g, ' ').trim() ?? ''),
      targets: rows.map((row) => {
        const select = row.querySelector('select[aria-label$="跳转目标"]');
        return select?.selectedOptions?.[0]?.textContent?.trim() ?? '';
      }),
      moveDisabled: rows.map((row) => [...row.querySelectorAll('.proto-branch-move')].map((btn) => btn.disabled)),
    };
  })()`);
  console.log('PROTO_REORDER', JSON.stringify(audit));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

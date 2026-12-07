const port = process.env.CDP_PORT || '9488';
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

  const expanded = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.textContent.includes('访客首页'));
    if (!row) return { ok: false, rows: [...document.querySelectorAll('.layer-row')].map((el) => el.textContent) };
    const caret = row.querySelector('.layer-caret');
    if (caret) caret.click();
    return { ok: true };
  })()`);
  if (!expanded.ok) throw new Error('没找到访客首页图层: ' + JSON.stringify(expanded.rows));
  await sleep(500);

  const picked = await evaluate(`(() => {
    const rows = [...document.querySelectorAll('.layer-row')];
    const row = document.querySelector('.layer-row[data-node-id="btn-open"]');
    if (!row) return { ok: false, rows: rows.map((el) => el.textContent.trim()) };
    row.click();
    return { ok: true };
  })()`);
  if (!picked.ok) throw new Error('没找到打开会员内容按钮层: ' + JSON.stringify(picked.rows));
  await sleep(700);

  const scrolled = await evaluate(`(() => {
    const subtitle = [...document.querySelectorAll('.ins-subtitle')].find((el) => el.textContent.trim() === '条件');
    if (!subtitle) return { ok: false };
    subtitle.scrollIntoView({ block: 'start' });
    let scroller = subtitle.parentElement;
    while (scroller && scroller.scrollHeight <= scroller.clientHeight + 1) scroller = scroller.parentElement;
    if (scroller) scroller.scrollTop -= 16;
    return { ok: true };
  })()`);
  if (!scrolled.ok) throw new Error('没有条件区块');
  await sleep(700);

  const audit = await evaluate(`(() => {
    const subtitle = [...document.querySelectorAll('.ins-subtitle')].find((el) => el.textContent.trim() === '条件');
    const section = subtitle?.closest('.ins-section');
    const cards = section ? [...section.querySelectorAll('.proto-branch')] : [];
    const branches = cards.map((card) => {
      const selects = [...card.querySelectorAll('select')];
      return {
        selects: selects.map((select) => ({ label: select.getAttribute('aria-label'), value: select.value, text: select.selectedOptions[0]?.textContent?.trim() ?? '' })),
        values: [...card.querySelectorAll('input')].map((input) => ({ label: input.getAttribute('aria-label'), value: input.value })),
      };
    });
    return {
      sectionTop: section?.getBoundingClientRect().top,
      count: cards.length,
      branches,
      note: section?.querySelector('.ins-note')?.textContent ?? '',
    };
  })()`);
  console.log('PROTO_BRANCHES', JSON.stringify(audit));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

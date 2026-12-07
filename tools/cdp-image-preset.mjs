const port = process.env.CDP_PORT || '9487';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let seq = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
      errors.push((msg.params.args ?? []).map((arg) => arg.value ?? arg.description ?? '').join(' '));
    }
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
    const frame = [...document.querySelectorAll('.layer-row')].find((el) => el.textContent.includes('图片预设画板'));
    if (!frame) return { ok: false, rows: [...document.querySelectorAll('.layer-row')].map((el) => el.textContent) };
    frame.click();
    const caret = frame.querySelector('.layer-caret');
    if (caret && frame.getAttribute('aria-expanded') !== 'true') caret.click();
    return { ok: true };
  })()`);
  if (!expanded.ok) throw new Error('没找到图片预设画板: ' + JSON.stringify(expanded.rows));
  await sleep(500);

  const first = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.textContent.includes('暖调原图'));
    if (!row) return { ok: false, rows: [...document.querySelectorAll('.layer-row')].map((el) => el.textContent) };
    row.click();
    return { ok: true };
  })()`);
  if (!first.ok) throw new Error('没找到暖调原图: ' + JSON.stringify(first.rows));
  await sleep(500);

  const scrollAdjust = async () => {
    await evaluate(`(() => {
      const title = [...document.querySelectorAll('h3.ins-title')].find((el) => el.textContent.trim() === '图片调整');
      const section = title?.closest('.ins-section');
      if (section) section.style.scrollMarginTop = '16px';
      title?.scrollIntoView({ block: 'start' });
      let scroller = section?.parentElement;
      while (scroller && scroller.scrollHeight <= scroller.clientHeight + 1) scroller = scroller.parentElement;
      if (scroller) scroller.scrollTop -= 20;
    })()`);
    await sleep(350);
  };
  await scrollAdjust();

  const saveOpened = await evaluate(`(() => {
    const title = [...document.querySelectorAll('h3.ins-title')].find((el) => el.textContent.trim() === '图片调整');
    const section = title?.closest('.ins-section');
    const btn = section ? [...section.querySelectorAll('button')].find((b) => b.textContent.trim() === '存为预设') : null;
    if (!btn) return { ok: false, buttons: section ? [...section.querySelectorAll('button')].map((b) => b.textContent.trim()) : [] };
    btn.click();
    return { ok: true };
  })()`);
  if (!saveOpened.ok) throw new Error('没有存为预设按钮: ' + JSON.stringify(saveOpened.buttons));
  await sleep(250);

  await evaluate(`(() => { const input = document.querySelector('.image-adjust-name'); if (input) { input.focus(); input.select(); } })()`);
  await send('Input.insertText', { text: '暖调胶片' });
  await sleep(200);
  const saved = await evaluate(`(() => {
    const input = document.querySelector('.image-adjust-name');
    const row = input?.closest('.image-adjust-save-row');
    const btn = row ? [...row.querySelectorAll('button')].find((b) => b.textContent.trim() === '保存') : null;
    if (!btn) return { ok: false };
    btn.click();
    return { ok: true };
  })()`);
  if (!saved.ok) throw new Error('保存按钮不可用');
  await sleep(700);

  const target = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.textContent.includes('待应用图片'));
    if (!row) return { ok: false, rows: [...document.querySelectorAll('.layer-row')].map((el) => el.textContent) };
    row.click();
    return { ok: true };
  })()`);
  if (!target.ok) throw new Error('没找到待应用图片: ' + JSON.stringify(target.rows));
  await sleep(500);
  await scrollAdjust();

  const applied = await evaluate(`(() => {
    const chip = [...document.querySelectorAll('button.image-adjust-preset.custom')].find((b) => b.textContent.trim() === '暖调胶片');
    if (!chip) return { ok: false, chips: [...document.querySelectorAll('button.image-adjust-preset.custom')].map((b) => b.textContent.trim()) };
    chip.click();
    return { ok: true };
  })()`);
  if (!applied.ok) throw new Error('没有自定义预设芯片: ' + JSON.stringify(applied.chips));
  await sleep(900);
  await sleep(2200);

  const audit = await evaluate(`(() => {
    const title = [...document.querySelectorAll('h3.ins-title')].find((el) => el.textContent.trim() === '图片调整');
    const section = title?.closest('.ins-section');
    const chips = section ? [...section.querySelectorAll('button.image-adjust-preset.custom')].map((b) => b.textContent.trim()) : [];
    const sliders = section ? [...section.querySelectorAll('input[type=range]')] : [];
    const values = Object.fromEntries(sliders.map((input) => [input.getAttribute('aria-label'), input.value]));
    const saveNote = section?.querySelector('.image-adjust-save-note')?.textContent ?? '';
    const status = document.querySelector('.status-save')?.textContent ?? '';
    return { sectionTop: section?.getBoundingClientRect().top, chips, values, saveNote, status };
  })()`);
  console.log('IMAGE_PRESET', JSON.stringify({ ...audit, errors }));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

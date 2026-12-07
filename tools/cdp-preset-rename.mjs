const port = process.env.CDP_PORT || '9493';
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
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent?.trim() === '图片预设画板');
    if (!row) return { ok: false, rows: [...document.querySelectorAll('.layer-row')].map((el) => el.textContent.trim()) };
    row.querySelector('.layer-caret')?.click();
    return { ok: true };
  })()`);
  if (!expanded.ok) throw new Error('没找到图片预设画板: ' + JSON.stringify(expanded.rows));
  await sleep(500);

  const picked = await evaluate(`(() => {
    const row = document.querySelector('.layer-row[data-node-id="photo-target"]');
    if (!row) return { ok: false, rows: [...document.querySelectorAll('.layer-row')].map((el) => el.textContent.trim()) };
    row.click();
    return { ok: true };
  })()`);
  if (!picked.ok) throw new Error('没找到待应用图片: ' + JSON.stringify(picked.rows));
  await sleep(600);

  const scrolled = await evaluate(`(() => {
    const area = document.querySelector('.image-adjust');
    if (!area) return { ok: false };
    area.scrollIntoView({ block: 'center' });
    return { ok: true };
  })()`);
  if (!scrolled.ok) throw new Error('没有图片调整区');
  await sleep(500);

  const dbl = await evaluate(`(() => {
    const chip = [...document.querySelectorAll('.image-adjust-preset.custom')].find((el) => el.textContent.trim() === '暖调胶片');
    if (!chip) return { ok: false, chips: [...document.querySelectorAll('.image-adjust-preset.custom')].map((el) => el.textContent.trim()) };
    chip.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    return { ok: true };
  })()`);
  if (!dbl.ok) throw new Error('没找到自定义预设 chip: ' + JSON.stringify(dbl.chips));
  await sleep(500);

  const renamed = await evaluate(`(() => {
    const input = document.querySelector('input[aria-label="重命名图片预设"]');
    if (!input) return { ok: false };
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, '暖调胶片·改名');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const btn = [...document.querySelectorAll('.image-adjust-save-row button')].find((el) => el.textContent.trim() === '重命名');
    if (!btn) return { ok: false, buttons: [...document.querySelectorAll('.image-adjust-save-row button')].map((el) => el.textContent.trim()) };
    btn.click();
    return { ok: true };
  })()`);
  if (!renamed.ok) throw new Error('重命名输入或按钮缺失: ' + JSON.stringify(renamed));
  await sleep(900);

  const audit = await evaluate(`(() => {
    const area = document.querySelector('.image-adjust');
    area?.scrollIntoView({ block: 'center' });
    const text = document.body.textContent || '';
    const state = text.match(/已保存|保存失败/);
    return {
      chips: [...document.querySelectorAll('.image-adjust-preset.custom')].map((el) => el.textContent.trim()),
      count: document.querySelector('.image-adjust-save-note')?.textContent ?? '',
      saveState: state ? state[0] : '',
      sectionTop: area?.getBoundingClientRect().top,
    };
  })()`);
  console.log('PRESET_RENAME', JSON.stringify(audit));
  await sleep(700);
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

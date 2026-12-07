const port = process.env.CDP_PORT || '9496';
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
    if (!row) return { ok: false };
    row.querySelector('.layer-caret')?.click();
    return { ok: true };
  })()`);
  if (!expanded.ok) throw new Error('没找到图片预设画板');
  await sleep(400);

  const picked = await evaluate(`(() => {
    const row = document.querySelector('.layer-row[data-node-id="photo-target"]');
    if (!row) return { ok: false };
    row.click();
    return { ok: true };
  })()`);
  if (!picked.ok) throw new Error('没找到待应用图片');
  await sleep(600);

  const scrolled = await evaluate(`(() => {
    const area = document.querySelector('.image-adjust');
    if (!area) return { ok: false };
    area.scrollIntoView({ block: 'center' });
    return { ok: true };
  })()`);
  if (!scrolled.ok) throw new Error('没有图片调整区');
  await sleep(500);

  const before = await evaluate(`(() => [...document.querySelectorAll('.image-adjust-preset.custom')].map((el) => el.textContent.trim()))()`);
  const moved = await evaluate(`(() => {
    const chips = [...document.querySelectorAll('.custom-preset-chip')];
    const labels = chips.map((el) => el.querySelector('.image-adjust-preset.custom')?.textContent?.trim() ?? '');
    const index = labels.indexOf('暖调胶片·改名');
    if (index < 0) return { ok: false, labels };
    if (index === labels.length - 1) return { ok: true, already: true };
    const btn = chips[index].querySelector('button[aria-label="后移预设 暖调胶片·改名"]');
    if (!btn || btn.disabled) return { ok: false, disabled: true, labels };
    btn.click();
    return { ok: true, already: false };
  })()`);
  if (!moved.ok) throw new Error('后移按钮不可用: ' + JSON.stringify(moved));
  await sleep(900);

  await evaluate(`(() => {
    const chip = document.querySelector('.image-adjust-preset.custom');
    if (chip) chip.click();
    return !!chip;
  })()`);
  await sleep(900);

  const audit = await evaluate(`(() => {
    const chips = [...document.querySelectorAll('.custom-preset-chip')];
    return {
      chips: chips.map((el) => el.querySelector('.image-adjust-preset.custom')?.textContent?.trim() ?? ''),
      moves: chips.map((el) => [...el.querySelectorAll('.custom-preset-move')].map((btn) => btn.disabled)),
      head: document.querySelector('.image-adjust-head span')?.textContent?.trim() ?? '',
      saveState: (document.body.textContent || '').match(/已保存|保存失败/)?.[0] ?? '',
    };
  })()`);
  console.log('PRESET_SORT', JSON.stringify({ before, audit }));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

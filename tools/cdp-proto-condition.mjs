import fs from 'node:fs';

const port = process.env.CDP_PORT || '9485';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = targets.find((t) => t.type === 'page' && /tauri|127\.0\.0\.1|localhost/.test(t.url)) ?? targets.find((t) => t.type === 'page');
  if (!page) throw new Error('没有 Groma 页面');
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
    msg.error ? slot.reject(new Error(msg.error.message)) : slot.resolve(msg.result);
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
  const shot = async (path) => {
    const result = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    fs.writeFileSync(path, Buffer.from(result.data, 'base64'));
  };
  const frameName = () => evaluate(`document.querySelector('.proto-base-frame')?.alt ?? document.querySelector('.pv-inline-name')?.textContent.trim() ?? document.querySelector('.pv-flow-label')?.textContent.trim() ?? null`);

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.bringToFront');
  await sleep(1400);
  for (let i = 0; i < 30; i += 1) {
    if (await evaluate(`document.querySelectorAll('.layer-row').length > 0`)) break;
    await sleep(400);
  }

  await evaluate(`(() => {
    const rows = [...document.querySelectorAll('.layer-row')];
    const frameRow = rows.find((el) => el.textContent.includes('访客首页'));
    frameRow?.querySelector('.layer-caret')?.click();
    return true;
  })()`);
  await sleep(500);

  const selected = await evaluate(`(() => {
    const rows = [...document.querySelectorAll('.layer-row')];
    const row = rows.find((el) => el.querySelector('.layer-name')?.textContent.trim() === '打开会员内容')
      ?? rows.find((el) => el.textContent.trim().endsWith('打开会员内容'))
      ?? rows.find((el) => el.textContent.includes('打开会员内容'))
      ?? rows.find((el) => el.textContent.includes('访客首页'));
    if (!row) return { ok: false, rows: rows.map((el) => el.textContent.trim()).slice(0, 30) };
    row.click();
    return { ok: true };
  })()`);
  if (!selected.ok) throw new Error(`找不到打开会员内容图层：${JSON.stringify(selected.rows)}`);
  await sleep(700);

  const panel = await evaluate(`(() => {
    const text = document.querySelector('.right-panel')?.innerText ?? document.body.innerText;
    const label = [...document.querySelectorAll('.proto-target-row')].find((row) => row.textContent.includes('仅当'));
    const selects = [...document.querySelectorAll('.proto-select')];
    return {
      hasOnlyWhen: text.includes('仅当'),
      hasVariable: text.includes('成长值'),
      hasGreater: text.includes('大于'),
      hasBackHint: text.includes('不满足就跳到'),
      hasElse: text.includes('否则'),
      elseSelect: [...document.querySelectorAll('.proto-target-row')].find((row) => row.textContent.includes('否则'))?.querySelector('select')?.selectedOptions[0]?.textContent.trim() ?? null,
      conditionSelect: label?.querySelector('select')?.selectedOptions[0]?.textContent.trim() ?? null,
      allSelects: selects.map((el) => el.selectedOptions[0]?.textContent.trim()).filter(Boolean).slice(-4),
    };
  })()`);
  if (!panel.hasOnlyWhen || !panel.hasVariable || !panel.hasGreater || !panel.hasBackHint || !panel.hasElse || panel.elseSelect !== '条件未通过') {
    throw new Error(`条件面板没有渲染：${JSON.stringify(panel)}`);
  }
  await shot('shots/final-proto-condition.png');

  const opened = await evaluate(`(() => {
    const button = document.querySelector('.present-split > .export-btn');
    if (!button) return false;
    button.click();
    return true;
  })()`);
  if (!opened) throw new Error('找不到演示按钮');
  await sleep(1200);

  const initial = await frameName();
  if (initial !== '访客首页') throw new Error(`演示初始画板不对：${initial}`);
  const titles = await evaluate(`[...document.querySelectorAll('.proto-hotspot')].map((el) => el.title)`);

  const blockedClick = await evaluate(`(() => {
    const button = [...document.querySelectorAll('.proto-hotspot')].find((el) => (el.title || '').startsWith('跳转到 会员内容'));
    if (!button) return false;
    button.click();
    return true;
  })()`);
  await sleep(700);
  const afterBlocked = await frameName();
  if (!blockedClick || afterBlocked !== '条件未通过') throw new Error(`条件未拦截到否则分支：clicked=${blockedClick} frame=${afterBlocked}`);
  await shot('shots/final-proto-else.png');

  const restarted = await evaluate(`(() => {
    const button = [...document.querySelectorAll('button')].find((el) => (el.title || el.getAttribute('aria-label') || '').includes('回到流程起点'));
    if (!button) return { ok: false, titles: [...document.querySelectorAll('button')].map((el) => el.title).filter(Boolean).slice(-20) };
    button.click();
    return { ok: true };
  })()`);
  await sleep(700);
  const afterRestart = await frameName();
  if (!restarted.ok || afterRestart !== '访客首页') throw new Error(`重新开始失败：${JSON.stringify(restarted)} frame=${afterRestart}`);

  const upgradeClick = await evaluate(`(() => {
    const button = [...document.querySelectorAll('.proto-hotspot')].find((el) => (el.title || '').startsWith('设置变量'));
    if (!button) return false;
    button.click();
    return true;
  })()`);
  await sleep(700);
  const afterUpgrade = await frameName();
  const afterUpgradeSpots = await evaluate(`[...document.querySelectorAll('.proto-hotspot')].map((el) => ({ title: el.title, disabled: el.disabled }))`);
  await shot('shots/proto-condition-upgraded.png');
  if (!upgradeClick || afterUpgrade !== '访客首页') throw new Error(`设置变量异常：clicked=${upgradeClick} frame=${afterUpgrade}`);

  const passClick = await evaluate(`(() => {
    const button = [...document.querySelectorAll('.proto-hotspot')].find((el) => (el.title || '').startsWith('跳转到 会员内容'));
    if (!button) return false;
    button.click();
    return true;
  })()`);
  await sleep(1200);
  const afterPass = await frameName();
  if (!passClick || afterPass !== '会员内容') throw new Error(`条件通过后未跳转：clicked=${passClick} frame=${afterPass} spots=${JSON.stringify(afterUpgradeSpots)}`);
  await shot('shots/final-proto-condition-runtime.png');

  console.log('RESULT', JSON.stringify({ panel, initial, titles, afterBlocked, afterRestart, afterUpgrade, afterPass }));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

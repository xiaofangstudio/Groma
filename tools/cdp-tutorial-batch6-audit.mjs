import fs from 'node:fs';
import path from 'node:path';
import { homedir } from 'node:os';

const port = process.env.CDP_PORT || '9304';
const projectDir = path.join(homedir(), 'Documents', 'Groma', '第六批验收.groma');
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
  const shot = async (file) => {
    const result = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    fs.writeFileSync(file, Buffer.from(result.data, 'base64'));
  };
  const clickLayer = async (name) => {
    const clicked = await evaluate(`(() => {
      const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === ${JSON.stringify(name)});
      if (!row) return false;
      row.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      return true;
    })()`);
    if (!clicked) throw new Error(`点击图层失败：${name}`);
    await sleep(400);
  };
  const canvasHash = () => evaluate(`(() => {
    const el = document.querySelector('.canvas');
    if (!el) return null;
    const ctx = el.getContext('2d');
    const data = ctx.getImageData(0, 0, Math.min(el.width, 1800), Math.min(el.height, 1100)).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 97) sum = (sum * 31 + data[i] + data[i + 3] * 7) % 1000000007;
    return sum;
  })()`);
  const clickButton = async (selector, includes) => {
    const ok = await evaluate(`(() => {
      const btn = [...document.querySelectorAll(${JSON.stringify(selector)})].find((el) => el.textContent.includes(${JSON.stringify(includes)}));
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
    await sleep(400);
    return ok;
  };

  await send('Runtime.enable');
  await send('DOM.enable');
  await send('Page.enable');
  await send('Page.bringToFront');
  await sleep(1000);
  for (let i = 0; i < 30; i += 1) {
    if (await evaluate(`document.querySelectorAll('.layer-row').length > 0`)) break;
    await sleep(400);
  }
  await clickLayer('徽章');
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: '2', code: 'Digit2', shiftKey: true, bubbles: true }))`);
  await sleep(700);

  // 1. 本机库版本：v2 起步，发布新版本 → v3，历史 3 条。
  const startState = await evaluate(`document.querySelector('.component-publish-state')?.textContent.trim() ?? ''`);
  if (!startState.includes('v2')) throw new Error(`本机库起始版本应为 v2，实际 ${startState}`);
  const published = await clickButton('.link-btn', '发布新版本');
  if (!published) throw new Error('没有「发布新版本」按钮');
  await sleep(600);
  const afterPublish = await evaluate(`document.querySelector('.component-publish-state')?.textContent.trim() ?? ''`);
  if (!afterPublish.includes('v3')) throw new Error(`发布后应为 v3，实际 ${afterPublish}`);
  const toggled = await clickButton('.component-history-toggle', '历史');
  if (!toggled) throw new Error('没有历史开关');
  const history = await evaluate(`(() => {
    const rows = [...document.querySelectorAll('.component-history-row')];
    return {
      count: rows.length,
      versions: rows.map((row) => row.querySelector('.component-history-version')?.textContent.trim() ?? ''),
      summaries: rows.map((row) => row.querySelector('.component-history-summary')?.textContent.trim() ?? ''),
    };
  })()`);
  if (history.count !== 3) throw new Error(`历史应为 3 条，实际 ${JSON.stringify(history)}`);
  if (!history.summaries[0].includes('结构不变')) throw new Error(`v3 摘要应说明结构不变，实际 ${history.summaries[0]}`);
  await shot('shots/batch6-library-history.png');

  // 2. 回滚到 v1：画布变化、颜色回到蓝底、当前版本变成 v4。
  const beforeRollback = await canvasHash();
  const rolled = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.component-history-row')].find((el) => el.querySelector('.component-history-version')?.textContent.trim() === 'v1');
    const btn = row?.querySelector('.component-history-rollback');
    if (!btn) return false;
    btn.click();
    return true;
  })()`);
  if (!rolled) throw new Error('v1 没有回滚按钮');
  await sleep(700);
  const afterRollback = await canvasHash();
  if (beforeRollback === afterRollback) throw new Error('回滚后画布没有变化');
  const rollbackState = await evaluate(`document.querySelector('.component-publish-state')?.textContent.trim() ?? ''`);
  if (!rollbackState.includes('v4')) throw new Error(`回滚后当前版本应为 v4，实际 ${rollbackState}`);
  const rollbackSummary = await evaluate(`document.querySelector('.component-history-summary')?.textContent.trim() ?? ''`);
  if (!rollbackSummary.includes('回滚到 v1')) throw new Error(`回滚摘要不对：${rollbackSummary}`);
  await shot('shots/batch6-library-rollback.png');

  // 3. 变量导出：JSON + CSV 落到工程 exports。
  const varsOpen = await clickButton('.version-btn', '变量');
  if (!varsOpen) throw new Error('顶栏没有变量入口');
  await sleep(600);
  await clickButton('.variables-head-tools .variables-mini-btn', '导出 JSON');
  await sleep(900);
  const jsonNotice = await evaluate(`document.querySelector('.variables-notice')?.textContent.trim() ?? ''`);
  if (!jsonNotice.includes('已导出 JSON')) throw new Error(`JSON 导出提示不对：${jsonNotice}`);
  await clickButton('.variables-head-tools .variables-mini-btn', '导出 CSV');
  await sleep(900);
  const csvNotice = await evaluate(`document.querySelector('.variables-notice')?.textContent.trim() ?? ''`);
  if (!csvNotice.includes('已导出 CSV')) throw new Error(`CSV 导出提示不对：${csvNotice}`);
  await shot('shots/batch6-variables-export.png');

  const exportsDir = path.join(projectDir, 'exports');
  const jsonFile = fs.readdirSync(exportsDir).filter((name) => name.endsWith('.json')).sort().pop();
  const csvFile = fs.readdirSync(exportsDir).filter((name) => name.endsWith('.csv')).sort().pop();
  if (!jsonFile || !csvFile) throw new Error('exports 里没有 JSON/CSV');
  const json = JSON.parse(fs.readFileSync(path.join(exportsDir, jsonFile), 'utf8'));
  if (json.collections?.[0]?.name !== '主题' || json.collections[0].variables?.length !== 3) {
    throw new Error(`JSON 内容不对：${JSON.stringify(json).slice(0, 200)}`);
  }
  if (!String(json.collections[0].variables.find((item) => item.name === '强调色')?.alias ?? '').includes('主色')) {
    throw new Error('JSON 里强调色没有写入引用');
  }
  const csvText = fs.readFileSync(path.join(exportsDir, csvFile), 'utf8');
  if (!csvText.startsWith('集合,Mode,变量,类型,值,引用')) throw new Error('CSV 表头不对');

  // 4. 变量导入：把 CSV 里主色改成 #E24A4A，走文件输入框。
  const importPath = path.join(projectDir, '导入-主题.csv');
  fs.writeFileSync(importPath, [
    '集合,Mode,变量,类型,值,引用',
    '主题,Light,主色,颜色,#E24A4A,',
    '主题,Light,新描边,数值,6,',
  ].join('\r\n'), 'utf8');
  const nodeId = await (async () => {
    const doc = await send('DOM.getDocument', { depth: -1 });
    const query = await send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '.variables-file-input' });
    if (!query.nodeId) throw new Error('找不到变量文件输入框');
    await send('DOM.setFileInputFiles', { nodeId: query.nodeId, files: [importPath] });
    return query.nodeId;
  })();
  await sleep(300);
  await evaluate(`document.querySelector('.variables-file-input')?.dispatchEvent(new Event('change', { bubbles: true }))`);
  await sleep(800);
  const importNotice = await evaluate(`document.querySelector('.variables-notice')?.textContent.trim() ?? ''`);
  if (!importNotice.includes('已导入')) throw new Error(`导入提示不对：${importNotice}（node ${nodeId}）`);
  const themeRows = await evaluate(`[...document.querySelectorAll('.variables-row .variables-name')].map((el) => el.textContent.trim())`);
  if (!themeRows.includes('新描边')) throw new Error(`导入后没有新变量：${JSON.stringify(themeRows)}`);
  const brandHex = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.variables-row')].find((el) => el.querySelector('.variables-name')?.textContent.trim() === '主色');
    return row?.querySelector('.variables-color code')?.textContent.trim() ?? '';
  })()`);
  if (brandHex.toUpperCase() !== '#E24A4A') throw new Error(`导入后主色应为 #E24A4A，实际 ${brandHex}`);
  await shot('shots/batch6-variables-import.png');
  await evaluate(`document.querySelector('.dialog-close')?.click()`);
  await sleep(500);

  // 5. 命名版本：存一个版本 → 命名 → 左侧列表出现名字，labels.json 落盘。
  await clickButton('.version-btn', '版本');
  await sleep(700);
  await clickButton('.version-save', '存一个版本');
  for (let i = 0; i < 20; i += 1) {
    if (await evaluate(`document.querySelectorAll('.version-row').length > 0`)) break;
    await sleep(400);
  }
  await evaluate(`(() => {
    const input = document.querySelector('.version-label-input');
    if (!input) return false;
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, '上线前基线');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await clickButton('.version-label-row .variables-mini-btn', '保存名称');
  await sleep(800);
  const named = await evaluate(`[...document.querySelectorAll('.version-name')].map((el) => el.textContent.trim())`);
  if (!named.some((name) => name.includes('上线前基线'))) throw new Error(`列表没有命名版本：${JSON.stringify(named)}`);
  const labelsText = fs.existsSync(path.join(projectDir, 'snapshots', 'labels.json'))
    ? fs.readFileSync(path.join(projectDir, 'snapshots', 'labels.json'), 'utf8')
    : '';
  if (!labelsText.includes('上线前基线')) throw new Error('labels.json 没有写入版本名');
  await shot('shots/batch6-named-version.png');
  await evaluate(`document.querySelector('.dialog-close')?.click()`);

  console.log(JSON.stringify({
    ok: true,
    library: {
      start: startState,
      published: afterPublish,
      history: history.summaries,
      rollback: { state: rollbackState, summary: rollbackSummary, hashes: [beforeRollback, afterRollback] },
    },
    variables: {
      json: jsonFile,
      csv: csvFile,
      exportNotices: [jsonNotice.slice(0, 40), csvNotice.slice(0, 40)],
      import: importNotice.slice(0, 80),
      brand: brandHex,
      names: themeRows,
    },
    named: { rows: named, labels: labelsText.length },
  }));
  ws.close();
}

main().catch((error) => {
  console.log(JSON.stringify({ ok: false, error: String(error?.message ?? error) }));
  process.exit(1);
});

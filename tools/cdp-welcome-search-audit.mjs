import fs from 'node:fs';

const port = process.env.CDP_PORT || '9255';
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
  const state = () => evaluate(`(() => ({
    cards: document.querySelectorAll('.recent-card').length,
    names: [...document.querySelectorAll('.recent-card .recent-name')].map((el) => el.textContent.trim()),
    count: document.querySelector('.home-count')?.textContent.trim() ?? null,
    empty: document.querySelector('.shelf-empty strong')?.textContent.trim() ?? null,
    focused: document.activeElement?.className ?? null,
  }))()`);
  const setQuery = async (value) => evaluate(`(() => {
    const input = document.querySelector('.home-search input');
    if (!input) return false;
    input.focus();
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, ${JSON.stringify(value)});
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);

  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(900);
  const all = await state();
  if (all.cards < 3) throw new Error(`最近工程太少，无法测试搜索：${all.cards}`);
  if (!(await setQuery('布尔'))) throw new Error('找不到最近工程搜索框');
  await sleep(400);
  const filtered = await state();
  if (filtered.cards >= all.cards) throw new Error(`搜索没有过滤：${all.cards}→${filtered.cards}`);
  if (filtered.names.some((name) => !name.includes('布尔'))) throw new Error(`过滤结果含不匹配项：${filtered.names.join('/')}`);
  if (!filtered.count?.includes('/')) throw new Error(`搜索计数没有显示匹配数：${filtered.count}`);
  await shot('shots/welcome-search.png');

  await setQuery('不存在的工程xyz');
  await sleep(300);
  const empty = await state();
  if (empty.cards !== 0 || empty.empty !== '没有匹配的工程') throw new Error(`空搜索结果不对：${JSON.stringify(empty)}`);

  console.log('ALL', JSON.stringify(all));
  console.log('FILTERED', JSON.stringify(filtered));
  console.log('EMPTY', JSON.stringify(empty));
  ws.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

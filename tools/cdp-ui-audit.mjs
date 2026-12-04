import fs from 'node:fs';
import path from 'node:path';

const port = process.env.CDP_PORT || '9331';
const outDir = path.resolve('shots');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = targets.filter((t) => t.type === 'page').pop();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (!m.id) return;
  const s = pending.get(m.id);
  if (!s) return;
  pending.delete(m.id);
  m.error ? s.reject(new Error(m.error.message)) : s.resolve(m.result);
};
const send = (method, params = {}) => new Promise((res, rej) => {
  const id = ++seq;
  pending.set(id, { resolve: res, reject: rej });
  ws.send(JSON.stringify({ id, method, params }));
});
const ev = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result?.value;
};
const shot = async (name) => {
  const r = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  fs.writeFileSync(path.join(outDir, name), Buffer.from(r.data, 'base64'));
};
const click = async (selector, includes = '') => ev(`(() => {
  const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((n) => ${includes ? `(n.textContent || '').includes(${JSON.stringify(includes)})` : 'true'});
  if (!el) return false;
  el.click();
  return true;
})()`);
const esc = async () => {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(350);
};

await send('Runtime.enable');
await send('Page.enable');
await sleep(1000);
for (let i = 0; i < 30; i += 1) {
  if (await ev(`document.querySelectorAll('.layer-row').length >= 3`)) break;
  await sleep(300);
}

const report = {};

// 1. 快速操作
report.quick = await click('.quick-open-btn');
await sleep(500);
await shot('ui-quick.png');
await esc();

// 2. 变量弹窗
report.vars = await click('.version-btn', '变量');
await sleep(600);
await shot('ui-vars.png');
await esc();

// 3. 版本历史
report.versions = await click('.version-btn', '版本');
await sleep(700);
await shot('ui-versions.png');
await esc();

// 4. 导出弹窗
report.export = await click('.export-btn', '导出');
await sleep(700);
await shot('ui-export.png');
await esc();

// 5. 演示视图
report.present = await click('.export-btn', '演示');
await sleep(1200);
await shot('ui-present.png');
await esc();

// 6. 图层搜索
report.search = await click('.icon-btn[title^="搜索图层"]');
await sleep(400);
await shot('ui-search.png');
await esc();

// 7. 组件库
report.library = await click('.icon-btn[title^="组件库"]');
await sleep(500);
await shot('ui-library.png');
await esc();

// 8. 页面菜单
report.pageMenu = await click('.page-menu-btn');
await sleep(400);
await shot('ui-pagemenu.png');
await esc();

// 9. 收集疑似深色块（元素背景亮度 < 0.45 且面积 > 2000px²）
report.dark = await ev(`(() => {
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width * r.height < 2000) continue;
    const bg = getComputedStyle(el).backgroundColor;
    const m = bg.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/);
    if (!m) continue;
    const a = m[4] === undefined ? 1 : Number(m[4]);
    if (a < 0.6) continue;
    const lum = (0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3])) / 255;
    if (lum > 0.45) continue;
    out.push({ cls: (el.className || '').toString().slice(0, 40), bg, lum: Number(lum.toFixed(2)), w: Math.round(r.width), h: Math.round(r.height) });
  }
  return out.slice(0, 30);
})()`);

console.log(JSON.stringify(report));
ws.close();

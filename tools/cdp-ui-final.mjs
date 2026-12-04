import fs from 'node:fs';
import path from 'node:path';

const port = process.env.CDP_PORT || '9341';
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
const key = async (key, code, vk, modifiers = 0) => {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, modifiers });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers });
  await sleep(400);
};
const click = async (selector, includes = '') => ev(`(() => {
  const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((n) => ${includes ? `(n.textContent || '').includes(${JSON.stringify(includes)})` : 'true'});
  if (!el) return false;
  el.click();
  return true;
})()`);
const esc = async () => {
  await key('Escape', 'Escape', 27);
  await ev(`(() => {
    const b = document.querySelector('.modal-card .dialog-close');
    if (b) b.click();
    return true;
  })()`);
  await sleep(300);
};

await send('Runtime.enable');
await send('Page.enable');
await sleep(1000);
for (let i = 0; i < 30; i += 1) {
  if (await ev(`document.querySelectorAll('.layer-row').length >= 3`)) break;
  await sleep(300);
}

const report = {};
const darkScan = async () => ev(`(() => {
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width * r.height < 2500) continue;
    if (r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) continue;
    const cs = getComputedStyle(el);
    const m = cs.backgroundColor.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/);
    if (!m) continue;
    const a = m[4] === undefined ? 1 : Number(m[4]);
    if (a < 0.5) continue;
    const lum = (0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3])) / 255;
    if (lum > 0.42) continue;
    out.push({ cls: String(el.className).slice(0, 44), bg: cs.backgroundColor, lum: Number(lum.toFixed(2)) });
  }
  return out.slice(0, 12);
})()`);

await shot('h-base.png');
report.darkBase = await darkScan();

// 选中画板 -> 右栏设计面板
await click('.layer-row', '桌面官网');
await sleep(500);
await shot('h-right-frame.png');
report.darkFrame = await darkScan();

// 展开画板，选中文本层 -> 右栏文字面板
await ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((n) => n.textContent.includes('桌面官网'));
  const caret = row && row.querySelector('.layer-caret');
  if (caret) caret.click();
  return !!caret;
})()`);
await sleep(400);
report.textRow = await ev(`(() => {
  const rows = [...document.querySelectorAll('.layer-row')].map((n) => n.textContent.trim());
  return rows;
})()`);
await ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((n) => /文本|标题|Groma/.test(n.textContent));
  if (row) row.click();
  return !!row;
})()`);
await sleep(500);
await shot('h-right-text.png');

// 查找替换
await key('f', 'f', 70, 2 | 8);
await sleep(600);
report.find = await ev(`!!document.querySelector('.find-card')`);
await shot('h-find.png');
await esc();

// 变量
report.vars = await click('.version-btn', '变量');
await sleep(700);
await shot('h-vars.png');
await esc();

// 版本
report.versions = await click('.version-btn', '版本');
await sleep(800);
await shot('h-versions.png');
await esc();

// 导出
report.export = await click('.export-btn', '导出');
await sleep(800);
await shot('h-export.png');
await esc();

// 演示
report.present = await click('.export-btn', '演示');
await sleep(900);
await shot('h-present.png');
await esc();

// 快速操作
report.quick = await click('.quick-open-btn');
await sleep(600);
await shot('h-quick.png');
await esc();

// 组件库
report.library = await click('.icon-btn[title^="组件库"]');
await sleep(700);
await shot('h-library.png');
await esc();

// 页面菜单
report.pageMenu = await click('.page-menu-btn');
await sleep(500);
await shot('h-pagemenu.png');
report.rename = await click('.page-menu button', '重命名');
await sleep(700);
await shot('h-rename.png');
await esc();

// 重命名（列表内派发 F2）
await ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((n) => n.textContent.includes('桌面官网'));
  if (!row) return false;
  row.focus?.();
  row.dispatchEvent(new KeyboardEvent('keydown', { key: 'F2', code: 'F2', keyCode: 113, bubbles: true }));
  return true;
})()`);
await sleep(600);
report.renameF2 = await ev(`[...document.querySelectorAll('.modal-card')].map((c) => c.className)`);
await shot('h-rename-f2.png');
await esc();

// 溢出扫描：任何元素横向溢出其父容器
report.overflow = await ev(`(() => {
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const p = el.parentElement;
    if (!p) continue;
    const pr = p.getBoundingClientRect();
    if (pr.width === 0) continue;
    const cs = getComputedStyle(p);
    if (cs.overflowX !== 'visible' && cs.overflowX !== 'clip') continue;
    if (r.right > pr.right + 2 && r.width > 8) {
      out.push({ cls: String(el.className).slice(0, 40), over: Math.round(r.right - pr.right) });
    }
  }
  return out.slice(0, 15);
})()`);

await shot('h-base2.png');
report.darkEnd = await darkScan();
console.log(JSON.stringify(report));
ws.close();

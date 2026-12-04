import fs from 'node:fs';
import path from 'node:path';

const port = process.env.CDP_PORT || '9340';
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
const esc = async () => key('Escape', 'Escape', 27);

await send('Runtime.enable');
await send('Page.enable');
await sleep(1000);
for (let i = 0; i < 30; i += 1) {
  if (await ev(`document.querySelectorAll('.layer-row').length >= 3`)) break;
  await sleep(300);
}

const report = {};

// 导出弹窗
report.export = await click('.export-btn', '导出');
await sleep(700);
await shot('ui2-export.png');
await esc();

// 变量
report.vars = await click('.version-btn', '变量');
await sleep(700);
await shot('ui2-vars.png');
await esc();

// 版本
report.versions = await click('.version-btn', '版本');
await sleep(800);
await shot('ui2-versions.png');
await esc();

// 查找替换
await key('f', 'f', 70, 2 | 8);
await sleep(600);
report.find = await ev(`!!document.querySelector('.find-card, .modal-card')`);
await shot('ui2-find.png');
await esc();

// 选中图层并重命名
await click('.layer-row', '手机落地页');
await sleep(300);
await key('F2', 'F2', 113);
await sleep(500);
report.rename = await ev(`[...document.querySelectorAll('.modal-card')].map((c) => c.className)`);
await shot('ui2-rename.png');
await esc();

// 小地图放大截图（右下角裁切由外部处理，这里先全屏）
await shot('ui2-base.png');

report.dark = await ev(`(() => {
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width * r.height < 3000) continue;
    const cs = getComputedStyle(el);
    const m = cs.backgroundColor.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/);
    if (!m) continue;
    const a = m[4] === undefined ? 1 : Number(m[4]);
    if (a < 0.5) continue;
    const lum = (0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3])) / 255;
    if (lum > 0.42) continue;
    out.push({ cls: String(el.className).slice(0, 40), bg: cs.backgroundColor, lum: Number(lum.toFixed(2)) });
  }
  return out.slice(0, 20);
})()`);

console.log(JSON.stringify(report));
ws.close();

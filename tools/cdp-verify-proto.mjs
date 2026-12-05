import fs from 'node:fs';

const port = process.env.CDP_PORT || '9370';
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
  fs.writeFileSync(`shots/${name}`, Buffer.from(r.data, 'base64'));
};
await send('Runtime.enable');
await send('Page.enable');
await sleep(1200);
for (let i = 0; i < 40; i += 1) {
  if (await ev(`document.querySelectorAll('.layer-row').length >= 3`)) break;
  await sleep(300);
}
const report = {};

await ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '桌面官网');
  row?.querySelector('.layer-name')?.click();
})()`);
await sleep(500);

// 给画板挂一条「点击 → 手机落地页」的原型链接
report.link = await ev(`(() => {
  const selects = [...document.querySelectorAll('.inspector-scroll select')];
  const target = selects.find((s) => [...s.options].some((o) => o.textContent.includes('手机落地页')));
  if (!target) return { ok: false, options: selects.map((s) => s.options.length) };
  const opt = [...target.options].find((o) => o.textContent.includes('手机落地页'));
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
  setter.call(target, opt.value);
  target.dispatchEvent(new Event('change', { bubbles: true }));
  return { ok: true, value: opt.value, label: opt.textContent };
})()`);
await sleep(400);

// 进入演示
await ev(`(() => {
  const btn = [...document.querySelectorAll('.wide-action')].find((b) => (b.textContent ?? '').includes('演示'));
  btn?.click();
})()`);
await sleep(1400);
report.player = await ev(`(() => {
  const p = document.querySelector('.proto-hotspot') ?? document.querySelector('.pv-shell');
  return { has: !!p, cls: p?.className ?? null, hotspots: document.querySelectorAll('.proto-hotspot').length };
})()`);
await shot('r-proto-1.png');

// 点一下画板中部，应跳到手机落地页
report.afterClick = await ev(`(() => {
  const spot = document.querySelector('.proto-hotspot');
  if (!spot) return { clicked: false };
  spot.click();
  return { clicked: true, label: spot.getAttribute('aria-label') };
})()`);
await sleep(900);
await shot('r-proto-2.png');
report.stageLabel = await ev(`(() => document.body.innerText.split('\\n').filter((t) => t.includes('画板') || t.includes('演示')).slice(0, 6))()`);
console.log(JSON.stringify(report, null, 1));
ws.close();


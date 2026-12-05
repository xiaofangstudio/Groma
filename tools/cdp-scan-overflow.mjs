import fs from 'node:fs';

const port = process.env.CDP_PORT || '9388';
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
await send('Runtime.enable');
await sleep(1200);
for (let i = 0; i < 40; i += 1) {
  if (await ev(`document.querySelectorAll('.layer-row').length >= 1`)) break;
  await sleep(300);
}

const SCAN = `(() => {
  const out = { clipped: [], spill: [], dark: [] };
  const scope = document.querySelector('.inspector-scroll') ?? document.body;
  for (const el of scope.querySelectorAll('*')) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) continue;
    // 1) 文字被裁且没有省略号
    const hasText = (el.childElementCount === 0 && (el.textContent ?? '').trim().length > 1);
    if (hasText && el.scrollWidth > el.clientWidth + 2 && cs.overflow !== 'visible' && cs.textOverflow !== 'ellipsis') {
      out.clipped.push({ cls: el.className?.toString().slice(0, 34), t: el.textContent.trim().slice(0, 14), sw: el.scrollWidth, cw: el.clientWidth });
    }
    // 2) 元素右沿越出父内容区
    const p = el.parentElement;
    if (p && p !== scope && r.width > 0) {
      const pr = p.getBoundingClientRect();
      const pcs = getComputedStyle(p);
      if (pcs.overflowX !== 'visible' && r.right > pr.right + 1.5 && r.right - pr.right > 2) {
        out.spill.push({ cls: el.className?.toString().slice(0, 34), over: +(r.right - pr.right).toFixed(1), pcls: p.className?.toString().slice(0, 24) });
      }
    }
    // 3) 深色块
    const bg = cs.backgroundColor;
    const m = bg.match(/rgba?\\(([^)]+)\\)/);
    if (m && r.width * r.height > 2000) {
      const [rr, gg, bb, aa = '1'] = m[1].split(',').map((v) => parseFloat(v));
      if (parseFloat(aa) > 0.6) {
        const lum = (0.2126 * rr + 0.7152 * gg + 0.0722 * bb) / 255;
        if (lum < 0.45) out.dark.push({ cls: el.className?.toString().slice(0, 34), bg, area: Math.round(r.width * r.height) });
      }
    }
  }
  out.clipped = out.clipped.slice(0, 8);
  out.spill = out.spill.slice(0, 8);
  out.dark = out.dark.slice(0, 6);
  return out;
})()`;

const report = {};
const select = async (name) => {
  const ok = await ev(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === ${JSON.stringify(name)});
    if (!row) return false;
    row.querySelector('.layer-name')?.click();
    return true;
  })()`);
  await sleep(600);
  return ok;
};
await ev(`(() => {
  for (const name of ['电视开屏', '桌面官网', '手机落地页']) {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === name);
    const caret = row?.querySelector('.layer-caret');
    if (caret && row?.getAttribute('aria-expanded') !== 'true') caret.click();
  }
})()`);
await sleep(500);
for (const name of ['桌面官网', '主图', '副标题', '按钮']) {
  const ok = await select(name);
  if (!ok) continue;
  for (const at of [0, 300, 700]) {
    await ev(`(() => { const el = document.querySelector('.inspector-scroll'); if (el) el.scrollTop = ${at}; })()`);
    await sleep(250);
    report[`${name}@${at}`] = await ev(SCAN);
  }
}
console.log(JSON.stringify(report, null, 1));
ws.close();

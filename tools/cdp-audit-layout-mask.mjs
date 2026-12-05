import fs from 'node:fs';

const port = process.env.CDP_PORT || '9391';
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
const pickLayer = (name) => ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === ${JSON.stringify(name)});
  row?.querySelector('.layer-name')?.click();
  return !!row;
})()`);
const auditSection = (keyword) => ev(`(() => {
  const secs = [...document.querySelectorAll('.ins-section')];
  const sec = secs.find((s) => new RegExp(${JSON.stringify(keyword)}).test(s.querySelector('.ins-title')?.textContent ?? ''));
  if (!sec) return { found: false };
  sec.scrollIntoView({ block: 'center' });
  const sr = sec.getBoundingClientRect();
  const bad = [];
  for (const el of sec.querySelectorAll('*')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const cs = getComputedStyle(el);
    if (r.right > sr.right + 0.6 || r.left < sr.left - 0.6) {
      const p = el.parentElement;
      const pcs = p ? getComputedStyle(p) : null;
      if (!pcs || pcs.overflowX !== 'visible') bad.push({ cls: el.className?.toString().slice(0, 40), l: +r.left.toFixed(1), r: +r.right.toFixed(1) });
    }
    if (el.children.length === 0 && el.textContent.trim() && el.scrollWidth > el.clientWidth + 1 && cs.textOverflow !== 'ellipsis' && cs.overflow === 'visible' && el.scrollWidth > el.clientWidth + 1 && cs.whiteSpace !== 'nowrap') {
      bad.push({ clippedText: el.textContent.trim().slice(0, 16), sw: el.scrollWidth, cw: el.clientWidth });
    }
    if (cs.whiteSpace === 'nowrap' && el.children.length === 0 && el.scrollWidth > el.clientWidth + 1) bad.push({ nowrapCut: el.textContent.trim().slice(0, 16) });
  }
  return {
    found: true,
    title: sec.querySelector('.ins-title')?.textContent,
    box: [Math.round(sr.width), Math.round(sr.height)],
    text: sec.innerText.replace(/\\n+/g, ' | ').slice(0, 220),
    bad,
  };
})()`);
await send('Runtime.enable');
await send('Page.enable');
await sleep(1200);
for (let i = 0; i < 40; i += 1) {
  if (await ev(`document.querySelectorAll('.layer-row').length >= 1`)) break;
  await sleep(300);
}
await ev(`(() => {
  for (const name of ['电视开屏', '桌面官网', '手机落地页']) {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === name);
    row?.querySelector('.layer-caret')?.click();
  }
})()`);
await sleep(500);
const out = {};
out.selectedFrame = await pickLayer('桌面官网');
await sleep(700);
out.layoutOff = await auditSection('自动布局');
await sleep(300);
await shot('aa-layout-off.png');
out.turnedOn = await ev(`(() => {
  const secs = [...document.querySelectorAll('.ins-section')];
  const sec = secs.find((s) => /自动布局/.test(s.querySelector('.ins-title')?.textContent ?? ''));
  const btn = [...sec.querySelectorAll('button')].find((b) => /开启自动布局/.test(b.textContent ?? ''));
  if (!btn) return false;
  btn.click();
  return true;
})()`);
await sleep(900);
out.layoutOn = await auditSection('自动布局');
await sleep(300);
await shot('aa-layout-on.png');
out.selectedRect = await pickLayer('主图');
await sleep(700);
out.maskBefore = await auditSection('蒙版');
out.maskOn = await ev(`(() => {
  const secs = [...document.querySelectorAll('.ins-section')];
  const sec = secs.find((s) => /蒙版/.test(s.querySelector('.ins-title')?.textContent ?? ''));
  const btn = sec && [...sec.querySelectorAll('button')].find((b) => /用作蒙版|取消蒙版/.test(b.textContent ?? ''));
  if (!btn) return null;
  const before = btn.textContent.trim();
  btn.click();
  return before;
})()`);
await sleep(900);
out.maskAfter = await auditSection('蒙版');
await sleep(300);
await shot('aa-mask-on.png');
console.log(JSON.stringify(out, null, 1));
ws.close();

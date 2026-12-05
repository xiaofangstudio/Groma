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
await send('Runtime.enable');
await sleep(1000);
for (let i = 0; i < 40; i += 1) {
  if (await ev(`document.querySelectorAll('.layer-row').length >= 1`)) break;
  await sleep(250);
}
await ev(`(() => {
  for (const name of ['电视开屏', '桌面官网', '手机落地页']) {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === name);
    row?.querySelector('.layer-caret')?.click();
  }
})()`);
await sleep(500);
const out = {};
out.selection = await ev(`(() => {
  const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === '按钮');
  row?.querySelector('.layer-name')?.click();
  return !!row;
})()`);
await sleep(600);
out.state = await ev(`(() => {
  const swatch = document.querySelector('.color-swatch');
  const rows = [...document.querySelectorAll('.fill-item, .fill-row, .paint-row, .fill-head')].map((el) => el.innerText.replace(/\\n/g, ' ').slice(0, 60));
  return {
    swatchTag: swatch?.tagName,
    swatchDisabled: swatch?.disabled,
    hexValue: document.querySelector('.hex-input')?.value,
    paintRows: rows,
    fillSection: (() => {
      const sec = [...document.querySelectorAll('.ins-section')].find((s) => /填充/.test(s.querySelector('.ins-title')?.textContent ?? ''));
      return sec?.innerText.replace(/\\n+/g, ' | ').slice(0, 200);
    })(),
  };
})()`);
// 用原有 hex 输入路径改色，看是否落到节点
out.typed = await ev(`(() => {
  const input = document.querySelector('.hex-input');
  if (!input) return false;
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, '#123456');
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.blur();
  return true;
})()`);
await sleep(800);
out.afterType = await ev(`(() => ({
  hexValue: document.querySelector('.hex-input')?.value,
  fillSection: (() => {
    const sec = [...document.querySelectorAll('.ins-section')].find((s) => /填充/.test(s.querySelector('.ins-title')?.textContent ?? ''));
    return sec?.innerText.replace(/\\n+/g, ' | ').slice(0, 200);
  })(),
}))()`);
console.log(JSON.stringify(out, null, 1));
ws.close();

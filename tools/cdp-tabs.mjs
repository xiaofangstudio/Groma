import fs from 'node:fs';

const port = process.env.CDP_PORT || '9362';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = targets.filter((t) => t.type === 'page').pop();
if (!page) throw new Error('no page target');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0;
const pending = new Map();
ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  if (!message.id) return;
  const entry = pending.get(message.id);
  if (!entry) return;
  pending.delete(message.id);
  message.error ? entry.reject(new Error(message.error.message)) : entry.resolve(message.result);
};
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++seq;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});
const ev = async (expression) => {
  const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result?.value;
};
const shot = async (name) => {
  const result = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  fs.writeFileSync(`shots/${name}`, Buffer.from(result.data, 'base64'));
};

await send('Runtime.enable');
await send('Page.enable');
await sleep(800);

const tabs = ['设计', '组件', '原型', '样式', '变量', '交付'];
const report = [];
for (const label of tabs) {
  const clicked = await ev(`(() => {
    const button = [...document.querySelectorAll('.inspector-tab')].find((item) => item.title.startsWith(${JSON.stringify(label)}));
    if (!button) return false;
    button.click();
    return true;
  })()`);
  await sleep(450);
  const state = await ev(`(() => {
    const active = document.querySelector('.inspector-tab.is-active');
    const current = document.querySelector('.panel-tab-label')?.textContent?.trim();
    const sections = [...document.querySelectorAll('.inspector-scroll .ins-section')];
    return {
      activeTitle: active?.title ?? '',
      current: current ?? '',
      sections: sections.length,
      firstText: sections[0]?.querySelector('.ins-title')?.textContent?.trim() ?? '',
      bodyText: document.querySelector('.inspector-scroll')?.innerText?.slice(0, 220) ?? '',
    };
  })()`);
  report.push({ label, clicked, ...state });
  await shot(`tabs-${tabs.indexOf(label) + 1}-${label}.png`);
}
console.log(JSON.stringify(report, null, 2));
ws.close();

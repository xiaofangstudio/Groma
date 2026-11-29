const port = process.env.CDP_PORT || '9264';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = targets.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (!m.id) return; const p = pending.get(m.id); if (!p) return; pending.delete(m.id); m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result); };
const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
const evalv = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
const clickLayer = async (name) => evalv(`(() => { const row=[...document.querySelectorAll('.layer-row')].find((el)=>el.querySelector('.layer-name')?.textContent.trim()===${JSON.stringify(name)}); if(!row)return false; row.querySelector('.layer-name')?.click(); return true; })()`);
const expand = async (name) => evalv(`(() => { const row=[...document.querySelectorAll('.layer-row')].find((el)=>el.querySelector('.layer-name')?.textContent.trim()===${JSON.stringify(name)}); const c=row?.querySelector('.layer-caret'); if(!c)return false; c.click(); return true; })()`);
await send('Runtime.enable'); await sleep(1000);
for (let i=0;i<20;i++) { if (await evalv(`document.querySelectorAll('.layer-row').length`)) break; await sleep(300); }
await expand('教程能力验收 2'); await sleep(300);
await expand('组件属性'); await sleep(300);
await expand('Button / Save'); await sleep(300);
for (const name of ['图标', 'Button / Save 实例']) {
  await clickLayer(name); await sleep(500);
  const info = await evalv(`(() => ({
    selected: [...document.querySelectorAll('.layer-row.is-selected .layer-name')].map((el)=>el.textContent.trim()),
    section: document.querySelector('.component-property-section')?.innerText ?? null,
    titles: [...document.querySelectorAll('.ins-title')].map((el)=>el.textContent.trim()),
  }))()`);
  console.log(name, JSON.stringify(info));
}
ws.close();

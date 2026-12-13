const port = process.env.CDP_PORT || '9518';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`, { signal: AbortSignal.timeout(5000) })).json();
  const page = targets.find((t) => t.type === 'page' && /tauri|127\.0\.0\.1|localhost/.test(t.url)) ?? targets.find((t) => t.type === 'page');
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
  await send('Runtime.enable');
  const evaluate = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    return res.result?.value;
  };
  console.log('diag:', await evaluate(`(() => { const all=[...document.querySelectorAll('.export-btn')]; return JSON.stringify(all.map(b=>({text:b.innerText,disabled:b.disabled,rect:b.getBoundingClientRect().toJSON()}))); })()`));
  console.log('open:', await evaluate(`(() => { const b=document.querySelector('.export-btn[title^="导出"]'); if(!b) return 'no-btn'; b.click(); return 'clicked'; })()`));
  await sleep(700);
  console.log('field:', await evaluate(`(() => { const f=document.querySelector('.export-name-input'); if(!f) return 'missing'; const r=f.getBoundingClientRect(); return JSON.stringify({ w: Math.round(r.width), h: Math.round(r.height), ph: f.placeholder }); })()`));
  await evaluate(`(() => { const f=document.querySelector('.export-name-input'); if(!f) return; const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; setter.call(f,'{page}-{name}@{scale}x'); f.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  await sleep(400);
  console.log('value:', await evaluate(`document.querySelector('.export-name-input')?.value ?? 'missing'`));
  ws.close();
}

main().catch((error) => { console.error(error); process.exit(1); });

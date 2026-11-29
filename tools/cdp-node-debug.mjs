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
await clickLayer('Button / Save 实例'); await sleep(500);
console.log('node', JSON.stringify(await evalv(`(() => {
  const el = document.querySelector('.inspector-sel');
  const key = Object.keys(el).find((k) => k.startsWith('__reactFiber'));
  let f = el?.[key];
  const found = [];
  const states = [];
  for (let i = 0; f && i < 20; i += 1, f = f.return) {
    const props = f.memoizedProps;
    if (props && props.node && typeof props.node === 'object' && props.node.id) {
      found.push({ id: props.node.id, componentOf: props.node.componentOf, props: props.node.componentProperties?.length ?? null });
    }
    let hook = f.memoizedState;
    for (let h = 0; hook && h < 12; h += 1, hook = hook.next) {
      const v = hook.memoizedState;
      if (v && typeof v === 'object' && v.doc?.nodes) {
        states.push({
          instanceOf: v.doc.nodes['button-instance']?.componentOf ?? null,
          masterId: v.doc.nodes['button-master']?.id ?? null,
          masterProps: v.doc.nodes['button-master']?.componentProperties?.length ?? null,
          byRef: v.doc.nodes[v.doc.nodes['button-instance']?.componentOf ?? '']?.componentProperties?.length ?? null,
        });
      }
    }
  }
  return { found, states: states.slice(0, 4), keys: Object.keys(el ?? {}).filter((k) => k.startsWith('__react')).slice(0,2) };
})()`)));
ws.close();

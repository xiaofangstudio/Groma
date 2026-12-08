const port = process.env.CDP_PORT || '9504';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = targets.find((t) => t.type === 'page');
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
    if (msg.error) slot.reject(new Error(msg.error.message)); else slot.resolve(msg.result);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    return res.result?.value;
  };
  await send('Runtime.enable');
  await sleep(3200);

  const start = await evaluate(`(() => ({
    rows: [...document.querySelectorAll('.layer-row')].map((r) => r.textContent.trim().slice(0, 16)),
    pages: [...document.querySelectorAll('.page-list, .pages-list')].map((p) => p.textContent.trim().slice(0, 40)),
  }))()`);
  console.log('START', JSON.stringify(start));

  // 工程会恢复上次停留的页面，先点回「实例页」
  const pageSwitch = await evaluate(`(() => {
    const cands = [...document.querySelectorAll('[class*="page"]')]
      .filter((el) => el.textContent.trim().startsWith('实例页') && el.childElementCount <= 3);
    if (cands.length === 0) return { ok: false, why: 'no page chip' };
    const target = cands.sort((a, b) => a.textContent.length - b.textContent.length)[0];
    target.click();
    return { ok: true, cls: target.className, text: target.textContent.trim().slice(0, 20) };
  })()`);
  console.log('PAGE', JSON.stringify(pageSwitch));
  await sleep(1200);

  const picked = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((r) => r.textContent.includes('按钮 实例'));
    if (!row) return { ok: false };
    row.click();
    return { ok: true };
  })()`);
  console.log('PICK', JSON.stringify(picked));
  await sleep(700);

  // 右键画布中心：命中居中的实例，打开右键菜单
  const menu = await evaluate(`(async () => {
    const canvas = document.querySelector('.canvas-host canvas');
    if (!canvas) return { ok: false, why: 'no canvas' };
    const box = canvas.getBoundingClientRect();
    canvas.dispatchEvent(new MouseEvent('contextmenu', {
      bubbles: true, cancelable: true, button: 2, buttons: 2,
      clientX: box.left + box.width / 2, clientY: box.top + box.height / 2,
    }));
    await new Promise((r) => setTimeout(r, 400));
    const items = [...document.querySelectorAll('.canvas-context-item')].map((b) => b.textContent.trim().slice(0, 16));
    const css = [...document.querySelectorAll('.canvas-context-item')].find((b) => b.textContent.includes('复制为 CSS'));
    const jump = [...document.querySelectorAll('.canvas-context-item')].find((b) => b.textContent.includes('跳到主组件'));
    return { ok: true, items, hasCss: Boolean(css), hasJump: Boolean(jump) };
  })()`);
  console.log('MENU', JSON.stringify(menu));

  const copied = await evaluate(`(async () => {
    const css = [...document.querySelectorAll('.canvas-context-item')].find((b) => b.textContent.includes('复制为 CSS'));
    if (!css) return { ok: false };
    css.click();
    await new Promise((r) => setTimeout(r, 600));
    let clip = '';
    try { clip = await navigator.clipboard.readText(); } catch (error) { clip = 'unavailable'; }
    return { ok: true, toast: document.querySelector('.toast')?.textContent?.trim() ?? '', clip: String(clip).slice(0, 130) };
  })()`);
  console.log('CSS', JSON.stringify(copied));
  await sleep(600);

  const jumped = await evaluate(`(async () => {
    const jump = [...document.querySelectorAll('.go-main-component')][0];
    if (!jump) return { ok: false };
    jump.click();
    await new Promise((r) => setTimeout(r, 1400));
    return { ok: true, toast: document.querySelector('.toast')?.textContent?.trim() ?? '', rightTitle: document.querySelector('.ins-title')?.textContent?.trim() ?? '' };
  })()`);
  console.log('JUMP', JSON.stringify(jumped));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

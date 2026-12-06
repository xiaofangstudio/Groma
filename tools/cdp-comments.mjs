const port = process.env.CDP_PORT || '9485';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = targets.find((t) => t.type === 'page');
  if (!page) throw new Error('没有页面目标');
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
  const clickAt = async (x, y) => {
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  };
  await send('Runtime.enable');
  await sleep(2600);

  console.log('OPEN', await evaluate(`(() => {
    const button = [...document.querySelectorAll('.version-btn')].find((item) => item.textContent?.trim().startsWith('评论'));
    if (!button) return 'no-button';
    button.click();
    return button.textContent.trim();
  })()`));
  await sleep(500);
  console.log('DRAWER', await evaluate(`(() => ({
    open: !!document.querySelector('.comment-drawer'),
    pin: document.querySelectorAll('.comment-pin').length,
    items: document.querySelectorAll('.comment-item').length,
    status: document.querySelector('.comment-drawer-head span')?.textContent?.trim() ?? '',
  }))()`));

  console.log('PLACE', await evaluate(`(() => {
    const add = document.querySelector('.comment-add');
    if (!add) return 'no-add';
    add.scrollIntoView({ block: 'center' });
    add.click();
    const host = document.querySelector('.canvas-host')?.getBoundingClientRect();
    return host ? { x: host.left + host.width * 0.42, y: host.top + host.height * 0.72 } : null;
  })()`));
  await sleep(350);
  const point = await evaluate(`(() => {
    const host = document.querySelector('.canvas-host')?.getBoundingClientRect();
    return host ? { x: host.left + host.width * 0.42, y: host.top + host.height * 0.72 } : null;
  })()`);
  await clickAt(point.x, point.y);
  await sleep(500);
  console.log('COMPOSE', await evaluate(`(() => ({
    open: !!document.querySelector('.comment-compose'),
    hint: document.querySelector('.comment-compose-head span')?.textContent?.trim() ?? '',
  }))()`));

  await evaluate(`document.querySelector('.comment-compose textarea')?.focus()`);
  await send('Input.insertText', { text: '这个空状态插画换成绿色版本，和左侧导航呼应。' });
  await sleep(250);
  console.log('PUBLISH', await evaluate(`(() => {
    const button = [...document.querySelectorAll('.comment-compose .comment-primary')][0];
    if (!button || button.disabled) return 'disabled';
    button.click();
    return 'clicked';
  })()`));
  await sleep(700);
  console.log('ADDED', await evaluate(`(() => ({
    pins: document.querySelectorAll('.comment-pin').length,
    status: document.querySelector('.comment-drawer-head span')?.textContent?.trim() ?? '',
    body: document.querySelector('.comment-thread .comment-message p')?.textContent?.trim() ?? '',
    linked: document.querySelector('.comment-node-link')?.textContent?.trim() ?? '',
  }))()`));

  await evaluate(`document.querySelector('.comment-reply-box')?.focus()`);
  await send('Input.insertText', { text: '好，我顺手把空状态的文案也改短。' });
  await sleep(200);
  console.log('REPLY', await evaluate(`(() => {
    const button = [...document.querySelectorAll('.comment-thread-actions .comment-primary')][0];
    if (!button || button.disabled) return 'disabled';
    button.click();
    return 'clicked';
  })()`));
  await sleep(700);
  await evaluate(`document.activeElement?.blur?.()`);
  console.log('DONE', await evaluate(`(() => ({
    replies: document.querySelectorAll('.comment-thread .comment-message.is-reply').length,
    pin: document.querySelectorAll('.comment-pin').length,
    items: document.querySelectorAll('.comment-item').length,
  }))()`));
  ws.close();
}
main().catch((error) => { console.error(error); process.exit(1); });

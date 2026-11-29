import fs from 'node:fs';

const port = process.env.CDP_PORT || '9253';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = targets.find((t) => t.type === 'page' && /tauri|127\.0\.0\.1|localhost/.test(t.url)) ?? targets.find((t) => t.type === 'page');
  if (!page) throw new Error('没有 Groma 页面');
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
  const evaluate = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    return res.result?.value;
  };
  const shot = async (path) => {
    const result = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    fs.writeFileSync(path, Buffer.from(result.data, 'base64'));
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(800);

  const selectLayer = async (name) => {
    let found = await evaluate(`(() => {
      const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === ${JSON.stringify(name)});
      row?.querySelector('.layer-name')?.click();
      return !!row;
    })()`);
    if (!found) {
      await evaluate(`(() => {
        for (const row of document.querySelectorAll('.layer-row')) {
          if (row.querySelector('.layer-name')?.textContent.trim() === '桌面 1440') {
            row.querySelector('.layer-caret')?.click();
            return true;
          }
        }
        return false;
      })()`);
      await sleep(250);
      found = await evaluate(`(() => {
        const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === ${JSON.stringify(name)});
        row?.querySelector('.layer-name')?.click();
        return !!row;
      })()`);
    }
    if (!found) throw new Error(`找不到图层 ${name}`);
    await sleep(300);
  };

  const cornerState = () => evaluate(`(() => {
    const section = document.querySelector('.corner-radius-section');
    const labels = section ? [...section.querySelectorAll('.field-label')].map((el) => el.textContent.trim()) : [];
    const type = document.querySelector('.inspector-sel .type-chip')?.textContent.trim() ?? null;
    return {
      type,
      visible: !!section,
      title: section?.querySelector('.ins-title')?.textContent.trim() ?? null,
      labels,
      unified: labels.includes('圆角'),
    };
  })()`);

  await selectLayer('桌面 1440');
  const frame = await cornerState();
  if (!frame.visible || !frame.unified) throw new Error(`画板缺少独立圆角段：${JSON.stringify(frame)}`);

  await selectLayer('paste-test.png');
  const image = await cornerState();
  if (!image.visible || !image.unified) throw new Error(`图片缺少独立圆角段：${JSON.stringify(image)}`);
  await shot('shots/radius-image-section.png');

  console.log('FRAME', JSON.stringify(frame));
  console.log('IMAGE', JSON.stringify(image));
  ws.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

import fs from 'node:fs';

const port = process.env.CDP_PORT || '9266';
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
  const clickLayer = async (name) => evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === ${JSON.stringify(name)});
    if (!row) return false;
    row.querySelector('.layer-name')?.click();
    return true;
  })()`);
  const expand = async (name) => evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === ${JSON.stringify(name)});
    const caret = row?.querySelector('.layer-caret');
    if (!caret) return false;
    caret.click();
    return true;
  })()`);
  const clickLayerStartsWith = async (text) => evaluate(`(() => {
    const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim().startsWith(${JSON.stringify(text)}));
    if (!row) return false;
    row.querySelector('.layer-name')?.click();
    return true;
  })()`);
  const scrollToTitle = async (title) => evaluate(`(() => {
    const el = [...document.querySelectorAll('.ins-title')].find((n) => n.textContent.trim() === ${JSON.stringify(title)});
    if (!el) return false;
    el.scrollIntoView({ block: 'center' });
    return true;
  })()`);
  const field = (label) => `([...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === ${JSON.stringify(label)})?.querySelector('.field-input')?.value ?? null)`;

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.bringToFront');
  await sleep(1100);
  for (let i = 0; i < 30; i += 1) {
    if (await evaluate(`document.querySelectorAll('.layer-row').length > 0`)) break;
    await sleep(400);
  }

  await expand('自动布局 / 忽略流');
  await sleep(250);
  if (!(await clickLayer('绝对定位徽标'))) throw new Error('找不到绝对定位徽标');
  await sleep(550);
  await scrollToTitle('布局尺寸');
  await sleep(350);
  const absState = await evaluate(`(() => ({
    selected: [...document.querySelectorAll('.layer-row.is-selected .layer-name')].map((el) => el.textContent.trim()),
    absolute: [...document.querySelectorAll('.auto-layout-check')]
      .find((el) => el.textContent.includes('忽略自动布局'))?.querySelector('input')?.checked ?? false,
    x: ${field('X')},
    y: ${field('Y')},
    w: ${field('W')},
    h: ${field('H')},
  }))()`);
  if (!absState.selected.includes('绝对定位徽标')) throw new Error(`徽标未选中：${JSON.stringify(absState)}`);
  if (absState.absolute !== true) throw new Error(`忽略自动布局未勾选：${JSON.stringify(absState)}`);
  if (absState.x !== '236' || absState.y !== '18') throw new Error(`绝对坐标被流式排版改写：${JSON.stringify(absState)}`);
  await shot('shots/tutorial3-absolute.png');

  await expand('文本 / 截断与换行');
  await sleep(300);
  if (!(await clickLayer('截断标题'))) throw new Error('找不到截断标题');
  await sleep(550);
  await scrollToTitle('文本');
  await sleep(350);
  const textState = await evaluate(`(() => {
    const wrapField = [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === '换行');
    return {
      selected: [...document.querySelectorAll('.layer-row.is-selected .layer-name')].map((el) => el.textContent.trim()),
      wrap: wrapField?.querySelector('select')?.value ?? null,
      truncate: [...document.querySelectorAll('.text-toggle.is-on')].map((el) => el.textContent.trim()),
      maxLines: ${field('最多行')},
    };
  })()`);
  if (!textState.selected.includes('截断标题')) throw new Error(`标题未选中：${JSON.stringify(textState)}`);
  if (textState.wrap !== 'balance') throw new Error(`换行策略不是 balance：${JSON.stringify(textState)}`);
  if (!textState.truncate.includes('截断文本')) throw new Error(`截断开关未开启：${JSON.stringify(textState)}`);
  if (textState.maxLines !== '2') throw new Error(`最大行数不是 2：${JSON.stringify(textState)}`);
  await shot('shots/tutorial3-text.png');

  await expand('文本面板全部选项');
  await sleep(300);
  if (!(await clickLayer('首行缩进 + 悬挂列表 + 段距'))) throw new Error('找不到悬挂列表样例');
  await sleep(550);
  await scrollToTitle('文本');
  await sleep(350);
  const typeIndent = await evaluate(`(() => {
    const toggles = [...document.querySelectorAll('.text-toggle.is-on')].map((el) => el.textContent.trim());
    const listField = [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === '列表间距');
    return { toggles, indent: ${field('首行缩进')}, listSpacing: listField?.querySelector('.field-input')?.value ?? null, spacing: ${field('段距')} };
  })()`);
  if (!typeIndent.toggles.includes('悬挂标点')) throw new Error(`悬挂标点未开启：${JSON.stringify(typeIndent)}`);
  if (!typeIndent.toggles.includes('悬挂列表')) throw new Error(`悬挂列表未开启：${JSON.stringify(typeIndent)}`);
  if (typeIndent.indent !== '24') throw new Error(`首行缩进不是 24：${JSON.stringify(typeIndent)}`);
  if (typeIndent.listSpacing !== '10') throw new Error(`列表间距不是 10：${JSON.stringify(typeIndent)}`);
  await evaluate(`(() => {
    const field = [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === '首行缩进');
    field?.scrollIntoView({ block: 'center' });
    return Boolean(field);
  })()`);
  await sleep(350);
  await shot('shots/tutorial3-type-indent.png');

  if (!(await clickLayer('标题 · 大写 + 下划线'))) throw new Error('找不到大写标题');
  await sleep(500);
  await scrollToTitle('文本');
  await sleep(300);
  const typeCase = await evaluate(`(() => {
    const caseField = [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === '大小写');
    return {
      letterCase: caseField?.querySelector('select')?.value ?? null,
      underline: [...document.querySelectorAll('.text-align-btn')].find((el) => el.getAttribute('title') === '下划线')?.getAttribute('aria-pressed') ?? null,
      justify: [...document.querySelectorAll('.text-align-btn')].find((el) => el.getAttribute('title') === '两端对齐')?.getAttribute('aria-pressed') ?? null,
    };
  })()`);
  if (typeCase.letterCase !== 'upper') throw new Error(`大小写不是全部大写：${JSON.stringify(typeCase)}`);
  if (typeCase.underline !== 'true') throw new Error(`下划线未激活：${JSON.stringify(typeCase)}`);
  await shot('shots/tutorial3-type-case.png');

  if (!(await clickLayer('两端对齐正文'))) throw new Error('找不到两端对齐正文');
  await sleep(500);
  const justifyState = await evaluate(`(() => ({
    justify: [...document.querySelectorAll('.text-align-btn')].find((el) => el.getAttribute('title') === '两端对齐')?.getAttribute('aria-pressed') ?? null,
  }))()`);
  if (justifyState.justify !== 'true') throw new Error(`两端对齐未激活：${JSON.stringify(justifyState)}`);

  if (!(await clickLayer('垂直居中 + 垂直裁剪'))) throw new Error('找不到垂直居中样例');
  await sleep(500);
  const verticalState = await evaluate(`(() => ({
    middle: [...document.querySelectorAll('.text-align-btn')].find((el) => el.getAttribute('title') === '垂直居中')?.getAttribute('aria-pressed') ?? null,
    trim: [...document.querySelectorAll('.text-toggle.is-on')].map((el) => el.textContent.trim()),
  }))()`);
  if (verticalState.middle !== 'true') throw new Error(`垂直居中未激活：${JSON.stringify(verticalState)}`);
  if (!verticalState.trim.includes('垂直裁剪')) throw new Error(`垂直裁剪未开启：${JSON.stringify(verticalState)}`);
  await shot('shots/tutorial3-type-vertical.png');

  if (!(await clickLayer('滚动原型 / Fixed & Sticky'))) throw new Error('找不到滚动原型画板');
  await sleep(500);
  await scrollToTitle('原型');
  await sleep(300);
  const scrollSettings = await evaluate(`(() => {
    const selectByLabel = (label) => {
      const field = [...document.querySelectorAll('.field')].find((el) => el.querySelector('.field-label')?.textContent.trim() === label);
      return field?.querySelector('select')?.value ?? null;
    };
    const position = document.querySelector('select[aria-label="滚动位置"]');
    return { overflow: selectByLabel('滚动'), position: position?.value ?? null };
  })()`);
  if (scrollSettings.overflow !== 'vertical') throw new Error(`滚动方向不是垂直：${JSON.stringify(scrollSettings)}`);
  await shot('shots/tutorial3-scroll-settings.png');

  await expand('滚动原型 / Fixed & Sticky');
  await sleep(260);
  if (!(await clickLayerStartsWith('Sticky'))) throw new Error('找不到 Sticky 层');
  await sleep(500);
  await scrollToTitle('原型');
  await sleep(300);
  const stickyState = await evaluate(`(() => {
    const position = document.querySelector('select[aria-label="滚动位置"]');
    return {
      selected: [...document.querySelectorAll('.layer-row.is-selected .layer-name')].map((el) => el.textContent.trim()),
      position: position?.value ?? null,
    };
  })()`);
  if (!stickyState.selected.some((name) => name.includes('Sticky'))) throw new Error(`Sticky 未选中：${JSON.stringify(stickyState)}`);
  if (stickyState.position !== 'sticky') throw new Error(`滚动位置不是吸顶：${JSON.stringify(stickyState)}`);
  await shot('shots/tutorial3-sticky-setting.png');

  if (!(await clickLayer('滚动原型 / Fixed & Sticky'))) throw new Error('找不到滚动原型画板');
  await sleep(450);
  const open = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find((el) => (el.getAttribute('title') || '').includes('演示原型'));
    if (!btn) return false;
    btn.click();
    return true;
  })()`);
  if (!open) throw new Error('找不到演示按钮');
  await sleep(900);
  const before = await evaluate(`(() => ({
    contentTop: document.querySelector('.proto-scroll-content')?.style.top ?? null,
    fixed: [...document.querySelectorAll('.proto-fixed-layer')].map((el) => ({ top: el.style.top, height: el.style.height })),
  }))()`);
  if (!before.fixed || before.fixed.length !== 2) throw new Error(`Fixed/Sticky 覆盖层数量不对：${JSON.stringify(before)}`);
  await shot('shots/tutorial3-scroll-before.png');

  await evaluate(`(() => {
    const frame = document.querySelector('.proto-frame');
    if (!frame) return false;
    frame.dispatchEvent(new WheelEvent('wheel', { deltaY: 700, bubbles: true, cancelable: true }));
    return true;
  })()`);
  await sleep(500);
  const after = await evaluate(`(() => ({
    contentTop: document.querySelector('.proto-scroll-content')?.style.top ?? null,
    fixed: [...document.querySelectorAll('.proto-fixed-layer')].map((el) => ({ top: parseFloat(el.style.top), height: el.style.height })),
    badge: document.querySelector('.proto-scroll-badge')?.textContent?.trim() ?? null,
  }))()`);
  if (!after.contentTop || !after.contentTop.includes('-40')) throw new Error(`滚轮未推进到 280：${JSON.stringify(after)}`);
  if (after.fixed[0]?.top !== 0) throw new Error(`Sticky 没吸顶：${JSON.stringify(after.fixed)}`);
  if (Math.abs(after.fixed[1]?.top - 88.57) > 0.1) throw new Error(`Fixed 底栏跟着滚了：${JSON.stringify(after.fixed)}`);
  await shot('shots/tutorial3-scroll-after.png');
  ws.close();
}

await main();

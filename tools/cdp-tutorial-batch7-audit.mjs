import fs from 'node:fs';
import path from 'node:path';
import { homedir } from 'node:os';

const port = process.env.CDP_PORT || '9316';
const projectDir = path.join(homedir(), 'Documents', 'Groma', '第七批验收.groma');
const exportsDir = path.join(projectDir, 'exports');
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
  const shot = async (file) => {
    const result = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    fs.writeFileSync(file, Buffer.from(result.data, 'base64'));
  };
  const clickLayer = async (name) => {
    const clicked = await evaluate(`(() => {
      const row = [...document.querySelectorAll('.layer-row')].find((el) => el.querySelector('.layer-name')?.textContent.trim() === ${JSON.stringify(name)});
      if (!row) return false;
      row.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      return true;
    })()`);
    if (!clicked) throw new Error(`点击图层失败：${name}`);
    await sleep(450);
  };
  const clickButton = async (selector, includes) => {
    const ok = await evaluate(`(() => {
      const btn = [...document.querySelectorAll(${JSON.stringify(selector)})].find((el) => el.textContent.includes(${JSON.stringify(includes)}));
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
    await sleep(450);
    return ok;
  };

  await send('Runtime.enable');
  await send('DOM.enable');
  await send('Page.enable');
  await send('Page.bringToFront');
  await sleep(1200);
  for (let i = 0; i < 40; i += 1) {
    if (await evaluate(`document.querySelectorAll('.layer-row').length >= 3`)) break;
    await sleep(400);
  }

  const openExport = async () => {
    const ok = await evaluate(`(() => {
      const btn = [...document.querySelectorAll('.export-btn')].find((el) => (el.title || '').includes('导出'));
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
    if (!ok) throw new Error('没有导出按钮');
    await sleep(700);
  };

  // 1. 手机画板：HTML + 手机边框。
  await clickLayer('手机落地页');
  await openExport();
  const chipCount = await evaluate(`document.querySelectorAll('.export-frame').length`);
  if (chipCount !== 8) throw new Error(`边框应有 8 个选项（含无边框），实际 ${chipCount}`);
  const recommended = await evaluate(`(() => {
    const chip = [...document.querySelectorAll('.export-frame')].find((el) => el.querySelector('.export-frame-badge'));
    return chip?.querySelector('.export-frame-name')?.textContent.trim() ?? '';
  })()`);
  if (recommended !== '手机') throw new Error(`390×844 应推荐手机，实际 ${recommended}`);
  await clickButton('.export-seg-btn', 'HTML');
  await sleep(300);
  const phoneChip = await evaluate(`(() => {
    const chip = [...document.querySelectorAll('.export-frame')].find((el) => el.querySelector('.export-frame-name')?.textContent.trim() === '手机');
    if (!chip) return false;
    chip.click();
    return true;
  })()`);
  if (!phoneChip) throw new Error('没有手机边框选项');
  await sleep(400);
  await shot(path.resolve(process.cwd(), 'shots', 'batch7-export-frames.png'));
  const summary = await evaluate(`document.querySelector('.export-summary')?.textContent.trim() ?? ''`);
  if (!summary.includes('手机边框')) throw new Error(`摘要没有写入手机边框：${summary}`);
  await shot('shots/batch7-export-frames.png');

  const before = new Set(fs.existsSync(exportsDir) ? fs.readdirSync(exportsDir) : []);
  await clickButton('.export-actions .btn-primary', '导出');
  await sleep(1600);
  const notice = await evaluate(`document.querySelector('.toast, .status-toast')?.textContent.trim() ?? ''`);
  const newFiles = fs.readdirSync(exportsDir).filter((name) => !before.has(name));
  const htmlFile = newFiles.find((name) => name.endsWith('.html'));
  if (!htmlFile) throw new Error(`没有导出 HTML：${newFiles.join(',')}`);
  const html = fs.readFileSync(path.join(exportsDir, htmlFile), 'utf8');
  if (!htmlFile.includes('手机边框')) throw new Error(`HTML 文件名应带手机边框：${htmlFile}`);
  for (const marker of ['data-frame="phone"', 'groma-device-frame', 'id="groma-toggle"', 'id="groma-fullscreen"', 'data-node="手机标题"', '真实设备']) {
    if (!html.includes(marker)) throw new Error(`HTML 缺少 ${marker}`);
  }
  if (!html.includes('left:3.6%;top:1.75%')) throw new Error('HTML 屏幕位置不对');

  // 2. 桌面官网：PNG + 笔记本边框（位图合成）。
  await evaluate(`document.querySelector('.dialog-close')?.click()`);
  await sleep(400);
  await clickLayer('桌面官网');
  await openExport();
  await sleep(600);
  await clickButton('.export-seg-btn', 'PNG');
  await sleep(300);
  await evaluate(`(() => {
    const chip = [...document.querySelectorAll('.export-frame')].find((el) => el.querySelector('.export-frame-name')?.textContent.trim() === '笔记本');
    chip?.click();
    return !!chip;
  })()`);
  await sleep(400);
  const wideRecommended = await evaluate(`(() => {
    const chip = [...document.querySelectorAll('.export-frame')].find((el) => el.querySelector('.export-frame-badge'));
    return chip?.querySelector('.export-frame-name')?.textContent.trim() ?? '';
  })()`);
  if (wideRecommended !== '笔记本') throw new Error(`1440×900 应推荐笔记本，实际 ${wideRecommended}`);
  const beforePng = new Set(fs.readdirSync(exportsDir));
  await clickButton('.export-actions .btn-primary', '导出');
  await sleep(2200);
  const pngFile = fs.readdirSync(exportsDir).filter((name) => !beforePng.has(name) && name.endsWith('.png'))[0];
  if (!pngFile) throw new Error('没有导出带边框 PNG');
  if (!pngFile.includes('笔记本边框')) throw new Error(`PNG 文件名应带笔记本边框：${pngFile}`);
  const png = fs.readFileSync(path.join(exportsDir, pngFile));
  const pngWidth = png.readUInt32BE(16);
  const pngHeight = png.readUInt32BE(20);
  if (pngWidth !== 1900) throw new Error(`笔记本边框位图宽度应为 1900，实际 ${pngWidth}`);
  if (pngHeight !== 1240) throw new Error(`笔记本边框位图高度应为 1240，实际 ${pngHeight}`);

  // 3. 电视画板：无边框 HTML 仍然输出整页（可嵌站）。
  await evaluate(`document.querySelector('.dialog-close')?.click()`);
  await sleep(400);
  await clickLayer('电视开屏');
  await openExport();
  await sleep(600);
  await clickButton('.export-seg-btn', 'HTML');
  await sleep(200);
  const tvRecommended = await evaluate(`(() => {
    const chip = [...document.querySelectorAll('.export-frame')].find((el) => el.querySelector('.export-frame-badge'));
    return chip?.querySelector('.export-frame-name')?.textContent.trim() ?? '';
  })()`);
  if (tvRecommended !== '电视') throw new Error(`1920×1080 应推荐电视，实际 ${tvRecommended}`);
  await evaluate(`(() => {
    const chip = [...document.querySelectorAll('.export-frame')].find((el) => el.querySelector('.export-frame-name')?.textContent.trim() === '电视');
    chip?.click();
    return !!chip;
  })()`);
  await sleep(300);
  const beforeTv = new Set(fs.readdirSync(exportsDir));
  await clickButton('.export-actions .btn-primary', '导出');
  await sleep(1500);
  const tvFile = fs.readdirSync(exportsDir).filter((name) => !beforeTv.has(name) && name.endsWith('.html'))[0];
  if (!tvFile || !tvFile.includes('电视边框')) throw new Error(`没有导出电视边框 HTML：${tvFile}`);
  const tvHtml = fs.readFileSync(path.join(exportsDir, tvFile), 'utf8');
  if (!tvHtml.includes('data-frame="tv"')) throw new Error('电视 HTML 缺少 tv 边框');

  // 导出后弹窗会关闭，重新打开再导无边框版本。
  await openExport();
  await clickButton('.export-seg-btn', 'HTML');
  await sleep(200);
  await evaluate(`(() => {
    const chip = [...document.querySelectorAll('.export-frame')].find((el) => el.querySelector('.export-frame-name')?.textContent.trim() === '无边框');
    chip?.click();
    return !!chip;
  })()`);
  await sleep(300);
  const beforePlain = new Set(fs.readdirSync(exportsDir));
  await clickButton('.export-actions .btn-primary', '导出');
  await sleep(1500);
  const plainFile = fs.readdirSync(exportsDir).filter((name) => !beforePlain.has(name) && name.endsWith('.html'))[0];
  if (!plainFile) throw new Error('没有导出无边框 HTML');
  const plain = fs.readFileSync(path.join(exportsDir, plainFile), 'utf8');
  if (plain.includes('groma-device-frame')) throw new Error('无边框 HTML 不应带设备壳');
  if (!plain.includes('<main class="groma-artboard"')) throw new Error('无边框 HTML 缺少整页画板');

  console.log(JSON.stringify({
    ok: true,
    frames: { chips: chipCount, recommendedPhone: recommended, recommendedWide: wideRecommended, recommendedTv: tvRecommended },
    html: { file: htmlFile, summary: summary.slice(0, 60), notice: String(notice).slice(0, 60), bytes: html.length },
    png: { file: pngFile, width: pngWidth, height: pngHeight, bytes: png.length },
    plain: { file: plainFile, bytes: plain.length },
    tv: { file: tvFile, bytes: tvHtml.length },
  }));
  ws.close();
}

main().catch((error) => {
  console.log(JSON.stringify({ ok: false, error: String(error?.message ?? error) }));
  process.exit(1);
});


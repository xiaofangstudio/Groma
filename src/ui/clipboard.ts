import { writeImage, writeText } from '@tauri-apps/plugin-clipboard-manager';
import { Image } from '@tauri-apps/api/image';

function inTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/** 让剪贴板操作有时间上限：权限被挂起时 Promise 可能一直悬着，界面会卡住没有反馈。 */
function raceTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('clipboard-timeout')), ms);
    work.then(
      (value) => { window.clearTimeout(timer); resolve(value); },
      (error) => { window.clearTimeout(timer); reject(error); },
    );
  });
}

/** 复制 PNG 图片：桌面端走 Tauri 剪贴板插件，浏览器里退回 ClipboardItem。 */
export async function copyPng(dataUrl: string): Promise<boolean> {
  if (inTauri()) {
    try {
      const res = await raceTimeout(fetch(dataUrl), 1500);
      const blob = await res.blob();
      // 不用 Image.fromBytes：它依赖 Rust 侧 PNG 解码 feature。这里先在 canvas 解成 RGBA 再交给剪贴板。
      const bitmap = await raceTimeout(createImageBitmap(blob), 1500);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return false;
      ctx.drawImage(bitmap, 0, 0);
      const rgba = new Uint8Array(ctx.getImageData(0, 0, bitmap.width, bitmap.height).data);
      const width = bitmap.width;
      const height = bitmap.height;
      bitmap.close();
      const image = await raceTimeout(Image.new(rgba, width, height), 1500);
      await raceTimeout(writeImage(image), 1800);
      return true;
    } catch {
      return false;
    }
  }
  try {
    const res = await raceTimeout(fetch(dataUrl), 1500);
    const blob = await res.blob();
    const ClipboardItemCtor = (window as unknown as { ClipboardItem?: typeof ClipboardItem }).ClipboardItem;
    if (!ClipboardItemCtor || !navigator.clipboard?.write) return false;
    await raceTimeout(navigator.clipboard.write([new ClipboardItemCtor({ 'image/png': blob })]), 1800);
    return true;
  } catch {
    return false;
  }
}

/** 复制文本：桌面端走 Tauri 剪贴板插件，浏览器里退回 Clipboard API / execCommand。 */
export async function copyText(text: string): Promise<boolean> {
  if (inTauri()) {
    try {
      await raceTimeout(writeText(text), 1500);
      return true;
    } catch {
      return false;
    }
  }
  try {
    await raceTimeout(navigator.clipboard.writeText(text), 1200);
    return true;
  } catch {
    // WebView / 非安全上下文可能拒绝或挂起 Clipboard API，继续走兜底。
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

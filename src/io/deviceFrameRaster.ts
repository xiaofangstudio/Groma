import type { GromaDoc } from '../core/types';
import { renderFrameJpg, renderFramePng, renderFrameWebp } from '../render/draw';
import { frameSpec, standaloneFrameSvg, type DeviceFrameId } from './deviceFrame';

export interface FramedImage {
  dataUrl: string;
  width: number;
  height: number;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('边框图片解码失败'));
    image.src = src;
  });
}

function roundedClip(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.lineTo(x + w - k, y);
  ctx.arcTo(x + w, y, x + w, y + k, k);
  ctx.lineTo(x + w, y + h - k);
  ctx.arcTo(x + w, y + h, x + w - k, y + h, k);
  ctx.lineTo(x + k, y + h);
  ctx.arcTo(x, y + h, x, y + h - k, k);
  ctx.lineTo(x, y + k);
  ctx.arcTo(x, y, x + k, y, k);
  ctx.closePath();
}

/**
 * 位图带边框：先把画板渲成位图，按 contain 摆进屏幕洞，再把矢量边框压在上面。
 * 屏幕洞是真透明，所以边框只是覆盖层，不会挡住内容。
 */
export async function renderFramedImage(
  doc: GromaDoc,
  frameId: string,
  device: Exclude<DeviceFrameId, 'none'>,
  scale: number,
  format: 'png' | 'jpg' | 'webp',
  quality = 0.92,
): Promise<FramedImage | null> {
  const spec = frameSpec(device);
  if (!spec) return null;
  const content =
    format === 'jpg'
      ? renderFrameJpg(doc, frameId, scale, false, quality)
      : format === 'webp'
        ? renderFrameWebp(doc, frameId, scale, false, quality)
        : renderFramePng(doc, frameId, scale, false);
  if (!content) return null;

  const width = spec.rasterWidth;
  const height = Math.round((width * spec.viewBox.h) / spec.viewBox.w);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  if (format === 'jpg' || format === 'webp') {
    ctx.fillStyle = '#F4F1E8';
    ctx.fillRect(0, 0, width, height);
  }

  const unit = width / spec.viewBox.w;
  const screen = {
    x: spec.screen.x * unit,
    y: spec.screen.y * unit,
    w: spec.screen.w * unit,
    h: spec.screen.h * unit,
    r: spec.screen.r * unit,
  };
  const [contentImage, frameImage] = await Promise.all([
    loadImage(content.dataUrl),
    loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(standaloneFrameSvg(spec, width))}`),
  ]);

  const k = Math.min(screen.w / contentImage.width, screen.h / contentImage.height);
  const drawW = contentImage.width * k;
  const drawH = contentImage.height * k;

  ctx.save();
  roundedClip(ctx, screen.x, screen.y, screen.w, screen.h, screen.r);
  ctx.clip();
  const darkScreen = device === 'laptop' || device === 'desktop' || device === 'tv';
  ctx.fillStyle = darkScreen ? '#0C0D10' : '#FFFFFF';
  ctx.fillRect(screen.x, screen.y, screen.w, screen.h);
  ctx.drawImage(contentImage, screen.x + (screen.w - drawW) / 2, screen.y + (screen.h - drawH) / 2, drawW, drawH);
  ctx.restore();

  ctx.drawImage(frameImage, 0, 0, width, height);

  return {
    dataUrl: canvas.toDataURL(format === 'jpg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png', format === 'png' ? 0.92 : quality),
    width,
    height,
  };
}

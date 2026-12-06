import { applyImageAdjustPixels, hasImageAdjust, imageAdjustOf, type ImageAdjust } from '../core/imageAdjust';

const cache = new Map<string, HTMLCanvasElement>();

/** 按资产 + 调整参数缓存整张调整后的位图；画布绘制与位图导出共用。 */
export function adjustedAssetImage(
  assetId: string,
  image: HTMLImageElement,
  adjust: ImageAdjust | undefined,
): CanvasImageSource {
  if (!hasImageAdjust(adjust)) return image;
  const value = imageAdjustOf(adjust);
  const key = `${assetId}:${image.naturalWidth}x${image.naturalHeight}:${JSON.stringify(value)}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, image.naturalWidth);
  canvas.height = Math.max(1, image.naturalHeight);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return image;
  ctx.drawImage(image, 0, 0);
  try {
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    applyImageAdjustPixels(pixels.data, value);
    ctx.putImageData(pixels, 0, 0);
  } catch {
    return image;
  }
  if (cache.size >= 12) cache.delete(cache.keys().next().value as string);
  cache.set(key, canvas);
  return canvas;
}

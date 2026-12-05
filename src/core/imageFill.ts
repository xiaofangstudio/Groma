export type ImageFillMode = 'fill' | 'fit' | 'tile';

/** 形状上的图片填充：cover/fit/tile + 焦点 (0–1)，独立于渐变 fills。 */
export interface ImageFill {
  assetId: string;
  mode: ImageFillMode;
  focusX: number;
  focusY: number;
  opacity: number;
  /** 平铺模式下单元相对原图的百分比，5–800，默认 100。 */
  tileScale?: number;
}

export const DEFAULT_IMAGE_FILL: Omit<ImageFill, 'assetId'> = {
  mode: 'fill',
  focusX: 0.5,
  focusY: 0.5,
  opacity: 1,
  tileScale: 100,
};

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function imageFillOf(node: { imageFill?: ImageFill }): ImageFill | undefined {
  return node.imageFill;
}

/** 平铺单元尺寸（未乘视口缩放）；tileScale 缺省按 100% 原图。 */
export function imageTileMetrics(
  imageW: number,
  imageH: number,
  fill: Pick<ImageFill, 'tileScale'>,
): { w: number; h: number } {
  const percent = Number.isFinite(fill.tileScale) ? (fill.tileScale as number) : 100;
  const scale = Math.max(5, Math.min(800, percent)) / 100;
  return { w: Math.max(1, imageW * scale), h: Math.max(1, imageH * scale) };
}

/**
 * 计算图片在形状框内的目标矩形。
 * fill = cover（铺满，溢出由形状裁剪），fit = contain（完整图，留空透明），
 * tile = 平铺（返回一个单元及偏移，由渲染层重复贴）。
 * focus 决定 cover 溢出时保留哪一块、fit 时的对齐位置，平铺时作为图案偏移。
 */
export function imageFillBox(
  imageW: number,
  imageH: number,
  boxW: number,
  boxH: number,
  fill: Pick<ImageFill, 'mode' | 'focusX' | 'focusY' | 'tileScale'>,
): { x: number; y: number; w: number; h: number } {
  const iw = Math.max(0.01, imageW);
  const ih = Math.max(0.01, imageH);
  const bw = Math.max(0.01, boxW);
  const bh = Math.max(0.01, boxH);
  const focusX = clamp01(fill.focusX);
  const focusY = clamp01(fill.focusY);
  if (fill.mode === 'tile') {
    const tile = imageTileMetrics(iw, ih, fill);
    const x = -tile.w * focusX;
    const y = -tile.h * focusY;
    return { x: x === 0 ? 0 : x, y: y === 0 ? 0 : y, w: tile.w, h: tile.h };
  }
  const scale = fill.mode === 'fit' ? Math.min(bw / iw, bh / ih) : Math.max(bw / iw, bh / ih);
  const w = iw * scale;
  const h = ih * scale;
  return { x: (bw - w) * focusX, y: (bh - h) * focusY, w, h };
}

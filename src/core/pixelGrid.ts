import type { Viewport } from './viewport';

/** 像素网格覆盖的世界坐标范围。屏幕原点必须换算成世界坐标，不能默认视口从 0 开始。 */
export function pixelGridRange(v: Viewport, w: number, h: number) {
  const startX = Math.floor((0 - v.x) / v.scale);
  const endX = Math.min(Math.ceil((w - v.x) / v.scale), startX + 2400);
  const startY = Math.floor((0 - v.y) / v.scale);
  const endY = Math.min(Math.ceil((h - v.y) / v.scale), startY + 2400);
  return { startX, endX, startY, endY };
}

import type { Stroke, StrokeSides, StrokeSideWidths } from './types';

export const ALL_STROKE_SIDES: StrokeSides = Object.freeze({ top: true, right: true, bottom: true, left: true });
export const STROKE_SIDES = ['top', 'right', 'bottom', 'left'] as const;
export type StrokeSide = (typeof STROKE_SIDES)[number];

/** 缺省四边全开；旧工程不带 sides 也按整圈描边。 */
export function strokeSidesOf(stroke: Stroke | null | undefined): StrokeSides {
  if (!stroke?.sides) return ALL_STROKE_SIDES;
  return stroke.sides;
}

export function isFullStrokeSides(sides: StrokeSides): boolean {
  return sides.top && sides.right && sides.bottom && sides.left;
}

/** 逐边线宽：缺省回退到统一 width。 */
export function strokeSideWidth(stroke: Stroke, side: StrokeSide): number {
  const value = stroke.sideWidths?.[side];
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, value);
  return Math.max(0, stroke.width);
}

export function strokeSideWidthsOf(stroke: Stroke): StrokeSideWidths {
  return {
    top: strokeSideWidth(stroke, 'top'),
    right: strokeSideWidth(stroke, 'right'),
    bottom: strokeSideWidth(stroke, 'bottom'),
    left: strokeSideWidth(stroke, 'left'),
  };
}

/** 四边全开且四边线宽都等于统一 width 时，仍可走整圈描边快路径。 */
export function isPartialStroke(stroke: Stroke | null | undefined): boolean {
  if (!stroke || stroke.width <= 0 || stroke.opacity <= 0) return false;
  if (!isFullStrokeSides(strokeSidesOf(stroke))) return true;
  return STROKE_SIDES.some((side) => Math.abs(strokeSideWidth(stroke, side) - stroke.width) > 1e-6);
}

/**
 * 单边描边线段：inset 只沿该边的法线方向内缩/外扩，沿边方向仍铺满整条边。
 * 这样某一边关闭时，相邻边不会因为自己的线宽而在角上凭空留缺口。
 */
export function strokeSideSegments(
  x: number,
  y: number,
  w: number,
  h: number,
  sides: StrokeSides,
  inset = 0,
): Array<[number, number, number, number]> {
  const segments: Array<[number, number, number, number]> = [];
  if (sides.top) segments.push([x, y + inset, x + w, y + inset]);
  if (sides.right) segments.push([x + w - inset, y, x + w - inset, y + h]);
  if (sides.bottom) segments.push([x, y + h - inset, x + w, y + h - inset]);
  if (sides.left) segments.push([x + inset, y, x + inset, y + h]);
  return segments;
}

/** 与整圈描边同口径的半线宽内缩量，供 Canvas 与 SVG 共用。 */
export function strokeSideInset(stroke: Stroke, width = stroke.width): number {
  const half = width / 2;
  if (stroke.align === 'inside') return half;
  if (stroke.align === 'outside') return -half;
  return 0;
}

export function canHaveStrokeSides(type: string): boolean {
  return type === 'rect' || type === 'frame' || type === 'image';
}

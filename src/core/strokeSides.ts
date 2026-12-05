import type { Stroke, StrokeSides } from './types';

export const ALL_STROKE_SIDES: StrokeSides = Object.freeze({ top: true, right: true, bottom: true, left: true });

/** 缺省四边全开；旧工程不带 sides 也按整圈描边。 */
export function strokeSidesOf(stroke: Stroke | null | undefined): StrokeSides {
  if (!stroke?.sides) return ALL_STROKE_SIDES;
  return stroke.sides;
}

export function isFullStrokeSides(sides: StrokeSides): boolean {
  return sides.top && sides.right && sides.bottom && sides.left;
}

export function isPartialStroke(stroke: Stroke | null | undefined): boolean {
  return Boolean(stroke && stroke.width > 0 && stroke.opacity > 0 && !isFullStrokeSides(strokeSidesOf(stroke)));
}

/**
 * 单边描边要落在与整圈描边相同的位置：内描边向框内收半个线宽，外描边向外扩。
 * 返回的是线段端点（轴对齐矩形，从左到右/从上到下）。
 */
export function strokeSideSegments(
  x: number,
  y: number,
  w: number,
  h: number,
  sides: StrokeSides,
  inset = 0,
): Array<[number, number, number, number]> {
  const left = x + inset;
  const top = y + inset;
  const right = x + w - inset;
  const bottom = y + h - inset;
  const segments: Array<[number, number, number, number]> = [];
  if (sides.top) segments.push([left, top, right, top]);
  if (sides.right) segments.push([right, top, right, bottom]);
  if (sides.bottom) segments.push([right, bottom, left, bottom]);
  if (sides.left) segments.push([left, bottom, left, top]);
  return segments;
}

/** 与整圈描边同口径的半线宽内缩量，供 Canvas 与 SVG 共用。 */
export function strokeSideInset(stroke: Stroke): number {
  const half = stroke.width / 2;
  if (stroke.align === 'inside') return half;
  if (stroke.align === 'outside') return -half;
  return 0;
}

export function canHaveStrokeSides(type: string): boolean {
  return type === 'rect' || type === 'frame' || type === 'image';
}

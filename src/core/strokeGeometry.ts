import { scaledCornerRadii, type CornerRadii } from './corners';
import type { SceneNode, Stroke, StrokeAlign } from './types';

export function strokeAlignOf(stroke: Stroke | undefined): StrokeAlign {
  return stroke?.align ?? 'center';
}

/** 描边位置导致的外扩/内缩（屏幕坐标）。 */
export function strokeOffset(width: number, align: StrokeAlign): number {
  if (align === 'inside') return -width / 2;
  if (align === 'outside') return width / 2;
  return 0;
}

export interface StrokeBox {
  x: number;
  y: number;
  w: number;
  h: number;
  radii: CornerRadii;
}

/** 将矩形描边盒按内/中/外对齐平移；圆角同步加减半径，避免内描边圆角变钝。 */
export function alignedStrokeBox(
  node: SceneNode,
  x: number,
  y: number,
  w: number,
  h: number,
  scale: number,
  stroke: Stroke,
): StrokeBox {
  const width = Math.max(0, stroke.width * scale);
  const align = strokeAlignOf(stroke);
  const offset = strokeOffset(width, align);
  const nextW = Math.max(0.01, w + offset * 2);
  const nextH = Math.max(0.01, h + offset * 2);
  const radii = scaledCornerRadii(node, scale, w, h)
    .map((radius) => Math.max(0, radius + offset))
    .map((radius) => Math.min(radius, Math.min(nextW, nextH) / 2)) as CornerRadii;
  return { x: x - offset, y: y - offset, w: nextW, h: nextH, radii };
}

export function alignedEllipseBox(w: number, h: number, scale: number, stroke: Stroke): { w: number; h: number } {
  const width = Math.max(0, stroke.width * scale);
  const offset = strokeOffset(width, strokeAlignOf(stroke));
  return {
    w: Math.max(0.01, w + offset * 2),
    h: Math.max(0.01, h + offset * 2),
  };
}

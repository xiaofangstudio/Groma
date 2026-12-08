import type { PenAnchor } from './pen';

export interface ArrowPoints {
  tip: { x: number; y: number };
  left: { x: number; y: number };
  right: { x: number; y: number };
}

function unit(from: PenAnchor, to: PenAnchor): { x: number; y: number } | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length < 1e-4) return null;
  return { x: dx / length, y: dy / length };
}

/** 端部切线：优先用相邻手柄，没有就用相邻锚点。 */
function tangentAt(anchors: PenAnchor[], index: number, towardNext: boolean): { x: number; y: number } | null {
  const anchor = anchors[index];
  if (!anchor) return null;
  const neighbor = anchors[towardNext ? index + 1 : index - 1];
  const handle = towardNext
    ? anchor.outX !== undefined && anchor.outY !== undefined
      ? ({ x: anchor.outX, y: anchor.outY } as PenAnchor)
      : neighbor
    : anchor.inX !== undefined && anchor.inY !== undefined
      ? ({ x: anchor.inX, y: anchor.inY } as PenAnchor)
      : neighbor;
  const dir = handle ? unit(anchor, handle) : null;
  if (dir) return dir;
  return neighbor ? unit(anchor, neighbor) : null;
}

/**
 * 描边端点的三角箭头：底边落在端点上，尖沿切线向外。
 * width 为描边宽度，箭头大小随线宽缩放。
 */
export function strokeArrowPoints(anchors: PenAnchor[], where: 'start' | 'end', width: number): ArrowPoints | null {
  if (anchors.length < 2) return null;
  const index = where === 'start' ? 0 : anchors.length - 1;
  const anchor = anchors[index];
  const raw = tangentAt(anchors, index, where === 'start');
  if (!raw) return null;
  // tangentAt 返回「锚点 → 手柄」；终点要反过来得到向外的前进方向。
  const dir = where === 'end' ? { x: -raw.x, y: -raw.y } : raw;
  const size = Math.max(6, Math.min(48, width * 3.4));
  const half = size * 0.52;
  const sign = where === 'start' ? -1 : 1;
  const dx = dir.x * sign;
  const dy = dir.y * sign;
  const px = -dy;
  const py = dx;
  const baseX = anchor.x - dx * size * 0.15;
  const baseY = anchor.y - dy * size * 0.15;
  return {
    tip: { x: anchor.x + dx * size, y: anchor.y + dy * size },
    left: { x: baseX + px * half, y: baseY + py * half },
    right: { x: baseX - px * half, y: baseY - py * half },
  };
}

export function arrowPathData(points: ArrowPoints): string {
  const round = (value: number) => Math.round(value * 100) / 100;
  return `M ${round(points.tip.x)} ${round(points.tip.y)} L ${round(points.left.x)} ${round(points.left.y)} L ${round(points.right.x)} ${round(points.right.y)} Z`;
}

import type { Rect } from './types';

export type SpacingSide = 'left' | 'right' | 'top' | 'bottom';

export interface SpacingHint {
  side: SpacingSide;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  gap: number;
}

interface BestHint {
  gap: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function overlap(a0: number, a1: number, b0: number, b1: number): number {
  return Math.min(a1, b1) - Math.max(a0, b0);
}

/**
 * 拖动选区时找四侧最近的、投影有重叠的图层间距，供画布显示数字胶囊。
 * 只返回 gap 在 (1, maxGap] 内的最近邻，避免全页目标造成满屏标注。
 */
export function spacingHints(bounds: Rect, targets: Rect[], maxGap: number): SpacingHint[] {
  const left0 = bounds.x;
  const right0 = bounds.x + bounds.w;
  const top0 = bounds.y;
  const bottom0 = bounds.y + bounds.h;
  const best: Record<SpacingSide, BestHint | null> = {
    left: null,
    right: null,
    top: null,
    bottom: null,
  };

  for (const target of targets) {
    const targetRight = target.x + target.w;
    const targetBottom = target.y + target.h;
    const oy = overlap(top0, bottom0, target.y, targetBottom);
    const ox = overlap(left0, right0, target.x, targetRight);
    const cy = (Math.max(top0, target.y) + Math.min(bottom0, targetBottom)) / 2;
    const cx = (Math.max(left0, target.x) + Math.min(right0, targetRight)) / 2;

    if (oy > 1) {
      if (target.x >= right0) {
        const gap = target.x - right0;
        if (gap > 1 && gap <= maxGap && (!best.right || gap < best.right.gap)) {
          best.right = { gap, x1: right0, y1: cy, x2: target.x, y2: cy };
        }
      }
      if (targetRight <= left0) {
        const gap = left0 - targetRight;
        if (gap > 1 && gap <= maxGap && (!best.left || gap < best.left.gap)) {
          best.left = { gap, x1: targetRight, y1: cy, x2: left0, y2: cy };
        }
      }
    }
    if (ox > 1) {
      if (target.y >= bottom0) {
        const gap = target.y - bottom0;
        if (gap > 1 && gap <= maxGap && (!best.bottom || gap < best.bottom.gap)) {
          best.bottom = { gap, x1: cx, y1: bottom0, x2: cx, y2: target.y };
        }
      }
      if (targetBottom <= top0) {
        const gap = top0 - targetBottom;
        if (gap > 1 && gap <= maxGap && (!best.top || gap < best.top.gap)) {
          best.top = { gap, x1: cx, y1: targetBottom, x2: cx, y2: top0 };
        }
      }
    }
  }

  const out: SpacingHint[] = [];
  for (const side of ['left', 'right', 'top', 'bottom'] as const) {
    const hit = best[side];
    if (hit) out.push({ side, gap: Math.round(hit.gap), x1: hit.x1, y1: hit.y1, x2: hit.x2, y2: hit.y2 });
  }
  return out;
}

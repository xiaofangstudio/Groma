import type { PenAnchor } from './pen';

export interface StrokePoint {
  x: number;
  y: number;
}

function squaredDistanceToSegment(p: StrokePoint, a: StrokePoint, b: StrokePoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) return (p.x - a.x) ** 2 + (p.y - a.y) ** 2;
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq;
  t = Math.max(0, Math.min(1, t));
  const qx = a.x + dx * t;
  const qy = a.y + dy * t;
  return (p.x - qx) ** 2 + (p.y - qy) ** 2;
}

/** 一次移动平均，压掉手抖；端点保持不动。 */
export function smoothStroke(points: StrokePoint[]): StrokePoint[] {
  if (points.length <= 2) return points.slice();
  const out: StrokePoint[] = [points[0]];
  for (let index = 1; index < points.length - 1; index += 1) {
    const prev = points[index - 1];
    const curr = points[index];
    const next = points[index + 1];
    out.push({
      x: (prev.x + curr.x * 2 + next.x) / 4,
      y: (prev.y + curr.y * 2 + next.y) / 4,
    });
  }
  out.push(points[points.length - 1]);
  return out;
}

/** Ramer–Douglas–Peucker：把密集采样压成少量拐点，容差按世界坐标像素。 */
export function simplifyStroke(points: StrokePoint[], tolerance = 1.5): StrokePoint[] {
  if (points.length <= 2) return points.slice();
  const tolSq = Math.max(0, tolerance) ** 2;
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [start, end] = stack.pop() as [number, number];
    let farthest = -1;
    let farthestDistance = tolSq;
    for (let index = start + 1; index < end; index += 1) {
      const distance = squaredDistanceToSegment(points[index], points[start], points[end]);
      if (distance > farthestDistance) {
        farthestDistance = distance;
        farthest = index;
      }
    }
    if (farthest > 0) {
      keep[farthest] = 1;
      stack.push([start, farthest], [farthest, end]);
    }
  }
  return points.filter((_, index) => keep[index] === 1);
}

/**
 * 把采样点变成平滑锚点：每个锚点的进出把手沿前后点切线，长度随间距自适应。
 * 首尾相距小于 closeGap 时视为闭合并去掉重复的末点。
 */
export function pencilAnchors(
  points: StrokePoint[],
  closeGap = 8,
): { anchors: PenAnchor[]; closed: boolean } {
  let pts = points;
  let closed = false;
  if (pts.length > 4) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) <= closeGap) {
      pts = pts.slice(0, -1);
      closed = true;
    }
  }
  const anchors: PenAnchor[] = pts.map((point, index) => {
    if (!closed && (index === 0 || index === pts.length - 1)) {
      return { x: point.x, y: point.y };
    }
    const prev = pts[(index - 1 + pts.length) % pts.length];
    const next = pts[(index + 1) % pts.length];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const length = Math.hypot(dx, dy) || 1;
    const handle = Math.min(24, Math.max(2, length * 0.28));
    const tx = (dx / length) * handle;
    const ty = (dy / length) * handle;
    return {
      x: point.x,
      y: point.y,
      inX: point.x - tx,
      inY: point.y - ty,
      outX: point.x + tx,
      outY: point.y + ty,
    };
  });
  return { anchors, closed };
}

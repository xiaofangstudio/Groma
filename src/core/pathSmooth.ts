import type { PathContour } from './types';

/** 点到线段距离的平方，避免开根号。 */
function distanceToSegmentSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq <= 1e-9) return (px - ax) ** 2 + (py - ay) ** 2;
  let t = ((px - ax) * dx + (py - ay) * dy) / lengthSq;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + dx * t;
  const cy = ay + dy * t;
  return (px - cx) ** 2 + (py - cy) ** 2;
}

/** Ramer–Douglas–Peucker：按容差丢掉近似共线的锚点，返回保留的下标。 */
function rdpIndices(points: Array<{ x: number; y: number }>, tolerance: number): number[] {
  if (points.length <= 2) return points.map((_, index) => index);
  const keep = new Set<number>([0, points.length - 1]);
  const stack: Array<[number, number]> = [[0, points.length - 1]];
  const limitSq = Math.max(0, tolerance) ** 2;
  while (stack.length > 0) {
    const [first, last] = stack.pop()!;
    if (last <= first + 1) continue;
    let worst = -1;
    let worstDistance = limitSq;
    const a = points[first];
    const b = points[last];
    for (let index = first + 1; index < last; index += 1) {
      const point = points[index];
      const distance = distanceToSegmentSq(point.x, point.y, a.x, a.y, b.x, b.y);
      if (distance > worstDistance) {
        worst = index;
        worstDistance = distance;
      }
    }
    if (worst >= 0) {
      keep.add(worst);
      stack.push([first, worst], [worst, last]);
    }
  }
  return [...keep].sort((x, y) => x - y);
}

/**
 * 简化一条轮廓：按容差删点，并把保留点收成尖角（手柄归零）。
 * 闭合轮廓从起点绕一圈再比较，保证接缝处不会多留一个几乎重合的点。
 */
export function simplifyContour(contour: PathContour, tolerance: number): PathContour {
  const anchors = contour.anchors;
  if (anchors.length <= 3) return { anchors: anchors.map((anchor) => ({ ...anchor })), closed: contour.closed };
  const points = contour.closed ? [...anchors, anchors[0]] : anchors;
  const kept = rdpIndices(points, tolerance);
  const result = kept
    .filter((index) => index < anchors.length)
    .map((index) => {
      const anchor = anchors[index];
      return { x: anchor.x, y: anchor.y, inX: anchor.x, inY: anchor.y, outX: anchor.x, outY: anchor.y, ...(anchor.vertexId ? { vertexId: anchor.vertexId } : {}) };
    });
  if (result.length < 2) return { anchors: anchors.map((anchor) => ({ ...anchor })), closed: contour.closed };
  if (contour.closed && result.length < 3) return { anchors: anchors.map((anchor) => ({ ...anchor })), closed: contour.closed };
  return { anchors: result, closed: contour.closed };
}

/**
 * 平滑一条轮廓：按相邻锚点方向生成 Catmull-Rom 手柄。
 * tension 0 等于原样尖角，1 最圆；开放轮廓的两个端点保持尖角。
 */
export function smoothContour(contour: PathContour, tension = 0.5): PathContour {
  const anchors = contour.anchors;
  const count = anchors.length;
  if (count < 3) return { anchors: anchors.map((anchor) => ({ ...anchor })), closed: contour.closed };
  const t = Math.max(0, Math.min(1, tension)) / 6;
  const next = anchors.map((anchor, index) => {
    const prevAnchor = anchors[(index - 1 + count) % count];
    const nextAnchor = anchors[(index + 1) % count];
    const isOpenEnd = !contour.closed && (index === 0 || index === count - 1);
    if (isOpenEnd) {
      return { x: anchor.x, y: anchor.y, inX: anchor.x, inY: anchor.y, outX: anchor.x, outY: anchor.y, ...(anchor.vertexId ? { vertexId: anchor.vertexId } : {}) };
    }
    const dx = (nextAnchor.x - prevAnchor.x) * t;
    const dy = (nextAnchor.y - prevAnchor.y) * t;
    return {
      x: anchor.x,
      y: anchor.y,
      inX: anchor.x - dx,
      inY: anchor.y - dy,
      outX: anchor.x + dx,
      outY: anchor.y + dy,
      ...(anchor.vertexId ? { vertexId: anchor.vertexId } : {}),
    };
  });
  return { anchors: next, closed: contour.closed };
}

export function simplifyContours(contours: PathContour[], tolerance: number): PathContour[] {
  return contours.map((contour) => simplifyContour(contour, tolerance));
}

export function smoothContours(contours: PathContour[], tension = 0.5): PathContour[] {
  return contours.map((contour) => smoothContour(contour, tension));
}

/** 轮廓总锚点数，用于判断值不值得简化。 */
export function contourAnchorCount(contours: PathContour[]): number {
  return contours.reduce((total, contour) => total + contour.anchors.length, 0);
}

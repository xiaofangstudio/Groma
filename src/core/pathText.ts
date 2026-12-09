import type { PathAnchor, PathContour } from './types';

export interface PathPoint {
  x: number;
  y: number;
}

export interface PathTextPlacement {
  char: string;
  /** 字形中心在路径上的位置。 */
  x: number;
  y: number;
  /** 路径切线角度，弧度。 */
  angle: number;
  /** 该字形占用的路径长度。 */
  advance: number;
  /** 字形中心距路径起点的距离。 */
  distance: number;
}

export interface PathRoute {
  points: PathPoint[];
  lengths: number[];
  total: number;
}

function pointOf(anchor: PathAnchor): PathPoint {
  return { x: anchor.x, y: anchor.y };
}

function outOf(anchor: PathAnchor): PathPoint {
  return { x: anchor.outX, y: anchor.outY };
}

function inOf(anchor: PathAnchor): PathPoint {
  return { x: anchor.inX, y: anchor.inY };
}

function cubicAt(p0: PathPoint, p1: PathPoint, p2: PathPoint, p3: PathPoint, t: number): PathPoint {
  const mt = 1 - t;
  const a = mt * mt * mt;
  const b = 3 * mt * mt * t;
  const c = 3 * mt * t * t;
  const d = t * t * t;
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  };
}

function samePoint(a: PathPoint, b: PathPoint): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) < 0.01;
}

/**
 * 把一条轮廓压成折线。只用于路径文字取点和切线，不参与填充与命中，
 * 所以采样密度按 8px 一段走，既贴近曲线也不至于让长路径爆点数。
 */
export function contourPolyline(contour: PathContour, step = 8): PathRoute {
  const anchors = contour.anchors;
  if (anchors.length < 2) return { points: [], lengths: [], total: 0 };
  const points: PathPoint[] = [pointOf(anchors[0])];
  const segments = contour.closed ? anchors.length : anchors.length - 1;
  for (let index = 0; index < segments; index += 1) {
    const a = anchors[index];
    const b = anchors[(index + 1) % anchors.length];
    const p0 = pointOf(a);
    const p3 = pointOf(b);
    const p1 = outOf(a);
    const p2 = inOf(b);
    const curved = !samePoint(p0, p1) || !samePoint(p3, p2);
    if (!curved) {
      if (!samePoint(points[points.length - 1], p3)) points.push(p3);
      continue;
    }
    const rough = Math.hypot(p0.x - p1.x, p0.y - p1.y) + Math.hypot(p1.x - p2.x, p1.y - p2.y) + Math.hypot(p2.x - p3.x, p2.y - p3.y);
    // 可变宽描边会直接放大折线；上限给足，避免 200% 以上看到多边形棱角。
    const steps = Math.max(2, Math.min(2048, Math.ceil(rough / Math.max(1, step))));
    for (let sub = 1; sub <= steps; sub += 1) {
      const point = cubicAt(p0, p1, p2, p3, sub / steps);
      if (!samePoint(points[points.length - 1], point)) points.push(point);
    }
  }
  if (contour.closed && points.length > 1 && !samePoint(points[0], points[points.length - 1])) points.push(points[0]);
  const lengths = [0];
  let total = 0;
  for (let index = 1; index < points.length; index += 1) {
    total += Math.hypot(points[index].x - points[index - 1].x, points[index].y - points[index - 1].y);
    lengths.push(total);
  }
  return { points, lengths, total };
}

/** 选最长的一条轮廓作为文字基线；闭合环也按一圈铺字。 */
export function pathTextRoute(contours: PathContour[], step = 8): PathRoute {
  let best: PathRoute = { points: [], lengths: [], total: 0 };
  for (const contour of contours) {
    const route = contourPolyline(contour, step);
    if (route.total > best.total) best = route;
  }
  return best;
}

/** 按弧长在折线上取点与切线；超出范围时夹在两端。 */
export function pointAtPathDistance(route: PathRoute, distance: number): { point: PathPoint; angle: number } {
  if (route.points.length === 0) return { point: { x: 0, y: 0 }, angle: 0 };
  if (route.points.length === 1) return { point: route.points[0], angle: 0 };
  const clamped = Math.max(0, Math.min(route.total, distance));
  let low = 0;
  let high = route.lengths.length - 1;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (route.lengths[mid] < clamped) low = mid + 1;
    else high = mid;
  }
  const index = Math.max(1, low);
  const prev = route.points[index - 1];
  const next = route.points[index];
  const segmentLength = Math.max(0.0001, route.lengths[index] - route.lengths[index - 1]);
  const t = Math.max(0, Math.min(1, (clamped - route.lengths[index - 1]) / segmentLength));
  return {
    point: { x: prev.x + (next.x - prev.x) * t, y: prev.y + (next.y - prev.y) * t },
    angle: Math.atan2(next.y - prev.y, next.x - prev.x),
  };
}

export interface PathTextOptions {
  measure: (char: string) => number;
  spacing?: number;
  offset?: number;
  align?: 'start' | 'center' | 'end';
}

/**
 * 逐字排布。每个字形按自身宽度占一段弧长，中心落在段中点，
 * 这样中文、英文和混排都不需要额外字体度量表。
 */
export function pathTextPlacements(text: string, route: PathRoute, options: PathTextOptions): PathTextPlacement[] {
  const chars = Array.from(text);
  if (chars.length === 0 || route.total <= 0) return [];
  const spacing = options.spacing ?? 0;
  const widths = chars.map((char) => Math.max(0.1, options.measure(char)));
  const textWidth = widths.reduce((sum, width) => sum + width, 0) + spacing * Math.max(0, chars.length - 1);
  const offset = options.offset ?? 0;
  const align = options.align ?? 'start';
  let cursor =
    align === 'center'
      ? (route.total - textWidth) / 2 + offset
      : align === 'end'
        ? route.total - textWidth + offset
        : offset;
  cursor = Math.min(route.total, Math.max(0, cursor));
  return chars.map((char, index) => {
    const width = widths[index];
    const center = Math.min(route.total, cursor + width / 2);
    const sample = pointAtPathDistance(route, center);
    const placement: PathTextPlacement = {
      char,
      x: sample.point.x,
      y: sample.point.y,
      angle: sample.angle,
      advance: width,
      distance: center,
    };
    cursor += width + spacing;
    return placement;
  });
}

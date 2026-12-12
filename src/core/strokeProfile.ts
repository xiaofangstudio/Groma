import type { PathContour, Stroke, StrokeWidthStop } from './types';
import { contourPolyline } from './pathText';

export type WidthProfilePreset = 'uniform' | 'taper' | 'thickStart' | 'bulge';

export const WIDTH_PROFILE_PRESETS: Array<{ id: WidthProfilePreset; label: string; stops: StrokeWidthStop[] | null }> = [
  { id: 'uniform', label: '均匀', stops: null },
  {
    id: 'taper',
    label: '两端尖',
    stops: [
      { at: 0, ratio: 0.12 },
      { at: 0.5, ratio: 1 },
      { at: 1, ratio: 0.12 },
    ],
  },
  {
    id: 'thickStart',
    label: '起粗',
    stops: [
      { at: 0, ratio: 1 },
      { at: 1, ratio: 0.18 },
    ],
  },
  {
    id: 'bulge',
    label: '中粗',
    stops: [
      { at: 0, ratio: 0.32 },
      { at: 0.5, ratio: 1.7 },
      { at: 1, ratio: 0.32 },
    ],
  },
];

export function widthProfilePreset(stops: StrokeWidthStop[] | undefined): WidthProfilePreset {
  if (!stops || stops.length === 0) return 'uniform';
  for (const preset of WIDTH_PROFILE_PRESETS) {
    if (!preset.stops || preset.stops.length !== stops.length) continue;
    if (preset.stops.every((stop, index) => Math.abs(stop.at - stops[index].at) < 0.001 && Math.abs(stop.ratio - stops[index].ratio) < 0.001)) {
      return preset.id;
    }
  }
  return 'uniform';
}

export function profileRatioAt(stops: StrokeWidthStop[], t: number): number {  if (stops.length === 0) return 1;
  const time = Math.max(0, Math.min(1, t));
  if (time <= stops[0].at) return stops[0].ratio;
  for (let index = 1; index < stops.length; index += 1) {
    const prev = stops[index - 1];
    const next = stops[index];
    if (time <= next.at) {
      const span = next.at - prev.at;
      const u = span <= 0 ? 0 : (time - prev.at) / span;
      return prev.ratio + (next.ratio - prev.ratio) * u;
    }
  }
  return stops[stops.length - 1].ratio;
}

function hasVariableProfile(stroke: Stroke): boolean {
  const profile = stroke.widthProfile;
  if (!profile || profile.length < 2) return false;
  const first = profile[0].ratio;
  return profile.some((stop) => Math.abs(stop.ratio - first) > 0.001);
}

function capArcPoints(
  center: { x: number; y: number },
  from: { x: number; y: number },
  to: { x: number; y: number },
  through: { x: number; y: number },
  radius: number,
): Array<{ x: number; y: number }> {
  const start = Math.atan2(from.y - center.y, from.x - center.x);
  const end = Math.atan2(to.y - center.y, to.x - center.x);
  const normalize = (value: number) => {
    let angle = value;
    while (angle <= -Math.PI) angle += Math.PI * 2;
    while (angle > Math.PI) angle -= Math.PI * 2;
    return angle;
  };
  let delta = normalize(end - start);
  const mid = start + delta * 0.5;
  if (Math.cos(mid) * through.x + Math.sin(mid) * through.y < 0) {
    delta = delta > 0 ? delta - Math.PI * 2 : delta + Math.PI * 2;
  }
  const steps = 10;
  const points: Array<{ x: number; y: number }> = [];
  for (let index = 1; index < steps; index += 1) {
    const angle = start + (delta * index) / steps;
    points.push({ x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius });
  }
  return points;
}

/**
 * 生成可变宽描边的填充轮廓。沿折线求左右法线，宽度按弧长插值。
 * 虚线/内外对齐仍走普通 stroke；中心实线支持圆头、方头和自定义宽度曲线。
 * `allowUniform` 打开后，均匀宽度的中心描边也能生成轮廓（转轮廓用）。
 */
export function variableStrokePathData(contours: PathContour[], stroke: Stroke, allowUniform = false): string | null {
  if ((!hasVariableProfile(stroke) && !allowUniform) || stroke.dash.length > 0 || (stroke.align ?? 'center') !== 'center') return null;
  if (!(stroke.width > 0)) return null;
  const profile =
    stroke.widthProfile && stroke.widthProfile.length >= 2
      ? stroke.widthProfile
      : [
          { at: 0, ratio: 1 },
          { at: 1, ratio: 1 },
        ];
  const parts: string[] = [];
  for (const contour of contours) {
    const route = contourPolyline(contour, 1.5);
    if (route.points.length < 2 || route.total <= 0) continue;
    let points = route.points;
    if (contour.closed && points.length > 1) {
      const first = points[0];
      const last = points[points.length - 1];
      if (Math.hypot(first.x - last.x, first.y - last.y) < 0.01) points = points.slice(0, -1);
    }
    const count = points.length;
    if (count < 2) continue;
    const left: Array<{ x: number; y: number }> = [];
    const right: Array<{ x: number; y: number }> = [];
    for (let index = 0; index < count; index += 1) {
      const point = points[index];
      const prev = contour.closed ? points[(index - 1 + count) % count] : points[Math.max(0, index - 1)];
      const next = contour.closed ? points[(index + 1) % count] : points[Math.min(count - 1, index + 1)];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const length = Math.hypot(dx, dy);
      if (length < 0.001) continue;
      const t = route.total <= 0 ? 0 : route.lengths[index] / route.total;
      const half = (stroke.width * profileRatioAt(profile, t)) / 2;
      const nx = -dy / length;
      const ny = dx / length;
      left.push({ x: point.x + nx * half, y: point.y + ny * half });
      right.push({ x: point.x - nx * half, y: point.y - ny * half });
    }
    if (left.length < 2) continue;
    const format = (point: { x: number; y: number }) => `${point.x.toFixed(2)} ${point.y.toFixed(2)}`;
    const first = points[0];
    const last = points[count - 1];
    const firstDir = { x: points[1].x - first.x, y: points[1].y - first.y };
    const lastDir = { x: last.x - points[count - 2].x, y: last.y - points[count - 2].y };
    const normalize = (vector: { x: number; y: number }) => {
      const length = Math.max(0.001, Math.hypot(vector.x, vector.y));
      return { x: vector.x / length, y: vector.y / length };
    };
    const d0 = normalize(firstDir);
    const d1 = normalize(lastDir);
    const halfStart = (stroke.width * profileRatioAt(profile, 0)) / 2;
    const halfEnd = (stroke.width * profileRatioAt(profile, 1)) / 2;
    const cap = stroke.cap ?? 'butt';

    let startPolygon = left;
    let endPolygon = right;
    let endCap: Array<{ x: number; y: number }> = [];
    let startCap: Array<{ x: number; y: number }> = [];
    if (!contour.closed && cap === 'square') {
      startPolygon = left.map((point) => ({ x: point.x - d0.x * halfStart, y: point.y - d0.y * halfStart }));
      endPolygon = right.map((point) => ({ x: point.x + d1.x * halfEnd, y: point.y + d1.y * halfEnd }));
    } else if (!contour.closed && cap === 'round') {
      endCap = capArcPoints(last, left[left.length - 1], right[right.length - 1], d1, halfEnd);
      startCap = capArcPoints(first, right[0], left[0], { x: -d0.x, y: -d0.y }, halfStart);
    }

    const forward = startPolygon.map((point, index) => `${index === 0 ? 'M' : 'L'}${format(point)}`).join(' ');
    const endArc = endCap.map((point) => `L${format(point)}`).join(' ');
    const backward = [...endPolygon].reverse().map((point) => `L${format(point)}`).join(' ');
    const startArc = startCap.map((point) => `L${format(point)}`).join(' ');
    parts.push(`${forward} ${endArc} ${backward} ${startArc} Z`);
  }
  return parts.length > 0 ? parts.join(' ') : null;
}

/** 把虚线按弧长拆成 [起点, 终点] 区间；奇数长度按 canvas 规则重复一遍。 */
function dashIntervals(total: number, dash: number[], offset: number): Array<[number, number]> {
  const pattern = dash.filter((value) => Number.isFinite(value) && value > 0);
  if (pattern.length === 0 || total <= 0) return [];
  const sequence = pattern.length % 2 === 0 ? pattern : [...pattern, ...pattern];
  const period = sequence.reduce((sum, value) => sum + value, 0);
  if (period <= 0) return [];
  const phase = ((offset % period) + period) % period;
  const intervals: Array<[number, number]> = [];
  let index = 0;
  let cellStart = -phase;
  let guard = 0;
  while (cellStart < total && guard < 200000) {
    const cellEnd = cellStart + sequence[index];
    if (index % 2 === 0) {
      const start = Math.max(0, cellStart);
      const end = Math.min(total, cellEnd);
      if (end - start > 0.01) intervals.push([start, end]);
    }
    cellStart = cellEnd;
    index = (index + 1) % sequence.length;
    guard += 1;
  }
  return intervals;
}

function pointAtDistance(
  points: Array<{ x: number; y: number }>,
  lengths: number[],
  distance: number,
): { x: number; y: number } {
  if (points.length === 0) return { x: 0, y: 0 };
  if (distance <= 0) return points[0];
  for (let index = 1; index < points.length; index += 1) {
    if (lengths[index] < distance) continue;
    const span = lengths[index] - lengths[index - 1];
    const t = span <= 0 ? 0 : (distance - lengths[index - 1]) / span;
    return {
      x: points[index - 1].x + (points[index].x - points[index - 1].x) * t,
      y: points[index - 1].y + (points[index].y - points[index - 1].y) * t,
    };
  }
  return points[points.length - 1];
}

/** 截取折线 [start, end] 这一段，产出一条开放轮廓。 */
function routeSlice(
  points: Array<{ x: number; y: number }>,
  lengths: number[],
  start: number,
  end: number,
): PathContour | null {
  if (points.length < 2 || end - start <= 0.001) return null;
  const anchors: PathContour['anchors'] = [];
  const push = (point: { x: number; y: number }) => {
    const last = anchors[anchors.length - 1];
    if (last && Math.abs(last.x - point.x) < 0.001 && Math.abs(last.y - point.y) < 0.001) return;
    anchors.push({ x: point.x, y: point.y, inX: point.x, inY: point.y, outX: point.x, outY: point.y });
  };
  push(pointAtDistance(points, lengths, start));
  for (let index = 1; index < points.length - 1; index += 1) {
    if (lengths[index] <= start || lengths[index] >= end) continue;
    push(points[index]);
  }
  push(pointAtDistance(points, lengths, end));
  if (anchors.length < 2) return null;
  return { anchors, closed: false };
}

/** 虚线描边转轮廓：逐段裁剪中心线，再用圆头/方头/平头封口。 */
export function dashedStrokePathData(contours: PathContour[], stroke: Stroke): string | null {
  if (stroke.dash.length === 0) return null;
  const parts: string[] = [];
  for (const contour of contours) {
    const route = contourPolyline(contour, 1.5);
    if (route.points.length < 2 || route.total <= 0) continue;
    for (const [start, end] of dashIntervals(route.total, stroke.dash, stroke.dashOffset ?? 0)) {
      const piece = routeSlice(route.points, route.lengths, start, end);
      if (!piece) continue;
      const data = variableStrokePathData([piece], { ...stroke, dash: [] }, true);
      if (data) parts.push(data);
    }
  }
  return parts.length > 0 ? parts.join(' ') : null;
}

/** 转轮廓：均匀/可变宽、居中实线/虚线描边都能变成填充多边形。 */
export function outlineStrokePathData(contours: PathContour[], stroke: Stroke): string | null {
  if (stroke.dash.length > 0) return dashedStrokePathData(contours, stroke);
  return variableStrokePathData(contours, stroke, true);
}

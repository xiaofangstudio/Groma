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

export function profileRatioAt(stops: StrokeWidthStop[], t: number): number {
  if (stops.length === 0) return 1;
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

/**
 * 生成可变宽描边的填充轮廓。沿折线求左右法线，宽度按弧长插值。
 * 只处理中心对齐的实线；虚线/内外对齐仍走普通 stroke。
 */
export function variableStrokePathData(contours: PathContour[], stroke: Stroke): string | null {
  if (!hasVariableProfile(stroke) || stroke.dash.length > 0 || (stroke.align ?? 'center') !== 'center') return null;
  if (!(stroke.width > 0)) return null;
  const profile = stroke.widthProfile!;
  const parts: string[] = [];
  for (const contour of contours) {
    const route = contourPolyline(contour, 6);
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
    const forward = left.map((point, index) => `${index === 0 ? 'M' : 'L'}${format(point)}`).join(' ');
    const backward = [...right].reverse().map((point) => `L${format(point)}`).join(' ');
    parts.push(`${forward} ${backward} Z`);
  }
  return parts.length > 0 ? parts.join(' ') : null;
}

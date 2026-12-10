import type { PathAnchor, PathContour, SceneNode, Stroke } from './types';
import { nodePathContours } from './pen';
import { outlineStrokePathData } from './strokeProfile';

/** 折线顶点转锚点：手柄与自身重合就是硬角。 */
function corner(x: number, y: number): PathAnchor {
  return { x, y, inX: x, inY: y, outX: x, outY: y };
}

export interface StrokeOutlineResult {
  /** 局部坐标（0,0 = 节点左上角）的填充轮廓，可直接写成 pathData。 */
  pathData: string;
  /** 同一轮廓的可编辑锚点版本，节点真正靠它绘制与二次编辑。 */
  pathContours: PathContour[];
  /** 轮廓来源的描边，用来继承颜色与透明度。 */
  stroke: Stroke;
}

/** 把只含 M/L/Z 的轮廓串还原成锚点轮廓（自己生成的数据格式，范围可控）。 */
function polylineContours(pathData: string): PathContour[] {
  const contours: PathContour[] = [];
  for (const chunk of pathData.split('Z')) {
    const numbers = chunk
      .replace(/[ML]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map(Number);
    const anchors: PathAnchor[] = [];
    for (let index = 0; index + 1 < numbers.length; index += 2) {
      const x = numbers[index];
      const y = numbers[index + 1];
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      anchors.push(corner(x, y));
    }
    if (anchors.length >= 3) contours.push({ anchors, closed: true });
  }
  return contours;
}

function pushRoundedCorner(
  points: Array<{ x: number; y: number }>,
  cx: number,
  cy: number,
  radius: number,
  from: number,
  to: number,
  steps = 8,
): void {
  for (let index = 0; index <= steps; index += 1) {
    const angle = from + ((to - from) * index) / steps;
    points.push({ x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius });
  }
}

/** 圆角矩形轮廓，四角半径独立；半径按短边的一半收敛，和画布绘制保持一致。 */
function roundedRectContour(w: number, h: number, radii: number[]): PathContour {
  const limit = Math.max(0, Math.min(w, h) / 2);
  const r = radii.map((value) => Math.max(0, Math.min(limit, Number.isFinite(value) ? value : 0)));
  const [tl, tr, br, bl] = [r[0] ?? 0, r[1] ?? 0, r[2] ?? 0, r[3] ?? 0];
  const points: Array<{ x: number; y: number }> = [];
  // 从左上角起点开始顺时针走。
  points.push({ x: tl, y: 0 });
  points.push({ x: w - tr, y: 0 });
  if (tr > 0) pushRoundedCorner(points, w - tr, tr, tr, -Math.PI / 2, 0);
  points.push({ x: w, y: h - br });
  if (br > 0) pushRoundedCorner(points, w - br, h - br, br, 0, Math.PI / 2);
  points.push({ x: bl, y: h });
  if (bl > 0) pushRoundedCorner(points, bl, h - bl, bl, Math.PI / 2, Math.PI);
  points.push({ x: 0, y: tl });
  if (tl > 0) pushRoundedCorner(points, tl, tl, tl, Math.PI, Math.PI * 1.5);
  const anchors: PathAnchor[] = [];
  for (const point of points) {
    const last = anchors[anchors.length - 1];
    if (last && Math.abs(last.x - point.x) < 0.0001 && Math.abs(last.y - point.y) < 0.0001) continue;
    anchors.push(corner(point.x, point.y));
  }
  // 首尾重合也去掉，闭合由 closed 标记，不需要重复点。
  if (anchors.length > 1) {
    const first = anchors[0];
    const last = anchors[anchors.length - 1];
    if (Math.abs(first.x - last.x) < 0.0001 && Math.abs(first.y - last.y) < 0.0001) anchors.pop();
  }
  return { anchors, closed: true };
}

function ellipseContour(w: number, h: number, steps = 72): PathContour {
  const anchors: PathAnchor[] = [];
  for (let index = 0; index < steps; index += 1) {
    const angle = (index / steps) * Math.PI * 2;
    anchors.push(corner(w / 2 + Math.cos(angle) * (w / 2), h / 2 + Math.sin(angle) * (h / 2)));
  }
  return { anchors, closed: true };
}

/** 节点自身的轮廓，坐标系是节点局部坐标。布尔组和文本没有可靠轮廓，返回 null。 */
export function nodeStrokeContours(node: SceneNode): PathContour[] | null {
  if (node.type === 'path') {
    const contours = nodePathContours(node);
    if (contours.length === 0) return null;
    const sx = node.pathW && node.pathW > 0 ? node.w / node.pathW : 1;
    const sy = node.pathH && node.pathH > 0 ? node.h / node.pathH : 1;
    if (Math.abs(sx - 1) < 0.001 && Math.abs(sy - 1) < 0.001) return contours;
    return contours.map((contour) => ({
      closed: contour.closed,
      anchors: contour.anchors.map((anchor) => ({ ...anchor, x: anchor.x * sx, y: anchor.y * sy })),
    }));
  }
  if (node.type === 'ellipse') return [ellipseContour(node.w, node.h)];
  if (node.type === 'rect' || node.type === 'frame' || node.type === 'image' || node.type === 'slice') {
    const radii = node.cornerRadii
      ? [...node.cornerRadii]
      : [node.cornerRadius ?? 0, node.cornerRadius ?? 0, node.cornerRadius ?? 0, node.cornerRadius ?? 0];
    return [roundedRectContour(node.w, node.h, radii)];
  }
  return null;
}

export interface StrokeOutlineSupport {
  ok: boolean;
  /** 置灰时显示给用户的原因，不能空着让人点不动。 */
  reason?: string;
}

/** 只做约束判断，不生成几何，供右栏每次渲染时低成本调用。 */
export function strokeOutlineSupport(node: SceneNode): StrokeOutlineSupport {
  if (node.locked) return { ok: false, reason: '图层已锁定' };
  const stroke = (node.strokes ?? []).find((item) => item.visible !== false && item.width > 0 && item.opacity > 0);
  if (!stroke) return { ok: false, reason: '这张图层没有可见描边' };
  if ((stroke.align ?? 'center') !== 'center') return { ok: false, reason: '仅支持居中对齐的描边' };
  if (stroke.dash.length > 0) return { ok: false, reason: '虚线描边暂不支持转轮廓' };
  if (node.type === 'boolean' || node.type === 'text' || node.type === 'group' || node.type === 'section' || node.type === 'page') {
    return { ok: false, reason: '这类图层没有可用的轮廓' };
  }
  if (node.type === 'path' && nodePathContours(node).length === 0) return { ok: false, reason: '路径为空' };
  return { ok: true };
}

/**
 * 把节点的第一条可见描边转成填充轮廓。
 * 只支持「居中 + 实线」：虚线要拆段、内外对齐要偏移多边形，两者都需要真正的几何偏移算法，
 * 这里宁可返回 null 让入口置灰，也不吐一个看起来像但其实是错的形状。
 */
export function strokeOutlineOf(node: SceneNode): StrokeOutlineResult | null {
  if (!strokeOutlineSupport(node).ok) return null;
  const stroke = (node.strokes ?? []).find((item) => item.visible !== false && item.width > 0 && item.opacity > 0);
  if (!stroke) return null;
  const contours = nodeStrokeContours(node);
  if (!contours) return null;
  const pathData = outlineStrokePathData(contours, stroke);
  if (!pathData) return null;
  const pathContours = polylineContours(pathData);
  if (pathContours.length === 0) return null;
  return { pathData, pathContours, stroke };
}

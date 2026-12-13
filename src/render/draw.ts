import type { FrameStatus, GromaDoc, Page, PathContour, Rect, SceneNode, Stroke } from '../core/types';
import { fillStack, isPaintVisible } from '../core/fills';
import { absoluteRect, rotationPivot, selectionBounds } from '../core/geometry';
import { arrowPathData, strokeArrowPoints } from '../core/strokeArrows';
import { profileRatioAt, variableStrokePathData } from '../core/strokeProfile';
import { nodePathContours, penPathData, roundedBooleanContourPathData, roundedContourPathData } from '../core/pen';
import { booleanRectShape, nodeWorldRings } from '../core/boolean';
import { maskIndexForParent, maskNeedsPixels, maskRenderType } from '../core/mask';
import { imageCropOf, imageSourceRect, FULL_IMAGE_CROP } from '../core/image';
import { imageFillBox } from '../core/imageFill';
import { adjustedAssetImage } from './imageAdjustRaster';
import { layoutGridLines, layoutGridRects } from '../core/layoutGrid';
import { pixelGridRange } from '../core/pixelGrid';
import { activeEffects, effectSpread, effectsFilter, effectsPadding, shadowColor } from '../core/effects';
import { activeMaterials } from '../core/materials';
import { drawMaterialStack } from './materials';
import { patternTileCanvas } from '../core/pattern';
import { applyMaskMorphology } from './alphaMorphology';
import { noiseTileCanvas } from './noiseRaster';
import { minimapFit, minimapViewportRect, visibleWorldRect, type MinimapFit } from './minimap';
import type { Viewport } from '../core/viewport';
import { getAssetImage, requestImageAsset } from '../io/images';
import { hasCornerRadii, scaledCornerRadii, cornerPathData, cornerSmoothingOf, squircleRectCommands, type CornerRadii } from '../core/corners';
import { childStackIndices } from '../core/autoLayout';
import { alignedEllipseBox, alignedStrokeBox } from '../core/strokeGeometry';
import { canHaveStrokeSides, isPartialStroke, STROKE_SIDES, strokeSideInset, strokeSidesOf, strokeSideSegments, strokeSideWidth, type StrokeSide } from '../core/strokeSides';
import { layoutText, listPrefix, renderLines, textFontSize, textMeasure, textScriptStyle, verticalTrimInset } from '../core/textLayout';
import { pathTextPlacements, pathTextRoute } from '../core/pathText';
import { ellipseArcOf, isFullEllipse, traceEllipseArc } from '../core/ellipseArc';
import { multiResizeEligible } from '../core/selectionResize';
import { nodeExportBleed, nodeStrokeBleed } from './exportBleed';

export const RULER = 20;

/** 低于该缩放时启用叶子细节裁剪，避免几百块画板的总览逐层铺细节。 */
const OVERVIEW_LOD_SCALE = 0.5;
const OVERVIEW_LOD_MIN_PIXEL = 3;
/** 低于该缩放时总览不再画编辑装饰，只留内容。 */
const OVERVIEW_CHROME_SCALE = 0.3;
/** 低倍总览仍要看见画板里的色块：把每块画板压成一张小图，平移/缩放时只贴图。 */
const OVERVIEW_BITMAP_SCALE = 0.5;
const OVERVIEW_BITMAP_BYTES = 64 * 1024 * 1024;
/** 首次总览不把几百块画板一次画完：每帧只补 6 块，其余先用画板底色占位。 */
const OVERVIEW_BUILD_PER_FRAME = 6;
interface OverviewFrameEntry {
  canvas: HTMLCanvasElement;
  dpr: number;
  scale: number;
  /** 建图时的整棵子树对象引用；任何子节点被改都会换对象，据此只重建这一块。 */
  refs: SceneNode[];
}
let overviewFrameCache = new Map<string, OverviewFrameEntry>();
let overviewFrameCacheBytes = 0;

/** 图片资产异步到位后，缩略图里的图片会变；只在这时整批失效。 */
export function invalidateOverviewFrameCache() {
  overviewFrameCache.clear();
  overviewFrameCacheBytes = 0;
}

export interface ViewSize {
  w: number;
  h: number;
  dpr: number;
}

export interface WorldBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface DrawOptions {
  /** 总览小图的每帧建图上限；空闲预热可临时放宽。 */
  overviewBudget?: number;
  /** 总览小图的每帧时间预算，默认 12ms。 */
  overviewDeadlineMs?: number;
  /** 是否正在后台空闲预热，用于统计。 */
  idleOverview?: boolean;
  interactive?: boolean;
  /** 裁剪模式下该图片按整张源图绘制，方便看到框外待恢复内容。 */
  cropPreviewId?: string | null;
  /** 缩放到很低时跳过屏幕尺寸过小的叶子节点，避免百块画板的细节拖慢总览。 */
  minPixelSize?: number;
  /** 场景层不画选中框；CanvasView 用独立覆盖层只重绘选中框。 */
  selection?: boolean;
  /** 轮廓视图：只画 1px 轮廓，不铺填充/图片/效果，只看结构与边界。 */
  outline?: boolean;
  /** 画布内联编辑时暂时隐藏的节点，避免与编辑框文字重影。 */
  hideNodeId?: string | null;
}

export interface DrawStats {
  nodesDrawn: number;
  nodesCulled: number;
  shadowPasses: number;
  gridDots: number;
  /** 低倍总览还剩多少块画板缩略图未建；CanvasView 据此续帧，不阻塞第一次打开。 */
  overviewPending: number;
  /** 本次实际新建/重建的画板缩略图数量，用于验证只重建改动画板。 */
  overviewBuilt: number;
}

interface InternalDrawOptions {
  interactive: boolean;
  stats: DrawStats;
  /** 总览缩放下跳过画板阴影与名称，避免几百块画板的总览被高成本装饰拖慢。 */
  overview?: boolean;
  /** 缩略图只画到有限层，34×22 下更深的细节不可见。 */
  maxDepth?: number;
  /** 缩略图跳过投影后小于该像素尺寸的节点。 */
  minPixelSize?: number;
  /** 导出切片时隐藏画板边框、阴影、名称与区块边框等编辑装饰。 */
  hideChrome?: boolean;
  /** 导出/缩略图重绘时跳过切片虚线等纯编辑标记。 */
  exporting?: boolean;
  /** 效果离屏层与主画布使用同一像素密度，避免高分屏投影糊。 */
  effectScale?: number;
  /** 离屏效果层内不画画板名等编辑标签。 */
  effectsLayer?: boolean;
  cropPreviewId?: string | null;
  /** 总览缩略图的每帧建图预算；预算用完后由 CanvasView 下一帧继续。 */
  overviewBuild?: { remaining: number; deadline?: number };
  /** 画板密集时把整块画板贴成小图，范围内不再逐个画子节点。 */
  frameBitmap?: boolean;
  /** 可见画板过多时跳过 18px 阴影，避免中倍总览把几十块画板的模糊运算叠在一起。 */
  suppressFrameShadow?: boolean;
  /** 原型滚动时把 Fixed/Sticky 层从底图里拿掉，改由播放器单独贴回。 */
  hiddenIds?: ReadonlySet<string>;
  /** 只画轮廓的查看模式；导出始终走完整渲染。 */
  outline?: boolean;
}

function frameStatusBadge(node: SceneNode): { label: string; color: string; bg: string } | null {
  if (!node.frameStatus) return null;
  const badges: Record<FrameStatus, { label: string; color: string; bg: string }> = {
    ready: { label: '待开发', color: '#4B5563', bg: '#F3F4F6' },
    progress: { label: '进行中', color: '#B45309', bg: '#FEF3C7' },
    review: { label: '待评审', color: '#6D28D9', bg: '#EDE9FE' },
    blocked: { label: '已阻塞', color: '#B91C1C', bg: '#FEE2E2' },
  };
  return badges[node.frameStatus] ?? null;
}

function newStats(): DrawStats {
  return { nodesDrawn: 0, nodesCulled: 0, shadowPasses: 0, gridDots: 0, overviewPending: 0, overviewBuilt: 0 };
}

function intersects(ax: number, ay: number, aw: number, ah: number, bounds?: WorldBounds | null): boolean {
  if (!bounds) return true;
  return ax + aw >= bounds.left && ay + ah >= bounds.top && ax <= bounds.right && ay <= bounds.bottom;
}

const FRAME_INDEX_CELL = 512;
const FRAME_INDEX_MAX_CELLS = 64;
const FRAME_INDEX_MAX_QUERY_CELLS = 4096;
const frameIndexCache = new WeakMap<GromaDoc, Map<string, FrameSpatialIndex>>();

interface FrameSpatialIndex {
  orders: string[];
  signature: number;
  grid: Map<string, number[]>;
  oversized: Array<{ order: number; left: number; top: number; right: number; bottom: number }>;
}

function cellKey(cx: number, cy: number): string {
  return `${cx},${cy}`;
}

/** 画板位置/尺寸/旋转/显隐都可能原地变化，用轻量签名让索引随编辑失效。 */
function frameIndexSignature(doc: GromaDoc, root: SceneNode): number {
  let hash = 2166136261;
  const mix = (value: number) => {
    hash = Math.imul(hash ^ (value | 0), 16777619);
  };
  mix(root.children.length);
  for (const id of root.children) {
    const node = doc.nodes[id];
    if (!node) {
      mix(0x7fffffff);
      continue;
    }
    mix(Math.round(node.x * 100));
    mix(Math.round(node.y * 100));
    mix(Math.round(node.w * 100));
    mix(Math.round(node.h * 100));
    mix(Math.round(node.rotation * 1000));
    mix((node.visible ? 1 : 0) | (node.isMask ? 2 : 0));
  }
  return hash;
}

function frameAabb(node: SceneNode): { left: number; top: number; right: number; bottom: number } {
  const w = Math.max(1, node.w);
  const h = Math.max(1, node.h);
  if (!node.rotation) {
    return { left: node.x, top: node.y, right: node.x + w, bottom: node.y + h };
  }
  const pivot = rotationPivot(node);
  const cx = node.x + w * pivot.x;
  const cy = node.y + h * pivot.y;
  const cos = Math.cos((node.rotation * Math.PI) / 180);
  const sin = Math.sin((node.rotation * Math.PI) / 180);
  const corners = [
    [node.x - cx, node.y - cy],
    [node.x + w - cx, node.y - cy],
    [node.x + w - cx, node.y + h - cy],
    [node.x - cx, node.y + h - cy],
  ].map(([x, y]) => [cx + x * cos - y * sin, cy + x * sin + y * cos]);
  return {
    left: Math.min(...corners.map(([x]) => x)),
    top: Math.min(...corners.map(([, y]) => y)),
    right: Math.max(...corners.map(([x]) => x)),
    bottom: Math.max(...corners.map(([, y]) => y)),
  };
}

/** 根级画板空间索引：只扫视口覆盖的网格，不再逐块遍历全部画板。 */
function frameIndexFor(doc: GromaDoc, root: SceneNode): FrameSpatialIndex | null {
  if (root.children.length < 24) return null;
  const signature = frameIndexSignature(doc, root);
  const cached = frameIndexCache.get(doc)?.get(root.id);
  if (cached && cached.orders === root.children && cached.signature === signature) return cached;

  const grid = new Map<string, number[]>();
  const oversized: FrameSpatialIndex['oversized'] = [];
  for (let order = 0; order < root.children.length; order += 1) {
    const node = doc.nodes[root.children[order]];
    if (!node) continue;
    if (node.isMask) return null;
    if (!node.visible) continue;
    const { left, top, right, bottom } = frameAabb(node);
    const minCx = Math.floor(left / FRAME_INDEX_CELL);
    const maxCx = Math.floor(right / FRAME_INDEX_CELL);
    const minCy = Math.floor(top / FRAME_INDEX_CELL);
    const maxCy = Math.floor(bottom / FRAME_INDEX_CELL);
    if ((maxCx - minCx + 1) * (maxCy - minCy + 1) > FRAME_INDEX_MAX_CELLS) {
      oversized.push({ order, left, top, right, bottom });
      continue;
    }
    for (let cy = minCy; cy <= maxCy; cy += 1) {
      for (let cx = minCx; cx <= maxCx; cx += 1) {
        const key = cellKey(cx, cy);
        const bucket = grid.get(key);
        if (bucket) bucket.push(order);
        else grid.set(key, [order]);
      }
    }
  }
  const index: FrameSpatialIndex = { orders: root.children, signature, grid, oversized };
  const perDoc = frameIndexCache.get(doc) ?? new Map<string, FrameSpatialIndex>();
  perDoc.set(root.id, index);
  frameIndexCache.set(doc, perDoc);
  return index;
}

function visibleFrameOrders(index: FrameSpatialIndex, bounds: WorldBounds, v: Viewport): string[] | null {
  const pad = 48 / Math.max(v.scale, 0.01);
  const left = bounds.left - pad;
  const top = bounds.top - pad;
  const right = bounds.right + pad;
  const bottom = bounds.bottom + pad;
  const minCx = Math.floor(left / FRAME_INDEX_CELL);
  const maxCx = Math.floor(right / FRAME_INDEX_CELL);
  const minCy = Math.floor(top / FRAME_INDEX_CELL);
  const maxCy = Math.floor(bottom / FRAME_INDEX_CELL);
  if ((maxCx - minCx + 1) * (maxCy - minCy + 1) > FRAME_INDEX_MAX_QUERY_CELLS) return null;

  const hitOrders = new Set<number>();
  for (const frame of index.oversized) {
    if (frame.right >= left && frame.bottom >= top && frame.left <= right && frame.top <= bottom) {
      hitOrders.add(frame.order);
    }
  }
  for (let cy = minCy; cy <= maxCy; cy += 1) {
    for (let cx = minCx; cx <= maxCx; cx += 1) {
      const bucket = index.grid.get(cellKey(cx, cy));
      if (!bucket) continue;
      for (const order of bucket) hitOrders.add(order);
    }
  }
  return [...hitOrders]
    .sort((a, b) => a - b)
    .map((order) => index.orders[order]);
}

function roundRectRadii(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radii: CornerRadii,
) {
  const max = Math.max(0, Math.min(w, h) / 2);
  const [tl, tr, br, bl] = radii.map((radius) => Math.max(0, Math.min(radius, max)));
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.arcTo(x + w, y, x + w, y + h, tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.arcTo(x + w, y + h, x, y + h, br);
  ctx.lineTo(x + bl, y + h);
  ctx.arcTo(x, y + h, x, y, bl);
  ctx.lineTo(x, y + tl);
  ctx.arcTo(x, y, x + w, y, tl);
  ctx.closePath();
}

function nodeRoundRect(
  ctx: CanvasRenderingContext2D,
  node: SceneNode,
  x: number,
  y: number,
  w: number,
  h: number,
  scale: number,
) {
  const radii = scaledCornerRadii(node, scale, w, h);
  const smoothing = cornerSmoothingOf(node);
  if (smoothing <= 0) {
    roundRectRadii(ctx, x, y, w, h, radii);
    return;
  }
  smoothedRoundRectPath(ctx, x, y, w, h, radii, smoothing);
}

/** 平滑圆角：使用与 Figma 对齐的超椭圆构造，四条边与两段平滑贝塞尔零曲率衔接。 */
function smoothedRoundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radii: CornerRadii,
  smoothing: number,
) {
  const commands = squircleRectCommands(x, y, w, h, radii, smoothing);
  ctx.beginPath();
  for (const command of commands) {
    if (command.type === 'M') ctx.moveTo(command.x, command.y);
    else if (command.type === 'L') ctx.lineTo(command.x, command.y);
    else if (command.type === 'C') ctx.bezierCurveTo(command.x1, command.y1, command.x2, command.y2, command.x, command.y);
    else ctx.closePath();
  }
}

function pageRootOf(doc: GromaDoc, nodeId: string): SceneNode | null {
  let node: SceneNode | undefined = doc.nodes[nodeId];
  let guard = 0;
  while (node && node.type !== 'page' && node.parentId && guard < 128) {
    node = doc.nodes[node.parentId];
    guard += 1;
  }
  return node && node.type === 'page' ? node : null;
}

/** 深色标签底上用白字、浅色底上用深字，保证区块名始终读得清。 */
function labelInk(color: string): string {
  const match = /^#?([0-9a-f]{6})$/i.exec(color.trim());
  if (!match) return '#FFFFFF';
  const value = match[1];
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return luminance > 0.62 ? '#1B1A17' : '#FFFFFF';
}

function withAlpha(color: string, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha));
  const match = /^#([0-9a-f]{6})$/i.exec(color.trim());
  if (!match) return color;
  const value = match[1];
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

type PaintOrigin = { x: number; y: number; scale: number };

/** 只设置单层填充样式，不改 globalAlpha；alpha 由 paintFillStack 每层独立保存。 */
function setFillStyle(ctx: CanvasRenderingContext2D, paint: SceneNode['fills'][number], origin?: PaintOrigin) {
  const ox = origin?.x ?? 0;
  const oy = origin?.y ?? 0;
  const s = origin?.scale ?? 1;
  if (paint.type === 'linear' && paint.stops.length > 0) {
    const gradient = ctx.createLinearGradient(ox + paint.x1 * s, oy + paint.y1 * s, ox + paint.x2 * s, oy + paint.y2 * s);
    for (const stop of paint.stops) {
      gradient.addColorStop(stop.offset, withAlpha(stop.color, stop.opacity));
    }
    ctx.fillStyle = gradient;
    return;
  }
  if (paint.type === 'radial' && paint.stops.length > 0) {
    const cx = ox + paint.cx * s;
    const cy = oy + paint.cy * s;
    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(0.01, paint.r * s));
    for (const stop of paint.stops) {
      gradient.addColorStop(stop.offset, withAlpha(stop.color, stop.opacity));
    }
    ctx.fillStyle = gradient;
    return;
  }
  if (paint.type === 'pattern') {
    const tile = patternTileCanvas(paint, s);
    const pattern = tile ? ctx.createPattern(tile, 'repeat') : null;
    if (pattern) {
      if (typeof pattern.setTransform === 'function' && typeof DOMMatrix !== 'undefined') {
        const angle = (paint.patternAngle ?? 0) * Math.PI / 180;
        pattern.setTransform(new DOMMatrix([Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle), ox, oy]));
      }
      ctx.fillStyle = pattern;
      return;
    }
    ctx.fillStyle = paint.background || paint.color;
    return;
  }
  ctx.fillStyle = paint.color;
}

/** 从底层到顶层依次铺同一形状；上层半透明时能叠出下层颜色。 */
function paintFillStack(
  ctx: CanvasRenderingContext2D,
  node: SceneNode,
  paint: (fill: SceneNode['fills'][number], index: number) => void,
  origin?: PaintOrigin,
) {
  // 单层填充是最常见路径，避免为每帧几千个节点各分配一次 filter/reverse 数组与 save/restore。
  if (!node.fills?.length) return;
  const fills = node.fills.length === 1 ? (isPaintVisible(node.fills[0]) ? node.fills : []) : fillStack(node.fills);
  if (fills.length === 1) {
    const fill = fills[0];
    const previousAlpha = ctx.globalAlpha;
    ctx.globalAlpha = previousAlpha * fill.opacity;
    setFillStyle(ctx, fill, origin);
    paint(fill, 0);
    ctx.globalAlpha = previousAlpha;
    return;
  }
  fills.forEach((fill, index) => {
    ctx.save();
    ctx.globalAlpha *= fill.opacity;
    setFillStyle(ctx, fill, origin);
    paint(fill, index);
    ctx.restore();
  });
}

function hasVisibleFill(node: SceneNode): boolean {
  return Boolean(node.fills?.some(isPaintVisible));
}

function paintStroke(ctx: CanvasRenderingContext2D, stroke: Stroke | undefined): boolean {
  if (!stroke || stroke.width <= 0 || stroke.opacity <= 0) return false;
  ctx.globalAlpha *= stroke.opacity;
  ctx.strokeStyle = stroke.color;
  ctx.lineWidth = stroke.width;
  ctx.lineCap = stroke.cap;
  ctx.lineJoin = stroke.join;
  if (stroke.dash.length > 0) {
    ctx.setLineDash(stroke.dash);
    ctx.lineDashOffset = stroke.dashOffset ?? 0;
  }
  return true;
}

/** 可变宽描边：用填充轮廓代替 stroke，虚线/内外对齐仍回退普通描边。 */
function paintProfileStroke(
  ctx: CanvasRenderingContext2D,
  node: SceneNode,
  contours: PathContour[],
  stroke: Stroke | undefined,
): boolean {
  if (!stroke || stroke.width <= 0 || stroke.opacity <= 0) return false;
  const data = variableStrokePathData(contours, stroke);
  if (!data) return false;
  ctx.globalAlpha *= stroke.opacity;
  ctx.fillStyle = stroke.color;
  ctx.fill(new Path2D(data), node.fillRule ?? 'nonzero');
  return true;
}

function applyScaledStroke(ctx: CanvasRenderingContext2D, stroke: Stroke | undefined, scale: number) {
  if (!stroke || stroke.width <= 0 || stroke.opacity <= 0) return null;
  ctx.globalAlpha *= stroke.opacity;
  ctx.strokeStyle = stroke.color;
  ctx.lineWidth = stroke.width * scale;
  ctx.lineCap = stroke.cap;
  ctx.lineJoin = stroke.join;
  if (stroke.dash.length > 0) {
    ctx.setLineDash(stroke.dash.map((dash) => dash * scale));
    ctx.lineDashOffset = (stroke.dashOffset ?? 0) * scale;
  }
  return stroke;
}

function strokeRoundedBox(
  ctx: CanvasRenderingContext2D,
  node: SceneNode,
  x: number,
  y: number,
  w: number,
  h: number,
  scale: number,
  strokeInput?: Stroke,
) {
  const stroke = applyScaledStroke(ctx, strokeInput, scale);
  if (!stroke) return;
  const box = alignedStrokeBox(node, x, y, w, h, scale, stroke);
  const smoothing = cornerSmoothingOf(node);
  if (smoothing > 0) smoothedRoundRectPath(ctx, box.x, box.y, box.w, box.h, box.radii, smoothing);
  else roundRectRadii(ctx, box.x, box.y, box.w, box.h, box.radii);
  ctx.stroke();
  ctx.setLineDash([]);
}

/** 平滑圆角的四条直边：从超椭圆命令流里取 L 段，避免单边描边铺到曲线拐角外。 */
function smoothedSideSegments(
  box: { x: number; y: number; w: number; h: number; radii: CornerRadii },
  smoothing: number,
): Array<{ side: StrokeSide; x1: number; y1: number; x2: number; y2: number }> {
  const commands = squircleRectCommands(box.x, box.y, box.w, box.h, box.radii, smoothing);
  let last: { x: number; y: number } | null = null;
  const segments: Array<{ side: StrokeSide; x1: number; y1: number; x2: number; y2: number }> = [];
  for (const command of commands) {
    if (command.type === 'M') {
      last = { x: command.x, y: command.y };
    } else if (command.type === 'L' && last) {
      const midX = (last.x + command.x) / 2;
      const midY = (last.y + command.y) / 2;
      const side: StrokeSide = Math.abs(last.y - command.y) < 1e-6
        ? (midY <= box.y + 1 ? 'top' : 'bottom')
        : (midX <= box.x + 1 ? 'left' : 'right');
      segments.push({ side, x1: last.x, y1: last.y, x2: command.x, y2: command.y });
      last = { x: command.x, y: command.y };
    } else if (command.type === 'C') {
      last = { x: command.x, y: command.y };
    }
  }
  return segments;
}

/** 单边描边：矩形类节点只画勾选的边，每边可用独立线宽；四边全开且线宽一致时走整圈快路径。 */
function strokeSidedBox(
  ctx: CanvasRenderingContext2D,
  node: SceneNode,
  x: number,
  y: number,
  w: number,
  h: number,
  scale: number,
  strokeInput?: Stroke,
): boolean {
  const stroke = strokeInput;
  if (!canHaveStrokeSides(node.type) || !isPartialStroke(stroke) || !stroke) return false;
  if (!applyScaledStroke(ctx, stroke, scale)) return true;
  const sides = strokeSidesOf(stroke);
  const smoothing = cornerSmoothingOf(node);
  const box = smoothing > 0 ? alignedStrokeBox(node, x, y, w, h, scale, stroke) : null;
  const smoothed = box ? smoothedSideSegments(box, smoothing) : [];
  for (const side of STROKE_SIDES) {
    if (!sides[side]) continue;
    const width = strokeSideWidth(stroke, side);
    if (width <= 0) continue;
    ctx.lineWidth = width * scale;
    ctx.beginPath();
    const segment = smoothed.find((item) => item.side === side);
    if (segment) {
      ctx.moveTo(segment.x1, segment.y1);
      ctx.lineTo(segment.x2, segment.y2);
    } else {
      const inset = strokeSideInset(stroke, width) * scale;
      for (const [x1, y1, x2, y2] of strokeSideSegments(x, y, w, h, { ...ALL_SIDE_OFF, [side]: true }, inset)) {
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
      }
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);
  return true;
}

function strokeEllipse(
  ctx: CanvasRenderingContext2D,
  node: SceneNode,
  x: number,
  y: number,
  w: number,
  h: number,
  scale: number,
  strokeInput?: Stroke,
) {
  const stroke = applyScaledStroke(ctx, strokeInput, scale);
  if (!stroke) return;
  const box = alignedEllipseBox(w, h, scale, stroke);
  ctx.beginPath();
  traceEllipseArc(ctx, x + w / 2, y + h / 2, box.w / 2, box.h / 2, ellipseArcOf(node));
  ctx.stroke();
  ctx.setLineDash([]);
}

/** 数组顶层在 0；画布必须从底层往上铺，才能和填充栈的方向一致。 */
function drawBoxStrokes(
  ctx: CanvasRenderingContext2D,
  node: SceneNode,
  x: number,
  y: number,
  w: number,
  h: number,
  scale: number,
): number {
  let painted = 0;
  for (let index = (node.strokes?.length ?? 0) - 1; index >= 0; index -= 1) {
    const stroke = node.strokes?.[index];
    if (!stroke || stroke.visible === false || stroke.width <= 0 || stroke.opacity <= 0) continue;
    ctx.save();
    if (!strokeSidedBox(ctx, node, x, y, w, h, scale, stroke)) {
      strokeRoundedBox(ctx, node, x, y, w, h, scale, stroke);
    }
    ctx.restore();
    painted += 1;
  }
  return painted;
}

function drawEllipseStrokes(
  ctx: CanvasRenderingContext2D,
  node: SceneNode,
  x: number,
  y: number,
  w: number,
  h: number,
  scale: number,
): number {
  let painted = 0;
  for (let index = (node.strokes?.length ?? 0) - 1; index >= 0; index -= 1) {
    const stroke = node.strokes?.[index];
    if (!stroke || stroke.visible === false || stroke.width <= 0 || stroke.opacity <= 0) continue;
    ctx.save();
    strokeEllipse(ctx, node, x, y, w, h, scale, stroke);
    ctx.restore();
    painted += 1;
  }
  return painted;
}

/** 矩形/椭圆上的图片填充；返回 true 表示已画，调用方不要再铺纯色/渐变。 */
function drawShapeImageFill(
  ctx: CanvasRenderingContext2D,
  doc: GromaDoc,
  node: SceneNode,
  x: number,
  y: number,
  w: number,
  h: number,
  v: Viewport,
): boolean {
  const fill = node.imageFill;
  if (!fill) return false;
  const asset = doc.assets?.[fill.assetId];
  if (!asset) return false;
  const raw = getAssetImage(asset.id);
  if (!raw) {
    requestImageAsset(asset);
    return false;
  }
  const image = adjustedAssetImage(asset.id, raw, node.imageAdjust);
  const box = imageFillBox(asset.w, asset.h, node.w, node.h, fill);
  ctx.save();
  ctx.globalAlpha *= fill.opacity;
  if (node.type === 'ellipse') {
    ctx.beginPath();
    traceEllipseArc(ctx, x + w / 2, y + h / 2, w / 2, h / 2, ellipseArcOf(node));
  } else {
    nodeRoundRect(ctx, node, x, y, w, h, v.scale);
  }
  ctx.clip();
  if (fill.mode === 'tile') {
    drawTiledImage(
      ctx,
      image,
      { x: box.x * v.scale, y: box.y * v.scale, w: box.w * v.scale, h: box.h * v.scale },
      x,
      y,
      w,
      h,
    );
  } else {
    ctx.drawImage(image, x + box.x * v.scale, y + box.y * v.scale, box.w * v.scale, box.h * v.scale);
  }
  ctx.restore();
  return true;
}

/** 在裁剪区里重复贴图；单元太小或数量过多时按最小 2px 起步，避免卡死。 */
function drawTiledImage(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  tile: { x: number; y: number; w: number; h: number },
  left: number,
  top: number,
  width: number,
  height: number,
): void {
  const tw = Math.max(2, tile.w);
  const th = Math.max(2, tile.h);
  const columns = Math.ceil(width / tw) + 2;
  const rows = Math.ceil(height / th) + 2;
  if (columns * rows > 4096) return;
  const startX = left + (tile.x % tw) - tw;
  const startY = top + (tile.y % th) - th;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      ctx.drawImage(image, startX + column * tw, startY + row * th, tw, th);
    }
  }
}

/** 路径局部坐标里的图片填充；path 已在同一变换下构造。 */
function drawPathImageFill(
  ctx: CanvasRenderingContext2D,
  doc: GromaDoc,
  node: SceneNode,
  sourceW: number,
  sourceH: number,
  path: Path2D,
  fillRule: CanvasFillRule,
): boolean {
  const fill = node.imageFill;
  if (!fill) return false;
  const asset = doc.assets?.[fill.assetId];
  if (!asset) return false;
  const raw = getAssetImage(asset.id);
  if (!raw) {
    requestImageAsset(asset);
    return false;
  }
  const image = adjustedAssetImage(asset.id, raw, node.imageAdjust);
  const box = imageFillBox(asset.w, asset.h, sourceW, sourceH, fill);
  ctx.save();
  ctx.globalAlpha *= fill.opacity;
  ctx.clip(path, fillRule);
  if (fill.mode === 'tile') {
    drawTiledImage(ctx, image, box, 0, 0, sourceW, sourceH);
  } else {
    ctx.drawImage(image, box.x, box.y, box.w, box.h);
  }
  ctx.restore();
  return true;
}

function drawSection(
  ctx: CanvasRenderingContext2D,
  doc: GromaDoc,
  node: SceneNode,
  ox: number,
  oy: number,
  v: Viewport,
  opts: InternalDrawOptions,
  bounds?: WorldBounds | null,
  depth = 0,
) {
  const x = (ox + node.x) * v.scale + v.x;
  const y = (oy + node.y) * v.scale + v.y;
  const w = node.w * v.scale;
  const h = node.h * v.scale;
  ctx.save();
  ctx.globalAlpha = node.opacity;
  applyNodeRotation(ctx, node, x, y, w, h);
  if (hasVisibleFill(node)) {
    paintFillStack(ctx, node, () => {
      nodeRoundRect(ctx, node, x, y, w, h, v.scale);
      ctx.fill();
    }, { x, y, scale: v.scale });
  }
  if (node.strokes?.length) {
    drawBoxStrokes(ctx, node, x, y, w, h, v.scale);
  }
  ctx.strokeStyle = 'rgba(76, 70, 60, 0.34)';
  ctx.lineWidth = 1;
  if (!opts.hideChrome) {
    nodeRoundRect(ctx, node, x, y, w, h, v.scale);
    ctx.stroke();
  }
  drawLayoutGrids(ctx, node, x, y, w, h, v, opts);

  if (!opts.hideChrome && !opts.effectsLayer && !node.sectionLabelHidden && v.scale >= 0.15 && w > 24) {
    ctx.globalAlpha = 1;
    const labelSize = Math.min(32, Math.max(8, node.sectionLabelSize ?? 12));
    const weight = node.sectionLabelBold === false ? 400 : 600;
    ctx.font = `${weight} ${labelSize}px "Segoe UI", "Microsoft YaHei UI", sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const label = node.sectionTitle?.trim() || node.name;
    const textW = ctx.measureText(label).width;
    const padX = 8;
    const pillH = Math.max(20, labelSize + 8);
    const pillY = y - pillH - 6;
    const coverAsset = node.sectionCoverAssetId ? doc.assets?.[node.sectionCoverAssetId] : undefined;
    const cover = coverAsset ? getAssetImage(coverAsset.id) : null;
    const coverSize = cover ? pillH - 6 : 0;
    const coverGap = cover ? 5 : 0;
    const pillW = textW + padX * 2 + (cover ? coverSize + coverGap : 0);
    const bg = node.sectionLabelColor ?? '#8A857C';
    const ink = node.sectionLabelTextColor ?? labelInk(bg);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(x, pillY, pillW, pillH, 6);
    ctx.fill();
    let textX = x + padX;
    if (cover && coverSize > 0) {
      const size = rasterSize(cover);
      if (size.w > 0 && size.h > 0) {
        const boxX = x + padX;
        const boxY = pillY + 3;
        const scale = Math.max(coverSize / size.w, coverSize / size.h);
        const dw = size.w * scale;
        const dh = size.h * scale;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(boxX, boxY, coverSize, coverSize, 3);
        ctx.clip();
        ctx.drawImage(cover, boxX + (coverSize - dw) / 2, boxY + (coverSize - dh) / 2, dw, dh);
        ctx.restore();
        textX += coverSize + coverGap;
      }
    }
    ctx.fillStyle = ink;
    ctx.fillText(label, textX, pillY + pillH / 2 + 0.5);
    if (node.annotation) {
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(x + pillW + 9, pillY + pillH / 2, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (depth < (opts.maxDepth ?? Infinity)) {
    drawChildren(ctx, doc, node, ox + node.x, oy + node.y, v, opts, bounds, depth + 1);
  }
  ctx.restore();
}

/** 设计画布上的布局网格叠加；导出、缩略图与低倍总览都不画。 */
function drawLayoutGrids(
  ctx: CanvasRenderingContext2D,
  node: SceneNode,
  x: number,
  y: number,
  w: number,
  h: number,
  v: Viewport,
  opts: InternalDrawOptions,
) {
  if (!node.layoutGrids?.length || opts.hideChrome || opts.exporting || opts.overview) return;
  for (const grid of node.layoutGrids) {
    if (!grid.visible) continue;
    ctx.save();
    ctx.globalAlpha *= grid.opacity;
    ctx.fillStyle = grid.color;
    if (grid.type === 'grid') {
      const { xs, ys } = layoutGridLines(node.w, node.h, grid, v.scale);
      const px = 1 / Math.max(1, v.scale);
      for (const gx of xs) ctx.fillRect(x + gx * v.scale, y, px, h);
      for (const gy of ys) ctx.fillRect(x, y + gy * v.scale, w, px);
      ctx.restore();
      continue;
    }
    for (const band of layoutGridRects(node.w, node.h, grid)) {
      ctx.fillRect(x + band.x * v.scale, y + band.y * v.scale, band.w * v.scale, band.h * v.scale);
    }
    ctx.restore();
  }
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  doc: GromaDoc,
  node: SceneNode,
  ox: number,
  oy: number,
  v: Viewport,
  opts: InternalDrawOptions,
  bounds?: WorldBounds | null,
  depth = 0,
) {
  const x = (ox + node.x) * v.scale + v.x;
  const y = (oy + node.y) * v.scale + v.y;
  const w = node.w * v.scale;
  const h = node.h * v.scale;
  const artboard = doc.nodes[node.parentId ?? '']?.type === 'page';

  ctx.save();
  ctx.globalAlpha = node.opacity;
  applyNodeRotation(ctx, node, x, y, w, h);
  if (artboard && !opts.interactive && !opts.hideChrome && !opts.overview && !opts.suppressFrameShadow) {
    ctx.shadowColor = 'rgba(34, 28, 0, 0.10)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    opts.stats.shadowPasses += 1;
  }
  if (hasVisibleFill(node)) {
    paintFillStack(ctx, node, () => {
      nodeRoundRect(ctx, node, x, y, w, h, v.scale);
      ctx.fill();
    }, { x, y, scale: v.scale });
  }
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  if (node.strokes?.length) {
    drawBoxStrokes(ctx, node, x, y, w, h, v.scale);
  }

  ctx.strokeStyle = artboard ? 'rgba(34, 28, 0, 0.12)' : 'rgba(34, 28, 0, 0.18)';
  ctx.lineWidth = 1;
  if (!opts.hideChrome) {
    nodeRoundRect(ctx, node, x, y, w, h, v.scale);
    ctx.stroke();
  }
  drawLayoutGrids(ctx, node, x, y, w, h, v, opts);

  if (artboard && !opts.hideChrome && !opts.effectsLayer && !opts.overview && v.scale > 0.05) {
    ctx.globalAlpha = 1;
    ctx.font = '12px "Segoe UI", "Microsoft YaHei UI", sans-serif';
    ctx.fillStyle = '#6D685E';
    ctx.textBaseline = 'alphabetic';
    if (node.flowStart) {
      ctx.fillStyle = '#F2B705';
      ctx.beginPath();
      ctx.moveTo(x, y - 19);
      ctx.lineTo(x + 9, y - 14.5);
      ctx.lineTo(x, y - 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#6D685E';
      ctx.fillText(node.name, x + 13, y - 8);
    } else {
      ctx.fillText(node.name, x, y - 8);
    }
    const status = frameStatusBadge(node);
    if (status) {
      ctx.save();
      ctx.font = '600 10px "Segoe UI", "Microsoft YaHei UI", sans-serif';
      const pillW = ctx.measureText(status.label).width + 14;
      const pillH = 17;
      const pillX = x + w - pillW;
      const pillY = y - pillH - 4;
      ctx.fillStyle = status.bg;
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, 5);
      ctx.fill();
      ctx.fillStyle = status.color;
      ctx.textAlign = 'center';
      ctx.fillText(status.label, pillX + pillW / 2, pillY + pillH - 5);
      ctx.restore();
    }
  }

  if (node.clipContent) {
    nodeRoundRect(ctx, node, x, y, w, h, v.scale);
    ctx.clip();
  }
  if (depth < (opts.maxDepth ?? Infinity)) {
    drawChildren(ctx, doc, node, ox + node.x, oy + node.y, v, opts, bounds, depth + 1);
  }
  ctx.restore();
}

/** 以屏幕包围盒中心旋转/翻转节点自身，子层由调用方决定是否一起包进来。 */
function applyNodeRotation(
  ctx: CanvasRenderingContext2D,
  node: SceneNode,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const flipX = node.flipX ? -1 : 1;
  const flipY = node.flipY ? -1 : 1;
  const pivot = rotationPivot(node);
  const px = x + w * pivot.x;
  const py = y + h * pivot.y;
  if (!node.rotation && flipX === 1 && flipY === 1) return;
  if (node.rotation) {
    ctx.translate(px, py);
    ctx.rotate((node.rotation * Math.PI) / 180);
    ctx.translate(-px, -py);
  }
  if (flipX !== 1 || flipY !== 1) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    ctx.translate(cx, cy);
    ctx.scale(flipX, flipY);
    ctx.translate(-cx, -cy);
  }
}

function drawShape(
  ctx: CanvasRenderingContext2D,
  doc: GromaDoc,
  node: SceneNode,
  ox: number,
  oy: number,
  v: Viewport,
) {
  const x = (ox + node.x) * v.scale + v.x;
  const y = (oy + node.y) * v.scale + v.y;
  const w = node.w * v.scale;
  const h = node.h * v.scale;

  ctx.save();
  ctx.globalAlpha = node.opacity;
  applyNodeRotation(ctx, node, x, y, w, h);

  if (node.type === 'ellipse') {
    if (!drawShapeImageFill(ctx, doc, node, x, y, w, h, v)) {
      paintFillStack(ctx, node, () => {
        ctx.beginPath();
        traceEllipseArc(ctx, x + w / 2, y + h / 2, w / 2, h / 2, ellipseArcOf(node));
        ctx.fill();
      }, { x, y, scale: v.scale });
    }
  } else if (node.type === 'text') {
    ctx.translate(x, y);
    ctx.scale(v.scale, v.scale);
    const baseFs = textFontSize(node);
    const script = textScriptStyle(node);
    const fs = baseFs * script.scale;
    const weight = node.fontWeight ?? 500;
    const family = node.fontFamily ?? '"Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif';
    ctx.font = `${node.italic ? 'italic ' : ''}${weight} ${fs}px ${family}`;
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${node.letterSpacing ?? 0}px`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    const hanging = Boolean(node.hangingPunctuation || node.hangingLists);
    const measure =
      typeof ctx.measureText === 'function' ? (value: string) => ctx.measureText(value).width : textMeasure(node);
    const listBleed = node.hangingLists && node.listStyle !== 'none' ? measure(listPrefix(node, 9)) : 0;
    const bleed = hanging ? fs + listBleed : 0;
    ctx.beginPath();
    // 上标会把字形抬到文本框上方，裁剪区跟着抬高一点，不然首行会被切头。
    const scriptLift = Math.max(0, -script.shift);
    ctx.rect(-bleed, -scriptLift, Math.max(node.w, 1) + bleed, Math.max(node.h, 1) + scriptLift);
    ctx.clip();
    const layout = layoutText(node, measure);
    const rows = renderLines(node, layout);
    const lineHeight = baseFs * (node.lineHeight ?? 1.3);
    const listGap = node.listStyle && node.listStyle !== 'none' ? Math.max(0, node.listSpacing ?? 0) : 0;
    const step = lineHeight + (node.paragraphSpacing ?? 0) + listGap;
    const total = rows.length > 0 ? rows.length * step - (step - lineHeight) : 0;
    const verticalAlign = node.verticalAlign ?? 'top';
    const trimShift = verticalTrimInset(node) / 2;
    const baseY =
      (verticalAlign === 'middle' ? (node.h - total) / 2 : verticalAlign === 'bottom' ? node.h - total : 0) - trimShift;
    const spacingCtx = ctx as CanvasRenderingContext2D & { wordSpacing?: string };
    const decoration = node.link
      ? 'underline'
      : node.textDecoration === 'underline' || node.textDecoration === 'strikethrough'
        ? node.textDecoration
        : null;

    const strokeDecoration = (lineX: number, lineWidth: number, top: number) => {
      if (!decoration) return;
      const thickness = Math.max(1, fs / 14);
      const lineY = top + (decoration === 'underline' ? fs * 0.92 : fs * 0.55);
      ctx.fillRect(lineX, lineY, Math.max(lineWidth, 1), thickness);
    };

    const drawRow = (row: (typeof rows)[number], index: number) => {
      const inline = row.prefixOutside ? row.text : `${row.prefix}${row.text}`;
      const width = measure(inline);
      const extra = Math.max(0, node.w - row.indent - width);
      let lineX =
        node.align === 'center'
          ? (node.w - width) / 2
          : node.align === 'right'
            ? node.w - width
            : row.indent;
      const top = baseY + script.shift + index * step;
      if (row.prefixOutside) {
        const prefixWidth = measure(row.prefix);
        const prefixX = Math.min(-prefixWidth, lineX + row.shift - prefixWidth);
        ctx.fillText(row.prefix, prefixX, top);
      }
      if (row.justify && extra > 0.5 && row.text.length > 1) {
        if (inline.includes(' ')) {
          const gaps = (inline.match(/ /g) ?? []).length;
          spacingCtx.wordSpacing = `${extra / Math.max(1, gaps)}px`;
          ctx.fillText(inline, lineX, top);
          spacingCtx.wordSpacing = '0px';
          strokeDecoration(lineX, width + extra, top);
          return;
        }
        lineX += row.shift;
        let cursor = lineX;
        const chars = Array.from(inline);
        const gap = extra / Math.max(1, chars.length - 1);
        for (const char of chars) {
          ctx.fillText(char, cursor, top);
          cursor += measure(char) + gap;
        }
        strokeDecoration(lineX, width + extra, top);
        return;
      }
      ctx.fillText(inline, lineX + row.shift, top);
      strokeDecoration(lineX + row.shift, width, top);
    };

    paintFillStack(ctx, node, () => {
      rows.forEach(drawRow);
    });
    for (let index = (node.strokes?.length ?? 0) - 1; index >= 0; index -= 1) {
      const stroke = node.strokes?.[index];
      if (!stroke || stroke.visible === false || stroke.width <= 0 || stroke.opacity <= 0) continue;
      ctx.save();
      if (paintStroke(ctx, stroke)) {
        rows.forEach((row, rowIndex) => {
          const inline = row.prefixOutside ? row.text : `${row.prefix}${row.text}`;
          const width = measure(inline);
          const lineX =
            node.align === 'center' ? (node.w - width) / 2 : node.align === 'right' ? node.w - width : row.indent;
          if (row.prefixOutside) {
            ctx.strokeText(
              row.prefix,
              Math.min(-measure(row.prefix), lineX + row.shift - measure(row.prefix)),
              baseY + rowIndex * step,
            );
          }
          ctx.strokeText(inline, lineX + row.shift, baseY + rowIndex * step);
        });
      }
      ctx.restore();
    }
  } else {
    if (!drawShapeImageFill(ctx, doc, node, x, y, w, h, v)) {
      paintFillStack(ctx, node, () => {
        nodeRoundRect(ctx, node, x, y, w, h, v.scale);
        ctx.fill();
      }, { x, y, scale: v.scale });
    }
  }
  if (node.type === 'ellipse') {
    ctx.save();
    drawEllipseStrokes(ctx, node, x, y, w, h, v.scale);
    ctx.restore();
  } else if (node.type === 'rect') {
    ctx.save();
    drawBoxStrokes(ctx, node, x, y, w, h, v.scale);
    ctx.restore();
  }
  ctx.restore();
}

/**
 * 路径文字：在节点局部坐标里逐字铺排，沿最长轮廓的切线旋转。
 * 字体尺寸和偏移都用节点局部单位，缩放画布时随节点一起缩放。
 */
function drawVectorPathText(ctx: CanvasRenderingContext2D, node: SceneNode) {
  const text = node.pathText;
  if (!text) return;
  const contours = nodePathContours(node);
  if (contours.length === 0) return;
  const route = pathTextRoute(contours);
  if (route.total <= 0) return;
  const fontSize = Math.max(1, node.pathTextFontSize ?? 32);
  const family = node.fontFamily ?? '"Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif';
  ctx.save();
  ctx.font = `${node.italic ? 'italic ' : ''}${node.fontWeight ?? 500} ${fontSize}px ${family}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const measure = (char: string) => ctx.measureText(char).width;
  const placements = pathTextPlacements(text, route, {
    measure,
    spacing: node.pathTextSpacing ?? 0,
    offset: node.pathTextOffset ?? 0,
    align: node.pathTextAlign ?? 'start',
  });
  const paint = node.fills?.find((item) => isPaintVisible(item));
  if (paint) setFillStyle(ctx, paint, { x: 0, y: 0, scale: 1 });
  else ctx.fillStyle = node.strokes?.[0]?.color ?? '#E7DFCC';
  const side = node.pathTextSide === 'right' ? 1 : -1;
  for (const glyph of placements) {
    const normal = side * fontSize * 0.56;
    const nx = -Math.sin(glyph.angle) * normal;
    const ny = Math.cos(glyph.angle) * normal;
    ctx.save();
    ctx.translate(glyph.x + nx, glyph.y + ny);
    ctx.rotate(glyph.angle);
    ctx.fillText(glyph.char, -glyph.advance / 2, 0);
    ctx.restore();
  }
  ctx.restore();
}

/** 按描边数组从底层往顶层绘制；路径箭头、可变宽度和三角头逐条按自身颜色处理。 */
function drawVectorStrokes(
  ctx: CanvasRenderingContext2D,
  node: SceneNode,
  path: Path2D,
  contours: PathContour[],
): number {
  const strokes = node.strokes ?? [];
  const topStroke = strokes.find((stroke) => stroke.visible !== false && stroke.width > 0 && stroke.opacity > 0);
  let painted = 0;
  for (let index = strokes.length - 1; index >= 0; index -= 1) {
    const stroke = strokes[index];
    if (!stroke || stroke.visible === false || stroke.width <= 0 || stroke.opacity <= 0) continue;
    ctx.save();
    const profilePainted = contours.length > 0 && paintProfileStroke(ctx, node, contours, stroke);
    if (!profilePainted && !paintStroke(ctx, stroke)) {
      ctx.restore();
      continue;
    }
    if (!profilePainted) ctx.stroke(path);
    if (stroke.startArrow || stroke.endArrow) {
      ctx.fillStyle = stroke.color;
      ctx.globalAlpha = node.opacity * stroke.opacity;
      const anchors = contours.length > 0
        ? contours.flatMap((contour) => (contour.closed ? [] : contour.anchors))
        : node.pathAnchors ?? [];
      // 多轮廓时逐条轮廓单独画端点箭头；单条时按整条锚点链画。
      const routes = contours.length > 0
        ? contours.filter((contour) => !contour.closed && contour.anchors.length >= 2)
        : anchors.length >= 2
          ? [{ anchors, closed: false }]
          : [];
      for (const route of routes) {
        for (const where of ['start', 'end'] as const) {
          if (!(where === 'start' ? stroke.startArrow : stroke.endArrow)) continue;
          const arrowWidth = stroke.widthProfile
            ? stroke.width * profileRatioAt(stroke.widthProfile, where === 'start' ? 0 : 1)
            : stroke.width;
          const points = strokeArrowPoints(route.anchors, where, arrowWidth);
          if (points) ctx.fill(new Path2D(arrowPathData(points)));
        }
      }
    }
    ctx.restore();
    painted += 1;
  }
  if (topStroke && node.shapeKind === 'arrow' && node.arrowHeadData) {
    ctx.save();
    ctx.globalAlpha = node.opacity * topStroke.opacity;
    ctx.fillStyle = topStroke.color;
    ctx.fill(new Path2D(node.arrowHeadData));
    ctx.restore();
  }
  return painted;
}

function drawVectorPath(
  ctx: CanvasRenderingContext2D,
  doc: GromaDoc,
  node: SceneNode,
  ox: number,
  oy: number,
  v: Viewport,
) {
  if (!node.pathData) return;
  const x = (ox + node.x) * v.scale + v.x;
  const y = (oy + node.y) * v.scale + v.y;
  const w = node.w * v.scale;
  const h = node.h * v.scale;
  const sourceW = Math.max(0.01, node.pathW ?? node.w);
  const sourceH = Math.max(0.01, node.pathH ?? node.h);
  const sx = (node.w / sourceW) * v.scale;
  const sy = (node.h / sourceH) * v.scale;

  ctx.save();
  ctx.globalAlpha = node.opacity;
  const pivot = rotationPivot(node);
  ctx.translate(x + w * pivot.x, y + h * pivot.y);
  if (node.rotation) ctx.rotate((node.rotation * Math.PI) / 180);
  ctx.scale(sx, sy);
  ctx.translate(-pivot.x * sourceW, -pivot.y * sourceH);
  const contours = node.pathContours?.length ? nodePathContours(node) : [];
  if (contours.length > 0) {
    // 布尔结果已经是一个标准矩形时，直接按“一个整体矩形”加圆角；
    // 不再把四条直边上的锚点逐个当角处理。
    if (booleanRectShape(node)) {
      const radius = Math.min(Math.max(0, node.cornerRadius ?? 0), Math.max(0.01, Math.min(sourceW, sourceH) / 2));
      const path = new Path2D(cornerPathData(0, 0, sourceW, sourceH, [radius, radius, radius, radius]));
      if ((hasVisibleFill(node) || node.imageFill) && !drawPathImageFill(ctx, doc, node, sourceW, sourceH, path, node.fillRule ?? 'nonzero')) {
        paintFillStack(ctx, node, () => {
          ctx.fill(path, node.fillRule ?? 'nonzero');
        });
      }
      drawVectorStrokes(ctx, node, path, contours);
      drawVectorPathText(ctx, node);
      ctx.restore();
      return;
    }
    const radius =
      node.type === 'boolean'
        ? Math.min(Math.max(0, node.cornerRadius ?? 0), Math.max(0, Math.min(node.w, node.h) / 2))
        : 0;
    const closed = contours.filter((contour) => contour.closed && contour.anchors.length >= 3);
    const closedData = closed
      .map((contour) =>
        node.type === 'boolean'
          ? roundedBooleanContourPathData(contour.anchors, true, radius)
          : roundedContourPathData(contour.anchors, true, radius),
      )
      .filter(Boolean)
      .join(' ');
    const allData = contours.map((contour) => penPathData(contour.anchors, contour.closed)).filter(Boolean).join(' ');
    if ((hasVisibleFill(node) || node.imageFill) && closedData) {
      const path = new Path2D(closedData);
      if (!drawPathImageFill(ctx, doc, node, sourceW, sourceH, path, node.fillRule ?? 'nonzero')) {
        paintFillStack(ctx, node, () => {
          ctx.fill(path, node.fillRule ?? 'nonzero');
        });
      }
    }
    if (allData) drawVectorStrokes(ctx, node, new Path2D(allData), contours);
    drawVectorPathText(ctx, node);
    ctx.restore();
    return;
  }
  const path = new Path2D(node.pathData);
  if (hasVisibleFill(node) || node.imageFill) {
    if (!drawPathImageFill(ctx, doc, node, sourceW, sourceH, path, node.fillRule ?? 'nonzero')) {
      paintFillStack(ctx, node, () => {
        ctx.fill(path, node.fillRule ?? 'nonzero');
      });
    }
  }
  drawVectorStrokes(ctx, node, path, []);
  drawVectorPathText(ctx, node);
  ctx.restore();
}

function rasterSize(src: CanvasImageSource): { w: number; h: number } {
  const value = src as unknown as { naturalWidth?: number; naturalHeight?: number; width?: number; height?: number };
  return { w: Number(value.naturalWidth || value.width) || 0, h: Number(value.naturalHeight || value.height) || 0 };
}

function drawImageNode(
  ctx: CanvasRenderingContext2D,
  doc: GromaDoc,
  node: SceneNode,
  ox: number,
  oy: number,
  v: Viewport,
  cropPreviewId?: string | null,
) {
  const x = (ox + node.x) * v.scale + v.x;
  const y = (oy + node.y) * v.scale + v.y;
  const w = node.w * v.scale;
  const h = node.h * v.scale;
  const asset = node.assetId ? doc.assets?.[node.assetId] : undefined;
  const raw = asset ? getAssetImage(asset.id) : null;
  const image = asset && raw ? adjustedAssetImage(asset.id, raw, node.imageAdjust) : null;

  ctx.save();
  ctx.globalAlpha = node.opacity;
  applyNodeRotation(ctx, node, x, y, w, h);
  if (hasCornerRadii(node)) {
    nodeRoundRect(ctx, node, x, y, w, h, v.scale);
    ctx.clip();
  }
  const size = image ? rasterSize(image) : { w: 0, h: 0 };
  if (image && size.w > 0 && size.h > 0) {
    const crop = cropPreviewId === node.id ? FULL_IMAGE_CROP : imageCropOf(node);
    const source = imageSourceRect(size.w, size.h, crop);
    ctx.drawImage(image, source.x, source.y, source.w, source.h, x, y, w, h);
  } else {
    ctx.fillStyle = '#F1EFE9';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(34, 28, 0, 0.22)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(x + 0.5, y + 0.5, Math.max(0, w - 1), Math.max(0, h - 1));
    if (w > 52 && h > 22) {
      ctx.setLineDash([]);
      ctx.fillStyle = '#6D685E';
      ctx.font = '11px "Segoe UI", "Microsoft YaHei UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(asset ? '图片加载中' : '图片缺失', x + w / 2, y + h / 2, Math.max(1, w - 12));
    }
    if (asset) requestImageAsset(asset);
  }
  ctx.restore();

  if (node.strokes?.length) {
    ctx.save();
    ctx.globalAlpha = node.opacity;
    applyNodeRotation(ctx, node, x, y, w, h);
    drawBoxStrokes(ctx, node, x, y, w, h, v.scale);
    ctx.restore();
  }
}

function drawSlice(
  ctx: CanvasRenderingContext2D,
  node: SceneNode,
  ox: number,
  oy: number,
  v: Viewport,
  opts: InternalDrawOptions,
) {
  if (opts.exporting) return;
  const x = (ox + node.x) * v.scale + v.x;
  const y = (oy + node.y) * v.scale + v.y;
  const w = node.w * v.scale;
  const h = node.h * v.scale;
  if (w < 2 || h < 2) return;

  ctx.save();
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(15, 118, 110, 0.055)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#0F766E';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 3]);
  ctx.strokeRect(x + 0.5, y + 0.5, Math.max(1, w - 1), Math.max(1, h - 1));
  ctx.setLineDash([]);

  if (v.scale >= 0.24) {
    const label = node.name;
    ctx.font = '600 11px "Segoe UI", "Microsoft YaHei UI", sans-serif';
    const labelW = Math.min(Math.max(48, ctx.measureText(label).width + 14), Math.max(1, w - 8));
    const labelH = 17;
    if (w > 60 && h > 28) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.fillRect(x + 5, y + 5, labelW, labelH);
      ctx.strokeStyle = 'rgba(15, 118, 110, 0.42)';
      ctx.strokeRect(x + 5.5, y + 5.5, Math.max(1, labelW - 1), labelH - 1);
      ctx.fillStyle = '#0F766E';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(label, x + 10, y + 14);
    }
  }
  ctx.restore();
}

function maskPath(
  doc: GromaDoc,
  mask: SceneNode,
  v: Viewport,
  ox: number,
  oy: number,
): Path2D | null {
  const rings = nodeWorldRings(doc, mask);
  if (rings.length === 0) return null;
  const path = new Path2D();
  for (const ring of rings) {
    if (ring.length < 3) continue;
    path.moveTo((ring[0][0] + ox) * v.scale + v.x, (ring[0][1] + oy) * v.scale + v.y);
    for (let index = 1; index < ring.length; index += 1) {
      path.lineTo((ring[index][0] + ox) * v.scale + v.x, (ring[index][1] + oy) * v.scale + v.y);
    }
    path.closePath();
  }
  return path;
}

function clipToMask(
  ctx: CanvasRenderingContext2D,
  doc: GromaDoc,
  mask: SceneNode,
  v: Viewport,
  ox: number,
  oy: number,
): boolean {
  const path = maskPath(doc, mask, v, ox, oy);
  if (!path) return false;
  ctx.clip(path, 'evenodd');
  return true;
}

function luminanceToAlpha(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const image = ctx.getImageData(0, 0, width, height);
  const data = image.data;
  for (let index = 0; index < data.length; index += 4) {
    const alpha = data[index + 3] / 255;
    const luminance = (0.2126 * data[index] + 0.7152 * data[index + 1] + 0.0722 * data[index + 2]) / 255;
    data[index] = 0;
    data[index + 1] = 0;
    data[index + 2] = 0;
    data[index + 3] = Math.round(255 * luminance * alpha);
  }
  ctx.putImageData(image, 0, 0);
}

/** 蒙版羽化：整块蒙版 alpha 做一次高斯模糊，边缘变软。 */
function applyMaskFeather(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  sigma: number,
) {
  if (sigma <= 0) return;
  const src = document.createElement('canvas');
  src.width = width;
  src.height = height;
  const srcCtx = src.getContext('2d');
  if (!srcCtx) return;
  srcCtx.drawImage(ctx.canvas, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, width, height);
  ctx.filter = `blur(${sigma}px)`;
  ctx.drawImage(src, 0, 0);
  ctx.filter = 'none';
}

/** Alpha/亮度蒙版需要先把上方兄弟画进离屏层，再按蒙版像素做 destination-in。 */
interface MaskCanvasSlot {
  layer: HTMLCanvasElement;
  mask: HTMLCanvasElement;
  width: number;
  height: number;
}

/**
 * 离屏层按容器深度复用：同一帧不会为每个蒙版反复分配整张窗口大小的 canvas；
 * 嵌套蒙版由更深一层拿到独立槽位，不会互相覆盖。
 */
const maskCanvasSlots = new Map<number, MaskCanvasSlot>();

function maskCanvasSlot(depth: number, width: number, height: number): MaskCanvasSlot {
  let slot = maskCanvasSlots.get(depth);
  if (!slot) {
    slot = {
      layer: document.createElement('canvas'),
      mask: document.createElement('canvas'),
      width: 0,
      height: 0,
    };
    maskCanvasSlots.set(depth, slot);
  }
  if (slot.width !== width || slot.height !== height) {
    slot.layer.width = width;
    slot.layer.height = height;
    slot.mask.width = width;
    slot.mask.height = height;
    slot.width = width;
    slot.height = height;
  }
  for (const canvas of [slot.layer, slot.mask]) {
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('离屏蒙版 canvas 不可用');
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';
    context.clearRect(0, 0, width, height);
  }
  return slot;
}

function drawPixelMaskedChildren(
  ctx: CanvasRenderingContext2D,
  doc: GromaDoc,
  parent: SceneNode,
  mask: SceneNode,
  startIndex: number,
  ox: number,
  oy: number,
  v: Viewport,
  opts: InternalDrawOptions,
  bounds: WorldBounds | null | undefined,
  depth: number,
): boolean {
  const source = ctx.canvas;
  if (!source || typeof document === 'undefined' || typeof ctx.getTransform !== 'function') return false;
  const width = source.width;
  const height = source.height;
  if (width <= 0 || height <= 0) return false;

  let slot: MaskCanvasSlot;
  try {
    slot = maskCanvasSlot(depth, width, height);
  } catch {
    return false;
  }
  const transform = ctx.getTransform();
  const layerCtx = slot.layer.getContext('2d', { willReadFrequently: true });
  const maskCtx = slot.mask.getContext('2d', { willReadFrequently: true });
  if (!layerCtx || !maskCtx) return false;
  layerCtx.setTransform(transform);
  layerCtx.globalAlpha = ctx.globalAlpha;
  for (let index = startIndex; index < parent.children.length; index += 1) {
    const child = doc.nodes[parent.children[index]];
    if (!child || child.isMask) continue;
    drawNode(layerCtx, doc, child, ox, oy, v, opts, bounds, depth);
  }

  maskCtx.setTransform(transform);
  if (maskRenderType(mask) === 'luminance') {
    drawNode(maskCtx, doc, mask, ox, oy, v, opts, bounds, depth);
    luminanceToAlpha(maskCtx, width, height);
  } else if (maskNeedsPixels(mask) || hasVisibleFill(mask)) {
    drawNode(maskCtx, doc, mask, ox, oy, v, opts, bounds, depth);
  } else {
    // 空填充的蒙版没有像素，补一块纯色填充后再走同一条绘制管线，保证坐标与蒙版一致。
    drawNode(maskCtx, doc, {
      ...mask,
      fills: [{ type: 'solid', color: '#000000', opacity: 1 }],
      strokes: [],
    }, ox, oy, v, opts, bounds, depth);
  }
  const feather = Math.max(0, mask.maskFeather ?? 0);
  const expand = mask.maskExpand ?? 0;
  if (feather > 0 || expand !== 0) {
    const scale = v.scale;
    maskCtx.setTransform(1, 0, 0, 1, 0, 0);
    if (expand !== 0) {
      applyMaskMorphology(maskCtx, width, height, Math.abs(expand) * scale, expand > 0);
    }
    // 与 SVG 导出保持一致：羽化值取半作为高斯 sigma，1px 羽化 ≈ 1px 软化过渡。
    if (feather > 0) applyMaskFeather(maskCtx, width, height, feather * 0.5 * scale);
  }

  layerCtx.setTransform(1, 0, 0, 1, 0, 0);
  layerCtx.globalCompositeOperation = 'destination-in';
  layerCtx.drawImage(slot.mask, 0, 0);

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(slot.layer, 0, 0);
  ctx.restore();
  return true;
}

function drawChildren(
  ctx: CanvasRenderingContext2D,
  doc: GromaDoc,
  node: SceneNode,
  ox: number,
  oy: number,
  v: Viewport,
  opts: InternalDrawOptions,
  bounds: WorldBounds | null | undefined,
  depth: number,
) {
  if (depth >= (opts.maxDepth ?? Infinity)) return;
  const maskIndex = maskIndexForParent(doc, node);
  if (maskIndex < 0) {
    for (const index of childStackIndices(node)) {
      const child = doc.nodes[node.children[index]];
      if (!child || child.isMask) continue;
      drawNode(ctx, doc, child, ox, oy, v, opts, bounds, depth);
    }
    return;
  }
  const edge = maskIndex;
  for (let index = 0; index < edge; index += 1) {
    const child = doc.nodes[node.children[index]];
    if (!child || child.isMask) continue;
    drawNode(ctx, doc, child, ox, oy, v, opts, bounds, depth);
  }
  if (maskIndex < 0) return;
  const mask = doc.nodes[node.children[maskIndex]];
  if (!mask) return;
  ctx.save();
  const pixelMasked =
    (maskRenderType(mask) !== 'geometry' || maskNeedsPixels(mask) || Math.max(0, mask.maskFeather ?? 0) > 0 || (mask.maskExpand ?? 0) !== 0) &&
    drawPixelMaskedChildren(ctx, doc, node, mask, maskIndex + 1, ox, oy, v, opts, bounds, depth);
  if (!pixelMasked) {
    clipToMask(ctx, doc, mask, v, ox, oy);
    for (let index = maskIndex + 1; index < node.children.length; index += 1) {
      const child = doc.nodes[node.children[index]];
      if (!child || child.isMask) continue;
      drawNode(ctx, doc, child, ox, oy, v, opts, bounds, depth);
    }
  }
  ctx.restore();
}

function drawNodeCore(
  ctx: CanvasRenderingContext2D,
  doc: GromaDoc,
  node: SceneNode,
  ox: number,
  oy: number,
  v: Viewport,
  opts: InternalDrawOptions,
  bounds: WorldBounds | null | undefined,
  depth: number,
) {
  if (node.type === 'frame') {
    drawFrame(ctx, doc, node, ox, oy, v, opts, bounds, depth);
  } else if (node.type === 'section') {
    drawSection(ctx, doc, node, ox, oy, v, opts, bounds, depth);
  } else if (node.type === 'slice') {
    drawSlice(ctx, node, ox, oy, v, opts);
  } else if (node.type === 'path' || node.type === 'boolean') {
    drawVectorPath(ctx, doc, node, ox, oy, v);
  } else if (node.type === 'image') {
    drawImageNode(ctx, doc, node, ox, oy, v, opts.cropPreviewId);
  } else if (node.type === 'rect' || node.type === 'ellipse' || node.type === 'text') {
    drawShape(ctx, doc, node, ox, oy, v);
  } else if (depth < (opts.maxDepth ?? Infinity)) {
    ctx.save();
    ctx.globalAlpha = node.opacity;
    drawChildren(ctx, doc, node, ox + node.x, oy + node.y, v, opts, bounds, depth + 1);
    ctx.restore();
  }
}

/**
 * 背景模糊：先把节点轮廓内已有的画面截图并模糊，再让节点自身内容叠上去。
 * 这里用整张画布快照，保证画板、图片和已绘制的兄弟层都进入背景。
 */
function drawBackgroundBlur(
  ctx: CanvasRenderingContext2D,
  node: SceneNode,
  x: number,
  y: number,
  w: number,
  h: number,
  scale: number,
  blur: number,
) {
  const snapshot = document.createElement('canvas');
  snapshot.width = ctx.canvas.width;
  snapshot.height = ctx.canvas.height;
  const snapCtx = snapshot.getContext('2d');
  if (!snapCtx || snapshot.width < 1 || snapshot.height < 1) return;
  snapCtx.drawImage(ctx.canvas, 0, 0);
  const transform = ctx.getTransform();
  const cssWidth = snapshot.width / Math.max(0.01, Math.abs(transform.a));
  const cssHeight = snapshot.height / Math.max(0.01, Math.abs(transform.d));
  ctx.save();
  if (node.type === 'ellipse') {
    ctx.beginPath();
    traceEllipseArc(ctx, x + w / 2, y + h / 2, w / 2, h / 2, ellipseArcOf(node));
  } else {
    nodeRoundRect(ctx, node, x, y, w, h, scale);
  }
  ctx.clip();
  ctx.filter = `blur(${Math.max(0, blur)}px)`;
  ctx.drawImage(snapshot, 0, 0, snapshot.width, snapshot.height, 0, 0, cssWidth, cssHeight);
  ctx.restore();
}

/**
 * 效果层把节点先画到离屏画布，再在主画布上投影/模糊。
 * 这样圆角矩形、文字、图片、画板与组合的轮廓都按同一份 alpha 处理，
 * 不会出现 Canvas 原生阴影只跟第一笔 fill 走的错位。
 */
function drawNodeWithEffects(
  ctx: CanvasRenderingContext2D,
  doc: GromaDoc,
  node: SceneNode,
  ox: number,
  oy: number,
  v: Viewport,
  opts: InternalDrawOptions,
  bounds: WorldBounds | null | undefined,
  depth: number,
  effects: ReturnType<typeof activeEffects>,
) {
  const x = (ox + node.x) * v.scale + v.x;
  const y = (oy + node.y) * v.scale + v.y;
  const w = node.w * v.scale;
  const h = node.h * v.scale;
  const pad = Math.max(effectsPadding(effects), nodeStrokeBleed(node) * v.scale + 1);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    drawNodeCore(ctx, doc, node, ox, oy, v, opts, bounds, depth);
    return;
  }
  const backgroundBlur = effects.find((effect) => effect.type === 'background-blur');
  if (backgroundBlur && backgroundBlur.type === 'background-blur') {
    drawBackgroundBlur(ctx, node, x, y, w, h, v.scale, backgroundBlur.blur);
    opts.stats.shadowPasses += 1;
  }
  const left = Math.floor(x - pad);
  const top = Math.floor(y - pad);
  const width = Math.ceil(w + pad * 2);
  const height = Math.ceil(h + pad * 2);
  const maxScale = Math.min(4096 / Math.max(1, width), 4096 / Math.max(1, height));
  const scale = Math.max(0.25, Math.min(opts.effectScale ?? 1, maxScale));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const layer = canvas.getContext('2d');
  if (!layer) {
    drawNodeCore(ctx, doc, node, ox, oy, v, opts, bounds, depth);
    return;
  }
  layer.setTransform(scale, 0, 0, scale, 0, 0);
  layer.translate(-left, -top);
  drawNodeCore(layer, doc, node, ox, oy, v, { ...opts, effectsLayer: true }, bounds, depth);

  // 噪点：铺一层颗粒，用 source-atop 只落在节点已画出的像素上（含圆角与描边）。
  for (const effect of effects) {
    if (effect.type !== 'noise' || effect.opacity <= 0) continue;
    const tile = noiseTileCanvas({ size: effect.size, density: effect.density, color: effect.color });
    if (!tile) continue;
    const pattern = layer.createPattern(tile, 'repeat');
    if (!pattern) continue;
    layer.save();
    layer.globalCompositeOperation = 'source-atop';
    layer.globalAlpha = Math.max(0, Math.min(1, effect.opacity));
    layer.fillStyle = pattern;
    layer.fillRect(left, top, width, height);
    layer.restore();
    opts.stats.shadowPasses += 1;
  }

  const layerBlur = effectsFilter(effects);
  const innerLayers: HTMLCanvasElement[] = [];
  for (const effect of effects) {
    if (effect.type === 'inner-shadow') {
      const inner = document.createElement('canvas');
      inner.width = canvas.width;
      inner.height = canvas.height;
      const innerCtx = inner.getContext('2d');
      if (!innerCtx) continue;
      innerCtx.fillStyle = shadowColor(effect);
      innerCtx.fillRect(0, 0, inner.width, inner.height);
      innerCtx.globalCompositeOperation = 'destination-out';
      const innerSpread = effectSpread(effect);
      let hole = canvas;
      if (innerSpread !== 0) {
        const holeCanvas = document.createElement('canvas');
        holeCanvas.width = canvas.width;
        holeCanvas.height = canvas.height;
        const holeCtx = holeCanvas.getContext('2d');
        if (holeCtx) {
          holeCtx.drawImage(canvas, 0, 0);
          applyMaskMorphology(
            holeCtx,
            holeCanvas.width,
            holeCanvas.height,
            Math.max(1, Math.abs(innerSpread) * scale),
            innerSpread > 0,
          );
          hole = holeCanvas;
        }
      }
      innerCtx.filter = `blur(${Math.max(0, effect.blur) * scale}px)`;
      innerCtx.drawImage(hole, effect.x * scale, effect.y * scale);
      innerCtx.filter = 'none';
      innerCtx.globalCompositeOperation = 'destination-in';
      innerCtx.drawImage(canvas, 0, 0);
      innerLayers.push(inner);
      opts.stats.shadowPasses += 1;
      continue;
    }
    if (effect.type !== 'drop-shadow') continue;
    const shadow = document.createElement('canvas');
    shadow.width = canvas.width;
    shadow.height = canvas.height;
    const shadowCtx = shadow.getContext('2d');
    if (!shadowCtx) continue;
    shadowCtx.drawImage(canvas, 0, 0);
    const spread = effectSpread(effect);
    if (spread !== 0) {
      applyMaskMorphology(
        shadowCtx,
        shadow.width,
        shadow.height,
        Math.max(1, Math.abs(spread) * scale),
        spread > 0,
      );
    }
    shadowCtx.globalCompositeOperation = 'source-in';
    shadowCtx.fillStyle = shadowColor(effect);
    shadowCtx.fillRect(0, 0, shadow.width, shadow.height);
    ctx.save();
    ctx.filter = layerBlur ? `blur(${Math.max(0, effect.blur)}px) ${layerBlur}` : `blur(${Math.max(0, effect.blur)}px)`;
    ctx.drawImage(shadow, left + effect.x, top + effect.y, width, height);
    ctx.restore();
    opts.stats.shadowPasses += 1;
  }

  ctx.save();
  if (layerBlur) ctx.filter = layerBlur;
  ctx.drawImage(canvas, left, top, width, height);
  ctx.restore();
  for (const inner of innerLayers) {
    ctx.drawImage(inner, left, top, width, height);
  }
}

function materialTraceShape(ctx: CanvasRenderingContext2D, node: SceneNode, x: number, y: number, w: number, h: number, scale: number) {
  if (node.type === 'ellipse') {
    traceEllipseArc(ctx, x + w / 2, y + h / 2, w / 2, h / 2, ellipseArcOf(node));
    return;
  }
  if (node.type === 'path' || node.type === 'boolean') {
    if (booleanRectShape(node)) {
      nodeRoundRect(ctx, node, x, y, w, h, scale);
      return;
    }
    const sourceW = Math.max(0.01, node.pathW ?? node.w);
    const sourceH = Math.max(0.01, node.pathH ?? node.h);
    const contours = nodePathContours(node);
    const closed = contours.filter((contour) => contour.closed && contour.anchors.length >= 3);
    const contourData = closed.map((contour) => penPathData(contour.anchors, true)).filter(Boolean).join(' ');
    const data = node.pathData ?? contourData;
    const fallback = node.pathData ?? '';
    if (!data && !fallback) {
      // 开放路径没有可填充面积，退回包围盒，避免材质整块消失。
      nodeRoundRect(ctx, node, x, y, w, h, scale);
      return;
    }
    const pivot = rotationPivot(node);
    ctx.save();
    ctx.translate(x + w * pivot.x, y + h * pivot.y);
    ctx.scale(w / sourceW, h / sourceH);
    ctx.translate(-pivot.x * sourceW, -pivot.y * sourceH);
    ctx.fill(new Path2D(data || fallback), node.fillRule ?? 'nonzero');
    ctx.restore();
    return;
  }
  nodeRoundRect(ctx, node, x, y, w, h, scale);
}

function captureBackdrop(ctx: CanvasRenderingContext2D): HTMLCanvasElement | null {
  if (ctx.canvas.width < 1 || ctx.canvas.height < 1) return null;
  const canvas = document.createElement('canvas');
  canvas.width = ctx.canvas.width;
  canvas.height = ctx.canvas.height;
  const snap = canvas.getContext('2d');
  if (!snap) return null;
  snap.drawImage(ctx.canvas, 0, 0);
  return canvas;
}

/** 材质只落在可闭合的形状上；文本和组按包围盒不参与，避免把字形当矩形。 */
function materialEligible(node: SceneNode): boolean {
  return (
    node.type === 'frame' ||
    node.type === 'rect' ||
    node.type === 'ellipse' ||
    node.type === 'image' ||
    node.type === 'path' ||
    node.type === 'boolean'
  );
}

function drawMaterialOverlay(
  ctx: CanvasRenderingContext2D,
  node: SceneNode,
  x: number,
  y: number,
  w: number,
  h: number,
  scale: number,
  backdrop: HTMLCanvasElement | null,
  interactive = false,
) {
  if (!backdrop || !materialEligible(node)) return;
  ctx.save();
  applyNodeRotation(ctx, node, x, y, w, h);
  drawMaterialStack(
    ctx,
    node,
    x,
    y,
    w,
    h,
    Math.max(1, Math.abs(ctx.getTransform().a)),
    scale,
    backdrop,
    (materialCtx) => materialTraceShape(materialCtx, node, x, y, w, h, scale),
    interactive,
  );
  // 材质铺在描边之上会在玻璃与描边交界留一圈“描边被染色的环”，
  // 矩形/椭圆这类规则形状在材质之后再压一次原始描边，交界就干净了。
  redrawStrokesAfterMaterial(ctx, node, x, y, w, h, scale);
  ctx.restore();
}

/** 材质覆盖后补画规则形状的描边（路径形状描边仍由原渲染负责）。 */
function redrawStrokesAfterMaterial(
  ctx: CanvasRenderingContext2D,
  node: SceneNode,
  x: number,
  y: number,
  w: number,
  h: number,
  scale: number,
) {
  const strokes = (node.strokes ?? []).filter(
    (stroke) => stroke.visible !== false && stroke.width > 0 && stroke.opacity > 0,
  );
  if (strokes.length === 0 || node.type === 'path' || node.type === 'boolean' || node.type === 'text') return;
  ctx.save();
  for (let index = strokes.length - 1; index >= 0; index -= 1) {
    const stroke = strokes[index];
    if (!paintStroke(ctx, stroke)) continue;
    ctx.beginPath();
    if (node.type === 'ellipse') {
      traceEllipseArc(ctx, x + w / 2, y + h / 2, w / 2, h / 2, ellipseArcOf(node));
    } else {
      nodeRoundRect(ctx, node, x, y, w, h, scale);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function collectOverviewRefs(doc: GromaDoc, node: SceneNode): SceneNode[] {
  const out: SceneNode[] = [];
  const stack: SceneNode[] = [node];
  while (stack.length) {
    const current = stack.pop() as SceneNode;
    out.push(current);
    for (let i = current.children.length - 1; i >= 0; i -= 1) {
      const child = doc.nodes[current.children[i]];
      if (child) stack.push(child);
    }
  }
  return out;
}

function overviewRefsMatch(doc: GromaDoc, node: SceneNode, refs: SceneNode[]): boolean {
  let index = 0;
  const stack: SceneNode[] = [node];
  while (stack.length) {
    const current = stack.pop() as SceneNode;
    if (refs[index] !== current) return false;
    index += 1;
    for (let i = current.children.length - 1; i >= 0; i -= 1) {
      const child = doc.nodes[current.children[i]];
      if (!child) return false;
      stack.push(child);
    }
  }
  return index === refs.length;
}

function drawOverviewFrameBitmap(
  ctx: CanvasRenderingContext2D,
  doc: GromaDoc,
  node: SceneNode,
  x: number,
  y: number,
  w: number,
  h: number,
  v: Viewport,
  opts: InternalDrawOptions,
): boolean {
  const dpr = Math.min(2, Math.max(1, opts.effectScale ?? 1));
  if (typeof document === 'undefined') return false;
  const bucket = Math.min(OVERVIEW_BITMAP_SCALE, Math.max(0.02, Math.floor(v.scale * 20) / 20));
  const key = `${doc.name}\u0000${node.parentId ?? ''}\u0000${node.id}\u0000${bucket.toFixed(2)}\u0000${dpr.toFixed(2)}`;
  let entry = overviewFrameCache.get(key);
  if (entry && overviewRefsMatch(doc, node, entry.refs)) {
    ctx.drawImage(entry.canvas, x, y, w, h);
    return true;
  }
  // 手势中先沿用旧图或画板底色，不在拖拽帧里新建 50 个子节点的小图。
  if (opts.interactive) return false;
  const build = opts.overviewBuild;
  if (build && (build.remaining <= 0 || (build.deadline !== undefined && performance.now() > build.deadline))) {
    opts.stats.overviewPending += 1;
    return false;
  }

  const base = Math.min(2048, Math.max(1, Math.round(node.w * bucket * dpr)));
  const heightPx = Math.min(2048, Math.max(1, Math.round(node.h * bucket * dpr)));
  if (!Number.isFinite(base) || !Number.isFinite(heightPx) || base <= 0 || heightPx <= 0) return false;
  if (!entry && overviewFrameCacheBytes + base * heightPx * 4 > OVERVIEW_BITMAP_BYTES) {
    overviewFrameCache.clear();
    overviewFrameCacheBytes = 0;
  }
  const bytes = base * heightPx * 4;
  if (entry) {
    overviewFrameCacheBytes -= entry.canvas.width * entry.canvas.height * 4;
  }
  const canvas = document.createElement('canvas');
  canvas.width = base;
  canvas.height = heightPx;
  const layer = canvas.getContext('2d');
  if (!layer) return false;
  layer.setTransform(base / Math.max(1, node.w * bucket), 0, 0, heightPx / Math.max(1, node.h * bucket), 0, 0);
  drawFrame(layer, doc, node, 0, 0, {
    x: -node.x * bucket,
    y: -node.y * bucket,
    scale: bucket,
  }, {
    interactive: true,
    hideChrome: true,
    overview: false,
    effectScale: dpr,
    stats: newStats(),
  });
  entry = { canvas, dpr, scale: bucket, refs: collectOverviewRefs(doc, node) };
  overviewFrameCache.set(key, entry);
  overviewFrameCacheBytes += bytes;
  opts.stats.overviewBuilt += 1;
  if (build) build.remaining -= 1;
  ctx.drawImage(entry.canvas, x, y, w, h);
  return true;
}

function canvasBlend(mode: SceneNode['blendMode']): GlobalCompositeOperation | null {
  if (!mode || mode === 'normal' || mode === 'pass-through') return null;
  return mode as GlobalCompositeOperation;
}

const OUTLINE_COLOR = 'rgba(58, 53, 43, 0.55)';
const ALL_SIDE_OFF: { top: boolean; right: boolean; bottom: boolean; left: boolean } = { top: false, right: false, bottom: false, left: false };

function drawTextProxy(
  ctx: CanvasRenderingContext2D,
  node: SceneNode,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const fill = node.fills?.find((item) => item.visible !== false && item.type === 'solid');
  ctx.save();
  ctx.globalAlpha = node.opacity;
  ctx.fillStyle = fill && fill.type === 'solid' ? fill.color : 'rgba(58, 53, 43, 0.62)';
  const barH = Math.max(0.8, Math.min(2, h * 0.58));
  const lines = h >= 5 ? Math.min(3, Math.max(1, Math.round(h / 3))) : 1;
  const gap = lines > 1 ? Math.max(0.6, (h - barH) / (lines - 1)) : 0;
  for (let i = 0; i < lines; i += 1) {
    const width = i === lines - 1 && lines > 1 ? w * 0.64 : w;
    ctx.fillRect(x, y + (i === 0 ? 0 : barH + gap * (i - 1)), Math.max(0.8, width), barH);
  }
  ctx.restore();
}

/**
 * 轮廓视图：不铺任何填充、图片与效果，只描 1px 边。
 * 画板/区块仍裁剪子层，文字与图片用外框表示，矢量直接描真实路径。
 */
function drawOutlineNode(
  ctx: CanvasRenderingContext2D,
  doc: GromaDoc,
  node: SceneNode,
  ox: number,
  oy: number,
  v: Viewport,
  opts: InternalDrawOptions,
  bounds: WorldBounds | null | undefined,
  depth: number,
) {
  if (!node.visible || opts.hiddenIds?.has(node.id)) return;
  if (node.type !== 'page' && node.type !== 'group' && !intersects(ox + node.x, oy + node.y, node.w, node.h, bounds)) return;
  const x = (ox + node.x) * v.scale + v.x;
  const y = (oy + node.y) * v.scale + v.y;
  const w = node.w * v.scale;
  const h = node.h * v.scale;

  if (node.type === 'page' || node.type === 'group') {
    if (node.type === 'group' && node.rotation) {
      ctx.save();
      const pivot = rotationPivot(node);
      ctx.translate(x + w * pivot.x, y + h * pivot.y);
      ctx.rotate((node.rotation * Math.PI) / 180);
      ctx.translate(-w * pivot.x, -h * pivot.y);
      drawChildren(ctx, doc, node, ox + node.x, oy + node.y, v, opts, bounds, depth + 1);
      ctx.restore();
      return;
    }
    drawChildren(ctx, doc, node, ox + node.x, oy + node.y, v, opts, bounds, depth + 1);
    return;
  }
  if (node.type === 'slice') return;
  if (w <= 0 || h <= 0) return;

  ctx.save();
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.lineWidth = 1;
  ctx.setLineDash([]);
  ctx.lineJoin = 'miter';
  if (node.rotation && node.type !== 'path' && node.type !== 'boolean') {
    const pivot = rotationPivot(node);
    ctx.translate(x + w * pivot.x, y + h * pivot.y);
    ctx.rotate((node.rotation * Math.PI) / 180);
    ctx.translate(-w * pivot.x, -h * pivot.y);
  }

  if (node.type === 'frame' || node.type === 'section') {
    if (node.type === 'frame') {
      nodeRoundRect(ctx, node, x, y, w, h, v.scale);
      ctx.stroke();
      ctx.beginPath();
      nodeRoundRect(ctx, node, x, y, w, h, v.scale);
      ctx.clip();
    } else {
      ctx.strokeRect(x, y, w, h);
    }
    drawChildren(ctx, doc, node, ox + node.x, oy + node.y, v, opts, bounds, depth + 1);
    ctx.restore();
    return;
  }

  if (node.type === 'text') {
    ctx.strokeRect(x, y, w, h);
    const lineHeight = Math.max(8, (node.lineHeight || (node.fontSize ?? 14) * 1.4) * v.scale);
    ctx.beginPath();
    for (let baseline = y + lineHeight; baseline < y + h; baseline += lineHeight) {
      ctx.moveTo(x, baseline);
      ctx.lineTo(x + w, baseline);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (node.type === 'path' || node.type === 'boolean') {
    const sourceW = Math.max(0.01, node.pathW ?? node.w);
    const sourceH = Math.max(0.01, node.pathH ?? node.h);
    const sx = (node.w / sourceW) * v.scale;
    const sy = (node.h / sourceH) * v.scale;
    const pivot = rotationPivot(node);
    ctx.translate(x + w * pivot.x, y + h * pivot.y);
    if (node.rotation) ctx.rotate((node.rotation * Math.PI) / 180);
    ctx.scale(sx, sy);
    ctx.translate(-pivot.x * sourceW, -pivot.y * sourceH);
    ctx.lineWidth = 1 / Math.max(0.0001, sx);
    const contours = node.pathContours?.length ? nodePathContours(node) : [];
    if (contours.length > 0) {
      const data = contours.map((contour) => penPathData(contour.anchors, contour.closed)).filter(Boolean).join(' ');
      if (data) ctx.stroke(new Path2D(data));
    } else if (node.pathData) {
      ctx.stroke(new Path2D(node.pathData));
    }
    ctx.restore();
    return;
  }

  const pivot = rotationPivot(node);
  ctx.translate(x + w * pivot.x, y + h * pivot.y);
  if (node.rotation) ctx.rotate((node.rotation * Math.PI) / 180);
  ctx.translate(-w * pivot.x, -h * pivot.y);
  if (node.type === 'ellipse') {
    ctx.beginPath();
    traceEllipseArc(ctx, w / 2, h / 2, w / 2, h / 2, ellipseArcOf(node));
    ctx.stroke();
  } else {
    nodeRoundRect(ctx, node, 0, 0, w, h, v.scale);
    ctx.stroke();
  }
  ctx.restore();
}

function drawNode(
  ctx: CanvasRenderingContext2D,
  doc: GromaDoc,
  node: SceneNode,
  ox: number,
  oy: number,
  v: Viewport,
  opts: InternalDrawOptions,
  bounds?: WorldBounds | null,
  depth = 0,
) {
  if (!node.visible) {
    opts.stats.nodesCulled += 1;
    return;
  }
  if (opts.hiddenIds?.has(node.id)) {
    opts.stats.nodesCulled += 1;
    return;
  }
  if (node.type !== 'page' && node.type !== 'group' && !intersects(ox + node.x, oy + node.y, node.w, node.h, bounds)) {
    opts.stats.nodesCulled += 1;
    return;
  }
  if (opts.outline) {
    opts.stats.nodesDrawn += 1;
    drawOutlineNode(ctx, doc, node, ox, oy, v, opts, bounds, depth);
    return;
  }
  const min = opts.minPixelSize;
  const pixelSize = Math.max(node.w * v.scale, node.h * v.scale);
  // 10% 以下按字形画只会得到一团糊块；改用等高色条，边界始终清晰。
  if (node.type === 'text' && v.scale < 0.1 && v.scale > 0 && opts.maxDepth === undefined) {
    const tx = (ox + node.x) * v.scale + v.x;
    const ty = (oy + node.y) * v.scale + v.y;
    drawTextProxy(ctx, node, tx, ty, node.w * v.scale, node.h * v.scale);
    opts.stats.nodesDrawn += 1;
    return;
  }
  if (min !== undefined && min >= 1 && node.type === 'text' && pixelSize > 0 && pixelSize < min) {
    const tx = (ox + node.x) * v.scale + v.x;
    const ty = (oy + node.y) * v.scale + v.y;
    drawTextProxy(ctx, node, tx, ty, node.w * v.scale, node.h * v.scale);
    opts.stats.nodesDrawn += 1;
    return;
  }
  if (
    min &&
    node.type !== 'page' &&
    node.type !== 'frame' &&
    node.type !== 'section' &&
    node.type !== 'group' &&
    (node.type !== 'text' || min < 1)
  ) {
    if (pixelSize > 0 && pixelSize < min) {
      opts.stats.nodesCulled += 1;
      return;
    }
  }
  if (opts.frameBitmap && v.scale <= OVERVIEW_BITMAP_SCALE && node.type === 'frame' && node.rotation === 0 && doc.nodes[node.parentId ?? '']?.type === 'page' && !activeEffects(node).length) {
    const x = (ox + node.x) * v.scale + v.x;
    const y = (oy + node.y) * v.scale + v.y;
    const w = node.w * v.scale;
    const h = node.h * v.scale;
    if (drawOverviewFrameBitmap(ctx, doc, node, x, y, w, h, v, opts)) {
      if (!opts.overview && !opts.hideChrome) {
        // 小图只存内容；中倍总览的边框和画板名仍需清晰可读。
        ctx.save();
        ctx.strokeStyle = 'rgba(34, 28, 0, 0.12)';
        ctx.lineWidth = 1;
        nodeRoundRect(ctx, node, x, y, w, h, v.scale);
        ctx.stroke();
        if (v.scale > 0.05) {
          ctx.font = '12px "Segoe UI", "Microsoft YaHei UI", sans-serif';
          ctx.fillStyle = '#6D685E';
          ctx.textBaseline = 'alphabetic';
          ctx.fillText(node.name, x, y - 8);
        }
        ctx.restore();
      }
      opts.stats.nodesDrawn += 1;
      return;
    }
  }
  opts.stats.nodesDrawn += 1;
  const effects = node.type === 'page' || node.type === 'slice' ? [] : activeEffects(node);
  const materials = !opts.overview && !opts.outline && v.scale >= 0.25 && materialEligible(node) ? activeMaterials(node) : [];
  const x = (ox + node.x) * v.scale + v.x;
  const y = (oy + node.y) * v.scale + v.y;
  const w = node.w * v.scale;
  const h = node.h * v.scale;
  const backdrop = materials.length > 0 ? captureBackdrop(ctx) : null;
  const blend = canvasBlend(node.blendMode);
  if (blend) ctx.save();
  if (blend) ctx.globalCompositeOperation = blend;
  if (effects.length > 0) {
    drawNodeWithEffects(ctx, doc, node, ox, oy, v, opts, bounds, depth, effects);
  } else {
    drawNodeCore(ctx, doc, node, ox, oy, v, opts, bounds, depth);
  }
  if (backdrop) drawMaterialOverlay(ctx, node, x, y, w, h, v.scale, backdrop, opts.interactive === true);
  if (blend) ctx.restore();
}

/** 支持画布圆角手柄的节点类型；布尔组也算圆角形状。 */
export function supportsCornerRadiusHandle(node: SceneNode): boolean {
  return node.type === 'frame' || node.type === 'rect' || node.type === 'image' || node.type === 'boolean';
}

function formatCanvasMeasure(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function strokeSelectionOutline(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha = 1,
  hair = 1,
) {
  ctx.save();
  ctx.setLineDash([]);
  // 亮底上 1px 主色最容易糊，用 2 设备像素半透明描边做隔离，再压 1 设备像素主色。
  // hair 为 1/dpr，保证 1.5x / 2x 屏上仍是清晰的整设备像素。
  ctx.strokeStyle = 'rgba(255, 252, 242, 0.62)';
  ctx.lineWidth = hair * 2;
  ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = `rgba(242, 183, 5, ${alpha})`;
  ctx.lineWidth = hair;
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}

function selectionHandle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  width: number,
  height: number,
) {
  ctx.save();
  ctx.shadowColor = 'rgba(34, 28, 0, 0.16)';
  ctx.shadowBlur = 2;
  ctx.shadowOffsetY = 1;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#B78100';
  ctx.lineWidth = 1;
  if (typeof ctx.roundRect === 'function') {
    ctx.beginPath();
    ctx.roundRect(cx - width / 2, cy - height / 2, width, height, 1.5);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.stroke();
  } else {
    ctx.fillRect(cx - width / 2, cy - height / 2, width, height);
    ctx.shadowColor = 'transparent';
    ctx.strokeRect(cx - width / 2 + 0.5, cy - height / 2 + 0.5, width - 1, height - 1);
  }
  ctx.restore();
}

function selectionCircleHandle(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number) {
  ctx.save();
  ctx.shadowColor = 'rgba(34, 28, 0, 0.16)';
  ctx.shadowBlur = 2;
  ctx.shadowOffsetY = 1;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#B78100';
  ctx.lineWidth = 1;
  if (typeof ctx.arc === 'function') {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.stroke();
  } else {
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.shadowColor = 'transparent';
    ctx.strokeRect(cx - radius + 0.5, cy - radius + 0.5, radius * 2 - 1, radius * 2 - 1);
  }
  ctx.restore();
}

function roundedBadge(  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  top: number,
  background: string,
  textColor = '#FFFFFF',
  borderColor = '',
) {
  ctx.save();
  ctx.font = '600 11px Inter, "Segoe UI", sans-serif';
  const textWidth = typeof ctx.measureText === 'function' ? ctx.measureText(text).width : text.length * 6.2;
  const width = Math.max(34, Math.ceil(textWidth + 12));
  const height = 20;
  const x = Math.round(cx - width / 2);
  const y = Math.round(top);
  ctx.fillStyle = background;
  if (typeof ctx.beginPath === 'function' && typeof ctx.roundRect === 'function') {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 4);
    ctx.fill();
  } else {
    ctx.fillRect(x, y, width, height);
  }
  if (borderColor) {
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    if (typeof ctx.beginPath === 'function' && typeof ctx.roundRect === 'function') {
      ctx.beginPath();
      ctx.roundRect(x + 0.5, y + 0.5, width - 1, height - 1, 4);
      ctx.stroke();
    } else {
      ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
    }
  }
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + width / 2, y + height / 2 + 0.5);
  ctx.restore();
}

/** Figma 式像素网格：只在足够高的缩放级别绘制，避免低倍时糊成一片。 */
export function drawPixelGrid(ctx: CanvasRenderingContext2D, v: Viewport, w: number, h: number) {
  if (v.scale < 6) return;
  const { startX, endX, startY, endY } = pixelGridRange(v, w, h);
  ctx.save();
  ctx.lineWidth = 1;
  for (let wx = startX; wx <= endX; wx += 1) {
    const sx = Math.round(wx * v.scale + v.x) + 0.5;
    ctx.strokeStyle = wx % 8 === 0 ? 'rgba(218, 74, 92, 0.28)' : 'rgba(218, 74, 92, 0.12)';
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, h);
    ctx.stroke();
  }
  for (let wy = startY; wy <= endY; wy += 1) {
    const sy = Math.round(wy * v.scale + v.y) + 0.5;
    ctx.strokeStyle = wy % 8 === 0 ? 'rgba(218, 74, 92, 0.28)' : 'rgba(218, 74, 92, 0.12)';
    ctx.beginPath();
    ctx.moveTo(0, sy);
    ctx.lineTo(w, sy);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMeasureOverlay(
  ctx: CanvasRenderingContext2D,
  doc: GromaDoc,
  fromId: string,
  toId: string,
  v: Viewport,
) {
  if (fromId === toId) return;
  const from = doc.nodes[fromId];
  const to = doc.nodes[toId];
  if (!from || !to || from.type === 'page' || to.type === 'page') return;
  const a = absoluteRect(doc, fromId);
  const b = absoluteRect(doc, toId);

  const fromRight = a.x + a.w;
  const fromBottom = a.y + a.h;
  const overlapX0 = Math.max(a.x, b.x);
  const overlapX1 = Math.min(fromRight, b.x + b.w);
  const overlapY0 = Math.max(a.y, b.y);
  const overlapY1 = Math.min(fromBottom, b.y + b.h);

  let segment: { x1: number; y1: number; x2: number; y2: number; label: string } | null = null;
  if (b.x >= fromRight) {
    segment = {
      x1: fromRight,
      y1: (overlapY0 + overlapY1) / 2,
      x2: b.x,
      y2: (overlapY0 + overlapY1) / 2,
      label: formatCanvasMeasure(b.x - fromRight),
    };
  } else if (b.x + b.w <= a.x) {
    segment = {
      x1: b.x + b.w,
      y1: (overlapY0 + overlapY1) / 2,
      x2: a.x,
      y2: (overlapY0 + overlapY1) / 2,
      label: formatCanvasMeasure(a.x - (b.x + b.w)),
    };
  } else if (b.y >= fromBottom) {
    segment = {
      x1: (overlapX0 + overlapX1) / 2,
      y1: fromBottom,
      x2: (overlapX0 + overlapX1) / 2,
      y2: b.y,
      label: formatCanvasMeasure(b.y - fromBottom),
    };
  } else if (b.y + b.h <= a.y) {
    segment = {
      x1: (overlapX0 + overlapX1) / 2,
      y1: b.y + b.h,
      x2: (overlapX0 + overlapX1) / 2,
      y2: a.y,
      label: formatCanvasMeasure(a.y - (b.y + b.h)),
    };
  }
  if (!segment) return;

  const x1 = segment.x1 * v.scale + v.x;
  const y1 = segment.y1 * v.scale + v.y;
  const x2 = segment.x2 * v.scale + v.x;
  const y2 = segment.y2 * v.scale + v.y;
  ctx.save();
  ctx.strokeStyle = '#E5484D';
  ctx.fillStyle = '#E5484D';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  const tick = 3.5;
  ctx.beginPath();
  if (Math.abs(x2 - x1) >= Math.abs(y2 - y1)) {
    ctx.moveTo(x1, y1 - tick);
    ctx.lineTo(x1, y1 + tick);
    ctx.moveTo(x2, y2 - tick);
    ctx.lineTo(x2, y2 + tick);
  } else {
    ctx.moveTo(x1 - tick, y1);
    ctx.lineTo(x1 + tick, y1);
    ctx.moveTo(x2 - tick, y2);
    ctx.lineTo(x2 + tick, y2);
  }
  ctx.stroke();
  roundedBadge(ctx, segment.label, (x1 + x2) / 2, (y1 + y2) / 2 - 24, '#D92D20');
  ctx.restore();
}

interface SelectionLayerOptions {
  pixelGrid?: boolean;
  measure?: { fromId: string; toId: string };
  /** 设备像素比：选中框按 1/dpr 描边，1.5x 屏上不会糊成两像素。 */
  dpr?: number;
}

function drawSelection(
  ctx: CanvasRenderingContext2D,
  doc: GromaDoc,
  selectedIds: string[],
  v: Viewport,
  options?: SelectionLayerOptions,
) {
  const nodes = selectedIds.map((id) => doc.nodes[id]).filter((node): node is SceneNode => Boolean(node && node.type !== 'page'));
  if (nodes.length === 0) return;
  const hair = 1 / Math.max(1, options?.dpr ?? 1);

  ctx.save();
  ctx.setLineDash([]);
  for (const node of nodes) {
    const r = absoluteRect(doc, node.id);
    const pivot = rotationPivot(node);
    const cx = (r.x + r.w * pivot.x) * v.scale + v.x;
    const cy = (r.y + r.h * pivot.y) * v.scale + v.y;
    const w = r.w * v.scale + hair;
    const h = r.h * v.scale + hair;
    ctx.save();
    ctx.translate(cx, cy);
    if (node.rotation) ctx.rotate((node.rotation * Math.PI) / 180);
    strokeSelectionOutline(
      ctx,
      -r.w * pivot.x * v.scale - hair / 2,
      -r.h * pivot.y * v.scale - hair / 2,
      w,
      h,
      nodes.length > 1 ? 0.86 : 1,
      hair,
    );
    ctx.restore();
  }

  if (nodes.length === 1 && nodes[0].type !== 'group') {
    const r = absoluteRect(doc, nodes[0].id);
    const x = r.x * v.scale + v.x;
    const y = r.y * v.scale + v.y;
    const w = r.w * v.scale;
    const h = r.h * v.scale;
    const pivot = rotationPivot(nodes[0]);
    const locked = nodes[0].locked;
    const cx = x + w * pivot.x;
    const cy = y + h * pivot.y;
    const left = -pivot.x * w;
    const top = -pivot.y * h;
    const right = (1 - pivot.x) * w;
    const bottom = (1 - pivot.y) * h;
    const handles: Array<{ x: number; y: number; w: number; h: number }> = [
      { x: left, y: top, w: 7, h: 7 },
      { x: right, y: top, w: 7, h: 7 },
      { x: left, y: bottom, w: 7, h: 7 },
      { x: right, y: bottom, w: 7, h: 7 },
      { x: 0, y: top, w: 11, h: 4 },
      { x: right, y: 0, w: 4, h: 11 },
      { x: 0, y: bottom, w: 11, h: 4 },
      { x: left, y: 0, w: 4, h: 11 },
    ];
    ctx.save();
    ctx.translate(cx, cy);
    if (nodes[0].rotation) ctx.rotate((nodes[0].rotation * Math.PI) / 180);
    if (!locked) {
      for (const handle of handles) selectionHandle(ctx, handle.x, handle.y, handle.w, handle.h);
    }
    // 左上角圆角手柄：白底墨环小圆点，拖它直接改圆角。
    if (!locked && supportsCornerRadiusHandle(nodes[0])) {
      const inset = Math.min(11, w / 3, h / 3);
      selectionCircleHandle(ctx, left + inset, top + inset, 4.5);
    }
    // 椭圆弧起止点手柄：拖起点改起始角并保持终点，拖终点改扫过角。
    if (!locked && nodes[0].type === 'ellipse') {
      const arc = ellipseArcOf(nodes[0]);
      if (!isFullEllipse(arc)) {
        const rx = w / 2;
        const ry = h / 2;
        const lcx = (0.5 - pivot.x) * w;
        const lcy = (0.5 - pivot.y) * h;
        for (const degree of [arc.start, arc.start + arc.sweep]) {
          const rad = (degree * Math.PI) / 180;
          const hx = lcx + rx * Math.cos(rad);
          const hy = lcy + ry * Math.sin(rad);
          selectionCircleHandle(ctx, hx, hy, 4.5);
        }
      }
    }
    // 顶部旋转手柄：短引线 + 圆钮，拖动与四角外侧环带共用旋转逻辑。
    if (!locked) {
      const knobY = top - 21;
      ctx.strokeStyle = '#F2B705';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, top);
      ctx.lineTo(0, knobY + 6);
      ctx.stroke();
      selectionCircleHandle(ctx, 0, knobY, 6);
      ctx.save();
      ctx.fillStyle = '#8A6400';
      ctx.font = '700 8px Inter, "Segoe UI Symbol", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('↻', 0, knobY + 0.5);
      ctx.restore();
    }
    ctx.restore();
  } else {
    const bounds = selectionBounds(doc, selectedIds);
    if (bounds) {
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = 'rgba(255, 252, 242, 0.9)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(
        bounds.x * v.scale + v.x - 0.5,
        bounds.y * v.scale + v.y - 0.5,
        bounds.w * v.scale + 1,
        bounds.h * v.scale + 1,
      );
      ctx.strokeStyle = 'rgba(242, 183, 5, 0.78)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(
        bounds.x * v.scale + v.x - 0.5,
        bounds.y * v.scale + v.y - 0.5,
        bounds.w * v.scale + 1,
        bounds.h * v.scale + 1,
      );
      ctx.restore();
      // 多选外接框上的缩放手柄只在所有子项都能安全整体缩放时出现，避免画出来拖不动。
      if (multiResizeEligible(doc, selectedIds)) {
        const x = bounds.x * v.scale + v.x;
        const y = bounds.y * v.scale + v.y;
        const w = bounds.w * v.scale;
        const h = bounds.h * v.scale;
        const handles: Array<{ x: number; y: number; w: number; h: number }> = [
          { x, y, w: 7, h: 7 },
          { x: x + w, y, w: 7, h: 7 },
          { x, y: y + h, w: 7, h: 7 },
          { x: x + w, y: y + h, w: 7, h: 7 },
          { x: x + w / 2, y, w: 11, h: 4 },
          { x: x + w, y: y + h / 2, w: 4, h: 11 },
          { x: x + w / 2, y: y + h, w: 11, h: 4 },
          { x, y: y + h / 2, w: 4, h: 11 },
        ];
        for (const handle of handles) selectionHandle(ctx, handle.x, handle.y, handle.w, handle.h);
      }
      roundedBadge(
        ctx,
        `${formatCanvasMeasure(bounds.w)} × ${formatCanvasMeasure(bounds.h)}`,
        (bounds.x + bounds.w / 2) * v.scale + v.x,
        (bounds.y + bounds.h) * v.scale + v.y + 7,
        '#FFFCF2',
        '#221C00',
        'rgba(34, 28, 0, 0.22)',
      );
    }
  }
  if (nodes.length === 1) {
    const r = absoluteRect(doc, nodes[0].id);
    const pivot = rotationPivot(nodes[0]);
    const angle = ((nodes[0].rotation ?? 0) * Math.PI) / 180;
    const localBottom = (1 - pivot.y) * r.h;
    const bottomX = r.x + r.w * pivot.x - localBottom * Math.sin(angle);
    const bottomY = r.y + r.h * pivot.y + localBottom * Math.cos(angle);
    roundedBadge(
      ctx,
      `${formatCanvasMeasure(r.w)} × ${formatCanvasMeasure(r.h)}`,
      bottomX * v.scale + v.x,
      bottomY * v.scale + v.y + 7,
      '#FFFCF2',
      '#221C00',
      'rgba(34, 28, 0, 0.22)',
    );
  }
  if (options?.measure) drawMeasureOverlay(ctx, doc, options.measure.fromId, options.measure.toId, v);
  ctx.restore();
}

/** 独立选中层：场景重绘与选中框重绘解耦，选中变化不再让几百块画板重画。 */
export function drawSelectionLayer(
  ctx: CanvasRenderingContext2D,
  doc: GromaDoc,
  selectedIds: string[],
  v: Viewport,
  view: ViewSize,
  options?: SelectionLayerOptions,
) {
  const { w, h, dpr } = view;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, Math.max(1, Math.round(w * dpr)), Math.max(1, Math.round(h * dpr)));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.save();
  ctx.beginPath();
  ctx.rect(RULER, RULER, Math.max(0, w - RULER), Math.max(0, h - RULER));
  ctx.clip();
  ctx.translate(RULER, RULER);
  if (options?.pixelGrid) drawPixelGrid(ctx, v, Math.max(0, w - RULER), Math.max(0, h - RULER));
  drawSelection(ctx, doc, selectedIds, v, { ...options, dpr });
  ctx.restore();
}

/** 悬停提示层：只画 1px 虚线外框，独立画布重绘，不触发场景重绘。 */
export function drawHoverLayer(
  ctx: CanvasRenderingContext2D,
  doc: GromaDoc,
  hoverId: string | null,
  v: Viewport,
  view: ViewSize,
  dpr: number,
): void {
  const { w, h } = view;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, Math.max(1, Math.round(w * dpr)), Math.max(1, Math.round(h * dpr)));
  const node = hoverId ? doc.nodes[hoverId] : null;
  if (!node || node.type === 'page') return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.save();
  ctx.beginPath();
  ctx.rect(RULER, RULER, Math.max(0, w - RULER), Math.max(0, h - RULER));
  ctx.clip();
  ctx.translate(RULER, RULER);
  const r = absoluteRect(doc, node.id);
  const pivot = rotationPivot(node);
  const hair = 1 / Math.max(1, dpr);
  const cx = (r.x + r.w * pivot.x) * v.scale + v.x;
  const cy = (r.y + r.h * pivot.y) * v.scale + v.y;
  ctx.save();
  ctx.translate(cx, cy);
  if (node.rotation) ctx.rotate((node.rotation * Math.PI) / 180);
  ctx.strokeStyle = 'rgba(242, 183, 5, 0.95)';
  ctx.lineWidth = hair;
  ctx.setLineDash([4 * hair, 3 * hair]);
  ctx.strokeRect(
    -r.w * pivot.x * v.scale - hair / 2,
    -r.h * pivot.y * v.scale - hair / 2,
    r.w * v.scale + hair,
    r.h * v.scale + hair,
  );
  ctx.restore();
  ctx.restore();
}

function drawDotGrid(  ctx: CanvasRenderingContext2D,
  v: Viewport,
  w: number,
  h: number,
  opts: InternalDrawOptions,
) {
  if (opts.interactive || v.scale < 8) return;
  const stepWorld = 8;
  const stepPx = stepWorld * v.scale;
  if (stepPx < 24) return;

  const x0 = Math.floor(-v.x / stepWorld) * stepWorld;
  const x1 = (w - v.x) / v.scale;
  const y0 = Math.floor(-v.y / stepWorld) * stepWorld;
  const y1 = (h - v.y) / v.scale;

  ctx.save();
  ctx.fillStyle = 'rgba(34, 28, 0, 0.18)';
  for (let wx = x0; wx <= x1; wx += stepWorld) {
    for (let wy = y0; wy <= y1; wy += stepWorld) {
      const sx = wx * v.scale + v.x;
      const sy = wy * v.scale + v.y;
      ctx.fillRect(sx, sy, 1, 1);
      opts.stats.gridDots += 1;
    }
  }
  ctx.restore();
}

function niceStep(scale: number): number {
  const target = 64;
  const candidates = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];
  for (const c of candidates) if (c * scale >= target) return c;
  return 100000;
}

export function drawRulers(ctx: CanvasRenderingContext2D, v: Viewport, w: number, h: number) {
  const contentW = w - RULER;
  const contentH = h - RULER;

  ctx.save();
  ctx.fillStyle = '#F8F7F4';
  ctx.fillRect(0, 0, w, RULER);
  ctx.fillRect(0, 0, RULER, h);

  ctx.strokeStyle = '#E4E1D8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, RULER - 0.5);
  ctx.lineTo(w, RULER - 0.5);
  ctx.moveTo(RULER - 0.5, 0);
  ctx.lineTo(RULER - 0.5, h);
  ctx.stroke();

  const step = niceStep(v.scale);
  const minor = step / 5;
  const worldLeft = (0 - v.x) / v.scale;
  const worldRight = (contentW - v.x) / v.scale;
  const worldTop = (0 - v.y) / v.scale;
  const worldBottom = (contentH - v.y) / v.scale;

  ctx.font = '10px "Segoe UI", "Microsoft YaHei UI", sans-serif';
  ctx.fillStyle = '#A19B8E';
  ctx.strokeStyle = 'rgba(34, 28, 0, 0.18)';
  ctx.lineWidth = 1;

  const startX = Math.floor(worldLeft / minor) * minor;
  for (let wx = startX; wx <= worldRight; wx += minor) {
    const sx = wx * v.scale + v.x + RULER;
    if (sx < RULER || sx > w) continue;
    const major = Math.abs(wx % step) < minor / 10 || Math.abs(Math.abs(wx % step) - step) < minor / 10;
    const len = major ? 8 : 4;
    ctx.beginPath();
    ctx.moveTo(Math.round(sx) + 0.5, RULER);
    ctx.lineTo(Math.round(sx) + 0.5, RULER - len);
    ctx.stroke();
    if (major && sx < w - 24) {
      ctx.fillText(String(Math.round(wx)), sx + 3, RULER - 8);
    }
  }

  const startY = Math.floor(worldTop / minor) * minor;
  for (let wy = startY; wy <= worldBottom; wy += minor) {
    const sy = wy * v.scale + v.y + RULER;
    if (sy < RULER || sy > h) continue;
    const major = Math.abs(wy % step) < minor / 10 || Math.abs(Math.abs(wy % step) - step) < minor / 10;
    const len = major ? 8 : 4;
    ctx.beginPath();
    ctx.moveTo(RULER, Math.round(sy) + 0.5);
    ctx.lineTo(RULER - len, Math.round(sy) + 0.5);
    ctx.stroke();
    if (major && sy < h - 12) {
      ctx.save();
      ctx.translate(RULER - 8, sy + 3);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(String(Math.round(wy)), 0, 0);
      ctx.restore();
    }
  }

  ctx.fillStyle = '#F1EFE9';
  ctx.fillRect(0, 0, RULER, RULER);
  ctx.strokeStyle = '#E4E1D8';
  ctx.strokeRect(0.5, 0.5, RULER, RULER);
  ctx.restore();
}

export function drawEditor(
  ctx: CanvasRenderingContext2D,
  doc: GromaDoc,
  page: Page,
  v: Viewport,
  view: ViewSize,
  selectedIds: string[],
  options?: DrawOptions,
): DrawStats {
  const { w, h, dpr } = view;
  const stats = newStats();
  const overviewLod = v.scale < OVERVIEW_LOD_SCALE;
  const overviewChrome = v.scale <= OVERVIEW_CHROME_SCALE;
  const budgetCount = Math.max(1, options?.overviewBudget ?? OVERVIEW_BUILD_PER_FRAME);
  const budgetMs = Math.max(1, options?.overviewDeadlineMs ?? 12);
  const opts: InternalDrawOptions = {
    interactive: options?.interactive === true,
    cropPreviewId: options?.cropPreviewId ?? null,
    effectScale: dpr,
    stats,
    overview: overviewChrome,
    minPixelSize: options?.minPixelSize ?? (overviewLod ? OVERVIEW_LOD_MIN_PIXEL : 0),
    overviewBuild: overviewChrome ? { remaining: budgetCount } : undefined,
    frameBitmap: overviewChrome,
    outline: options?.outline === true,
    hiddenIds: options?.hideNodeId ? new Set([options.hideNodeId]) : undefined,
  };
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = page.background;
  ctx.fillRect(0, 0, w, h);

  const contentW = w - RULER;
  const contentH = h - RULER;

  ctx.save();
  ctx.beginPath();
  ctx.rect(RULER, RULER, contentW, contentH);
  ctx.clip();
  ctx.translate(RULER, RULER);
  drawDotGrid(ctx, v, contentW, contentH, opts);

  const root = doc.nodes[page.rootId];
  const bounds: WorldBounds = {
    left: -v.x / v.scale,
    top: -v.y / v.scale,
    right: (contentW - v.x) / v.scale,
    bottom: (contentH - v.y) / v.scale,
  };
  if (root) {
    const index = frameIndexFor(doc, root);
    const visible = index ? visibleFrameOrders(index, bounds, v) : null;
    const visibleCount = visible?.length ?? root.children.length;
    const denseFrames = visibleCount > 32 && v.scale <= OVERVIEW_BITMAP_SCALE;
    opts.frameBitmap = opts.frameBitmap === true || denseFrames;
    if (opts.frameBitmap) {
      opts.overviewBuild = { remaining: budgetCount, deadline: performance.now() + budgetMs };
    }
    opts.suppressFrameShadow = visibleCount > 64 && v.scale < 0.6;
    if (visible !== null) {
      for (const id of visible) {
        const node = doc.nodes[id];
        if (node) drawNode(ctx, doc, node, 0, 0, v, opts, bounds);
      }
    } else {
      drawChildren(ctx, doc, root, 0, 0, v, opts, bounds, 0);
    }
  }
  if (options?.selection !== false) drawSelection(ctx, doc, selectedIds, v);
  ctx.restore();

  drawRulers(ctx, v, w, h);
  return stats;
}

export interface FrameExport {
  dataUrl: string;
  width: number;
  height: number;
  scale: number;
}

/** 导出位图支持的编码：PNG 无损、JPEG 有损不透明、WebP 有损且保留透明。 */
export type RasterMime = 'image/png' | 'image/jpeg' | 'image/webp';

export function encodeRaster(canvas: HTMLCanvasElement, mime: RasterMime, quality = 0.92): string {
  if (mime === 'image/png') return canvas.toDataURL('image/png');
  return canvas.toDataURL(mime, quality);
}

/**
 * 把单个画板/区块渲染成位图。与编辑器画布共用同一套绘制函数，
 * 保证屏幕上看到的和导出结果不会两套逻辑。
 */
function renderFrameRaster(
  doc: GromaDoc,
  frameId: string,
  scale: number,
  transparent: boolean,
  mime: RasterMime,
  quality = 0.92,
  hiddenIds?: ReadonlySet<string>,
): FrameExport | null {
  const frame = doc.nodes[frameId];
  if (!frame || (frame.type !== 'frame' && frame.type !== 'section')) return null;
  const safeScale = Math.max(0.5, Math.min(4, scale));
  const width = Math.max(1, Math.round(frame.w * safeScale));
  const height = Math.max(1, Math.round(frame.h * safeScale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.setTransform(safeScale, 0, 0, safeScale, 0, 0);
  ctx.globalAlpha = frame.opacity;

  const opaque = !transparent || mime === 'image/jpeg';
  if (opaque) {
    ctx.fillStyle = '#FFFFFF';
    nodeRoundRect(ctx, frame, 0, 0, frame.w, frame.h, 1);
    ctx.fill();
    if (hasVisibleFill(frame)) {
      paintFillStack(ctx, frame, () => {
        nodeRoundRect(ctx, frame, 0, 0, frame.w, frame.h, 1);
        ctx.fill();
      });
    }
  }

  ctx.save();
  nodeRoundRect(ctx, frame, 0, 0, frame.w, frame.h, 1);
  ctx.clip();
  const exportOpts: InternalDrawOptions = { interactive: false, exporting: true, effectScale: safeScale, stats: newStats(), hiddenIds };
  drawChildren(ctx, doc, frame, 0, 0, { x: 0, y: 0, scale: 1 }, exportOpts, undefined, 0);
  ctx.restore();

  return {
    dataUrl: encodeRaster(canvas, mime, quality),
    width: frame.w,
    height: frame.h,
    scale: safeScale,
  };
}

/**
 * 切片只导出矩形内的画面，不把切片自己的虚线标记画进去。
 * 从页面根节点重绘，因此切片落在画板内或直接落在画布上都能取到下面真实内容。
 */
function renderSliceRaster(
  doc: GromaDoc,
  sliceId: string,
  scale: number,
  transparent: boolean,
  mime: RasterMime,
  quality = 0.92,
): FrameExport | null {
  const slice = doc.nodes[sliceId];
  if (!slice || slice.type !== 'slice') return null;
  const root = pageRootOf(doc, sliceId);
  if (!root) return null;
  const region = absoluteRect(doc, sliceId);
  const safeScale = Math.max(0.5, Math.min(4, scale));
  const width = Math.max(1, Math.round(region.w * safeScale));
  const height = Math.max(1, Math.round(region.h * safeScale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.setTransform(safeScale, 0, 0, safeScale, 0, 0);
  const opaque = !transparent || mime === 'image/jpeg';
  if (opaque) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, region.w, region.h);
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, region.w, region.h);
  ctx.clip();
  const exportOpts: InternalDrawOptions = { interactive: false, hideChrome: true, exporting: true, effectScale: safeScale, stats: newStats() };
  drawChildren(ctx, doc, root, -region.x, -region.y, { x: 0, y: 0, scale: 1 }, exportOpts, undefined, 0);
  ctx.restore();

  return {
    dataUrl: encodeRaster(canvas, mime, quality),
    width: region.w,
    height: region.h,
    scale: safeScale,
  };
}

export function renderSlicePng(
  doc: GromaDoc,
  sliceId: string,
  scale: number,
  transparent: boolean,
): FrameExport | null {
  return renderSliceRaster(doc, sliceId, scale, transparent, 'image/png');
}

export function renderSliceJpg(
  doc: GromaDoc,
  sliceId: string,
  scale: number,
  transparent: boolean,
  quality = 0.92,
): FrameExport | null {
  return renderSliceRaster(doc, sliceId, scale, transparent, 'image/jpeg', quality);
}

/** 切片导出 WebP：保留透明，仍走有损编码。 */
export function renderSliceWebp(
  doc: GromaDoc,
  sliceId: string,
  scale: number,
  transparent: boolean,
  quality = 0.9,
): FrameExport | null {
  return renderSliceRaster(doc, sliceId, scale, transparent, 'image/webp', quality);
}

export function renderFramePng(
  doc: GromaDoc,
  frameId: string,
  scale: number,
  transparent: boolean,
  hiddenIds?: ReadonlySet<string>,
): FrameExport | null {
  return renderFrameRaster(doc, frameId, scale, transparent, 'image/png', 0.92, hiddenIds);
}

export function renderFrameJpg(
  doc: GromaDoc,
  frameId: string,
  scale: number,
  transparent: boolean,
  quality = 0.92,
): FrameExport | null {
  return renderFrameRaster(doc, frameId, scale, transparent, 'image/jpeg', quality);
}

/** 画板导出 WebP：有损但保留透明，体积通常比 PNG 小很多。 */
export function renderFrameWebp(
  doc: GromaDoc,
  frameId: string,
  scale: number,
  transparent: boolean,
  quality = 0.9,
): FrameExport | null {
  return renderFrameRaster(doc, frameId, scale, transparent, 'image/webp', quality);
}

/**
 * 原型滚动底图：画布扩到内容实际外沿，画板背景只铺自身尺寸，
 * 超出的子层继续参与绘制，滚轮推进时不会露出空白。
 */
export function renderScrollFramePng(
  doc: GromaDoc,
  frameId: string,
  scale: number,
  contentW: number,
  contentH: number,
  hiddenIds?: ReadonlySet<string>,
): FrameExport | null {
  const frame = doc.nodes[frameId];
  if (!frame || frame.type !== 'frame') return null;
  const safeScale = Math.max(0.5, Math.min(4, scale));
  const width = Math.max(1, Math.round(Math.max(frame.w, contentW) * safeScale));
  const height = Math.max(1, Math.round(Math.max(frame.h, contentH) * safeScale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(safeScale, 0, 0, safeScale, 0, 0);
  ctx.globalAlpha = frame.opacity;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width / safeScale, height / safeScale);
  nodeRoundRect(ctx, frame, 0, 0, frame.w, frame.h, 1);
  ctx.save();
  nodeRoundRect(ctx, frame, 0, 0, frame.w, frame.h, 1);
  ctx.clip();
  if (hasVisibleFill(frame)) {
    paintFillStack(ctx, frame, () => {
      nodeRoundRect(ctx, frame, 0, 0, frame.w, frame.h, 1);
      ctx.fill();
    });
  }
  ctx.restore();
  const opts: InternalDrawOptions = {
    interactive: false,
    exporting: true,
    effectScale: safeScale,
    stats: newStats(),
    hiddenIds,
  };
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width / safeScale, height / safeScale);
  ctx.clip();
  drawChildren(ctx, doc, frame, 0, 0, { x: 0, y: 0, scale: 1 }, opts, undefined, 0);
  ctx.restore();
  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: Math.max(frame.w, contentW),
    height: Math.max(frame.h, contentH),
    scale: safeScale,
  };
}

/**
 * 导出单个图层（形状、钢笔、文本、图片、组合等），以该图层自身包围盒为零点。
 * 画板/区块/切片继续走原有专用导出，保证背景与裁剪语义不变。
 */
function renderNodeRaster(
  doc: GromaDoc,
  nodeId: string,
  scale: number,
  transparent: boolean,
  mime: RasterMime = 'image/png',
  quality = 0.92,
): FrameExport | null {
  const node = doc.nodes[nodeId];
  if (!node || node.type === 'page' || node.type === 'slice' || node.type === 'frame' || node.type === 'section') return null;
  const bounds = absoluteRect(doc, nodeId);
  // 描边、投影、模糊都可能超出几何包围盒；单层导出要带上外扩区，不能把头尾切掉。
  const bleed = nodeExportBleed(node);
  const region = { x: bounds.x - bleed, y: bounds.y - bleed, w: bounds.w + bleed * 2, h: bounds.h + bleed * 2 };
  const safeScale = Math.max(0.5, Math.min(4, scale));
  const width = Math.max(1, Math.round(region.w * safeScale));
  const height = Math.max(1, Math.round(region.h * safeScale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.setTransform(safeScale, 0, 0, safeScale, 0, 0);
  if (!transparent || mime === 'image/jpeg') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, region.w, region.h);
  }
  const exportOpts: InternalDrawOptions = { interactive: false, hideChrome: true, exporting: true, stats: newStats() };
  drawNode(ctx, doc, node, bleed - node.x, bleed - node.y, { x: 0, y: 0, scale: 1 }, exportOpts);
  return {
    dataUrl: encodeRaster(canvas, mime, quality),
    width: region.w,
    height: region.h,
    scale: safeScale,
  };
}

export function renderNodePng(
  doc: GromaDoc,
  nodeId: string,
  scale: number,
  transparent: boolean,
): FrameExport | null {
  return renderNodeRaster(doc, nodeId, scale, transparent);
}

export function renderNodeJpg(
  doc: GromaDoc,
  nodeId: string,
  scale: number,
  quality = 0.92,
): FrameExport | null {
  return renderNodeRaster(doc, nodeId, scale, false, 'image/jpeg', quality);
}

/** 单层导出 WebP：形状与图片可保留透明通道。 */
export function renderNodeWebp(
  doc: GromaDoc,
  nodeId: string,
  scale: number,
  transparent: boolean,
  quality = 0.9,
): FrameExport | null {
  return renderNodeRaster(doc, nodeId, scale, transparent, 'image/webp', quality);
}

/**
 * 原型 Fixed/Sticky 覆盖层：任意子树（含画板）按自身包围盒透明导出，
 * 不写入画板底色，避免滚动时把底下的移动内容一起盖住。
 */
export function renderOverlayPng(doc: GromaDoc, nodeId: string, scale: number): FrameExport | null {
  const node = doc.nodes[nodeId];
  if (!node || node.type === 'page' || node.type === 'slice') return null;
  const region = absoluteRect(doc, nodeId);
  const safeScale = Math.max(0.5, Math.min(4, scale));
  const width = Math.max(1, Math.round(region.w * safeScale));
  const height = Math.max(1, Math.round(region.h * safeScale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(safeScale, 0, 0, safeScale, 0, 0);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, region.w, region.h);
  ctx.clip();
  const opts: InternalDrawOptions = {
    interactive: false,
    hideChrome: true,
    exporting: true,
    effectScale: safeScale,
    stats: newStats(),
  };
  drawNode(ctx, doc, node, -region.x, -region.y, { x: 0, y: 0, scale: 1 }, opts);
  ctx.restore();
  return { dataUrl: canvas.toDataURL('image/png'), width: region.w, height: region.h, scale: safeScale };
}

/**
 * 把整页内容画进页列表的小缩略图。复用同一套 drawNode，
 * 但抑制画板阴影和名称，保证 34×22 的尺寸下仍能看清版面。
 */
export function drawPageThumbnail(
  canvas: HTMLCanvasElement,
  doc: GromaDoc,
  page: Page,
  cssW: number,
  cssH: number,
  dpr = window.devicePixelRatio || 1,
): DrawStats {
  const stats = newStats();
  const width = Math.max(1, Math.round(cssW * dpr));
  const height = Math.max(1, Math.round(cssH * dpr));
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return stats;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  ctx.fillStyle = page.background || '#E9E8E4';
  ctx.fillRect(0, 0, cssW, cssH);

  const root = doc.nodes[page.rootId];
  if (!root || root.children.length === 0) {
    ctx.fillStyle = 'rgba(109, 104, 94, 0.42)';
    ctx.font = '8px "Segoe UI", "Microsoft YaHei UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('空', cssW / 2, cssH / 2 + 0.5);
    return stats;
  }

  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  const cover = page.coverNodeId ? doc.nodes[page.coverNodeId] : undefined;
  const sourceChildren = cover && cover.parentId === root.id ? [cover.id] : root.children;
  for (const childId of sourceChildren) {
    const child = doc.nodes[childId];
    if (!child || !child.visible) continue;
    const rect = absoluteRect(doc, child.id);
    if (rect.w <= 0 || rect.h <= 0) continue;
    left = Math.min(left, rect.x);
    top = Math.min(top, rect.y);
    right = Math.max(right, rect.x + rect.w);
    bottom = Math.max(bottom, rect.y + rect.h);
  }
  if (!Number.isFinite(left) || !Number.isFinite(top)) {
    ctx.fillStyle = 'rgba(109, 104, 94, 0.42)';
    ctx.font = '8px "Segoe UI", "Microsoft YaHei UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('空', cssW / 2, cssH / 2 + 0.5);
    return stats;
  }

  const contentW = Math.max(1, right - left);
  const contentH = Math.max(1, bottom - top);
  const pad = 2;
  const scale = Math.min((cssW - pad * 2) / contentW, (cssH - pad * 2) / contentH, 10);
  const tx = (cssW - contentW * scale) / 2 - left * scale;
  const ty = (cssH - contentH * scale) / 2 - top * scale;
  // 34×22 的缩略图不需要画整棵深树：限制层数并跳过亚像素节点，
  // 避免一次拖动时缩略图和主画布同时做整页绘制。
  const opts: InternalDrawOptions = {
    interactive: true,
    exporting: true,
    stats,
    maxDepth: 3,
    minPixelSize: 0.5,
  };
  for (const childId of sourceChildren) {
    const child = doc.nodes[childId];
    if (child) drawNode(ctx, doc, child, 0, 0, { x: tx, y: ty, scale }, opts);
  }
  return stats;
}

/** 当前页可见顶层内容的包围盒；没有内容时返回 null。 */
export function pageContentBounds(doc: GromaDoc, page: Page): Rect | null {
  const root = doc.nodes[page.rootId];
  if (!root) return null;
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const childId of root.children) {
    const child = doc.nodes[childId];
    if (!child || !child.visible) continue;
    const rect = absoluteRect(doc, child.id);
    if (rect.w <= 0 || rect.h <= 0) continue;
    left = Math.min(left, rect.x);
    top = Math.min(top, rect.y);
    right = Math.max(right, rect.x + rect.w);
    bottom = Math.max(bottom, rect.y + rect.h);
  }
  if (!Number.isFinite(left) || !Number.isFinite(top)) return null;
  return { x: left, y: top, w: Math.max(1, right - left), h: Math.max(1, bottom - top) };
}

/**
 * 小地图底图：只画整页内容，不画视口框，供组件缓存后在平移/缩放时贴图。
 * 只展开两层、跳过亚像素节点，和页面缩略图同一套成本口径。
 */
export function drawMinimapBase(
  canvas: HTMLCanvasElement,
  doc: GromaDoc,
  page: Page,
  cssW: number,
  cssH: number,
  dpr = window.devicePixelRatio || 1,
): MinimapFit | null {
  const width = Math.max(1, Math.round(cssW * dpr));
  const height = Math.max(1, Math.round(cssH * dpr));
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  ctx.fillStyle = '#E7E2D6';
  ctx.fillRect(0, 0, cssW, cssH);

  const content = pageContentBounds(doc, page);
  if (!content) return null;
  const fit = minimapFit(content, cssW, cssH, 8, 10);
  const opts: InternalDrawOptions = {
    interactive: true,
    hideChrome: true,
    exporting: true,
    stats: newStats(),
    maxDepth: 2,
    minPixelSize: 0.4,
  };
  const root = doc.nodes[page.rootId];
  if (root) {
    for (const childId of root.children) {
      const child = doc.nodes[childId];
      if (child) drawNode(ctx, doc, child, 0, 0, { x: fit.x, y: fit.y, scale: fit.scale }, opts);
    }
    // 白画板叠灰底几乎看不出边界，补一圈细描边，小地图才一眼分得清画板。
    ctx.save();
    ctx.strokeStyle = 'rgba(34, 28, 0, 0.22)';
    ctx.lineWidth = 1;
    for (const childId of root.children) {
      const child = doc.nodes[childId];
      if (!child || (child.type !== 'frame' && child.type !== 'section')) continue;
      ctx.strokeRect(
        fit.x + child.x * fit.scale + 0.5,
        fit.y + child.y * fit.scale + 0.5,
        Math.max(1, child.w * fit.scale - 1),
        Math.max(1, child.h * fit.scale - 1),
      );
    }
    ctx.restore();
  }
  return fit;
}

/**
 * 画布右下角的小地图：整页内容缩排 + 视口框。一次性画完（验收脚本与测试用）。
 */
export function drawMinimap(
  canvas: HTMLCanvasElement,
  doc: GromaDoc,
  page: Page,
  cssW: number,
  cssH: number,
  viewport: Viewport,
  viewW: number,
  viewH: number,
  dpr = window.devicePixelRatio || 1,
): { fit: MinimapFit; viewportRect: Rect } | null {
  const fit = drawMinimapBase(canvas, doc, page, cssW, cssH, dpr);
  const ctx = canvas.getContext('2d');
  if (!fit || !ctx) return null;
  const viewportRect = minimapViewportRect(fit, visibleWorldRect(viewport, viewW, viewH));
  drawMinimapViewport(ctx, cssW, cssH, viewportRect);
  return { fit, viewportRect };
}

/** 只重画小地图上的视口框与外部压暗层；平移/缩放时不必重画整页内容。 */
export function drawMinimapViewport(
  ctx: CanvasRenderingContext2D,
  cssW: number,
  cssH: number,
  viewportRect: Rect,
) {
  const bx = Math.max(0, Math.min(cssW, viewportRect.x));
  const by = Math.max(0, Math.min(cssH, viewportRect.y));
  const bw = Math.max(0, Math.min(cssW, viewportRect.x + viewportRect.w) - bx);
  const bh = Math.max(0, Math.min(cssH, viewportRect.y + viewportRect.h) - by);
  // 视口外的内容压暗，靠近视口的一圈更浅，避免整块发灰。
  ctx.fillStyle = 'rgba(247, 245, 238, 0.4)';
  ctx.fillRect(0, 0, cssW, by);
  ctx.fillRect(0, by + bh, cssW, cssH - by - bh);
  ctx.fillRect(0, by, bx, bh);
  ctx.fillRect(bx + bw, by, cssW - bx - bw, bh);

  ctx.strokeStyle = '#F2B705';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(
    Math.round(bx) + 0.75,
    Math.round(by) + 0.75,
    Math.max(1, Math.round(bw) - 1.5),
    Math.max(1, Math.round(bh) - 1.5),
  );
  ctx.strokeStyle = 'rgba(34, 28, 0, 0.16)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, cssW - 1, cssH - 1);
}

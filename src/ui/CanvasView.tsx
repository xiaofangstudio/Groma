import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { RULER, drawEditor, drawHoverLayer, drawRulers, drawSelectionLayer, invalidateOverviewFrameCache, supportsCornerRadiusHandle, type DrawStats } from '../render/draw';import { screenToWorld, worldToScreen, zoomAt, type Viewport } from '../core/viewport';
import { hitTestGuide, guideScreenPosition } from '../core/guides';
import { ellipseArcOf, isFullEllipse } from '../core/ellipseArc';
import { arrowGeometry } from '../core/arrow';
import { lineGeometry } from '../core/line';
import {
  insertPenAnchor,
  nearestOnPenPath,
  pathContoursToWorld,
  penGeometry,
  penPathData,
  removePenVertex,
  syncSharedPenVertex,
  togglePenAnchorType,
  type PenAnchor,
  type PenContour,
} from '../core/pen';
import { shapePath } from '../core/shapes';
import { caretIndexAt } from '../core/textFit';
import { pencilAnchors, simplifyStroke, smoothStroke, type StrokePoint } from '../core/pencil';
import {
  absolutePosition,
  absoluteRect,
  deepestFrameOrSection,
  deepestFrame,
  hitTest,
  hitTestDeep,
  marqueeSelection,
  rotationPivot,
  selectionBounds,
  snapRotationDegrees,
  topLevelSelection,
} from '../core/geometry';
import {
  collectSnapTargets,
  snapDrawCorner,
  snapResizeEdge,
  snapResizeRect,
  snapSelectionBounds,
  type HorizontalSnapEdge,
  type SnapGuide,
  type VerticalSnapEdge,
} from '../core/snapping';
import { editor, getState, useEditor } from '../state/editor';
import { prototypeConnections } from '../core/prototypeLinks';
import { Minimap } from './Minimap';
import { CommentLayer } from './CommentLayer';
import { setPenAnchorSelection } from '../state/pen-selection';
import { setCursor } from '../state/cursor';
import { subscribeImages } from '../io/images';
import type { GromaDoc, Guide, ImageCrop, Page, Rect, SceneNode } from '../core/types';
import { imageCropOf, MIN_IMAGE_CROP } from '../core/image';
import { isAutoLayoutChild } from '../core/autoLayout';
import { linearGradientOffsetAt, linearGradientPoint, moveLinearGradient, setGradientStopOffset, setLinearGradientEndpoint } from '../core/paint';
import { vectorActionEligibility, type BooleanOp } from '../core/boolean';
import { copySelectionCss, copySelectionCssTree, copySelectionPng, copySelectionReact, copySelectionSwiftUi, copySelectionCompose, copySelectionSvg } from './copyExport';
import { spacingHints, type SpacingHint } from '../core/spacing';
import { multiResizeEligible, scaleSelectionRects } from '../core/selectionResize';

type Handle = 'tl' | 'tr' | 'bl' | 'br' | 't' | 'r' | 'b' | 'l';

interface ArcHandleDrag {
  pointerId: number;
  id: string;
  mode: 'start' | 'end';
  center: { x: number; y: number };
  radius: { x: number; y: number };
  rotation: number;
  start: number;
  sweep: number;
}

const SNAP_PX = 8;

/** 参考线可选的单条配色：默认金 + Figma 常用语义色。 */
const GUIDE_COLORS = ['#F2B705', '#0D99FF', '#14AE5C', '#F24822', '#9747FF'];

const BOOLEAN_QUICK: Array<{ op: BooleanOp; label: string; hint: string }> = [
  { op: 'union', label: '并集', hint: '合并所有轮廓' },
  { op: 'subtract', label: '差集', hint: '上层减去下层' },
  { op: 'intersect', label: '交集', hint: '只保留重叠部分' },
  { op: 'exclude', label: '排除', hint: '去掉重叠部分' },
];

const BOOLEAN_GLYPH: Record<BooleanOp, string> = {
  union: 'M2 5H7V2H14V9H9V12H2Z',
  subtract: 'M2 5H7V9H9V12H2Z',
  intersect: 'M7 5H9V9H7Z',
  exclude: 'M2 5H7V9H9V12H2Z',
};

function BooleanGlyph({ op }: { op: BooleanOp }) {
  return (
    <svg className="boolean-glyph" viewBox="0 0 18 16" width="16" height="14" aria-hidden="true">
      <rect className="boolean-glyph-ghost" x="2" y="5" width="7" height="7" />
      <rect className="boolean-glyph-ghost" x="7" y="2" width="7" height="7" />
      <path className="boolean-glyph-solid" d={BOOLEAN_GLYPH[op]} />
      {op === 'exclude' && <path className="boolean-glyph-solid" d="M7 2H14V9H9V5H7Z" />}
    </svg>
  );
}

/**
 * 单击选择：普通点击替换选区，additive 时追加/移除。
 * 分组命中会被 hitTest 提升到最外层分组；Shift 点同一分组里的另一个子元素时，
 * 命中仍是已选分组，但实际点到的深层节点不同——此时保持选区，不能把分组整个取消。
 */
function selectPick(doc: GromaDoc, page: Page, wx: number, wy: number, hit: SceneNode, additive: boolean) {
  if (!additive) {
    editor.select(hit.id);
    return;
  }
  const deep = hitTestDeep(doc, page, wx, wy);
  if (deep && deep.id !== hit.id && getState().selectedIds.includes(hit.id)) return;
  editor.select(hit.id, true);
}

/**
 * Figma 式 Shift 约束：以按下点为锚，把拖拽框收成正圆 / 正方形。
 * 取主轴较长的一边作为边长，方向跟随鼠标所在的象限。
 */
function drawRectOf(draft: DrawDrag, shiftKey: boolean): { x: number; y: number; w: number; h: number } {
  const dx = draft.currentWorld.x - draft.startWorld.x;
  const dy = draft.currentWorld.y - draft.startWorld.y;
  if (shiftKey) {
    const size = Math.max(Math.abs(dx), Math.abs(dy));
    const x2 = draft.startWorld.x + (dx < 0 ? -size : size);
    const y2 = draft.startWorld.y + (dy < 0 ? -size : size);
    return {
      x: Math.min(draft.startWorld.x, x2),
      y: Math.min(draft.startWorld.y, y2),
      w: size,
      h: size,
    };
  }
  return {
    x: Math.min(draft.startWorld.x, draft.currentWorld.x),
    y: Math.min(draft.startWorld.y, draft.currentWorld.y),
    w: Math.abs(dx),
    h: Math.abs(dy),
  };
}

/** 直线 / 箭头按住 Shift 时按 45° 步进锁定方向。 */
function snapLinePoint(start: { x: number; y: number }, end: { x: number; y: number }, shiftKey: boolean) {
  if (!shiftKey) return end;
  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  const step = Math.PI / 4;
  const snapped = Math.round(angle / step) * step;
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  return {
    x: start.x + Math.cos(snapped) * length,
    y: start.y + Math.sin(snapped) * length,
  };
}

type FillPaint = NonNullable<SceneNode['fills']>[number];
type GradientFill = Extract<FillPaint, { type: 'linear' | 'radial' }>;

/** 取当前节点最上层的可见渐变，画布手柄只操作这一层。 */
function firstGradientFill(node: SceneNode | null): { index: number; fill: GradientFill } | null {
  if (!node?.fills?.length) return null;
  const index = node.fills.findIndex((fill) => (fill.type === 'linear' || fill.type === 'radial') && fill.visible !== false);
  if (index < 0) return null;
  return { index, fill: node.fills[index] as GradientFill };
}

/** 节点局部坐标 → 世界坐标；绕 rotationOrigin（缺省中心）应用自己的旋转，和画布渲染一致。 */
function nodeLocalToWorld(
  abs: Rect,
  rotation: number,
  point: { x: number; y: number },
  pivot: { x: number; y: number } = { x: 0.5, y: 0.5 },
): { x: number; y: number } {
  const angle = (rotation * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const cx = abs.x + abs.w * pivot.x;
  const cy = abs.y + abs.h * pivot.y;
  const dx = point.x - abs.w * pivot.x;
  const dy = point.y - abs.h * pivot.y;
  return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
}

/** 世界坐标 → 节点局部坐标，供拖渐变手柄时反算 x1/y1、cx/cy。 */
function worldToNodeLocal(
  abs: Rect,
  rotation: number,
  point: { x: number; y: number },
  pivot: { x: number; y: number } = { x: 0.5, y: 0.5 },
): { x: number; y: number } {
  const angle = (rotation * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const cx = abs.x + abs.w * pivot.x;
  const cy = abs.y + abs.h * pivot.y;
  const dx = point.x - cx;
  const dy = point.y - cy;
  return { x: abs.w * pivot.x + dx * cos + dy * sin, y: abs.h * pivot.y - dx * sin + dy * cos };
}

function pointToViewport(
  abs: Rect,
  rotation: number,
  viewport: Viewport,
  point: { x: number; y: number },
  pivot: { x: number; y: number } = { x: 0.5, y: 0.5 },
): { x: number; y: number } {
  const world = nodeLocalToWorld(abs, rotation, point, pivot);
  return { x: world.x * viewport.scale + viewport.x, y: world.y * viewport.scale + viewport.y };
}

interface GradientDrag {
  pointerId: number;
  id: string;
  fillIndex: number;
  kind: 'linear' | 'radial';
  handle: 'start' | 'end' | 'line' | 'stop' | 'center' | 'radius';
  stopIndex?: number;
  abs: Rect;
  rotation: number;
  pivot: { x: number; y: number };
  fill: GradientFill;
  pointerLocal: { x: number; y: number };
}

interface RotateDrag {
  pointerId: number;
  id: string;
  centerWorld: { x: number; y: number };
  startAngle: number;
  startRotation: number;
}

interface RotationOriginDrag {
  pointerId: number;
  id: string;
  abs: Rect;
  rotation: number;
  pivot: { x: number; y: number };
}


interface PanDrag {
  pointerId: number;
  startX: number;
  startY: number;
  vx: number;
  vy: number;
  scale: number;
}

interface MoveDrag {
  pointerId: number;
  ids: string[];
  startWorld: { x: number; y: number };
  startScreen: { x: number; y: number };
  origins: Record<string, { x: number; y: number }>;
  startBounds: Rect;
  snapTargets: Rect[];
  /** 多选里点中的单个成员；原地松手时收窄成单选。 */
  clickOnlyId?: string;
  altClone?: boolean;
  cloned?: boolean;
}

interface LayoutReorderDrag {
  pointerId: number;
  childId: string;
  parentId: string;
  startScreen: { x: number; y: number };
  moved: boolean;
}

interface ScaleDrag {
  pointerId: number;
  ids: string[];
  handle: 'tl' | 'tr' | 'bl' | 'br';
  bounds: { x: number; y: number; w: number; h: number };
  anchor: { x: number; y: number };
  dir: { x: number; y: number };
  factor: number;
}

interface ResizeDrag {
  pointerId: number;
  id: string;
  handle: Handle;
  abs: { x: number; y: number; w: number; h: number };
  parentAbs: { x: number; y: number };
  snapTargets: Rect[];
}

interface MultiResizeItem {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  parentAbs: { x: number; y: number };
}

interface MultiResizeDrag {
  pointerId: number;
  handle: Handle;
  bounds: Rect;
  items: MultiResizeItem[];
  snapTargets: Rect[];
}

interface CornerRadiusDrag {
  pointerId: number;
  id: string;
  startRadius: number;
  startWorld: { x: number; y: number };
  rotation: number;
  max: number;
}

interface CropDrag {
  pointerId: number;
  id: string;
  handle: Handle | 'move';
  abs: { x: number; y: number; w: number; h: number };
  startWorld: { x: number; y: number };
  crop: ImageCrop;
}

interface DrawDrag {
  pointerId: number;
  tool: 'frame' | 'section' | 'rect' | 'ellipse' | 'line' | 'arrow' | 'polygon' | 'star' | 'slice';
  startWorld: { x: number; y: number };
  currentWorld: { x: number; y: number };
  parent: SceneNode;
  parentAbs: { x: number; y: number };
}

interface PenSession {
  parentId: string;
  parentAbs: { x: number; y: number };
  anchors: PenAnchor[];
  /** 已选钢笔节点：新轮廓追加到该节点，而不是新建节点。 */
  targetId?: string;
  /** 第一条新锚点落在世界坐标的落点，用于结束后换算节点包围盒。 */
  branch?: boolean;
}

interface PenAnchorRef {
  contour: number;
  index: number;
}

interface PenHandleDrag {
  pointerId: number;
  index: number;
  anchor: { x: number; y: number };
}

interface PenEditDrag {
  pointerId: number;
  id: string;
  kind: 'anchor' | 'in' | 'out';
  contour: number;
  index: number;
  contours: PenContour[];
  parentAbs: { x: number; y: number };
  startWorld: { x: number; y: number };
  moved: boolean;
}

interface GuideDrag {
  pointerId: number;
  mode: 'new' | 'move';
  axis: Guide['axis'];
  index?: number;
  position: number;
  overRuler: boolean;
}

interface GuideDraft {
  mode: 'new' | 'move';
  axis: Guide['axis'];
  index?: number;
  position: number;
  deleting: boolean;
}

interface MarqueeDrag {
  pointerId: number;
  start: { x: number; y: number };
  current: { x: number; y: number };
  additive: boolean;
  base: string[];
  /** 从容器空白处按下：拖动变成框选，原地松手则选容器本身。 */
  pendingId?: string;
}

interface Preview {
  x: number;
  y: number;
  w: number;
  h: number;
  tool: DrawDrag['tool'];
}

interface ScreenRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

let penVertexSeq = 0;

function arcHandlePoint(node: SceneNode, rect: Rect, degree: number): { x: number; y: number } {
  const rad = (degree * Math.PI) / 180;
  const rotation = ((node.rotation ?? 0) * Math.PI) / 180;
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const lx = (rect.w / 2) * Math.cos(rad);
  const ly = (rect.h / 2) * Math.sin(rad);
  return {
    x: cx + lx * Math.cos(rotation) - ly * Math.sin(rotation),
    y: cy + lx * Math.sin(rotation) + ly * Math.cos(rotation),
  };
}

function arcHandleAt(doc: GromaDoc, id: string, x: number, y: number, scale: number): 'start' | 'end' | null {
  const node = doc.nodes[id];
  if (!node || node.type !== 'ellipse') return null;
  const arc = ellipseArcOf(node);
  if (isFullEllipse(arc)) return null;
  const rect = absoluteRect(doc, id);
  const tolerance = 10 / Math.max(0.01, scale);
  const start = arcHandlePoint(node, rect, arc.start);
  const end = arcHandlePoint(node, rect, arc.start + arc.sweep);
  if (Math.hypot(x - start.x, y - start.y) <= tolerance) return 'start';
  if (Math.hypot(x - end.x, y - end.y) <= tolerance) return 'end';
  return null;
}


function newPenVertexId(): string {
  penVertexSeq += 1;
  return `v${Date.now().toString(36)}-${penVertexSeq}`;
}

/** 画布拖拽自动布局子层时的落点索引：按剩余同层子层的几何中心计算。 */
function autoLayoutDropIndex(
  doc: GromaDoc,
  parent: SceneNode,
  childId: string,
  world: { x: number; y: number },
): number {
  const layout = parent.layout;
  if (!layout) return 0;
  const siblings = parent.children.filter((id) => {
    if (id === childId) return false;
    const node = doc.nodes[id];
    return Boolean(node && node.visible && node.layoutPositioning !== 'absolute');
  });
  if (siblings.length === 0) return 0;
  const rects = siblings.map((id) => absoluteRect(doc, id));
  if (layout.mode === 'horizontal' && !layout.wrap) {
    return rects.filter((rect) => rect.x + rect.w / 2 < world.x).length;
  }
  if (layout.mode === 'vertical') {
    return rects.filter((rect) => rect.y + rect.h / 2 < world.y).length;
  }
  let nearest = 0;
  let best = Number.POSITIVE_INFINITY;
  rects.forEach((rect, index) => {
    const dx = world.x - (rect.x + rect.w / 2);
    const dy = world.y - (rect.y + rect.h / 2);
    const distance = dx * dx + dy * dy;
    if (distance < best) {
      best = distance;
      nearest = index;
    }
  });
  const rect = rects[nearest];
  const after = world.y > rect.y + rect.h + 4 || (world.y >= rect.y && world.x > rect.x + rect.w / 2);
  return Math.min(siblings.length, nearest + (after ? 1 : 0));
}

export function CanvasView() {
  const s = useEditor();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const selectionCanvasRef = useRef<HTMLCanvasElement>(null);
  const hoverCanvasRef = useRef<HTMLCanvasElement>(null);
  const hoverNodeRef = useRef<string | null>(null);
  const hoverRafRef = useRef<number | null>(null);
  const [hoverNodeId, setHoverNodeId] = useState<string | null>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);
  const panRef = useRef<PanDrag | null>(null);
  const moveRef = useRef<MoveDrag | null>(null);
  const layoutReorderRef = useRef<LayoutReorderDrag | null>(null);
  const resizeRef = useRef<ResizeDrag | null>(null);
  const multiResizeRef = useRef<MultiResizeDrag | null>(null);
  const scaleRef = useRef<ScaleDrag | null>(null);
  const cornerRadiusRef = useRef<CornerRadiusDrag | null>(null);
  const arcRef = useRef<ArcHandleDrag | null>(null);
  const cropRef = useRef<CropDrag | null>(null);
  const gradientRef = useRef<GradientDrag | null>(null);
  const rotateRef = useRef<RotateDrag | null>(null);
  const rotationOriginRef = useRef<RotationOriginDrag | null>(null);
  const drawRef = useRef<DrawDrag | null>(null);
  const pencilRef = useRef<{
    pointerId: number;
    points: StrokePoint[];
    parentId: string;
    parentAbs: { x: number; y: number };
  } | null>(null);
  const penRef = useRef<PenSession | null>(null);
  const penHandleRef = useRef<PenHandleDrag | null>(null);
  const penEditRef = useRef<PenEditDrag | null>(null);
  const penAnchorIndexRef = useRef<PenAnchorRef | null>(null);
  const lastPenAnchorAtRef = useRef(0);
  const marqueeRef = useRef<MarqueeDrag | null>(null);
  const guideRef = useRef<GuideDrag | null>(null);
  const hoverGuideRef = useRef<number | null>(null);
  const spaceRef = useRef(false);
  /** 绘制时 Shift 的实时状态；键盘松开也要立刻刷新预览，不能等下一次 pointermove。 */
  const drawShiftRef = useRef(false);
  const dprRef = useRef(1);
  const lastStatsRef = useRef<DrawStats | null>(null);
  const panCacheRef = useRef<{ canvas: HTMLCanvasElement; pageBg: string } | null>(null);
  const zoomPreviewRef = useRef<{ cache: { canvas: HTMLCanvasElement; pageBg: string }; base: Viewport; target: Viewport } | null>(null);
  const panRafRef = useRef(0);
  const panDeltaRef = useRef({ x: 0, y: 0 });
  const wheelRafRef = useRef(0);
  const wheelEndRef = useRef(0);
  const wheelRef = useRef<{ x: number; y: number; delta: number; ctrl: boolean } | null>(null);
  const interactingRef = useRef(false);
  const guidesKeyRef = useRef('');
  const spacingKeyRef = useRef('');
  const [spaceDown, setSpaceDown] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [pencilPreview, setPencilPreview] = useState<StrokePoint[] | null>(null);
  const [linePreview, setLinePreview] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [penHover, setPenHover] = useState<{ x: number; y: number } | null>(null);
  const [penAnchorIndex, setPenAnchorIndex] = useState<PenAnchorRef | null>(null);
  const [penHint, setPenHint] = useState<string | null>(null);
  const penHintTimerRef = useRef(0);
  const [, setPenTick] = useState(0);
  const [marquee, setMarquee] = useState<ScreenRect | null>(null);
  const [snapGuides, setSnapGuides] = useState<SnapGuide[]>([]);
  const [spacingMarks, setSpacingMarks] = useState<SpacingHint[]>([]);
  const [dragSnapHint, setDragSnapHint] = useState(false);
  const [guideDraft, setGuideDraft] = useState<GuideDraft | null>(null);
  const [hoverGuide, setHoverGuide] = useState<number | null>(null);
  const [rotateHover, setRotateHover] = useState(false);
  const [rotationOriginOpen, setRotationOriginOpen] = useState(false);
  const [boardRename, setBoardRename] = useState<{ id: string; left: number; top: number; width: number; value: string } | null>(null);
  const [inlineText, setInlineText] = useState<{ id: string; value: string; original: string; caret?: number } | null>(null);
  const [assetTick, setAssetTick] = useState(0);
  const [scalePreview, setScalePreview] = useState<{ bounds: { x: number; y: number; w: number; h: number }; factor: number; anchor: { x: number; y: number } } | null>(null);
  const [measureHoverId, setMeasureHoverId] = useState<string | null>(null);
  const [eyeHover, setEyeHover] = useState<{ clientX: number; clientY: number; color: string; hint: string } | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  /** 右键命中的参考线序号；非空时右键菜单切到参考线配色。 */
  const [ctxGuide, setCtxGuide] = useState<number | null>(null);

  // 右键菜单位移：菜单高度随内容变化，挂载后量一次，向上/向左收进视口
  useLayoutEffect(() => {
    const el = contextMenuRef.current;
    if (!el || !contextMenu) return;
    el.style.transform = 'none';
    const rect = el.getBoundingClientRect();
    const dx = rect.right > window.innerWidth - 8 ? window.innerWidth - 8 - rect.right : 0;
    const dy = rect.bottom > window.innerHeight - 8 ? window.innerHeight - 8 - rect.bottom : 0;
    el.style.transform = `translate(${Math.min(0, dx)}px, ${Math.min(0, dy)}px)`;
  }, [contextMenu]);

  const { doc, pageId, viewport, selectedIds, viewSize } = s;

  useEffect(() => {
    const onAltDown = (event: KeyboardEvent) => {
      if (event.key !== 'Alt') return;
      const state = getState();
      const point = lastPointerRef.current;
      if (state.selectedIds.length !== 1 || !point) {
        setMeasureHoverId(null);
        return;
      }
      const world = screenToWorld(state.viewport, point.x, point.y);
      const currentPage = state.doc.pages.find((item) => item.id === state.pageId) ?? state.doc.pages[0];
      const hit = hitTestDeep(state.doc, currentPage, world.x, world.y);
      setMeasureHoverId(hit && hit.id !== state.selectedIds[0] ? hit.id : null);
    };
    const onAltUp = (event: KeyboardEvent) => {
      if (event.key === 'Alt') setMeasureHoverId(null);
    };
    const onBlur = () => setMeasureHoverId(null);
    window.addEventListener('keydown', onAltDown);
    window.addEventListener('keyup', onAltUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onAltDown);
      window.removeEventListener('keyup', onAltUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const page = doc.pages.find((p) => p.id === pageId) ?? doc.pages[0];
  const prototypeLines = page && selectedIds.length === 1 ? prototypeConnections(doc, page.id, selectedIds[0]) : [];
  const ctxNode = selectedIds.length === 1 ? doc.nodes[selectedIds[0]] : null;
  const ctxTop = topLevelSelection(doc, selectedIds);
  const ctxParentId = ctxTop.length ? doc.nodes[ctxTop[0]]?.parentId ?? null : null;
  const ctxCanVariant =
    ctxTop.length >= 2 &&
    Boolean(ctxParentId) &&
    ctxTop.every((id) => {
      const node = doc.nodes[id];
      return Boolean(
        node &&
          node.type === 'frame' &&
          node.isComponent &&
          !node.variantSetId &&
          !node.componentOf &&
          node.parentId === ctxParentId &&
          !node.locked,
      );
    });
  const ctxCanGroup =
    ctxTop.length >= 2 &&
    Boolean(ctxParentId) &&
    ctxTop.every((id) => {
      const node = doc.nodes[id];
      return Boolean(node && node.type !== 'page' && node.parentId === ctxParentId && !node.locked);
    });
  const booleanReady = selectedIds.length >= 2 ? vectorActionEligibility(doc, selectedIds, 'union') : null;
  const selectedBoolean =
    selectedIds.length === 1 && doc.nodes[selectedIds[0]]?.type === 'boolean'
      ? doc.nodes[selectedIds[0]]
      : null;
  const booleanBarActive = Boolean(selectedBoolean) || Boolean(booleanReady?.ok);
  const activePenNodeId = selectedIds.length === 1 ? selectedIds[0] : null;

  useEffect(() => {
    setPenAnchorSelection(
      activePenNodeId && penAnchorIndex
        ? { nodeId: activePenNodeId, contour: penAnchorIndex.contour, index: penAnchorIndex.index }
        : null,
    );
  }, [activePenNodeId, penAnchorIndex]);

  useEffect(() => () => {
    if (penHintTimerRef.current) window.clearTimeout(penHintTimerRef.current);
  }, []);

  function flashPenHint(text: string, duration = 2600) {
    setPenHint(text);
    if (penHintTimerRef.current) window.clearTimeout(penHintTimerRef.current);
    penHintTimerRef.current = window.setTimeout(() => setPenHint(null), duration);
  }

  // 复制为 SVG / PNG 这类异步动作由外壳发起，结果通过事件回到画布右下角的提示条。
  useEffect(() => {
    const onToast = (event: Event) => {
      const text = (event as CustomEvent<string>).detail;
      if (typeof text === 'string' && text) {
        // 崩溃恢复是“数据还在”的强提示，多留几秒，用户来得及看清再继续设计。
        flashPenHint(text, text.includes('恢复') ? 6000 : 2600);
      }
    };
    window.addEventListener('groma:toast', onToast);
    return () => window.removeEventListener('groma:toast', onToast);
  }, []);

  // 选中文本按 Enter 直接进编辑，和 Figma 一致。
  useEffect(() => {
    const onEditText = (event: Event) => {
      const id = (event as CustomEvent<{ id?: string }>).detail?.id;
      if (!id) return;
      const node = getState().doc.nodes[id];
      if (!node || node.type !== 'text' || node.locked) return;
      editor.select(id);
      setInlineText({ id, value: node.text ?? '', original: node.text ?? '', caret: (node.text ?? '').length });
      editor.beginTransaction(id);
    };
    window.addEventListener('groma:edit-text', onEditText);
    return () => window.removeEventListener('groma:edit-text', onEditText);
  }, []);

  function runQuickBoolean(op: BooleanOp) {
    const current = getState();
    const label = BOOLEAN_QUICK.find((item) => item.op === op)?.label ?? '布尔';
    const ready = vectorActionEligibility(current.doc, current.selectedIds, op);
    if (!ready.ok) {
      flashPenHint(`${label}不可用：${ready.reason}`);
      return;
    }
    if (editor.vectorSelected(op)) {
      flashPenHint(`${label}完成 · 已生成可展开布尔组`);
    } else {
      flashPenHint(`${label}失败：轮廓为空`);
    }
  }

  function switchBooleanOp(op: BooleanOp) {
    const label = BOOLEAN_QUICK.find((item) => item.op === op)?.label ?? '布尔';
    if (editor.setBooleanOp(op)) flashPenHint(`已切换为${label}`);
  }

  function showSnapGuides(next: SnapGuide[]) {
    const key = next
      .map((guide) => `${guide.axis}:${guide.position}:${guide.start}:${guide.end}:${guide.manual ? 1 : 0}:${(guide.marks ?? []).map((mark) => `${mark.x}/${mark.y}/${mark.kind}`).join(',')}`)
      .join('|');
    if (key === guidesKeyRef.current) return;
    guidesKeyRef.current = key;
    setSnapGuides(next);
  }

  function clearSnapGuides() {
    if (guidesKeyRef.current !== '') {
      guidesKeyRef.current = '';
      setSnapGuides([]);
    }
    clearSpacingMarks();
  }

  const spacingFrameRef = useRef(0);
  function showSpacingMarks(bounds: Rect, targets: Rect[], maxGap: number) {
    // 大工程拖动时，间距标注要把整页候选全扫一遍，逐帧算会直接吃掉拖动预算。
    // 候选超过 150 个就隔帧更新一次，视觉上只是标注慢半拍，手感明显更顺。
    if (targets.length > 150 && (spacingFrameRef.current++ & 1) === 1) return;
    const next = spacingHints(bounds, targets, maxGap);
    const key = next.map((mark) => `${mark.side}:${mark.gap}:${mark.x1}/${mark.y1}/${mark.x2}/${mark.y2}`).join('|');
    if (key === spacingKeyRef.current) return;
    spacingKeyRef.current = key;
    setSpacingMarks(next);
  }

  function clearSpacingMarks() {
    if (spacingKeyRef.current === '') return;
    spacingKeyRef.current = '';
    setSpacingMarks([]);
  }

  function pageGuides(current = getState()): Guide[] {
    if (!current.guidesVisible) return [];
    const currentPage = current.doc.pages.find((pg) => pg.id === current.pageId) ?? current.doc.pages[0];
    return currentPage?.guides ?? [];
  }

  function setHoverGuideIndex(index: number | null) {
    if (hoverGuideRef.current === index) return;
    hoverGuideRef.current = index;
    setHoverGuide(index);
  }

  function setHoverNodeIdStable(id: string | null) {
    if (hoverNodeRef.current === id) return;
    hoverNodeRef.current = id;
    setHoverNodeId(id);
  }

  function cancelHoverUpdate() {
    if (hoverRafRef.current !== null) {
      cancelAnimationFrame(hoverRafRef.current);
      hoverRafRef.current = null;
    }
  }

  /** 指针每帧最多命中一次，避免高分屏下 pointermove 连发把主线程塞满。 */
  function scheduleHoverUpdate() {
    if (hoverRafRef.current !== null) return;
    hoverRafRef.current = requestAnimationFrame(() => {
      hoverRafRef.current = null;
      const latest = getState();
      const p = lastPointerRef.current;
      if (!p || latest.tool !== 'move' || spaceRef.current || interactingRef.current) return;
      const page = latest.doc.pages.find((pg) => pg.id === latest.pageId) ?? latest.doc.pages[0];
      if (!page) return;
      const world = screenToWorld(latest.viewport, p.x, p.y);
      const hit = hitTestDeep(latest.doc, page, world.x, world.y);
      setHoverNodeIdStable(hit && !latest.selectedIds.includes(hit.id) ? hit.id : null);
    });
  }

  function guideAt(p: { x: number; y: number }, current = getState()): { index: number; guide: Guide } | null {
    if (current.tool !== 'move' || current.guidesLocked) return null;
    return hitTestGuide(pageGuides(current), p, current.viewport);
  }

  function startGuideDrag(
    e: React.PointerEvent<HTMLCanvasElement>,
    axis: Guide['axis'],
    mode: GuideDrag['mode'],
    index?: number,
    initialPosition?: number,
  ) {
    const p = contentPoint(e);
    const current = getState();
    const world = screenToWorld(current.viewport, p.x, p.y);
    const position = initialPosition ?? Math.round(axis === 'x' ? world.x : world.y);
    guideRef.current = {
      pointerId: e.pointerId,
      mode,
      axis,
      index,
      position,
      overRuler: p.x < 0 || p.y < 0,
    };
    setGuideDraft({ mode, axis, index, position, deleting: false });
    setInteracting(true);
  }

  function pickDpr(): number {
    const raw = window.devicePixelRatio || 1;
    const budget = Math.sqrt(8_000_000 / Math.max(1, viewSize.w * viewSize.h));
    return Math.max(1, Math.min(raw, 2, budget));
  }

  /** 选中层单独重绘：只画黄框和手柄，场景层不受选择变化影响。 */
  function paintSelection(v = getState().viewport, dpr = dprRef.current || 1) {
    const canvas = selectionCanvasRef.current;
    if (!canvas) return;
    const current = getState();
    const width = current.viewSize.w;
    const height = current.viewSize.h;
    if (width < RULER + 1 || height < RULER + 1) return;
    const pw = Math.max(1, Math.round(width * dpr));
    const ph = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (current.tool === 'scale') {
      ctx.clearRect(0, 0, pw, ph);
      return;
    }
    drawSelectionLayer(ctx, current.doc, current.selectedIds, v, { w: width, h: height, dpr }, {
      pixelGrid: current.pixelGrid,
      measure:
        current.selectedIds.length === 1 && measureHoverId && measureHoverId !== current.selectedIds[0]
          ? { fromId: current.selectedIds[0], toId: measureHoverId }
          : undefined,
    });
  }

  function captureContentCache(): { canvas: HTMLCanvasElement; pageBg: string } | null {
    const canvas = canvasRef.current;
    const current = getState();
    const width = current.viewSize.w;
    const height = current.viewSize.h;
    if (!canvas || width < RULER + 1 || height < RULER + 1) return null;
    const dpr = dprRef.current;
    const contentW = width - RULER;
    const contentH = height - RULER;
    const cache = document.createElement('canvas');
    cache.width = Math.max(1, Math.round(contentW * dpr));
    cache.height = Math.max(1, Math.round(contentH * dpr));
    const ctx = cache.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(
      canvas,
      Math.round(RULER * dpr),
      Math.round(RULER * dpr),
      cache.width,
      cache.height,
      0,
      0,
      cache.width,
      cache.height,
    );
    const currentPage = current.doc.pages.find((p) => p.id === current.pageId) ?? current.doc.pages[0];
    return { canvas: cache, pageBg: currentPage?.background ?? page.background };
  }

  function capturePanCache() {
    panCacheRef.current = captureContentCache();
  }

  function drawPanPreview(dx: number, dy: number) {
    const cache = panCacheRef.current;
    const canvas = canvasRef.current;
    if (!cache || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = dprRef.current;
    const contentW = viewSize.w - RULER;
    const contentH = viewSize.h - RULER;
    const v = { ...getState().viewport, x: getState().viewport.x + dx, y: getState().viewport.y + dy };

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = cache.pageBg;
    ctx.fillRect(0, 0, viewSize.w, viewSize.h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(RULER, RULER, contentW, contentH);
    ctx.clip();
    ctx.drawImage(cache.canvas, RULER + dx, RULER + dy, contentW, contentH);
    ctx.restore();
    drawRulers(ctx, v, viewSize.w, viewSize.h);
    paintSelection(v, dpr);
  }

  function drawZoomPreview(z: { cache: { canvas: HTMLCanvasElement; pageBg: string }; base: Viewport; target: Viewport }) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const current = getState();
    const dpr = dprRef.current;
    const contentW = current.viewSize.w - RULER;
    const contentH = current.viewSize.h - RULER;
    const ratio = z.target.scale / Math.max(z.base.scale, 0.0001);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = z.cache.pageBg;
    ctx.fillRect(0, 0, current.viewSize.w, current.viewSize.h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(RULER, RULER, contentW, contentH);
    ctx.clip();
    // 缩放过程中只缩放上一帧的位图：锚点、位置与最终视口一致，停手后再按真实矢量重画。
    ctx.drawImage(
      z.cache.canvas,
      RULER + z.target.x - z.base.x * ratio,
      RULER + z.target.y - z.base.y * ratio,
      contentW * ratio,
      contentH * ratio,
    );
    ctx.restore();
    drawRulers(ctx, z.target, current.viewSize.w, current.viewSize.h);
    paintSelection(z.target, dpr);
  }

  function flushZoomPreview() {
    const z = zoomPreviewRef.current;
    if (!z) return;
    zoomPreviewRef.current = null;
    if (wheelEndRef.current) {
      window.clearTimeout(wheelEndRef.current);
      wheelEndRef.current = 0;
    }
    interactingRef.current = false;
    setInteracting(false);
    if (z.target.x !== z.base.x || z.target.y !== z.base.y || z.target.scale !== z.base.scale) {
      editor.setViewport(z.target);
    }
  }

  function schedulePanPreview(dx: number, dy: number) {    panDeltaRef.current = { x: dx, y: dy };
    if (panRafRef.current) return;
    panRafRef.current = window.requestAnimationFrame(() => {
      panRafRef.current = 0;
      drawPanPreview(panDeltaRef.current.x, panDeltaRef.current.y);
    });
  }

  useEffect(() => {
    return () => {
      if (panRafRef.current) window.cancelAnimationFrame(panRafRef.current);
      if (moveRafRef.current) window.cancelAnimationFrame(moveRafRef.current);
    };
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const ro = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (!box) return;
      editor.setCanvasSize(Math.round(box.width), Math.round(box.height));
    });
    ro.observe(host);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    return subscribeImages(() => {
      invalidateOverviewFrameCache();
      setAssetTick((tick) => tick + 1);
    });
  }, []);

  useEffect(() => {
    if (!contextMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (e.target instanceof Node && contextMenuRef.current?.contains(e.target)) return;
      setContextMenu(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('blur', onPointerDown as EventListener);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('blur', onPointerDown as EventListener);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [contextMenu]);

  // 绘制中单独按/松 Shift 也要立刻改预览；否则松手时提交的是另一套尺寸。
  useEffect(() => {
    const syncShift = (e: KeyboardEvent) => {
      if (e.key !== 'Shift') return;
      drawShiftRef.current = e.shiftKey;
      const draft = drawRef.current;
      if (draft) paintDrawPreview(draft, e.shiftKey);
    };
    const onBlur = () => {
      drawShiftRef.current = false;
      const draft = drawRef.current;
      if (draft) paintDrawPreview(draft, false);
    };
    window.addEventListener('keydown', syncShift, true);
    window.addEventListener('keyup', syncShift, true);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', syncShift, true);
      window.removeEventListener('keyup', syncShift, true);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || viewSize.w === 0 || viewSize.h === 0) return;
    canvas.style.width = `${viewSize.w}px`;
    canvas.style.height = `${viewSize.h}px`;
    const dpr = pickDpr();
    let raf = 0;
    let warmRaf = 0;
    let warmIdle = 0;
    const render = (idle = false) => {
      raf = 0;
      const pw = Math.max(1, Math.round(viewSize.w * dpr));
      const ph = Math.max(1, Math.round(viewSize.h * dpr));
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
      if (!ctx) return;
      dprRef.current = dpr;
      const stats = drawEditor(ctx, doc, page, viewport, { w: viewSize.w, h: viewSize.h, dpr }, [], {
        interactive: interacting,
        cropPreviewId: s.cropId,
        selection: false,
        outline: s.outlineMode,
        hideNodeId: inlineText?.id ?? null,
        overviewBudget: idle ? 24 : undefined,
        overviewDeadlineMs: idle ? 26 : undefined,
        idleOverview: idle,
      });
      lastStatsRef.current = stats;
      // 首次进入百画板总览：先每帧补 6 张；空闲后切到每片 24 张预热，用户不操作时尽快补齐。
      if (stats.overviewPending > 0 && !interacting && !warmRaf && !warmIdle) {
        const win = window as Window & {
          requestIdleCallback?: (cb: () => void, options?: { timeout: number }) => number;
        };
        if (win.requestIdleCallback) {
          warmIdle = win.requestIdleCallback(() => {
            warmIdle = 0;
            render(true);
          }, { timeout: 160 });
        } else {
          warmRaf = window.requestAnimationFrame(() => {
            warmRaf = 0;
            render(false);
          });
        }
      }
    };
    // 拖动/缩放时一次事件可能触发多次状态更新，合并到下一帧只画一次。
    raf = window.requestAnimationFrame(() => render(false));
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      if (warmRaf) window.cancelAnimationFrame(warmRaf);
      const win = window as Window & { cancelIdleCallback?: (handle: number) => void };
      if (warmIdle && win.cancelIdleCallback) win.cancelIdleCallback(warmIdle);
    };
  }, [doc, page, viewport, viewSize.w, viewSize.h, interacting, assetTick, s.cropId, s.outlineMode, inlineText?.id]);

  useEffect(() => {
    const canvas = selectionCanvasRef.current;
    if (!canvas || viewSize.w === 0 || viewSize.h === 0) return;
    const dpr = pickDpr();
    paintSelection(viewport, dpr);
  }, [doc, viewport, selectedIds, viewSize.w, viewSize.h, s.pixelGrid, measureHoverId, s.tool]);

  useEffect(() => {
    const canvas = hoverCanvasRef.current;
    if (!canvas || viewSize.w === 0 || viewSize.h === 0) return;
    const dpr = pickDpr();
    const width = Math.max(1, Math.round(viewSize.w * dpr));
    const height = Math.max(1, Math.round(viewSize.h * dpr));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    canvas.style.width = `${viewSize.w}px`;
    canvas.style.height = `${viewSize.h}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawHoverLayer(ctx, doc, hoverNodeId, viewport, { w: viewSize.w, h: viewSize.h, dpr }, dpr);
  }, [doc, hoverNodeId, viewport, viewSize.w, viewSize.h]);

  useEffect(() => cancelHoverUpdate, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const finishWheel = () => {
      if (wheelEndRef.current) window.clearTimeout(wheelEndRef.current);
      wheelEndRef.current = window.setTimeout(() => {
        wheelEndRef.current = 0;
        flushZoomPreview();
      }, 180);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (panRef.current || moveRef.current || resizeRef.current || scaleRef.current || drawRef.current) return;
      const r = canvas.getBoundingClientRect();
      const cx = e.clientX - r.left - RULER;
      const cy = e.clientY - r.top - RULER;
      if (cx < 0 || cy < 0) return;

      const pending = wheelRef.current;
      wheelRef.current = {
        x: cx,
        y: cy,
        delta: (pending?.delta ?? 0) + e.deltaY,
        ctrl: e.ctrlKey,
      };
      // 触控板双指平移：deltaMode 为像素、带横向分量或小步长纵向位移；
      // 传统鼠标滚轮是 ±100 的大步长，仍保持滚轮缩放。Ctrl/⌘+双指仍是捏合缩放。
      const trackpadPan =
        !e.ctrlKey &&
        !e.metaKey &&
        e.deltaMode === 0 &&
        (Math.abs(e.deltaX) > 0.5 || Math.abs(e.deltaY) < 40);
      if (trackpadPan) {
        editor.panBy(-e.deltaX, -e.deltaY);
        return;
      }
      if (!zoomPreviewRef.current) {
        const cache = captureContentCache();
        if (!cache) return;
        const base = getState().viewport;
        zoomPreviewRef.current = { cache, base, target: base };
      }
      if (!interactingRef.current) {
        interactingRef.current = true;
        setInteracting(true);
      }
      finishWheel();

      if (wheelRafRef.current) return;
      wheelRafRef.current = window.requestAnimationFrame(() => {
        wheelRafRef.current = 0;
        const p = wheelRef.current;
        wheelRef.current = null;
        const z = zoomPreviewRef.current;
        if (!p || !z || panRef.current) return;
        const factor = Math.exp(-p.delta * (p.ctrl ? 0.003 : 0.0015));
        z.target = zoomAt(z.target, p.x, p.y, factor);
        drawZoomPreview(z);
      });
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      canvas.removeEventListener('wheel', onWheel);
      if (wheelRafRef.current) window.cancelAnimationFrame(wheelRafRef.current);
      if (wheelEndRef.current) window.clearTimeout(wheelEndRef.current);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (e.altKey && (e.ctrlKey || e.metaKey) && (e.key === 'm' || e.key === 'M')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        editor.toggleComments();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (!spaceRef.current) {
          spaceRef.current = true;
          setSpaceDown(true);
        }
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'r' || e.key === 'R')) {
        const s = getState();
        const node = s.selectedIds.length === 1 ? s.doc.nodes[s.selectedIds[0]] : null;
        if (node && !node.locked && node.type !== 'group' && node.type !== 'page') {
          e.preventDefault();
          e.stopImmediatePropagation();
          setRotationOriginOpen((open) => !open);
          return;
        }
      }
      if (penRef.current && (e.key === 'Enter' || e.key === 'Escape')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        finishPen(false);
        return;
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.key === 'Delete' || e.key === 'Backspace') &&
        penAnchorIndexRef.current !== null &&
        !penRef.current
      ) {
        if (deletePenContour()) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && penAnchorIndexRef.current !== null && !penRef.current) {
        if (deletePenAnchor()) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
      }
      const cropState = getState();
      if (e.key === 'Escape' && cropState.cropId) {
        e.preventDefault();
        e.stopImmediatePropagation();
        editor.exitImageCrop();
        return;
      }
      if (e.key === 'Enter' && !cropState.cropId && cropState.selectedIds.length === 1) {
        const node = cropState.doc.nodes[cropState.selectedIds[0]];
        if (node?.type === 'image' && !node.locked) {
          e.preventDefault();
          e.stopImmediatePropagation();
          editor.enterImageCrop(node.id);
          return;
        }
      }
      if (e.key === 'Escape' && penAnchorIndexRef.current !== null && !penEditRef.current) {
        penAnchorIndexRef.current = null;
        setPenAnchorIndex(null);
        bumpPen();
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && hoverGuideRef.current !== null) {
        e.preventDefault();
        e.stopPropagation();
        editor.removeGuide(hoverGuideRef.current);
        setHoverGuideIndex(null);
        return;
      }
      if (e.key === 'Escape' && guideRef.current) {
        guideRef.current = null;
        setGuideDraft(null);
        setInteracting(false);
        interactingRef.current = false;
        return;
      }
      if (e.key === 'Escape' && drawRef.current) {
        drawRef.current = null;
        setPreview(null);
      }
      if (e.key === 'Escape' && pencilRef.current) {
        pencilRef.current = null;
        setPencilPreview(null);
        setInteracting(false);
      } else if (e.key === 'Escape' && getState().tool === 'pencil') {
        editor.setTool('move');
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      spaceRef.current = false;
      setSpaceDown(false);
    };
    const onBlur = () => {
      spaceRef.current = false;
      setSpaceDown(false);
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  function contentPoint(e: React.PointerEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>) {
    // 指针事件会被 rAF 延后处理，此时 React 已把 currentTarget 置空，退回 canvasRef 取元素。
    const el = (e.currentTarget as HTMLCanvasElement | null) ?? canvasRef.current;
    if (!el) return { x: -1, y: -1 };
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left - RULER, y: e.clientY - r.top - RULER };
  }

  /** 吸管取样：直接读主画布像素，包含画板底色与图片；坐标按设备像素比换算。 */
  function sampleCanvasColor(p: { x: number; y: number }): string | null {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return null;
    const dpr = dprRef.current || 1;
    const x = Math.round((p.x + RULER) * dpr);
    const y = Math.round((p.y + RULER) * dpr);
    if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return null;
    try {
      const [r, g, b] = ctx.getImageData(x, y, 1, 1).data;
      const hex = (value: number) => value.toString(16).padStart(2, '0');
      return `#${hex(r)}${hex(g)}${hex(b)}`.toUpperCase();
    } catch {
      return null;
    }
  }

  /** 画布上的渐变手柄：线性拖端点改角度、拖整条线移位置；径向拖圆心 / 外圈。 */  function gradientGeometry() {
    const current = getState();
    if (current.tool !== 'move' || current.selectedIds.length !== 1) return null;
    const id = current.selectedIds[0];
    const node = current.doc.nodes[id];
    if (!node || node.locked || node.visible === false) return null;
    const found = firstGradientFill(node);
    if (!found) return null;
    const abs = absoluteRect(current.doc, id);
    const rotation = node.rotation ?? 0;
    const pivot = rotationPivot(node);
    const v = current.viewport;
    const base = { id, abs, rotation, pivot, fillIndex: found.index, fill: found.fill };
    if (found.fill.type === 'linear') {
      const paint = found.fill;
      const start = pointToViewport(abs, rotation, v, { x: paint.x1, y: paint.y1 }, pivot);
      const end = pointToViewport(abs, rotation, v, { x: paint.x2, y: paint.y2 }, pivot);
      const stops = paint.stops.map((stop, index) => ({
        index,
        stop,
        point: pointToViewport(abs, rotation, v, linearGradientPoint(paint, stop.offset), pivot),
      }));
      const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
      const length = Math.hypot(end.x - start.x, end.y - start.y);
      const normalX = length > 0.001 ? (end.y - start.y) / length : 0;
      const normalY = length > 0.001 ? -(end.x - start.x) / length : -1;
      const move = { x: mid.x + normalX * 20, y: mid.y + normalY * 20 };
      return { ...base, kind: 'linear' as const, start, end, mid, move, stops };
    }
    const center = pointToViewport(abs, rotation, v, { x: found.fill.cx, y: found.fill.cy }, pivot);
    const edge = pointToViewport(abs, rotation, v, { x: found.fill.cx + Math.max(1, found.fill.r), y: found.fill.cy }, pivot);
    return { ...base, kind: 'radial' as const, center, edge, mid: center };
  }

  function gradientHandleAt(point: { x: number; y: number }) {
    const geometry = gradientGeometry();
    if (!geometry) return null;
    if (geometry.kind === 'linear') {
      if (Math.hypot(point.x - geometry.start.x, point.y - geometry.start.y) <= 9) {
        return { geometry, handle: 'start' as const };
      }
      if (Math.hypot(point.x - geometry.end.x, point.y - geometry.end.y) <= 9) {
        return { geometry, handle: 'end' as const };
      }
      for (const item of geometry.stops) {
        if (item.index === 0 || item.index === geometry.stops.length - 1) continue;
        if (Math.hypot(point.x - item.point.x, point.y - item.point.y) <= 8) {
          return { geometry, handle: 'stop' as const, stopIndex: item.index };
        }
      }
      if (Math.hypot(point.x - geometry.move.x, point.y - geometry.move.y) <= 9) {
        return { geometry, handle: 'line' as const };
      }
      return null;
    }
    if (Math.hypot(point.x - geometry.edge.x, point.y - geometry.edge.y) <= 9) {
      return { geometry, handle: 'radius' as const };
    }
    if (Math.hypot(point.x - geometry.center.x, point.y - geometry.center.y) <= 9) {
      return { geometry, handle: 'center' as const };
    }
    return null;
  }

  function handleAt(worldX: number, worldY: number): Handle | null {
    const current = getState();
    if (current.selectedIds.length === 0) return null;
    if (current.selectedIds.length > 1) {
      if (!multiResizeEligible(current.doc, current.selectedIds)) return null;
      const bounds = selectionBounds(current.doc, current.selectedIds);
      if (!bounds) return null;
      const v = current.viewport;
      const x = bounds.x * v.scale + v.x;
      const y = bounds.y * v.scale + v.y;
      const w = bounds.w * v.scale;
      const h = bounds.h * v.scale;
      const handles: Array<[Handle, number, number]> = [
        ['tl', x, y],
        ['tr', x + w, y],
        ['bl', x, y + h],
        ['br', x + w, y + h],
        ['t', x + w / 2, y],
        ['r', x + w, y + h / 2],
        ['b', x + w / 2, y + h],
        ['l', x, y + h / 2],
      ];
      const sx = worldX * v.scale + v.x;
      const sy = worldY * v.scale + v.y;
      for (const [name, hx, hy] of handles) {
        if (Math.abs(sx - hx) <= 7 && Math.abs(sy - hy) <= 7) return name;
      }
      return null;
    }
    const sel = current.selectedIds[0];
    const node = current.doc.nodes[sel];
    if (!node || node.locked || node.type === 'group') return null;
    const r = absoluteRect(current.doc, sel);
    const v = current.viewport;
    const sx = worldX * v.scale + v.x;
    const sy = worldY * v.scale + v.y;
    const cx = (r.x + r.w / 2) * v.scale + v.x;
    const cy = (r.y + r.h / 2) * v.scale + v.y;
    const angle = ((node.rotation ?? 0) * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const lx = (sx - cx) * cos + (sy - cy) * sin + cx;
    const ly = -(sx - cx) * sin + (sy - cy) * cos + cy;
    const corners: Array<[Handle, number, number]> = [
      ['tl', cx - (r.w * v.scale) / 2, cy - (r.h * v.scale) / 2],
      ['tr', cx + (r.w * v.scale) / 2, cy - (r.h * v.scale) / 2],
      ['bl', cx - (r.w * v.scale) / 2, cy + (r.h * v.scale) / 2],
      ['br', cx + (r.w * v.scale) / 2, cy + (r.h * v.scale) / 2],
      ['t', cx, cy - (r.h * v.scale) / 2],
      ['r', cx + (r.w * v.scale) / 2, cy],
      ['b', cx, cy + (r.h * v.scale) / 2],
      ['l', cx - (r.w * v.scale) / 2, cy],
    ];
    for (const [name, hx, hy] of corners) {
      if (Math.abs(lx - hx) <= 7 && Math.abs(ly - hy) <= 7) return name;
    }
    return null;
  }

  /** Scale 工具四角命中：白底方块手柄，命中范围比普通缩放手柄略大。 */
  function scaleHandleAt(worldX: number, worldY: number): ScaleDrag['handle'] | null {
    const current = getState();
    if (current.tool !== 'scale' || !current.selectedIds.length) return null;
    const bounds = selectionBounds(current.doc, current.selectedIds);
    if (!bounds) return null;
    const v = current.viewport;
    const corners: Array<[ScaleDrag['handle'], number, number]> = [
      ['tl', bounds.x, bounds.y],
      ['tr', bounds.x + bounds.w, bounds.y],
      ['bl', bounds.x, bounds.y + bounds.h],
      ['br', bounds.x + bounds.w, bounds.y + bounds.h],
    ];
    for (const [name, wx, wy] of corners) {
      const sx = wx * v.scale + v.x;
      const sy = wy * v.scale + v.y;
      if (Math.abs(worldX * v.scale + v.x - sx) <= 9 && Math.abs(worldY * v.scale + v.y - sy) <= 9) return name;
    }
    return null;
  }

  function scaleFactorAt(drag: ScaleDrag, x: number, y: number): number {
    const dx = x - drag.anchor.x;
    const dy = y - drag.anchor.y;
    const len2 = drag.dir.x * drag.dir.x + drag.dir.y * drag.dir.y;
    if (len2 <= 0.0001) return drag.factor;
    const raw = (dx * drag.dir.x + dy * drag.dir.y) / len2;
    return Math.min(100, Math.max(0.01, raw));
  }

  /** 绘制形状时让当前角点吸附到图层边/中心与手动参考线；线段沿用自身角度吸附。 */
  function snapDrawPoint(tool: DrawDrag['tool'], point: { x: number; y: number }): { x: number; y: number } {
    if (tool === 'line' || tool === 'arrow') return point;
    const current = getState();
    const page = current.doc.pages.find((item) => item.id === current.pageId) ?? current.doc.pages[0];
    if (!page) return point;
    const targets = collectSnapTargets(current.doc, page, []);
    const snapped = snapSelectionBounds(
      { x: point.x, y: point.y, w: 0, h: 0 },
      targets,
      SNAP_PX / Math.max(0.0001, current.viewport.scale),
      !current.guidesVisible,
      page.guides ?? [],
    );
    showSnapGuides(snapped.guides);
    return { x: point.x + snapped.dx, y: point.y + snapped.dy };
  }

  /** 用当前指针位置和给定 Shift 状态重画绘制预览；松开 Shift 不必再移动鼠标。 */
  function paintDrawPreview(draft: DrawDrag, shiftKey: boolean) {
    const viewport = getState().viewport;
    if (draft.tool === 'line' || draft.tool === 'arrow') {
      const end = snapLinePoint(draft.startWorld, draft.currentWorld, shiftKey);
      setLinePreview({
        x1: draft.startWorld.x * viewport.scale + viewport.x,
        y1: draft.startWorld.y * viewport.scale + viewport.y,
        x2: end.x * viewport.scale + viewport.x,
        y2: end.y * viewport.scale + viewport.y,
      });
      return;
    }
    const rect = drawRectOf(draft, shiftKey);
    setPreview({
      x: rect.x * viewport.scale + viewport.x,
      y: rect.y * viewport.scale + viewport.y,
      w: rect.w * viewport.scale,
      h: rect.h * viewport.scale,
      tool: draft.tool,
    });
  }

  /** 旋转命中区：选中框四角外侧的一圈（Figma 同款，不画多余手柄）。 */
  function rotationGeometry() {
    const current = getState();
    if (current.tool !== 'move' || current.selectedIds.length !== 1) return null;
    const id = current.selectedIds[0];
    const node = current.doc.nodes[id];
    if (!node || node.locked || node.type === 'group' || node.type === 'page') return null;
    const r = absoluteRect(current.doc, id);
    const v = current.viewport;
    const pivot = rotationPivot(node);
    const center = { x: (r.x + r.w * pivot.x) * v.scale + v.x, y: (r.y + r.h * pivot.y) * v.scale + v.y };
    const left = r.w * pivot.x * v.scale;
    const right = r.w * (1 - pivot.x) * v.scale;
    const top = r.h * pivot.y * v.scale;
    const bottom = r.h * (1 - pivot.y) * v.scale;
    const angle = ((node.rotation ?? 0) * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const corners: Array<{ x: number; y: number; sx: number; sy: number }> = [];
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const lx = sx < 0 ? -left : right;
      const ly = sy < 0 ? -top : bottom;
      corners.push({
        sx,
        sy,
        x: center.x + lx * cos - ly * sin,
        y: center.y + lx * sin + ly * cos,
      });
    }
    return { id, node, abs: r, center, pivot, left, right, top, bottom, corners, angle, cos, sin };
  }

  function rotationHitAt(point: { x: number; y: number }) {
    const geometry = rotationGeometry();
    if (!geometry) return null;
    const dx = point.x - geometry.center.x;
    const dy = point.y - geometry.center.y;
    const lx = dx * geometry.cos + dy * geometry.sin;
    const ly = -dx * geometry.sin + dy * geometry.cos;
    // 只在框外、且贴着某个角的 6–26px 环带里命中，避免和角点缩放抢事件。
    const outside =
      lx < -geometry.left - 1 || lx > geometry.right + 1 || ly < -geometry.top - 1 || ly > geometry.bottom + 1;
    if (!outside) return null;
    const knob = {
      x: geometry.center.x + (geometry.top + 21) * geometry.sin,
      y: geometry.center.y - (geometry.top + 21) * geometry.cos,
    };
    if (Math.hypot(point.x - knob.x, point.y - knob.y) <= 10) return geometry;
    for (const corner of geometry.corners) {
      const distance = Math.hypot(point.x - corner.x, point.y - corner.y);
      if (distance >= 6 && distance <= 26) return geometry;
    }
    return null;
  }

  /** 画板名命中区：画板左上方那行 12px 标签，双击就地改名。 */
  function boardLabelAt(world: { x: number; y: number }) {
    const current = getState();
    const page = current.doc.pages.find((pg) => pg.id === current.pageId) ?? current.doc.pages[0];
    const root = current.doc.nodes[page.rootId];
    if (!root) return null;
    const v = current.viewport;
    let found: SceneNode | null = null;
    for (const id of root.children) {
      const node = current.doc.nodes[id];
      if (!node || node.visible === false || (node.type !== 'frame' && node.type !== 'section')) continue;
      const abs = absoluteRect(current.doc, id);
      const labelH = 22 / Math.max(0.05, v.scale);
      const labelW = Math.min(440, Math.max(60, node.name.length * 8 + 16)) / Math.max(0.05, v.scale);
      if (world.x >= abs.x - 2 && world.x <= abs.x + labelW && world.y <= abs.y - 1 && world.y >= abs.y - labelH) {
        found = node;
      }
    }
    return found;
  }

  /** 旋转原点标记：Alt+R 打开后显示在选中层当前原点，可拖动。 */
  function rotationOriginGeometry() {
    const current = getState();
    if (!rotationOriginOpen || current.tool !== 'move' || current.selectedIds.length !== 1) return null;
    const id = current.selectedIds[0];
    const node = current.doc.nodes[id];
    if (!node || node.locked || node.type === 'group' || node.type === 'page') return null;
    const r = absoluteRect(current.doc, id);
    const v = current.viewport;
    const pivot = rotationPivot(node);
    const point = {
      x: (r.x + r.w * pivot.x) * v.scale + v.x,
      y: (r.y + r.h * pivot.y) * v.scale + v.y,
    };
    return { id, node, abs: r, pivot, rotation: node.rotation ?? 0, point };
  }

  function rotationOriginHitAt(point: { x: number; y: number }) {
    const geometry = rotationOriginGeometry();
    if (!geometry) return null;
    return Math.hypot(point.x - geometry.point.x, point.y - geometry.point.y) <= 11 ? geometry : null;
  }

  /** 画布左上角圆角手柄：拖动它等于在右栏改“圆角”。 */
  function cornerRadiusHandleAt(point: { x: number; y: number }) {
    const current = getState();
    if (current.tool !== 'move' || current.selectedIds.length !== 1) return null;
    const node = current.doc.nodes[current.selectedIds[0]];
    if (!node || node.locked || !supportsCornerRadiusHandle(node)) return null;
    const r = absoluteRect(current.doc, node.id);
    const v = current.viewport;
    const inset = Math.min(11, (r.w * v.scale) / 3, (r.h * v.scale) / 3);
    const local = { x: inset / Math.max(v.scale, 0.01), y: inset / Math.max(v.scale, 0.01) };
    const screen = pointToViewport(r, node.rotation ?? 0, v, local, rotationPivot(node));
    if (Math.hypot(point.x - screen.x, point.y - screen.y) > 9) return null;
    const startRadius = node.cornerRadii?.length
      ? Math.max(...node.cornerRadii)
      : node.cornerRadius ?? 0;
    return {
      id: node.id,
      node,
      abs: r,
      rotation: node.rotation ?? 0,
      startRadius,
      max: Math.max(0, Math.min(r.w, r.h) / 2),
    };
  }

  function cropHitAt(current: ReturnType<typeof getState>, worldX: number, worldY: number): Handle | 'move' | null {
    if (!current.cropId) return null;
    const node = current.doc.nodes[current.cropId];
    if (!node || node.type !== 'image' || node.locked) return null;
    const r = absoluteRect(current.doc, node.id);
    if (worldX < r.x || worldY < r.y || worldX > r.x + r.w || worldY > r.y + r.h) return null;
    const crop = imageCropOf(node);
    const v = current.viewport;
    const sx = worldX * v.scale + v.x;
    const sy = worldY * v.scale + v.y;
    const left = (r.x + crop.x * r.w) * v.scale + v.x;
    const top = (r.y + crop.y * r.h) * v.scale + v.y;
    const right = (r.x + (crop.x + crop.w) * r.w) * v.scale + v.x;
    const bottom = (r.y + (crop.y + crop.h) * r.h) * v.scale + v.y;
    const corners: Array<[Handle, number, number]> = [
      ['tl', left, top],
      ['tr', right, top],
      ['bl', left, bottom],
      ['br', right, bottom],
    ];
    for (const [name, cx, cy] of corners) {
      if (Math.abs(sx - cx) <= 9 && Math.abs(sy - cy) <= 9) return name;
    }
    return 'move';
  }

  function cropNext(drag: CropDrag, worldX: number, worldY: number): ImageCrop {
    const node = getState().doc.nodes[drag.id];
    const w = Math.max(1, node?.w ?? drag.abs.w);
    const h = Math.max(1, node?.h ?? drag.abs.h);
    const px = (worldX - drag.abs.x) / w;
    const py = (worldY - drag.abs.y) / h;
    const start = drag.crop;
    const right = start.x + start.w;
    const bottom = start.y + start.h;
    if (drag.handle === 'move') {
      const x = Math.min(1 - start.w, Math.max(0, start.x + (worldX - drag.startWorld.x) / w));
      const y = Math.min(1 - start.h, Math.max(0, start.y + (worldY - drag.startWorld.y) / h));
      return { x, y, w: start.w, h: start.h };
    }
    let x = start.x;
    let y = start.y;
    let cw = start.w;
    let ch = start.h;
    if (drag.handle.includes('l')) {
      x = Math.min(right - MIN_IMAGE_CROP, Math.max(0, px));
      cw = right - x;
    } else {
      cw = Math.min(1 - start.x, Math.max(MIN_IMAGE_CROP, px - start.x));
    }
    if (drag.handle.includes('t')) {
      y = Math.min(bottom - MIN_IMAGE_CROP, Math.max(0, py));
      ch = bottom - y;
    } else {
      ch = Math.min(1 - start.y, Math.max(MIN_IMAGE_CROP, py - start.y));
    }
    return { x, y, w: cw, h: ch };
  }

  function cropRound(crop: ImageCrop): ImageCrop {
    const round = (v: number) => Math.round(v * 10000) / 10000;
    return { x: round(crop.x), y: round(crop.y), w: round(crop.w), h: round(crop.h) };
  }

  function bumpPen() {
    setPenTick((tick) => tick + 1);
  }

  function selectedPenPath(current: ReturnType<typeof getState>): SceneNode | null {
    if (current.tool !== 'pen' || current.selectedIds.length !== 1) return null;
    const node = current.doc.nodes[current.selectedIds[0]];
    if (!node || node.type !== 'path' || node.locked) return null;
    const count = node.pathContours?.reduce((sum, contour) => sum + contour.anchors.length, 0) ?? node.pathAnchors?.length ?? 0;
    return count >= 2 ? node : null;
  }

  function penParentAbs(current: ReturnType<typeof getState>, node: SceneNode): { x: number; y: number } {
    const parent = node.parentId ? current.doc.nodes[node.parentId] : undefined;
    return parent && parent.type !== 'page' ? absolutePosition(current.doc, parent.id) : { x: 0, y: 0 };
  }

  function penEditHit(
    current: ReturnType<typeof getState>,
    node: SceneNode,
    world: { x: number; y: number },
  ): { kind: PenEditDrag['kind']; contour: number; index: number } | null {
    const origin = absolutePosition(current.doc, node.id);
    const contours = pathContoursToWorld(node, origin);
    const scale = current.viewport.scale;
    for (let contour = 0; contour < contours.length; contour += 1) {
      const anchors = contours[contour].anchors;
      for (let index = 0; index < anchors.length; index += 1) {
        const anchor = anchors[index];
        if (Math.hypot(anchor.x - world.x, anchor.y - world.y) * scale <= 7) return { kind: 'anchor', contour, index };
      }
    }
    for (let contour = 0; contour < contours.length; contour += 1) {
      const anchors = contours[contour].anchors;
      for (let index = 0; index < anchors.length; index += 1) {
        const anchor = anchors[index];
        const inbound = { x: anchor.inX ?? anchor.x, y: anchor.inY ?? anchor.y };
        const outbound = { x: anchor.outX ?? anchor.x, y: anchor.outY ?? anchor.y };
        if (Math.hypot(inbound.x - anchor.x, inbound.y - anchor.y) > 0.5 && Math.hypot(inbound.x - world.x, inbound.y - world.y) * scale <= 6) {
          return { kind: 'in', contour, index };
        }
        if (Math.hypot(outbound.x - anchor.x, outbound.y - anchor.y) > 0.5 && Math.hypot(outbound.x - world.x, outbound.y - world.y) * scale <= 6) {
          return { kind: 'out', contour, index };
        }
      }
    }
    return null;
  }

  function beginPenEdit(
    e: React.PointerEvent<HTMLCanvasElement>,
    current: ReturnType<typeof getState>,
    node: SceneNode,
    hit: { kind: PenEditDrag['kind']; contour: number; index: number },
    world: { x: number; y: number },
  ) {
    const origin = absolutePosition(current.doc, node.id);
    penEditRef.current = {
      pointerId: e.pointerId,
      id: node.id,
      kind: hit.kind,
      contour: hit.contour,
      index: hit.index,
      contours: pathContoursToWorld(node, origin),
      parentAbs: penParentAbs(current, node),
      startWorld: world,
      moved: false,
    };
    penAnchorIndexRef.current = { contour: hit.contour, index: hit.index };
    setPenAnchorIndex({ contour: hit.contour, index: hit.index });
    editor.beginTransaction(node.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    bumpPen();
  }

  function insertPenAt(
    current: ReturnType<typeof getState>,
    node: SceneNode,
    world: { x: number; y: number },
  ): boolean {
    const origin = absolutePosition(current.doc, node.id);
    const contours = pathContoursToWorld(node, origin);
    let best: { contour: number; hit: NonNullable<ReturnType<typeof nearestOnPenPath>> } | null = null;
    for (let contour = 0; contour < contours.length; contour += 1) {
      const hit = nearestOnPenPath(contours[contour].anchors, contours[contour].closed, world);
      if (!hit) continue;
      if (!best || hit.distance < best.hit.distance) best = { contour, hit };
    }
    if (!best || best.hit.distance * current.viewport.scale > 6) return false;
    const next = contours.map((contour) => ({
      closed: contour.closed,
      anchors: contour.anchors.map((anchor) => ({ ...anchor })),
    }));
    const target = next[best.contour];
    const inserted = insertPenAnchor(target.anchors, target.closed, best.hit.segment, best.hit.t);
    const index = Math.min(best.hit.segment + 1, inserted.length - 1);
    inserted[index].vertexId = newPenVertexId();
    target.anchors = inserted;
    if (!editor.setPathContours(node.id, next)) return false;
    penAnchorIndexRef.current = { contour: best.contour, index };
    setPenAnchorIndex({ contour: best.contour, index });
    bumpPen();
    return true;
  }

  function deletePenAnchor(): boolean {
    const current = getState();
    const node = selectedPenPath(current);
    const selected = penAnchorIndexRef.current;
    if (!node || !selected) return false;
    const origin = absolutePosition(current.doc, node.id);
    const contours = pathContoursToWorld(node, origin);
    const contour = contours[selected.contour];
    if (!contour) {
      penAnchorIndexRef.current = null;
      setPenAnchorIndex(null);
      return true;
    }
    const next = removePenVertex(contours, selected);
    if (!next) return true;
    const nextContour = Math.min(selected.contour, next.length - 1);
    const nextRef: PenAnchorRef = {
      contour: nextContour,
      index: Math.min(selected.index, next[nextContour].anchors.length - 1),
    };
    if (!editor.setPathContours(node.id, next)) return true;
    penAnchorIndexRef.current = nextRef;
    setPenAnchorIndex(nextRef);
    bumpPen();
    return true;
  }

  function deletePenContour(): boolean {
    const current = getState();
    const node = selectedPenPath(current);
    const selected = penAnchorIndexRef.current;
    if (!node || !selected) return false;
    const origin = absolutePosition(current.doc, node.id);
    const contours = pathContoursToWorld(node, origin);
    if (contours.length <= 1) {
      flashPenHint('至少保留一条轮廓');
      return true;
    }
    const next = contours
      .filter((_, index) => index !== selected.contour)
      .map((contour) => ({ closed: contour.closed, anchors: contour.anchors.map((anchor) => ({ ...anchor })) }));
    const nextRef: PenAnchorRef = {
      contour: Math.min(selected.contour, next.length - 1),
      index: 0,
    };
    if (!editor.setPathContours(node.id, next)) return true;
    penAnchorIndexRef.current = nextRef;
    setPenAnchorIndex(nextRef);
    bumpPen();
    flashPenHint('已删除整条轮廓');
    return true;
  }


  function togglePenAnchorAt(e: React.MouseEvent<HTMLCanvasElement>): boolean {
    const current = getState();
    const node = selectedPenPath(current);
    if (!node) return false;
    const p = contentPoint(e);
    if (p.x < 0 || p.y < 0) return false;
    const world = screenToWorld(current.viewport, p.x, p.y);
    const hit = penEditHit(current, node, world);
    if (!hit || hit.kind !== 'anchor') return false;
    const origin = absolutePosition(current.doc, node.id);
    const contours = pathContoursToWorld(node, origin);
    const contour = contours[hit.contour];
    if (!contour) return false;
    const next = togglePenAnchorType(contour.anchors, contour.closed, hit.index);
    if (!next) return false;
    contour.anchors = next.anchors;
    const synced = syncSharedPenVertex(contours, { contour: hit.contour, index: hit.index });
    editor.setPathContours(node.id, synced);
    penAnchorIndexRef.current = { contour: hit.contour, index: hit.index };
    setPenAnchorIndex({ contour: hit.contour, index: hit.index });
    bumpPen();
    return true;
  }

  function finishPen(closed: boolean) {
    const session = penRef.current;
    penRef.current = null;
    penHandleRef.current = null;
    setPenHover(null);
    bumpPen();
    if (!session || session.anchors.length < 2) return;
    const closeIt = closed && session.anchors.length >= 3;
    if (session.targetId) {
      const current = getState();
      const node = current.doc.nodes[session.targetId];
      if (!node) return;
      const origin = absolutePosition(current.doc, node.id);
      const contours = pathContoursToWorld(node, origin);
      contours.push({
        closed: closeIt,
        anchors: session.anchors.map((anchor) => ({ ...anchor })),
      });
      editor.setPathContours(node.id, contours, false, !closeIt);
      editor.select(node.id);
      return;
    }
    const geometry = penGeometry(session.anchors, closed);
    if (!geometry) return;
    editor.addNode({
      type: 'path',
      parentId: session.parentId,
      x: geometry.x - session.parentAbs.x,
      y: geometry.y - session.parentAbs.y,
      w: geometry.w,
      h: geometry.h,
      pathData: geometry.pathData,
      pathW: geometry.pathW,
      pathH: geometry.pathH,
      pathAnchors: geometry.anchors,
      pathClosed: closeIt,
      fill: closeIt ? '#D9D9D9' : undefined,
      strokes: closeIt ? [] : undefined,
    });
    editor.setTool('move');
  }

  function penDown(
    e: React.PointerEvent<HTMLCanvasElement>,
    world: { x: number; y: number },
    current: ReturnType<typeof getState>,
    statePage: ReturnType<typeof getState>['doc']['pages'][number],
    root: SceneNode,
  ) {
    const session = penRef.current;
    const screenDistance = (point: { x: number; y: number }) =>
      Math.hypot(point.x - world.x, point.y - world.y) * current.viewport.scale;
    if (session && session.anchors.length >= 3 && screenDistance(session.anchors[0]) <= 8) {
      finishPen(true);
      return;
    }
    if (
      session &&
      session.anchors.length >= 2 &&
      screenDistance(session.anchors[session.anchors.length - 1]) <= 8 &&
      Date.now() - lastPenAnchorAtRef.current < 420
    ) {
      finishPen(false);
      return;
    }
    let active = session;
    if (!active) {
      const branchNode = e.altKey ? selectedPenPath(current) : null;
      if (branchNode) {
        active = {
          parentId: branchNode.parentId ?? statePage.rootId,
          parentAbs: penParentAbs(current, branchNode),
          anchors: [],
          targetId: branchNode.id,
        };
      } else {
        const parent = deepestFrame(current.doc, statePage, world.x, world.y) ?? root;
        const parentAbs = parent.type === 'page' ? { x: 0, y: 0 } : absolutePosition(current.doc, parent.id);
        active = { parentId: parent.id, parentAbs, anchors: [] };
      }
      penRef.current = active;
    }
    const anchor: PenAnchor = { x: world.x, y: world.y, vertexId: newPenVertexId() };
    active.anchors.push(anchor);
    lastPenAnchorAtRef.current = Date.now();
    penHandleRef.current = {
      pointerId: e.pointerId,
      index: active.anchors.length - 1,
      anchor: { x: world.x, y: world.y },
    };
    setPenHover(null);
    bumpPen();
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  useEffect(() => {
    if (s.tool !== 'pen' && penRef.current) finishPen(false);
  }, [s.tool]);

  useEffect(() => {
    const selected = penAnchorIndexRef.current;
    if (!selected) return;
    const node = s.selectedIds.length === 1 ? s.doc.nodes[s.selectedIds[0]] : undefined;
    const anchorCount =
      node?.type === 'path'
        ? node.pathContours?.[selected.contour]?.anchors.length ?? (selected.contour === 0 ? node.pathAnchors?.length ?? 0 : 0)
        : 0;
    const valid = s.tool === 'pen' && node?.type === 'path' && anchorCount > selected.index;
    if (!valid) {
      penAnchorIndexRef.current = null;
      setPenAnchorIndex(null);
    }
  }, [s.tool, s.selectedIds, s.doc]);

  function openContextMenu(e: React.MouseEvent<HTMLCanvasElement>) {
    e.preventDefault();
    flushZoomPreview();
    const p = contentPoint(e);
    const current = getState();
    const statePage = current.doc.pages.find((pg) => pg.id === current.pageId) ?? current.doc.pages[0];
    // 参考线优先：贴着线右键时给配色和删除，不要落到下面的图层。
    const guideAt = p.x >= 0 && p.y >= 0 ? hitTestGuide(statePage.guides ?? [], p, current.viewport, 6) : null;
    if (guideAt) {
      setCtxGuide(guideAt.index);
      setContextMenu({ x: Math.round(e.clientX), y: Math.round(e.clientY) });
      return;
    }
    setCtxGuide(null);
    let hit: SceneNode | null = null;
    if (p.x >= 0 && p.y >= 0) {
      const world = screenToWorld(current.viewport, p.x, p.y);
      hit = hitTestDeep(current.doc, statePage, world.x, world.y) ?? null;
    }
    if (hit) {
      if (!current.selectedIds.includes(hit.id)) editor.select(hit.id);
    } else {
      editor.clearSelection();
    }
    setContextMenu({ x: Math.round(e.clientX), y: Math.round(e.clientY) });
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    flushZoomPreview();
    cancelHoverUpdate();
    setHoverNodeIdStable(null);
    const p = contentPoint(e);
    if (e.button === 0 && !spaceRef.current && (p.x < 0 || p.y < 0)) {
      const rulerState = getState();
      if (rulerState.tool === 'move') {
        const axis: Guide['axis'] | null = p.y < 0 && p.x >= 0 ? 'y' : p.x < 0 && p.y >= 0 ? 'x' : null;
        if (axis) {
          e.preventDefault();
          startGuideDrag(e, axis, 'new');
          e.currentTarget.setPointerCapture(e.pointerId);
          return;
        }
      }
    }
    if (p.x < 0 || p.y < 0) return;
    const world = screenToWorld(viewport, p.x, p.y);
    const current = getState();
    const statePage = current.doc.pages.find((pg) => pg.id === current.pageId) ?? current.doc.pages[0];
    const root = current.doc.nodes[statePage.rootId];
    if (!root) return;

    if (e.button === 1 || spaceRef.current || current.tool === 'hand') {
      e.preventDefault();
      panRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        vx: current.viewport.x,
        vy: current.viewport.y,
        scale: current.viewport.scale,
      };
      capturePanCache();
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (e.button !== 0) return;

    if (current.tool === 'eyedropper') {
      e.preventDefault();
      const color = sampleCanvasColor(p);
      if (color) {
        if (current.selectedIds.length > 0) {
          editor.applySampledColor(color);
          setEyeHover({ clientX: e.clientX, clientY: e.clientY, color, hint: '已应用' });
        } else {
          void navigator.clipboard?.writeText(color).catch(() => undefined);
          setEyeHover({ clientX: e.clientX, clientY: e.clientY, color, hint: '已复制' });
        }
      }
      return;
    }

    if (current.tool === 'move' && current.cropId) {
      const cropHit = cropHitAt(current, world.x, world.y);
      if (cropHit) {
        const node = current.doc.nodes[current.cropId];
        if (!node) return;
        e.preventDefault();
        cropRef.current = {
          pointerId: e.pointerId,
          id: node.id,
          handle: cropHit,
          abs: absoluteRect(current.doc, node.id),
          startWorld: { x: world.x, y: world.y },
          crop: imageCropOf(node),
        };
        setHoverGuideIndex(null);
        editor.beginTransaction(node.id);
        setInteracting(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }

    if (current.tool === 'move') {
      const originHit = rotationOriginHitAt(p);
      if (originHit) {
        e.preventDefault();
        rotationOriginRef.current = {
          pointerId: e.pointerId,
          id: originHit.id,
          abs: originHit.abs,
          rotation: originHit.rotation,
          pivot: originHit.pivot,
        };
        setHoverGuideIndex(null);
        editor.beginTransaction(originHit.id);
        setInteracting(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
      const rotateHit = rotationHitAt(p);
      if (rotateHit) {
        e.preventDefault();
        const centerWorld = {
          x: rotateHit.abs.x + rotateHit.abs.w * rotateHit.pivot.x,
          y: rotateHit.abs.y + rotateHit.abs.h * rotateHit.pivot.y,
        };
        rotateRef.current = {
          pointerId: e.pointerId,
          id: rotateHit.id,
          centerWorld,
          startAngle: Math.atan2(world.y - centerWorld.y, world.x - centerWorld.x),
          startRotation: rotateHit.node.rotation ?? 0,
        };
        setHoverGuideIndex(null);
        editor.beginTransaction(rotateHit.id);
        setInteracting(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
      const radiusHit = cornerRadiusHandleAt(p);
      if (radiusHit) {
        e.preventDefault();
        cornerRadiusRef.current = {
          pointerId: e.pointerId,
          id: radiusHit.id,
          startRadius: radiusHit.startRadius,
          startWorld: world,
          rotation: radiusHit.rotation,
          max: radiusHit.max,
        };
        setHoverGuideIndex(null);
        editor.beginTransaction(radiusHit.id);
        setInteracting(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
      const gradientHit = gradientHandleAt(p);
      if (gradientHit) {
        e.preventDefault();
        gradientRef.current = {
          pointerId: e.pointerId,
          id: gradientHit.geometry.id,
          fillIndex: gradientHit.geometry.fillIndex,
          kind: gradientHit.geometry.kind,
          handle: gradientHit.handle,
          stopIndex: gradientHit.handle === 'stop' ? gradientHit.stopIndex : undefined,
          abs: gradientHit.geometry.abs,
          rotation: gradientHit.geometry.rotation,
          pivot: gradientHit.geometry.pivot,
          fill: gradientHit.geometry.fill,
          pointerLocal: worldToNodeLocal(gradientHit.geometry.abs, gradientHit.geometry.rotation, world, gradientHit.geometry.pivot),
        };
        setHoverGuideIndex(null);
        editor.beginTransaction(gradientHit.geometry.id);
        setInteracting(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }

    if (current.tool === 'pen' && !penRef.current) {
      const editNode = selectedPenPath(current);
      if (editNode) {
        const hit = penEditHit(current, editNode, world);
        if (e.altKey && hit?.kind === 'anchor') {
          const origin = absolutePosition(current.doc, editNode.id);
          const contours = pathContoursToWorld(editNode, origin);
          const anchor = contours[hit.contour]?.anchors[hit.index];
          if (anchor) {
            e.preventDefault();
            const seedId = anchor.vertexId ?? newPenVertexId();
            if (!anchor.vertexId) {
              anchor.vertexId = seedId;
              editor.setPathContours(editNode.id, contours, true);
            }
            penRef.current = {
              parentId: editNode.parentId ?? statePage.rootId,
              parentAbs: penParentAbs(current, editNode),
              anchors: [{ x: anchor.x, y: anchor.y, vertexId: seedId }],
              targetId: editNode.id,
              branch: true,
            };
            penAnchorIndexRef.current = null;
            setPenAnchorIndex(null);
            setPenHover(null);
            bumpPen();
            return;
          }
        }
        if (hit) {
          e.preventDefault();
          beginPenEdit(e, current, editNode, hit, world);
          return;
        }
        if (insertPenAt(current, editNode, world)) {
          e.preventDefault();
          return;
        }
      }
    }

    if (current.tool === 'pen') {
      e.preventDefault();
      penDown(e, world, current, statePage, root);
      return;
    }

    if (current.tool === 'scale') {
      e.preventDefault();
      const handle = scaleHandleAt(world.x, world.y);
      const bounds = selectionBounds(current.doc, current.selectedIds);
      if (handle && bounds) {
        const anchors: Record<ScaleDrag['handle'], { x: number; y: number }> = {
          tl: { x: bounds.x + bounds.w, y: bounds.y + bounds.h },
          tr: { x: bounds.x, y: bounds.y + bounds.h },
          bl: { x: bounds.x + bounds.w, y: bounds.y },
          br: { x: bounds.x, y: bounds.y },
        };
        const corners: Record<ScaleDrag['handle'], { x: number; y: number }> = {
          tl: { x: bounds.x, y: bounds.y },
          tr: { x: bounds.x + bounds.w, y: bounds.y },
          bl: { x: bounds.x, y: bounds.y + bounds.h },
          br: { x: bounds.x + bounds.w, y: bounds.y + bounds.h },
        };
        const anchor = anchors[handle];
        scaleRef.current = {
          pointerId: e.pointerId,
          ids: [...current.selectedIds],
          handle,
          bounds,
          anchor,
          dir: { x: corners[handle].x - anchor.x, y: corners[handle].y - anchor.y },
          factor: 1,
        };
        setScalePreview({ bounds, factor: 1, anchor });
        setInteracting(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
      const hit = hitTest(current.doc, statePage, world.x, world.y);
      if (hit) selectPick(current.doc, statePage, world.x, world.y, hit, e.shiftKey || e.ctrlKey || e.metaKey || current.clickAdditive);
      else editor.clearSelection();
      return;
    }

    if (current.tool === 'move') {
      if (current.selectedIds.length === 1) {
        const id = current.selectedIds[0];
        const mode = arcHandleAt(current.doc, id, world.x, world.y, current.viewport.scale);
        const node = current.doc.nodes[id];
        if (mode && node?.type === 'ellipse') {
          e.preventDefault();
          const rect = absoluteRect(current.doc, id);
          const arc = ellipseArcOf(node);
          arcRef.current = {
            pointerId: e.pointerId,
            id,
            mode,
            center: { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 },
            radius: { x: rect.w / 2, y: rect.h / 2 },
            rotation: node.rotation ?? 0,
            start: arc.start,
            sweep: arc.sweep,
          };
          editor.beginTransaction([id]);
          setInteracting(true);
          e.currentTarget.setPointerCapture(e.pointerId);
          return;
        }
      }
      const handle = handleAt(world.x, world.y);
      if (handle && current.selectedIds.length === 1) {
        const id = current.selectedIds[0];
        const node = current.doc.nodes[id];
        if (!node) return;
        resizeRef.current = {
          pointerId: e.pointerId,
          id,
          handle,
          abs: absoluteRect(current.doc, id),
          parentAbs: absolutePosition(current.doc, node.parentId ?? root.id),
          snapTargets: collectSnapTargets(current.doc, statePage, [id]),
        };
        setHoverGuideIndex(null);
        editor.beginTransaction(id);
        setInteracting(true);
        setDragSnapHint(true);
        clearSnapGuides();
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
      if (handle) {
        const ids = current.selectedIds;
        const bounds = selectionBounds(current.doc, ids);
        if (!bounds) return;
        const items: MultiResizeItem[] = [];
        for (const id of ids) {
          const node = current.doc.nodes[id];
          if (!node) continue;
          items.push({
            id,
            ...absoluteRect(current.doc, id),
            parentAbs: absolutePosition(current.doc, node.parentId ?? root.id),
          });
        }
        if (items.length < 2) return;
        multiResizeRef.current = {
          pointerId: e.pointerId,
          handle,
          bounds,
          items,
          snapTargets: collectSnapTargets(current.doc, statePage, ids),
        };
        setHoverGuideIndex(null);
        editor.beginTransaction(ids);
        setInteracting(true);
        setDragSnapHint(true);
        clearSnapGuides();
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }

      const guide = guideAt(p, current);
      if (guide) {
        e.preventDefault();
        setHoverGuideIndex(null);
        startGuideDrag(e, guide.guide.axis, 'move', guide.index, guide.guide.position);
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }

      const hit = hitTest(current.doc, statePage, world.x, world.y);
      // 分组只有点在子图层之间的空白处才算容器，点在子图层上应拖动整组。
      const deepHit = hit && hit.type === 'group'
        ? hitTestDeep(current.doc, statePage, world.x, world.y)
        : hit;
      const containerHit =
        hit &&
        (hit.type === 'frame' ||
          hit.type === 'section' ||
          (hit.type === 'group' && deepHit?.id === hit.id));
      // Shift / Ctrl / Cmd 或连选模式都把命中对象追加进选区；已选中的再点一次则移出。
      const additivePick = e.shiftKey || e.ctrlKey || e.metaKey || current.clickAdditive;
      if (hit && additivePick) {
        selectPick(current.doc, statePage, world.x, world.y, hit, true);
        return;
      }

      if (containerHit) {
        // 容器空白处按下：先按框选待定，拖动才框，原地松手才选容器本身。
        // 带 Shift / Ctrl / Cmd 或连选模式时原地松手把容器追加进已有选区，而不是清空重选。
        const containerAdditive = e.shiftKey || e.ctrlKey || e.metaKey || current.clickAdditive;
        setHoverGuideIndex(null);
        marqueeRef.current = {
          pointerId: e.pointerId,
          start: p,
          current: p,
          additive: containerAdditive,
          base: containerAdditive ? current.selectedIds : [],
          pendingId: hit.id,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }

      if (hit) {
        if (!current.selectedIds.includes(hit.id)) editor.select(hit.id);
        let ids = current.selectedIds.includes(hit.id) ? current.selectedIds : [hit.id];
        if (ids.some((id) => isAutoLayoutChild(current.doc, id))) {
          const node = current.doc.nodes[hit.id];
          if (ids.length === 1 && node?.parentId && !node.locked && current.doc.nodes[node.parentId]?.layout) {
            layoutReorderRef.current = {
              pointerId: e.pointerId,
              childId: node.id,
              parentId: node.parentId,
              startScreen: { x: p.x, y: p.y },
              moved: false,
            };
            editor.beginLayoutReorder(node.id);
            e.currentTarget.setPointerCapture(e.pointerId);
            setInteracting(true);
          }
          return;
        }
        ids = topLevelSelection(current.doc, ids).filter((id) => {
          const node = current.doc.nodes[id];
          return Boolean(node && node.type !== 'page' && !node.locked);
        });
        if (ids.length > 0) {
          const origins: Record<string, { x: number; y: number }> = {};
          for (const id of ids) {
            const node = current.doc.nodes[id];
            if (node) origins[id] = { x: node.x, y: node.y };
          }
          const bounds = selectionBounds(current.doc, ids);
          if (!bounds) return;
          setHoverGuideIndex(null);
          moveRef.current = {
            pointerId: e.pointerId,
            ids,
            startWorld: world,
            startScreen: { x: p.x, y: p.y },
            origins,
            startBounds: bounds,
            snapTargets: collectSnapTargets(current.doc, statePage, ids),
            clickOnlyId: current.selectedIds.length > 1 && current.selectedIds.includes(hit.id) ? hit.id : undefined,
            altClone: e.altKey,
            cloned: false,
          };
          if (!e.altKey) editor.beginTransaction(ids);
          setInteracting(true);
          setDragSnapHint(true);
          clearSnapGuides();
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        return;
      }

      // 空白处按下：开始框选。Shift / Ctrl / Cmd 框选为追加，不按修饰键清空旧选区。
      setHoverGuideIndex(null);
      const additiveMarquee = e.shiftKey || e.ctrlKey || e.metaKey;
      marqueeRef.current = {
        pointerId: e.pointerId,
        start: p,
        current: p,
        additive: additiveMarquee,
        base: additiveMarquee ? current.selectedIds : [],
      };
      setMarquee({ x: p.x, y: p.y, w: 0, h: 0 });
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (current.tool === 'pencil') {
      const parent = deepestFrame(current.doc, statePage, world.x, world.y) ?? root;
      const parentAbs = parent.type === 'page' ? { x: 0, y: 0 } : absolutePosition(current.doc, parent.id);
      pencilRef.current = { pointerId: e.pointerId, points: [{ x: world.x, y: world.y }], parentId: parent.id, parentAbs };
      setPencilPreview([{ x: p.x, y: p.y }]);
      setInteracting(true);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (current.tool === 'text') {
      // 点在已有文字上就接着改，不要压一层新文本。
      const deep = hitTestDeep(current.doc, statePage, world.x, world.y);
      const existing = deep?.type === 'text' ? deep : null;
      if (existing && !existing.locked) {
        editor.select(existing.id);
        editor.setTool('move');
        const abs = absoluteRect(current.doc, existing.id);
        setInlineText({
          id: existing.id,
          value: existing.text ?? '',
          original: existing.text ?? '',
          caret: caretIndexAt(existing, world.x - abs.x, world.y - abs.y),
        });
        editor.beginTransaction(existing.id);
        e.preventDefault();
        return;
      }
      const parent = deepestFrame(current.doc, statePage, world.x, world.y) ?? root;
      const parentAbs = parent.type === 'page' ? { x: 0, y: 0 } : absolutePosition(current.doc, parent.id);
      const id = editor.addNode({
        type: 'text',
        parentId: parent.id,
        x: world.x - parentAbs.x,
        y: world.y - parentAbs.y,
        w: 240,
        h: 40,
        textAutoResize: 'width',
      });
      editor.select(id);
      editor.setTool('move');
      // 建完文本直接进入输入态，不用再双击一次；默认“文本”全选，打字即替换。
      setInlineText({ id, value: '文本', original: '文本' });
      editor.beginTransaction(id);
      // 手指/鼠标松开时别把焦点抢回画布，否则刚挂上的输入框立刻失焦退出。
      e.preventDefault();
      return;
    }

    if (current.tool === 'frame' || current.tool === 'section' || current.tool === 'rect' || current.tool === 'ellipse' || current.tool === 'line' || current.tool === 'arrow' || current.tool === 'polygon' || current.tool === 'star' || current.tool === 'slice') {
      const startWorld = snapDrawPoint(current.tool, world);
      const parent =
        current.tool === 'frame'
          ? deepestFrameOrSection(current.doc, statePage, startWorld.x, startWorld.y) ?? root
          : current.tool === 'section'
            ? root
            : deepestFrame(current.doc, statePage, startWorld.x, startWorld.y) ?? root;
      const parentAbs = parent.type === 'page' ? { x: 0, y: 0 } : absolutePosition(current.doc, parent.id);
      drawShiftRef.current = e.shiftKey;
      drawRef.current = {
        pointerId: e.pointerId,
        tool: current.tool,
        startWorld,
        currentWorld: startWorld,
        parent,
        parentAbs,
      };
      clearSnapGuides();
      setInteracting(true);
      if (current.tool === 'line' || current.tool === 'arrow') {
        setPreview(null);
        setLinePreview({ x1: p.x, y1: p.y, x2: p.x, y2: p.y });
      } else {
        setPreview({ x: p.x, y: p.y, w: 0, h: 0, tool: current.tool });
      }
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  }

  // 指针移动统一合并到一帧：120Hz 鼠标一帧能来 2 次事件，
  // 每次都写 store 会让整棵树（含右栏）重渲染两遍，拖动就发涩。
  const moveRafRef = useRef(0);
  const movePendingRef = useRef<{ e: React.PointerEvent<HTMLCanvasElement>; el: HTMLCanvasElement } | null>(null);

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    movePendingRef.current = { e, el: e.currentTarget };
    if (moveRafRef.current) return;
    moveRafRef.current = window.requestAnimationFrame(() => {
      moveRafRef.current = 0;
      const pending = movePendingRef.current;
      movePendingRef.current = null;
      if (!pending) return;
      if (!pending.el.isConnected) return;
      processPointerMove(pending.e, pending.el);
    });
  }

  function processPointerMove(e: React.PointerEvent<HTMLCanvasElement>, el: HTMLCanvasElement) {
    const current = getState();
    if (current.tool === 'eyedropper') {
      const point = contentPoint(e);
      const color = sampleCanvasColor(point);
      setEyeHover(color ? { clientX: e.clientX, clientY: e.clientY, color, hint: current.selectedIds.length > 0 ? '点击应用' : '点击复制' } : null);
      el.style.cursor = 'crosshair';
    } else if (eyeHover) {
      setEyeHover(null);
    }
    if (current.tool === 'scale') {
      const point = contentPoint(e);
      const world = screenToWorld(current.viewport, point.x, point.y);
      const corner = scaleHandleAt(world.x, world.y);
      el.style.cursor =
        corner === 'tl' || corner === 'br' ? 'nwse-resize' : corner === 'tr' || corner === 'bl' ? 'nesw-resize' : 'default';
    } else if (el.style.cursor.includes('resize')) {
      el.style.cursor = '';
    }
    if (current.tool === 'move' && !arcRef.current && current.selectedIds.length === 1) {
      const p = contentPoint(e);
      const world = screenToWorld(current.viewport, p.x, p.y);
      if (arcHandleAt(current.doc, current.selectedIds[0], world.x, world.y, current.viewport.scale)) {
        el.style.cursor = 'grab';
      } else if (el.style.cursor === 'grab') {
        el.style.cursor = '';
      }
    }
    const pencil = pencilRef.current;
    if (pencil && pencil.pointerId === e.pointerId) {
      const p = contentPoint(e);
      const world = screenToWorld(current.viewport, p.x, p.y);
      const last = pencil.points[pencil.points.length - 1];
      const step = 1.2 / Math.max(0.25, current.viewport.scale);
      if (Math.hypot(world.x - last.x, world.y - last.y) >= step) {
        pencil.points.push({ x: world.x, y: world.y });
        setPencilPreview(
          pencil.points.map((point) => {
            const screen = worldToScreen(current.viewport, point.x, point.y);
            return { x: screen.x, y: screen.y };
          }),
        );
      }
      return;
    }
    const arcDrag = arcRef.current;
    if (arcDrag && arcDrag.pointerId === e.pointerId) {
      const p = contentPoint(e);
      const world = screenToWorld(current.viewport, p.x, p.y);
      const rotation = (arcDrag.rotation * Math.PI) / 180;
      const dx = world.x - arcDrag.center.x;
      const dy = world.y - arcDrag.center.y;
      const localX = dx * Math.cos(rotation) + dy * Math.sin(rotation);
      const localY = -dx * Math.sin(rotation) + dy * Math.cos(rotation);
      let degree = (Math.atan2(localY / Math.max(1, arcDrag.radius.y), localX / Math.max(1, arcDrag.radius.x)) * 180) / Math.PI;
      degree = ((degree % 360) + 360) % 360;
      if (e.shiftKey) degree = Math.round(degree / 15) * 15;
      const normalize = (value: number) => ((value % 360) + 360) % 360;
      if (arcDrag.mode === 'start') {
        const end = normalize(arcDrag.start + arcDrag.sweep);
        let sweep = normalize(end - degree);
        if (sweep < 0.5) sweep = 360;
        editor.updateSilent(arcDrag.id, { arcStart: Math.round(degree), arcSweep: Math.round(sweep) });
      } else {
        let sweep = normalize(degree - arcDrag.start);
        if (sweep < 0.5) sweep = 360;
        editor.updateSilent(arcDrag.id, { arcSweep: Math.round(sweep) });
      }
      return;
    }
    const cornerDrag = cornerRadiusRef.current;
    if (cornerDrag && cornerDrag.pointerId === e.pointerId) {
      const p = contentPoint(e);
      const world = screenToWorld(current.viewport, p.x, p.y);
      const angle = (cornerDrag.rotation * Math.PI) / 180;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const dx = world.x - cornerDrag.startWorld.x;
      const dy = world.y - cornerDrag.startWorld.y;
      // 往形状内部（右下）拖增大，往外拖减小；按节点自身旋转换到局部轴。
      const inward = (dx * cos + dy * sin + (-dx * sin + dy * cos)) / 2;
      const next = Math.max(0, Math.min(cornerDrag.max, Math.round(cornerDrag.startRadius + inward)));
      editor.updateSilent(cornerDrag.id, { cornerRadius: next, cornerRadii: undefined });
      return;
    }
    const cropDrag = cropRef.current;
    if (cropDrag && cropDrag.pointerId === e.pointerId) {
      const p = contentPoint(e);
      const world = screenToWorld(current.viewport, p.x, p.y);
      editor.updateSilent(cropDrag.id, { imageCrop: cropRound(cropNext(cropDrag, world.x, world.y)) });
      return;
    }
    const originDrag = rotationOriginRef.current;
    if (originDrag && originDrag.pointerId === e.pointerId) {
      const p = contentPoint(e);
      const world = screenToWorld(current.viewport, p.x, p.y);
      const abs = originDrag.abs;
      const angle = (originDrag.rotation * Math.PI) / 180;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const cx = abs.x + abs.w * originDrag.pivot.x;
      const cy = abs.y + abs.h * originDrag.pivot.y;
      const dx = world.x - cx;
      const dy = world.y - cy;
      const localX = abs.w * originDrag.pivot.x + dx * cos + dy * sin;
      const localY = abs.h * originDrag.pivot.y - dx * sin + dy * cos;
      const nx = Math.min(1, Math.max(0, localX / Math.max(1, abs.w)));
      const ny = Math.min(1, Math.max(0, localY / Math.max(1, abs.h)));
      editor.updateSilent(originDrag.id, {
        rotationOrigin: { x: Math.round(nx * 1000) / 1000, y: Math.round(ny * 1000) / 1000 },
      });
      return;
    }

    const rotateDrag = rotateRef.current;
    if (rotateDrag && rotateDrag.pointerId === e.pointerId) {
      const p = contentPoint(e);
      const world = screenToWorld(current.viewport, p.x, p.y);
      const angle = Math.atan2(world.y - rotateDrag.centerWorld.y, world.x - rotateDrag.centerWorld.x);
      let next = rotateDrag.startRotation + ((angle - rotateDrag.startAngle) * 180) / Math.PI;
      // 拖手旋转不要 0.0x 的碎角度：默认取整度，按住 Shift 走 10° 档。
      next = snapRotationDegrees(next, e.shiftKey);
      editor.updateSilent(rotateDrag.id, { rotation: next });
      return;
    }
    const gradientDrag = gradientRef.current;
    if (gradientDrag && gradientDrag.pointerId === e.pointerId) {
      const p = contentPoint(e);
      const world = screenToWorld(current.viewport, p.x, p.y);
      const local = worldToNodeLocal(gradientDrag.abs, gradientDrag.rotation, world, gradientDrag.pivot);
      const base = gradientDrag.fill;
      let next = base;
      if (base.type === 'linear') {
        if (gradientDrag.handle === 'start' || gradientDrag.handle === 'end') {
          const anchor = gradientDrag.handle === 'start' ? { x: base.x2, y: base.y2 } : { x: base.x1, y: base.y1 };
          let point = { x: local.x, y: local.y };
          if (e.shiftKey) {
            const distance = Math.hypot(point.x - anchor.x, point.y - anchor.y);
            const angle = Math.atan2(point.y - anchor.y, point.x - anchor.x);
            const step = Math.PI / 12;
            const snapped = Math.round(angle / step) * step;
            point = { x: anchor.x + Math.cos(snapped) * distance, y: anchor.y + Math.sin(snapped) * distance };
          }
          next = setLinearGradientEndpoint(base, gradientDrag.handle, point.x, point.y);
        } else if (gradientDrag.handle === 'line') {
          next = moveLinearGradient(
            base,
            local.x - gradientDrag.pointerLocal.x,
            local.y - gradientDrag.pointerLocal.y,
          );
        } else if (gradientDrag.handle === 'stop' && gradientDrag.stopIndex !== undefined) {
          next = setGradientStopOffset(base, gradientDrag.stopIndex, linearGradientOffsetAt(base, local.x, local.y));
        }
        const linear = next as Extract<GradientFill, { type: 'linear' }>;
        const round = (value: number) => Math.round(value * 10) / 10;
        const rounded = {
          ...linear,
          x1: round(linear.x1),
          y1: round(linear.y1),
          x2: round(linear.x2),
          y2: round(linear.y2),
          stops: linear.stops.map((stop) => ({ ...stop, offset: Math.round(stop.offset * 1000) / 1000 })),
        };
        const fills = current.doc.nodes[gradientDrag.id]?.fills ? [...current.doc.nodes[gradientDrag.id].fills] : [];
        fills[gradientDrag.fillIndex] = rounded;
        editor.updateSilent(gradientDrag.id, { fills });
      } else {
        const round = (value: number) => Math.round(value * 10) / 10;
        if (gradientDrag.handle === 'center') {
          next = { ...base, cx: round(local.x), cy: round(local.y) };
        } else if (gradientDrag.handle === 'radius') {
          next = { ...base, r: Math.max(1, round(Math.hypot(local.x - base.cx, local.y - base.cy))) };
        }
        const fills = current.doc.nodes[gradientDrag.id]?.fills ? [...current.doc.nodes[gradientDrag.id].fills] : [];
        fills[gradientDrag.fillIndex] = next;
        editor.updateSilent(gradientDrag.id, { fills });
      }
      return;
    }
    const edit = penEditRef.current;
    if (edit && edit.pointerId === e.pointerId) {
      const p = contentPoint(e);
      const world = screenToWorld(current.viewport, p.x, p.y);
      const nextContours: PenContour[] = edit.contours.map((contour) => ({
        closed: contour.closed,
        anchors: contour.anchors.map((anchor) => ({
          ...anchor,
          inX: anchor.inX ?? anchor.x,
          inY: anchor.inY ?? anchor.y,
          outX: anchor.outX ?? anchor.x,
          outY: anchor.outY ?? anchor.y,
        })),
      }));
      const target = nextContours[edit.contour];
      const original = edit.contours[edit.contour]?.anchors[edit.index];
      const anchor = target?.anchors[edit.index];
      if (target && original && anchor) {
        if (edit.kind === 'anchor') {
          const dx = world.x - edit.startWorld.x;
          const dy = world.y - edit.startWorld.y;
          anchor.x = original.x + dx;
          anchor.y = original.y + dy;
          anchor.inX = (original.inX ?? original.x) + dx;
          anchor.inY = (original.inY ?? original.y) + dy;
          anchor.outX = (original.outX ?? original.x) + dx;
          anchor.outY = (original.outY ?? original.y) + dy;
        } else if (edit.kind === 'out') {
          anchor.outX = world.x;
          anchor.outY = world.y;
          if (!e.altKey) {
            anchor.inX = anchor.x * 2 - world.x;
            anchor.inY = anchor.y * 2 - world.y;
          }
        } else {
          anchor.inX = world.x;
          anchor.inY = world.y;
          if (!e.altKey) {
            anchor.outX = anchor.x * 2 - world.x;
            anchor.outY = anchor.y * 2 - world.y;
          }
        }
        if (Math.hypot(world.x - edit.startWorld.x, world.y - edit.startWorld.y) > 1) edit.moved = true;
        const synced = syncSharedPenVertex(nextContours, { contour: edit.contour, index: edit.index });
        editor.setPathContours(edit.id, synced, true);
        bumpPen();
      }
      return;
    }
    if (penHandleRef.current?.pointerId === e.pointerId) {
      const p = contentPoint(e);
      const world = screenToWorld(current.viewport, p.x, p.y);
      const session = penRef.current;
      const drag = penHandleRef.current;
      const anchor = session?.anchors[drag.index];
      if (session && anchor) {
        const dx = world.x - drag.anchor.x;
        const dy = world.y - drag.anchor.y;
        if (Math.hypot(dx, dy) > 2) {
          anchor.outX = world.x;
          anchor.outY = world.y;
          anchor.inX = drag.anchor.x - dx;
          anchor.inY = drag.anchor.y - dy;
          bumpPen();
        }
      }
      return;
    }
    if (penRef.current) {
      const p = contentPoint(e);
      if (p.x >= 0 && p.y >= 0) {
        const world = screenToWorld(current.viewport, p.x, p.y);
        setPenHover((previous) => {
          if (previous && Math.hypot(previous.x - world.x, previous.y - world.y) < 0.5) return previous;
          return world;
        });
      }
    }
    const activeGuide = guideRef.current;
    if (activeGuide && activeGuide.pointerId === e.pointerId) {
      const gp = contentPoint(e);
      const world = screenToWorld(current.viewport, gp.x, gp.y);
      const overRuler = gp.x < 0 || gp.y < 0;
      const position = Math.round(activeGuide.axis === 'x' ? world.x : world.y);
      activeGuide.position = position;
      activeGuide.overRuler = overRuler;
      setGuideDraft({
        mode: activeGuide.mode,
        axis: activeGuide.axis,
        index: activeGuide.index,
        position,
        deleting: activeGuide.mode === 'move' && overRuler,
      });
      return;
    }

    const pan = panRef.current;
    if (pan && pan.pointerId === e.pointerId) {
      const dx = e.clientX - pan.startX;
      const dy = e.clientY - pan.startY;
      if (panCacheRef.current) {
        schedulePanPreview(dx, dy);
      } else {
        editor.setViewport({
          x: pan.vx + dx,
          y: pan.vy + dy,
          scale: pan.scale,
        });
      }
      return;
    }

    const p = contentPoint(e);
    if (p.x < 0 || p.y < 0) {
      lastPointerRef.current = null;
      setHoverGuideIndex(null);
      setCursor(null);
      setMeasureHoverId(null);
      return;
    }
    lastPointerRef.current = { x: p.x, y: p.y };
    const world = screenToWorld(current.viewport, p.x, p.y);
    setHoverGuideIndex(guideAt(p, current)?.index ?? null);
    if (current.tool === 'move' && !spaceRef.current && !interactingRef.current) {
      scheduleHoverUpdate();
    } else {
      cancelHoverUpdate();
      setHoverNodeIdStable(null);
    }
    setCursor({ x: Math.round(world.x), y: Math.round(world.y) });
    const overRotate = rotationHitAt(p) !== null;
    setRotateHover((previous) => (previous === overRotate ? previous : overRotate));
    if (e.altKey && current.selectedIds.length === 1) {
      const measurePage = current.doc.pages.find((pg) => pg.id === current.pageId) ?? current.doc.pages[0];
      const hit = hitTestDeep(current.doc, measurePage, world.x, world.y);
      setMeasureHoverId((previous) => {
        const next = hit && hit.id !== current.selectedIds[0] ? hit.id : null;
        return previous === next ? previous : next;
      });
    } else {
      setMeasureHoverId(null);
    }

    const marq = marqueeRef.current;
    if (marq && marq.pointerId === e.pointerId) {
      marq.current = p;
      const distance = Math.hypot(p.x - marq.start.x, p.y - marq.start.y);
      if (marq.pendingId && distance < 4) return;
      const x = Math.min(marq.start.x, p.x);
      const y = Math.min(marq.start.y, p.y);
      setMarquee({ x, y, w: Math.abs(p.x - marq.start.x), h: Math.abs(p.y - marq.start.y) });
      return;
    }

    const reorder = layoutReorderRef.current;
    if (reorder && reorder.pointerId === e.pointerId) {
      if (!reorder.moved && Math.hypot(p.x - reorder.startScreen.x, p.y - reorder.startScreen.y) < 4) return;
      reorder.moved = true;
      const state = getState();
      const parent = state.doc.nodes[reorder.parentId];
      if (parent?.layout) {
        editor.reorderLayoutChild(reorder.childId, autoLayoutDropIndex(state.doc, parent, reorder.childId, world));
      }
      return;
    }

    const move = moveRef.current;
    if (move && move.pointerId === e.pointerId) {
      const rawDx = world.x - move.startWorld.x;
      const rawDy = world.y - move.startWorld.y;
      if (move.altClone && !move.cloned) {
        if (Math.hypot(rawDx, rawDy) * current.viewport.scale < 4) return;
        editor.duplicateSelected(0, 0);
        const cloned = getState();
        move.ids = cloned.selectedIds;
        move.origins = {};
        for (const id of move.ids) {
          const node = cloned.doc.nodes[id];
          if (node) move.origins[id] = { x: node.x, y: node.y };
        }
        const dragPage = cloned.doc.pages.find((pg) => pg.id === cloned.pageId) ?? cloned.doc.pages[0];
        move.snapTargets = collectSnapTargets(cloned.doc, dragPage, move.ids);
        move.cloned = true;
        editor.beginTransaction(move.ids);
      }
      const proposed = {
        ...move.startBounds,
        x: move.startBounds.x + rawDx,
        y: move.startBounds.y + rawDy,
      };
      const snap = snapSelectionBounds(
        proposed,
        move.snapTargets,
        SNAP_PX / current.viewport.scale,
        e.altKey,
        pageGuides(current),
      );
      let dx = rawDx + snap.dx;
      let dy = rawDy + snap.dy;
      if (e.shiftKey) {
        if (Math.abs(rawDx) >= Math.abs(rawDy)) dy = 0;
        else dx = 0;
      }
      showSnapGuides(snap.guides);
      showSpacingMarks(
        { ...proposed, x: proposed.x + dx, y: proposed.y + dy },
        move.snapTargets,
        180 / current.viewport.scale,
      );
      const patches: Array<{ id: string; patch: { x: number; y: number } }> = [];
      for (const id of move.ids) {
        const origin = move.origins[id];
        if (!origin) continue;
        patches.push({ id, patch: { x: Math.round(origin.x + dx), y: Math.round(origin.y + dy) } });
      }
      editor.updateManySilent(patches);
      return;
    }

    const scale = scaleRef.current;
    if (scale && scale.pointerId === e.pointerId) {
      const factor = scaleFactorAt(scale, world.x, world.y);
      scale.factor = factor;
      setScalePreview({ bounds: scale.bounds, factor, anchor: scale.anchor });
      return;
    }

    const multiResize = multiResizeRef.current;
    if (multiResize && multiResize.pointerId === e.pointerId) {
      const horizontal = multiResize.handle.includes('l') || multiResize.handle.includes('r');
      const vertical = multiResize.handle.includes('t') || multiResize.handle.includes('b');
      let { x, y, w, h } = multiResize.bounds;
      if (horizontal) {
        if (multiResize.handle.includes('l')) {
          const nx = Math.min(world.x, x + w - 1);
          w = x + w - nx;
          x = nx;
        } else {
          w = Math.max(1, world.x - x);
        }
      }
      if (vertical) {
        if (multiResize.handle.includes('t')) {
          const ny = Math.min(world.y, y + h - 1);
          h = y + h - ny;
          y = ny;
        } else {
          h = Math.max(1, world.y - y);
        }
      }
      if (horizontal && vertical) {
        const snap = snapResizeRect(
          { x, y, w, h },
          multiResize.handle.includes('l') ? 'left' : 'right',
          multiResize.handle.includes('t') ? 'top' : 'bottom',
          multiResize.snapTargets,
          SNAP_PX / current.viewport.scale,
          e.altKey,
          pageGuides(current),
        );
        x = snap.rect.x;
        y = snap.rect.y;
        w = snap.rect.w;
        h = snap.rect.h;
        showSnapGuides(snap.guides);
      } else {
        const edge = horizontal
          ? multiResize.handle.includes('l') ? 'left' : 'right'
          : multiResize.handle.includes('t') ? 'top' : 'bottom';
        const snap = snapResizeEdge(
          { x, y, w, h },
          edge,
          multiResize.snapTargets,
          SNAP_PX / current.viewport.scale,
          e.altKey,
          pageGuides(current),
        );
        x = snap.rect.x;
        y = snap.rect.y;
        w = snap.rect.w;
        h = snap.rect.h;
        showSnapGuides(snap.guides);
      }
      if (e.shiftKey && multiResize.bounds.w > 0 && multiResize.bounds.h > 0) {
        const ratio = multiResize.bounds.w / multiResize.bounds.h;
        const widthChange = Math.abs(w / multiResize.bounds.w - 1);
        const heightChange = Math.abs(h / multiResize.bounds.h - 1);
        if (widthChange >= heightChange) h = Math.max(1, w / ratio);
        else w = Math.max(1, h * ratio);
        if (multiResize.handle.includes('l')) x = multiResize.bounds.x + multiResize.bounds.w - w;
        if (multiResize.handle.includes('t')) y = multiResize.bounds.y + multiResize.bounds.h - h;
      }
      const source = new Map(multiResize.items.map((item) => [item.id, item]));
      const scaled = scaleSelectionRects(multiResize.items, multiResize.bounds, { x, y, w, h });
      editor.updateManySilent(
        scaled.map((item) => {
          const origin = source.get(item.id);
          return {
            id: item.id,
            patch: {
              x: Math.round(item.x - (origin?.parentAbs.x ?? 0)),
              y: Math.round(item.y - (origin?.parentAbs.y ?? 0)),
              w: Math.max(1, Math.round(item.w)),
              h: Math.max(1, Math.round(item.h)),
            },
          };
        }),
      );
      return;
    }

    const resize = resizeRef.current;
    if (resize && resize.pointerId === e.pointerId) {
      const horizontal = resize.handle.includes('l') || resize.handle.includes('r');
      const vertical = resize.handle.includes('t') || resize.handle.includes('b');
      const resizeNode = current.doc.nodes[resize.id];
      const rotation = resizeNode?.rotation ?? 0;
      const resizePivot = resizeNode ? rotationPivot(resizeNode) : { x: 0.5, y: 0.5 };
      let { x, y, w, h } = resize.abs;
      if (rotation !== 0) {
        const angle = (rotation * Math.PI) / 180;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const oldW = resize.abs.w;
        const oldH = resize.abs.h;
        const cx = resize.abs.x + oldW * resizePivot.x;
        const cy = resize.abs.y + oldH * resizePivot.y;
        const dx = world.x - cx;
        const dy = world.y - cy;
        // 指针换算回节点未旋转的局部坐标（原点为旋转原点），再按局部轴改宽高。
        const localX = dx * cos + dy * sin + oldW * resizePivot.x;
        const localY = -dx * sin + dy * cos + oldH * resizePivot.y;
        let w = oldW;
        let h = oldH;
        if (horizontal) w = Math.max(1, resize.handle.includes('l') ? oldW - localX : localX);
        if (vertical) h = Math.max(1, resize.handle.includes('t') ? oldH - localY : localY);
        if (e.shiftKey && oldW > 0 && oldH > 0) {
          const ratio = oldW / oldH;
          const widthChange = Math.abs(w / oldW - 1);
          const heightChange = Math.abs(h / oldH - 1);
          if (widthChange >= heightChange) h = Math.max(1, w / ratio);
          else w = Math.max(1, h * ratio);
        }
        // 固定对边/对角，按旋转原点换算，避免旋转后拉伸把另一条边也带走。
        const fixedX = resize.handle.includes('l') ? oldW * (1 - resizePivot.x) : resize.handle.includes('r') ? -oldW * resizePivot.x : 0;
        const fixedY = resize.handle.includes('t') ? oldH * (1 - resizePivot.y) : resize.handle.includes('b') ? -oldH * resizePivot.y : 0;
        const fixedWorld = {
          x: cx + fixedX * cos - fixedY * sin,
          y: cy + fixedX * sin + fixedY * cos,
        };
        const nextFixedX = resize.handle.includes('l') ? w * (1 - resizePivot.x) : resize.handle.includes('r') ? -w * resizePivot.x : 0;
        const nextFixedY = resize.handle.includes('t') ? h * (1 - resizePivot.y) : resize.handle.includes('b') ? -h * resizePivot.y : 0;
        const nextCenter = {
          x: fixedWorld.x - (nextFixedX * cos - nextFixedY * sin),
          y: fixedWorld.y - (nextFixedX * sin + nextFixedY * cos),
        };
        x = nextCenter.x - w * resizePivot.x;
        y = nextCenter.y - h * resizePivot.y;
        editor.updateSilent(resize.id, {
          x: Math.round(x - resize.parentAbs.x),
          y: Math.round(y - resize.parentAbs.y),
          w: Math.round(w),
          h: Math.round(h),
        });
        return;
      }
      if (horizontal) {
        if (resize.handle.includes('l')) {
          const nx = Math.min(world.x, x + w - 1);
          w = x + w - nx;
          x = nx;
        } else {
          w = Math.max(1, world.x - x);
        }
      }
      if (vertical) {
        if (resize.handle.includes('t')) {
          const ny = Math.min(world.y, y + h - 1);
          h = y + h - ny;
          y = ny;
        } else {
          h = Math.max(1, world.y - y);
        }
      }

      if (horizontal && vertical) {
        const horizontalEdge: HorizontalSnapEdge = resize.handle.includes('l') ? 'left' : 'right';
        const verticalEdge: VerticalSnapEdge = resize.handle.includes('t') ? 'top' : 'bottom';
        const snap = snapResizeRect(
          { x, y, w, h },
          horizontalEdge,
          verticalEdge,
          resize.snapTargets,
          SNAP_PX / current.viewport.scale,
          e.altKey,
          pageGuides(current),
        );
        x = snap.rect.x;
        y = snap.rect.y;
        w = snap.rect.w;
        h = snap.rect.h;
        showSnapGuides(snap.guides);
      } else {
        const edge = horizontal
          ? resize.handle.includes('l') ? 'left' : 'right'
          : resize.handle.includes('t') ? 'top' : 'bottom';
        const snap = snapResizeEdge(
          { x, y, w, h },
          edge,
          resize.snapTargets,
          SNAP_PX / current.viewport.scale,
          e.altKey,
          pageGuides(current),
        );
        x = snap.rect.x;
        y = snap.rect.y;
        w = snap.rect.w;
        h = snap.rect.h;
        showSnapGuides(snap.guides);
      }
      if (e.shiftKey && resize.abs.w > 0 && resize.abs.h > 0) {
        const ratio = resize.abs.w / resize.abs.h;
        const widthChange = Math.abs(w / resize.abs.w - 1);
        const heightChange = Math.abs(h / resize.abs.h - 1);
        if (widthChange >= heightChange) h = Math.max(1, w / ratio);
        else w = Math.max(1, h * ratio);
        if (resize.handle.includes('l')) x = resize.abs.x + resize.abs.w - w;
        if (resize.handle.includes('t')) y = resize.abs.y + resize.abs.h - h;
      }
      editor.updateSilent(resize.id, {
        x: Math.round(x - resize.parentAbs.x),
        y: Math.round(y - resize.parentAbs.y),
        w: Math.round(w),
        h: Math.round(h),
      });
      return;
    }

    const draft = drawRef.current;
    if (draft && draft.pointerId === e.pointerId) {
      // 画形状时对角吸附同级图层的边/中心：和拖动移动用同一套智能参考线。
      const page = current.doc.pages.find((pg) => pg.id === current.pageId) ?? current.doc.pages[0];
      const raw = snapDrawPoint(draft.tool, world);
      const targets = collectSnapTargets(current.doc, page, []);
      const snapped = snapDrawCorner(
        draft.startWorld,
        raw,
        targets,
        page.guides ?? [],
        8 / current.viewport.scale,
        e.altKey,
      );
      draft.currentWorld = snapped.point;
      drawShiftRef.current = e.shiftKey;
      showSnapGuides(snapped.guides);
      paintDrawPreview(draft, e.shiftKey);
    }
  }

  function finish(e: React.PointerEvent<HTMLCanvasElement>) {
    // 松手前先把还没落地的移动补上，避免最后 1 帧的位移被丢掉（元素会差几个像素）。
    if (moveRafRef.current) {
      window.cancelAnimationFrame(moveRafRef.current);
      moveRafRef.current = 0;
    }
    const pendingMove = movePendingRef.current;
    movePendingRef.current = null;
    if (pendingMove && pendingMove.el.isConnected) processPointerMove(pendingMove.e, pendingMove.el);
    if (arcRef.current?.pointerId === e.pointerId) {
      arcRef.current = null;
      editor.endTransaction();
      setInteracting(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      return;
    }
    if (cornerRadiusRef.current?.pointerId === e.pointerId) {
      cornerRadiusRef.current = null;
      editor.endTransaction();
      setInteracting(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      return;
    }
    if (rotationOriginRef.current?.pointerId === e.pointerId) {
      rotationOriginRef.current = null;
      editor.endTransaction();
      setInteracting(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
    if (rotateRef.current?.pointerId === e.pointerId) {
      rotateRef.current = null;
      editor.endTransaction();
      setInteracting(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      return;
    }
    if (gradientRef.current?.pointerId === e.pointerId) {
      gradientRef.current = null;
      editor.endTransaction();
      setInteracting(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      return;
    }
    if (cropRef.current?.pointerId === e.pointerId) {
      cropRef.current = null;
      editor.endTransaction();
      setInteracting(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      return;
    }
    if (penEditRef.current?.pointerId === e.pointerId) {
      penEditRef.current = null;
      editor.endTransaction();
      bumpPen();
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      return;
    }
    if (penHandleRef.current?.pointerId === e.pointerId) {
      penHandleRef.current = null;
      bumpPen();
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      return;
    }
    const activeGuide = guideRef.current;
    if (activeGuide && activeGuide.pointerId === e.pointerId) {
      const gp = contentPoint(e);
      const overRuler = gp.x < 0 || gp.y < 0;
      guideRef.current = null;
      if (activeGuide.mode === 'new') {
        if (!overRuler) editor.addGuide(activeGuide.axis, activeGuide.position);
      } else if (activeGuide.index !== undefined) {
        if (overRuler) editor.removeGuide(activeGuide.index);
        else editor.moveGuide(activeGuide.index, activeGuide.position);
      }
      setGuideDraft(null);
      setHoverGuideIndex(null);
      setInteracting(false);
      interactingRef.current = false;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      return;
    }

    const pan = panRef.current;
    if (pan && pan.pointerId === e.pointerId) {
      const dx = e.clientX - pan.startX;
      const dy = e.clientY - pan.startY;
      panRef.current = null;
      panCacheRef.current = null;
      if (panRafRef.current) {
        window.cancelAnimationFrame(panRafRef.current);
        panRafRef.current = 0;
      }
      editor.setViewport({
        x: pan.vx + dx,
        y: pan.vy + dy,
        scale: pan.scale,
      });
    }
    const reorder = layoutReorderRef.current;
    if (reorder?.pointerId === e.pointerId) {
      layoutReorderRef.current = null;
      editor.endLayoutReorder();
      setInteracting(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
    const moving = moveRef.current;
    if (moving?.pointerId === e.pointerId) {
      const up = contentPoint(e);
      const movedPx = Math.hypot(up.x - moving.startScreen.x, up.y - moving.startScreen.y);
      moveRef.current = null;
      editor.endTransaction();
      // 多选时点中其中一个成员且没有拖动：松手收窄成只选它，和 Figma 一致。
      if (!moving.cloned && moving.clickOnlyId && movedPx < 4) editor.select(moving.clickOnlyId);
    }
    if (scaleRef.current?.pointerId === e.pointerId) {
      const drag = scaleRef.current;
      const point = contentPoint(e);
      const state = getState();
      const world = screenToWorld(state.viewport, point.x, point.y);
      const factor = scaleFactorAt(drag, world.x, world.y);
      scaleRef.current = null;
      setScalePreview(null);
      setInteracting(false);
      if (Math.abs(factor - 1) > 0.002) editor.scaleSelection(factor, drag.anchor);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      return;
    }

    if (multiResizeRef.current?.pointerId === e.pointerId) {
      multiResizeRef.current = null;
      editor.endTransaction();
      setInteracting(false);
      setDragSnapHint(false);
      clearSnapGuides();
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      return;
    }

    if (resizeRef.current?.pointerId === e.pointerId) {
      resizeRef.current = null;
      editor.endTransaction();
    }

    const marq = marqueeRef.current;
    const pencilStroke = pencilRef.current;
    if (pencilStroke && pencilStroke.pointerId === e.pointerId) {
      pencilRef.current = null;
      setPencilPreview(null);
      setInteracting(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      const raw = pencilStroke.points;
      let length = 0;
      for (let index = 1; index < raw.length; index += 1) {
        length += Math.hypot(raw[index].x - raw[index - 1].x, raw[index].y - raw[index - 1].y);
      }
      if (raw.length >= 2 && length > 2) {
        const scale = Math.max(0.25, getState().viewport.scale);
        const tolerance = 1.5 / scale;
        const closeGap = 10 / scale;
        const simplified = simplifyStroke(smoothStroke(raw), tolerance);
        const { anchors, closed } = pencilAnchors(simplified, closeGap);
        const geometry = penGeometry(anchors, closed);
        if (geometry) {
          editor.addNode({
            type: 'path',
            parentId: pencilStroke.parentId,
            x: Math.round(geometry.x - pencilStroke.parentAbs.x),
            y: Math.round(geometry.y - pencilStroke.parentAbs.y),
            w: geometry.w,
            h: geometry.h,
            pathData: geometry.pathData,
            pathW: geometry.pathW,
            pathH: geometry.pathH,
            pathAnchors: geometry.anchors,
            pathClosed: geometry.closed,
            pencil: true,
            fill: closed ? '#1B1A17' : undefined,
            strokes: closed
              ? []
              : [
                  {
                    color: '#1B1A17',
                    opacity: 1,
                    width: 2,
                    dash: [],
                    align: 'center',
                    cap: 'round',
                    join: 'round',
                  },
                ],
          });
        }
      }
      return;
    }

    if (marq && marq.pointerId === e.pointerId) {
      const current = getState();
      const statePage = current.doc.pages.find((pg) => pg.id === current.pageId) ?? current.doc.pages[0];
      const movedPx = Math.hypot(marq.current.x - marq.start.x, marq.current.y - marq.start.y);
      if (marq.pendingId && movedPx < 4) {
        editor.select(marq.pendingId, marq.additive);
      } else {
        const a = screenToWorld(current.viewport, marq.start.x, marq.start.y);
        const b = screenToWorld(current.viewport, marq.current.x, marq.current.y);
        const rect = {
          x: Math.min(a.x, b.x),
          y: Math.min(a.y, b.y),
          w: Math.abs(b.x - a.x),
          h: Math.abs(b.y - a.y),
        };
        const found = marqueeSelection(current.doc, statePage, rect);
        const ids = marq.additive ? [...marq.base, ...found] : found;
        if (ids.length > 0) editor.selectMany(ids);
        else if (!marq.additive) editor.clearSelection();
      }
      marqueeRef.current = null;
      setMarquee(null);
    }

    const draft = drawRef.current;
    if (draft && draft.pointerId === e.pointerId) {
      // 以预览最后一次看到的 Shift 状态提交，保证松手后的尺寸和拖拽框一致。
      const shiftKey = e.shiftKey || drawShiftRef.current;
      const cw = snapLinePoint(draft.startWorld, draft.currentWorld, shiftKey);
      if (draft.tool === 'line') {
        const line = lineGeometry(draft.startWorld, cw);
        editor.addNode({
          type: 'path',
          parentId: draft.parent.id,
          x: Math.round(line.x - draft.parentAbs.x),
          y: Math.round(line.y - draft.parentAbs.y),
          w: line.w,
          h: line.h,
          pathData: line.pathData,
          pathW: line.pathW,
          pathH: line.pathH,
        });
      } else if (draft.tool === 'arrow') {
        const arrow = arrowGeometry(draft.startWorld, cw);
        editor.addNode({
          type: 'path',
          parentId: draft.parent.id,
          x: Math.round(arrow.x - draft.parentAbs.x),
          y: Math.round(arrow.y - draft.parentAbs.y),
          w: arrow.w,
          h: arrow.h,
          pathData: arrow.pathData,
          pathW: arrow.pathW,
          pathH: arrow.pathH,
          shapeKind: 'arrow',
          arrowHeadData: arrow.arrowHeadData,
        });
      } else if (draft.tool === 'polygon' || draft.tool === 'star') {
        const kind = draft.tool;
        const box = drawRectOf(draft, shiftKey);
        let sx = box.x;
        let sy = box.y;
        let w = box.w;
        let h = box.h;
        if (w < 3 || h < 3) {
          w = 120;
          h = 120;
          sx = draft.startWorld.x;
          sy = draft.startWorld.y;
        }
        w = Math.max(1, Math.round(w));
        h = Math.max(1, Math.round(h));
        editor.addNode({
          type: 'path',
          parentId: draft.parent.id,
          x: Math.round(sx - draft.parentAbs.x),
          y: Math.round(sy - draft.parentAbs.y),
          w,
          h,
          pathData: shapePath(kind, w, h, 5),
          pathW: w,
          pathH: h,
          shapeKind: kind,
          shapeSides: 5,
          fill: '#D9D9D9',
          strokes: [],
        });
      } else {
        const box = drawRectOf(draft, shiftKey);
        let sx = box.x;
        let sy = box.y;
        let w = box.w;
        let h = box.h;

        if (w < 3 || h < 3) {
          w = draft.tool === 'frame' ? 1440 : draft.tool === 'section' ? 800 : draft.tool === 'slice' ? 160 : 120;
          h = draft.tool === 'frame' ? 900 : draft.tool === 'section' ? 600 : draft.tool === 'slice' ? 120 : 80;
          sx = draft.startWorld.x;
          sy = draft.startWorld.y;
        }

        editor.addNode({
          type: draft.tool,
          parentId: draft.parent.id,
          x: Math.round(sx - draft.parentAbs.x),
          y: Math.round(sy - draft.parentAbs.y),
          w: Math.round(w),
          h: Math.round(h),
        });
      }
      drawRef.current = null;
      drawShiftRef.current = false;
      setPreview(null);
      setLinePreview(null);
      clearSnapGuides();
      editor.setTool('move');
    }

    setInteracting(false);
    interactingRef.current = false;
    setDragSnapHint(false);
    clearSnapGuides();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }

  /** 是否正处于某种画布拖动/绘制会话中。 */
  function hasActiveGesture(): boolean {
    return Boolean(
      moveRef.current ||
        resizeRef.current ||
        multiResizeRef.current ||
        rotateRef.current ||
        scaleRef.current ||
        arcRef.current ||
        cornerRadiusRef.current ||
        rotationOriginRef.current ||
        gradientRef.current ||
        cropRef.current ||
        guideRef.current ||
        panRef.current ||
        drawRef.current ||
        marqueeRef.current ||
        penEditRef.current ||
        penHandleRef.current,
    );
  }

  /** 中断当前手势：回滚事务、清掉预览，不留半截状态。 */
  function abortInteraction() {
    if (moveRafRef.current) {
      window.cancelAnimationFrame(moveRafRef.current);
      moveRafRef.current = 0;
    }
    movePendingRef.current = null;
    if (arcRef.current) {
      arcRef.current = null;
      editor.cancelTransaction();
      setInteracting(false);
    }
    if (cornerRadiusRef.current) {
      cornerRadiusRef.current = null;
      editor.cancelTransaction();
      setInteracting(false);
    }
    if (rotationOriginRef.current) {
      rotationOriginRef.current = null;
      editor.cancelTransaction();
      setInteracting(false);
    }
    if (rotateRef.current) {
      rotateRef.current = null;
      editor.cancelTransaction();
      setInteracting(false);
    }
    if (gradientRef.current) {
      gradientRef.current = null;
      editor.cancelTransaction();
      setInteracting(false);
    }
    if (cropRef.current) {
      cropRef.current = null;
      editor.cancelTransaction();
      setInteracting(false);
    }
    if (penEditRef.current) {
      penEditRef.current = null;
      editor.cancelTransaction();
      bumpPen();
    }
    if (penHandleRef.current) {
      penHandleRef.current = null;
      bumpPen();
    }
    if (panRef.current) {
      panRef.current = null;
      panCacheRef.current = null;
      if (panRafRef.current) {
        window.cancelAnimationFrame(panRafRef.current);
        panRafRef.current = 0;
      }
      editor.setViewport({ ...getState().viewport });
    }
    if (guideRef.current) {
      guideRef.current = null;
      setGuideDraft(null);
      setHoverGuideIndex(null);
    }
    if (moveRef.current) {
      moveRef.current = null;
      setInteracting(false);
      editor.cancelTransaction();
    }
    if (scaleRef.current) {
      scaleRef.current = null;
      setScalePreview(null);
      setInteracting(false);
    }
    if (resizeRef.current) {
      resizeRef.current = null;
      setInteracting(false);
      editor.cancelTransaction();
    }
    if (multiResizeRef.current) {
      multiResizeRef.current = null;
      setInteracting(false);
      editor.cancelTransaction();
    }
    if (drawRef.current) {
      drawRef.current = null;
      setPreview(null);
      setLinePreview(null);
    }
    if (marqueeRef.current) {
      marqueeRef.current = null;
      setMarquee(null);
    }
    setInteracting(false);
    interactingRef.current = false;
    setDragSnapHint(false);
    clearSnapGuides();
  }

  function cancel(e: React.PointerEvent<HTMLCanvasElement>) {
    abortInteraction();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }

  // 拖动中按 Esc 直接放弃这次修改：位置/尺寸/旋转回到按下前，和右键取消同义。
  useEffect(() => {
    const onKeyEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (!hasActiveGesture()) return;
      event.preventDefault();
      event.stopPropagation();
      abortInteraction();
    };
    window.addEventListener('keydown', onKeyEscape, true);
    return () => window.removeEventListener('keydown', onKeyEscape, true);
  }, []);

  function onDoubleClick(e: React.MouseEvent<HTMLCanvasElement>) {
    if (togglePenAnchorAt(e)) return;
    const p = contentPoint(e);
    if (p.x < 0 || p.y < 0) return;
    const current = getState();
    const world = screenToWorld(current.viewport, p.x, p.y);
    if (current.tool === 'move') {
      const labelFrame = boardLabelAt(world);
      if (labelFrame) {
        const abs = absoluteRect(current.doc, labelFrame.id);
        const v = current.viewport;
        setBoardRename({
          id: labelFrame.id,
          left: abs.x * v.scale + v.x + RULER,
          top: Math.max(0, abs.y * v.scale + v.y + RULER - 23),
          width: Math.min(280, Math.max(96, labelFrame.name.length * 7.5 + 30)),
          value: labelFrame.name,
        });
        e.preventDefault();
        return;
      }
    }
    const statePage = current.doc.pages.find((pg) => pg.id === current.pageId) ?? current.doc.pages[0];
    const hit = hitTestDeep(current.doc, statePage, world.x, world.y);
    if (!hit) return;
    editor.select(hit.id);
    if (hit.type === 'image' && getState().tool === 'move') {
      editor.enterImageCrop(hit.id);
      return;
    }
    if (hit.type === 'text') {
      const node = current.doc.nodes[hit.id];
      if (!node) return;
      if (getState().tool !== 'move') {
        editor.select(hit.id);
        return;
      }
      editor.select(hit.id);
      editor.beginTransaction(hit.id);
      const abs = absoluteRect(current.doc, hit.id);
      setInlineText({
        id: hit.id,
        value: node.text ?? '',
        original: node.text ?? '',
        caret: caretIndexAt(node, world.x - abs.x, world.y - abs.y),
      });
      e.preventDefault();
      return;
    }
  }

  const hand = spaceDown || s.tool === 'hand';
  const hoveredGuide = hoverGuide !== null ? page.guides?.[hoverGuide] : undefined;
  const guideCursor = guideDraft
    ? guideDraft.axis === 'x'
      ? 'ew-resize'
      : 'ns-resize'
    : hoveredGuide
      ? hoveredGuide.axis === 'x'
        ? 'ew-resize'
        : 'ns-resize'
      : null;
  // 旋转光标：框外四角显示弯曲双箭头（Figma 手感），不额外画常驻手柄。
  const rotateCursor = `url("data:image/svg+xml;utf8,${encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='%23221C00' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'><path d='M7.5 6.5A7 7 0 1 1 5 12'/><path d='M7.5 2.8v3.9H3.6'/><path d='M16.5 17.5A7 7 0 1 1 19 12'/><path d='M16.5 21.2v-3.9h3.9'/></svg>",
  )}") 12 12, grab`;
  const cursor = s.cropId
    ? 'move'
    : hand
      ? 'grab'
      : s.tool === 'move'
        ? rotateHover
          ? rotateCursor
          : guideCursor ?? 'default'
        : s.tool === 'scale'
          ? 'default'
          : 'crosshair';
  const selectedType = selectedIds.length === 1 ? doc.nodes[selectedIds[0]]?.type : null;
  const selectionCount = selectedIds.length;
  const selectedPenNode =
    s.tool === 'pen' && selectedIds.length === 1
      ? (() => {
          const node = doc.nodes[selectedIds[0]];
          const count = node?.pathContours?.reduce((sum, contour) => sum + contour.anchors.length, 0) ?? node?.pathAnchors?.length ?? 0;
          return node?.type === 'path' && count > 0 ? node : null;
        })()
      : null;
  const cropNode = s.cropId ? doc.nodes[s.cropId] : null;
  const activeCrop = cropNode?.type === 'image' ? imageCropOf(cropNode) : null;
  const cropAbs = cropNode ? absoluteRect(doc, cropNode.id) : null;
  const guideLabel = (guide: Guide | GuideDraft) =>
    `${guide.axis === 'x' ? 'X' : 'Y'} ${Math.round(guide.position)}`;

  const gradientOverlay = gradientGeometry();
  const rotationOriginOverlay = rotationOriginGeometry();
  const gradientOverlayW = Math.max(0, viewSize.w - RULER);
  const gradientOverlayH = Math.max(0, viewSize.h - RULER);
  const scaleBounds = s.tool === 'scale' ? selectionBounds(doc, selectedIds) : null;
  const scaleBox = scaleBounds
    ? {
        left: RULER + scaleBounds.x * s.viewport.scale + s.viewport.x,
        top: RULER + scaleBounds.y * s.viewport.scale + s.viewport.y,
        width: scaleBounds.w * s.viewport.scale,
        height: scaleBounds.h * s.viewport.scale,
      }
    : null;
  const scalePreviewBox = scalePreview
    ? (() => {
        const { bounds, factor, anchor } = scalePreview;
        const x = anchor.x + (bounds.x - anchor.x) * factor;
        const y = anchor.y + (bounds.y - anchor.y) * factor;
        return {
          left: RULER + x * s.viewport.scale + s.viewport.x,
          top: RULER + y * s.viewport.scale + s.viewport.y,
          width: bounds.w * factor * s.viewport.scale,
          height: bounds.h * factor * s.viewport.scale,
        };
      })()
    : null;

  const inlineNode = inlineText ? doc.nodes[inlineText.id] : undefined;
  const inlineBox = inlineNode && inlineText
    ? (() => {
        const abs = absoluteRect(doc, inlineNode.id);
        const v = viewport;
        const fill = inlineNode.fills?.find((paint) => paint.visible !== false) ?? inlineNode.fills?.[0];
        const color = fill
          ? fill.type === 'linear' || fill.type === 'radial'
            ? (fill.stops[0]?.color ?? fill.color)
            : fill.color
          : '#000000';
        const scale = v.scale;
        return {
          left: RULER + abs.x * scale + v.x,
          top: RULER + abs.y * scale + v.y,
          width: Math.max(24, abs.w * scale),
          height: Math.max(20, abs.h * scale),
          fontSize: Math.max(1, (inlineNode.fontSize ?? 24) * scale),
          lineHeight: inlineNode.lineHeight ?? 1.3,
          fontFamily: inlineNode.fontFamily ?? 'Inter, sans-serif',
          fontWeight: inlineNode.fontWeight ?? 400,
          fontStyle: inlineNode.italic ? 'italic' : 'normal',
          letterSpacing: (inlineNode.letterSpacing ?? 0) * scale,
          textAlign: inlineNode.align ?? 'left',
          color,
          opacity: inlineNode.opacity ?? 1,
          transform: inlineNode.rotation ? `rotate(${inlineNode.rotation}deg)` : undefined,
          transformOrigin: '0 0',
        };
      })()
    : null;

  return (
    <div className="canvas-host" ref={hostRef}>
      <canvas
        ref={canvasRef}
        className="canvas"
        tabIndex={0}
        aria-label="设计画布"
        style={{ cursor }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finish}
        onPointerCancel={cancel}
        onPointerLeave={() => {
          lastPointerRef.current = null;
          setHoverGuideIndex(null);
          setRotateHover(false);
          setCursor(null);
          setMeasureHoverId(null);
          cancelHoverUpdate();
          setHoverNodeIdStable(null);
          setEyeHover(null);
          if (penRef.current) setPenHover(null);
        }}
        onDoubleClick={onDoubleClick}
        onContextMenu={openContextMenu}
      />
      <canvas
        ref={selectionCanvasRef}
        className="canvas-selection"
        aria-hidden="true"
        style={{ display: !inlineText && (s.pixelGrid || selectedIds.length > 0) ? 'block' : 'none' }}
      />
      <canvas
        ref={hoverCanvasRef}
        className="canvas-hover"
        aria-hidden="true"
        style={{ display: !inlineText && hoverNodeId ? 'block' : 'none' }}
      />
      {prototypeLines.length > 0 ? (
        <svg
          className="prototype-links"
          width={viewSize.w}
          height={viewSize.h}
          viewBox={`0 0 ${viewSize.w} ${viewSize.h}`}
          aria-hidden="true"
        >
          <defs>
            <marker id="prototype-link-arrow" markerWidth="9" markerHeight="9" refX="7.5" refY="4.5" orient="auto" markerUnits="userSpaceOnUse">
              <path d="M 0 0 L 9 4.5 L 0 9 z" fill="#2563EB" />
            </marker>
          </defs>
          {prototypeLines.map((link) => {
            const v = s.viewport;
            const sx = link.source.x * v.scale + v.x + RULER;
            const sy = link.source.y * v.scale + v.y + RULER;
            const sw = link.source.w * v.scale;
            const sh = link.source.h * v.scale;
            const tx = link.target.x * v.scale + v.x + RULER;
            const ty = link.target.y * v.scale + v.y + RULER;
            const tw = link.target.w * v.scale;
            const th = link.target.h * v.scale;
            const scx = sx + sw / 2;
            const scy = sy + sh / 2;
            const tcx = tx + tw / 2;
            const tcy = ty + th / 2;
            const horizontal = Math.abs(tcx - scx) >= Math.abs(tcy - scy);
            const dirX = tcx >= scx ? 1 : -1;
            const dirY = tcy >= scy ? 1 : -1;
            const start = horizontal
              ? { x: scx + (dirX * sw) / 2, y: scy }
              : { x: scx, y: scy + (dirY * sh) / 2 };
            const end = horizontal
              ? { x: tcx - (dirX * tw) / 2, y: tcy }
              : { x: tcx, y: tcy - (dirY * th) / 2 };
            const bend = Math.max(36, (horizontal ? Math.abs(end.x - start.x) : Math.abs(end.y - start.y)) * 0.45);
            const c1 = horizontal ? { x: start.x + dirX * bend, y: start.y } : { x: start.x, y: start.y + dirY * bend };
            const c2 = horizontal ? { x: end.x - dirX * bend, y: end.y } : { x: end.x, y: end.y - dirY * bend };
            const midX = (start.x + end.x) / 2;
            const midY = (start.y + end.y) / 2;
            const pillW = Math.max(44, link.label.length * 12 + 16);
            return (
              <g key={`${link.nodeId}-${link.targetId}`}>
                <path
                  className="prototype-link-path"
                  d={`M ${start.x} ${start.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${end.x} ${end.y}`}
                  markerEnd="url(#prototype-link-arrow)"
                />
                <rect className="prototype-link-pill" x={midX - pillW / 2} y={midY - 10} width={pillW} height={20} rx={10} />
                <text className="prototype-link-label" x={midX} y={midY + 0.5} textAnchor="middle" dominantBaseline="middle">
                  {link.label}
                </text>
              </g>
            );
          })}
        </svg>
      ) : null}
      {inlineText && inlineBox && (
        <textarea
          className="canvas-text-edit"
          aria-label="画布文本编辑"
          spellCheck={false}
          value={inlineText.value}
          ref={(el) => {
            if (el && document.activeElement !== el) {
              el.focus();
              const caret = inlineText.caret;
              if (caret === undefined) {
                el.select();
              } else {
                const at = Math.max(0, Math.min(caret, el.value.length));
                el.setSelectionRange(at, at);
              }
            }
          }}
          style={{
            left: inlineBox.left,
            top: inlineBox.top,
            width: inlineBox.width,
            height: inlineBox.height,
            fontSize: inlineBox.fontSize,
            lineHeight: inlineBox.lineHeight,
            fontFamily: inlineBox.fontFamily,
            fontWeight: inlineBox.fontWeight,
            fontStyle: inlineBox.fontStyle,
            letterSpacing: inlineBox.letterSpacing,
            textAlign: inlineBox.textAlign,
            color: inlineBox.color,
            opacity: inlineBox.opacity,
            transform: inlineBox.transform,
            transformOrigin: inlineBox.transformOrigin,
          }}
          onPointerDown={(e) => e.stopPropagation()}
          onChange={(e) => {
            const value = e.target.value;
            setInlineText((current) => (current ? { ...current, value } : current));
            editor.updateSilent(inlineText.id, { text: value });
          }}
          onBlur={() => {
            editor.endTransaction();
            setInlineText(null);
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') {
              e.preventDefault();
              editor.updateSilent(inlineText.id, { text: inlineText.original });
              editor.endTransaction();
              setInlineText(null);
            } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              editor.endTransaction();
              setInlineText(null);
            }
          }}
        />
      )}
      <CommentLayer viewport={viewport} width={viewSize.w} height={viewSize.h} />
      {scaleBox && (
        <div className="scale-overlay" style={scaleBox} aria-hidden="true">
          <span className="scale-size">
            {Math.round(scaleBounds?.w ?? 0)} × {Math.round(scaleBounds?.h ?? 0)}
          </span>
          {(['tl', 'tr', 'bl', 'br'] as const).map((corner) => (
            <span key={corner} className={`scale-handle is-${corner}`} />
          ))}
          {scalePreview && scalePreviewBox ? (
            <span
              className="scale-preview-label"
              style={{
                left: scalePreviewBox.left + scalePreviewBox.width / 2 - scaleBox.left,
                top: scalePreviewBox.top + scalePreviewBox.height + 10 - scaleBox.top,
              }}
            >
              ×{scalePreview.factor.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')}
            </span>
          ) : null}
        </div>
      )}
      {scalePreviewBox && (
        <div className="scale-preview-box" style={scalePreviewBox} aria-hidden="true" />
      )}
      {eyeHover && (
        <div
          className="eyedropper-hud"
          style={{ left: eyeHover.clientX + 16, top: eyeHover.clientY + 18 }}
          aria-hidden="true"
        >
          <span className="eyedropper-swatch" style={{ background: eyeHover.color }} />
          <span className="eyedropper-value">{eyeHover.color}</span>
          <span className="eyedropper-hint">{eyeHover.hint}</span>
        </div>
      )}
      {boardRename && (
        <input
          className="canvas-board-rename"
          autoFocus
          value={boardRename.value}
          aria-label="画板名称"
          style={{ left: boardRename.left, top: boardRename.top, width: boardRename.width }}
          onChange={(e) => setBoardRename((current) => (current ? { ...current, value: e.target.value } : current))}
          onBlur={() => {
            if (boardRename.value.trim()) editor.renameNode(boardRename.id, boardRename.value);
            setBoardRename(null);
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') {
              if (boardRename.value.trim()) editor.renameNode(boardRename.id, boardRename.value);
              setBoardRename(null);
            } else if (e.key === 'Escape') {
              setBoardRename(null);
            }
          }}
        />
      )}
      {contextMenu && ctxGuide !== null
        ? createPortal(
        <div
          className="canvas-context-menu"
          role="menu"
          aria-label="参考线右键菜单"
          style={{
            left: Math.max(8, Math.min(contextMenu.x, window.innerWidth - 238)),
            top: Math.max(8, contextMenu.y),
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className="canvas-context-head">参考线配色</div>
          <div className="guide-color-row" role="group" aria-label="参考线颜色">
            {GUIDE_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                className={`guide-color-swatch${(page.guides?.[ctxGuide]?.color ?? null) === color ? ' is-active' : ''}`}
                style={{ background: color }}
                title={color}
                aria-label={`参考线颜色 ${color}`}
                onClick={() => {
                  editor.setGuideLineColor(ctxGuide, color);
                  setContextMenu(null);
                  setCtxGuide(null);
                }}
              />
            ))}
          </div>
          <button
            type="button"
            className="canvas-context-item"
            onClick={() => {
              editor.setGuideLineColor(ctxGuide, null);
              setContextMenu(null);
              setCtxGuide(null);
            }}
          >
            <span>跟随全局颜色</span>
          </button>
          <div className="canvas-context-sep" />
          <button
            type="button"
            className="canvas-context-item is-danger"
            onClick={() => {
              editor.removeGuide(ctxGuide);
              setContextMenu(null);
              setCtxGuide(null);
            }}
          >
            <span>删除参考线</span><kbd>Del</kbd>
          </button>
        </div>,
          document.body,
        )
        : null}
      {contextMenu && ctxGuide === null
        ? createPortal(
        <div
          ref={contextMenuRef}
          className="canvas-context-menu"
          role="menu"
          aria-label="图层右键菜单"
          style={{
            left: Math.max(8, Math.min(contextMenu.x, window.innerWidth - 238)),
            top: Math.max(8, contextMenu.y),
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className="canvas-context-head">
            {ctxTop.length > 1 ? `已选 ${selectedIds.length} 个图层` : ctxNode?.name ?? '画布'}
          </div>
          {ctxNode || selectedIds.length > 0 ? (
            <>
              <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.duplicateSelected(); }}>
                <span>复制图层</span><kbd>Ctrl+D</kbd>
              </button>
              {ctxTop.every((id) => s.doc.nodes[id]?.type !== 'text' && s.doc.nodes[id]?.type !== 'slice') && (
                <>
                  <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.flipSelected('x'); }}>
                    <span>水平翻转</span><kbd>Shift+H</kbd>
                  </button>
                  <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.flipSelected('y'); }}>
                    <span>垂直翻转</span><kbd>Shift+V</kbd>
                  </button>
                </>
              )}
              <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); window.dispatchEvent(new CustomEvent('groma:rename')); }}>
                <span>重命名图层</span><kbd>Ctrl+R</kbd>
              </button>
              <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); window.dispatchEvent(new CustomEvent('groma:nudge')); }}>
                <span>微调步长…</span>
              </button>
              <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.copyStyle(); }}>
                <span>复制样式</span><kbd>Ctrl+Alt+C</kbd>
              </button>
              <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.pasteStyle(); }}>
                <span>粘贴样式</span><kbd>Ctrl+Alt+V</kbd>
              </button>
              {(ctxNode?.isComponent && !ctxNode.variantSetId) || ctxNode?.variantSetId ? (
                <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.createComponentInstance(); }}>
                  <span>创建实例</span>
                </button>
              ) : null}
              {ctxNode?.variantSetId ? (
                <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.addVariant(); }}>
                  <span>新增变体</span>
                </button>
              ) : null}
              {ctxNode?.componentOf ? (
                <>
                  <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.syncComponentInstance(); }}>
                    <span>同步主组件</span>
                  </button>
                  <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.detachComponentInstance(); }}>
                    <span>脱离组件</span>
                  </button>
                  <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.selectComponentMaster(); }}>
                    <span>选中主组件</span>
                  </button>
                </>
              ) : null}
              {ctxCanVariant ? (
                <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.createVariantSetFromSelection(); }}>
                  <span>合并为变体集</span>
                </button>
              ) : null}
              {ctxNode?.type === 'frame' && !ctxNode.isComponent && !ctxNode.componentOf && !ctxNode.isVariantSet ? (
                <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.createComponent(); }}>
                  <span>创建组件</span>
                </button>
              ) : null}
              {ctxCanGroup ? (
                <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.groupSelected(); }}>
                  <span>成组</span><kbd>Ctrl+G</kbd>
                </button>
              ) : null}
              {(ctxNode?.type === 'group' || ctxNode?.type === 'boolean') ? (
                <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.ungroupSelected(); }}>
                  <span>{ctxNode.type === 'boolean' ? '解散布尔组' : '解散分组'}</span>
                </button>
              ) : null}
              {ctxNode?.type === 'path' ? (
                <>
                  <div className="canvas-context-sep" />
                  <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.simplifySelectedPath(); }}>
                    <span>简化路径</span>
                  </button>
                  <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.smoothSelectedPath(); }}>
                    <span>平滑路径</span>
                  </button>
                  <div className="canvas-context-sep" />
                </>
              ) : null}
              {ctxNode?.type === 'boolean' ? (
                <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.vectorSelected('flatten'); }}>
                  <span>拍平为路径</span>
                </button>
              ) : null}
              {booleanReady?.ok ? (
                <>
                  <div className="canvas-context-sep" />
                  <div className="canvas-context-head">布尔运算 · 合成 1 个图层</div>
                  {BOOLEAN_QUICK.map((item) => (
                    <button
                      key={item.op}
                      type="button"
                      className="canvas-context-item canvas-context-boolean"
                      title={item.hint}
                      onClick={() => {
                        setContextMenu(null);
                        runQuickBoolean(item.op);
                      }}
                    >
                      <span><BooleanGlyph op={item.op} />{item.label}</span>
                    </button>
                  ))}
                  <div className="canvas-context-sep" />
                </>
              ) : null}
              <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.moveSelectedToEdge('front'); }}>
                <span>置于顶层</span><kbd>Ctrl+Shift+]</kbd>
              </button>
              <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.moveSelectedLayer(1); }}>
                <span>上移一层</span><kbd>Ctrl+]</kbd>
              </button>
              <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.moveSelectedLayer(-1); }}>
                <span>下移一层</span><kbd>Ctrl+[</kbd>
              </button>
              <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.moveSelectedToEdge('back'); }}>
                <span>置于底层</span><kbd>Ctrl+Shift+[</kbd>
              </button>
              <div className="canvas-context-sep" />
              {ctxNode ? (
                <>
                  <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); void copySelectionSvg(); }}>
                    <span>复制为 SVG</span>
                  </button>
                  <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); void copySelectionPng(); }}>
                    <span>复制为 PNG 2x</span>
                  </button>
                  <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); void copySelectionCss(); }}>
                    <span>复制为 CSS</span>
                  </button>
                  {ctxNode && ctxNode.children.length > 0 ? (
                    <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); void copySelectionCssTree(); }}>
                      <span>复制子树 CSS</span>
                    </button>
                  ) : null}
                  {ctxNode ? (
                    <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); void copySelectionReact(); }}>
                      <span>复制为 React</span>
                    </button>
                  ) : null}
                  {ctxNode ? (
                    <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); void copySelectionSwiftUi(); }}>
                      <span>复制为 SwiftUI</span>
                    </button>
                  ) : null}
                  {ctxNode ? (
                    <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); void copySelectionCompose(); }}>
                      <span>复制为 Compose</span>
                    </button>
                  ) : null}
                  {ctxNode && editor.canGoToMain(ctxNode.id) ? (
                    <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.goToMainComponent(); }}>
                      <span>跳到主组件</span>
                    </button>
                  ) : null}
                </>
              ) : null}
              {ctxNode?.type === 'text' ? (
                <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.selectAllWithSameText(); }}>
                  <span>选中所有相同文本</span>
                </button>
              ) : null}
              {ctxNode?.isComponent || ctxNode?.componentOf ? (
                <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.selectAllInstances(); }}>
                  <span>选中所有实例</span>
                </button>
              ) : null}
              {selectedIds.some((id) => Object.keys(s.doc.nodes[id]?.instanceOverrides ?? {}).length > 0) ? (
                <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.resetAllOverrides(); }}>
                  <span>重置全部实例覆盖</span>
                </button>
              ) : null}
              <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); window.dispatchEvent(new CustomEvent('groma:find-replace')); }}>
                <span>查找与替换文本…</span><kbd>Ctrl+Shift+F</kbd>
              </button>
              <div className="canvas-context-sep" />
              {ctxNode ? (
                <>
                  <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.applyPatch(ctxNode.id, { visible: !ctxNode.visible }); }}>
                    <span>{ctxNode.visible ? '隐藏图层' : '显示图层'}</span>
                  </button>
                  <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.applyPatch(ctxNode.id, { locked: !ctxNode.locked }); }}>
                    <span>{ctxNode.locked ? '解锁图层' : '锁定图层'}</span>
                  </button>
                </>
              ) : null}
              <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.selectSameType(); }}>
                <span>选择同类型图层</span><kbd>Ctrl+Alt+A</kbd>
              </button>
              <button type="button" className="canvas-context-item is-danger" onClick={() => { setContextMenu(null); editor.deleteSelected(); }}>
                <span>删除</span><kbd>Del</kbd>
              </button>
            </>
          ) : (
            <>
              <div className="canvas-context-empty">先选中图层</div>
              <button type="button" className="canvas-context-item" onClick={() => { setContextMenu(null); editor.selectAll(); }}>
                <span>全选当前页</span><kbd>Ctrl+A</kbd>
              </button>
            </>
          )}
        </div>,
          document.body,
        )
        : null}
      {penHint && (
        <div className="toast" role="status">
          <span className="toast-dot" />
          <strong>{penHint}</strong>
        </div>
      )}
      {s.guidesVisible && (page.guides ?? []).map((guide, index) => {
        const dragging = guideDraft?.mode === 'move' && guideDraft.index === index;
        const deleting = dragging && guideDraft?.deleting;
        if (dragging && !deleting) return null;
        const screen = guideScreenPosition(guide, viewport);
        return (
          <div
            key={`manual-${index}-${guide.axis}-${guide.position}`}
            className={`manual-guide manual-guide-${guide.axis}${hoverGuide === index ? ' is-hover' : ''}${deleting ? ' is-deleting' : ''}`}
            aria-hidden="true"
            style={
              guide.axis === 'x'
                ? ({ left: RULER + screen, top: RULER, height: Math.max(1, viewSize.h - RULER), '--guide-color': guide.color ?? s.doc.guideColor ?? '#F2B705' } as CSSProperties)
                : ({ left: RULER, top: RULER + screen, width: Math.max(1, viewSize.w - RULER), '--guide-color': guide.color ?? s.doc.guideColor ?? '#F2B705' } as CSSProperties)
            }
          />
        );
      })}
      {guideDraft && !guideDraft.deleting && (
        <div
          className={`manual-guide manual-guide-${guideDraft.axis} is-draft`}
          aria-hidden="true"
          style={
            guideDraft.axis === 'x'
              ? {
                  left: RULER + guideDraft.position * viewport.scale + viewport.x,
                  top: RULER,
                  height: Math.max(1, viewSize.h - RULER),
                }
              : {
                  left: RULER,
                  top: RULER + guideDraft.position * viewport.scale + viewport.y,
                  width: Math.max(1, viewSize.w - RULER),
                }
          }
        />
      )}
      {snapGuides.map((guide, index) => {
        if (guide.axis === 'x') {
          const x = RULER + guide.position * viewport.scale + viewport.x;
          const y1 = RULER + guide.start * viewport.scale + viewport.y;
          const y2 = RULER + guide.end * viewport.scale + viewport.y;
          return (
            <div
              key={`snap-x-${index}`}
              className={`smart-guide smart-guide-x${guide.manual ? ' is-manual' : ''}`}
              style={{ left: x, top: Math.min(y1, y2), height: Math.max(1, Math.abs(y2 - y1)) }}
            />
          );
        }
        const y = RULER + guide.position * viewport.scale + viewport.y;
        const x1 = RULER + guide.start * viewport.scale + viewport.x;
        const x2 = RULER + guide.end * viewport.scale + viewport.x;
        return (
          <div
            key={`snap-y-${index}`}
            className={`smart-guide smart-guide-y${guide.manual ? ' is-manual' : ''}`}
            style={{ left: Math.min(x1, x2), top: y, width: Math.max(1, Math.abs(x2 - x1)) }}
          />
        );
      })}
      {snapGuides.flatMap((guide, guideIndex) =>
        (guide.marks ?? []).map((mark, markIndex) => (
          <div
            key={`snap-mark-${guideIndex}-${markIndex}`}
            className={`snap-mark${mark.kind === 'center' ? ' is-center' : ''}`}
            style={{
              left: RULER + mark.x * viewport.scale + viewport.x,
              top: RULER + mark.y * viewport.scale + viewport.y,
            }}
          />
        )),
      )}
      {spacingMarks.map((mark, index) => {
        const x1 = RULER + mark.x1 * viewport.scale + viewport.x;
        const y1 = RULER + mark.y1 * viewport.scale + viewport.y;
        const x2 = RULER + mark.x2 * viewport.scale + viewport.x;
        const y2 = RULER + mark.y2 * viewport.scale + viewport.y;
        const horizontal = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
        return (
          <div key={`spacing-${index}`} className="spacing-hint" aria-hidden="true">
            <div
              className={`spacing-hint-line${horizontal ? ' is-horizontal' : ' is-vertical'}`}
              style={
                horizontal
                  ? { left: Math.min(x1, x2), top: y1, width: Math.max(1, Math.abs(x2 - x1)) }
                  : { left: x1, top: Math.min(y1, y2), height: Math.max(1, Math.abs(y2 - y1)) }
              }
            />
            <div className="spacing-hint-label" style={{ left: (x1 + x2) / 2, top: (y1 + y2) / 2 }}>
              {mark.gap}
            </div>
          </div>
        );
      })}
      {activeCrop && cropAbs && (() => {
        const left = cropAbs.x * viewport.scale + viewport.x;
        const top = cropAbs.y * viewport.scale + viewport.y;
        const imageW = cropAbs.w * viewport.scale;
        const imageH = cropAbs.h * viewport.scale;
        const x = (cropAbs.x + activeCrop.x * cropAbs.w) * viewport.scale + viewport.x;
        const y = (cropAbs.y + activeCrop.y * cropAbs.h) * viewport.scale + viewport.y;
        const w = Math.max(1, activeCrop.w * cropAbs.w * viewport.scale);
        const h = Math.max(1, activeCrop.h * cropAbs.h * viewport.scale);
        const overlayW = Math.max(0, viewSize.w - RULER);
        const overlayH = Math.max(0, viewSize.h - RULER);
        const handles: Array<[number, number]> = [
          [x, y],
          [x + w, y],
          [x, y + h],
          [x + w, y + h],
        ];
        return (
          <svg
            className="crop-overlay"
            aria-hidden="true"
            width={overlayW}
            height={overlayH}
            viewBox={`0 0 ${overlayW} ${overlayH}`}
            style={{ left: RULER, top: RULER }}
          >
            <rect x={left} y={top} width={Math.max(0, imageW)} height={Math.max(0, y - top)} fill="rgba(20,16,8,0.54)" />
            <rect x={left} y={y + h} width={Math.max(0, imageW)} height={Math.max(0, top + imageH - y - h)} fill="rgba(20,16,8,0.54)" />
            <rect x={left} y={y} width={Math.max(0, x - left)} height={h} fill="rgba(20,16,8,0.54)" />
            <rect x={x + w} y={y} width={Math.max(0, left + imageW - x - w)} height={h} fill="rgba(20,16,8,0.54)" />
            <rect x={x} y={y} width={w} height={h} fill="none" stroke="#F2B70A" strokeWidth={1.5} />
            <line x1={x + w / 3} y1={y} x2={x + w / 3} y2={y + h} stroke="rgba(255,255,255,0.34)" strokeWidth={0.75} />
            <line x1={x + (w * 2) / 3} y1={y} x2={x + (w * 2) / 3} y2={y + h} stroke="rgba(255,255,255,0.34)" strokeWidth={0.75} />
            <line x1={x} y1={y + h / 3} x2={x + w} y2={y + h / 3} stroke="rgba(255,255,255,0.34)" strokeWidth={0.75} />
            <line x1={x} y1={y + (h * 2) / 3} x2={x + w} y2={y + (h * 2) / 3} stroke="rgba(255,255,255,0.34)" strokeWidth={0.75} />
            {handles.map(([hx, hy], index) => (
              <rect
                key={`crop-handle-${index}`}
                x={hx - 4}
                y={hy - 4}
                width={8}
                height={8}
                rx={1}
                fill="#FFFFFF"
                stroke="rgba(34, 28, 0, 0.86)"
                strokeWidth={1.25}
              />
            ))}
          </svg>
        );
      })()}
      {rotationOriginOverlay && (
        <svg
          className="gradient-overlay rotation-origin-overlay"
          aria-hidden="true"
          width={gradientOverlayW}
          height={gradientOverlayH}
          viewBox={`0 0 ${gradientOverlayW} ${gradientOverlayH}`}
          style={{ left: RULER, top: RULER }}
        >
          <line
            x1={rotationOriginOverlay.point.x - 13}
            y1={rotationOriginOverlay.point.y}
            x2={rotationOriginOverlay.point.x + 13}
            y2={rotationOriginOverlay.point.y}
            stroke="rgba(34, 28, 0, 0.86)"
            strokeWidth={1.2}
          />
          <line
            x1={rotationOriginOverlay.point.x}
            y1={rotationOriginOverlay.point.y - 13}
            x2={rotationOriginOverlay.point.x}
            y2={rotationOriginOverlay.point.y + 13}
            stroke="rgba(34, 28, 0, 0.86)"
            strokeWidth={1.2}
          />
          <circle
            cx={rotationOriginOverlay.point.x}
            cy={rotationOriginOverlay.point.y}
            r={6.5}
            fill="#FFFFFF"
            stroke="#221C00"
            strokeWidth={1.4}
          />
        </svg>
      )}
      {gradientOverlay && (
        <svg
          className="gradient-overlay"
          aria-hidden="true"
          width={gradientOverlayW}
          height={gradientOverlayH}
          viewBox={`0 0 ${gradientOverlayW} ${gradientOverlayH}`}
          style={{ left: RULER, top: RULER }}
        >
          {gradientOverlay.kind === 'linear' ? (
            <>
              <line
                className="gradient-line"
                x1={gradientOverlay.start.x}
                y1={gradientOverlay.start.y}
                x2={gradientOverlay.end.x}
                y2={gradientOverlay.end.y}
              />
              <line
                className="gradient-move-tether"
                x1={gradientOverlay.mid.x}
                y1={gradientOverlay.mid.y}
                x2={gradientOverlay.move.x}
                y2={gradientOverlay.move.y}
              />
              <circle
                className="gradient-move-handle"
                data-gradient-handle="move"
                cx={gradientOverlay.move.x}
                cy={gradientOverlay.move.y}
                r={4.5}
              />
              <circle
                className="gradient-start-handle"
                data-gradient-handle="start"
                cx={gradientOverlay.start.x}
                cy={gradientOverlay.start.y}
                r={5.5}
              />
              <circle
                className="gradient-end-handle"
                data-gradient-handle="end"
                cx={gradientOverlay.end.x}
                cy={gradientOverlay.end.y}
                r={5.5}
              />
              {gradientOverlay.stops.map((item) =>
                item.index === 0 || item.index === gradientOverlay.stops.length - 1 ? null : (
                  <circle
                    key={`gradient-stop-${item.index}`}
                    className="gradient-stop-handle"
                    data-gradient-handle={`stop-${item.index}`}
                    cx={item.point.x}
                    cy={item.point.y}
                    r={4.5}
                    fill={item.stop.color}
                    fillOpacity={Math.max(0.45, item.stop.opacity)}
                  />
                ),
              )}
            </>
          ) : (
            <>
              <line
                className="gradient-spoke"
                x1={gradientOverlay.center.x}
                y1={gradientOverlay.center.y}
                x2={gradientOverlay.edge.x}
                y2={gradientOverlay.edge.y}
              />
              <circle
                className="gradient-center-handle"
                data-gradient-handle="center"
                cx={gradientOverlay.center.x}
                cy={gradientOverlay.center.y}
                r={5.5}
              />
              <circle
                className="gradient-radius-handle"
                data-gradient-handle="radius"
                cx={gradientOverlay.edge.x}
                cy={gradientOverlay.edge.y}
                r={5}
              />
            </>
          )}
        </svg>
      )}
      {(penRef.current || selectedPenNode) && (() => {
        const session = penRef.current;
        const localContours: PenContour[] = session
          ? [{ closed: false, anchors: session.anchors.map((anchor) => ({ ...anchor })) }]
          : selectedPenNode
            ? (selectedPenNode.pathContours?.length
                ? selectedPenNode.pathContours
                : selectedPenNode.pathAnchors?.length
                  ? [{ closed: Boolean(selectedPenNode.pathClosed), anchors: selectedPenNode.pathAnchors }]
                  : []
              ).map((contour) => ({
                closed: contour.closed,
                anchors: contour.anchors.map((anchor) => ({ ...anchor })),
              }))
            : [];
        let closeHint = false;
        if (session?.anchors.length && penHover) {
          closeHint =
            session.anchors.length >= 3 &&
            Math.hypot(session.anchors[0].x - penHover.x, session.anchors[0].y - penHover.y) * viewport.scale <= 8;
          if (closeHint) localContours[0].closed = true;
          else localContours[0].anchors.push({ x: penHover.x, y: penHover.y });
        }
        const origin = session
          ? { x: 0, y: 0 }
          : selectedPenNode
            ? absolutePosition(doc, selectedPenNode.id)
            : { x: 0, y: 0 };
        const anchorScale = session
          ? { x: 1, y: 1 }
          : selectedPenNode
            ? {
                x: selectedPenNode.w / Math.max(0.01, selectedPenNode.pathW ?? selectedPenNode.w),
                y: selectedPenNode.h / Math.max(0.01, selectedPenNode.pathH ?? selectedPenNode.h),
              }
            : { x: 1, y: 1 };
        const toScreen = (point: { x: number; y: number }) => ({
          x: (origin.x + point.x * anchorScale.x) * viewport.scale + viewport.x,
          y: (origin.y + point.y * anchorScale.y) * viewport.scale + viewport.y,
        });
        const screenContours = localContours.map((contour) => {
          const anchors = contour.anchors.map((anchor) => {
            const point = toScreen(anchor);
            const inbound = toScreen({ x: anchor.inX ?? anchor.x, y: anchor.inY ?? anchor.y });
            const outbound = toScreen({ x: anchor.outX ?? anchor.x, y: anchor.outY ?? anchor.y });
            return { point, inbound, outbound };
          });
          const preview = anchors.length >= 2
            ? penPathData(
                anchors.map(({ point, inbound, outbound }) => ({
                  x: point.x,
                  y: point.y,
                  inX: inbound.x,
                  inY: inbound.y,
                  outX: outbound.x,
                  outY: outbound.y,
                })),
                contour.closed,
              )
            : '';
          return { anchors, preview };
        });
        const overlayW = Math.max(0, viewSize.w - RULER);
        const overlayH = Math.max(0, viewSize.h - RULER);
        return (
          <svg
            className="pen-overlay"
            aria-hidden="true"
            width={overlayW}
            height={overlayH}
            viewBox={`0 0 ${overlayW} ${overlayH}`}
            style={{ left: RULER, top: RULER }}
          >
            {screenContours.map((contour, contourIndex) =>
              contour.preview ? <path key={`pen-preview-${contourIndex}`} className="pen-preview-path" d={contour.preview} /> : null,
            )}
            {screenContours.map((contour, contourIndex) =>
              contour.anchors.map(({ point, inbound, outbound }, index) => {
                const hasIn = Math.hypot(inbound.x - point.x, inbound.y - point.y) > 0.5;
                const hasOut = Math.hypot(outbound.x - point.x, outbound.y - point.y) > 0.5;
                const selected = !session && penAnchorIndex?.contour === contourIndex && penAnchorIndex.index === index;
                return (
                  <g key={`pen-anchor-${contourIndex}-${index}`}>
                    {hasIn && (
                      <>
                        <line className="pen-handle-line" x1={point.x} y1={point.y} x2={inbound.x} y2={inbound.y} />
                        <circle className="pen-handle-dot" cx={inbound.x} cy={inbound.y} r={2.5} />
                      </>
                    )}
                    {hasOut && (
                      <>
                        <line className="pen-handle-line" x1={point.x} y1={point.y} x2={outbound.x} y2={outbound.y} />
                        <circle className="pen-handle-dot" cx={outbound.x} cy={outbound.y} r={2.5} />
                      </>
                    )}
                    <rect
                      className={`pen-anchor${index === 0 ? ' is-first' : ''}${selected ? ' is-selected' : ''}`}
                      x={point.x - 3}
                      y={point.y - 3}
                      width={6}
                      height={6}
                    />
                  </g>
                );
              }),
            )}
          </svg>
        );
      })()}
      {linePreview && (() => {
        const dx = linePreview.x2 - linePreview.x1;
        const dy = linePreview.y2 - linePreview.y1;
        const length = Math.max(1, Math.hypot(dx, dy));
        const angle = Math.atan2(dy, dx);
        return (
          <div
            className="draw-line-preview"
            style={{
              left: RULER + (linePreview.x1 + linePreview.x2) / 2,
              top: RULER + (linePreview.y1 + linePreview.y2) / 2,
              width: length,
              transform: `translate(-50%, -50%) rotate(${angle}rad)`,
            }}
          />
        );
      })()}
      {preview && (
        <svg
          className="draw-shape-preview"
          style={{
            left: RULER + preview.x,
            top: RULER + preview.y,
            width: Math.max(1, preview.w),
            height: Math.max(1, preview.h),
          }}
          viewBox={`0 0 ${Math.max(1, preview.w)} ${Math.max(1, preview.h)}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {preview.tool === 'ellipse' ? (
            <ellipse
              cx={Math.max(1, preview.w) / 2}
              cy={Math.max(1, preview.h) / 2}
              rx={Math.max(0.5, preview.w / 2)}
              ry={Math.max(0.5, preview.h / 2)}
            />
          ) : preview.tool === 'polygon' || preview.tool === 'star' ? (
            <path d={shapePath(preview.tool, Math.max(1, preview.w), Math.max(1, preview.h), 5)} />
          ) : (
            <rect
              x={0.75}
              y={0.75}
              width={Math.max(0.5, preview.w - 1.5)}
              height={Math.max(0.5, preview.h - 1.5)}
              rx={preview.tool === 'frame' ? 1 : 0}
            />
          )}
        </svg>
      )}
      {pencilPreview && pencilPreview.length > 1 && (
        <svg
          className="pencil-preview"
          style={{ left: RULER, top: RULER, width: '100%', height: '100%' }}
          aria-hidden="true"
        >
          <polyline
            points={pencilPreview.map((point) => `${point.x},${point.y}`).join(' ')}
            fill="none"
          />
        </svg>
      )}
      {marquee && (
        <div
          className="marquee"
          style={{
            left: RULER + marquee.x,
            top: RULER + marquee.y,
            width: Math.max(1, marquee.w),
            height: Math.max(1, marquee.h),
          }}
        />
      )}
      {booleanBarActive && (
        <div className={`boolean-bar${selectedBoolean ? ' is-switch' : ''}`} role="toolbar" aria-label="布尔运算">
          <span className="boolean-bar-label">{selectedBoolean ? '布尔类型' : '布尔'}</span>
          {BOOLEAN_QUICK.map((item) => (
            <button
              key={item.op}
              type="button"
              className={`boolean-bar-item${selectedBoolean?.booleanOp === item.op ? ' is-active' : ''}`}
              title={item.hint}
              onClick={() => {
                if (selectedBoolean) switchBooleanOp(item.op);
                else runQuickBoolean(item.op);
              }}
            >
              <BooleanGlyph op={item.op} />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      )}
      <Minimap viewW={Math.max(0, viewSize.w - RULER)} viewH={Math.max(0, viewSize.h - RULER)} />
      <div className={`canvas-tip${booleanBarActive ? ' has-boolean-bar' : ''}`}>
        {activeCrop
          ? '拖动裁剪框移动 · 拖四角改可见区域 · Esc 退出'
          : hand
          ? '拖动平移 · 双指平移 · 滚轮缩放'
          : s.tool === 'pen'
            ? penRef.current
              ? '单击加锚点 · 拖动出手柄 · 点首点闭合 · Enter 收尾'
              : selectedPenNode
                ? '拖动锚点/手柄改形 · 双击锚点切角/平滑 · 点线段加点 · Delete 删锚点 · Alt + 点锚点起分支/点空白加轮廓'
                : '单击放锚点 · 拖动出手柄 · Enter / 双击收尾 · 点首点闭合'
            : s.tool === 'pencil'
              ? '按住拖动画自由曲线 · 松手成矢量路径 · 闭合自动填充 · Esc 退出铅笔'
              : guideDraft
            ? guideDraft.deleting
              ? '松开删除参考线'
              : guideDraft.mode === 'new'
                ? `拖动放置参考线 · ${guideLabel(guideDraft)}`
                : `参考线 ${guideLabel(guideDraft)} · 拖回标尺删除`
            : hoveredGuide
              ? `参考线 ${guideLabel(hoveredGuide)} · 拖动移动 · Delete 删除`
              : dragSnapHint
                ? '拖动中 · 8px 吸附 · Alt 临时关闭'
                : selectedType === 'text'
                  ? '双击文本编辑内容 · 双指平移 · 滚轮缩放'
                  : selectionCount > 1
                    ? `${selectionCount} 个图层 · ${s.clickAdditive ? '连选中' : '拖动一起移动'}`
                    : s.clickAdditive
                      ? '连选开启 · 逐个单击图层累加 · M 关闭'
                      : '空白拖动框选 · Shift 追加 · M 连选 · 空格平移'}
      </div>
    </div>
  );
}


import { useSyncExternalStore } from 'react';
import { createDoc } from '../core/doc';
import { applyCommand, collectSubtree, importComponentFromDoc, masterOfEditedNode, publishComponent as publishComponentToLibrary, refreshComponentFromDoc, syncInstancesOfMaster, type NodePatch, type SceneCommand } from '../core/commands';
import { rollbackVersion as rollbackComponentVersionInDoc } from '../core/libraryHistory';
import { publishAllToLibrary, publishedComponents, updateAllFromSources } from '../core/libraryBatch';
import {
  addPage as addPageToDoc,
  addPageFromTemplate as addPageFromTemplateToDoc,
  duplicatePage as duplicatePageInDoc,
  movePage as movePageInDoc,
  pageContainsNode,
  removePage as removePageFromDoc,
  renamePage as renamePageInDoc,
} from '../core/pages';
import type { CodeConnect, CommentThread, ComponentNumericField, ComponentProperty, GromaDoc, Guide, ImageAsset, InstanceOverride, LibrarySource, NodeType, OverlaySettings, Paint, PathAnchor, PrototypeLink, Rect, SceneNode, Stroke, Style, StyleKind, VariableType } from '../core/types';
import { createMaterialPreset, MAX_MATERIAL_PRESETS, type MaterialLayer } from '../core/materials';
import { canCreateStyle, orderedStyleIds, styleApplyPatch, styleFromNode, styleName, styleValuesPatch } from '../core/styles';
import { importedStyleName } from '../core/styleLibrary';
import { clampScale, fitRect, zoomAt, type Viewport } from '../core/viewport';
import { readPanelPrefs, writePanelPrefs } from './panelPrefs';
import type { ProjectUiState } from './project-ui';
import type { PageTemplate } from '../core/pageTemplates';
import type { ImportedNode, SvgImport } from '../io/importSvg';
import { pathDataToContours } from '../io/pathEditable';
import { alignDeltas, alignToAreaDeltas, alignToParentDeltas, distributeDeltas, distributeGapDeltas, type AlignMode, type DistributeMode } from '../core/align';
import { buildLayerNames, matchLayerName } from '../core/rename';
import { collectTextReplacements, textReplacePatch } from '../core/textReplace';
import { autoTextName } from '../core/textName';
import { pickStyle, type NodeStyle, type StyleKey } from '../core/style';
import { orphanAssetIds } from '../core/assets';
import { absolutePosition, absoluteRect, deepestFrame, selectionBounds, topLevelSelection } from '../core/geometry';
import { scaleSelectionPatches } from '../core/scale';
import { planFontReplace } from '../core/fonts';
import { shapePath, type ShapeKind } from '../core/shapes';
import { strokeOutlineOf } from '../core/strokeOutline';
import { nodePathContours, penContoursGeometry, type PenAnchor, type PenContour } from '../core/pen';
import { contourAnchorCount, simplifyContours, smoothContours } from '../core/pathSmooth';
import { vectorActionBuild, type BooleanOp, type VectorAction } from '../core/boolean';
import { defaultAutoLayout, isAutoLayoutChild } from '../core/autoLayout';
import { measureTextBox, measureWrappedHeight } from '../core/textFit';
import { defaultOverlaySettings } from '../core/overlay';
import { prototypeStart } from '../core/prototype';
import { pageOfNode } from '../core/variants';
import { ancestorInstance, instancePath, mainComponentOf, mergeInstanceOverride, nodeAtPath, overrideFromPatch } from '../core/instance';
import { componentPropertyOwner } from '../core/componentProperties';
import { planBatchRename, renameWarning, type RenameOptions } from '../core/batchRename';
import { collectSelectionColors, countLayersWithColor, replaceColorInSubtree } from '../core/selectionColors';
import { countOccurrences, findText as findTextInDoc, replaceText as replaceTextInDoc } from '../core/findReplace';
import { hasImageAdjust, imageAdjustOf, uniqueImagePresetName, type ImageAdjust } from '../core/imageAdjust';
import { activeModeId, canAliasVariable, canBindVariable, defaultValueForType, effectiveVariableModes, materializeNodeVariables, materializeVariables, stripVariableModes, stripVariableRefs, variableById, type VariableProp } from '../core/variables';
import { applyVariableImport, type VariableImport, type VariableImportResult } from '../core/variablePort';
import { stripForeignRefs } from './crossProject';

export type Tool = 'move' | 'hand' | 'scale' | 'eyedropper' | 'frame' | 'section' | 'rect' | 'ellipse' | 'text' | 'line' | 'arrow' | 'polygon' | 'star' | 'slice' | 'pen' | 'pencil';
export type PrototypeMode = 'present' | 'inline';
export type SaveState = 'local' | 'saving' | 'saved' | 'error';

interface PatchItem {
  id: string;
  before: SceneNode;
  after: SceneNode;
}

interface AddItem {
  node: SceneNode;
  parentId: string;
  index: number;
  subtree: Record<string, SceneNode>;
}

interface DeleteItem {
  parentId: string;
  index: number;
  subtree: Record<string, SceneNode>;
}

export type HistoryEntry =
  | { kind: 'patch'; id: string; before: SceneNode; after: SceneNode }
  | { kind: 'batch'; items: PatchItem[] }
  | { kind: 'add'; node: SceneNode; parentId: string; index: number; subtree?: Record<string, SceneNode> }
  | { kind: 'addBatch'; items: AddItem[] }
  | { kind: 'delete'; parentId: string; index: number; subtree: Record<string, SceneNode> }
  | { kind: 'deleteBatch'; items: DeleteItem[] }
  | { kind: 'guides'; pageId: string; before: Guide[]; after: Guide[] }
  | { kind: 'doc'; beforeDoc: GromaDoc; afterDoc: GromaDoc }
  | {
      kind: 'pages';
      beforeDoc: GromaDoc;
      afterDoc: GromaDoc;
      pageIdBefore: string;
      pageIdAfter: string;
      selectionBefore: string[];
      selectionAfter: string[];
    }
  | {
      kind: 'structure';
      beforeNodes: Record<string, SceneNode>;
      afterNodes: Record<string, SceneNode>;
      undoRemove: string[];
      redoRemove: string[];
      selectionBefore: string[];
      selectionAfter: string[];
    };

/** 撤销/重做按钮的可读操作名，让用户知道下一步会退掉什么。 */
export function historyEntryLabel(entry: HistoryEntry | undefined): string {
  if (!entry) return '';
  switch (entry.kind) {
    case 'patch':
      return `改了「${entry.after.name || '图层'}」`;
    case 'batch': {
      if (entry.items.length === 1) return `改了「${entry.items[0].after.name || '图层'}」`;
      const names = entry.items.slice(0, 2).map((item) => item.after.name).filter(Boolean);
      return names.length ? `批量改了 ${names.join('、')}${entry.items.length > 2 ? ' 等' : ''}` : `批量改了 ${entry.items.length} 个图层`;
    }
    case 'add':
      return `新建「${entry.node.name || '图层'}」`;
    case 'addBatch':
      return `新建 ${entry.items.length} 个图层`;
    case 'delete':
      return `删除「${Object.values(entry.subtree)[0]?.name ?? '图层'}」`;
    case 'deleteBatch':
      return `删除 ${entry.items.length} 个图层`;
    case 'guides':
      return '调整参考线';
    case 'doc':
      return '修改文档';
    case 'pages':
      return '切换/改动页面';
    case 'structure':
      return '调整图层结构';
    default:
      return '编辑';
  }
}

interface EditorState {
  doc: GromaDoc;
  pageId: string;
  /** 兼容旧界面：主选中节点，等于 selectedIds[0] */
  selectedId: string | null;
  selectedIds: string[];
  projectId: string | null;
  saveState: SaveState;
  /** 点“保存失败”重试时自增，用来把已经失败的自动保存重新排一次。 */
  saveNonce: number;
  viewport: Viewport;
  viewports: Record<string, Viewport>;
  viewSize: { w: number; h: number };
  tool: Tool;
  /** 图片裁剪模式的目标；退出或改选其他图层时清空。 */
  cropId: string | null;
  /** 正在演示的起始画板；null 表示演示窗口关闭。 */
  prototypeStartId: string | null;
  /** 演示形态：present = 独立演示视图，inline = 画布内浮层预览。 */
  prototypeMode: PrototypeMode | null;
  leftOpen: boolean;
  rightOpen: boolean;
  /** 参考线是否显示；隐藏后也不参与吸附。 */
  guidesVisible: boolean;
  /** 参考线锁定；锁定后不可拖动或删除。 */
  guidesLocked: boolean;
  /** Figma 式像素网格；高倍缩放时叠加在画布上，仅辅助对齐。 */
  pixelGrid: boolean;
  /** 轮廓视图：只画 1px 轮廓，不铺填充/图片/效果（Ctrl+Shift+\）。 */
  outlineMode: boolean;
  /** 评论区浮层是否打开；只在本地界面生效，不写入工程。 */
  commentsOpen: boolean;
  /** 连选模式：不按修饰键逐个单击图层也累加选区。 */
  clickAdditive: boolean;
  needsFit: boolean;
  past: HistoryEntry[];
  future: HistoryEntry[];
}

interface Transaction {
  items: Record<string, SceneNode>;
  docBefore: GromaDoc;
}

let state: EditorState;
let transaction: Transaction | null = null;
/** 画布拖拽自动布局重排：拖动中静默换位，松手后按整页前后差异记一步结构历史。 */
let layoutReorderStart: { docBefore: GromaDoc; id: string } | null = null;
/** 数值框横向拖拽：拖动期间连续补丁不进历史，松手后合并成一步撤销。 */
let scrub: { docBefore: GromaDoc } | null = null;
let idSeq = 0;
let commentSeq = 0;
const COMMENT_AUTHOR = '小方';
let styleSeq = 0;
let variableSeq = 0;
let imagePresetSeq = 0;
let viewportAnimFrame = 0;
let pasteSeq = 0;
let nodeClipboard: NodeClipboard | null = null;

interface NodeClipboardItem {
  rootId: string;
  parentId: string;
  pageId: string;
  pageX: number;
  pageY: number;
  subtree: Record<string, SceneNode>;
}

interface NodeClipboard {
  projectId: string | null;
  items: NodeClipboardItem[];
}

/** 当前页所有可见/隐藏图层（不含页面根），按图层树深度优先。 */
function pageNodes(doc: GromaDoc, pageId: string): SceneNode[] {
  const page = doc.pages.find((item) => item.id === pageId) ?? doc.pages[0];
  const root = doc.nodes[page.rootId];
  if (!root) return [];
  const out: SceneNode[] = [];
  const walk = (id: string) => {
    const node = doc.nodes[id];
    if (!node || node.type === 'page') return;
    out.push(node);
    for (const childId of node.children) walk(childId);
  };
  for (const childId of root.children) walk(childId);
  return out;
}

function freshState(): EditorState {
  const doc = createDoc();
  return {
    doc,
    pageId: doc.pages[0].id,
    selectedId: null,
    selectedIds: [],
    projectId: null,
    saveState: 'local',
    saveNonce: 0,
    viewport: { x: 0, y: 0, scale: 1 },
    viewports: {},
    viewSize: { w: 0, h: 0 },
    tool: 'move',
    cropId: null,
    prototypeStartId: null,
    prototypeMode: null,
    leftOpen: readPanelPrefs().leftOpen,
    rightOpen: readPanelPrefs().rightOpen,
    guidesVisible: true,
    guidesLocked: false,
    pixelGrid: false,
    outlineMode: false,
    commentsOpen: false,
    clickAdditive: false,
    needsFit: true,
    past: [],
    future: [],
  };
}

state = freshState();

const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function set(updater: (s: EditorState) => EditorState) {
  state = updater(state);
  emit();
}

function withSelection(s: EditorState, ids: string[]): EditorState {
  return {
    ...s,
    selectedIds: ids,
    selectedId: ids[0] ?? null,
    cropId: s.cropId && ids.includes(s.cropId) ? s.cropId : null,
  };
}

function withViewport(s: EditorState, viewport: Viewport): EditorState {
  const next = { ...viewport, scale: clampScale(viewport.scale) };
  return { ...s, viewport: next, viewports: { ...s.viewports, [s.pageId]: next } };
}

function reduceMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

function stopViewportAnimation(): void {
  if (!viewportAnimFrame) return;
  window.cancelAnimationFrame(viewportAnimFrame);
  viewportAnimFrame = 0;
}

/** `Shift+1/2` 与适配按钮走 180ms 缓出；滚轮、拖动仍即时跟手。 */
function animateViewportTo(target: Viewport): void {
  stopViewportAnimation();
  if (reduceMotion() || typeof window === 'undefined') {
    set((s) => withViewport(s, target));
    return;
  }
  const from = state.viewport;
  const start = performance.now();
  const duration = 180;
  const step = (now: number) => {
    const progress = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    set((s) =>
      withViewport(s, {
        x: from.x + (target.x - from.x) * eased,
        y: from.y + (target.y - from.y) * eased,
        scale: from.scale + (target.scale - from.scale) * eased,
      }),
    );
    if (progress < 1) viewportAnimFrame = window.requestAnimationFrame(step);
    else viewportAnimFrame = 0;
  };
  viewportAnimFrame = window.requestAnimationFrame(step);
}

function validSelection(doc: GromaDoc, ids: string[]): string[] {
  return ids.filter((id) => {
    const node = doc.nodes[id];
    return Boolean(node && node.type !== 'page');
  });
}

/**
 * 钢笔路径的统一写入口：世界坐标轮廓 → 节点包围盒 → 局部锚点/复合 pathData。
 * 单轮廓仍只写 pathAnchors/pathClosed；多轮廓额外写 pathContours，并镜像第一条。
 */
function commitPathContours(id: string, contours: PenContour[], silent: boolean, ensureOpenStroke = false): boolean {
  if (contours.length === 0 || contours.some((contour) => contour.anchors.length < 2)) return false;
  let changed = false;
  set((s) => {
    const node = s.doc.nodes[id];
    if (!node || node.type !== 'path' || node.locked || nodePathContours(node).length === 0) return s;
    const geometry = penContoursGeometry(contours);
    if (!geometry) return s;
    const parent = node.parentId ? s.doc.nodes[node.parentId] : undefined;
    const parentAbs = parent && parent.type !== 'page' ? absolutePosition(s.doc, parent.id) : { x: 0, y: 0 };
    const first = geometry.contours[0];
    const patch: NodePatch = {
      x: geometry.x - parentAbs.x,
      y: geometry.y - parentAbs.y,
      w: geometry.w,
      h: geometry.h,
      pathData: geometry.pathData,
      pathW: geometry.pathW,
      pathH: geometry.pathH,
      pathAnchors: first.anchors,
      pathClosed: first.closed,
      pathContours: geometry.contours.length > 1 ? geometry.contours : undefined,
    };
    if (ensureOpenStroke && contours.some((contour) => !contour.closed) && (node.strokes?.length ?? 0) === 0) {
      patch.strokes = [{ color: '#221C00', opacity: 1, width: 2, dash: [], cap: 'butt', join: 'miter' }];
    }
    const after: SceneNode = { ...node, ...patch };
    if (JSON.stringify(node) === JSON.stringify(after)) return s;
    changed = true;
    const doc = run(s.doc, { type: 'patch', id, patch });
    if (silent) return { ...s, doc };
    return {
      ...s,
      doc,
      past: [...s.past, { kind: 'patch', id, before: node, after } as HistoryEntry].slice(-200),
      future: [],
    };
  });
  return changed;
}

let styleClipboard: NodeStyle | null = null;
let propertyClipboard: { key: StyleKey; value: unknown } | null = null;

/** 微调步长：Figma 默认小步 1、大步 10，可在右键菜单里改。 */
function readNudge(key: string, fallback: number): number {
  try {
    const value = Number(localStorage.getItem(key));
    return Number.isFinite(value) && value > 0 ? value : fallback;
  } catch {
    return fallback;
  }
}
let nudgeSmall = readNudge('groma:nudge-small', 1);
let nudgeBig = readNudge('groma:nudge-big', 10);

export function getState(): EditorState {
  return state;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useEditor(): EditorState {
  return useSyncExternalStore(subscribe, getState, getState);
}

function pageRoot(doc: GromaDoc, pageId: string): SceneNode | null {
  const page = doc.pages.find((p) => p.id === pageId);
  if (!page) return null;
  return doc.nodes[page.rootId] ?? null;
}

function frameBounds(doc: GromaDoc, pageId: string, selectedId: string | null): Rect {
  if (selectedId) {
    const node = doc.nodes[selectedId];
    if (node && (node.type === 'frame' || node.type === 'section')) {
      return absoluteRect(doc, selectedId);
    }
  }
  const root = pageRoot(doc, pageId);
  const frames = (root?.children ?? [])
    .map((id) => doc.nodes[id])
    .filter((n) => n && (n.type === 'frame' || n.type === 'section'));
  if (frames.length === 0) return { x: 0, y: 0, w: 1440, h: 900 };
  if (frames.length === 1) {
    const f = frames[0];
    return { x: f.x, y: f.y, w: f.w, h: f.h };
  }
  const minX = Math.min(...frames.map((f) => f.x));
  const minY = Math.min(...frames.map((f) => f.y));
  const maxX = Math.max(...frames.map((f) => f.x + f.w));
  const maxY = Math.max(...frames.map((f) => f.y + f.h));
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

function computeFit(s: EditorState): Viewport {
  const bounds = frameBounds(s.doc, s.pageId, s.selectedId);
  return fitRect(bounds, s.viewSize.w, s.viewSize.h);
}

function newNodeId(type: NodeType): string {
  idSeq += 1;
  return `${type}-${Date.now().toString(36)}-${idSeq}`;
}

function newCommentId(): string {
  commentSeq += 1;
  return `cm-${Date.now().toString(36)}-${commentSeq}`;
}

function run(doc: GromaDoc, command: SceneCommand): GromaDoc {
  return applyCommand(doc, command).doc;
}

const TEXT_WIDTH_TRIGGERS = ['text', 'fontSize', 'fontFamily', 'fontWeight', 'letterSpacing', 'italic', 'lineHeight', 'paragraphSpacing', 'listStyle'];
/** 改变换行结果也要跟着变高的字段（内容、字体度量、宽度、行高、列表等）。 */
const TEXT_HEIGHT_TRIGGERS = [...TEXT_WIDTH_TRIGGERS, 'w', 'textAutoResize', 'listSpacing', 'truncateText', 'maxLines', 'wrapStyle', 'verticalTrim'];

/** 设了“适应宽”的文本，打字或换字体时跟着内容变宽，不用每次手动点按钮。 */
function refitAutoWidth(doc: GromaDoc, id: string, patch: NodePatch): GromaDoc {
  const node = doc.nodes[id];
  if (!node || node.type !== 'text' || node.locked || node.textAutoResize !== 'width') return doc;
  if (!TEXT_WIDTH_TRIGGERS.some((key) => key in patch)) return doc;
  const size = measureTextBox(node);
  const nextW = Math.abs(size.w - node.w) >= 0.5 ? size.w : undefined;
  const nextH = Math.abs(size.h - node.h) >= 0.5 ? size.h : undefined;
  if (nextW === undefined && nextH === undefined) return doc;
  return run(doc, { type: 'patch', id, patch: { ...(nextW !== undefined ? { w: nextW } : {}), ...(nextH !== undefined ? { h: nextH } : {}) } });
}

/** 设了“适应高”的文本：宽度不动，只在折行结果变化时改高度。 */
function refitAutoHeight(doc: GromaDoc, id: string, patch: NodePatch): GromaDoc {
  const node = doc.nodes[id];
  if (!node || node.type !== 'text' || node.locked || node.textAutoResize !== 'height') return doc;
  if (!TEXT_HEIGHT_TRIGGERS.some((key) => key in patch)) return doc;
  const nextH = measureWrappedHeight(node);
  if (Math.abs(nextH - node.h) < 0.5) return doc;
  return run(doc, { type: 'patch', id, patch: { h: nextH } });
}

function withGuides(doc: GromaDoc, pageId: string, guides: Guide[]): GromaDoc {
  return {
    ...doc,
    pages: doc.pages.map((page) => (page.id === pageId ? { ...page, guides } : page)),
  };
}

function guideState(s: EditorState, pageId: string, before: Guide[], after: Guide[]): EditorState {
  return {
    ...s,
    doc: withGuides(s.doc, pageId, after),
    past: [...s.past, { kind: 'guides', pageId, before, after } as HistoryEntry].slice(-200),
    future: [],
  };
}

function fitPageState(s: EditorState): EditorState {
  if (s.viewSize.w <= 0 || s.viewSize.h <= 0) return { ...s, needsFit: true };
  return { ...s, viewport: computeFit(s), needsFit: false };
}

/** 每页记住自己的缩放与平移；没有记录时才适配画板。 */
function pageViewportState(s: EditorState, pageId: string): EditorState {
  const saved = s.viewports[pageId];
  const clean = { ...s, pageId, needsFit: false };
  if (saved) return { ...clean, viewport: { ...saved } };
  return fitPageState(clean);
}

function pageHistoryState(
  s: EditorState,
  afterDoc: GromaDoc,
  pageIdAfter: string,
  selectionAfter: string[],
): EditorState {
  const entry: HistoryEntry = {
    kind: 'pages',
    beforeDoc: s.doc,
    afterDoc,
    pageIdBefore: s.pageId,
    pageIdAfter,
    selectionBefore: s.selectedIds,
    selectionAfter,
  };
  let next: EditorState = {
    ...withSelection(s, selectionAfter),
    doc: afterDoc,
    pageId: pageIdAfter,
    past: [...s.past, entry].slice(-200),
    future: [],
  };
  if (pageIdAfter !== s.pageId) next = pageViewportState(next, pageIdAfter);
  return next;
}

function pageIdAfterEntry(
  entry: HistoryEntry,
  direction: 'undo' | 'redo',
  current: string,
): string {
  if (entry.kind !== 'pages') return current;
  return direction === 'undo' ? entry.pageIdBefore : entry.pageIdAfter;
}

function selectionOnPage(doc: GromaDoc, pageId: string, ids: string[]): string[] {
  return ids.filter((id) => pageContainsNode(doc, pageId, id));
}

function changedDescendants(beforeDoc: GromaDoc, afterDoc: GromaDoc, rootId: string): PatchItem[] {
  const root = beforeDoc.nodes[rootId];
  if (!root || root.children.length === 0) return [];
  const items: PatchItem[] = [];
  const stack = [...root.children];
  const seen = new Set<string>();
  while (stack.length > 0) {
    const id = stack.pop() as string;
    if (seen.has(id)) continue;
    seen.add(id);
    const before = beforeDoc.nodes[id];
    const after = afterDoc.nodes[id];
    if (!before || !after) continue;
    if (JSON.stringify(before) !== JSON.stringify(after)) items.push({ id, before, after });
    stack.push(...before.children);
  }
  return items;
}

function pageHasAutoLayout(doc: GromaDoc, rootId: string): boolean {
  const stack = [rootId];
  while (stack.length > 0) {
    const node = doc.nodes[stack.pop() as string];
    if (!node) continue;
    if (node.layout) return true;
    stack.push(...node.children);
  }
  return false;
}

function liveSyncMasters(doc: GromaDoc, changedIds: string[]): GromaDoc {
  const masters = new Set<string>();
  for (const id of changedIds) {
    const masterId = masterOfEditedNode(doc, id);
    if (masterId) masters.add(masterId);
  }
  let next = doc;
  for (const masterId of masters) next = syncInstancesOfMaster(next, masterId, newNodeId);
  return next;
}

function patchItems(
  doc: GromaDoc,
  patches: Array<{ id: string; patch: NodePatch }>,
): { doc: GromaDoc; items: PatchItem[] } {
  let next = doc;
  const changed = new Map<string, PatchItem>();
  const record = (before: SceneNode, after: SceneNode) => {
    if (JSON.stringify(before) === JSON.stringify(after)) return;
    const existing = changed.get(after.id) ?? changed.get(before.id);
    if (existing) existing.after = after;
    else changed.set(after.id, { id: after.id, before, after });
  };
  for (const { id, patch } of patches) {
    try {
      const beforeApply = next;
      const result = applyCommand(next, { type: 'patch', id, patch });
      if (!result.before || !result.after) continue;
      record(result.before, result.after);
      next = result.doc;
      if (result.beforeNodes && result.afterNodes) {
        for (const [key, before] of Object.entries(result.beforeNodes)) {
          const after = result.afterNodes[key];
          if (after) record(before, after);
        }
      }
      for (const item of changedDescendants(beforeApply, next, id)) record(item.before, item.after);

      // 实例子层的可覆盖字段写回实例根，主组件同步时再重放。
      const instance = ancestorInstance(next, id);
      if (instance) {
        const path = instancePath(next, instance.id, id);
        const override = overrideFromPatch(patch as Record<string, unknown>);
        if (path && Object.keys(override).length > 0) {
          const currentRoot = next.nodes[instance.id];
          const overrides = mergeInstanceOverride(currentRoot.instanceOverrides, path, override);
          if (overrides) {
            const nextRoot: SceneNode = { ...currentRoot, instanceOverrides: overrides };
            record(currentRoot, nextRoot);
            next = { ...next, nodes: { ...next.nodes, [currentRoot.id]: nextRoot } };
          }
        }
      }
    } catch {
      // 单个节点补丁失败不应让整批操作停在中途
    }
  }
  return { doc: next, items: [...changed.values()] };
}

function patchForTarget(from: SceneNode, target: SceneNode): NodePatch {  const patch = { ...target } as Record<string, unknown>;
  for (const key of Object.keys(from)) {
    if (!(key in target)) patch[key] = undefined;
  }
  return patch as NodePatch;
}

function applyEntry(doc: GromaDoc, entry: HistoryEntry, direction: 'undo' | 'redo'): GromaDoc {
  if (entry.kind === 'patch') {
    const target = direction === 'undo' ? entry.before : entry.after;
    const opposite = direction === 'undo' ? entry.after : entry.before;
    try {
      return run(doc, { type: 'patch', id: entry.id, patch: patchForTarget(opposite, target) });
    } catch {
      return doc;
    }
  }
  if (entry.kind === 'batch') {
    let next = doc;
    for (const item of entry.items) {
      const target = direction === 'undo' ? item.before : item.after;
      const opposite = direction === 'undo' ? item.after : item.before;
      try {
        next = run(next, {
          type: 'patch',
          id: item.id,
          patch: patchForTarget(opposite, target),
        });
      } catch {
        // 保留其余可恢复项
      }
    }
    return next;
  }
  if (entry.kind === 'add') {
    if (direction === 'undo') {
      try {
        return run(doc, { type: 'remove', id: entry.node.id });
      } catch {
        return doc;
      }
    }
    try {
      return run(doc, {
        type: 'restore',
        parentId: entry.parentId,
        index: entry.index,
        subtree: entry.subtree ?? { [entry.node.id]: entry.node },
      });
    } catch {
      return doc;
    }
  }
  if (entry.kind === 'addBatch') {
    let next = doc;
    if (direction === 'undo') {
      for (const item of entry.items) {
        try {
          next = run(next, { type: 'remove', id: item.node.id });
        } catch {
          // 已删除的克隆不影响其它项
        }
      }
      return next;
    }
    for (const item of entry.items) {
      try {
        next = run(next, {
          type: 'restore',
          parentId: item.parentId,
          index: item.index,
          subtree: item.subtree,
        });
      } catch {
        // 继续恢复其它项
      }
    }
    return next;
  }
  if (entry.kind === 'delete') {
    if (direction === 'undo') {
      try {
        return run(doc, { type: 'restore', parentId: entry.parentId, index: entry.index, subtree: entry.subtree });
      } catch {
        return doc;
      }
    }
    const root = Object.values(entry.subtree).find((node) => node.parentId === entry.parentId);
    if (!root) return doc;
    try {
      return run(doc, { type: 'remove', id: root.id });
    } catch {
      return doc;
    }
  }
  if (entry.kind === 'deleteBatch') {
    let next = doc;
    if (direction === 'undo') {
      const ordered = [...entry.items].reverse();
      for (const item of ordered) {
        try {
          next = run(next, { type: 'restore', parentId: item.parentId, index: item.index, subtree: item.subtree });
        } catch {
          // 跳过已恢复项
        }
      }
      return next;
    }
    for (const item of entry.items) {
      const root = Object.values(item.subtree).find((node) => node.parentId === item.parentId);
      if (!root) continue;
      try {
        next = run(next, { type: 'remove', id: root.id });
      } catch {
        // 继续删除其它项
      }
    }
    return next;
  }
  if (entry.kind === 'structure') {
    const nodes = { ...doc.nodes };
    for (const id of direction === 'undo' ? entry.undoRemove : entry.redoRemove) delete nodes[id];
    const source = direction === 'undo' ? entry.beforeNodes : entry.afterNodes;
    for (const [id, node] of Object.entries(source)) nodes[id] = node;
    return { ...doc, nodes };
  }
  if (entry.kind === 'guides') {
    return withGuides(doc, entry.pageId, direction === 'undo' ? entry.before : entry.after);
  }
  if (entry.kind === 'doc') {
    return direction === 'undo' ? entry.beforeDoc : entry.afterDoc;
  }
  if (entry.kind === 'pages') {
    return direction === 'undo' ? entry.beforeDoc : entry.afterDoc;
  }
  return doc;
}

function selectionAfterEntry(
  entry: HistoryEntry,
  direction: 'undo' | 'redo',
  current: string[],
): string[] | null {
  if (entry.kind === 'add') return direction === 'undo' ? [] : [entry.node.id];
  if (entry.kind === 'addBatch') return direction === 'undo' ? [] : entry.items.map((item) => item.node.id);
  if (entry.kind === 'delete') {
    return direction === 'undo'
      ? [Object.values(entry.subtree).find((node) => node.parentId === entry.parentId)?.id ?? '']
      : [];
  }
  if (entry.kind === 'deleteBatch') {
    return direction === 'undo'
      ? entry.items.map((item) => Object.values(item.subtree).find((node) => node.parentId === item.parentId)?.id ?? '')
      : [];
  }
  if (entry.kind === 'structure') return direction === 'undo' ? entry.selectionBefore : entry.selectionAfter;
  if (entry.kind === 'pages') return direction === 'undo' ? entry.selectionBefore : entry.selectionAfter;
  return current;
}

export const editor = {
  setViewport(v: Viewport) {
    stopViewportAnimation();
    set((s) => withViewport(s, v));
  },

  panBy(dx: number, dy: number) {
    stopViewportAnimation();
    set((s) => withViewport(s, { ...s.viewport, x: s.viewport.x + dx, y: s.viewport.y + dy }));
  },

  zoomAtPoint(sx: number, sy: number, factor: number) {
    stopViewportAnimation();
    set((s) => withViewport(s, zoomAt(s.viewport, sx, sy, factor)));
  },

  setZoomPercent(percent: number, sx?: number, sy?: number) {
    stopViewportAnimation();
    set((s) => {
      const target = clampScale(percent / 100);
      const ax = sx ?? s.viewSize.w / 2;
      const ay = sy ?? s.viewSize.h / 2;
      return withViewport(s, zoomAt(s.viewport, ax, ay, target / s.viewport.scale));
    });
  },

  fitAll() {
    stopViewportAnimation();
    if (state.viewSize.w <= 0) return;
    const target = computeFit(state);
    set((s) => ({ ...s, needsFit: false }));
    animateViewportTo(target);
  },

  fitSelection() {
    stopViewportAnimation();
    if (state.viewSize.w <= 0) return;
    const ids = validSelection(state.doc, state.selectedIds);
    if (ids.length === 0) {
      this.fitAll();
      return;
    }
    const bounds = selectionBounds(state.doc, ids);
    if (!bounds || bounds.w <= 0 || bounds.h <= 0) {
      this.fitAll();
      return;
    }
    set((s) => ({ ...s, needsFit: false }));
    animateViewportTo(fitRect(bounds, state.viewSize.w, state.viewSize.h));
  },

  setCanvasSize(w: number, h: number) {
    stopViewportAnimation();
    set((s) => {
      if (s.viewSize.w === w && s.viewSize.h === h && !s.needsFit) return s;
      const next = { ...s, viewSize: { w, h } };
      if (s.needsFit && w > 0 && h > 0) {
        const viewport = computeFit(next);
        next.viewport = viewport;
        next.needsFit = false;
        next.viewports = { ...next.viewports, [s.pageId]: viewport };
      }
      return next;
    });
  },

  addGuide(axis: Guide['axis'], position: number) {
    set((s) => {
      const page = s.doc.pages.find((item) => item.id === s.pageId) ?? s.doc.pages[0];
      if (!page || !Number.isFinite(position)) return s;
      const before = page.guides ?? [];
      const value = Math.round(position);
      if (before.some((guide) => guide.axis === axis && Math.abs(guide.position - value) < 1)) return s;
      const after: Guide[] = [...before, { axis, position: value }];
      return guideState(s, page.id, before, after);
    });
  },

  moveGuide(index: number, position: number) {
    set((s) => {
      const page = s.doc.pages.find((item) => item.id === s.pageId) ?? s.doc.pages[0];
      const before = page?.guides ?? [];
      if (!page || !Number.isInteger(index) || index < 0 || index >= before.length || !Number.isFinite(position)) return s;
      const value = Math.round(position);
      const current = before[index];
      if (!current || current.position === value) return s;
      const after = before.slice();
      after[index] = { ...current, position: value };
      return guideState(s, page.id, before, after);
    });
  },

  removeGuide(index: number) {
    set((s) => {
      const page = s.doc.pages.find((item) => item.id === s.pageId) ?? s.doc.pages[0];
      const before = page?.guides ?? [];
      if (!page || !Number.isInteger(index) || index < 0 || index >= before.length) return s;
      const after = before.filter((_, guideIndex) => guideIndex !== index);
      return guideState(s, page.id, before, after);
    });
  },

  /** 单条参考线配色；传 null 恢复跟随文档统一颜色。 */
  setGuideLineColor(index: number, color: string | null) {
    set((s) => {
      const page = s.doc.pages.find((item) => item.id === s.pageId) ?? s.doc.pages[0];
      const before = page?.guides ?? [];
      const current = before[index];
      if (!page || !current) return s;
      if (color !== null && !/^#[0-9a-f]{6}$/i.test(color)) return s;
      const after = before.slice();
      after[index] = color === null ? { axis: current.axis, position: current.position } : { ...current, color };
      if (JSON.stringify(after) === JSON.stringify(before)) return s;
      return guideState(s, page.id, before, after);
    });
  },

  select(id: string | null, additive = false) {
    set((s) => {
      if (id === null) return withSelection(s, []);
      const node = s.doc.nodes[id];
      if (!node) return s;
      if (!additive || node.type === 'page') return withSelection(s, [id]);
      if (s.selectedIds.includes(id)) {
        return withSelection(s, s.selectedIds.filter((selected) => selected !== id));
      }
      return withSelection(s, [...s.selectedIds, id]);
    });
  },

  /** 跨页选中组件：切到所属页面再选中，供本地组件库跳转。 */
  openNode(id: string) {
    const node = state.doc.nodes[id];
    if (!node) return;
    const page = pageOfNode(state.doc, id);
    if (page && page.id !== state.pageId) {
      stopViewportAnimation();
      set((s) => ({ ...pageViewportState({ ...s, pageId: page.id }, page.id), selectedId: id, selectedIds: [id] }));
      return;
    }
    editor.select(id);
  },

  selectMany(ids: string[]) {
    set((s) => withSelection(s, validSelection(s.doc, [...new Set(ids)])));
  },

  selectAll() {
    set((s) => {
      const page = s.doc.pages.find((item) => item.id === s.pageId) ?? s.doc.pages[0];
      const root = s.doc.nodes[page.rootId];
      if (!root) return s;
      return withSelection(s, validSelection(s.doc, root.children.filter((id) => !s.doc.nodes[id]?.locked)));
    });
  },

  /** 选中与当前选区同类型的所有图层（Figma「Select all with same type」），跨嵌套层级、跳过隐藏与锁定。 */
  selectSameType() {
    set((s) => {
      const types = new Set(
        s.selectedIds
          .map((id) => s.doc.nodes[id])
          .filter((node): node is SceneNode => Boolean(node) && node.type !== 'page')
          .map((node) => node.type),
      );
      if (types.size === 0) return s;
      const page = s.doc.pages.find((item) => item.id === s.pageId) ?? s.doc.pages[0];
      const root = s.doc.nodes[page.rootId];
      if (!root) return s;
      const ids: string[] = [];
      const visit = (id: string) => {
        const node = s.doc.nodes[id];
        if (!node || !node.visible || node.locked) return;
        if (types.has(node.type)) ids.push(node.id);
        for (const childId of node.children) visit(childId);
      };
      for (const childId of root.children) visit(childId);
      return withSelection(s, validSelection(s.doc, ids));
    });
  },

  clearSelection() {
    set((s) => (s.selectedIds.length === 0 ? s : withSelection(s, [])));
  },

  toggleSelected(id: string) {
    editor.select(id, true);
  },

  /** 进入图片裁剪模式；画布只改源图可见区域，不移动或缩放节点本身。 */
  enterImageCrop(id: string) {
    set((s) => {
      const node = s.doc.nodes[id];
      if (!node || node.type !== 'image' || node.locked) return s;
      return { ...withSelection(s, [id]), cropId: id, tool: 'move' };
    });
  },

  exitImageCrop() {
    set((s) => (s.cropId ? { ...s, cropId: null } : s));
  },

  resetImageCrop(id: string) {
    editor.applyPatch(id, { imageCrop: undefined });
  },

  setTool(tool: Tool) {
    set((s) => (s.tool === tool ? s : { ...s, tool }));
  },

  toggleLeft() {
    set((s) => {
      const leftOpen = !s.leftOpen;
      writePanelPrefs({ leftOpen, rightOpen: s.rightOpen });
      return { ...s, leftOpen };
    });
  },

  toggleRight() {
    set((s) => {
      const rightOpen = !s.rightOpen;
      writePanelPrefs({ leftOpen: s.leftOpen, rightOpen });
      return { ...s, rightOpen };
    });
  },

  toggleGuidesVisible() {
    set((s) => ({ ...s, guidesVisible: !s.guidesVisible }));
  },

  toggleGuidesLocked() {
    set((s) => ({ ...s, guidesLocked: !s.guidesLocked }));
  },

  setGuideColor(color: string) {
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) return false;
    set((s) => ({ ...s, doc: { ...s.doc, guideColor: color } }));
    return true;
  },

  purgeUnusedAssets(): number {
    let removed = 0;
    set((s) => {
      const orphans = orphanAssetIds(s.doc);
      if (orphans.length === 0) return s;
      const assets = { ...(s.doc.assets ?? {}) };
      for (const id of orphans) delete assets[id];
      const after: GromaDoc = { ...s.doc, assets };
      removed = orphans.length;
      return {
        ...s,
        doc: after,
        past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
        future: [],
      };
    });
    return removed;
  },

  /** 简化选中钢笔路径：按屏幕容差丢近似共线点，节点包围盒跟着收紧；一步撤销。 */
  simplifySelectedPath(tolerance = 1.5) {
    const s = state;
    const node = s.selectedId ? s.doc.nodes[s.selectedId] : null;
    if (!node || node.type !== 'path') return false;
    const contours = nodePathContours(node);
    if (contourAnchorCount(contours) < 4) return false;
    const worldTolerance = tolerance / Math.max(0.25, s.viewport.scale);
    const geometry = penContoursGeometry(simplifyContours(contours, worldTolerance));
    if (!geometry) return false;
    editor.applyPatch(node.id, {
      x: node.x + geometry.x,
      y: node.y + geometry.y,
      w: geometry.w,
      h: geometry.h,
      pathW: geometry.pathW,
      pathH: geometry.pathH,
      pathData: geometry.pathData,
      pathContours: geometry.contours,
      pathAnchors: undefined,
      pathClosed: undefined,
    });
    return true;
  },

  /** 平滑选中钢笔路径：按相邻锚点生成对称手柄，端点不动；一步撤销。 */
  smoothSelectedPath(tension = 0.5) {
    const s = state;
    const node = s.selectedId ? s.doc.nodes[s.selectedId] : null;
    if (!node || node.type !== 'path') return false;
    const contours = nodePathContours(node);
    if (contourAnchorCount(contours) < 3) return false;
    const geometry = penContoursGeometry(smoothContours(contours, tension));
    if (!geometry) return false;
    editor.applyPatch(node.id, {
      x: node.x + geometry.x,
      y: node.y + geometry.y,
      w: geometry.w,
      h: geometry.h,
      pathW: geometry.pathW,
      pathH: geometry.pathH,
      pathData: geometry.pathData,
      pathContours: geometry.contours,
      pathAnchors: undefined,
      pathClosed: undefined,
    });
    return true;
  },

  /**
   * 描边转轮廓（Figma 的 Outline stroke）：
   * 把居中描边变成一块填充路径（虚线会拆成多段），原图层只去掉这条描边，其余属性不动。
   * 内外对齐没有几何偏移支持，遇到就整体跳过，不做假转换。
   */
  outlineStroke(): number {
    let made = 0;
    set((s) => {
      const targets = s.selectedIds
        .map((id) => s.doc.nodes[id])
        .filter((node): node is SceneNode => Boolean(node) && !node.locked);
      if (targets.length === 0) return s;
      const nodes = { ...s.doc.nodes };
      const order = new Map<string, string[]>();
      const created: string[] = [];
      const childOrder = (parentId: string): string[] => {
        const cached = order.get(parentId);
        if (cached) return cached;
        const list = [...(nodes[parentId]?.children ?? [])];
        order.set(parentId, list);
        return list;
      };
      for (const node of targets) {
        const outline = strokeOutlineOf(node);
        if (!outline) continue;
        const parentId = node.parentId ?? '';
        if (!nodes[parentId]) continue;
        const rest = (node.strokes ?? []).filter((item) => item !== outline.stroke);
        nodes[node.id] = { ...node, strokes: rest };
        const id = newNodeId('path');
        nodes[id] = {
          id,
          type: 'path',
          name: `${node.name} 描边`,
          parentId,
          children: [],
          x: node.x,
          y: node.y,
          w: node.w,
          h: node.h,
          rotation: node.rotation,
          rotationOrigin: node.rotationOrigin,
          opacity: 1,
          visible: true,
          locked: false,
          clipContent: false,
          fills: [{ type: 'solid', color: outline.stroke.color, opacity: Math.max(0, Math.min(1, outline.stroke.opacity)) }],
          fillRule: 'evenodd',
          cornerRadius: 0,
          pathData: outline.pathData,
          pathContours: outline.pathContours,
          pathAnchors: outline.pathContours[0]?.anchors,
          pathClosed: true,
          pathW: node.w,
          pathH: node.h,
          strokes: [],
        } as SceneNode;
        const list = childOrder(parentId);
        const at = list.indexOf(node.id);
        if (at >= 0) list.splice(at + 1, 0, id);
        else list.push(id);
        created.push(id);
      }
      if (created.length === 0) return s;
      for (const [parentId, list] of order) {
        const parent = nodes[parentId];
        if (parent) nodes[parentId] = { ...parent, children: list };
      }
      made = created.length;
      const after: GromaDoc = { ...s.doc, nodes };
      return {
        ...s,
        doc: after,
        selectedIds: created,
        past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
        future: [],
      };
    });
    return made;
  },

  clearGuides(): boolean {    const page = state.doc.pages.find((p) => p.id === state.pageId);
    if (!page?.guides?.length) return false;
    const after: GromaDoc = {
      ...state.doc,
      pages: state.doc.pages.map((p) => (p.id === page.id ? { ...p, guides: [] } : p)),
    };
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return true;
  },

  /** 视图菜单/状态栏切换像素网格。 */
  togglePixelGrid() {
    set((s) => ({ ...s, pixelGrid: !s.pixelGrid }));
  },

  /** 轮廓视图只影响画布显示，不进历史、不影响任何导出。 */
  toggleOutlineMode() {
    set((s) => ({ ...s, outlineMode: !s.outlineMode }));
  },

  setOutlineMode(open: boolean) {
    set((s) => (s.outlineMode === open ? s : { ...s, outlineMode: open }));
  },

  /** 连选模式：开启后普通单击也累加，关闭恢复 Figma 的单选/Shift 增选。 */
  toggleClickAdditive() {
    set((s) => ({ ...s, clickAdditive: !s.clickAdditive }));
  },

  setClickAdditive(open: boolean) {
    set((s) => (s.clickAdditive === open ? s : { ...s, clickAdditive: open }));
  },

  /** Figma Shift+A：给所选容器开启自动布局；多选时先编组再开启。 */
  addAutoLayoutSelected() {
    if (state.selectedIds.length === 0) return;
    if (topLevelSelection(state.doc, state.selectedIds).length > 1) this.groupSelected();
    const node = state.selectedIds.length === 1 ? state.doc.nodes[state.selectedIds[0]] : null;
    if (!node || node.type === 'page' || !['frame', 'group', 'section'].includes(node.type)) return;
    if (node.layout) return;
    this.applyPatch(node.id, { layout: defaultAutoLayout() });
  },

  /** Figma Shift+Alt+A：移除所选容器的自动布局，保留绝对位置。 */
  removeAutoLayoutSelected() {
    const changed: SceneNode[] = [];
    for (const id of state.selectedIds) {
      const node = state.doc.nodes[id];
      if (node && node.type !== 'page' && node.layout) changed.push(node);
    }
    if (changed.length === 0) return;
    for (const node of changed) this.applyPatch(node.id, { layout: undefined });
  },

  /** Shift+G：切换所选画板/区块的布局网格显隐；未选中时切换当前页全部。 */
  toggleLayoutGrids() {
    const selected = state.selectedIds
      .map((id) => state.doc.nodes[id])
      .filter((node) => node && (node.type === 'frame' || node.type === 'section') && (node.layoutGrids?.length ?? 0) > 0);
    const targets = selected.length > 0
      ? selected
      : Object.values(state.doc.nodes).filter((node) => (node.type === 'frame' || node.type === 'section') && (node.layoutGrids?.length ?? 0) > 0);
    if (targets.length === 0) return;
    const visible = targets.some((node) => node.layoutGrids?.some((grid) => grid.visible));
    editor.beginTransaction(targets.map((node) => node.id));
    for (const node of targets) {
      editor.updateSilent(node.id, {
        layoutGrids: node.layoutGrids?.map((grid) => ({ ...grid, visible: !visible })),
      });
    }
    editor.endTransaction();
  },

  renameDoc(name: string) {
    set((s) => ({ ...s, doc: { ...s.doc, name } }));
  },

  toggleComments(open?: boolean) {
    set((s) => {
      const next = open ?? !s.commentsOpen;
      return next === s.commentsOpen ? s : { ...s, commentsOpen: next };
    });
  },

  addComment(pageId: string, x: number, y: number, body: string, nodeId?: string): string | null {
    const text = body.trim();
    if (!text || text.length > 4000) return null;
    const s = state;
    if (!s.doc.pages.some((page) => page.id === pageId)) return null;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    if ((s.doc.comments?.length ?? 0) >= 500) return null;
    const thread: CommentThread = {
      id: newCommentId(),
      pageId,
      x,
      y,
      ...(nodeId && s.doc.nodes[nodeId] ? { nodeId } : {}),
      body: text,
      author: COMMENT_AUTHOR,
      createdAt: new Date().toISOString(),
      resolved: false,
      replies: [],
    };
    set((current) => ({
      ...current,
      doc: { ...current.doc, comments: [...(current.doc.comments ?? []), thread] },
    }));
    return thread.id;
  },

  replyComment(threadId: string, body: string): string | null {
    const text = body.trim();
    if (!text || text.length > 4000) return null;
    const s = state;
    const target = s.doc.comments?.find((comment) => comment.id === threadId);
    if (!target || target.replies.length >= 100) return null;
    const reply = {
      id: newCommentId(),
      body: text,
      author: COMMENT_AUTHOR,
      createdAt: new Date().toISOString(),
    };
    set((current) => ({
      ...current,
      doc: {
        ...current.doc,
        comments: (current.doc.comments ?? []).map((comment) =>
          comment.id === threadId ? { ...comment, replies: [...comment.replies, reply] } : comment,
        ),
      },
    }));
    return reply.id;
  },

  setCommentResolved(threadId: string, resolved: boolean) {
    if (!state.doc.comments?.some((comment) => comment.id === threadId && comment.resolved !== resolved)) return;
    set((current) => ({
      ...current,
      doc: {
        ...current.doc,
        comments: (current.doc.comments ?? []).map((comment) =>
          comment.id === threadId ? { ...comment, resolved } : comment,
        ),
      },
    }));
  },

  deleteComment(threadId: string) {
    if (!state.doc.comments?.some((comment) => comment.id === threadId)) return;
    set((current) => ({
      ...current,
      doc: { ...current.doc, comments: (current.doc.comments ?? []).filter((comment) => comment.id !== threadId) },
    }));
  },

  setProjectId(projectId: string | null) {
    set((s) => ({
      ...s,
      projectId,
      saveState: projectId ? 'saving' : 'local',
    }));
  },

  setSaveState(saveState: SaveState) {
    set((s) => (s.saveState === saveState ? s : { ...s, saveState }));
  },

  /** 手动重试自动保存；只递增 nonce，由 EditorShell 的保存副作用重新排队。 */
  retrySave() {
    set((s) => ({ ...s, saveState: s.projectId ? 'saving' : s.saveState, saveNonce: s.saveNonce + 1 }));
  },

  loadDoc(doc: GromaDoc, projectId: string, ui?: ProjectUiState) {
    stopViewportAnimation();
    transaction = null;
    const savedPage = ui?.pageId && doc.pages.some((page) => page.id === ui.pageId) ? ui.pageId : doc.pages[0].id;
    const savedViewports: Record<string, Viewport> = {};
    if (ui?.viewports) {
      for (const page of doc.pages) {
        const viewport = ui.viewports[page.id];
        if (!viewport) continue;
        if (!Number.isFinite(viewport.x) || !Number.isFinite(viewport.y) || !Number.isFinite(viewport.scale)) continue;
        savedViewports[page.id] = { x: viewport.x, y: viewport.y, scale: clampScale(viewport.scale) };
      }
    }
    set((s) => {
      const next: EditorState = {
        ...s,
        doc,
        pageId: savedPage,
        selectedId: null,
        selectedIds: [],
        projectId,
        saveState: 'saved',
        cropId: null,
        clickAdditive: ui?.clickAdditive === true,
        needsFit: !savedViewports[savedPage],
        viewports: savedViewports,
        past: [],
        future: [],
      };
      const restored = savedViewports[savedPage];
      if (restored) {
        next.viewport = restored;
      } else if (s.viewSize.w > 0 && s.viewSize.h > 0) {
        next.viewport = computeFit(next);
        next.needsFit = false;
        next.viewports = { ...next.viewports, [savedPage]: next.viewport };
      }
      return next;
    });
  },

  setPage(pageId: string) {
    stopViewportAnimation();
    set((s) => {
      if (s.pageId === pageId || !s.doc.pages.some((page) => page.id === pageId)) return s;
      return pageViewportState({ ...withSelection(s, []), pageId }, pageId);
    });
  },

  /** 选中并居中到指定图层（必要时先切到它所在页面）；「跳到主组件」用它。 */
  revealNode(nodeId: string): boolean {
    const state = getState();
    const node = state.doc.nodes[nodeId];
    if (!node || node.type === 'page') return false;
    const page = pageOfNode(state.doc, nodeId);
    if (!page) return false;
    if (state.pageId !== page.id) this.setPage(page.id);
    set((s) => ({ ...s, selectedId: nodeId, selectedIds: [nodeId], focusedId: nodeId }));
    const bounds = selectionBounds(getState().doc, [nodeId]);
    const view = getState().viewSize;
    if (bounds && view.w > 0 && view.h > 0) {
      const fit = fitRect(bounds, view.w, view.h);
      // 小图层不要放到满屏那么大，保持 1:1 居中即可。
      const target = fit.scale > 1
        ? { scale: 1, x: view.w / 2 - (bounds.x + bounds.w / 2), y: view.h / 2 - (bounds.y + bounds.h / 2) }
        : fit;
      animateViewportTo(target);
    }
    return true;
  },

  /** 当前选中是否挂在一个可跳转的主组件上。 */
  canGoToMain(nodeId?: string): boolean {
    const id = nodeId ?? getState().selectedId;
    if (!id) return false;
    return mainComponentOf(getState().doc, id) !== null;
  },

  /** 跳到选中实例的主组件；失败时给出原因。 */
  goToMainComponent(): boolean {    const state = getState();
    const id = state.selectedId;
    if (!id) return false;
    const main = mainComponentOf(state.doc, id);
    if (!main) return false;
    const ok = this.revealNode(main.id);
    if (ok) {
      window.dispatchEvent(new CustomEvent('groma:toast', { detail: `已跳到主组件 · ${state.doc.nodes[main.id]?.name ?? main.id}` }));
    }
    return ok;
  },

  addPage(): string {
    stopViewportAnimation();
    let created = '';
    set((s) => {
      const result = addPageToDoc(s.doc, () => newNodeId('page'));
      created = result.page.id;
      return pageHistoryState(s, result.doc, created, []);
    });
    return created;
  },

  addPageFromTemplate(template: PageTemplate): string | null {
    stopViewportAnimation();
    let created: string | null = null;
    set((s) => {
      const result = addPageFromTemplateToDoc(s.doc, template, (type) => newNodeId(type));
      if (!result) return s;
      created = result.page.id;
      return pageHistoryState(s, result.doc, result.page.id, []);
    });
    return created;
  },

  renamePage(pageId: string, name: string): boolean {
    stopViewportAnimation();
    let changed = false;
    set((s) => {
      const doc = renamePageInDoc(s.doc, pageId, name);
      if (!doc) return s;
      changed = true;
      return pageHistoryState(s, doc, s.pageId, selectionOnPage(doc, s.pageId, s.selectedIds));
    });
    return changed;
  },

  setPageCover(pageId: string, nodeId: string | null): boolean {
    let changed = false;
    set((s) => {
      const page = s.doc.pages.find((item) => item.id === pageId);
      const root = page ? s.doc.nodes[page.rootId] : undefined;
      if (!page || !root) return s;
      if (nodeId) {
        const node = s.doc.nodes[nodeId];
        if (!node || node.type !== 'frame' || node.parentId !== root.id) return s;
      }
      if ((page.coverNodeId ?? null) === nodeId) return s;
      changed = true;
      return {
        ...s,
        doc: {
          ...s.doc,
          pages: s.doc.pages.map((item) =>
            item.id === pageId ? { ...item, coverNodeId: nodeId ?? undefined } : item,
          ),
        },
      };
    });
    return changed;
  },

  movePage(pageId: string, toIndex: number): boolean {    stopViewportAnimation();
    let changed = false;
    set((s) => {
      const doc = movePageInDoc(s.doc, pageId, toIndex);
      if (!doc) return s;
      changed = true;
      return pageHistoryState(s, doc, s.pageId, selectionOnPage(doc, s.pageId, s.selectedIds));
    });
    return changed;
  },

  duplicatePage(pageId: string): string | null {
    stopViewportAnimation();
    let created: string | null = null;
    set((s) => {
      const result = duplicatePageInDoc(s.doc, pageId, (type) => newNodeId(type));
      if (!result) return s;
      const pageIdAfter = result.page.id;
      created = pageIdAfter;
      return pageHistoryState(s, result.doc, pageIdAfter, []);
    });
    return created;
  },

  deletePage(pageId: string): boolean {
    stopViewportAnimation();
    let removed = false;
    set((s) => {
      const result = removePageFromDoc(s.doc, pageId);
      if (!result) return s;
      removed = true;
      const deletingCurrent = s.pageId === pageId;
      const pageIdAfter = deletingCurrent ? result.nextPageId : s.pageId;
      const selectionAfter = deletingCurrent ? [] : selectionOnPage(result.doc, pageIdAfter, s.selectedIds);
      return pageHistoryState(s, result.doc, pageIdAfter, selectionAfter);
    });
    return removed;
  },

  applyPatch(id: string, patch: NodePatch) {
    set((s) => {
      const beforeDoc = s.doc;
      const target = s.doc.nodes[id];
      const withName =
        target?.type === 'text' && typeof patch.text === 'string'
          ? (() => {
              const name = autoTextName(target.name, patch.text as string);
              return name ? { ...patch, name } : patch;
            })()
          : patch;
      const result = patchItems(s.doc, [{ id, patch: withName }]);
      const syncedDoc = result.items.length === 0 ? result.doc : liveSyncMasters(result.doc, result.items.map((item) => item.id));
      const nextDoc = refitAutoHeight(refitAutoWidth(syncedDoc, id, withName), id, withName);
      const synced = syncedDoc !== result.doc;
      if (result.items.length === 0 && nextDoc === result.doc) return { ...s, doc: nextDoc };
      if (scrub) {
        return { ...s, doc: nextDoc };
      }
      return {
        ...s,
        doc: nextDoc,
        past: [
          ...s.past,
          synced || result.items.length === 0
            ? ({ kind: 'doc', beforeDoc, afterDoc: nextDoc } as HistoryEntry)
            : ({ kind: 'batch', items: result.items } as HistoryEntry),
        ].slice(-200),
        future: [],
      };
    });
  },

  /** 全页/全文把文本图层里的字面量替换掉，整批记成一条历史。 */
  replaceTextContent(query: string, replacement: string, scope: 'page' | 'doc'): number {
    const current = getState();
    const pageId = scope === 'page' ? current.pageId : undefined;
    const hits = collectTextReplacements(current.doc, query, replacement, pageId);
    if (hits.length === 0) return 0;
    editor.beginTransaction(hits.map((hit) => hit.nodeId));
    editor.updateManySilent(hits.map(textReplacePatch));
    editor.endTransaction();
    window.dispatchEvent(
      new CustomEvent('groma:toast', {
        detail: `已替换 ${hits.length} 处文本 · ${scope === 'page' ? '当前页' : '整个工程'}`,
      }),
    );
    return hits.length;
  },

  /** 批量重命名选中图层；重名或没变化时把提示回给调用方。 */
  renameSelectedBatch(options: RenameOptions): { count: number; warning: string | null } {
    const state = getState();
    const ids = state.selectedIds.filter((id) => {
      const node = state.doc.nodes[id];
      return node && node.type !== 'page';
    });
    if (ids.length === 0) return { count: 0, warning: '先选中要重命的图层' };
    const plan = planBatchRename(ids.map((id) => state.doc.nodes[id].name), options);
    const warning = renameWarning(plan);
    if (plan.every((item) => item.to === item.from)) return { count: 0, warning };
    set((s) => {
      const result = patchItems(
        s.doc,
        plan.map((item, index) => ({ id: ids[index], patch: { name: item.to } as NodePatch })),
      );
      if (result.items.length === 0) return s;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'batch', items: result.items } as HistoryEntry].slice(-200),
        future: [],
      };
    });
    return { count: ids.length, warning };
  },

  createStyle(kind: StyleKind, nodeId?: string): string | null {
    const id = nodeId ?? state.selectedId;
    const node = id ? state.doc.nodes[id] : undefined;
    if (!node || !canCreateStyle(kind, node)) return null;
    const existing = Object.values(state.doc.styles ?? {}).filter((style) => style.kind === kind).length;
    styleSeq += 1;
    const styleId = `style-${Date.now().toString(36)}-${styleSeq}`;
    const style = styleFromNode(kind, styleId, styleName(kind, existing), node);
    if (!style) return null;
    const refs = { ...(node.styleRefs ?? {}), [kind]: styleId };
    const after: GromaDoc = {
      ...state.doc,
      styles: { ...(state.doc.styles ?? {}), [styleId]: style },
      styleOrder: [...orderedStyleIds(state.doc).filter((id) => id !== styleId), styleId],
      nodes: { ...state.doc.nodes, [node.id]: { ...node, styleRefs: refs } },
    };
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return styleId;
  },

  /** 从本机样式库整条导入：换新 id、同名同类型追加「副本」，不自动绑定任何图层。 */
  importStyle(style: Style): string {
    styleSeq += 1;
    const styleId = `style-${Date.now().toString(36)}-${styleSeq}`;
    const next: Style = { ...style, id: styleId, name: importedStyleName(state.doc, style) };
    const after: GromaDoc = {
      ...state.doc,
      styles: { ...(state.doc.styles ?? {}), [styleId]: next },
      styleOrder: [...orderedStyleIds(state.doc), styleId],
    };
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return styleId;
  },

  /** 批量导入本机样式：逐个换新 id、同名自动加副本，整批只占一步撤销。 */
  importStyles(styles: Style[]): string[] {
    if (styles.length === 0) return [];
    let next = state.doc;
    const ids: string[] = [];
    for (const style of styles) {
      styleSeq += 1;
      const styleId = `style-${Date.now().toString(36)}-${styleSeq}`;
      const copy: Style = { ...style, id: styleId, name: importedStyleName(next, style) };
      next = {
        ...next,
        styles: { ...(next.styles ?? {}), [styleId]: copy },
        styleOrder: [...orderedStyleIds(next), styleId],
      };
      ids.push(styleId);
    }
    const after = next;
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return ids;
  },

  applyStyle(styleId: string, nodeId?: string): boolean {
    const id = nodeId ?? state.selectedId;
    const node = id ? state.doc.nodes[id] : undefined;
    const style = state.doc.styles?.[styleId];
    if (!node || !style) return false;
    const result = patchItems(state.doc, [{ id: node.id, patch: styleApplyPatch(style, node) }]);
    if (result.items.length === 0) return false;
    set((s) => ({
      ...s,
      doc: result.doc,
      past: [...s.past, { kind: 'batch', items: result.items } as HistoryEntry].slice(-200),
      future: [],
    }));
    return true;
  },

  /** 用当前节点值覆盖命名样式，并同步所有已绑定该样式的同类型图层。 */
  updateStyle(styleId: string, sourceId?: string): boolean {
    const source = sourceId ? state.doc.nodes[sourceId] : state.selectedId ? state.doc.nodes[state.selectedId] : undefined;
    const style = state.doc.styles?.[styleId];
    if (!source || !style || !canCreateStyle(style.kind, source)) return false;
    const nextStyle = styleFromNode(style.kind, style.id, style.name, source);
    if (!nextStyle) return false;
    const values = styleValuesPatch(nextStyle, source);
    const nodes = { ...state.doc.nodes };
    for (const [nodeId, node] of Object.entries(nodes)) {
      if (node.styleRefs?.[style.kind] !== styleId) continue;
      nodes[nodeId] = { ...node, ...values };
    }
    const after: GromaDoc = {
      ...state.doc,
      styles: { ...(state.doc.styles ?? {}), [styleId]: nextStyle },
      nodes,
    };
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return true;
  },

  detachStyle(kind: StyleKind, nodeId?: string): boolean {
    const id = nodeId ?? state.selectedId;
    const node = id ? state.doc.nodes[id] : undefined;
    if (!node?.styleRefs?.[kind]) return false;
    const refs = { ...node.styleRefs };
    delete refs[kind];
    editor.applyPatch(node.id, { styleRefs: Object.keys(refs).length > 0 ? refs : undefined });
    return true;
  },

  deleteStyle(styleId: string): boolean {
    const style = state.doc.styles?.[styleId];
    if (!style) return false;
    const styles = { ...(state.doc.styles ?? {}) };
    delete styles[styleId];
    const styleOrder = (state.doc.styleOrder ?? orderedStyleIds(state.doc)).filter((id) => id !== styleId);
    const nodes = { ...state.doc.nodes };
    for (const [nodeId, node] of Object.entries(nodes)) {
      if (node.styleRefs?.[style.kind] !== styleId) continue;
      const refs = { ...node.styleRefs };
      delete refs[style.kind];
      nodes[nodeId] = { ...node, styleRefs: Object.keys(refs).length > 0 ? refs : undefined };
    }
    const after: GromaDoc = { ...state.doc, styles, styleOrder, nodes };
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return true;
  },

  /** 在同类型样式里上移/下移，只改展示顺序，不动引用值与绑定。 */
  moveStyle(styleId: string, direction: -1 | 1): boolean {
    const style = state.doc.styles?.[styleId];
    if (!style) return false;
    const order = (state.doc.styleOrder ?? orderedStyleIds(state.doc)).filter((id) => state.doc.styles?.[id]);
    const kindIds = order.filter((id) => state.doc.styles?.[id]?.kind === style.kind);
    const index = kindIds.indexOf(styleId);
    const targetId = kindIds[index + direction];
    if (index < 0 || !targetId) return false;
    const targetIndex = order.indexOf(targetId);
    const fromIndex = order.indexOf(styleId);
    if (targetIndex < 0 || fromIndex < 0) return false;
    const nextOrder = [...order];
    nextOrder[fromIndex] = targetId;
    nextOrder[targetIndex] = styleId;
    const after: GromaDoc = { ...state.doc, styleOrder: nextOrder };
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return true;
  },

  /**
   * 变量批量导入：同名集合合并 Mode 与变量，同名变量覆盖值；
   * 一次进历史，导入后刷新已绑定节点。
   */
  importVariables(data: VariableImport): VariableImportResult {
    let summary: VariableImportResult = {
      doc: state.doc,
      collectionsCreated: 0,
      collectionsMerged: 0,
      variablesWritten: 0,
      variablesSkipped: data.warnings.length,
      warnings: [...data.warnings],
    };
    set((s) => {
      const makeId = (prefix: 'collection' | 'mode' | 'var') => {
        variableSeq += 1;
        return `${prefix}-${Date.now().toString(36)}-${variableSeq}`;
      };
      const result = applyVariableImport(s.doc, data, makeId);
      const materialized = materializeVariables(result.doc);
      summary = { ...result, doc: s.doc };
      const after = materialized.doc;
      if (JSON.stringify(after) === JSON.stringify(s.doc)) return s;
      return {
        ...s,
        doc: after,
        past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
        future: [],
      };
    });
    return summary;
  },

  createVariableCollection(name = '主题'): string {
    variableSeq += 1;
    const collectionId = `collection-${Date.now().toString(36)}-${variableSeq}`;
    const modeId = `mode-${Date.now().toString(36)}-${variableSeq}`;
    const after: GromaDoc = {
      ...state.doc,
      variables: {
        ...(state.doc.variables ?? {}),
        [collectionId]: {
          id: collectionId,
          name: name.trim() || `集合 ${variableSeq}`,
          modes: [{ id: modeId, name: '默认' }],
          defaultModeId: modeId,
          variables: {},
        },
      },
      variableModes: { ...(state.doc.variableModes ?? {}), [collectionId]: modeId },
    };
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return collectionId;
  },

  addVariableMode(collectionId: string, name: string): string | null {
    const collection = state.doc.variables?.[collectionId];
    if (!collection || collection.modes.length >= 16) return null;
    variableSeq += 1;
    const modeId = `mode-${Date.now().toString(36)}-${variableSeq}`;
    const modeName = name.trim() || `Mode ${collection.modes.length + 1}`;
    const variables = { ...collection.variables };
    for (const [id, variable] of Object.entries(variables)) {
      const base = variable.values[activeModeId(state.doc, collection)];
      variables[id] = { ...variable, values: { ...variable.values, [modeId]: base ?? defaultValueForType(variable.type) } };
    }
    const after: GromaDoc = {
      ...state.doc,
      variables: {
        ...(state.doc.variables ?? {}),
        [collectionId]: { ...collection, modes: [...collection.modes, { id: modeId, name: modeName }], variables },
      },
    };
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return modeId;
  },

  addVariable(collectionId: string, name: string, type: VariableType): string | null {
    const collection = state.doc.variables?.[collectionId];
    if (!collection) return null;
    variableSeq += 1;
    const variableId = `var-${Date.now().toString(36)}-${variableSeq}`;
    const values: Record<string, string | number | boolean> = {};
    const fallback = defaultValueForType(type);
    for (const mode of collection.modes) values[mode.id] = fallback;
    const after: GromaDoc = {
      ...state.doc,
      variables: {
        ...(state.doc.variables ?? {}),
        [collectionId]: {
          ...collection,
          variables: {
            ...collection.variables,
            [variableId]: {
              id: variableId,
              name: name.trim() || `变量 ${Object.keys(collection.variables).length + 1}`,
              type,
              collectionId,
              values,
            },
          },
        },
      },
    };
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return variableId;
  },

  renameVariableCollection(collectionId: string, name: string): boolean {
    const collection = state.doc.variables?.[collectionId];
    const next = name.trim().slice(0, 40);
    if (!collection || !next || collection.name === next) return false;
    const after: GromaDoc = {
      ...state.doc,
      variables: { ...(state.doc.variables ?? {}), [collectionId]: { ...collection, name: next } },
    };
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return true;
  },

  deleteVariableCollection(collectionId: string): boolean {
    const collection = state.doc.variables?.[collectionId];
    if (!collection) return false;
    const removedIds = new Set(Object.keys(collection.variables));
    const variables = { ...(state.doc.variables ?? {}) };
    delete variables[collectionId];
    const variableModes = { ...(state.doc.variableModes ?? {}) };
    delete variableModes[collectionId];
    const after = stripVariableModes(stripVariableRefs({ ...state.doc, variables, variableModes }, removedIds), new Set([collectionId]));
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return true;
  },

  renameVariable(collectionId: string, variableId: string, name: string): boolean {
    const collection = state.doc.variables?.[collectionId];
    const variable = collection?.variables[variableId];
    const next = name.trim().slice(0, 40);
    if (!collection || !variable || !next || variable.name === next) return false;
    const after: GromaDoc = {
      ...state.doc,
      variables: {
        ...(state.doc.variables ?? {}),
        [collectionId]: {
          ...collection,
          variables: { ...collection.variables, [variableId]: { ...variable, name: next } },
        },
      },
    };
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return true;
  },

  deleteVariable(collectionId: string, variableId: string): boolean {
    const collection = state.doc.variables?.[collectionId];
    if (!collection?.variables[variableId]) return false;
    const variables = { ...collection.variables };
    delete variables[variableId];
    let after = stripVariableRefs({ ...state.doc, variables: { ...(state.doc.variables ?? {}), [collectionId]: { ...collection, variables } } }, new Set([variableId]));
    after = materializeVariables(after, collectionId).doc;
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return true;
  },

  setVariableValue(collectionId: string, variableId: string, modeId: string, value: string | number | boolean): boolean {
    const collection = state.doc.variables?.[collectionId];
    const variable = collection?.variables[variableId];
    if (!collection || !variable || !collection.modes.some((mode) => mode.id === modeId)) return false;
    if (variable.type === 'color' && !/^#[0-9a-fA-F]{6}$/.test(String(value))) return false;
    if (variable.type === 'number' && !Number.isFinite(Number(value))) return false;
    const nextVariable = { ...variable, values: { ...variable.values, [modeId]: value } };
    let after: GromaDoc = {
      ...state.doc,
      variables: {
        ...(state.doc.variables ?? {}),
        [collectionId]: { ...collection, variables: { ...collection.variables, [variableId]: nextVariable } },
      },
    };
    if (activeModeId(after, collection) === modeId) after = materializeVariables(after, collectionId).doc;
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return true;
  },

  setVariableAlias(collectionId: string, variableId: string, targetId: string | null): boolean {
    const collection = state.doc.variables?.[collectionId];
    const variable = collection?.variables[variableId];
    if (!collection || !variable) return false;
    if (targetId && !canAliasVariable(state.doc, variableId, targetId)) return false;
    const { alias: _previous, ...base } = variable;
    const nextVariable = targetId ? { ...base, alias: targetId } : base;
    let after: GromaDoc = {
      ...state.doc,
      variables: {
        ...(state.doc.variables ?? {}),
        [collectionId]: { ...collection, variables: { ...collection.variables, [variableId]: nextVariable } },
      },
    };
    after = materializeVariables(after).doc;
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return true;
  },

  setVariableMode(collectionId: string, modeId: string): boolean {
    const collection = state.doc.variables?.[collectionId];
    if (!collection || !collection.modes.some((mode) => mode.id === modeId)) return false;
    const after = materializeVariables(
      { ...state.doc, variableModes: { ...(state.doc.variableModes ?? {}), [collectionId]: modeId } },
      collectionId,
    ).doc;
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return true;
  },

  setNodeVariableMode(nodeId: string, collectionId: string, modeId: string | null): boolean {
    const node = state.doc.nodes[nodeId];
    const collection = state.doc.variables?.[collectionId];
    if (!node || node.type === 'page' || !collection) return false;
    if (modeId && !collection.modes.some((mode) => mode.id === modeId)) return false;
    const variableModes = { ...(node.variableModes ?? {}) };
    if (modeId) variableModes[collectionId] = modeId;
    else delete variableModes[collectionId];
    const next: SceneNode = {
      ...node,
      variableModes: Object.keys(variableModes).length ? variableModes : undefined,
    };
    const base: GromaDoc = { ...state.doc, nodes: { ...state.doc.nodes, [nodeId]: next } };
    const after = materializeVariables(base).doc;
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return true;
  },

  saveImagePreset(name: string, adjust: ImageAdjust): string | null {
    const existing = state.doc.imagePresets ?? [];
    if (existing.length >= 50 || !hasImageAdjust(adjust)) return null;
    imagePresetSeq += 1;
    const preset = {
      id: `image-preset-${Date.now().toString(36)}-${imagePresetSeq}`,
      name: uniqueImagePresetName(existing, name),
      adjust: imageAdjustOf(adjust),
    };
    const after: GromaDoc = { ...state.doc, imagePresets: [...existing, preset] };
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return preset.id;
  },

  saveMaterialPreset(name: string, layers: MaterialLayer[]): string | null {
    const existing = state.doc.materialPresets ?? [];
    if (existing.length >= MAX_MATERIAL_PRESETS || layers.length === 0) return null;
    let nextName = name.trim().slice(0, 40) || '自定义材质';
    let suffix = 2;
    while (existing.some((item) => item.name === nextName)) {
      const base = name.trim().slice(0, 36) || '自定义材质';
      nextName = `${base} ${suffix}`;
      suffix += 1;
    }
    const preset = createMaterialPreset(nextName, layers);
    const after: GromaDoc = { ...state.doc, materialPresets: [...existing, preset] };
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return preset.id;
  },

  removeMaterialPreset(presetId: string): boolean {
    const existing = state.doc.materialPresets ?? [];
    if (!existing.some((item) => item.id === presetId)) return false;
    const after: GromaDoc = { ...state.doc, materialPresets: existing.filter((item) => item.id !== presetId) };
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return true;
  },

  renameImagePreset(presetId: string, name: string): boolean {
    const existing = state.doc.imagePresets ?? [];
    const preset = existing.find((item) => item.id === presetId);
    if (!preset) return false;
    const others = existing.filter((item) => item.id !== presetId);
    const nextName = uniqueImagePresetName(others, name);
    if (nextName === preset.name) return true;
    const after: GromaDoc = {
      ...state.doc,
      imagePresets: existing.map((item) => (item.id === presetId ? { ...item, name: nextName } : item)),
    };
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return true;
  },

  moveImagePreset(presetId: string, delta: -1 | 1): boolean {
    const existing = state.doc.imagePresets ?? [];
    const from = existing.findIndex((item) => item.id === presetId);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= existing.length) return false;
    const next = [...existing];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    const after: GromaDoc = { ...state.doc, imagePresets: next };
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return true;
  },

  deleteImagePreset(presetId: string): boolean {
    const existing = state.doc.imagePresets ?? [];
    if (!existing.some((preset) => preset.id === presetId)) return false;
    const after: GromaDoc = { ...state.doc, imagePresets: existing.filter((preset) => preset.id !== presetId) };
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return true;
  },

  bindVariable(prop: VariableProp, variableId: string, nodeId?: string): boolean {
    const id = nodeId ?? state.selectedId;
    const node = id ? state.doc.nodes[id] : undefined;
    const variable = variableById(state.doc, variableId);
    if (!node || node.locked || !variable || !canBindVariable(variable, prop)) return false;
    const bindings = { ...(node.variableBindings ?? {}), [prop]: variableId };
    const materialized = materializeNodeVariables(state.doc, { ...node, variableBindings: bindings }, effectiveVariableModes(state.doc, node));
    editor.applyPatch(node.id, {
      variableBindings: bindings,
      fills: materialized.fills,
      strokes: materialized.strokes,
      layout: materialized.layout,
      cornerRadius: materialized.cornerRadius,
      cornerRadii: materialized.cornerRadii,
      fontSize: materialized.fontSize,
      lineHeight: materialized.lineHeight,
      letterSpacing: materialized.letterSpacing,
      paragraphSpacing: materialized.paragraphSpacing,
      opacity: materialized.opacity,
      text: materialized.text,
      visible: materialized.visible,
      x: materialized.x,
      y: materialized.y,
      w: materialized.w,
      h: materialized.h,
      rotation: materialized.rotation,
    });
    return true;
  },

  /**
   * 把当前图层的变量绑定整组复制到同级层，覆盖对方原有绑定。
   * 批量操作只产生一条撤销记录。
   */
  copyVariableBindingsToSiblings(): number {
    const source = state.selectedIds
      .map((id) => state.doc.nodes[id])
      .find((node) => node && !node.locked && node.variableBindings && Object.keys(node.variableBindings).length > 0);
    if (!source) return 0;
    const parent = state.doc.nodes[source.parentId ?? ''];
    if (!parent) return 0;
    const siblings = parent.children
      .map((id) => state.doc.nodes[id])
      .filter((node): node is SceneNode => Boolean(node) && node.id !== source.id && !node.locked);
    if (siblings.length === 0) return 0;
    set((s) => {
      const patches = siblings.map((sibling) => {
        const materialized = materializeNodeVariables(
          s.doc,
          { ...sibling, variableBindings: { ...source.variableBindings } },
          effectiveVariableModes(s.doc, sibling),
        );
        return {
          id: sibling.id,
          patch: {
            variableBindings: { ...source.variableBindings },
            fills: materialized.fills,
            strokes: materialized.strokes,
            layout: materialized.layout,
            cornerRadius: materialized.cornerRadius,
            cornerRadii: materialized.cornerRadii,
            fontSize: materialized.fontSize,
            letterSpacing: materialized.letterSpacing,
            paragraphSpacing: materialized.paragraphSpacing,
            opacity: materialized.opacity,
            visible: materialized.visible,
            x: materialized.x,
            y: materialized.y,
            w: materialized.w,
            h: materialized.h,
            rotation: materialized.rotation,
          } as NodePatch,
        };
      });
      const result = patchItems(s.doc, patches);
      if (result.items.length === 0) return s;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'batch', items: result.items } as HistoryEntry].slice(-200),
        future: [],
      };
    });
    return siblings.length;
  },

  clearVariableBinding(prop: VariableProp, nodeId?: string): boolean {
    const id = nodeId ?? state.selectedId;
    const node = id ? state.doc.nodes[id] : undefined;
    if (!node?.variableBindings?.[prop]) return false;
    const bindings = { ...node.variableBindings };
    delete bindings[prop];
    editor.applyPatch(node.id, { variableBindings: Object.keys(bindings).length ? bindings : undefined });
    return true;
  },

  bindGradientStop(fillIndex: number, stopIndex: number, variableId: string, nodeId?: string): boolean {
    const id = nodeId ?? state.selectedId;
    const node = id ? state.doc.nodes[id] : undefined;
    const variable = variableById(state.doc, variableId);
    const paint = node?.fills[fillIndex];
    if (!node || node.locked || !variable || variable.type !== 'color') return false;
    if (!paint || (paint.type !== 'linear' && paint.type !== 'radial')) return false;
    const stop = paint.stops[stopIndex];
    if (!stop) return false;
    const stopId = stop.id ?? `gstop-${Math.random().toString(36).slice(2, 10)}`;
    const fills = node.fills.map((item, index) => {
      if (index !== fillIndex || (item.type !== 'linear' && item.type !== 'radial')) return item;
      return { ...item, stops: item.stops.map((point, i) => (i === stopIndex ? { ...point, id: stopId } : point)) };
    });
    const gradientStopBindings = { ...(node.gradientStopBindings ?? {}), [stopId]: variableId };
    const materialized = materializeNodeVariables(state.doc, { ...node, fills, gradientStopBindings });
    editor.applyPatch(node.id, {
      fills: materialized.fills,
      gradientStopBindings,
    });
    return true;
  },

  clearGradientStopBinding(stopId: string, nodeId?: string): boolean {
    const id = nodeId ?? state.selectedId;
    const node = id ? state.doc.nodes[id] : undefined;
    if (!node?.gradientStopBindings?.[stopId]) return false;
    const gradientStopBindings = { ...node.gradientStopBindings };
    delete gradientStopBindings[stopId];
    editor.applyPatch(node.id, {
      gradientStopBindings: Object.keys(gradientStopBindings).length ? gradientStopBindings : undefined,
    });
    return true;
  },

  renameStyle(styleId: string, name: string): boolean {
    const style = state.doc.styles?.[styleId];
    const next = name.trim().slice(0, 40);
    if (!style || !next) return false;
    const after: GromaDoc = {
      ...state.doc,
      styles: { ...(state.doc.styles ?? {}), [styleId]: { ...style, name: next } as Style },
    };
    set((s) => ({
      ...s,
      doc: after,
      past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: after } as HistoryEntry].slice(-200),
      future: [],
    }));
    return true;
  },

  addNode(input: {
    type: 'frame' | 'section' | 'rect' | 'ellipse' | 'text' | 'path' | 'slice';
    parentId: string;
    x: number;
    y: number;
    w: number;
    h: number;
    name?: string;
    fill?: string;
    pathData?: string;
    pathW?: number;
    pathH?: number;
    pathAnchors?: PathAnchor[];
    pathClosed?: boolean;
    shapeKind?: ShapeKind;
    shapeSides?: number;
    shapeInnerRatio?: number;
    arrowHeadData?: string;
    /** 铅笔（自由手绘）生成的路径，仅用于图层命名。 */
    pencil?: boolean;
    strokes?: Stroke[];
    /** 文本节点内容；从系统剪贴板粘贴纯文本时直接带上。 */
    text?: string;
    fontSize?: number;
    fontWeight?: number;
    /** 新建文本默认按内容定宽，打字时跟着变长，和 Figma 一致。 */
    textAutoResize?: 'fixed' | 'width' | 'height';
  }): string {
    const id = newNodeId(input.type);
    set((s) => {
      const parent = s.doc.nodes[input.parentId];
      if (!parent) return s;
      const sameType = parent.children
        .map((cid) => s.doc.nodes[cid])
        .filter((n) => n && n.type === input.type).length;
      const isPen = input.type === 'path' && Array.isArray(input.pathAnchors) && input.pathAnchors.length > 0;
      const sameShape =
        isPen
          ? parent.children
              .map((cid) => s.doc.nodes[cid])
              .filter((n) => n && n.type === 'path' && (n.pathAnchors?.length ?? 0) > 0)
              .filter((n) => (input.pencil ? n.name.startsWith('铅笔') : !n.name.startsWith('铅笔'))).length
          : input.type === 'path' && input.shapeKind
            ? parent.children
                .map((cid) => s.doc.nodes[cid])
                .filter((n) => n && n.type === 'path' && n.shapeKind === input.shapeKind).length
            : sameType;
      const typeName =
        input.type === 'frame'
          ? '画板'
          : input.type === 'section'
            ? '区块'
            : input.type === 'rect'
              ? '矩形'
              : input.type === 'ellipse'
                ? '椭圆'
                : input.type === 'slice'
                  ? '切片'
                  : input.type === 'path'
                    ? isPen
                      ? input.pencil
                        ? '铅笔'
                        : '钢笔'
                      : input.shapeKind === 'polygon'
                        ? '多边形'
                        : input.shapeKind === 'star'
                          ? '星形'
                          : input.shapeKind === 'arrow'
                            ? '箭头'
                            : '直线'
                    : '文本';
      const fill =
        input.type === 'frame' || input.type === 'rect' || input.type === 'ellipse'
          ? [{ type: 'solid' as const, color: input.fill ?? (input.type === 'frame' ? '#FFFFFF' : '#D9D9D9'), opacity: 1 }]
          : input.type === 'path'
            ? input.fill
              ? [{ type: 'solid' as const, color: input.fill, opacity: 1 }]
              : []
            : input.type === 'section' || input.type === 'slice'
              ? []
              : [{ type: 'solid' as const, color: input.fill ?? '#221C00', opacity: 1 }];
      let node: SceneNode = {
        id,
        type: input.type,
        name: input.name ?? `${typeName} ${sameShape + 1}`,
        parentId: parent.id,
        children: [],
        x: input.x,
        y: input.y,
        w: Math.max(1, input.w),
        h: Math.max(1, input.h),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        clipContent: input.type === 'frame',
        fills: fill,
        cornerRadius: 0,
        ...(input.type === 'path'
          ? {
              pathData: input.pathData ?? '',
              pathW: Math.max(0.01, input.pathW ?? input.w),
              pathH: Math.max(0.01, input.pathH ?? input.h),
              ...(input.pathAnchors?.length
                ? { pathAnchors: input.pathAnchors, pathClosed: Boolean(input.pathClosed) }
                : {}),
              ...(input.shapeKind
                ? {
                    shapeKind: input.shapeKind,
                    ...(input.shapeKind === 'arrow'
                      ? { arrowHeadData: input.arrowHeadData ?? '' }
                      : { shapeSides: Math.round(Math.min(12, Math.max(3, input.shapeSides ?? 5))) }),
                    ...(input.shapeKind === 'star'
                      ? { shapeInnerRatio: Math.min(0.9, Math.max(0.1, input.shapeInnerRatio ?? 0.38)) }
                      : {}),
                  }
                : {}),
              strokes:
                input.strokes ??
                [{ color: '#221C00', opacity: 1, width: 2, dash: [], cap: 'butt' as const, join: 'miter' as const }],
            }
          : {}),
        ...(input.strokes && input.type !== 'path' ? { strokes: input.strokes } : {}),
        ...(input.type === 'text'
          ? { text: input.text ?? '文本', fontSize: input.fontSize ?? 24, fontWeight: input.fontWeight ?? 600 }
          : {}),
      };
      if (input.type === 'text' && input.textAutoResize === 'width') {
        const size = measureTextBox(node);
        node = { ...node, w: size.w, h: size.h, textAutoResize: 'width' };
      } else if (input.type === 'text' && input.textAutoResize === 'height') {
        node = { ...node, textAutoResize: 'height' };
      }
      const result = applyCommand(s.doc, { type: 'insert', parentId: parent.id, node });
      const past = [
        ...s.past,
        {
          kind: 'add',
          node,
          parentId: parent.id,
          index: result.index ?? parent.children.length,
          subtree: { [id]: node },
        } as HistoryEntry,
      ].slice(-200);
      return { ...withSelection(s, [id]), doc: result.doc, past, future: [] };
    });
    return id;
  },

  /** 从系统剪贴板粘贴纯文本：优先落进选中的容器，否则落到视口中心，一条历史。 */
  pasteText(raw: string, place?: { x: number; y: number }): string | null {
    const text = raw.replace(/\r\n?/g, '\n').replace(/\u0000/g, '').trim();
    if (!text) return null;
    const s = getState();
    const page = s.doc.pages.find((item) => item.id === s.pageId) ?? s.doc.pages[0];
    const root = page ? s.doc.nodes[page.rootId] : undefined;
    if (!page || !root) return null;

    const selected = s.selectedId ? s.doc.nodes[s.selectedId] : undefined;
    let parent = root;
    if (place) {
      const frame = deepestFrame(s.doc, page, place.x, place.y);
      if (frame) parent = frame;
    } else if (selected && (selected.type === 'frame' || selected.type === 'section' || selected.type === 'group')) {
      parent = selected;
    } else if (selected && selected.parentId) {
      const owner = s.doc.nodes[selected.parentId];
      if (owner && (owner.type === 'frame' || owner.type === 'section' || owner.type === 'group')) parent = owner;
    } else {
      const centerX = (s.viewSize.w / 2 - s.viewport.x) / s.viewport.scale;
      const centerY = (s.viewSize.h / 2 - s.viewport.y) / s.viewport.scale;
      const frame = s.viewSize.w > 0 && s.viewSize.h > 0 ? deepestFrame(s.doc, page, centerX, centerY) : null;
      if (frame) parent = frame;
    }

    const fontSize = 24;
    const lines = text.split('\n');
    const naturalW = Math.max(
      fontSize * 4,
      ...lines.map((line) =>
        Array.from(line).reduce((sum, char) => sum + (char.charCodeAt(0) > 255 ? fontSize : fontSize * 0.56), 0),
      ),
    );
    const w = Math.max(24, Math.min(720, Math.ceil(naturalW + 2)));
    const h = Math.max(fontSize * 1.3 + 2, Math.ceil(lines.length * fontSize * 1.3 + 2));
    const container = parent.type === 'page' ? null : parent;
    const parentOrigin = place && container ? absolutePosition(s.doc, container.id) : { x: 0, y: 0 };
    const x = place
      ? Math.round(place.x - parentOrigin.x - w / 2)
      : container
        ? Math.round((container.w - w) / 2)
        : Math.round((s.viewSize.w / 2 - s.viewport.x) / s.viewport.scale - w / 2);
    const y = place
      ? Math.round(place.y - parentOrigin.y - h / 2)
      : container
        ? Math.round((container.h - h) / 2)
        : Math.round((s.viewSize.h / 2 - s.viewport.y) / s.viewport.scale - h / 2);

    return this.addNode({
      type: 'text',
      parentId: parent.id,
      x,
      y,
      w,
      h,
      name: lines[0].trim().slice(0, 24) || '文本',
      text,
      fontSize,
      fontWeight: 400,
    });
  },

  insertImage(asset: ImageAsset, place?: { x?: number; y?: number; w?: number; h?: number }): string {
    const id = newNodeId('image');
    set((s) => {
      const page = s.doc.pages.find((item) => item.id === s.pageId);
      const root = page ? s.doc.nodes[page.rootId] : undefined;
      if (!page || !root) return s;

      const selected = s.selectedId ? s.doc.nodes[s.selectedId] : undefined;
      let parent = root;
      if (selected && (selected.type === 'frame' || selected.type === 'section')) {
        parent = selected;
      } else if (selected && selected.parentId) {
        const owner = s.doc.nodes[selected.parentId];
        if (owner && (owner.type === 'frame' || owner.type === 'section')) parent = owner;
      } else {
        const centerX = (s.viewSize.w / 2 - s.viewport.x) / s.viewport.scale;
        const centerY = (s.viewSize.h / 2 - s.viewport.y) / s.viewport.scale;
        const frame = s.viewSize.w > 0 && s.viewSize.h > 0 ? deepestFrame(s.doc, page, centerX, centerY) : null;
        if (frame) parent = frame;
      }

      const naturalW = Math.max(1, asset.w);
      const naturalH = Math.max(1, asset.h);
      const maxW = parent.type === 'frame' || parent.type === 'section' ? Math.max(1, parent.w * 0.8) : 1600;
      const maxH = parent.type === 'frame' || parent.type === 'section' ? Math.max(1, parent.h * 0.8) : 1600;
      const fit = Math.min(1, maxW / naturalW, maxH / naturalH);
      const w = Math.max(1, Math.round(place?.w ?? naturalW * fit));
      const h = Math.max(1, Math.round(place?.h ?? naturalH * fit));
      const x =
        place?.x ??
        (parent.type === 'page'
          ? (s.viewSize.w / 2 - s.viewport.x) / s.viewport.scale - w / 2
          : (parent.w - w) / 2);
      const y =
        place?.y ??
        (parent.type === 'page'
          ? (s.viewSize.h / 2 - s.viewport.y) / s.viewport.scale - h / 2
          : (parent.h - h) / 2);

      const node: SceneNode = {
        id,
        type: 'image',
        name: asset.name || '图片',
        parentId: parent.id,
        children: [],
        x: Math.round(x * 100) / 100,
        y: Math.round(y * 100) / 100,
        w,
        h,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        clipContent: false,
        fills: [],
        strokes: [],
        cornerRadius: 0,
        assetId: asset.id,
      };
      const result = applyCommand(s.doc, { type: 'insert', parentId: parent.id, node });
      const assets = { ...(s.doc.assets ?? {}), [asset.id]: asset };
      const past = [
        ...s.past,
        {
          kind: 'add',
          node,
          parentId: parent.id,
          index: result.index ?? parent.children.length,
          subtree: { [id]: node },
        } as HistoryEntry,
      ].slice(-200);
      return { ...withSelection(s, [id]), doc: { ...result.doc, assets }, past, future: [] };
    });
    return id;
  },

  setShapeParams(id: string, input: { sides?: number; innerRatio?: number }): boolean {
    let changed = false;
    set((s) => {
      const node = s.doc.nodes[id];
      if (!node || node.type !== 'path' || !node.shapeKind || node.shapeKind === 'arrow' || node.locked) return s;
      const sides = Math.round(Math.min(12, Math.max(3, input.sides ?? node.shapeSides ?? 5)));
      const ratio =
        node.shapeKind === 'star'
          ? Math.min(0.9, Math.max(0.1, input.innerRatio ?? node.shapeInnerRatio ?? 0.38))
          : node.shapeInnerRatio;
      if ((node.shapeSides ?? 5) === sides && (node.shapeInnerRatio ?? 0.38) === ratio) return s;
      const pathData = shapePath(node.shapeKind, node.w, node.h, sides, ratio ?? 0.38);
      const patch: NodePatch = {
        shapeSides: sides,
        pathData,
        pathW: node.w,
        pathH: node.h,
        ...(node.shapeKind === 'star' ? { shapeInnerRatio: ratio } : {}),
      };
      changed = true;
      const after: SceneNode = { ...node, ...patch };
      return {
        ...s,
        doc: run(s.doc, { type: 'patch', id, patch }),
        past: [...s.past, { kind: 'patch', id, before: node, after } as HistoryEntry].slice(-200),
        future: [],
      };
    });
    return changed;
  },

  /**
   * 把只有 pathData 的导入路径转成可编辑锚点，之后能改锚点、铺路径文字、加共享顶点分支。
   * 已经有多轮廓的节点不重复转换，避免覆盖用户的锚点编辑。
   */
  makePathEditable(id: string): { ok: boolean; message: string } {
    const node = getState().doc.nodes[id];
    if (!node || (node.type !== 'path' && node.type !== 'boolean') || node.locked) {
      return { ok: false, message: '当前图层不是可编辑路径' };
    }
    if (node.pathContours?.length || node.pathAnchors?.length) {
      return { ok: false, message: '这条路径已有锚点，不重复转换' };
    }
    if (!node.pathData) return { ok: false, message: '路径缺少 pathData' };
    const parsed = pathDataToContours(node.pathData);
    if (parsed.contours.length === 0) {
      return { ok: false, message: parsed.warnings[0] ?? '没有解析出可用锚点' };
    }
    const first = parsed.contours[0];
    this.applyPatch(id, {
      pathContours: parsed.contours,
      pathAnchors: first.anchors,
      pathClosed: first.closed,
      pathW: node.pathW ?? node.w,
      pathH: node.pathH ?? node.h,
      shapeKind: undefined,
    } as NodePatch);
    const warning = parsed.warnings.length > 0 ? `；${parsed.warnings[0]}` : '';
    return {
      ok: true,
      message: `已转为 ${parsed.contours.length} 条轮廓、${parsed.contours.reduce((sum, contour) => sum + contour.anchors.length, 0)} 个锚点${warning}`,
    };
  },

  /**
   * 用世界坐标锚点重算钢笔几何。silent 用于拖拽中连续更新，由调用方用
   * beginTransaction/endTransaction 合成一条撤销；加点/删点直接走历史。
   * 多轮廓节点只替换第一条轮廓，其余轮廓原样保留。
   */
  setPathAnchors(id: string, anchors: PenAnchor[], closed: boolean, silent = false): boolean {
    const node = getState().doc.nodes[id];
    if (!node || node.type !== 'path' || node.locked) return false;
    const contours: PenContour[] = nodePathContours(node).map((contour) => ({
      closed: contour.closed,
      anchors: contour.anchors.map((anchor) => ({ ...anchor })),
    }));
    if (contours.length === 0) return false;
    contours[0] = { anchors: anchors.map((anchor) => ({ ...anchor })), closed };
    return commitPathContours(id, contours, silent);
  },

  /** 世界坐标轮廓写入口；用于分支/多轮廓路径的新增、删除与拖拽。 */
  setPathContours(id: string, contours: PenContour[], silent = false, ensureOpenStroke = false): boolean {
    return commitPathContours(id, contours, silent, ensureOpenStroke);
  },

  fitImageRatio(id: string): boolean {
    let changed = false;
    set((s) => {
      const node = s.doc.nodes[id];
      if (!node || node.type !== 'image' || node.locked) return s;
      const asset = node.assetId ? s.doc.assets?.[node.assetId] : undefined;
      if (!asset || asset.w <= 0 || asset.h <= 0) return s;
      const h = Math.max(1, Math.round((node.w * asset.h / asset.w) * 100) / 100);
      if (Math.abs(h - node.h) < 0.01) return s;
      changed = true;
      const after: SceneNode = { ...node, h };
      return {
        ...s,
        doc: run(s.doc, { type: 'patch', id, patch: { h } }),
        past: [...s.past, { kind: 'patch', id, before: node, after } as HistoryEntry].slice(-200),
        future: [],
      };
    });
    return changed;
  },

  replaceImageAsset(id: string, asset: ImageAsset): boolean {
    let changed = false;
    set((s) => {
      const node = s.doc.nodes[id];
      if (!node || node.type !== 'image' || node.locked) return s;
      if (node.assetId === asset.id) return s;
      changed = true;
      const oldAsset = node.assetId ? s.doc.assets?.[node.assetId] : undefined;
      const rename = !oldAsset || node.name === oldAsset.name || node.name === '图片';
      const patch = rename ? { assetId: asset.id, name: asset.name, imageCrop: undefined } : { assetId: asset.id, imageCrop: undefined };
      const after: SceneNode = { ...node, ...patch };
      return {
        ...s,
        doc: { ...run(s.doc, { type: 'patch', id, patch }), assets: { ...(s.doc.assets ?? {}), [asset.id]: asset } },
        past: [...s.past, { kind: 'patch', id, before: node, after } as HistoryEntry].slice(-200),
        future: [],
      };
    });
    return changed;
  },

  importFrames(input: SvgImport, place?: { x: number; y: number }): string[] {
    const created: string[] = [];
    set((s) => {
      const page = s.doc.pages.find((item) => item.id === s.pageId);
      const root = page ? s.doc.nodes[page.rootId] : undefined;
      if (!page || !root) return s;

      const nodes = { ...s.doc.nodes };
      const items: AddItem[] = [];
      const gap = 48;
      const totalW = input.frames.reduce((sum, frame) => sum + Math.max(1, frame.w), 0) + gap * Math.max(0, input.frames.length - 1);
      const maxH = Math.max(1, ...input.frames.map((frame) => frame.h));
      const siblings = root.children
        .map((id) => s.doc.nodes[id])
        .filter((node): node is SceneNode => Boolean(node && (node.type === 'frame' || node.type === 'section')));
      const occupiedRight = siblings.length
        ? Math.max(...siblings.map((node) => node.x + node.w))
        : null;
      const occupiedTop = siblings.length
        ? Math.min(...siblings.map((node) => node.y))
        : null;
      const centerX = place?.x ?? (s.viewSize.w / 2 - s.viewport.x) / s.viewport.scale;
      const centerY = place?.y ?? (s.viewSize.h / 2 - s.viewport.y) / s.viewport.scale;
      let cursorX = place
        ? centerX - totalW / 2
        : occupiedRight !== null
          ? occupiedRight + 96
          : centerX - totalW / 2;
      const cursorY = place
        ? centerY - maxH / 2
        : occupiedTop !== null
          ? occupiedTop
          : centerY - maxH / 2;

      for (const frame of input.frames) {
        const frameId = newNodeId('frame');
        const subtree: Record<string, SceneNode> = {};
        const frameNode: SceneNode = {
          id: frameId,
          type: 'frame',
          name: frame.name || input.name || '导入图形',
          parentId: root.id,
          children: [],
          x: Math.round(cursorX),
          y: Math.round(cursorY),
          w: Math.max(1, Math.min(16384, frame.w)),
          h: Math.max(1, Math.min(16384, frame.h)),
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          clipContent: true,
          fills: [{ type: 'solid', color: frame.background || '#FFFFFF', opacity: 1 }],
          strokes: [],
          cornerRadius: 0,
        };
        subtree[frameId] = frameNode;

        const build = (source: ImportedNode, parentId: string): string => {
          const id = newNodeId(source.type);
          const node: SceneNode = {
            id,
            type: source.type,
            name: source.name || '图层',
            parentId,
            children: [],
            x: Math.round(source.x * 1000) / 1000,
            y: Math.round(source.y * 1000) / 1000,
            w: Math.max(0.01, Math.round(source.w * 1000) / 1000),
            h: Math.max(0.01, Math.round(source.h * 1000) / 1000),
            rotation: 0,
            opacity: Math.max(0, Math.min(1, source.opacity)),
            visible: true,
            locked: false,
            clipContent: false,
            fills: source.fills,
            strokes: source.strokes,
            cornerRadius: 0,
            ...(source.type === 'path'
              ? {
                  pathData: source.pathData,
                  pathW: source.pathW,
                  pathH: source.pathH,
                  fillRule: source.fillRule,
                }
              : {}),
            ...(source.type === 'text'
              ? {
                  text: source.text,
                  fontSize: source.fontSize,
                  fontWeight: source.fontWeight,
                  fontFamily: source.fontFamily,
                  italic: source.italic,
                  align: source.align,
                  lineHeight: source.lineHeight,
                }
              : {}),
            ...(source.type === 'image' && source.assetId ? { assetId: source.assetId } : {}),
          };
          nodes[id] = node;
          subtree[id] = node;
          node.children = source.children.map((child) => build(child, id));
          return id;
        };

        frameNode.children = frame.children.map((child) => build(child, frameId));
        nodes[frameId] = frameNode;
        items.push({
          node: frameNode,
          parentId: root.id,
          index: root.children.length + items.length,
          subtree,
        });
        created.push(frameId);
        cursorX += Math.max(1, frame.w) + gap;
      }

      nodes[root.id] = { ...root, children: [...root.children, ...items.map((item) => item.node.id)] };
      const past = [...s.past, { kind: 'addBatch', items } as HistoryEntry].slice(-200);
      const assets = { ...(s.doc.assets ?? {}) };
      input.assets.forEach((item) => {
        assets[item.asset.id] = item.asset;
      });
      const importedBounds = {
        x: items[0]?.node.x ?? cursorX,
        y: cursorY,
        w: totalW,
        h: maxH,
      };
      const viewport = s.viewSize.w > 0 && s.viewSize.h > 0
        ? fitRect(importedBounds, s.viewSize.w, s.viewSize.h)
        : s.viewport;
      return {
        ...withSelection(s, created),
        doc: { ...s.doc, nodes, assets },
        past,
        future: [],
        viewport,
        viewports: { ...s.viewports, [page.id]: viewport },
      };
    });
    return created;
  },

  beginScrub() {
    scrub = { docBefore: state.doc };
  },

  endScrub() {
    const before = scrub?.docBefore;
    scrub = null;
    if (!before) return;
    set((s) => {
      if (s.doc === before) return s;
      return {
        ...s,
        past: [...s.past, { kind: 'doc', beforeDoc: before, afterDoc: s.doc } as HistoryEntry].slice(-200),
        future: [],
      };
    });
  },

  beginTransaction(input: string | string[]) {
    if (transaction) editor.endTransaction();
    const ids = Array.isArray(input) ? input : [input];
    const items: Record<string, SceneNode> = {};
    const page = state.doc.pages.find((item) => item.id === state.pageId) ?? state.doc.pages[0];
    const layoutPage = page ? pageHasAutoLayout(state.doc, page.rootId) : false;
    const stack = layoutPage && page ? [page.rootId] : [...topLevelSelection(state.doc, ids)];
    while (stack.length > 0) {
      const id = stack.pop() as string;
      const node = state.doc.nodes[id];
      if (!node || items[id]) continue;
      items[id] = node;
      stack.push(...node.children);
    }
    transaction = Object.keys(items).length > 0 ? { items, docBefore: state.doc } : null;
  },

  updateSilent(id: string, patch: NodePatch) {
    set((s) => {
      try {
        const target = s.doc.nodes[id];
        const withName =
          target?.type === 'text' && typeof patch.text === 'string'
            ? (() => {
                const name = autoTextName(target.name, patch.text as string);
                return name ? { ...patch, name } : patch;
              })()
            : patch;
        return { ...s, doc: refitAutoHeight(refitAutoWidth(run(s.doc, { type: 'patch', id, patch: withName }), id, withName), id, withName) };
      } catch {
        return s;
      }
    });
  },

  updateManySilent(patches: Array<{ id: string; patch: NodePatch }>) {
    set((s) => {
      if (patches.length === 0) return s;
      return { ...s, doc: patchItems(s.doc, patches).doc };
    });
  },

  /** 多选统一改属性：跳过页面/锁定层，整批只占一步撤销；返回实际改到的图层数。 */
  patchSelection(ids: string[], patch: NodePatch | ((node: SceneNode) => NodePatch | null)) {
    const targets = ids
      .map((id) => state.doc.nodes[id])
      .filter((node): node is SceneNode => Boolean(node && node.type !== 'page' && !node.locked));
    const patches: Array<{ id: string; patch: NodePatch }> = [];
    for (const node of targets) {
      const next = typeof patch === 'function' ? patch(node) : patch;
      if (next && Object.keys(next).length > 0) patches.push({ id: node.id, patch: next });
    }
    if (patches.length === 0) return 0;
    editor.beginTransaction(patches.map((item) => item.id));
    editor.updateManySilent(patches);
    editor.endTransaction();
    return patches.length;
  },

  endTransaction() {
    const tx = transaction;
    transaction = null;
    if (!tx) return;
    const items: PatchItem[] = [];
    for (const [id, before] of Object.entries(tx.items)) {
      const after = state.doc.nodes[id];
      if (!after) continue;
      if (JSON.stringify(before) !== JSON.stringify(after)) items.push({ id, before, after });
    }
    if (items.length === 0) return;
    set((s) => {
      const nextDoc = liveSyncMasters(s.doc, items.map((item) => item.id));
      if (nextDoc !== s.doc) {
        return {
          ...s,
          doc: nextDoc,
          past: [...s.past, { kind: 'doc', beforeDoc: tx.docBefore, afterDoc: nextDoc } as HistoryEntry].slice(-200),
          future: [],
        };
      }
      return {
        ...s,
        past: [
          ...s.past,
          items.length === 1
            ? ({ kind: 'patch', ...items[0] } as HistoryEntry)
            : ({ kind: 'batch', items } as HistoryEntry),
        ].slice(-200),
        future: [],
      };
    });
  },

  cancelTransaction() {
    const tx = transaction;
    transaction = null;
    if (!tx) return;
    set((s) => {
      let next = s.doc;
      for (const [id, before] of Object.entries(tx.items)) {
        try {
          next = run(next, { type: 'patch', id, patch: before });
        } catch {
          // 单个节点恢复失败不影响其它节点
        }
      }
      return { ...s, doc: next };
    });
  },

  deleteSelected() {
    set((s) => {
      const ids = topLevelSelection(s.doc, s.selectedIds);
      let next = s.doc;
      const items: DeleteItem[] = [];
      for (const id of ids) {
        try {
          const result = applyCommand(next, { type: 'remove', id });
          if (!result.parentId || result.index === undefined || !result.subtree) continue;
          items.push({ parentId: result.parentId, index: result.index, subtree: result.subtree });
          next = result.doc;
        } catch {
          // 跳过不可删除节点
        }
      }
      if (items.length === 0) return s;
      const past = [...s.past, { kind: 'deleteBatch', items } as HistoryEntry].slice(-200);
      return { ...withSelection(s, []), doc: next, past, future: [] };
    });
  },

  duplicateSelected(dx = 12, dy = 12) {
    set((s) => {
      const ids = topLevelSelection(s.doc, s.selectedIds);
      let next = s.doc;
      const items: AddItem[] = [];
      for (const id of ids) {
        try {
          const result = applyCommand(next, {
            type: 'clone',
            id,
            makeId: newNodeId,
            dx,
            dy,
            nameSuffix: ' 副本',
          });
          if (!result.node || !result.parentId || result.index === undefined || !result.subtree) continue;
          items.push({ node: result.node, parentId: result.parentId, index: result.index, subtree: result.subtree });
          next = result.doc;
        } catch {
          // 跳过不可复制节点
        }
      }
      if (items.length === 0) return s;
      const selected = items.map((item) => item.node.id);
      const past = [...s.past, { kind: 'addBatch', items } as HistoryEntry].slice(-200);
      return { ...withSelection(s, selected), doc: next, past, future: [] };
    });
  },

  /** 写入应用内剪贴板。返回是否真的有节点被复制，供快捷键决定是否拦截浏览器默认行为。 */
  copySelected() {
    const s = state;
    const ids = topLevelSelection(s.doc, s.selectedIds);
    if (ids.length === 0) return false;
    const items: NodeClipboardItem[] = [];
    for (const id of ids) {
      const node = s.doc.nodes[id];
      if (!node || !node.parentId) continue;
      const page = pageOfNode(s.doc, id);
      if (!page) continue;
      const subtree: Record<string, SceneNode> = {};
      const walk = (currentId: string) => {
        const current = s.doc.nodes[currentId];
        if (!current) return;
        subtree[currentId] = current;
        for (const childId of current.children) walk(childId);
      };
      walk(id);
      const pagePosition = absolutePosition(s.doc, id);
      items.push({
        rootId: id,
        parentId: node.parentId,
        pageId: page.id,
        pageX: pagePosition.x,
        pageY: pagePosition.y,
        subtree,
      });
    }
    if (items.length === 0) return false;
    nodeClipboard = { projectId: s.projectId, items };
    pasteSeq = 0;
    return true;
  },

  /** 粘贴应用内剪贴板；同工程同一页尽量落回原父级，跨页或父级已删除则落到当前页根。 */
  pasteClipboard(inPlace = false) {
    const clip = nodeClipboard;
    if (!clip || clip.items.length === 0) return false;
    const crossProject = clip.projectId !== state.projectId;
    const offset = inPlace ? 0 : 12 * (pasteSeq + 1);
    let created: string[] = [];
    set((s) => {
      const page = s.doc.pages.find((item) => item.id === s.pageId) ?? s.doc.pages[0];
      const pageRoot = s.doc.nodes[page.rootId];
      if (!pageRoot) return s;
      let next = s.doc;
      const items: AddItem[] = [];
      const roots: string[] = [];
      for (const entry of clip.items) {
        const sourceRoot = entry.subtree[entry.rootId];
        if (!sourceRoot) continue;
        const preferredParentId = entry.pageId === s.pageId && next.nodes[entry.parentId] ? entry.parentId : pageRoot.id;
        const parent = next.nodes[preferredParentId];
        if (!parent) continue;
        const idMap = new Map<string, string>();
        for (const [oldId, oldNode] of Object.entries(entry.subtree)) idMap.set(oldId, newNodeId(oldNode.type));
        const clones: Record<string, SceneNode> = {};
        for (const [oldId, oldNode] of Object.entries(entry.subtree)) {
          const cloneId = idMap.get(oldId) as string;
          const isRoot = oldId === entry.rootId;
          clones[cloneId] = {
            ...(crossProject ? stripForeignRefs(oldNode) : oldNode),
            id: cloneId,
            parentId: isRoot ? preferredParentId : (idMap.get(oldNode.parentId ?? '') ?? preferredParentId),
            children: oldNode.children.map((childId) => idMap.get(childId)).filter((x): x is string => Boolean(x)),
            ...(isRoot
              ? {
                  x: (preferredParentId === entry.parentId && entry.pageId === s.pageId ? oldNode.x : entry.pageX) + offset,
                  y: (preferredParentId === entry.parentId && entry.pageId === s.pageId ? oldNode.y : entry.pageY) + offset,
                }
              : {}),
          };
        }
        const root = clones[idMap.get(entry.rootId) as string];
        if (!root) continue;
        const at = parent.children.length;
        next = {
          ...next,
          nodes: { ...next.nodes, ...clones, [parent.id]: { ...parent, children: [...parent.children, root.id] } },
        };
        items.push({ node: root, parentId: parent.id, index: at, subtree: clones });
        roots.push(root.id);
      }
      if (items.length === 0) return s;
      created = roots;
      const past = [...s.past, { kind: 'addBatch', items } as HistoryEntry].slice(-200);
      return { ...withSelection(s, roots), doc: next, past, future: [] };
    });
    if (created.length > 0) {
      pasteSeq += 1;
      if (crossProject) {
        window.dispatchEvent(
          new CustomEvent('groma:toast', {
            detail: `已从其他工程粘贴 ${created.length} 个图层；图片、样式与组件引用已断开`,
          }),
        );
      }
    }
    return created.length > 0;
  },

  /** Figma Shift+R / Alt+Shift+R：绕自身中心顺/逆时针转 90°，可连续叠加。 */
  rotateSelected(degrees: number) {
    const ids = topLevelSelection(state.doc, state.selectedIds);
    const movable = ids.map((id) => state.doc.nodes[id]).filter((node): node is SceneNode => Boolean(node && !node.locked));
    if (movable.length === 0) return false;
    const nextRotation = (value: number) => {
      const wrapped = (((value + degrees + 180) % 360) + 360) % 360 - 180;
      return Object.is(wrapped, -0) ? 0 : Math.round(wrapped * 1000) / 1000;
    };
    this.beginTransaction(movable.map((node) => node.id));
    this.updateManySilent(movable.map((node) => ({ id: node.id, patch: { rotation: nextRotation(node.rotation) } })));
    this.endTransaction();
    return true;
  },

  /** 数字键 1–9 / 0：整层不透明度按 10% 步进，0 为 100%。 */
  setSelectedOpacity(percent: number) {
    const value = Math.max(0, Math.min(100, Math.round(percent)));
    const ids = topLevelSelection(state.doc, state.selectedIds);
    const nodes = ids.map((id) => state.doc.nodes[id]).filter((node): node is SceneNode => Boolean(node && !node.locked));
    if (nodes.length === 0) return false;
    this.beginTransaction(nodes.map((node) => node.id));
    this.updateManySilent(nodes.map((node) => ({ id: node.id, patch: { opacity: value / 100 } })));
    this.endTransaction();
    return true;
  },

  /** Figma Alt+眼睛：只保留当前层可见，同父级其他层全部隐藏。 */
  hideOtherSiblings(id: string) {
    const node = state.doc.nodes[id];
    const parent = node?.parentId ? state.doc.nodes[node.parentId] : null;
    if (!node || !parent) return false;
    const others = parent.children
      .filter((childId) => childId !== id && state.doc.nodes[childId]?.visible)
      .map((childId) => state.doc.nodes[childId]);
    if (others.length === 0) return false;
    this.beginTransaction(others.map((item) => item.id));
    this.updateManySilent(others.map((item) => ({ id: item.id, patch: { visible: false } })));
    this.endTransaction();
    return true;
  },

  /** Figma Alt+锁：同父级其他层全部锁定，当前层保持原状态。 */
  lockOtherSiblings(id: string) {
    const node = state.doc.nodes[id];
    const parent = node?.parentId ? state.doc.nodes[node.parentId] : null;
    if (!node || !parent) return false;
    const others = parent.children
      .filter((childId) => childId !== id && !state.doc.nodes[childId]?.locked)
      .map((childId) => state.doc.nodes[childId]);
    if (others.length === 0) return false;
    this.beginTransaction(others.map((item) => item.id));
    this.updateManySilent(others.map((item) => ({ id: item.id, patch: { locked: true } })));
    this.endTransaction();
    return true;
  },

  /** 显示本页所有被隐藏的图层；整批一条撤销。 */
  showAllLayers(): number {
    const page = state.doc.pages.find((item) => item.id === state.pageId) ?? state.doc.pages[0];
    if (!page) return 0;
    const ids: string[] = [];
    const walk = (id: string) => {
      const node = state.doc.nodes[id];
      if (!node || node.type === 'page') {
        node?.children.forEach(walk);
        return;
      }
      if (!node.visible) ids.push(id);
      node.children.forEach(walk);
    };
    walk(page.rootId);
    if (ids.length === 0) return 0;
    this.beginTransaction(ids);
    this.updateManySilent(ids.map((id) => ({ id, patch: { visible: true } })));
    this.endTransaction();
    return ids.length;
  },

  /** 解锁本页所有图层；整批一条撤销。 */
  unlockAllLayers(): number {
    const page = state.doc.pages.find((item) => item.id === state.pageId) ?? state.doc.pages[0];
    if (!page) return 0;
    const ids: string[] = [];
    const walk = (id: string) => {
      const node = state.doc.nodes[id];
      if (!node || node.type === 'page') {
        node?.children.forEach(walk);
        return;
      }
      if (node.locked) ids.push(id);
      node.children.forEach(walk);
    };
    walk(page.rootId);
    if (ids.length === 0) return 0;
    this.beginTransaction(ids);
    this.updateManySilent(ids.map((id) => ({ id, patch: { locked: false } })));
    this.endTransaction();
    return ids.length;
  },

  /** 选中与当前层填充完全一致的所有图层（对应 Figma Select all with same fill）。 */
  selectAllWithSameFill() {
    const base = state.selectedIds
      .map((id) => state.doc.nodes[id])
      .find((node) => node && node.fills.length > 0);
    if (!base) return false;
    const key = JSON.stringify(base.fills);
    const page = state.doc.pages.find((item) => item.id === state.pageId) ?? state.doc.pages[0];
    const root = state.doc.nodes[page.rootId];
    if (!root) return false;
    const matches: string[] = [];
    const walk = (id: string) => {
      const node = state.doc.nodes[id];
      if (!node || node.type === 'page') return;
      if (node.fills.length > 0 && JSON.stringify(node.fills) === key) matches.push(node.id);
      for (const childId of node.children) walk(childId);
    };
    for (const childId of root.children) walk(childId);
    if (matches.length === 0) return false;
    this.selectMany(matches);
    return true;
  },

  /** 选中当前页图层颜色标签完全一致的所有图层。 */
  selectAllWithSameLabelColor() {
    const base = state.selectedIds
      .map((id) => state.doc.nodes[id])
      .find((node) => node?.labelColor);
    if (!base?.labelColor) return false;
    const matches = pageNodes(state.doc, state.pageId)
      .filter((node) => node.labelColor === base.labelColor)
      .map((node) => node.id);
    if (matches.length === 0) return false;
    this.selectMany(matches);
    return true;
  },

  /** 选中与当前层描边栈完全一致的所有图层。 */
  selectAllWithSameStroke() {
    const base = state.selectedIds
      .map((id) => state.doc.nodes[id])
      .find((node) => node && (node.strokes?.length ?? 0) > 0);
    if (!base) return false;
    const key = JSON.stringify(base.strokes ?? []);
    const matches = pageNodes(state.doc, state.pageId)
      .filter((node) => (node.strokes?.length ?? 0) > 0 && JSON.stringify(node.strokes ?? []) === key)
      .map((node) => node.id);
    if (matches.length === 0) return false;
    this.selectMany(matches);
    return true;
  },

  /** 选中与当前层效果栈完全一致的所有图层。 */
  selectAllWithSameEffect() {
    const base = state.selectedIds
      .map((id) => state.doc.nodes[id])
      .find((node) => node && (node.effects?.length ?? 0) > 0);
    if (!base) return false;
    const key = JSON.stringify(base.effects ?? []);
    const matches = pageNodes(state.doc, state.pageId)
      .filter((node) => (node.effects?.length ?? 0) > 0 && JSON.stringify(node.effects ?? []) === key)
      .map((node) => node.id);
    if (matches.length === 0) return false;
    this.selectMany(matches);
    return true;
  },

  /** 选中与当前文本字体（字族 / 字重 / 斜体）一致的所有文本图层。 */
  selectAllWithSameFont() {
    const base = state.selectedIds
      .map((id) => state.doc.nodes[id])
      .find((node) => node?.type === 'text' && Boolean(node.fontFamily));
    if (!base) return false;
    const key = JSON.stringify([base.fontFamily, base.fontWeight ?? 400, Boolean(base.italic)]);
    const matches = pageNodes(state.doc, state.pageId)
      .filter((node) => node.type === 'text' && node.fontFamily
        && JSON.stringify([node.fontFamily, node.fontWeight ?? 400, Boolean(node.italic)]) === key)
      .map((node) => node.id);
    if (matches.length === 0) return false;
    this.selectMany(matches);
    return true;
  },

  /** 选中与当前文本内容完全一致的所有文本图层（Figma Select all with same text）。 */
  selectAllWithSameText() {
    const base = state.selectedIds
      .map((id) => state.doc.nodes[id])
      .find((node) => node?.type === 'text');
    if (!base) return false;
    const matches = pageNodes(state.doc, state.pageId)
      .filter((node) => node.type === 'text' && node.text === base.text)
      .map((node) => node.id);
    if (matches.length === 0) return false;
    this.selectMany(matches);
    return true;
  },

  /** 选中所选实例（或主组件）的全部实例，Figma 的 Select all instances。 */
  selectAllInstances() {
    const masters = new Set<string>();
    for (const id of state.selectedIds) {
      const node = state.doc.nodes[id];
      if (!node) continue;
      if (node.componentOf) masters.add(node.componentOf);
      if (node.type === 'frame' && node.isComponent) masters.add(node.id);
    }
    if (masters.size === 0) return false;
    const matches = pageNodes(state.doc, state.pageId)
      .filter((node) => node.componentOf && masters.has(node.componentOf))
      .map((node) => node.id);
    if (matches.length === 0) return false;
    this.selectMany(matches);
    return true;
  },

  /** 选中与当前层同名同类型的所有图层（Figma Actions 的 Select matching layers）。 */
  selectMatchingLayers() {
    const base = state.selectedIds
      .map((id) => state.doc.nodes[id])
      .find(Boolean);
    if (!base) return false;
    const matches = pageNodes(state.doc, state.pageId)
      .filter((node) => node.type === base.type && node.name === base.name)
      .map((node) => node.id);
    if (matches.length === 0) return false;
    this.selectMany(matches);
    return true;
  },

  /** 反选当前页顶层图层（Ctrl+Shift+A）。 */
  selectInverse() {
    const page = state.doc.pages.find((item) => item.id === state.pageId) ?? state.doc.pages[0];
    const root = state.doc.nodes[page.rootId];
    if (!root) return false;
    const current = new Set(state.selectedIds);
    const matches = root.children.filter((id) => !current.has(id) && !state.doc.nodes[id]?.locked);
    if (matches.length === 0) return false;
    this.selectMany(matches);
    return true;
  },

  /** 选中当前层同父级的全部兄弟层。 */
  selectAllSiblings() {
    const parents = new Set<string>();
    for (const id of state.selectedIds) {
      const parentId = state.doc.nodes[id]?.parentId;
      if (parentId && state.doc.nodes[parentId]) parents.add(parentId);
    }
    if (parents.size === 0) return false;
    const matches: string[] = [];
    for (const parentId of parents) {
      const parent = state.doc.nodes[parentId];
      if (!parent) continue;
      for (const childId of parent.children) {
        if (state.doc.nodes[childId] && !matches.includes(childId)) matches.push(childId);
      }
    }
    if (matches.length === 0) return false;
    this.selectMany(matches);
    return true;
  },

  /** 选中当前图层的父级；父级是页面根时忽略。 */
  selectParentLayer() {
    if (state.selectedIds.length === 0) return false;
    const parents = new Set<string>();
    for (const id of state.selectedIds) {
      const parentId = state.doc.nodes[id]?.parentId;
      const parent = parentId ? state.doc.nodes[parentId] : null;
      if (parent && parent.type !== 'page') parents.add(parent.id);
    }
    if (parents.size === 0) return false;
    this.selectMany([...parents]);
    return true;
  },

  /** 进入容器的第一个子层（Enter）；Figma 取最上面那层，对应 children 末尾。 */
  selectChildLayer() {
    if (state.selectedIds.length !== 1) return false;
    const node = state.doc.nodes[state.selectedIds[0]];
    if (!node || node.children.length === 0) return false;
    const visible = node.children.filter((id) => {
      const child = state.doc.nodes[id];
      return child && child.visible !== false && !child.locked;
    });
    const target = visible.length > 0 ? visible[visible.length - 1] : node.children[node.children.length - 1];
    this.select(target);
    return true;
  },

  /** 在图层树里切到下一个/上一个兄弟层（Tab / Shift+Tab），按面板显示顺序循环。 */
  selectSibling(direction: 'next' | 'previous') {
    if (state.selectedIds.length !== 1) return false;
    const node = state.doc.nodes[state.selectedIds[0]];
    const parent = node?.parentId ? state.doc.nodes[node.parentId] : null;
    if (!node || !parent || parent.children.length < 2) return false;
    const index = parent.children.indexOf(node.id);
    if (index < 0) return false;
    // 图层树显示顺序是 children 的反向：向下（next）对应索引 -1。
    const delta = direction === 'next' ? -1 : 1;
    const nextIndex = (index + delta + parent.children.length) % parent.children.length;
    const next = state.doc.nodes[parent.children[nextIndex]];
    if (!next || next.locked) return false;
    this.select(next.id);
    return true;
  },

  /** 反转同级所选图层的堆叠顺序，保持各自坐标不动。 */
  reverseSelectedOrder() {
    let applied = false;
    set((s) => {
      const ids = topLevelSelection(s.doc, s.selectedIds).filter((id) => Boolean(s.doc.nodes[id]?.parentId));
      if (ids.length < 2) return s;
      const groups = new Map<string, Set<string>>();
      for (const id of ids) {
        const parentId = s.doc.nodes[id]?.parentId;
        if (!parentId) continue;
        const group = groups.get(parentId) ?? new Set<string>();
        group.add(id);
        groups.set(parentId, group);
      }
      let next = s.doc;
      const beforeNodes: Record<string, SceneNode> = {};
      const afterNodes: Record<string, SceneNode> = {};
      let changed = false;
      for (const [parentId, group] of groups) {
        if (group.size < 2) continue;
        const parent = next.nodes[parentId];
        if (!parent) continue;
        const slots = parent.children
          .map((id, index) => (group.has(id) ? index : -1))
          .filter((index) => index >= 0);
        if (slots.length < 2) continue;
        const values = slots.map((index) => parent.children[index]).reverse();
        const children = [...parent.children];
        slots.forEach((slot, index) => { children[slot] = values[index]; });
        const after = { ...parent, children };
        next = { ...next, nodes: { ...next.nodes, [parentId]: after } };
        beforeNodes[parentId] = parent;
        afterNodes[parentId] = after;
        changed = true;
      }
      if (!changed) return s;
      applied = true;
      const entry: HistoryEntry = {
        kind: 'structure',
        beforeNodes,
        afterNodes,
        undoRemove: [],
        redoRemove: [],
        selectionBefore: s.selectedIds,
        selectionAfter: s.selectedIds,
      };
      return { ...s, doc: next, past: [...s.past, entry].slice(-200), future: [] };
    });
    return applied;
  },

  /** Ctrl+Shift+R：用剪贴板内容替换所选对象，保留原位置并继承原约束。 */
  pasteToReplace() {
    const clip = nodeClipboard;
    if (!clip || clip.items.length === 0) return false;
    const crossProject = clip.projectId !== state.projectId;
    let created: string[] = [];
    set((s) => {
      const targets = topLevelSelection(s.doc, s.selectedIds)
        .map((id) => {
          const node = s.doc.nodes[id];
          const parent = node?.parentId ? s.doc.nodes[node.parentId] : null;
          if (!node || !parent || node.locked) return null;
          return { node, parent, index: parent.children.indexOf(id) };
        })
        .filter((item): item is { node: SceneNode; parent: SceneNode; index: number } => Boolean(item));
      if (targets.length === 0) return s;

      const removed = new Set(targets.map((item) => item.node.id));
      const nodes: Record<string, SceneNode> = { ...s.doc.nodes };
      for (const target of targets) {
        const subtree = collectSubtree(s.doc, target.node.id);
        for (const key of Object.keys(subtree)) delete nodes[key];
      }
      for (const parentId of new Set(targets.map((item) => item.parent.id))) {
        const parent = nodes[parentId];
        if (!parent) continue;
        nodes[parentId] = { ...parent, children: parent.children.filter((id) => !removed.has(id)) };
      }

      const roots: string[] = [];
      const ordered = [...targets].sort((a, b) => a.index - b.index);
      for (let i = 0; i < ordered.length; i += 1) {
        const target = ordered[i];
        const entry = clip.items[i % clip.items.length];
        const sourceRoot = entry.subtree[entry.rootId];
        if (!sourceRoot) continue;
        const idMap = new Map<string, string>();
        for (const [oldId, oldNode] of Object.entries(entry.subtree)) idMap.set(oldId, newNodeId(oldNode.type));
        const clones: Record<string, SceneNode> = {};
        for (const [oldId, oldNode] of Object.entries(entry.subtree)) {
          const cloneId = idMap.get(oldId) as string;
          const isRoot = oldId === entry.rootId;
          clones[cloneId] = {
            ...(crossProject ? stripForeignRefs(oldNode) : oldNode),
            id: cloneId,
            parentId: isRoot ? target.parent.id : (idMap.get(oldNode.parentId ?? '') ?? target.parent.id),
            children: oldNode.children.map((childId) => idMap.get(childId)).filter((x): x is string => Boolean(x)),
            ...(isRoot ? { x: target.node.x, y: target.node.y, ...(target.node.constraints ? { constraints: target.node.constraints } : {}) } : {}),
          };
        }
        const root = clones[idMap.get(entry.rootId) as string];
        if (!root) continue;
        const parent = nodes[target.parent.id];
        if (!parent) continue;
        const at = Math.max(0, Math.min(target.index, parent.children.length));
        Object.assign(nodes, clones);
        nodes[parent.id] = {
          ...parent,
          children: [...parent.children.slice(0, at), root.id, ...parent.children.slice(at)],
        };
        roots.push(root.id);
      }
      if (roots.length === 0) return s;
      created = roots;
      const nextDoc: GromaDoc = { ...s.doc, nodes };
      return {
        ...withSelection(s, roots),
        doc: nextDoc,
        past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: nextDoc } as HistoryEntry].slice(-200),
        future: [],
      };
    });
    return created.length > 0;
  },

  /** 选中当前容器的全部直接子层（对应 Figma 的逐级选择）。 */
  selectChildrenOfSelection() {
    if (state.selectedIds.length !== 1) return false;
    const node = state.doc.nodes[state.selectedIds[0]];
    if (!node || node.children.length === 0) return false;
    const children = node.children.filter((id) => state.doc.nodes[id]);
    if (children.length === 0) return false;
    this.selectMany(children);
    return true;
  },

  /** 把所选图层的 x/y/w/h 四舍五入到整像素（对应 Snap to pixel grid）。 */
  alignSelectionToPixelGrid() {
    const ids = topLevelSelection(state.doc, state.selectedIds);
    const nodes = ids.map((id) => state.doc.nodes[id]).filter((node): node is SceneNode => Boolean(node && !node.locked));
    if (nodes.length === 0) return false;
    const patches = nodes
      .map((node) => ({
        id: node.id,
        patch: {
          x: Math.round(node.x),
          y: Math.round(node.y),
          w: Math.max(1, Math.round(node.w)),
          h: Math.max(1, Math.round(node.h)),
        },
      }))
      .filter((_item, index) => {
        const node = nodes[index];
        return node.x !== Math.round(node.x) || node.y !== Math.round(node.y) || node.w !== Math.max(1, Math.round(node.w)) || node.h !== Math.max(1, Math.round(node.h));
      });
    if (patches.length === 0) return false;
    this.beginTransaction(nodes.map((node) => node.id));
    this.updateManySilent(patches);
    this.endTransaction();
    return true;
  },

  /** Figma Tidy up：同父级多选时按主方向排成一行/一列，沿用最常见的正间距。 */
  tidySelected() {
    const ids = topLevelSelection(state.doc, state.selectedIds);
    if (ids.length < 2) return false;
    const nodes = ids.map((id) => state.doc.nodes[id]).filter((node): node is SceneNode => Boolean(node && !node.locked));
    if (nodes.length < 2) return false;
    const parentId = nodes[0].parentId;
    if (!parentId || nodes.some((node) => node.parentId !== parentId)) return false;
    if (state.doc.nodes[parentId]?.layout) return false;
    const minX = Math.min(...nodes.map((node) => node.x));
    const minY = Math.min(...nodes.map((node) => node.y));
    const maxX = Math.max(...nodes.map((node) => node.x + node.w));
    const maxY = Math.max(...nodes.map((node) => node.y + node.h));
    const horizontal = maxX - minX >= maxY - minY;
    const ordered = [...nodes].sort((a, b) => (horizontal ? a.x - b.x : a.y - b.y));
    const gaps: number[] = [];
    for (let index = 1; index < ordered.length; index += 1) {
      const prev = ordered[index - 1];
      const current = ordered[index];
      const gap = horizontal ? current.x - (prev.x + prev.w) : current.y - (prev.y + prev.h);
      if (gap > 0) gaps.push(Math.round(gap));
    }
    const counts = new Map<number, number>();
    for (const gap of gaps) counts.set(gap, (counts.get(gap) ?? 0) + 1);
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    const common = best && best[1] > 1 ? best[0] : 16;
    const gap = Math.max(0, Math.min(200, common));
    const patches: Array<{ id: string; patch: NodePatch }> = [];
    let cursor = horizontal ? ordered[0].x : ordered[0].y;
    const fixed = horizontal ? ordered[0].y : ordered[0].x;
    for (const node of ordered) {
      const x = horizontal ? cursor : fixed;
      const y = horizontal ? fixed : cursor;
      if (node.x !== x || node.y !== y) patches.push({ id: node.id, patch: { x, y } });
      cursor += (horizontal ? node.w : node.h) + gap;
    }
    if (patches.length === 0) return false;
    this.beginTransaction(ordered.map((node) => node.id));
    this.updateManySilent(patches);
    this.endTransaction();
    return true;
  },

  importExternalComponent(sourceDoc: GromaDoc, sourceId: string, sourceRef: LibrarySource): string | null {
    let created: string | null = null;
    set((s) => {
      const page = s.doc.pages.find((p) => p.id === s.pageId);
      if (!page) return s;
      const root = s.doc.nodes[page.rootId];
      if (!root) return s;
      const sourceNode = sourceDoc.nodes[sourceId];
      if (!sourceNode) return s;
      // 和 Figma 一样落在当前视口中心，导入后立刻可见，而不是排到所有画板下方。
      const centerX = (s.viewSize.w / 2 - s.viewport.x) / s.viewport.scale;
      const centerY = (s.viewSize.h / 2 - s.viewport.y) / s.viewport.scale;
      const result = importComponentFromDoc(
        s.doc,
        sourceDoc,
        sourceId,
        newNodeId,
        root.id,
        Math.round(centerX - sourceNode.w / 2),
        Math.round(centerY - sourceNode.h / 2),
        sourceRef,
      );
      if (!result.node || !result.parentId || result.index === undefined || !result.subtree) return s;
      created = result.node.id;
      const past = [
        ...s.past,
        {
          kind: 'addBatch',
          items: [{ node: result.node, parentId: result.parentId, index: result.index, subtree: result.subtree }],
        } as HistoryEntry,
      ].slice(-200);
      return { ...withSelection(s, [result.node.id]), doc: result.doc, past, future: [] };
    });
    return created;
  },

  refreshExternalComponent(sourceDoc: GromaDoc, sourceId: string, targetId: string): boolean {
    let done = false;
    set((s) => {
      const target = s.doc.nodes[targetId];
      if (!target?.isComponent || !target.librarySource) return s;
      try {
        let next = refreshComponentFromDoc(s.doc, target.id, sourceDoc, sourceId, newNodeId).doc;
        // 来源更新后实例跟着走，和 Figma 的库更新一致；覆盖仍按路径重放。
        const instances = Object.values(next.nodes).filter((node) => node.componentOf === target.id).map((node) => node.id);
        for (const instanceId of instances) {
          try {
            next = applyCommand(next, { type: 'sync-instance', id: instanceId, makeId: newNodeId }).doc;
          } catch {
            // 单个实例结构异常不阻断主组件更新。
          }
        }
        done = true;
        const past = [
          ...s.past,
          { kind: 'doc', beforeDoc: s.doc, afterDoc: next } as HistoryEntry,
        ].slice(-200);
        return { ...s, doc: next, past, future: [] };
      } catch {
        return s;
      }
    });
    return done;
  },

  publishComponent(note = ''): boolean {
    let done = false;
    set((s) => {
      const node = s.selectedId ? s.doc.nodes[s.selectedId] : null;
      if (!node) return s;
      try {
        const result = publishComponentToLibrary(s.doc, node.id, undefined, note);
        if (!result.before || !result.after) return s;
        done = true;
        return {
          ...s,
          doc: result.doc,
          past: [...s.past, { kind: 'patch', id: node.id, before: result.before, after: result.after } as HistoryEntry].slice(-200),
          future: [],
        };
      } catch {
        return s;
      }
    });
    return done;
  },

  /** 一次发布本工程里所有新增或有改动的主组件，合并成一笔可撤销的文档历史。 */
  publishAllComponents(note = ''): number {
    let count = 0;
    set((s) => {
      const result = publishAllToLibrary(s.doc, undefined, note);
      if (result.published.length === 0) return s;
      count = result.published.length;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: result.doc } as HistoryEntry].slice(-200),
        future: [],
      };
    });
    return count;
  },

  /** 批量取消发布：从本机库移除本工程所有已发布主组件，保留组件本身与实例。 */
  unpublishAllComponents(): number {
    let count = 0;
    set((s) => {
      const candidates = publishedComponents(s.doc);
      if (candidates.length === 0) return s;
      const result = patchItems(
        s.doc,
        candidates.map((item) => ({
          id: item.id,
          patch: { libraryPublication: undefined, libraryVersions: undefined },
        })),
      );
      if (result.items.length === 0) return s;
      count = result.items.length;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'batch', items: result.items } as HistoryEntry].slice(-200),
        future: [],
      };
    });
    return count;
  },

  /** 批量把来源已发布新版本的导入组件换成本机最新内容，并同步实例；只占一步撤销。 */
  updateAllComponentsFromSources(sources: Map<string, GromaDoc>): number {
    let count = 0;
    set((s) => {
      const result = updateAllFromSources(s.doc, sources, newNodeId);
      if (result.updated.length === 0) return s;
      count = result.updated.length;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'doc', beforeDoc: s.doc, afterDoc: result.doc } as HistoryEntry].slice(-200),
        future: [],
      };
    });
    return count;
  },

  /** 把选中主组件回滚到某个发布过的版本；回滚本身也记一版，可再回滚。 */
  rollbackComponentVersion(version: number): boolean {
    let done = false;
    set((s) => {
      const node = s.selectedId ? s.doc.nodes[s.selectedId] : null;
      if (!node) return s;
      try {
        const result = rollbackComponentVersionInDoc(s.doc, node.id, version);
        if (!result.before || !result.after) return s;
        done = true;
        return {
          ...s,
          doc: result.doc,
          past: [...s.past, { kind: 'patch', id: node.id, before: result.before, after: result.after } as HistoryEntry].slice(-200),
          future: [],
        };
      } catch {
        return s;
      }
    });
    return done;
  },

  createComponent() {
    set((s) => {
      const node = s.selectedId ? s.doc.nodes[s.selectedId] : null;
      if (!node || node.type !== 'frame' || node.locked || node.isComponent || node.componentOf) return s;
      const result = applyCommand(s.doc, { type: 'patch', id: node.id, patch: { isComponent: true } });
      if (!result.after) return s;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'patch', id: node.id, before: node, after: result.after } as HistoryEntry].slice(-200),
        future: [],
      };
    });
  },

  /** 把主组件内选中的子层暴露成 Boolean/Text/Swap/Numeric 属性。 */
  addComponentProperty(nodeId: string, type: ComponentProperty['type']) {
    const owner = componentPropertyOwner(state.doc, nodeId);
    if (!owner || owner.id === nodeId) return;
    const target = state.doc.nodes[nodeId];
    if (!target) return;
    if (type === 'text' && target.type !== 'text') return;
    if (type === 'swap' && (!target.componentOf || target.type !== 'frame')) return;
    const path = instancePath(state.doc, owner.id, nodeId);
    if (!path) return;
    const existing = owner.componentProperties ?? [];
    if (existing.some((property) => property.path === path && property.type === type)) return;
    const fallbackName =
      type === 'boolean' ? '显示' : type === 'text' ? '文本' : type === 'swap' ? '图标' : '不透明度';
    let name = target.name || fallbackName;
    let suffix = 2;
    while (existing.some((property) => property.name === name)) {
      name = `${target.name || fallbackName} ${suffix++}`;
    }
    const property: ComponentProperty = {
      id: `cp_${idSeq++}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      type,
      path,
      defaultValue:
        type === 'boolean'
          ? target.visible !== false
          : type === 'text'
            ? target.text ?? ''
            : type === 'swap'
              ? target.componentOf ?? ''
              : target.opacity,
      ...(type === 'numeric' ? { numericField: 'opacity' as ComponentNumericField } : {}),
    };
    this.applyPatch(owner.id, { componentProperties: [...existing, property] });
  },

  /** 数值属性换绑字段：从透明度切到圆角 / 字号 / 旋转时同步默认值。 */
  setComponentPropertyNumericField(ownerId: string, propertyId: string, field: ComponentNumericField) {
    const owner = state.doc.nodes[ownerId];
    if (!owner?.componentProperties) return;
    const property = owner.componentProperties.find((item) => item.id === propertyId);
    if (!property || property.type !== 'numeric') return;
    const target = nodeAtPath(state.doc, owner.id, property.path);
    if (!target) return;
    this.applyPatch(owner.id, {
      componentProperties: owner.componentProperties.map((item) =>
        item.id === propertyId
          ? {
              ...item,
              numericField: field,
              defaultValue:
                field === 'opacity'
                  ? target.opacity
                  : field === 'cornerRadius'
                    ? target.cornerRadius ?? 0
                    : field === 'fontSize'
                      ? target.fontSize ?? 14
                      : target.rotation,
            }
          : item,
      ),
    });
  },

  removeComponentProperty(ownerId: string, propertyId: string) {
    const owner = state.doc.nodes[ownerId];
    if (!owner?.componentProperties) return;
    this.applyPatch(ownerId, {
      componentProperties: owner.componentProperties.filter((property) => property.id !== propertyId),
    });
  },

  /** 主组件写入/清除本地 Code Connect；模板占位符由实例属性填充。 */
  setCodeConnect(nodeId: string, input: CodeConnect | null) {
    const node = state.doc.nodes[nodeId];
    if (!node?.isComponent || node.componentOf) return false;
    this.applyPatch(nodeId, {
      codeConnect: input
        ? {
            framework: input.framework,
            componentName: input.componentName.trim(),
            filePath: input.filePath.trim(),
            template: input.template.trim(),
          }
        : undefined,
    });
    return true;
  },

  /** 实例属性写入 instanceOverrides，保持主组件非破坏性。 */
  setInstanceProperty(instanceId: string, propertyId: string, value: boolean | string | number) {
    const instance = state.doc.nodes[instanceId];
    if (!instance?.componentOf) return;
    const property = state.doc.nodes[instance.componentOf]?.componentProperties?.find((item) => item.id === propertyId);
    if (!property) return;
    const numericField = property.numericField ?? 'opacity';
    const override: InstanceOverride =
      property.type === 'boolean'
        ? { visible: Boolean(value) }
        : property.type === 'text'
          ? { text: String(value) }
          : property.type === 'swap'
            ? { swapTo: String(value) }
            : { [numericField]: Number(value) };
    const nextOverrides = mergeInstanceOverride(instance.instanceOverrides, property.path, override);
    if (property.type === 'swap') {
      const targetMasterId = String(value);
      const target = nodeAtPath(state.doc, instanceId, property.path);
      if (
        target &&
        target.componentOf !== targetMasterId &&
        state.doc.nodes[targetMasterId]?.isComponent
      ) {
        try {
          const result = applyCommand(state.doc, {
            type: 'swap-instance',
            id: target.id,
            targetId: targetMasterId,
            makeId: newNodeId,
          });
          if (result.node && result.beforeNodes && result.afterNodes) {
            const entry: HistoryEntry = {
              kind: 'structure',
              beforeNodes: result.beforeNodes,
              afterNodes: result.afterNodes,
              undoRemove: result.undoRemove ?? [],
              redoRemove: result.redoRemove ?? [],
              selectionBefore: [instanceId],
              selectionAfter: [instanceId],
            };
            set((s) => ({
              ...s,
              doc: result.doc,
              past: [...s.past, entry].slice(-200),
              future: [],
            }));
          }
        } catch {
          // 替换失败时仍保留属性值，下一次同步再尝试物化
        }
      }
    }
    this.applyPatch(instanceId, { instanceOverrides: nextOverrides });
  },

  createVariantSetFromSelection() {
    set((s) => {
      const ids = topLevelSelection(s.doc, s.selectedIds);
      if (ids.length < 2) return s;
      try {
        const result = applyCommand(s.doc, { type: 'create-variant-set', ids, makeId: newNodeId });
        if (!result.node || !result.beforeNodes || !result.afterNodes) return s;
        const entry: HistoryEntry = {
          kind: 'structure',
          beforeNodes: result.beforeNodes,
          afterNodes: result.afterNodes,
          undoRemove: result.undoRemove ?? [],
          redoRemove: result.redoRemove ?? [],
          selectionBefore: ids,
          selectionAfter: [result.node.id],
        };
        return { ...withSelection(s, [result.node.id]), doc: result.doc, past: [...s.past, entry].slice(-200), future: [] };
      } catch {
        return s;
      }
    });
  },

  addVariant() {
    set((s) => {
      const node = s.selectedId ? s.doc.nodes[s.selectedId] : null;
      if (!node?.isComponent || !node.variantSetId) return s;
      try {
        const result = applyCommand(s.doc, { type: 'add-variant', id: node.id, makeId: newNodeId });
        if (!result.node || !result.beforeNodes || !result.afterNodes) return s;
        const entry: HistoryEntry = {
          kind: 'structure',
          beforeNodes: result.beforeNodes,
          afterNodes: result.afterNodes,
          undoRemove: result.undoRemove ?? [],
          redoRemove: result.redoRemove ?? [],
          selectionBefore: [node.id],
          selectionAfter: [result.node.id],
        };
        return { ...withSelection(s, [result.node.id]), doc: result.doc, past: [...s.past, entry].slice(-200), future: [] };
      } catch {
        return s;
      }
    });
  },

  addVariantProperty(name: string) {
    let changed = false;
    set((s) => {
      const node = s.selectedId ? s.doc.nodes[s.selectedId] : null;
      if (!node?.isVariantSet || node.locked) return s;
      try {
        const result = applyCommand(s.doc, { type: 'add-variant-property', setId: node.id, name });
        if (!result.node || !result.beforeNodes || !result.afterNodes) return s;
        const entry: HistoryEntry = {
          kind: 'structure',
          beforeNodes: result.beforeNodes,
          afterNodes: result.afterNodes,
          undoRemove: [],
          redoRemove: [],
          selectionBefore: [node.id],
          selectionAfter: [node.id],
        };
        changed = true;
        return { ...s, doc: result.doc, past: [...s.past, entry].slice(-200), future: [] };
      } catch {
        return s;
      }
    });
    return changed;
  },

  addVariantCombo(props: Record<string, string>, sourceId?: string) {
    let changed = false;
    set((s) => {
      const node = s.selectedId ? s.doc.nodes[s.selectedId] : null;
      const setNode = node?.isVariantSet ? node : node?.variantSetId ? s.doc.nodes[node.variantSetId] : null;
      if (!setNode?.isVariantSet || setNode.locked) return s;
      try {
        const result = applyCommand(s.doc, { type: 'create-variant-combo', setId: setNode.id, props, makeId: newNodeId, sourceId });
        if (!result.node || !result.beforeNodes || !result.afterNodes) return s;
        const entry: HistoryEntry = {
          kind: 'structure',
          beforeNodes: result.beforeNodes,
          afterNodes: result.afterNodes,
          undoRemove: result.undoRemove ?? [],
          redoRemove: result.redoRemove ?? [],
          selectionBefore: [setNode.id],
          selectionAfter: [setNode.id],
        };
        changed = true;
        return { ...s, doc: result.doc, past: [...s.past, entry].slice(-200), future: [] };
      } catch {
        return s;
      }
    });
    return changed;
  },

  switchVariant(targetId: string) {
    set((s) => {
      const node = s.selectedId ? s.doc.nodes[s.selectedId] : null;
      if (!node?.componentOf || node.type !== 'frame') return s;
      try {
        const result = applyCommand(s.doc, { type: 'switch-variant', id: node.id, targetId, makeId: newNodeId });
        if (!result.node || !result.beforeNodes || !result.afterNodes) return s;
        const entry: HistoryEntry = {
          kind: 'structure',
          beforeNodes: result.beforeNodes,
          afterNodes: result.afterNodes,
          undoRemove: result.undoRemove ?? [],
          redoRemove: result.redoRemove ?? [],
          selectionBefore: [node.id],
          selectionAfter: [node.id],
        };
        return { ...s, doc: result.doc, past: [...s.past, entry].slice(-200), future: [] };
      } catch {
        return s;
      }
    });
  },

  swapComponentInstance(targetId: string) {
    set((s) => {
      const selected = s.selectedId ? s.doc.nodes[s.selectedId] : null;
      if (!selected) return s;
      const node = selected.componentOf ? selected : ancestorInstance(s.doc, selected.id);
      if (!node?.componentOf || node.type !== 'frame') return s;
      try {
        const result = applyCommand(s.doc, { type: 'swap-instance', id: node.id, targetId, makeId: newNodeId });
        if (!result.node || !result.beforeNodes || !result.afterNodes) return s;
        const entry: HistoryEntry = {
          kind: 'structure',
          beforeNodes: result.beforeNodes,
          afterNodes: result.afterNodes,
          undoRemove: result.undoRemove ?? [],
          redoRemove: result.redoRemove ?? [],
          selectionBefore: [selected.id],
          selectionAfter: [node.id],
        };
        return { ...s, doc: result.doc, selectedId: node.id, selectedIds: [node.id], past: [...s.past, entry].slice(-200), future: [] };
      } catch {
        return s;
      }
    });
  },

  renameVariantProperty(prop: string, value: string) {
    set((s) => {
      const node = s.selectedId ? s.doc.nodes[s.selectedId] : null;
      if (!node?.variantSetId || !node.isComponent || node.locked) return s;
      const key = prop.trim();
      if (!key || !value.trim()) return s;
      const nextProps = { ...(node.variantProps ?? {}), [key]: value.trim() };
      const result = applyCommand(s.doc, { type: 'patch', id: node.id, patch: { variantProps: nextProps } });
      if (!result.after) return s;
      const entry: HistoryEntry = { kind: 'patch', id: node.id, before: node, after: result.after };
      return { ...s, doc: result.doc, past: [...s.past, entry].slice(-200), future: [] };
    });
  },

  createComponentInstance() {
    set((s) => {
      const node = s.selectedId ? s.doc.nodes[s.selectedId] : null;
      if (!node?.isComponent || node.type !== 'frame') return s;
      try {
        const result = applyCommand(s.doc, {
          type: 'create-instance',
          id: node.id,
          makeId: newNodeId,
        });
        if (!result.node || !result.parentId || result.index === undefined) return s;
        const entry: HistoryEntry = {
          kind: 'add',
          node: result.node,
          parentId: result.parentId,
          index: result.index,
          subtree: result.subtree,
        };
        return { ...withSelection(s, [result.node.id]), doc: result.doc, past: [...s.past, entry].slice(-200), future: [] };
      } catch {
        return s;
      }
    });
  },

  syncComponentInstance() {
    set((s) => {
      const node = s.selectedId ? s.doc.nodes[s.selectedId] : null;
      if (!node?.componentOf || node.type !== 'frame') return s;
      try {
        const result = applyCommand(s.doc, { type: 'sync-instance', id: node.id, makeId: newNodeId });
        if (!result.node || !result.beforeNodes || !result.afterNodes) return s;
        const entry: HistoryEntry = {
          kind: 'structure',
          beforeNodes: result.beforeNodes,
          afterNodes: result.afterNodes,
          undoRemove: result.undoRemove ?? [],
          redoRemove: result.redoRemove ?? [],
          selectionBefore: [node.id],
          selectionAfter: [node.id],
        };
        return { ...s, doc: result.doc, past: [...s.past, entry].slice(-200), future: [] };
      } catch {
        return s;
      }
    });
  },

  syncComponentInstances() {
    set((s) => {
      const master = s.selectedId ? s.doc.nodes[s.selectedId] : null;
      if (!master?.isComponent || master.type !== 'frame') return s;
      const instanceIds = Object.values(s.doc.nodes)
        .filter((node) => node.componentOf === master.id && node.type === 'frame')
        .map((node) => node.id);
      if (instanceIds.length === 0) return s;
      let next = s.doc;
      const beforeNodes: Record<string, SceneNode> = {};
      const afterNodes: Record<string, SceneNode> = {};
      const undoRemove: string[] = [];
      const redoRemove: string[] = [];
      for (const id of instanceIds) {
        try {
          const result = applyCommand(next, { type: 'sync-instance', id, makeId: newNodeId });
          next = result.doc;
          Object.assign(beforeNodes, result.beforeNodes ?? {});
          Object.assign(afterNodes, result.afterNodes ?? {});
          undoRemove.push(...(result.undoRemove ?? []));
          redoRemove.push(...(result.redoRemove ?? []));
        } catch {
          // 单个实例失效不应阻断其余实例
        }
      }
      if (Object.keys(afterNodes).length === 0) return s;
      const entry: HistoryEntry = {
        kind: 'structure',
        beforeNodes,
        afterNodes,
        undoRemove,
        redoRemove,
        selectionBefore: [master.id],
        selectionAfter: [master.id],
      };
      return { ...s, doc: next, past: [...s.past, entry].slice(-200), future: [] };
    });
  },

  resetInstanceOverride() {
    set((s) => {
      const id = s.selectedId;
      const node = id ? s.doc.nodes[id] : null;
      if (!node) return s;
      const instance = ancestorInstance(s.doc, node.id);
      if (!instance) return s;
      const path = instancePath(s.doc, instance.id, node.id);
      if (!path || !instance.instanceOverrides?.[path]) return s;
      const overrides = { ...instance.instanceOverrides };
      delete overrides[path];
      const nextOverrides = Object.keys(overrides).length > 0 ? overrides : undefined;
      let doc = s.doc;
      const past = [...s.past];
      const patch = applyCommand(doc, { type: 'patch', id: instance.id, patch: { instanceOverrides: nextOverrides } });
      if (!patch.after) return s;
      doc = patch.doc;
      past.push({ kind: 'patch', id: instance.id, before: patch.before ?? instance, after: patch.after });
      const sync = applyCommand(doc, { type: 'sync-instance', id: instance.id, makeId: newNodeId });
      if (!sync.node) {
        return { ...s, doc, past: past.slice(-200), future: [] };
      }
      const rootAfter = sync.doc.nodes[instance.id] ?? sync.node;
      past.push({
        kind: 'structure',
        beforeNodes: sync.beforeNodes ?? {},
        afterNodes: sync.afterNodes ?? {},
        undoRemove: sync.undoRemove ?? [],
        redoRemove: sync.redoRemove ?? [],
        selectionBefore: [node.id],
        selectionAfter: [rootAfter.id],
      });
      return {
        ...s,
        doc: sync.doc,
        selectedId: rootAfter.id,
        selectedIds: [rootAfter.id],
        past: past.slice(-200),
        future: [],
      };
    });
  },

  detachComponentInstance() {
    set((s) => {
      const node = s.selectedId ? s.doc.nodes[s.selectedId] : null;
      if (!node?.componentOf || node.locked) return s;
      const result = applyCommand(s.doc, { type: 'patch', id: node.id, patch: { componentOf: undefined, instanceOverrides: undefined } });
      if (!result.after) return s;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'patch', id: node.id, before: node, after: result.after } as HistoryEntry].slice(-200),
        future: [],
      };
    });
  },

  /** 清空所选实例的全部覆盖并重新按主组件生成（Figma 的 Reset all overrides）。 */
  resetAllOverrides() {
    set((s) => {
      const ids = topLevelSelection(s.doc, s.selectedIds);
      const instances = ids
        .map((id) => s.doc.nodes[id])
        .filter((node): node is SceneNode => Boolean(node?.componentOf && !node.locked && node.instanceOverrides && Object.keys(node.instanceOverrides).length > 0));
      if (instances.length === 0) return s;
      const beforeDoc = s.doc;
      let doc = s.doc;
      for (const instance of instances) {
        const patch = applyCommand(doc, { type: 'patch', id: instance.id, patch: { instanceOverrides: undefined } });
        if (!patch.after) continue;
        doc = patch.doc;
        const sync = applyCommand(doc, { type: 'sync-instance', id: instance.id, makeId: newNodeId });
        if (!sync.node) continue;
        doc = sync.doc;
      }
      if (doc === beforeDoc) return s;
      // 整批覆盖清理算一次操作：一步撤销回到改之前，而不要拆成每层两条历史。
      return {
        ...s,
        doc,
        past: [...s.past, { kind: 'doc', beforeDoc, afterDoc: doc } as HistoryEntry].slice(-200),
        future: [],
      };
    });
  },

  /** 把选区里等于 from 的颜色统一改成 to（填充 / 渐变 stop / 描边），返回改动的图层数。 */
  replaceSelectionColor(from: string, to: string): number {
    let changed = 0;
    set((s) => {
      const ids = topLevelSelection(s.doc, s.selectedIds);
      if (ids.length === 0) return s;
      const patches = replaceColorInSubtree(s.doc, ids, from, to);
      if (patches.length === 0) return s;
      const items = patchItems(s.doc, patches.map((item) => ({
        id: item.id,
        patch: { fills: item.node.fills, strokes: item.node.strokes },
      })));
      if (!items.items.length) return s;
      changed = items.items.length;
      const nextDoc = liveSyncMasters(items.doc, items.items.map((item) => item.id));
      const synced = nextDoc !== items.doc;
      return {
        ...s,
        doc: nextDoc,
        past: [...s.past, (synced ? { kind: 'doc', beforeDoc: s.doc, afterDoc: nextDoc } : { kind: 'batch', items: items.items }) as HistoryEntry].slice(-200),
        future: [],
      };
    });
    return changed;
  },

  /** 当前页或所选子树里的文本查找。 */
  findText(find: string, caseSensitive = false, inSelection = false) {
    const ids = inSelection && state.selectedIds.length > 0
      ? state.selectedIds
      : [state.doc.pages.find((page) => page.id === state.pageId)?.rootId ?? state.doc.pages[0]?.rootId ?? ''];
    return findTextInDoc(state.doc, ids.filter(Boolean), find, caseSensitive);
  },

  /** 批量替换文本；limit 为 0 时全部替换，返回替换的处数。 */
  replaceText(find: string, replacement: string, caseSensitive = false, inSelection = false, limit = 0): number {
    let replaced = 0;
    set((s) => {
      const scope = inSelection && s.selectedIds.length > 0
        ? s.selectedIds
        : [s.doc.pages.find((page) => page.id === s.pageId)?.rootId ?? s.doc.pages[0]?.rootId ?? ''];
      const patches = replaceTextInDoc(s.doc, scope.filter(Boolean), find, replacement, caseSensitive, limit);
      if (patches.length === 0) return s;
      replaced = patches.reduce((sum, item) => {
        const before = s.doc.nodes[item.id]?.text ?? '';
        const after = item.node.text ?? '';
        return sum + Math.max(0, countOccurrences(before, find, caseSensitive) - countOccurrences(after, find, caseSensitive));
      }, 0);
      const items = patchItems(s.doc, patches.map((item) => ({ id: item.id, patch: { text: item.node.text } })));
      if (!items.items.length) return s;
      const nextDoc = liveSyncMasters(items.doc, items.items.map((item) => item.id));
      const synced = nextDoc !== items.doc;
      return {
        ...s,
        doc: nextDoc,
        past: [...s.past, (synced ? { kind: 'doc', beforeDoc: s.doc, afterDoc: nextDoc } : { kind: 'batch', items: items.items }) as HistoryEntry].slice(-200),
        future: [],
      };
    });
    return replaced;
  },

  /** 选区的颜色统计，供右栏「选区颜色」面板使用。 */
  selectionColors() {
    return collectSelectionColors(state.doc, state.selectedIds);
  },

  /** 某颜色影响多少层，供面板副标题使用。 */
  selectionColorLayerCount(color: string) {
    return countLayersWithColor(state.doc, state.selectedIds, color);
  },

  selectComponentMaster() {
    const node = state.selectedId ? state.doc.nodes[state.selectedId] : null;
    const master = node?.componentOf ? state.doc.nodes[node.componentOf] : null;
    if (master) editor.select(master.id);
  },

  fitText(id: string, mode: 'width' | 'height' | 'both') {
    set((s) => {
      const node = s.doc.nodes[id];
      if (!node || node.type !== 'text' || node.locked) return s;
      const size = measureTextBox(node);
      const patch =
        mode === 'width'
          ? { w: size.w, textAutoResize: 'width' as const }
          : mode === 'height'
            ? { h: measureWrappedHeight(node), textAutoResize: 'height' as const }
            : { w: size.w, h: size.h, textAutoResize: 'fixed' as const };
      const result = applyCommand(s.doc, { type: 'patch', id, patch });
      if (!result.after) return s;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'patch', id, before: node, after: result.after } as HistoryEntry].slice(-200),
        future: [],
      };
    });
  },

  setPrototypeTarget(id: string, targetId: string) {
    set((s) => {
      const node = s.doc.nodes[id];
      const target = targetId ? s.doc.nodes[targetId] : null;
      if (!node || node.locked) return s;
      if (targetId && (!target || (target.type !== 'frame' && node.prototype?.action !== 'scroll-to'))) return s;
      const previous = node.prototype;
      const patch = {
        prototype: targetId
          ? {
              ...(previous ?? {}),
              targetId,
              trigger: previous?.trigger ?? 'click',
            }
          : undefined,
      };
      const result = applyCommand(s.doc, { type: 'patch', id, patch });
      if (!result.after) return s;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'patch', id, before: node, after: result.after } as HistoryEntry].slice(-200),
        future: [],
      };
    });
  },

  setPrototypeOption(id: string, patch: Partial<Omit<PrototypeLink, 'targetId'>>) {
    set((s) => {
      const node = s.doc.nodes[id];
      if (!node?.prototype || node.locked) return s;
      const next = { ...node.prototype, ...patch };
      const result = applyCommand(s.doc, { type: 'patch', id, patch: { prototype: next } });
      if (!result.after) return s;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'patch', id, before: node, after: result.after } as HistoryEntry].slice(-200),
        future: [],
      };
    });
  },

  /** 把文档里某个字体族整体换成另一个（字体浏览器的“替换缺失字体”）。 */
  replaceFontFamily(from: string, to: string | null) {
    set((s) => {
      const plan = planFontReplace(s.doc, from, to);
      if (plan.ids.length === 0) return s;
      const result = patchItems(
        s.doc,
        plan.patches.map((patch) => ({ id: patch.id, patch: { fontFamily: patch.fontFamily } })),
      );
      if (!result.items.length) return s;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'batch', items: result.items } as HistoryEntry].slice(-200),
        future: [],
      };
    });
  },

  /** 按比例缩放选区（Scale 工具）：位置、尺寸、文字、描边、圆角、效果与自动布局一起缩。 */
  scaleSelection(factor: number, anchor?: { x: number; y: number }) {
    set((s) => {
      if (!s.selectedIds.length || !Number.isFinite(factor) || factor <= 0) return s;
      const bounds = selectionBounds(s.doc, s.selectedIds);
      if (!bounds) return s;
      const beforeDoc = s.doc;
      const patches = scaleSelectionPatches(s.doc, s.selectedIds, factor, anchor ?? { x: bounds.x, y: bounds.y });
      if (!patches.length) return s;
      const result = patchItems(s.doc, patches);
      if (!result.items.length) return s;
      const nextDoc = liveSyncMasters(result.doc, result.items.map((item) => item.id));
      const synced = nextDoc !== result.doc;
      return {
        ...s,
        doc: nextDoc,
        past: [
          ...s.past,
          synced
            ? ({ kind: 'doc', beforeDoc, afterDoc: nextDoc } as HistoryEntry)
            : ({ kind: 'batch', items: result.items } as HistoryEntry),
        ].slice(-200),
        future: [],
      };
    });
  },

  /** 吸管取色：把画布上采到的颜色套到选中层；文字改字色，其余优先改已有纯色填充，没有填充则改描边或补一层。 */
  applySampledColor(color: string) {
    set((s) => {
      if (!s.selectedIds.length || !/^#[0-9a-fA-F]{6}$/.test(color)) return s;
      const patches: Array<{ id: string; patch: NodePatch }> = [];
      for (const id of topLevelSelection(s.doc, s.selectedIds)) {
        const node = s.doc.nodes[id];
        if (!node || node.type === 'page' || node.locked) continue;
        const fills = node.fills ?? [];
        const solid = fills.findIndex((paint) => paint.type === 'solid');
        if (solid >= 0) {
          patches.push({
            id,
            patch: { fills: fills.map((paint, index) => (index === solid && paint.type === 'solid' ? { ...paint, color } : paint)) },
          });
          continue;
        }
        if (node.strokes?.length) {
          patches.push({ id, patch: { strokes: node.strokes.map((stroke) => ({ ...stroke, color })) } });
          continue;
        }
        const solidFill: Paint = { type: 'solid', color, opacity: 1 };
        patches.push({ id, patch: { fills: [solidFill, ...fills] } });
      }
      if (!patches.length) return s;
      const beforeDoc = s.doc;
      const result = patchItems(s.doc, patches);
      if (!result.items.length) return s;
      const nextDoc = liveSyncMasters(result.doc, result.items.map((item) => item.id));
      const synced = nextDoc !== result.doc;
      return {
        ...s,
        doc: nextDoc,
        past: [
          ...s.past,
          synced
            ? ({ kind: 'doc', beforeDoc, afterDoc: nextDoc } as HistoryEntry)
            : ({ kind: 'batch', items: result.items } as HistoryEntry),
        ].slice(-200),
        future: [],
      };
    });
  },

  /** 勾选/取消顶层画板的流程起点；取消时连同描述一起清掉。 */
  setFlowStart(id: string, enabled: boolean, description?: string) {
    set((s) => {
      const node = s.doc.nodes[id];
      if (!node || node.type !== 'frame' || node.locked) return s;
      const parent = node.parentId ? s.doc.nodes[node.parentId] : undefined;
      if (!parent || parent.type !== 'page') return s;
      const patch = enabled
        ? { flowStart: true, flowDescription: description?.trim() ? description.trim() : undefined }
        : { flowStart: undefined, flowDescription: undefined };
      const result = applyCommand(s.doc, { type: 'patch', id, patch });
      if (!result.after) return s;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'patch', id, before: node, after: result.after } as HistoryEntry].slice(-200),
        future: [],
      };
    });
  },

  setPrototypeAction(id: string, action: PrototypeLink['action']) {
    set((s) => {
      const node = s.doc.nodes[id];
      if (!node || node.locked) return s;
      const next: PrototypeLink = { ...(node.prototype ?? { targetId: '' }), action };
      if (action === 'close-overlay' || action === 'back' || action === 'set-variable' || action === 'set-variable-mode') next.targetId = node.prototype?.targetId ?? '';
      const result = applyCommand(s.doc, { type: 'patch', id, patch: { prototype: next } });
      if (!result.after) return s;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'patch', id, before: node, after: result.after } as HistoryEntry].slice(-200),
        future: [],
      };
    });
  },

  setPrototypeVariable(id: string, variableId: string, variableValue?: string | number | boolean) {
    set((s) => {
      const node = s.doc.nodes[id];
      if (!node || node.locked) return s;
      const previous = node.prototype ?? { targetId: '' };
      const next: PrototypeLink = {
        ...previous,
        action: 'set-variable',
        variableId: variableId || undefined,
        variableValue,
      };
      const result = applyCommand(s.doc, { type: 'patch', id, patch: { prototype: next } });
      if (!result.after) return s;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'patch', id, before: node, after: result.after } as HistoryEntry].slice(-200),
        future: [],
      };
    });
  },

  setPrototypeVariableMode(id: string, collectionId: string, modeId: string) {
    set((s) => {
      const node = s.doc.nodes[id];
      if (!node || node.locked) return s;
      const previous = node.prototype ?? { targetId: '' };
      const next: PrototypeLink = {
        ...previous,
        action: 'set-variable-mode',
        variableCollectionId: collectionId || undefined,
        variableModeId: modeId || undefined,
      };
      const result = applyCommand(s.doc, { type: 'patch', id, patch: { prototype: next } });
      if (!result.after) return s;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'patch', id, before: node, after: result.after } as HistoryEntry].slice(-200),
        future: [],
      };
    });
  },

  setOverlaySettings(id: string, patch: Partial<OverlaySettings>) {
    set((s) => {
      const node = s.doc.nodes[id];
      if (!node || node.type !== 'frame' || node.locked) return s;
      const next: OverlaySettings = { ...(node.overlay ?? defaultOverlaySettings()), ...patch };
      const result = applyCommand(s.doc, { type: 'patch', id, patch: { overlay: next } });
      if (!result.after) return s;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'patch', id, before: node, after: result.after } as HistoryEntry].slice(-200),
        future: [],
      };
    });
  },

  openPrototype(startId?: string, mode: PrototypeMode = 'present') {
    const current = state;
    const page = current.doc.pages.find((item) => item.id === current.pageId) ?? current.doc.pages[0];
    const explicit = startId ? current.doc.nodes[startId] : null;
    const start = explicit?.type === 'frame' ? explicit : prototypeStart(current.doc, page, current.selectedId);
    if (!start || start.type !== 'frame') return;
    set((s) => ({ ...s, prototypeStartId: start.id, prototypeMode: mode }));
  },

  closePrototype() {
    set((s) => ({ ...s, prototypeStartId: null, prototypeMode: null }));
  },

  moveLayoutOrder(direction: -1 | 1) {
    set((s) => {
      const node = s.selectedId ? s.doc.nodes[s.selectedId] : null;
      const parent = node?.parentId ? s.doc.nodes[node.parentId] : null;
      if (!node || !parent?.layout) return s;
      const index = parent.children.indexOf(node.id);
      if (index < 0) return s;
      const target = index + direction;
      if (target < 0 || target >= parent.children.length) return s;
      const result = applyCommand(s.doc, { type: 'reorder', id: node.id, toIndex: target });
      if (!result.beforeNodes || !result.afterNodes) return s;
      const entry: HistoryEntry = {
        kind: 'structure',
        beforeNodes: result.beforeNodes,
        afterNodes: result.afterNodes,
        undoRemove: [],
        redoRemove: [],
        selectionBefore: [node.id],
        selectionAfter: [node.id],
      };
      return { ...s, doc: result.doc, past: [...s.past, entry].slice(-200), future: [] };
    });
  },

  /** 画布拖拽自动布局子层时静默重排；松手后由 endLayoutReorder 合并成一步撤销。 */
  reorderLayoutChild(id: string, toIndex: number) {
    set((s) => {
      const node = s.doc.nodes[id];
      const parent = node?.parentId ? s.doc.nodes[node.parentId] : null;
      if (!node || !parent?.layout) return s;
      const index = parent.children.indexOf(id);
      if (index < 0) return s;
      const target = Math.max(0, Math.min(Math.round(toIndex), parent.children.length - 1));
      if (target === index) return s;
      try {
        const result = applyCommand(s.doc, { type: 'reorder', id, toIndex: target });
        return result.doc === s.doc ? s : { ...s, doc: result.doc };
      } catch {
        return s;
      }
    });
  },

  beginLayoutReorder(id: string) {
    layoutReorderStart = { docBefore: state.doc, id };
  },

  endLayoutReorder() {
    const start = layoutReorderStart;
    layoutReorderStart = null;
    if (!start || start.docBefore === state.doc) return;
    const beforeNodes: Record<string, SceneNode> = {};
    const afterNodes: Record<string, SceneNode> = {};
    const ids = new Set([...Object.keys(start.docBefore.nodes), ...Object.keys(state.doc.nodes)]);
    for (const id of ids) {
      const before = start.docBefore.nodes[id];
      const after = state.doc.nodes[id];
      if (!before || !after) continue;
      if (JSON.stringify(before) !== JSON.stringify(after)) {
        beforeNodes[id] = before;
        afterNodes[id] = after;
      }
    }
    if (Object.keys(beforeNodes).length === 0) return;
    set((s) => ({
      ...s,
      past: [
        ...s.past,
        {
          kind: 'structure',
          beforeNodes,
          afterNodes,
          undoRemove: [],
          redoRemove: [],
          selectionBefore: [start.id],
          selectionAfter: [start.id],
        } as HistoryEntry,
      ].slice(-200),
      future: [],
    }));
  },

  /** 图层树拖拽换父级；世界位置保持不变，整棵子树跟着移动。 */
  reparentNode(id: string, parentId: string, toIndex: number) {
    set((s) => {
      try {
        const result = applyCommand(s.doc, { type: 'reparent', id, parentId, toIndex });
        if (!result.beforeNodes || !result.afterNodes || Object.keys(result.beforeNodes).length === 0) return s;
        const entry: HistoryEntry = {
          kind: 'structure',
          beforeNodes: result.beforeNodes,
          afterNodes: result.afterNodes,
          undoRemove: [],
          redoRemove: [],
          selectionBefore: s.selectedIds,
          selectionAfter: s.selectedIds,
        };
        return { ...s, doc: result.doc, past: [...s.past, entry].slice(-200), future: [] };
      } catch {
        return s;
      }
    });
  },

  /** 把图层拖到另一页的根层：保持屏幕绝对位置，不因换父级跳位。 */
  moveNodeToPage(id: string, pageId: string) {
    set((s) => {
      const node = s.doc.nodes[id];
      const page = s.doc.pages.find((item) => item.id === pageId);
      const root = page ? s.doc.nodes[page.rootId] : null;
      if (!node || !page || !root || node.type === 'page' || node.id === root.id) return s;
      if (node.parentId === root.id) return s;
      try {
        const absolute = absoluteRect(s.doc, id);
        const result = applyCommand(s.doc, {
          type: 'reparent',
          id,
          parentId: root.id,
          toIndex: root.children.length,
        });
        if (!result.beforeNodes || !result.afterNodes || Object.keys(result.beforeNodes).length === 0) return s;
        const moved = result.doc.nodes[id];
        if (moved) {
          const dx = Math.round(absolute.x - (root.x ?? 0) - moved.x);
          const dy = Math.round(absolute.y - (root.y ?? 0) - moved.y);
          if (dx !== 0 || dy !== 0) {
            result.afterNodes[id] = { ...moved, x: moved.x + dx, y: moved.y + dy };
            result.doc = { ...result.doc, nodes: { ...result.doc.nodes, [id]: { ...moved, x: moved.x + dx, y: moved.y + dy } } };
          }
        }
        const entry: HistoryEntry = {
          kind: 'structure',
          beforeNodes: result.beforeNodes,
          afterNodes: result.afterNodes,
          undoRemove: [],
          redoRemove: [],
          selectionBefore: s.selectedIds,
          selectionAfter: s.selectedIds,
        };
        return { ...s, doc: result.doc, past: [...s.past, entry].slice(-200), future: [] };
      } catch {
        return s;
      }
    });
  },

  /** 上移/下移一层；同级多选保持相对顺序，整批只进一条撤销。 */
  moveSelectedLayer(direction: -1 | 1) {
    set((s) => {
      const ids = topLevelSelection(s.doc, s.selectedIds).filter((id) => {
        const node = s.doc.nodes[id];
        return Boolean(node && !node.locked && node.parentId && s.doc.nodes[node.parentId]);
      });
      if (ids.length === 0) return s;
      const groups = new Map<string, string[]>();
      for (const id of ids) {
        const parentId = s.doc.nodes[id]?.parentId;
        if (!parentId) continue;
        const list = groups.get(parentId) ?? [];
        list.push(id);
        groups.set(parentId, list);
      }
      let next = s.doc;
      const beforeNodes: Record<string, SceneNode> = {};
      const afterNodes: Record<string, SceneNode> = {};
      let changed = false;
      for (const [parentId, group] of groups) {
        const parent = next.nodes[parentId];
        if (!parent) continue;
        const ordered = [...group].sort((a, b) => parent.children.indexOf(a) - parent.children.indexOf(b));
        if (direction === 1) ordered.reverse();
        for (const id of ordered) {
          const currentParent = next.nodes[parentId];
          if (!currentParent) continue;
          const index = currentParent.children.indexOf(id);
          const target = index + direction;
          if (index < 0 || target < 0 || target >= currentParent.children.length) continue;
          const result = applyCommand(next, { type: 'reorder', id, toIndex: target });
          if (!result.beforeNodes || !result.afterNodes || Object.keys(result.beforeNodes).length === 0) continue;
          for (const [key, node] of Object.entries(result.beforeNodes)) {
            if (!(key in beforeNodes)) beforeNodes[key] = node;
          }
          for (const [key, node] of Object.entries(result.afterNodes)) afterNodes[key] = node;
          next = result.doc;
          changed = true;
        }
      }
      if (!changed) return s;
      const entry: HistoryEntry = {
        kind: 'structure',
        beforeNodes,
        afterNodes,
        undoRemove: [],
        redoRemove: [],
        selectionBefore: s.selectedIds,
        selectionAfter: s.selectedIds,
      };
      return { ...s, doc: next, past: [...s.past, entry].slice(-200), future: [] };
    });
  },

  /** 置顶 / 置底；同级多选保持原有相对顺序，整批只进一条撤销。 */
  moveSelectedToEdge(edge: 'front' | 'back') {
    set((s) => {
      const ids = topLevelSelection(s.doc, s.selectedIds);
      if (ids.length === 0) return s;
      const groups = new Map<string, string[]>();
      for (const id of ids) {
        const parent = s.doc.nodes[s.doc.nodes[id]?.parentId ?? ''];
        if (!parent) continue;
        const list = groups.get(parent.id) ?? [];
        list.push(id);
        groups.set(parent.id, list);
      }
      if (groups.size === 0) return s;
      let next = s.doc;
      const beforeNodes: Record<string, SceneNode> = {};
      const afterNodes: Record<string, SceneNode> = {};
      let changed = false;
      for (const [parentId, group] of groups) {
        const parent = next.nodes[parentId];
        if (!parent) continue;
        const ordered = [...group].sort((a, b) => parent.children.indexOf(a) - parent.children.indexOf(b));
        if (edge === 'back') ordered.reverse();
        for (const id of ordered) {
          const currentParent = next.nodes[parentId];
          if (!currentParent) continue;
          const target = edge === 'front' ? currentParent.children.length - 1 : 0;
          const result = applyCommand(next, { type: 'reorder', id, toIndex: target });
          if (!result.beforeNodes || !result.afterNodes || Object.keys(result.beforeNodes).length === 0) continue;
          for (const [key, node] of Object.entries(result.beforeNodes)) {
            if (!(key in beforeNodes)) beforeNodes[key] = node;
          }
          for (const [key, node] of Object.entries(result.afterNodes)) afterNodes[key] = node;
          next = result.doc;
          changed = true;
        }
      }
      if (!changed) return s;
      const entry: HistoryEntry = {
        kind: 'structure',
        beforeNodes,
        afterNodes,
        undoRemove: [],
        redoRemove: [],
        selectionBefore: s.selectedIds,
        selectionAfter: s.selectedIds,
      };
      return { ...s, doc: next, past: [...s.past, entry].slice(-200), future: [] };
    });
  },

  /** 箭头微调步长（右键菜单「微调步长…」）。 */
  getNudges(): { small: number; big: number } {
    return { small: nudgeSmall, big: nudgeBig };
  },

  setNudges(small: number, big: number): boolean {
    const clamp = (value: number, fallback: number) => {
      const n = Math.round(Number(value));
      return Number.isFinite(n) && n > 0 ? Math.min(9999, n) : fallback;
    };
    nudgeSmall = clamp(small, 1);
    nudgeBig = clamp(big, 10);
    try {
      localStorage.setItem('groma:nudge-small', String(nudgeSmall));
      localStorage.setItem('groma:nudge-big', String(nudgeBig));
    } catch {
      // 存不了就只在本次会话生效。
    }
    return true;
  },

  nudgeSelected(dx: number, dy: number) {
    set((s) => {
      const ids = topLevelSelection(s.doc, s.selectedIds).filter((id) => !isAutoLayoutChild(s.doc, id));
      const patches = ids.map((id) => {
        const node = s.doc.nodes[id];
        return { id, patch: { x: (node?.x ?? 0) + dx, y: (node?.y ?? 0) + dy } };
      });
      const result = patchItems(s.doc, patches);
      if (result.items.length === 0) return s;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'batch', items: result.items } as HistoryEntry].slice(-200),
        future: [],
      };
    });
  },

  /** 水平/垂直翻转：改的是图层自身镜像标记，位置与尺寸不变，可与旋转叠加。 */
  flipSelected(axis: 'x' | 'y'): boolean {
    let changed = false;
    set((s) => {
      const ids = topLevelSelection(s.doc, s.selectedIds).filter((id) => s.doc.nodes[id]?.type !== 'page');
      if (ids.length === 0) return s;
      const patches = ids.map((id) => {
        const node = s.doc.nodes[id];
        return axis === 'x' ? { id, patch: { flipX: !node?.flipX } } : { id, patch: { flipY: !node?.flipY } };
      });
      const result = patchItems(s.doc, patches);
      if (result.items.length === 0) return s;
      changed = true;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'batch', items: result.items } as HistoryEntry].slice(-200),
        future: [],
      };
    });
    return changed;
  },

  /** 批量改名：模板里的 `{name}` `{n}` `{N}` 见 core/rename；`match` 是可选正则筛选。 */
  renameSelectedLayers(template: string, start = 1, match = ''): boolean {
    let changed = false;
    set((s) => {
      const ids = topLevelSelection(s.doc, s.selectedIds)
        .filter((id) => s.doc.nodes[id]?.type !== 'page')
        .filter((id) => matchLayerName(s.doc.nodes[id]?.name ?? '', match));
      if (ids.length === 0) return s;
      const names = buildLayerNames(
        ids.map((id) => s.doc.nodes[id]?.name ?? ''),
        template,
        start,
      );
      if (!names) return s;
      const result = patchItems(
        s.doc,
        ids.map((id, index) => ({ id, patch: { name: names[index] } })),
      );
      if (result.items.length === 0) return s;
      changed = true;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'batch', items: result.items } as HistoryEntry].slice(-200),
        future: [],
      };
    });
    return changed;
  },

  /** 复制外观（填充/描边/效果/圆角），粘贴到其它选中层。 */
  /** 把选中文本图层的内容按图层顺序拼成纯文本。 */
  selectedTextContent(): string {
    const s = getState();
    return topLevelSelection(s.doc, s.selectedIds)
      .map((id) => s.doc.nodes[id])
      .filter((node): node is SceneNode => Boolean(node && node.type === 'text'))
      .map((node) => node.text ?? '')
      .filter((text) => text.length > 0)
      .join('\n');
  },

  copyStyle(): boolean {
    const s = getState();
    const ids = topLevelSelection(s.doc, s.selectedIds).filter((id) => s.doc.nodes[id]?.type !== 'page');
    const style = pickStyle(ids.length ? s.doc.nodes[ids[0]] : null);
    if (!style) return false;
    styleClipboard = style;
    return true;
  },

  pasteStyle(): boolean {
    if (!styleClipboard) return false;
    const style = styleClipboard;
    let changed = false;
    set((s) => {
      const ids = topLevelSelection(s.doc, s.selectedIds).filter((id) => s.doc.nodes[id]?.type !== 'page');
      if (ids.length === 0) return s;
      const result = patchItems(
        s.doc,
        ids.map((id) => ({ id, patch: { ...style } })),
      );
      if (result.items.length === 0) return s;
      changed = true;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'batch', items: result.items } as HistoryEntry].slice(-200),
        future: [],
      };
    });
    return changed;
  },

  /** 单个属性复制：只搬右栏聚焦的那一条（例如整栈填充），不影响其它外观。 */
  copyProperty(key: StyleKey): boolean {
    const s = getState();
    const ids = topLevelSelection(s.doc, s.selectedIds).filter((id) => s.doc.nodes[id]?.type !== 'page');
    const node = ids.length ? s.doc.nodes[ids[0]] : null;
    if (!node) return false;
    const value = node[key];
    if (value === undefined) return false;
    propertyClipboard = { key, value: structuredClone(value) as unknown };
    return true;
  },

  pasteProperty(): boolean {
    if (!propertyClipboard) return false;
    const { key, value } = propertyClipboard;
    let changed = false;
    set((s) => {
      const ids = topLevelSelection(s.doc, s.selectedIds).filter((id) => s.doc.nodes[id]?.type !== 'page');
      if (ids.length === 0) return s;
      const result = patchItems(
        s.doc,
        ids.map((id) => ({ id, patch: { [key]: value } as NodePatch })),
      );
      if (result.items.length === 0) return s;
      changed = true;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'batch', items: result.items } as HistoryEntry].slice(-200),
        future: [],
      };
    });
    return changed;
  },

  /** 单层改名（画板名就地改、图层名等）。 */
  renameNode(id: string, name: string): boolean {
    const trimmed = name.trim();
    if (!trimmed) return false;
    let changed = false;
    set((s) => {
      const node = s.doc.nodes[id];
      if (!node || node.name === trimmed) return s;
      const result = patchItems(s.doc, [{ id, patch: { name: trimmed } }]);
      if (result.items.length === 0) return s;
      changed = true;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'batch', items: result.items } as HistoryEntry].slice(-200),
        future: [],
      };
    });
    return changed;
  },

  setAnnotation(id: string, annotation: string): boolean {
    let changed = false;
    set((s) => {
      const node = s.doc.nodes[id];
      if (!node || node.locked) return s;
      const next = annotation.trim().slice(0, 2000);
      if ((node.annotation ?? '') === next) return s;
      const result = applyCommand(s.doc, { type: 'patch', id, patch: { annotation: next || undefined } });
      if (!result.after) return s;
      changed = true;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'patch', id, before: node, after: result.after } as HistoryEntry].slice(-200),
        future: [],
      };
    });
    return changed;
  },

  alignSelection(mode: AlignMode) {
    set((s) => {
      const top = topLevelSelection(s.doc, s.selectedIds);
      const deltas = top.length === 1 ? alignToParentDeltas(s.doc, top[0], mode) : alignDeltas(s.doc, s.selectedIds, mode);
      if (deltas.length === 0) return s;
      const result = patchItems(
        s.doc,
        deltas.map(({ id, dx, dy }) => {
          const node = s.doc.nodes[id];
          return { id, patch: { x: (node?.x ?? 0) + dx, y: (node?.y ?? 0) + dy } };
        }),
      );
      if (result.items.length === 0) return s;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'batch', items: result.items } as HistoryEntry].slice(-200),
        future: [],
      };
    });
  },

  /** 多选时相对共同父画板对齐，而不是相对选区外接框。 */
  alignSelectionToFrame(mode: AlignMode) {
    set((s) => {
      const top = topLevelSelection(s.doc, s.selectedIds);
      if (top.length < 2) return s;
      const parentId = s.doc.nodes[top[0]]?.parentId;
      if (!parentId || s.doc.nodes[parentId]?.type === 'page') return s;
      if (!top.every((id) => s.doc.nodes[id]?.parentId === parentId)) return s;
      const area = absoluteRect(s.doc, parentId);
      const deltas = alignToAreaDeltas(s.doc, s.selectedIds, area, mode);
      if (deltas.length === 0) return s;
      const result = patchItems(
        s.doc,
        deltas.map(({ id, dx, dy }) => {
          const node = s.doc.nodes[id];
          return { id, patch: { x: (node?.x ?? 0) + dx, y: (node?.y ?? 0) + dy } };
        }),
      );
      if (result.items.length === 0) return s;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'batch', items: result.items } as HistoryEntry].slice(-200),
        future: [],
      };
    });
  },

  distributeSelection(mode: DistributeMode) {
    set((s) => {
      const deltas = distributeDeltas(s.doc, s.selectedIds, mode);
      if (deltas.length === 0) return s;
      const result = patchItems(
        s.doc,
        deltas.map(({ id, dx, dy }) => {
          const node = s.doc.nodes[id];
          return { id, patch: { x: (node?.x ?? 0) + dx, y: (node?.y ?? 0) + dy } };
        }),
      );
      if (result.items.length === 0) return s;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'batch', items: result.items } as HistoryEntry].slice(-200),
        future: [],
      };
    });
  },

  distributeSelectionGap(mode: DistributeMode, gap: number) {
    set((s) => {
      const deltas = distributeGapDeltas(s.doc, s.selectedIds, mode, gap);
      if (deltas.length === 0) return s;
      const result = patchItems(
        s.doc,
        deltas.map(({ id, dx, dy }) => {
          const node = s.doc.nodes[id];
          return { id, patch: { x: (node?.x ?? 0) + dx, y: (node?.y ?? 0) + dy } };
        }),
      );
      if (result.items.length === 0) return s;
      return {
        ...s,
        doc: result.doc,
        past: [...s.past, { kind: 'batch', items: result.items } as HistoryEntry].slice(-200),
        future: [],
      };
    });
  },

  booleanSelected(op: BooleanOp): boolean {
    return editor.booleanGroupSelected(op);
  },

  booleanGroupSelected(op: BooleanOp): boolean {
    let changed = false;
    set((s) => {
      try {
        const result = applyCommand(s.doc, {
          type: 'boolean',
          ids: s.selectedIds,
          op,
          makeId: newNodeId,
        });
        if (!result.node || !result.beforeNodes || !result.afterNodes) return s;
        const entry: HistoryEntry = {
          kind: 'structure',
          beforeNodes: result.beforeNodes,
          afterNodes: result.afterNodes,
          undoRemove: [result.node.id],
          redoRemove: [],
          selectionBefore: s.selectedIds,
          selectionAfter: [result.node.id],
        };
        changed = true;
        return {
          ...withSelection(s, [result.node.id]),
          doc: result.doc,
          past: [...s.past, entry].slice(-200),
          future: [],
        };
      } catch {
        return s;
      }
    });
    return changed;
  },

  setBooleanOp(op: BooleanOp): boolean {
    const current = getState();
    const node = current.selectedIds.length === 1 ? current.doc.nodes[current.selectedIds[0]] : undefined;
    if (!node || node.type !== 'boolean' || node.booleanOp === op) return false;
    editor.applyPatch(node.id, { booleanOp: op });
    return true;
  },

  vectorSelected(action: VectorAction): boolean {
    if (action === 'union' || action === 'subtract' || action === 'intersect' || action === 'exclude') {
      return editor.booleanGroupSelected(action);
    }
    let changed = false;
    set((s) => {
      const build = vectorActionBuild(s.doc, s.selectedIds, action, () => newNodeId('path'));
      if ('error' in build) return s;
      const nodes = { ...s.doc.nodes };
      const beforeNodes: Record<string, SceneNode> = {};
      const afterNodes: Record<string, SceneNode> = {};
      const parentIds = new Set<string>();
      const removeIds = new Set(build.removeSourceIds);
      for (const removedId of [...removeIds]) {
        const removed = s.doc.nodes[removedId];
        if (removed?.type === 'boolean') {
          for (const descendantId of Object.keys(collectSubtree(s.doc, removedId))) removeIds.add(descendantId);
        }
      }
      for (const sourceId of build.sourceIds) {
        const source = s.doc.nodes[sourceId];
        if (!source?.parentId) return s;
        beforeNodes[sourceId] = source;
        parentIds.add(source.parentId);
      }
      for (const removedId of removeIds) {
        const removed = s.doc.nodes[removedId];
        if (removed) beforeNodes[removedId] = removed;
      }
      for (const parentId of parentIds) {
        const parent = s.doc.nodes[parentId];
        if (!parent) return s;
        beforeNodes[parentId] = parent;
      }
      for (const sourceId of removeIds) delete nodes[sourceId];
      for (const [sourceId, patched] of Object.entries(build.sourcePatches)) {
        nodes[sourceId] = patched;
        afterNodes[sourceId] = patched;
      }
      for (const parentId of parentIds) {
        const parent = s.doc.nodes[parentId];
        const children = parent.children.filter((childId) => !removeIds.has(childId));
        const firstIndex = parent.children.indexOf(build.sourceIds[0]);
        const insertIndex = build.replaceSources
          ? children.filter((childId) => parent.children.indexOf(childId) < firstIndex).length
          : children.filter((childId) => {
              const index = parent.children.indexOf(childId);
              return index >= 0 && index <= Math.max(...build.sourceIds.map((id) => parent.children.indexOf(id)));
            }).length;
        children.splice(insertIndex, 0, ...build.nodes.map((node) => node.id));
        nodes[parentId] = { ...parent, children };
        afterNodes[parentId] = nodes[parentId];
      }
      for (const node of build.nodes) {
        nodes[node.id] = node;
        afterNodes[node.id] = node;
      }
      const entry: HistoryEntry = {
        kind: 'structure',
        beforeNodes,
        afterNodes,
        undoRemove: build.nodes.map((node) => node.id),
        redoRemove: [...removeIds],
        selectionBefore: s.selectedIds,
        selectionAfter: build.nodes.map((node) => node.id),
      };
      changed = true;
      return {
        ...withSelection(s, build.nodes.map((node) => node.id)),
        doc: { ...s.doc, nodes },
        past: [...s.past, entry].slice(-200),
        future: [],
      };
    });
    return changed;
  },

  groupSelected() {
    set((s) => {
      if (s.selectedIds.length < 2) return s;
      try {
        const result = applyCommand(s.doc, {
          type: 'group',
          ids: s.selectedIds,
          makeId: newNodeId,
        });
        if (!result.node || !result.beforeNodes || !result.afterNodes) return s;
        const entry: HistoryEntry = {
          kind: 'structure',
          beforeNodes: result.beforeNodes,
          afterNodes: result.afterNodes,
          undoRemove: result.undoRemove ?? [],
          redoRemove: result.redoRemove ?? [],
          selectionBefore: s.selectedIds,
          selectionAfter: [result.node.id],
        };
        return { ...withSelection(s, [result.node.id]), doc: result.doc, past: [...s.past, entry].slice(-200), future: [] };
      } catch {
        return s;
      }
    });
  },

  ungroupSelected() {
    set((s) => {
      if (s.selectedIds.length !== 1) return s;
      const node = s.doc.nodes[s.selectedIds[0]];
      if (!node || (node.type !== 'group' && node.type !== 'boolean')) return s;
      try {
        const result = applyCommand(s.doc, { type: 'ungroup', id: node.id });
        if (!result.childIds || !result.beforeNodes || !result.afterNodes || !result.parentId) return s;
        const entry: HistoryEntry = {
          kind: 'structure',
          beforeNodes: result.beforeNodes,
          afterNodes: result.afterNodes,
          undoRemove: result.undoRemove ?? [],
          redoRemove: result.redoRemove ?? [node.id],
          selectionBefore: [node.id],
          selectionAfter: result.childIds,
        };
        return {
          ...withSelection(s, result.childIds),
          doc: result.doc,
          past: [...s.past, entry].slice(-200),
          future: [],
        };
      } catch {
        return s;
      }
    });
  },

  undo() {
    stopViewportAnimation();
    set((s) => {
      const entry = s.past[s.past.length - 1];
      if (!entry) return s;
      const doc = applyEntry(s.doc, entry, 'undo');
      const pageId = pageIdAfterEntry(entry, 'undo', s.pageId);
      const safePageId = doc.pages.some((page) => page.id === pageId) ? pageId : doc.pages[0].id;
      const preferred = selectionAfterEntry(entry, 'undo', s.selectedIds);
      const ids = selectionOnPage(doc, safePageId, validSelection(doc, preferred ?? s.selectedIds));
      let next: EditorState = {
        ...withSelection(s, ids),
        doc,
        pageId: safePageId,
        past: s.past.slice(0, -1),
        future: [...s.future, entry],
      };
      if (safePageId !== s.pageId) next = pageViewportState(next, safePageId);
      return next;
    });
  },

  redo() {
    stopViewportAnimation();
    set((s) => {
      const entry = s.future[s.future.length - 1];
      if (!entry) return s;
      const doc = applyEntry(s.doc, entry, 'redo');
      const pageId = pageIdAfterEntry(entry, 'redo', s.pageId);
      const safePageId = doc.pages.some((page) => page.id === pageId) ? pageId : doc.pages[0].id;
      const preferred = selectionAfterEntry(entry, 'redo', s.selectedIds);
      const ids = selectionOnPage(doc, safePageId, validSelection(doc, preferred ?? s.selectedIds));
      let next: EditorState = {
        ...withSelection(s, ids),
        doc,
        pageId: safePageId,
        past: [...s.past, entry].slice(-200),
        future: s.future.slice(0, -1),
      };
      if (safePageId !== s.pageId) next = pageViewportState(next, safePageId);
      return next;
    });
  },

  newDoc(name = '未命名设计', width = 1440, height = 900, frameName?: string, withFrame = true) {
    stopViewportAnimation();
    const doc = createDoc(name, width, height, frameName, withFrame);
    transaction = null;
    set((s) => {
      const next: EditorState = {
        ...s,
        doc,
        pageId: doc.pages[0].id,
        selectedId: null,
        selectedIds: [],
        projectId: null,
        saveState: 'local',
        cropId: null,
        needsFit: true,
        viewports: {},
        past: [],
        future: [],
      };
      if (s.viewSize.w > 0 && s.viewSize.h > 0) {
        next.viewport = computeFit(next);
        next.needsFit = false;
      }
      return next;
    });
  },
};

export function selectedNode(s: EditorState): SceneNode | null {
  return s.selectedId ? (s.doc.nodes[s.selectedId] ?? null) : null;
}


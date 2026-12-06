import type { Effect, GromaDoc, LayoutGrid, Paint, SceneNode, Stroke, Style, StyleKind, TextStyle } from './types';
import type { NodePatch } from './commands';

export const STYLE_KINDS: StyleKind[] = ['fill', 'stroke', 'effect', 'text', 'grid'];

export const STYLE_KIND_LABEL: Record<StyleKind, string> = {
  fill: '填充',
  stroke: '描边',
  effect: '效果',
  text: '文本',
  grid: '布局网格',
};

const TEXT_STYLE_KEYS: Array<keyof SceneNode> = [
  'fontSize',
  'fontWeight',
  'fontFamily',
  'italic',
  'align',
  'lineHeight',
  'letterSpacing',
  'paragraphSpacing',
  'listStyle',
];

function clonePaint(paint: Paint): Paint {
  if (paint.type === 'solid' || paint.type === 'pattern') return { ...paint };
  return { ...paint, stops: paint.stops.map((stop) => ({ ...stop })) };
}

function cloneStroke(stroke: Stroke): Stroke {
  return { ...stroke, dash: [...stroke.dash] };
}

function cloneEffect(effect: Effect): Effect {
  return { ...effect } as Effect;
}

function cloneGrid(grid: LayoutGrid): LayoutGrid {
  return { ...grid };
}

export function textStyleOf(node: SceneNode): TextStyle {
  return {
    fontSize: node.fontSize ?? 24,
    fontWeight: node.fontWeight ?? 500,
    fontFamily: node.fontFamily ?? 'Segoe UI, Microsoft YaHei UI, "Microsoft YaHei", sans-serif',
    italic: Boolean(node.italic),
    align: node.align ?? 'left',
    lineHeight: node.lineHeight ?? 1.3,
    letterSpacing: node.letterSpacing ?? 0,
    paragraphSpacing: node.paragraphSpacing ?? 0,
    listStyle: node.listStyle ?? 'none',
  };
}

export function canCreateStyle(kind: StyleKind, node: SceneNode): boolean {
  if (kind === 'fill') return node.fills.length > 0;
  if (kind === 'stroke') return Boolean(node.strokes?.length);
  if (kind === 'effect') return Boolean(node.effects?.length);
  if (kind === 'grid') return Boolean(node.layoutGrids?.length);
  return node.type === 'text';
}

export function styleFromNode(kind: StyleKind, id: string, name: string, node: SceneNode): Style | null {
  if (!canCreateStyle(kind, node)) return null;
  if (kind === 'fill') return { id, name, kind, fills: node.fills.map(clonePaint) };
  if (kind === 'stroke') return { id, name, kind, strokes: (node.strokes ?? []).map(cloneStroke) };
  if (kind === 'effect') return { id, name, kind, effects: (node.effects ?? []).map(cloneEffect) };
  if (kind === 'grid') return { id, name, kind, layoutGrids: (node.layoutGrids ?? []).map(cloneGrid) };
  return { id, name, kind, textStyle: textStyleOf(node) };
}

/** 样式值不引用图层/变量/资产，跨工程搬运时整条深拷贝即可。 */
export function cloneStyle(style: Style, id: string, name: string): Style {
  if (style.kind === 'fill') return { id, name, kind: style.kind, fills: style.fills.map(clonePaint) };
  if (style.kind === 'stroke') return { id, name, kind: style.kind, strokes: style.strokes.map(cloneStroke) };
  if (style.kind === 'effect') return { id, name, kind: style.kind, effects: style.effects.map(cloneEffect) };
  if (style.kind === 'grid') return { id, name, kind: style.kind, layoutGrids: style.layoutGrids.map(cloneGrid) };
  return { id, name, kind: style.kind, textStyle: { ...style.textStyle } };
}

/** 套用样式时写进节点的完整补丁，包含绑定。 */
export function styleApplyPatch(style: Style, node: SceneNode): NodePatch {
  const refs = { ...(node.styleRefs ?? {}), [style.kind]: style.id };
  if (style.kind === 'fill') return { fills: style.fills.map(clonePaint), styleRefs: refs };
  if (style.kind === 'stroke') return { strokes: style.strokes.map(cloneStroke), styleRefs: refs };
  if (style.kind === 'effect') return { effects: style.effects.map(cloneEffect), styleRefs: refs };
  if (style.kind === 'grid') return { layoutGrids: style.layoutGrids.map(cloneGrid), styleRefs: refs };
  return { ...style.textStyle, styleRefs: refs };
}

/** 把当前节点的值写回已有样式，保持绑定。 */
export function styleValuesPatch(style: Style, node: SceneNode): NodePatch {
  if (style.kind === 'fill') return { fills: node.fills.map(clonePaint) };
  if (style.kind === 'stroke') return { strokes: (node.strokes ?? []).map(cloneStroke) };
  if (style.kind === 'effect') return { effects: (node.effects ?? []).map(cloneEffect) };
  if (style.kind === 'grid') return { layoutGrids: (node.layoutGrids ?? []).map(cloneGrid) };
  return { ...textStyleOf(node) };
}

export function detachedStyleKinds(patch: NodePatch): StyleKind[] {
  const kinds: StyleKind[] = [];
  if ('fills' in patch) kinds.push('fill');
  if ('strokes' in patch) kinds.push('stroke');
  if ('effects' in patch) kinds.push('effect');
  if ('layoutGrids' in patch) kinds.push('grid');
  if (TEXT_STYLE_KEYS.some((key) => key in patch)) kinds.push('text');
  return kinds;
}

export function withoutStyleRefs(node: SceneNode, kinds: StyleKind[]): SceneNode['styleRefs'] {
  if (!node.styleRefs || kinds.length === 0) return node.styleRefs;
  const next = { ...node.styleRefs };
  for (const kind of kinds) delete next[kind];
  return Object.keys(next).length > 0 ? next : undefined;
}

export function styleName(kind: StyleKind, index: number): string {
  return `${STYLE_KIND_LABEL[kind]}样式 ${index + 1}`;
}

/** 样式展示顺序：显式 styleOrder 优先，未列出的旧样式按名称补在末尾。 */
export function orderedStyles(doc: GromaDoc): Style[] {
  const all = Object.values(doc.styles ?? {});
  const rank = new Map((doc.styleOrder ?? []).map((id, index) => [id, index]));
  return all.sort((a, b) => {
    const left = rank.get(a.id);
    const right = rank.get(b.id);
    if (left !== undefined && right !== undefined) return left - right;
    if (left !== undefined) return -1;
    if (right !== undefined) return 1;
    return a.name.localeCompare(b.name, 'zh');
  });
}

export function orderedStyleIds(doc: GromaDoc): string[] {
  return orderedStyles(doc).map((style) => style.id);
}

/** Figma 式样式命名空间：`按钮/主色/默认` 归到「按钮 / 主色」组，显示「默认」。 */
export function splitStyleName(name: string): { group: string; label: string } {
  const parts = name
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length <= 1) return { group: '', label: parts[0] ?? name.trim() };
  return { group: parts.slice(0, -1).join(' / '), label: parts[parts.length - 1] };
}

/** 当前节点值是否仍和绑定样式一致；不一致时提示“已偏离”。 */
export function styleMatchesNode(style: Style, node: SceneNode): boolean {
  if (style.kind === 'fill') return JSON.stringify(style.fills) === JSON.stringify(node.fills);
  if (style.kind === 'stroke') return JSON.stringify(style.strokes) === JSON.stringify(node.strokes ?? []);
  if (style.kind === 'effect') return JSON.stringify(style.effects) === JSON.stringify(node.effects ?? []);
  if (style.kind === 'grid') return JSON.stringify(style.layoutGrids) === JSON.stringify(node.layoutGrids ?? []);
  return JSON.stringify(style.textStyle) === JSON.stringify(textStyleOf(node));
}


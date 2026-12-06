import { cloneStyle } from './styles';
import type { GromaDoc, SceneNode, Style } from './types';

/** 主组件子树里引用到的全部样式 id，按首次出现顺序去重。 */
export function componentStyleIds(doc: GromaDoc, rootId: string): string[] {
  const seen = new Set<string>();
  const visit = (id: string) => {
    const node = doc.nodes[id];
    if (!node) return;
    for (const styleId of Object.values(node.styleRefs ?? {})) {
      if (styleId) seen.add(styleId);
    }
    for (const childId of node.children) visit(childId);
  };
  visit(rootId);
  return [...seen];
}

function uniqueStyleId(doc: GromaDoc, sourceId: string): string {
  const used = new Set(Object.keys(doc.styles ?? {}));
  let base = `import-${sourceId}`;
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

function uniqueStyleName(doc: GromaDoc, style: Style, projectName: string): string {
  const sameKind = Object.values(doc.styles ?? {}).filter((item) => item.kind === style.kind);
  if (!sameKind.some((item) => item.name === style.name)) return style.name;
  const suffix = projectName.trim() || '导入';
  let candidate = `${style.name} · ${suffix}`;
  let n = 2;
  while (sameKind.some((item) => item.name === candidate)) {
    candidate = `${style.name} · ${suffix} ${n}`;
    n += 1;
  }
  return candidate;
}

/**
 * 跨工程导入主组件时，把它引用的命名样式整条复制进目标工程。
 * 已导入过的样式按 previous 映射复用，刷新组件不会反复造副本；
 * 目标工程没有的样式才新建，重名样式自动带来源工程后缀。
 */
export function ensureComponentStyles(
  doc: GromaDoc,
  source: GromaDoc,
  styleIds: string[],
  projectName: string,
  previous: Record<string, string> = {},
): { doc: GromaDoc; map: Record<string, string>; missing: string[] } {
  const styles: Record<string, Style> = { ...(doc.styles ?? {}) };
  const order = [...(doc.styleOrder ?? [])];
  const map: Record<string, string> = {};
  const missing: string[] = [];
  let changed = false;
  for (const sourceId of styleIds) {
    const existing = previous[sourceId];
    if (existing && styles[existing]) {
      map[sourceId] = existing;
      continue;
    }
    const sourceStyle = source.styles?.[sourceId];
    if (!sourceStyle) {
      missing.push(sourceId);
      continue;
    }
    const id = uniqueStyleId({ ...doc, styles }, sourceId);
    const style = cloneStyle(sourceStyle, id, uniqueStyleName({ ...doc, styles }, sourceStyle, projectName));
    styles[id] = style;
    if (!order.includes(id)) order.push(id);
    map[sourceId] = id;
    changed = true;
  }
  return {
    doc: changed ? { ...doc, styles, styleOrder: order } : doc,
    map,
    missing,
  };
}

/** 把节点上的来源样式 id 换成目标工程的新 id；缺失样式直接解绑，不留下悬空引用。 */
export function remapStyleRefs(node: SceneNode, map: Record<string, string>): SceneNode['styleRefs'] {
  if (!node.styleRefs) return undefined;
  const refs: NonNullable<SceneNode['styleRefs']> = {};
  for (const [kind, id] of Object.entries(node.styleRefs)) {
    const next = map[id];
    if (next) refs[kind as keyof typeof refs] = next;
  }
  return Object.keys(refs).length > 0 ? refs : undefined;
}

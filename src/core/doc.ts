import type { GromaDoc, SceneNode } from './types';

let seq = 0;
function nid(prefix: string): string {
  seq += 1;
  return `${prefix}-${seq}`;
}

function baseNode(partial: Partial<SceneNode> & Pick<SceneNode, 'id' | 'type' | 'name' | 'parentId'>): SceneNode {
  return {
    children: [],
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    clipContent: false,
    fills: [],
    strokes: [],
    cornerRadius: 0,
    ...partial,
  };
}

function clampSize(value: number | undefined, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(1, Math.min(16384, Math.round(value as number)));
}

/**
 * 新建工程：一页、一个画板。
 * 默认 1440×900；欢迎页可选桌面/手机/平板/方图/自定义尺寸。
 */
export function createDoc(
  name = '未命名设计',
  width = 1440,
  height = 900,
  frameName?: string,
  withFrame = true,
): GromaDoc {
  const pageId = nid('page');
  const rootId = nid('root');
  const frameId = nid('frame');
  const w = clampSize(width, 1440);
  const h = clampSize(height, 900);
  const label = frameName ?? (w === 1440 && h === 900 ? '桌面 1440' : `画板 ${w}`);

  const root = baseNode({
    id: rootId,
    type: 'page',
    name: '页面 1',
    parentId: null,
  });
  root.children = withFrame ? [frameId] : [];

  const frame = baseNode({
    id: frameId,
    type: 'frame',
    name: label,
    parentId: rootId,
    w,
    h,
    clipContent: true,
    fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
  });

  return {
    version: 1,
    name,
    pages: [{ id: pageId, name: '页面 1', rootId, background: '#E9E8E4' }],
    nodes: withFrame ? { [rootId]: root, [frameId]: frame } : { [rootId]: root },
    assets: {},
  };
}

export function childrenOf(doc: GromaDoc, parentId: string): SceneNode[] {
  const parent = doc.nodes[parentId];
  if (!parent) return [];
  return parent.children.map((id) => doc.nodes[id]).filter(Boolean);
}

export function countArtboards(doc: GromaDoc, rootId: string): number {
  const walk = (id: string): number => {
    const node = doc.nodes[id];
    if (!node) return 0;
    if (node.type === 'frame') return 1;
    return node.children.reduce((total, childId) => total + walk(childId), 0);
  };
  return walk(rootId);
}

/**
 * 图层列表当前的可见行顺序（顶层在上，展开的子层紧跟父层）。
 * Shift 点击做区间多选时要按这条顺序切片，而不是按节点创建顺序。
 */
export function visibleLayerOrder(doc: GromaDoc, rootId: string, expanded: Set<string>): string[] {
  const order: string[] = [];
  const walk = (ids: string[]) => {
    for (const id of [...ids].reverse()) {
      const node = doc.nodes[id];
      if (!node) continue;
      order.push(id);
      if (expanded.has(id) && node.children.length) walk(node.children);
    }
  };
  const root = doc.nodes[rootId];
  if (root) walk(root.children);
  return order;
}

/** 与 visibleLayerOrder 同序，同时给出层级深度，供图层列表虚拟滚动直接切片渲染。 */
export function visibleLayerRows(
  doc: GromaDoc,
  rootId: string,
  expanded: Set<string>,
): Array<{ id: string; depth: number }> {
  const rows: Array<{ id: string; depth: number }> = [];
  const walk = (ids: string[], depth: number) => {
    for (const id of [...ids].reverse()) {
      const node = doc.nodes[id];
      if (!node) continue;
      rows.push({ id, depth });
      if (expanded.has(id) && node.children.length) walk(node.children, depth + 1);
    }
  };
  const root = doc.nodes[rootId];
  if (root) walk(root.children, 0);
  return rows;
}

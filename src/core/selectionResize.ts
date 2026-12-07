import { isAutoLayoutChild } from './autoLayout';
import type { GromaDoc, Rect } from './types';

/** 多选整体缩放只处理不改变内部排布的叶子形状；画板、组、文本等不参与。 */
const MULTI_RESIZE_TYPES = new Set(['rect', 'ellipse', 'image', 'path', 'boolean', 'slice']);

export function multiResizeEligible(doc: GromaDoc, ids: string[]): boolean {
  if (ids.length < 2) return false;
  return ids.every((id) => {
    const node = doc.nodes[id];
    return Boolean(
      node &&
        node.visible !== false &&
        !node.locked &&
        !node.rotation &&
        MULTI_RESIZE_TYPES.has(node.type) &&
        !isAutoLayoutChild(doc, id),
    );
  });
}

export interface SelectionResizeItem {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SelectionResizeItemResult extends SelectionResizeItem {}

/** 按外接框从 from 到 to 的比例，同时缩放每个子项的位置与宽高。 */
export function scaleSelectionRects(
  items: SelectionResizeItem[],
  from: Rect,
  to: Rect,
): SelectionResizeItemResult[] {
  const sx = from.w > 0 ? to.w / from.w : 1;
  const sy = from.h > 0 ? to.h / from.h : 1;
  return items.map((item) => ({
    id: item.id,
    x: to.x + (item.x - from.x) * sx,
    y: to.y + (item.y - from.y) * sy,
    w: Math.max(1, item.w * sx),
    h: Math.max(1, item.h * sy),
  }));
}

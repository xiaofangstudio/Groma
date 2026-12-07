import type { Ring } from 'polygon-clipping';
import type { GromaDoc, SceneNode } from './types';
import { nodeWorldRings } from './boolean';

export interface MaskState {
  ok: boolean;
  reason: string;
  parentId?: string;
  maskId?: string;
  aboveIds?: string[];
}

const MASK_PARENT_TYPES = new Set<SceneNode['type']>(['frame', 'section', 'group']);

export function maskTypeOf(node: SceneNode): 'geometry' | 'alpha' | 'luminance' {
  return node.maskType ?? 'geometry';
}

/** 图片、文本和蒙版组没有可用的矢量轮廓，轮廓模式会退化成 Alpha 像素裁切。 */
export function maskNeedsPixels(node: SceneNode): boolean {
  return node.type === 'image' || node.type === 'text' || (node.type === 'group' && node.children.length > 0);
}

export function maskRenderType(node: SceneNode): 'geometry' | 'alpha' | 'luminance' {
  const type = maskTypeOf(node);
  return type === 'geometry' && maskNeedsPixels(node) ? 'alpha' : type;
}

/** 同一父级只认最上面一个可见蒙版；隐藏的蒙版不裁切。 */
export function maskIndexForParent(doc: GromaDoc, parent: SceneNode): number {
  for (let index = parent.children.length - 1; index >= 0; index -= 1) {
    const child = doc.nodes[parent.children[index]];
    if (child?.isMask && child.visible) return index;
  }
  return -1;
}

export function maskForParent(doc: GromaDoc, parent: SceneNode): SceneNode | undefined {
  const index = maskIndexForParent(doc, parent);
  return index >= 0 ? doc.nodes[parent.children[index]] : undefined;
}

export function maskEligibility(doc: GromaDoc, id: string): MaskState {
  const node = doc.nodes[id];
  if (!node) return { ok: false, reason: '对象不存在' };
  const parent = node.parentId ? doc.nodes[node.parentId] : undefined;
  if (!parent || !MASK_PARENT_TYPES.has(parent.type)) {
    return { ok: false, reason: '蒙版必须放在画板、区块或编组内' };
  }
  const index = parent.children.indexOf(id);
  if (index < 0) return { ok: false, reason: '蒙版不在父级图层列表中' };
  const aboveIds = parent.children.slice(index + 1).filter((childId) => Boolean(doc.nodes[childId]));
  const otherMask = parent.children.some((childId) => childId !== id && doc.nodes[childId]?.isMask);
  if (otherMask) return { ok: false, reason: '同一容器只能有一个蒙版' };
  if (node.isMask) {
    return { ok: true, reason: '', parentId: parent.id, maskId: id, aboveIds };
  }
  if (node.type === 'slice' || node.type === 'page') {
    return { ok: false, reason: '切片和页面不能作为蒙版' };
  }
  if (node.type === 'group') {
    if (node.children.length === 0) return { ok: false, reason: '蒙版组至少需要一个子图层' };
  } else if (node.children.length > 0) {
    return { ok: false, reason: '蒙版不能包含子图层' };
  }
  if (!maskNeedsPixels(node) && nodeWorldRings(doc, node).length === 0) {
    return { ok: false, reason: '蒙版需要闭合轮廓' };
  }
  if (aboveIds.length === 0) return { ok: false, reason: '蒙版上方需要可裁切的图层' };
  return { ok: true, reason: '', parentId: parent.id, maskId: id, aboveIds };
}

function pointInRing(x: number, y: number, ring: Ring): boolean {
  let inside = false;
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index, index += 1) {
    const [xi, yi] = ring[index];
    const [xj, yj] = ring[previous];
    if ((yi > y) !== (yj > y)) {
      const crossX = ((xj - xi) * (y - yi)) / (yj - yi || 1e-12) + xi;
      if (x < crossX) inside = !inside;
    }
  }
  return inside;
}

/** 用节点自身坐标加父级偏移估算轴对齐框；不引入 geometry，避免 mask ↔ geometry 循环依赖。 */
function worldBox(doc: GromaDoc, node: SceneNode): { x: number; y: number; w: number; h: number } {
  let x = node.x;
  let y = node.y;
  let parent = node.parentId ? doc.nodes[node.parentId] : undefined;
  while (parent && parent.type !== 'page') {
    x += parent.x;
    y += parent.y;
    parent = parent.parentId ? doc.nodes[parent.parentId] : undefined;
  }
  return { x, y, w: node.w, h: node.h };
}

/** 与 canvas / SVG 一致，多个轮廓按 evenodd 处理，支持内孔。 */
export function pointInMask(doc: GromaDoc, mask: SceneNode, x: number, y: number): boolean {
  if (mask.type === 'image' || mask.type === 'text') {
    const box = worldBox(doc, mask);
    return x >= box.x && y >= box.y && x <= box.x + box.w && y <= box.y + box.h;
  }
  if (mask.type === 'group') {
    return mask.children.some((id) => {
      const child = doc.nodes[id];
      return Boolean(child && child.visible !== false && pointInMask(doc, child, x, y));
    });
  }
  const rings = nodeWorldRings(doc, mask);
  if (rings.length === 0) return false;
  let inside = false;
  for (const ring of rings) {
    if (ring.length >= 3 && pointInRing(x, y, ring)) inside = !inside;
  }
  return inside;
}

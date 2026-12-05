import { childHitIndices } from './autoLayout';
import type { GromaDoc, Page, Rect, SceneNode } from './types';
import { maskIndexForParent, pointInMask } from './mask';

/**
 * 拖手旋转的角度吸附：默认取整度，按住 Shift 每 10° 一跳；结果回到 0–360。
 * 设计工具不需要 0.0x 的碎角度，整度更好对齐也更好读。
 */
export function snapRotationDegrees(value: number, shift: boolean): number {
  const snapped = shift ? Math.round(value / 10) * 10 : Math.round(value);
  return ((snapped % 360) + 360) % 360;
}

/** 旋转原点：相对自身包围盒的比例（0–1），缺省 0.5/0.5 即中心。 */
export function rotationPivot(node: { rotationOrigin?: { x: number; y: number } }): { x: number; y: number } {
  const origin = node.rotationOrigin;
  const fx = origin && Number.isFinite(origin.x) ? Math.min(1, Math.max(0, origin.x)) : 0.5;
  const fy = origin && Number.isFinite(origin.y) ? Math.min(1, Math.max(0, origin.y)) : 0.5;
  return { x: fx, y: fy };
}

export function absolutePosition(doc: GromaDoc, nodeId: string): { x: number; y: number } {
  let x = 0;
  let y = 0;
  let current: SceneNode | undefined = doc.nodes[nodeId];
  let guard = 0;
  while (current && guard < 64) {
    x += current.x;
    y += current.y;
    current = current.parentId ? doc.nodes[current.parentId] : undefined;
    guard += 1;
  }
  return { x, y };
}

export function absoluteRect(doc: GromaDoc, nodeId: string): Rect {
  const node = doc.nodes[nodeId];
  if (!node) return { x: 0, y: 0, w: 0, h: 0 };
  if (node.type === 'group' && node.children.length > 0) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const childId of node.children) {
      if (!doc.nodes[childId]) continue;
      const r = absoluteRect(doc, childId);
      minX = Math.min(minX, r.x);
      minY = Math.min(minY, r.y);
      maxX = Math.max(maxX, r.x + r.w);
      maxY = Math.max(maxY, r.y + r.h);
    }
    if (Number.isFinite(minX)) return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }
  const pos = absolutePosition(doc, nodeId);
  return { x: pos.x, y: pos.y, w: node.w, h: node.h };
}

export function parentAbsolute(doc: GromaDoc, nodeId: string): { x: number; y: number } {
  const node = doc.nodes[nodeId];
  if (!node?.parentId) return { x: 0, y: 0 };
  return absolutePosition(doc, node.parentId);
}

function pointInBooleanPath(node: SceneNode, localX: number, localY: number): boolean {
  const contours = node.pathContours ?? [];
  if (contours.length === 0) return true;
  const sx = node.w / Math.max(0.01, node.pathW ?? node.w);
  const sy = node.h / Math.max(0.01, node.pathH ?? node.h);
  let inside = false;
  for (const contour of contours) {
    if (!contour.closed || contour.anchors.length < 3) continue;
    const points = contour.anchors.map((anchor) => ({ x: anchor.x * sx, y: anchor.y * sy }));
    for (let i = 0; i < points.length; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      const crosses = (a.y > localY) !== (b.y > localY);
      if (!crosses) continue;
      const edgeX = ((b.x - a.x) * (localY - a.y)) / (b.y - a.y) + a.x;
      if (localX < edgeX) inside = !inside;
    }
  }
  return inside;
}

function walkHit(
  doc: GromaDoc,
  node: SceneNode,
  ox: number,
  oy: number,
  px: number,
  py: number,
): SceneNode | null {
  if (!node.visible || node.locked) return null;
  const ax = ox + node.x;
  const ay = oy + node.y;
  let hx = px;
  let hy = py;
  if (node.rotation) {
    // 选中框已经按 rotation 画斜了，命中也要先把点逆旋转回节点自己的坐标。
    const pivot = rotationPivot(node);
    const cx = ax + node.w * pivot.x;
    const cy = ay + node.h * pivot.y;
    const rad = (node.rotation * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const dx = px - cx;
    const dy = py - cy;
    hx = cx + dx * cos + dy * sin;
    hy = cy - dx * sin + dy * cos;
  }
  const maskIndex = maskIndexForParent(doc, node);
  const mask = maskIndex >= 0 ? doc.nodes[node.children[maskIndex]] : undefined;
  const outsideMask = mask ? !pointInMask(doc, mask, hx, hy) : false;
  if (node.type === 'group') {
    for (const i of childHitIndices(node)) {
      if (i === maskIndex) continue;
      if (mask && i > maskIndex && outsideMask) continue;
      const child = doc.nodes[node.children[i]];
      if (!child) continue;
      const hit = walkHit(doc, child, ax, ay, hx, hy);
      if (hit) return hit;
    }
    if (hx < ax || hy < ay || hx > ax + node.w || hy > ay + node.h) return null;
    return node;
  }
  if (node.type === 'boolean') {
    const lx = hx - ax;
    const ly = hy - ay;
    if (lx < 0 || ly < 0 || lx > node.w || ly > node.h) return null;
    if (!pointInBooleanPath(node, lx, ly)) return null;
    return node;
  } else if (hx < ax || hy < ay || hx > ax + node.w || hy > ay + node.h) {
    return null;
  }

  for (const i of childHitIndices(node)) {
    if (i === maskIndex) continue;
    if (mask && i > maskIndex && outsideMask) continue;
    const child = doc.nodes[node.children[i]];
    if (!child) continue;
    const hit = walkHit(doc, child, ax, ay, hx, hy);
    if (hit) return hit;
  }
  if (mask && !mask.locked && pointInMask(doc, mask, hx, hy)) return mask;
  return node.type === 'page' ? null : node;
}

export function hitTestDeep(doc: GromaDoc, page: Page, px: number, py: number): SceneNode | null {
  const root = doc.nodes[page.rootId];
  if (!root) return null;
  for (let i = root.children.length - 1; i >= 0; i -= 1) {
    const child = doc.nodes[root.children[i]];
    if (!child) continue;
    const hit = walkHit(doc, child, 0, 0, px, py);
    if (hit) return hit;
  }
  return null;
}

/** 单击选中分组时选最外层分组；双击用 hitTestDeep 进入组内。 */
export function hitTest(doc: GromaDoc, page: Page, px: number, py: number): SceneNode | null {
  const deep = hitTestDeep(doc, page, px, py);
  if (!deep) return null;
  let outermostGroup: SceneNode | null = null;
  let cursor: SceneNode | undefined = deep;
  let guard = 0;
  while (cursor && cursor.parentId && guard < 64) {
    const parent: SceneNode | undefined = doc.nodes[cursor.parentId];
    if (!parent || parent.type === 'page') break;
    if (parent.type === 'group' || parent.type === 'boolean') outermostGroup = parent;
    cursor = parent;
    guard += 1;
  }
  return outermostGroup ?? deep;
}

function isFrameContainer(node: SceneNode, allowSection: boolean): boolean {
  return node.type === 'frame' || (allowSection && node.type === 'section');
}

function walkFrames(
  doc: GromaDoc,
  node: SceneNode,
  ox: number,
  oy: number,
  px: number,
  py: number,
  allowSection = false,
): SceneNode | null {
  if (!node.visible || node.locked) return null;
  const ax = ox + node.x;
  const ay = oy + node.y;
  if (px < ax || py < ay || px > ax + node.w || py > ay + node.h) return null;
  for (let i = node.children.length - 1; i >= 0; i -= 1) {
    const child = doc.nodes[node.children[i]];
    if (!child || !isFrameContainer(child, allowSection) || !child.visible || child.locked) continue;
    const deeper = walkFrames(doc, child, ax, ay, px, py, allowSection);
    if (deeper) return deeper;
    const cx = ax + child.x;
    const cy = ay + child.y;
    if (px >= cx && py >= cy && px <= cx + child.w && py <= cy + child.h) return child;
  }
  return null;
}

function deepestContainer(
  doc: GromaDoc,
  page: Page,
  px: number,
  py: number,
  allowSection: boolean,
): SceneNode | null {
  const root = doc.nodes[page.rootId];
  if (!root) return null;
  for (let i = root.children.length - 1; i >= 0; i -= 1) {
    const child = doc.nodes[root.children[i]];
    if (!child || !isFrameContainer(child, allowSection) || !child.visible || child.locked) continue;
    const deeper = walkFrames(doc, child, 0, 0, px, py, allowSection);
    if (deeper) return deeper;
    if (px >= child.x && py >= child.y && px <= child.x + child.w && py <= child.y + child.h) return child;
  }
  return null;
}

/** 取最深的一个可用画板，作为新图形的父节点；没有则返回 null（挂到页面根） */
export function deepestFrame(doc: GromaDoc, page: Page, px: number, py: number): SceneNode | null {
  return deepestContainer(doc, page, px, py, false);
}

/** 新画板可以挂进 Section；section 本身不嵌套 section，只取最深 frame 或 section。 */
export function deepestFrameOrSection(doc: GromaDoc, page: Page, px: number, py: number): SceneNode | null {
  return deepestContainer(doc, page, px, py, true);
}

export function isPointInsideFrame(doc: GromaDoc, frame: SceneNode, px: number, py: number): boolean {
  const p = absolutePosition(doc, frame.id);
  return px >= p.x && py >= p.y && px <= p.x + frame.w && py <= p.y + frame.h;
}

/** 选区外接框；空选返回 null */
export function selectionBounds(doc: GromaDoc, ids: string[]): Rect | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const id of ids) {
    const node = doc.nodes[id];
    if (!node || node.type === 'page') continue;
    const r = absoluteRect(doc, id);
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.w);
    maxY = Math.max(maxY, r.y + r.h);
  }
  if (!Number.isFinite(minX)) return null;
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/**
 * 只保留选区里的顶层节点：父节点和子节点同时被选中时，子节点不重复参与移动/对齐/分组。
 * 顺序按传入顺序保留。
 */
export function topLevelSelection(doc: GromaDoc, ids: string[]): string[] {
  const selected = new Set(ids);
  const out: string[] = [];
  for (const id of ids) {
    const node = doc.nodes[id];
    if (!node || node.type === 'page') continue;
    let cursor = node.parentId;
    let covered = false;
    let guard = 0;
    while (cursor && guard < 64) {
      if (selected.has(cursor)) {
        covered = true;
        break;
      }
      cursor = doc.nodes[cursor]?.parentId ?? null;
      guard += 1;
    }
    if (!covered) out.push(id);
  }
  return out;
}

function intersects(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function fullyInside(a: Rect, b: Rect): boolean {
  return a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
}

/**
 * 框选命中规则：
 * - 完整框住一个容器时，选容器本身，不把里面的子节点全选走。
 * - 只压到容器一部分时，继续向下找真正被压到的子节点。
 * - 锁定/隐藏节点不参与。
 */
export function marqueeSelection(doc: GromaDoc, page: Page, rect: Rect): string[] {
  const root = doc.nodes[page.rootId];
  if (!root || rect.w <= 0 || rect.h <= 0) return [];
  const out: string[] = [];

  const walk = (node: SceneNode, ox: number, oy: number): void => {
    if (!node.visible || node.locked || node.type === 'page') return;
    const ax = ox + node.x;
    const ay = oy + node.y;
    const abs: Rect =
      node.type === 'group' || node.type === 'boolean'
        ? absoluteRect(doc, node.id)
        : { x: ax, y: ay, w: node.w, h: node.h };
    if (!intersects(abs, rect)) return;
    if (fullyInside(abs, rect)) {
      out.push(node.id);
      return;
    }
    let childHits = 0;
    for (const childId of node.children) {
      const child = doc.nodes[childId];
      if (!child) continue;
      const before = out.length;
      walk(child, ax, ay);
      if (out.length > before) childHits += 1;
    }
    if (childHits === 0 && (node.children.length === 0 || node.children.every((id) => doc.nodes[id]?.locked))) {
      out.push(node.id);
    }
  };

  for (const childId of root.children) {
    const child = doc.nodes[childId];
    if (child) walk(child, 0, 0);
  }
  return out;
}


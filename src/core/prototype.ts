import { absoluteRect } from './geometry';
import type { GromaDoc, Page, Rect, SceneNode } from './types';

export interface PrototypeHotspot {
  node: SceneNode;
  targetId: string;
  rect: Rect;
}

export function framesInPage(doc: GromaDoc, page: Page): SceneNode[] {
  const result: SceneNode[] = [];
  const root = doc.nodes[page.rootId];
  if (!root) return result;
  const stack = [...root.children];
  while (stack.length) {
    const node = doc.nodes[stack.pop() as string];
    if (!node) continue;
    if (node.type === 'frame') result.push(node);
    stack.push(...node.children);
  }
  return result;
}

/** 演示起点：页面根下的画板，以及 Section 内的直接画板。 */
export function topLevelFrames(doc: GromaDoc, page: Page): SceneNode[] {
  const root = doc.nodes[page.rootId];
  if (!root) return [];
  const result: SceneNode[] = [];
  for (const id of root.children) {
    const node = doc.nodes[id];
    if (!node) continue;
    if (node.type === 'frame') result.push(node);
    if (node.type === 'section') {
      for (const childId of node.children) {
        const child = doc.nodes[childId];
        if (child?.type === 'frame') result.push(child);
      }
    }
  }
  return result;
}

export function nearestFrame(doc: GromaDoc, nodeId: string | null): SceneNode | null {
  let current = nodeId ? doc.nodes[nodeId] : null;
  while (current) {
    if (current.type === 'frame') return current;
    if (!current.parentId) return null;
    current = doc.nodes[current.parentId] ?? null;
  }
  return null;
}

/** 可滚动画板的内容外沿（画板本地坐标），用于 Clamp 滚轮与生成扩展底图。 */
export function prototypeScrollExtent(doc: GromaDoc, frameId: string): { w: number; h: number } {
  const frame = doc.nodes[frameId];
  if (!frame || frame.type !== 'frame') return { w: 0, h: 0 };
  const frameRect = absoluteRect(doc, frameId);
  let right = frame.w;
  let bottom = frame.h;
  const stack = [...frame.children];
  while (stack.length) {
    const node = doc.nodes[stack.pop() as string];
    if (!node || !node.visible) continue;
    const rect = absoluteRect(doc, node.id);
    right = Math.max(right, rect.x - frameRect.x + rect.w);
    bottom = Math.max(bottom, rect.y - frameRect.y + rect.h);
    if (node.type !== 'frame' || node.clipContent === false) stack.push(...node.children);
  }
  return { w: Math.max(1, right), h: Math.max(1, bottom) };
}

export interface ScrollLayer {
  node: SceneNode;
  /** 直接父层；Sticky 的停靠边界就是它。 */
  parentId: string;
}

/** 画板内参与固定/吸顶的顶层滚动层；遇到 Fixed/Sticky 就停，避免子树重复贴回。 */
export function prototypeScrollLayers(doc: GromaDoc, frameId: string): ScrollLayer[] {
  const frame = doc.nodes[frameId];
  if (!frame || frame.type !== 'frame') return [];
  const result: ScrollLayer[] = [];
  const visit = (id: string, parentId: string) => {
    const node = doc.nodes[id];
    if (!node || !node.visible) return;
    if (node.scrollPosition === 'fixed' || node.scrollPosition === 'sticky') {
      result.push({ node, parentId });
      return;
    }
    for (const childId of node.children) visit(childId, id);
  };
  for (const childId of frame.children) visit(childId, frame.id);
  return result;
}

/** Sticky 吸顶：先随父层滚动，父层顶到达画板顶后停住，父层滚出时跟着离开。 */
export function stickyTopInParent(
  nodeTop: number,
  parentTop: number,
  parentBottom: number,
  nodeHeight: number,
  scrollY: number,
  frameHeight: number,
): number {
  const natural = nodeTop - scrollY;
  const minTop = Math.max(0, parentTop - scrollY);
  const maxTop = Math.min(parentBottom - scrollY - nodeHeight, frameHeight - nodeHeight);
  return Math.min(Math.max(natural, Math.min(minTop, maxTop)), Math.max(minTop, maxTop));
}

export interface SmartAnimatePair {
  key: string;
  name: string;
  type: SceneNode['type'];
  /** 源画板本地坐标。 */
  from: Rect;
  /** 目标画板本地坐标。 */
  to: Rect;
  fromOpacity: number;
  toOpacity: number;
}

function smartKey(node: SceneNode, depth: number, seen: Map<string, number>): string {
  const base = `${depth}:${node.type}:${node.name}`;
  const count = (seen.get(base) ?? 0) + 1;
  seen.set(base, count);
  return `${base}#${count}`;
}

function smartCandidates(
  doc: GromaDoc,
  frameId: string,
): Array<{ key: string; node: SceneNode; depth: number; rect: Rect; parentKey: string | null }> {
  const frame = doc.nodes[frameId];
  if (!frame || frame.type !== 'frame') return [];
  const frameRect = absoluteRect(doc, frameId);
  const out: Array<{ key: string; node: SceneNode; depth: number; rect: Rect; parentKey: string | null }> = [];
  const seen = new Map<string, number>();
  const visit = (id: string, depth: number, parentKey: string | null) => {
    const node = doc.nodes[id];
    if (!node || !node.visible) return;
    const key = smartKey(node, depth, seen);
    const abs = absoluteRect(doc, id);
    out.push({
      key,
      node,
      depth,
      rect: { x: abs.x - frameRect.x, y: abs.y - frameRect.y, w: abs.w, h: abs.h },
      parentKey,
    });
    for (const childId of node.children) visit(childId, depth + 1, key);
  };
  for (const childId of frame.children) visit(childId, 0, null);
  return out;
}

/**
 * Smart Animate 的图层匹配：按「深度 + 类型 + 名字 + 同名序号」配对，
 * 只保留确实发生位置、尺寸、旋转或透明度变化的最浅层，父层动就不重复动子层。
 */
export function smartAnimatePairs(doc: GromaDoc, fromFrameId: string, toFrameId: string): SmartAnimatePair[] {
  if (fromFrameId === toFrameId) return [];
  const from = smartCandidates(doc, fromFrameId);
  const to = smartCandidates(doc, toFrameId);
  const toByKey = new Map(to.map((item) => [item.key, item]));
  const matched = new Map<string, SmartAnimatePair>();
  const covered = new Set<string>();
  for (const item of [...from].sort((a, b) => a.depth - b.depth)) {
    if (item.parentKey && covered.has(item.parentKey)) {
      covered.add(item.key);
      continue;
    }
    const target = toByKey.get(item.key);
    if (!target) continue;
    const changed =
      Math.abs(item.rect.x - target.rect.x) > 0.5 ||
      Math.abs(item.rect.y - target.rect.y) > 0.5 ||
      Math.abs(item.rect.w - target.rect.w) > 0.5 ||
      Math.abs(item.rect.h - target.rect.h) > 0.5 ||
      Math.abs(item.node.opacity - target.node.opacity) > 0.01 ||
      Math.abs(item.node.rotation - target.node.rotation) > 0.5;
    if (!changed) continue;
    if (item.rect.w < 2 || item.rect.h < 2 || target.rect.w < 2 || target.rect.h < 2) continue;
    covered.add(item.key);
    matched.set(item.key, {
      key: item.key,
      name: item.node.name,
      type: item.node.type,
      from: item.rect,
      to: target.rect,
      fromOpacity: item.node.opacity,
      toOpacity: target.node.opacity,
    });
  }
  return [...matched.values()];
}


export function prototypeStart(doc: GromaDoc, page: Page, selectedId: string | null): SceneNode | null {
  const selected = nearestFrame(doc, selectedId);
  if (selected && framesInPage(doc, page).some((frame) => frame.id === selected.id)) return selected;
  return topLevelFrames(doc, page)[0] ?? null;
}

/** 画板内所有带点击跳转的节点，坐标换算到画板本地。 */
export function prototypeHotspots(doc: GromaDoc, frameId: string): PrototypeHotspot[] {
  const frame = doc.nodes[frameId];
  if (!frame || frame.type !== 'frame') return [];
  const frameRect = absoluteRect(doc, frameId);
  const result: PrototypeHotspot[] = [];
  // 画板自身的链接铺满整块画板：点画板空白处也能翻到下一屏（PPT 式点击推进）
  if (
    frame.prototype &&
    (frame.prototype.targetId || frame.prototype.action === 'close-overlay' || frame.prototype.action === 'back' || frame.prototype.action === 'set-variable' || frame.prototype.action === 'set-variable-mode')
  ) {
    result.push({
      node: frame,
      targetId: frame.prototype.targetId ?? '',
      rect: { x: 0, y: 0, w: Math.max(0, frameRect.w), h: Math.max(0, frameRect.h) },
    });
  }
  const stack = [...frame.children];
  while (stack.length) {
    const node = doc.nodes[stack.pop() as string];
    if (!node) continue;
    if (
      node.prototype &&
      (node.prototype.targetId || node.prototype.action === 'close-overlay' || node.prototype.action === 'back' || node.prototype.action === 'set-variable' || node.prototype.action === 'set-variable-mode')
    ) {
      const abs = absoluteRect(doc, node.id);
      result.push({
        node,
        targetId: node.prototype.targetId,
        rect: { x: abs.x - frameRect.x, y: abs.y - frameRect.y, w: abs.w, h: abs.h },
      });
    }
    stack.push(...node.children);
  }
  return result;
}

import type { AutoLayout, GromaDoc, SceneNode } from './types';
import { laidOutTextHeight, laidOutTextWidth, layoutText } from './textLayout';

export const AUTO_LAYOUT_TYPES = new Set<SceneNode['type']>(['frame', 'section', 'group']);

export function supportsAutoLayout(node: SceneNode | undefined): boolean {
  return Boolean(node && AUTO_LAYOUT_TYPES.has(node.type));
}

/** 画布绘制/命中顺序；stackOrder=first 时第一个子层压在最上面，图层树顺序不变。 */
export function childStackIndices(node: SceneNode): number[] {
  const indices = node.children.map((_, index) => index);
  return node.layout?.stackOrder === 'first' ? indices.reverse() : indices;
}

/** 命中顺序与画布堆叠一致：默认最后子层最先命中，first 时第一个子层最先命中。 */
export function childHitIndices(node: SceneNode): number[] {
  const indices = node.children.map((_, index) => index);
  return node.layout?.stackOrder === 'first' ? indices : indices.reverse();
}

export function defaultAutoLayout(): AutoLayout {
  return {
    mode: 'horizontal',
    gap: 12,
    padding: { top: 16, right: 16, bottom: 16, left: 16 },
    align: 'start',
    justify: 'start',
    hug: false,
  };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * 对一棵子树做自动布局。先排子层，当前容器再用子层新尺寸排版；
 * 因此嵌套自动布局会先确定内层尺寸，再被外层使用。外层把内层 Fill 拉伸后
 * 再跑一轮，保证嵌套容器内部也跟着回流。
 */
export function layoutSubtree(nodes: Record<string, SceneNode>, rootId: string): void {
  for (let pass = 0; pass < 4; pass += 1) {
    let changed = false;
    const walk = (id: string) => {
      const node = nodes[id];
      if (!node) return;
      for (const childId of node.children) walk(childId);
      if (!node.layout || !supportsAutoLayout(node)) return;
      changed = layoutChildren(nodes, node) || changed;
    };
    walk(rootId);
    if (!changed) break;
  }
}

function layoutChildren(nodes: Record<string, SceneNode>, parent: SceneNode): boolean {
  const layout = parent.layout;
  if (!layout) return false;
  let changed = false;

  // 文本自身先按 Auto width / Auto height 收口，容器 Hug 才能吃到真实文字尺寸。
  const candidates = parent.children
    .map((id) => nodes[id])
    .filter((child): child is SceneNode => Boolean(child && child.visible && child.layoutPositioning !== 'absolute'));
  for (const child of candidates) {
    if (child.type !== 'text' || !child.textAutoResize) continue;
    const laid = layoutText(child);
    const nextW = child.textAutoResize === 'width' ? laidOutTextWidth(child, laid.lines) : child.w;
    const nextH = laidOutTextHeight(child, laid.lines);
    if (nextW !== child.w || nextH !== child.h) {
      nodes[child.id] = { ...child, w: Math.max(1, nextW), h: Math.max(1, nextH) };
      changed = true;
    }
  }
  const children = parent.children
    .map((id) => nodes[id])
    .filter((child): child is SceneNode => Boolean(child && child.visible && child.layoutPositioning !== 'absolute'));
  if (children.length === 0) return changed;

  const horizontal = layout.mode === 'horizontal';
  const gap = Math.max(0, round(layout.gap));
  const rowGap = Math.max(0, round(layout.rowGap ?? layout.gap));
  const gaps = gap * Math.max(0, children.length - 1);
  const hugWidth = layout.hugWidth ?? (horizontal ? layout.hug : false);
  const hugHeight = layout.hugHeight ?? (!horizontal ? layout.hug : false);
  const hugMain = horizontal ? hugWidth : hugHeight;
  const hugCross = horizontal ? hugHeight : hugWidth;
  const minWidth = layout.minWidth !== undefined ? Math.max(0, layout.minWidth) : undefined;
  const maxWidth = layout.maxWidth !== undefined ? Math.max(0, layout.maxWidth) : undefined;
  const minHeight = layout.minHeight !== undefined ? Math.max(0, layout.minHeight) : undefined;
  const maxHeight = layout.maxHeight !== undefined ? Math.max(0, layout.maxHeight) : undefined;
  const clampWidth = (value: number) =>
    Math.max(minWidth ?? 1, Math.min(maxWidth ?? Number.POSITIVE_INFINITY, value));
  const clampHeight = (value: number) =>
    Math.max(minHeight ?? 1, Math.min(maxHeight ?? Number.POSITIVE_INFINITY, value));

  const mainSizeOf = (child: SceneNode) => {
    const base = horizontal ? child.layoutBaseW : child.layoutBaseH;
    if (hugMain && child.layoutGrow && base) return base;
    return horizontal ? child.w : child.h;
  };
  const crossSizeOf = (child: SceneNode) => {
    const base = horizontal ? child.layoutBaseH : child.layoutBaseW;
    const stretched = (child.layoutAlignSelf ?? layout.align) === 'stretch';
    if (hugCross && stretched && base) return base;
    return horizontal ? child.h : child.w;
  };

  const naturalMain = children.reduce((sum, child) => sum + mainSizeOf(child), 0) + gaps;
  const naturalCross = Math.max(...children.map(crossSizeOf));
  const naturalWidth =
    (horizontal ? naturalMain : naturalCross) + layout.padding.left + layout.padding.right;
  const naturalHeight =
    (horizontal ? naturalCross : naturalMain) + layout.padding.top + layout.padding.bottom;
  const width = round(clampWidth(hugWidth ? Math.max(1, naturalWidth) : parent.w));
  const height = round(clampHeight(hugHeight ? Math.max(1, naturalHeight) : parent.h));
  const innerW = Math.max(0, width - layout.padding.left - layout.padding.right);
  const innerH = Math.max(0, height - layout.padding.top - layout.padding.bottom);
  const innerMain = horizontal ? innerW : innerH;
  const innerCross = horizontal ? innerH : innerW;

  // 网格：固定列数，行高取该行最高子层；支持逐列宽与子层跨列。
  if (layout.mode === 'grid') {
    const cols = Math.max(1, Math.min(32, Math.floor(layout.gridColumns ?? 3)));
    const configured = Array.from({ length: cols }, (_, index) => {
      const value = layout.gridColumnWidths?.[index];
      return typeof value === 'number' && Number.isFinite(value) && value > 0 ? round(value) : 0;
    });

    const placements: Array<{ child: SceneNode; row: number; col: number; span: number }> = [];
    let row = 0;
    let col = 0;
    for (const child of children) {
      const span = Math.max(1, Math.min(cols, Math.floor(child.layoutColumnSpan ?? 1)));
      if (col + span > cols) {
        row += 1;
        col = 0;
      }
      placements.push({ child, row, col, span });
      col += span;
      if (col >= cols) {
        row += 1;
        col = 0;
      }
    }

    const fixedTotal = configured.reduce((sum, value) => sum + value, 0);
    const flexibleCount = configured.filter((value) => value <= 0).length;
    // 弹性列的 Hug 宽度只参考真正落在弹性列里的子层，避免固定列子层回流后
    // 把自己的列宽又抬成弹性列宽度，形成第二轮膨胀。
    const flexibleChildren = placements.filter((placement) =>
      Array.from({ length: placement.span }, (_, at) => configured[placement.col + at] ?? 0).every((value) => value <= 0),
    );
    const widest = Math.max(1, ...flexibleChildren.map((placement) => placement.child.w));
    const naturalWidth = round(
      fixedTotal + widest * flexibleCount + gap * Math.max(0, cols - 1) + layout.padding.left + layout.padding.right,
    );
    const width = round(clampWidth(hugWidth ? Math.max(1, naturalWidth) : parent.w));
    const gridInnerW = Math.max(0, width - layout.padding.left - layout.padding.right);
    const available = Math.max(0, gridInnerW - gap * Math.max(0, cols - 1));
    const flexWidth = flexibleCount > 0 ? Math.max(1, (available - fixedTotal) / flexibleCount) : 0;
    const columnWidths = configured.map((value) => (value > 0 ? value : round(flexWidth)));

    const columnOffsets: number[] = [];
    let offset = 0;
    for (const columnWidth of columnWidths) {
      columnOffsets.push(offset);
      offset += columnWidth + gap;
    }

    const rows = row + (col > 0 ? 1 : 0);
    const rowHeights: number[] = Array.from({ length: rows }, () => 1);
    for (const placement of placements) {
      rowHeights[placement.row] = Math.max(rowHeights[placement.row], Math.max(1, round(placement.child.h)));
    }
    const contentH = rowHeights.reduce((sum, value) => sum + value, 0) + rowGap * Math.max(0, rows - 1);
    const height = round(
      clampHeight(hugHeight ? Math.max(1, contentH + layout.padding.top + layout.padding.bottom) : parent.h),
    );
    let yCursor = layout.padding.top;
    let changed = false;
    for (let rowIndex = 0; rowIndex < rows; rowIndex += 1) {
      const rowH = rowHeights[rowIndex];
      for (const placement of placements.filter((item) => item.row === rowIndex)) {
        const { child, col: at, span } = placement;
        const alignSelf = child.layoutAlignSelf ?? layout.align;
        const crossFree = Math.max(0, rowH - child.h);
        const crossOffset = alignSelf === 'center' ? crossFree / 2 : alignSelf === 'end' ? crossFree : 0;
        const spanWidth =
          columnWidths.slice(at, at + span).reduce((sum, value) => sum + value, 0) + gap * Math.max(0, span - 1);
        const next: SceneNode = {
          ...child,
          x: round(layout.padding.left + columnOffsets[at]),
          y: round(yCursor + crossOffset),
          w: round(spanWidth),
          h: alignSelf === 'stretch' ? round(rowH) : Math.max(1, round(child.h)),
        };
        if (next.x !== child.x || next.y !== child.y || next.w !== child.w || next.h !== child.h) {
          nodes[child.id] = next;
          changed = true;
        }
      }
      yCursor += rowH + rowGap;
    }
    if (width !== parent.w || height !== parent.h) {
      nodes[parent.id] = { ...(nodes[parent.id] ?? parent), w: Math.max(1, round(width)), h: Math.max(1, round(height)) };
      changed = true;
    }
    return changed;
  }

  // 横向换行：按固定内宽分行，行高取该行最高子层；容器高度可在 Hug 时包住所有行。
  if (layout.wrap && horizontal && !hugWidth && innerW > 0) {
    const lines: SceneNode[][] = [];
    const widths = new Map<string, number>();
    let line: SceneNode[] = [];
    let lineWidth = 0;
    for (const child of children) {
      const childW = Math.max(1, child.layoutGrow ? child.layoutBaseW ?? child.w : child.w);
      if (line.length > 0 && lineWidth + gap + childW > innerW + 0.01) {
        lines.push(line);
        line = [];
        lineWidth = 0;
      }
      line.push(child);
      widths.set(child.id, childW);
      lineWidth += (line.length > 1 ? gap : 0) + childW;
    }
    if (line.length > 0) lines.push(line);

    const lineHeights = lines.map((items) => Math.max(1, round(Math.max(...items.map((child) => child.h)))));
    const contentHeight = lineHeights.reduce((sum, value) => sum + value, 0) + rowGap * Math.max(0, lines.length - 1);
    const wrappedHeight = round(
      clampHeight(
        hugHeight || !parent.h
          ? Math.max(1, contentHeight + layout.padding.top + layout.padding.bottom)
          : parent.h,
      ),
    );
    const wrappedInnerH = Math.max(0, wrappedHeight - layout.padding.top - layout.padding.bottom);
    let yCursor = layout.padding.top;
    let changed = false;
    lines.forEach((items, lineIndex) => {
      const lineWidthNow = items.reduce((sum, child) => sum + (widths.get(child.id) ?? child.w), 0) + gap * Math.max(0, items.length - 1);
      const free = Math.max(0, innerW - lineWidthNow);
      let gapStep = gap;
      let offset = 0;
      if (layout.justify === 'center') offset = free / 2;
      else if (layout.justify === 'end') offset = free;
      else if (layout.justify === 'space-between' && items.length > 1) gapStep = gap + free / (items.length - 1);
      const lineHeight = lineHeights[lineIndex];
      let cursor = layout.padding.left + offset;
      for (const child of items) {
        const childW = widths.get(child.id) ?? child.w;
        const childH = Math.max(1, round(child.h));
        const alignSelf = child.layoutAlignSelf ?? layout.align;
        const crossFree = Math.max(0, lineHeight - childH);
        const crossOffset = alignSelf === 'center' ? crossFree / 2 : alignSelf === 'end' ? crossFree : 0;
        const next: SceneNode = {
          ...child,
          w: Math.max(1, round(childW)),
          h: childH,
          x: round(cursor),
          y: round(yCursor + crossOffset),
        };
        if (next.x !== child.x || next.y !== child.y || next.w !== child.w || next.h !== child.h) {
          nodes[child.id] = next;
          changed = true;
        }
        cursor += childW + gapStep;
      }
      yCursor += lineHeight + rowGap;
    });
    if (wrappedHeight !== parent.h || wrappedInnerH < 0) {
      nodes[parent.id] = { ...(nodes[parent.id] ?? parent), h: Math.max(1, round(wrappedHeight)) };
      changed = true;
    }
    return changed;
  }

  const fillers = children.filter((child) => child.layoutGrow && !hugMain);
  const fixed = children.filter((child) => !child.layoutGrow || hugMain);
  const fixedMain = fixed.reduce((sum, child) => sum + mainSizeOf(child), 0);
  const fillMain = fillers.length > 0 ? Math.max(1, (innerMain - gaps - fixedMain) / fillers.length) : 0;
  const content = fixedMain + fillMain * fillers.length + gaps;
  const free = Math.max(0, innerMain - content);

  let gapStep = gap;
  let offset = 0;
  if (layout.justify === 'center') offset = free / 2;
  else if (layout.justify === 'end') offset = free;
  else if (layout.justify === 'space-between' && children.length > 1) gapStep = gap + free / (children.length - 1);

  let cursor = (horizontal ? layout.padding.left : layout.padding.top) + offset;
  for (const child of children) {
    const isFillMain = fillers.includes(child);
    const mainSize = isFillMain ? fillMain : mainSizeOf(child);
    const alignSelf = child.layoutAlignSelf ?? layout.align;
    const crossSize = alignSelf === 'stretch' && !hugCross ? innerCross : crossSizeOf(child);
    const crossFree = innerCross - crossSize;
    const crossOffset = alignSelf === 'center' ? crossFree / 2 : alignSelf === 'end' ? crossFree : 0;
    const next: SceneNode = horizontal
      ? {
          ...child,
          w: Math.max(1, round(mainSize)),
          h: Math.max(1, round(crossSize)),
          x: round(cursor),
          y: round(layout.padding.top + crossOffset),
        }
      : {
          ...child,
          w: Math.max(1, round(crossSize)),
          h: Math.max(1, round(mainSize)),
          x: round(layout.padding.left + crossOffset),
          y: round(cursor),
        };
    if (next.x !== child.x || next.y !== child.y || next.w !== child.w || next.h !== child.h) {
      nodes[child.id] = next;
      changed = true;
    }
    cursor += mainSize + gapStep;
  }

  if (width !== parent.w || height !== parent.h) {
    nodes[parent.id] = { ...(nodes[parent.id] ?? parent), w: Math.max(1, round(width)), h: Math.max(1, round(height)) };
    changed = true;
  }
  return changed;
}

/** 找到节点所在页面的根节点；页面节点返回自身。 */
export function pageRootOf(doc: GromaDoc, id: string): string | null {
  let current = doc.nodes[id];
  while (current && current.type !== 'page') {
    if (!current.parentId) return null;
    current = doc.nodes[current.parentId];
  }
  return current?.id ?? null;
}

/** 从节点向上找到页面根，整页重排。布局只影响同一页，不做跨页传播。 */
export function reflowPageFrom(doc: GromaDoc, id: string): GromaDoc {
  const rootId = pageRootOf(doc, id);
  if (!rootId) return doc;
  const nodes = { ...doc.nodes };
  layoutSubtree(nodes, rootId);
  return { ...doc, nodes };
}

/** 只有容器自身或直接父容器带自动布局时才需要重排。 */
export function needsAutoLayoutReflow(doc: GromaDoc, id: string): boolean {
  const node = doc.nodes[id];
  if (!node) return false;
  if (node.layout) return true;
  const parent = node.parentId ? doc.nodes[node.parentId] : undefined;
  return Boolean(parent?.layout);
}

/** 子层是否被父级自动布局接管；用于画布拖动与微调时阻止手动改坐标。 */
export function isAutoLayoutChild(doc: GromaDoc, id: string): boolean {
  const node = doc.nodes[id];
  const parent = node?.parentId ? doc.nodes[node.parentId] : undefined;
  return Boolean(parent?.layout && node?.layoutPositioning !== 'absolute');
}

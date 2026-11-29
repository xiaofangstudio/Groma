import type { LayoutGrid, LayoutGridType, SceneNode } from './types';

export const DEFAULT_GRID_COLOR = '#FF3B30';

export function defaultLayoutGrid(type: LayoutGridType = 'columns', index = 0): LayoutGrid {
  return {
    id: `grid-${type}-${index}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    visible: true,
    color: DEFAULT_GRID_COLOR,
    opacity: 0.12,
    count: type === 'rows' ? 6 : 12,
    gutter: 0,
    margin: type === 'grid' ? 0 : 24,
    sectionSize: 8,
  };
}

export function nextLayoutGrid(node: SceneNode, type: LayoutGridType): LayoutGrid {
  const existing = node.layoutGrids ?? [];
  return defaultLayoutGrid(type, existing.length);
}

/** 列/行网格的实际色块；外边距与 gutter 都按设计坐标计算。 */
export function layoutGridRects(w: number, h: number, grid: LayoutGrid): Array<{ x: number; y: number; w: number; h: number }> {
  if (!grid.visible || grid.count <= 0 || w <= 0 || h <= 0) return [];
  const margin = Math.max(0, Math.min(grid.margin, Math.min(w, h) / 2));
  const gutter = Math.max(0, grid.gutter);
  const count = Math.max(1, Math.floor(grid.count));
  if (grid.type === 'columns') {
    const inner = Math.max(0, w - margin * 2);
    const cell = (inner - gutter * (count - 1)) / count;
    if (cell <= 0) return [];
    return Array.from({ length: count }, (_, index) => ({
      x: margin + index * (cell + gutter),
      y: margin,
      w: cell,
      h: Math.max(0, h - margin * 2),
    }));
  }
  if (grid.type === 'rows') {
    const inner = Math.max(0, h - margin * 2);
    const cell = (inner - gutter * (count - 1)) / count;
    if (cell <= 0) return [];
    return Array.from({ length: count }, (_, index) => ({
      x: margin,
      y: margin + index * (cell + gutter),
      w: Math.max(0, w - margin * 2),
      h: cell,
    }));
  }
  return [];
}

/** grid 类型的线网坐标；步长过小时返回空，避免低倍画布画出密集噪点。 */
export function layoutGridLines(
  w: number,
  h: number,
  grid: LayoutGrid,
  scale: number,
): { xs: number[]; ys: number[] } {
  if (!grid.visible || grid.type !== 'grid') return { xs: [], ys: [] };
  const step = Math.max(2, grid.sectionSize);
  if (step * scale < 5) return { xs: [], ys: [] };
  const margin = Math.max(0, grid.margin);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let x = margin; x <= w - margin + 0.001; x += step) xs.push(x);
  for (let y = margin; y <= h - margin + 0.001; y += step) ys.push(y);
  return { xs, ys };
}

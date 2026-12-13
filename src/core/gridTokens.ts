import { defaultLayoutGrid } from './layoutGrid';
import type { LayoutGrid, LayoutGridType } from './types';

export const GRID_TOKEN_FORMAT = 'groma.grids';
export const GRID_TOKEN_VERSION = 1;

export interface GridToken {
  type: LayoutGridType;
  visible: boolean;
  color: string;
  opacity: number;
  count: number;
  gutter: number;
  margin: number;
  sectionSize: number;
}

function tokenOf(grid: LayoutGrid): GridToken {
  return {
    type: grid.type,
    visible: grid.visible,
    color: grid.color,
    opacity: grid.opacity,
    count: grid.count,
    gutter: grid.gutter,
    margin: grid.margin,
    sectionSize: grid.sectionSize,
  };
}

/** 只导出网格规则，不带 id；粘贴到另一台机器或另一个工程都能直接重建。 */
export function exportGridTokens(grids: LayoutGrid[]): string {
  return JSON.stringify(
    {
      format: GRID_TOKEN_FORMAT,
      version: GRID_TOKEN_VERSION,
      grids: grids.map(tokenOf),
    },
    null,
    2,
  );
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const number = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(min, Math.min(max, number));
}

function parseToken(raw: unknown): LayoutGrid | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  if (item.type !== 'columns' && item.type !== 'rows' && item.type !== 'grid') return null;
  const color = typeof item.color === 'string' && /^#[0-9a-f]{6}$/i.test(item.color) ? item.color : defaultLayoutGrid(item.type).color;
  const base = defaultLayoutGrid(item.type);
  return {
    ...base,
    visible: typeof item.visible === 'boolean' ? item.visible : true,
    color,
    opacity: clampNumber(item.opacity, 0, 1, base.opacity),
    count: Math.round(clampNumber(item.count, 1, 128, base.count)),
    gutter: clampNumber(item.gutter, 0, 10000, base.gutter),
    margin: clampNumber(item.margin, 0, 100000, base.margin),
    sectionSize: clampNumber(item.sectionSize, 1, 10000, base.sectionSize),
  };
}

/** 解析失败整段拒绝，不把半截网格贴进工程。 */
export function importGridTokens(text: string): LayoutGrid[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const envelope = parsed as Record<string, unknown>;
  if (envelope.format !== GRID_TOKEN_FORMAT || envelope.version !== GRID_TOKEN_VERSION) return null;
  if (!Array.isArray(envelope.grids) || envelope.grids.length === 0 || envelope.grids.length > 8) return null;
  const grids = envelope.grids.map(parseToken);
  if (grids.some((grid) => grid === null)) return null;
  return grids as LayoutGrid[];
}

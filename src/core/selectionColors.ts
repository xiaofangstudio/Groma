import type { GromaDoc, SceneNode } from './types';

/** 选区里出现的一种颜色及其引用统计。 */
export interface SelectionColor {
  /** 统一转小写，保证比较稳定。 */
  color: string;
  /** 该颜色在选区子树里出现的总次数。 */
  count: number;
  fills: number;
  strokes: number;
  stops: number;
}

function pushColor(map: Map<string, SelectionColor>, raw: string, kind: 'fills' | 'strokes' | 'stops') {
  const color = raw.trim().toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(color)) return;
  const item = map.get(color) ?? { color, count: 0, fills: 0, strokes: 0, stops: 0 };
  item.count += 1;
  item[kind] += 1;
  map.set(color, item);
}

/** 收集选区子树（含子层）里用到的填充、渐变 stop 与描边颜色。 */
export function collectSelectionColors(doc: GromaDoc, ids: string[]): SelectionColor[] {
  const map = new Map<string, SelectionColor>();
  const seen = new Set<string>();
  const walk = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    const node = doc.nodes[id];
    if (!node) return;
    if (node.type === 'page') {
      for (const childId of node.children) walk(childId);
      return;
    }
    for (const paint of node.fills ?? []) {
      if (paint.visible === false) continue;
      if (paint.type === 'solid') pushColor(map, paint.color, 'fills');
      else if (paint.type === 'pattern') {
        pushColor(map, paint.color, 'fills');
        pushColor(map, paint.background, 'fills');
      } else for (const stop of paint.stops ?? []) pushColor(map, stop.color, 'stops');
    }
    for (const stroke of node.strokes ?? []) pushColor(map, stroke.color, 'strokes');
    for (const childId of node.children) walk(childId);
  };
  for (const id of ids) walk(id);
  return [...map.values()].sort((a, b) => b.count - a.count || a.color.localeCompare(b.color));
}

/** 把子树里等于 from 的填充、stop、描边颜色全部换成 to，返回需要提交的节点补丁。 */
export function replaceColorInSubtree(
  doc: GromaDoc,
  ids: string[],
  from: string,
  to: string,
): Array<{ id: string; node: SceneNode }> {
  const target = from.trim().toLowerCase();
  const next = to.trim().toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(target) || !/^#[0-9a-f]{6}$/.test(next) || target === next) return [];
  const patches: Array<{ id: string; node: SceneNode }> = [];
  const seen = new Set<string>();
  const walk = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    const node = doc.nodes[id];
    if (!node) return;
    if (node.type === 'page') {
      for (const childId of node.children) walk(childId);
      return;
    }
    let fills = node.fills;
    let strokes = node.strokes;
    let edited = false;
    if (fills?.length) {
      const mapped = fills.map((paint) => {
        if (paint.type === 'solid') {
          if (paint.color.trim().toLowerCase() !== target) return paint;
          edited = true;
          return { ...paint, color: next };
        }
        if (paint.type === 'pattern') {
          if (paint.color.trim().toLowerCase() !== target && paint.background.trim().toLowerCase() !== target) {
            return paint;
          }
          edited = true;
          return {
            ...paint,
            color: paint.color.trim().toLowerCase() === target ? next : paint.color,
            background: paint.background.trim().toLowerCase() === target ? next : paint.background,
          };
        }
        if (!paint.stops?.length) return paint;
        let changed = false;
        const stops = paint.stops.map((stop) => {
          if (stop.color.trim().toLowerCase() !== target) return stop;
          changed = true;
          return { ...stop, color: next };
        });
        if (!changed) return paint;
        edited = true;
        return { ...paint, stops, color: paint.color.trim().toLowerCase() === target ? next : paint.color };
      });
      if (edited) fills = mapped;
    }
    if (strokes?.length) {
      let changed = false;
      const mapped = strokes.map((stroke) => {
        if (stroke.color.trim().toLowerCase() !== target) return stroke;
        changed = true;
        return { ...stroke, color: next };
      });
      if (changed) {
        strokes = mapped;
        edited = true;
      }
    }
    if (edited) patches.push({ id, node: { ...node, fills: fills ?? node.fills, strokes: strokes ?? node.strokes } });
    for (const childId of node.children) walk(childId);
  };
  for (const id of ids) walk(id);
  return patches;
}

/** 计数：选区子树里有多少层用了某颜色（用于面板副标题）。 */
export function countLayersWithColor(doc: GromaDoc, ids: string[], color: string): number {
  const target = color.trim().toLowerCase();
  let layers = 0;
  const seen = new Set<string>();
  const walk = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    const node = doc.nodes[id];
    if (!node) return;
    if (node.type === 'page') {
      for (const childId of node.children) walk(childId);
      return;
    }
    const hit = (node.fills ?? []).some((paint) => {
      if (paint.visible === false) return false;
      if (paint.type === 'solid') return paint.color.trim().toLowerCase() === target;
      if (paint.type === 'pattern') {
        return paint.color.trim().toLowerCase() === target || paint.background.trim().toLowerCase() === target;
      }
      return (paint.stops ?? []).some((stop) => stop.color.trim().toLowerCase() === target);
    }) || (node.strokes ?? []).some((stroke) => stroke.color.trim().toLowerCase() === target);
    if (hit) layers += 1;
    for (const childId of node.children) walk(childId);
  };
  for (const id of ids) walk(id);
  return layers;
}

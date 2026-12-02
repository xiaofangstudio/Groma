import { describe, expect, it } from 'vitest';
import { scaleSelectionPatches } from './scale';
import type { GromaDoc, SceneNode } from './types';

function node(id: string, type: SceneNode['type'], parentId: string, x: number, y: number, w: number, h: number, extra: Partial<SceneNode> = {}): SceneNode {
  return {
    id,
    type,
    name: id,
    parentId,
    children: [],
    x,
    y,
    w,
    h,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    clipContent: false,
    fills: [],
    strokes: [],
    ...extra,
  } as unknown as SceneNode;
}

function docOf(nodes: SceneNode[]): GromaDoc {
  const map: Record<string, SceneNode> = {};
  for (const item of nodes) map[item.id] = item;
  const page = { ...node('page', 'page', undefined as unknown as string, 0, 0, 0, 0), children: ['frame'] };
  page.parentId = null;
  map.page = page;
  return { id: 'doc', name: 'doc', pages: [{ id: 'page', name: '页', rootId: 'page', background: '#fff' }], nodes: map, assets: {} } as unknown as GromaDoc;
}

function patchMap(patches: Array<{ id: string; patch: Record<string, unknown> }>) {
  return Object.fromEntries(patches.map((item) => [item.id, item.patch]));
}

describe('Scale 工具缩放', () => {
  it('按锚点缩放位置尺寸，并带走圆角、描边、文字与自动布局', () => {
    const frame = node('frame', 'frame', 'page', 100, 100, 200, 100, {
      cornerRadius: 20,
      strokes: [{ color: '#000', opacity: 1, width: 2, dash: [4, 2], cap: 'butt', join: 'miter' }],
      effects: [{ type: 'drop-shadow', x: 2, y: 4, blur: 6, color: '#000', opacity: 0.2, visible: true }],
      layout: {
        mode: 'horizontal',
        gap: 10,
        padding: { top: 5, right: 5, bottom: 5, left: 5 },
        align: 'center',
        justify: 'start',
        hug: false,
      },
      children: ['text'],
    });
    const text = node('text', 'text', 'frame', 10, 20, 50, 30, {
      fontSize: 12,
      letterSpacing: 1,
      lineHeight: 16,
    });
    frame.children = ['text'];
    const doc = docOf([frame, text]);
    const patches = patchMap(scaleSelectionPatches(doc, ['frame'], 2, { x: 100, y: 100 }) as never);
    expect(patches.frame).toMatchObject({ x: 100, y: 100, w: 400, h: 200, cornerRadius: 40 });
    expect(patches.frame.strokes).toEqual([
      { color: '#000', opacity: 1, width: 4, dash: [8, 4], cap: 'butt', join: 'miter' },
    ]);
    expect(patches.frame.effects).toEqual([
      { type: 'drop-shadow', x: 4, y: 8, blur: 12, color: '#000', opacity: 0.2, visible: true },
    ]);
    expect(patches.frame.layout).toMatchObject({ gap: 20, padding: { top: 10, right: 10, bottom: 10, left: 10 } });
    expect(patches.text).toMatchObject({ x: 20, y: 40, w: 100, h: 60, fontSize: 24, letterSpacing: 2, lineHeight: 32 });
  });

  it('父子同选时只缩顶层一次', () => {
    const frame = node('frame', 'frame', 'page', 0, 0, 100, 100, { children: ['rect'] });
    const rect = node('rect', 'rect', 'frame', 10, 10, 20, 20);
    const doc = docOf([frame, rect]);
    const patches = scaleSelectionPatches(doc, ['frame', 'rect'], 2, { x: 0, y: 0 });
    expect(patches.map((item) => item.id)).toEqual(['frame', 'rect']);
    expect(patches.find((item) => item.id === 'rect')?.patch).toMatchObject({ x: 20, y: 20, w: 40, h: 40 });
  });

  it('跳过锁定节点与非法倍数', () => {
    const locked = node('locked', 'rect', 'page', 0, 0, 10, 10, { locked: true });
    const doc = docOf([locked]);
    expect(scaleSelectionPatches(doc, ['locked'], 2, { x: 0, y: 0 })).toEqual([]);
    expect(scaleSelectionPatches(doc, ['locked'], 0, { x: 0, y: 0 })).toEqual([]);
  });

  it('组件实例只缩本体，不缩内部图层', () => {
    const instance = node('instance', 'frame', 'page', 0, 0, 100, 100, { componentOf: 'master', children: ['inner'] });
    const inner = node('inner', 'text', 'instance', 10, 10, 40, 20, { fontSize: 12 });
    const doc = docOf([instance, inner]);
    const patches = scaleSelectionPatches(doc, ['instance'], 2, { x: 0, y: 0 });
    expect(patches).toHaveLength(1);
    expect(patches[0].patch).toMatchObject({ w: 200, h: 200 });
    expect(patches.find((item) => item.id === 'inner')).toBeUndefined();
  });
});

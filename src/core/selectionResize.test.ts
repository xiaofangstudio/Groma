import { describe, expect, it } from 'vitest';
import { createDoc } from './doc';
import { multiResizeEligible, scaleSelectionRects } from './selectionResize';
import type { GromaDoc, SceneNode } from './types';

function shape(id: string, x: number, y: number, w: number, h: number, extra: Partial<SceneNode> = {}): SceneNode {
  return {
    id,
    type: 'rect',
    name: id,
    parentId: 'root',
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
    fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
    strokes: [],
    cornerRadius: 0,
    ...extra,
  };
}

function multiDoc(): GromaDoc {
  const doc = createDoc('多选缩放', 900, 600);
  const root = doc.nodes[doc.pages[0].rootId];
  const ids = ['a', 'b', 'c'];
  root.children = ids;
  doc.nodes.a = shape('a', 0, 0, 100, 50);
  doc.nodes.b = shape('b', 150, 20, 100, 50);
  doc.nodes.c = shape('c', 300, 40, 100, 50);
  return doc;
}

describe('多选整体缩放', () => {
  it('只允许未锁定、未旋转、非自动布局的叶子形状', () => {
    const doc = multiDoc();
    expect(multiResizeEligible(doc, ['a', 'b', 'c'])).toBe(true);
    expect(multiResizeEligible(doc, ['a'])).toBe(false);
    doc.nodes.b = { ...doc.nodes.b, locked: true };
    expect(multiResizeEligible(doc, ['a', 'b', 'c'])).toBe(false);
    doc.nodes.b = { ...doc.nodes.b, locked: false, rotation: 12 };
    expect(multiResizeEligible(doc, ['a', 'b', 'c'])).toBe(false);
    doc.nodes.b = { ...doc.nodes.b, rotation: 0, type: 'group' };
    expect(multiResizeEligible(doc, ['a', 'b', 'c'])).toBe(false);
    doc.nodes.b = shape('b', 150, 20, 100, 50, { parentId: 'layout' });
    doc.nodes.layout = shape('layout', 0, 0, 500, 300, {
      layout: {
        mode: 'horizontal',
        gap: 10,
        padding: { top: 0, right: 0, bottom: 0, left: 0 },
        align: 'start',
        justify: 'start',
        hug: false,
      },
    });
    expect(multiResizeEligible(doc, ['a', 'b', 'c'])).toBe(false);
  });

  it('按外接框比例同时改位置与宽高', () => {
    const items = [
      { id: 'a', x: 0, y: 0, w: 100, h: 50 },
      { id: 'b', x: 150, y: 20, w: 100, h: 50 },
      { id: 'c', x: 300, y: 40, w: 100, h: 50 },
    ];
    const result = scaleSelectionRects(items, { x: 0, y: 0, w: 400, h: 90 }, { x: 100, y: 200, w: 800, h: 180 });
    expect(result[0]).toEqual({ id: 'a', x: 100, y: 200, w: 200, h: 100 });
    expect(result[1]).toEqual({ id: 'b', x: 400, y: 240, w: 200, h: 100 });
    expect(result[2]).toEqual({ id: 'c', x: 700, y: 280, w: 200, h: 100 });
  });

  it('缩到极小时宽高不低于 1', () => {
    const result = scaleSelectionRects(
      [{ id: 'a', x: 0, y: 0, w: 100, h: 50 }],
      { x: 0, y: 0, w: 100, h: 50 },
      { x: 0, y: 0, w: 1, h: 1 },
    );
    expect(result[0].w).toBe(1);
    expect(result[0].h).toBe(1);
  });
});

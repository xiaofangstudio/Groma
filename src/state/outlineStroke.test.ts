import { beforeEach, describe, expect, it } from 'vitest';
import { editor, getState } from './editor';

function rootId(): string {
  const s = getState();
  return s.doc.nodes[s.doc.pages[0].rootId].id;
}

describe('描边转轮廓命令', () => {
  beforeEach(() => {
    editor.newDoc('转轮廓');
  });

  it('生成可绘制的路径节点，原图层只去掉那条描边，且可一步撤销', () => {
    const rect = editor.addNode({
      type: 'rect',
      parentId: rootId(),
      x: 40,
      y: 40,
      w: 120,
      h: 80,
      strokes: [{ color: '#221C00', opacity: 1, width: 6, dash: [], cap: 'butt', join: 'miter', align: 'center' }],
    });
    expect(rect).toBeTruthy();
    editor.select(rect as string);

    const made = editor.outlineStroke();
    expect(made).toBe(1);

    const s = getState();
    const outline = s.doc.nodes[s.selectedIds[0]];
    expect(outline.type).toBe('path');
    expect(outline.name).toContain('描边');
    expect(outline.pathData?.length ?? 0).toBeGreaterThan(20);
    expect(outline.pathContours?.length ?? 0).toBeGreaterThan(0);
    expect(outline.pathAnchors?.length ?? 0).toBeGreaterThan(3);
    expect(outline.fills?.length).toBe(1);
    expect(outline.fillRule).toBe('evenodd');
    expect(outline.strokes?.length).toBe(0);
    expect(s.doc.nodes[rect as string].strokes?.length).toBe(0);

    // 新节点紧跟原图层，位置尺寸不变
    const parent = s.doc.nodes[outline.parentId as string];
    expect(parent.children.indexOf(outline.id)).toBe(parent.children.indexOf(rect as string) + 1);
    expect(outline.w).toBe(120);
    expect(outline.h).toBe(80);

    editor.undo();
    expect(getState().doc.nodes[outline.id]).toBeUndefined();
    expect(getState().doc.nodes[rect as string].strokes?.length).toBe(1);
  });

  it('虚线描边转成多段填充轮廓，原图层描边被清掉', () => {
    const rect = editor.addNode({
      type: 'rect',
      parentId: rootId(),
      x: 0,
      y: 0,
      w: 60,
      h: 60,
      strokes: [{ color: '#221C00', opacity: 1, width: 4, dash: [4, 4], cap: 'butt', join: 'miter', align: 'center' }],
    });
    editor.select(rect as string);
    expect(editor.outlineStroke()).toBe(1);
    const s = getState();
    const outline = s.doc.nodes[s.selectedIds[0]];
    expect(outline.type).toBe('path');
    expect(outline.pathContours?.length ?? 0).toBeGreaterThan(1);
    expect(outline.fills?.length).toBe(1);
    expect(s.doc.nodes[rect as string].strokes?.length).toBe(0);
    editor.undo();
    expect(getState().doc.nodes[rect as string].strokes?.length).toBe(1);
  });
});

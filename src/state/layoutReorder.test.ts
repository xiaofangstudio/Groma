import { beforeEach, describe, expect, it } from 'vitest';
import { editor, getState } from './editor';

describe('自动布局重排撤销', () => {
  beforeEach(() => {
    editor.newDoc('重排撤销');
  });

  it('一次拖拽重排后可一步撤销', () => {
    const root = getState().doc.nodes[getState().doc.pages[0].rootId];
    const frame = editor.addNode({ type: 'frame', parentId: root.id, x: 0, y: 0, w: 300, h: 100 });
    editor.applyPatch(frame, { layout: { mode: 'horizontal', gap: 10, padding: { top: 0, right: 0, bottom: 0, left: 0 }, align: 'start', justify: 'start', hug: false } });
    const a = editor.addNode({ type: 'rect', parentId: frame, x: 0, y: 0, w: 80, h: 80 });
    const b = editor.addNode({ type: 'rect', parentId: frame, x: 90, y: 0, w: 80, h: 80 });
    const c = editor.addNode({ type: 'rect', parentId: frame, x: 180, y: 0, w: 80, h: 80 });
    expect(getState().doc.nodes[frame].children).toEqual([a, b, c]);

    editor.select(c);
    editor.beginLayoutReorder(c);
    editor.reorderLayoutChild(c, 0);
    editor.endLayoutReorder();
    expect(getState().doc.nodes[frame].children).toEqual([c, a, b]);

    editor.undo();
    expect(getState().doc.nodes[frame].children).toEqual([a, b, c]);
  });
});

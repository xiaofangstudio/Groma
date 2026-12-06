import { beforeEach, describe, expect, it } from 'vitest';
import { editor, getState } from './editor';

describe('图层颜色标签', () => {
  beforeEach(() => {
    editor.newDoc('颜色标签验收');
  });

  it('按颜色标签选中同页全部同色图层', () => {
    const root = getState().doc.nodes[getState().doc.pages[0].rootId];
    const a = editor.addNode({ type: 'rect', parentId: root.id, x: 0, y: 0, w: 80, h: 80 });
    const b = editor.addNode({ type: 'rect', parentId: root.id, x: 100, y: 0, w: 80, h: 80 });
    const c = editor.addNode({ type: 'rect', parentId: root.id, x: 200, y: 0, w: 80, h: 80 });
    editor.applyPatch(a, { labelColor: '#F24822' });
    editor.applyPatch(c, { labelColor: '#F24822' });
    editor.applyPatch(b, { labelColor: '#2563EB' });

    editor.select(a);
    expect(editor.selectAllWithSameLabelColor()).toBe(true);
    expect(new Set(getState().selectedIds)).toEqual(new Set([a, c]));
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { editor, getState } from './editor';

describe('选择同类型图层', () => {
  beforeEach(() => {
    editor.newDoc('同类型选择验收');
  });

  it('跨嵌套层级选中同类型图层，跳过隐藏与锁定', () => {
    const root = getState().doc.nodes[getState().doc.pages[0].rootId];
    const frame = editor.addNode({ type: 'frame', parentId: root.id, x: 0, y: 0, w: 400, h: 300 });
    const outer = editor.addNode({ type: 'rect', parentId: root.id, x: 500, y: 0, w: 80, h: 80 });
    const nested = editor.addNode({ type: 'rect', parentId: frame, x: 20, y: 20, w: 80, h: 80 });
    const hidden = editor.addNode({ type: 'rect', parentId: frame, x: 120, y: 20, w: 80, h: 80 });
    const locked = editor.addNode({ type: 'rect', parentId: root.id, x: 600, y: 0, w: 80, h: 80 });
    const ellipse = editor.addNode({ type: 'ellipse', parentId: root.id, x: 700, y: 0, w: 80, h: 80 });
    editor.applyPatch(hidden, { visible: false });
    editor.applyPatch(locked, { locked: true });

    editor.select(outer);
    editor.selectSameType();
    expect(new Set(getState().selectedIds)).toEqual(new Set([outer, nested]));

    editor.select(ellipse);
    editor.selectSameType();
    expect(getState().selectedIds).toEqual([ellipse]);
  });

  it('没有可扩展的选区时保持原样', () => {
    editor.clearSelection();
    editor.selectSameType();
    expect(getState().selectedIds).toEqual([]);
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { editor, getState, historyEntryLabel } from './editor';

describe('撤销栈可读名称', () => {
  beforeEach(() => {
    editor.newDoc('撤销命名验收');
  });

  it('新建、改属性、删除都能给出人话标签', () => {
    const root = getState().doc.pages[0].rootId;
    const id = editor.addNode({ type: 'rect', parentId: root, x: 0, y: 0, w: 80, h: 80 });
    const added = getState().past[getState().past.length - 1];
    expect(historyEntryLabel(added)).toBe('新建「矩形 1」');

    editor.applyPatch(id, { x: 40 });
    const patched = getState().past[getState().past.length - 1];
    expect(historyEntryLabel(patched)).toContain('矩形 1');

    editor.deleteSelected();
    const deleted = getState().past[getState().past.length - 1];
    expect(historyEntryLabel(deleted)).toContain('删除');
  });

  it('空栈不产生标签', () => {
    editor.newDoc('空栈');
    expect(historyEntryLabel(undefined)).toBe('');
  });
});

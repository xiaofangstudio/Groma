import { beforeEach, describe, expect, it } from 'vitest';
import { editor, getState } from './editor';
import { absoluteRect } from '../core/geometry';

describe('跨页拖拽图层', () => {
  beforeEach(() => {
    editor.newDoc('跨页拖拽验收');
  });

  it('挪到另一页根层后屏幕绝对位置不变，并且可以一步撤销', () => {
    const doc = getState().doc;
    const root = doc.nodes[doc.pages[0].rootId];
    const frame = editor.addNode({ type: 'frame', parentId: root.id, x: 180, y: 120, w: 400, h: 300 });
    const rect = editor.addNode({ type: 'rect', parentId: frame, x: 40, y: 30, w: 80, h: 60 });
    const beforeRect = absoluteRect(getState().doc, rect);

    const page2 = editor.addPage();
    const page2Root = getState().doc.nodes[getState().doc.pages.find((page) => page.id === page2)!.rootId];
    expect(getState().doc.nodes[rect].parentId).toBe(frame);

    editor.moveNodeToPage(rect, page2);
    const moved = getState().doc.nodes[rect];
    expect(moved.parentId).toBe(page2Root.id);
    expect(getState().doc.nodes[page2Root.id].children).toContain(rect);
    const afterRect = absoluteRect(getState().doc, rect);
    expect(Math.round(afterRect.x)).toBe(Math.round(beforeRect.x));
    expect(Math.round(afterRect.y)).toBe(Math.round(beforeRect.y));

    editor.undo();
    const restored = getState().doc.nodes[rect];
    expect(restored.parentId).toBe(frame);
    expect(getState().doc.nodes[frame].children).toContain(rect);
  });

  it('拒绝页面根节点和同页根层的无效移动', () => {
    const page2 = editor.addPage();
    const page2Root = getState().doc.nodes[getState().doc.pages.find((page) => page.id === page2)!.rootId];
    const rect = editor.addNode({ type: 'rect', parentId: page2Root.id, x: 0, y: 0, w: 40, h: 40 });
    const past = getState().past.length;
    editor.moveNodeToPage(rect, page2);
    expect(getState().past.length).toBe(past);
    editor.moveNodeToPage(page2Root.id, page2);
    expect(getState().past.length).toBe(past);
  });
});

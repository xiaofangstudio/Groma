import { beforeEach, describe, expect, it } from 'vitest';
import { editor, getState } from './editor';

function rootId(): string {
  const s = getState();
  return s.doc.nodes[s.doc.pages[0].rootId].id;
}

function frameWithChildren(): { frame: string; a: string; b: string; c: string } {
  const frame = editor.addNode({ type: 'frame', parentId: rootId(), x: 0, y: 0, w: 300, h: 200 });
  const a = editor.addNode({ type: 'rect', parentId: frame, x: 10, y: 10, w: 40, h: 40 });
  const b = editor.addNode({ type: 'rect', parentId: frame, x: 60, y: 10, w: 40, h: 40 });
  const c = editor.addNode({ type: 'rect', parentId: frame, x: 110, y: 10, w: 40, h: 40 });
  return { frame, a, b, c };
}

describe('第二批十项 Figma 编辑能力', () => {
  beforeEach(() => {
    editor.newDoc('第二批教程验收');
  });

  it('粘贴并替换保留位置、替换内容并一步撤销', () => {
    const source = editor.addNode({ type: 'rect', parentId: rootId(), x: 10, y: 10, w: 40, h: 40 });
    const target = editor.addNode({ type: 'rect', parentId: rootId(), x: 200, y: 160, w: 80, h: 60 });
    editor.applyPatch(source, { fills: [{ type: 'solid', color: '#F2B705', opacity: 1 }] });
    editor.applyPatch(target, { fills: [{ type: 'solid', color: '#221C00', opacity: 1 }] });
    editor.select(source);
    expect(editor.copySelected()).toBe(true);
    editor.select(target);
    expect(editor.pasteToReplace()).toBe(true);
    const replaced = getState().selectedIds[0];
    expect(replaced).not.toBe(target);
    expect(getState().doc.nodes[target]).toBeUndefined();
    expect(getState().doc.nodes[replaced].x).toBe(200);
    expect(getState().doc.nodes[replaced].y).toBe(160);
    expect(getState().doc.nodes[replaced].fills[0].color).toBe('#F2B705');
    editor.undo();
    expect(getState().doc.nodes[target]).toBeTruthy();
    expect(getState().doc.nodes[replaced]).toBeUndefined();
  });

  it('按描边选中相同图层', () => {
    const a = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 40, h: 40 });
    const b = editor.addNode({ type: 'rect', parentId: rootId(), x: 50, y: 0, w: 40, h: 40 });
    const c = editor.addNode({ type: 'rect', parentId: rootId(), x: 100, y: 0, w: 40, h: 40 });
    const stroke = [{ color: '#221C00', opacity: 1, width: 2, dash: [], cap: 'butt' as const, join: 'miter' as const }];
    editor.applyPatch(a, { strokes: stroke });
    editor.applyPatch(b, { strokes: stroke });
    editor.applyPatch(c, { strokes: [{ ...stroke[0], width: 6 }] });
    editor.select(a);
    expect(editor.selectAllWithSameStroke()).toBe(true);
    expect(getState().selectedIds.sort()).toEqual([a, b].sort());
  });

  it('按效果选中相同图层', () => {
    const a = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 40, h: 40 });
    const b = editor.addNode({ type: 'rect', parentId: rootId(), x: 50, y: 0, w: 40, h: 40 });
    const c = editor.addNode({ type: 'rect', parentId: rootId(), x: 100, y: 0, w: 40, h: 40 });
    const shadow = [{ type: 'drop-shadow' as const, x: 0, y: 4, blur: 12, color: '#000000', opacity: 0.25, visible: true }];
    editor.applyPatch(a, { effects: shadow });
    editor.applyPatch(b, { effects: shadow });
    editor.applyPatch(c, { effects: [] });
    editor.select(a);
    expect(editor.selectAllWithSameEffect()).toBe(true);
    expect(getState().selectedIds.sort()).toEqual([a, b].sort());
  });

  it('按字体选中相同文本图层', () => {
    const a = editor.addNode({ type: 'text', parentId: rootId(), x: 0, y: 0, w: 120, h: 30 });
    const b = editor.addNode({ type: 'text', parentId: rootId(), x: 0, y: 40, w: 120, h: 30 });
    const c = editor.addNode({ type: 'text', parentId: rootId(), x: 0, y: 80, w: 120, h: 30 });
    editor.applyPatch(a, { text: '标题 A', fontFamily: 'Inter', fontWeight: 700, italic: false });
    editor.applyPatch(b, { text: '标题 B', fontFamily: 'Inter', fontWeight: 700, italic: false });
    editor.applyPatch(c, { text: '正文', fontFamily: 'Inter', fontWeight: 400, italic: false });
    editor.select(a);
    expect(editor.selectAllWithSameFont()).toBe(true);
    expect(getState().selectedIds.sort()).toEqual([a, b].sort());
  });

  it('按同名同类型选中匹配图层', () => {
    const a = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 40, h: 40 });
    const b = editor.addNode({ type: 'rect', parentId: rootId(), x: 50, y: 0, w: 60, h: 60 });
    const c = editor.addNode({ type: 'rect', parentId: rootId(), x: 100, y: 0, w: 40, h: 40 });
    editor.renameNode(a, '卡片');
    editor.renameNode(b, '卡片');
    editor.renameNode(c, '按钮');
    editor.select(a);
    expect(editor.selectMatchingLayers()).toBe(true);
    expect(getState().selectedIds.sort()).toEqual([a, b].sort());
  });

  it('反选当前页未选中的顶层图层', () => {
    const a = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 40, h: 40 });
    editor.addNode({ type: 'rect', parentId: rootId(), x: 50, y: 0, w: 40, h: 40 });
    editor.addNode({ type: 'rect', parentId: rootId(), x: 100, y: 0, w: 40, h: 40 });
    editor.select(a);
    expect(editor.selectInverse()).toBe(true);
    const expected = getState().doc.nodes[rootId()].children.filter((id) => id !== a);
    expect(getState().selectedIds.sort()).toEqual(expected.sort());
  });

  it('选中同父级所有兄弟层', () => {
    const { a, b, c } = frameWithChildren();
    editor.select(b);
    expect(editor.selectAllSiblings()).toBe(true);
    expect(getState().selectedIds.sort()).toEqual([a, b, c].sort());
  });

  it('选中父级图层', () => {
    const { frame, b } = frameWithChildren();
    editor.select(b);
    expect(editor.selectParentLayer()).toBe(true);
    expect(getState().selectedIds).toEqual([frame]);
  });

  it('Tab / Shift+Tab 切换兄弟层', () => {
    const { a, b, c } = frameWithChildren();
    editor.select(b);
    expect(editor.selectSibling('next')).toBe(true);
    expect(getState().selectedIds).toEqual([a]);
    editor.select(b);
    expect(editor.selectSibling('previous')).toBe(true);
    expect(getState().selectedIds).toEqual([c]);
  });

  it('反转所选同级图层的堆叠顺序', () => {
    const { frame, a, b, c } = frameWithChildren();
    editor.selectMany([a, b]);
    expect(editor.reverseSelectedOrder()).toBe(true);
    expect(getState().doc.nodes[frame].children).toEqual([b, a, c]);
    editor.undo();
    expect(getState().doc.nodes[frame].children).toEqual([a, b, c]);
  });
});

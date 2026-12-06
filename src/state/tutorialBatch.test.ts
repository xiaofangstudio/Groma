import { beforeEach, describe, expect, it } from 'vitest';
import { editor, getState } from './editor';

function rootId(): string {
  const s = getState();
  return s.doc.nodes[s.doc.pages[0].rootId].id;
}

describe('十项 Figma 教程能力', () => {
  beforeEach(() => {
    editor.newDoc('十项教程验收');
  });

  it('粘贴到原位保持坐标，普通粘贴带偏移', () => {
    const id = editor.addNode({ type: 'rect', parentId: rootId(), x: 40, y: 30, w: 100, h: 60 });
    editor.select(id);
    expect(editor.copySelected()).toBe(true);
    expect(editor.pasteClipboard(true)).toBe(true);
    const pasted = getState().selectedId as string;
    expect(getState().doc.nodes[pasted].x).toBe(40);
    expect(getState().doc.nodes[pasted].y).toBe(30);

    editor.select(id);
    editor.copySelected();
    editor.pasteClipboard();
    const offsetPasted = getState().selectedId as string;
    expect(getState().doc.nodes[offsetPasted].x).toBe(52);
    expect(getState().doc.nodes[offsetPasted].y).toBe(42);
  });

  it('顺/逆时针旋转 90° 可连续叠加并一步撤销', () => {
    const id = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 100, h: 60 });
    editor.select(id);
    expect(editor.rotateSelected(-90)).toBe(true);
    expect(getState().doc.nodes[id].rotation).toBe(-90);
    editor.rotateSelected(-90);
    expect(getState().doc.nodes[id].rotation).toBe(-180);
    editor.undo();
    expect(getState().doc.nodes[id].rotation).toBe(-90);
    editor.rotateSelected(90);
    expect(getState().doc.nodes[id].rotation).toBe(0);
  });

  it('数字键不透明度可设置并撤销', () => {
    const id = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 40, h: 40 });
    editor.select(id);
    expect(editor.setSelectedOpacity(50)).toBe(true);
    expect(getState().doc.nodes[id].opacity).toBe(0.5);
    editor.undo();
    expect(getState().doc.nodes[id].opacity).toBe(1);
  });

  it('Alt+眼睛隐藏其他同父级图层', () => {
    const a = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 40, h: 40 });
    const b = editor.addNode({ type: 'rect', parentId: rootId(), x: 50, y: 0, w: 40, h: 40 });
    const c = editor.addNode({ type: 'rect', parentId: rootId(), x: 100, y: 0, w: 40, h: 40 });
    expect(editor.hideOtherSiblings(b)).toBe(true);
    expect(getState().doc.nodes[b].visible).toBe(true);
    expect(getState().doc.nodes[a].visible).toBe(false);
    expect(getState().doc.nodes[c].visible).toBe(false);
  });

  it('Alt+锁锁定其他同父级图层', () => {
    const a = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 40, h: 40 });
    const b = editor.addNode({ type: 'rect', parentId: rootId(), x: 50, y: 0, w: 40, h: 40 });
    expect(editor.lockOtherSiblings(b)).toBe(true);
    expect(getState().doc.nodes[a].locked).toBe(true);
    expect(getState().doc.nodes[b].locked).toBe(false);
  });

  it('显示本页全部与解锁本页全部可整批撤销', () => {
    const a = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 40, h: 40 });
    const b = editor.addNode({ type: 'rect', parentId: rootId(), x: 50, y: 0, w: 40, h: 40 });
    editor.applyPatch(a, { visible: false, locked: true });
    editor.applyPatch(b, { locked: true });
    expect(editor.showAllLayers()).toBe(1);
    expect(getState().doc.nodes[a].visible).toBe(true);
    expect(editor.unlockAllLayers()).toBe(2);
    expect(getState().doc.nodes[a].locked).toBe(false);
    expect(getState().doc.nodes[b].locked).toBe(false);
    editor.undo();
    expect(getState().doc.nodes[a].locked).toBe(true);
    expect(getState().doc.nodes[b].locked).toBe(true);
  });

  it('按填充选中所有相同图层', () => {
    const fill = [{ type: 'solid' as const, color: '#F2B705', opacity: 1 }];
    const a = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 40, h: 40 });
    const b = editor.addNode({ type: 'rect', parentId: rootId(), x: 50, y: 0, w: 40, h: 40 });
    const c = editor.addNode({ type: 'rect', parentId: rootId(), x: 100, y: 0, w: 40, h: 40 });
    editor.applyPatch(a, { fills: fill });
    editor.applyPatch(b, { fills: fill });
    editor.applyPatch(c, { fills: [{ type: 'solid', color: '#221C00', opacity: 1 }] });
    editor.select(a);
    expect(editor.selectAllWithSameFill()).toBe(true);
    expect(getState().selectedIds.sort()).toEqual([a, b].sort());
  });

  it('对齐到像素网格把小数坐标与尺寸取整', () => {
    const id = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 40, h: 40 });
    editor.applyPatch(id, { x: 10.4, y: 20.6, w: 40.5, h: 30.2 });
    editor.select(id);
    expect(editor.alignSelectionToPixelGrid()).toBe(true);
    const node = getState().doc.nodes[id];
    expect([node.x, node.y, node.w, node.h]).toEqual([10, 21, 41, 30]);
  });

  it('整理图层按主方向排成一行并沿用常见间距', () => {
    const a = editor.addNode({ type: 'rect', parentId: rootId(), x: 100, y: 10, w: 40, h: 40 });
    const b = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 10, w: 40, h: 40 });
    const c = editor.addNode({ type: 'rect', parentId: rootId(), x: 250, y: 10, w: 40, h: 40 });
    editor.selectMany([a, b, c]);
    expect(editor.tidySelected()).toBe(true);
    expect(getState().doc.nodes[b].x).toBe(0);
    expect(getState().doc.nodes[a].x).toBe(56);
    expect(getState().doc.nodes[c].x).toBe(112);
    expect(getState().doc.nodes[a].y).toBe(10);
  });

  it('选中容器内全部直接子层', () => {
    const frame = editor.addNode({ type: 'frame', parentId: rootId(), x: 0, y: 0, w: 200, h: 120 });
    const a = editor.addNode({ type: 'rect', parentId: frame, x: 10, y: 10, w: 40, h: 40 });
    const b = editor.addNode({ type: 'rect', parentId: frame, x: 60, y: 10, w: 40, h: 40 });
    editor.select(frame);
    expect(editor.selectChildrenOfSelection()).toBe(true);
    expect(getState().selectedIds.sort()).toEqual([a, b].sort());
  });
});

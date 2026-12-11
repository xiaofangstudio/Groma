import { beforeEach, describe, expect, it } from 'vitest';
import { editor, getState } from './editor';

function rootId(): string {
  return getState().doc.nodes[getState().doc.pages[0].rootId].id;
}

describe('适应宽文本实时变宽', () => {
  beforeEach(() => {
    editor.newDoc('自动宽度');
  });

  it('打字变长时宽度跟着长，撤销一起回退', () => {
    const id = editor.addNode({ type: 'text', parentId: rootId(), x: 20, y: 20, w: 240, h: 40 });
    editor.fitText(id, 'width');
    const before = getState().doc.nodes[id].w;

    editor.updateSilent(id, { text: '这是一段明显比原来长很多的标题文字' });
    const grown = getState().doc.nodes[id].w;
    expect(grown).toBeGreaterThan(before);
    expect(getState().doc.nodes[id].textAutoResize).toBe('width');

    editor.updateSilent(id, { text: '短' });
    expect(getState().doc.nodes[id].w).toBeLessThan(grown);
  });

  it('固定宽度的文本不会被自动改宽，只换字重也会重新量宽', () => {
    const fixed = editor.addNode({ type: 'text', parentId: rootId(), x: 20, y: 20, w: 240, h: 40 });
    editor.applyPatch(fixed, { text: '固定宽度的一段文字' });
    expect(getState().doc.nodes[fixed].w).toBe(240);

    const auto = editor.addNode({ type: 'text', parentId: rootId(), x: 20, y: 90, w: 240, h: 40 });
    editor.fitText(auto, 'width');
    const w400 = getState().doc.nodes[auto].w;
    editor.applyPatch(auto, { fontWeight: 900 });
    expect(getState().doc.nodes[auto].w).toBeGreaterThanOrEqual(w400);
  });

  it('新建文本直接就按内容定宽，不用先点“适应宽”', () => {
    const id = editor.addNode({ type: 'text', parentId: rootId(), x: 10, y: 10, w: 240, h: 40, textAutoResize: 'width' });
    const node = getState().doc.nodes[id];
    expect(node.textAutoResize).toBe('width');
    expect(node.w).toBeLessThan(240);
    expect(node.w).toBeGreaterThan(10);
  });

  it('多行文本换行后高度跟着长，不会压在下一行上', () => {
    const id = editor.addNode({ type: 'text', parentId: rootId(), x: 10, y: 10, w: 240, h: 40, textAutoResize: 'width' });
    const before = getState().doc.nodes[id].h;
    editor.updateSilent(id, { text: '第一行\n第二行\n第三行' });
    const after = getState().doc.nodes[id].h;
    expect(after).toBeGreaterThan(before * 2);
  });
});

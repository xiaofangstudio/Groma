import { beforeEach, describe, expect, it } from 'vitest';
import { editor, getState } from './editor';

function rootId(): string {
  return getState().doc.nodes[getState().doc.pages[0].rootId].id;
}

describe('适应高文本按固定宽度折行', () => {
  beforeEach(() => {
    editor.newDoc('自动高度');
  });

  it('窄框里加字变多行时只长高，宽度不动', () => {
    const id = editor.addNode({ type: 'text', parentId: rootId(), x: 20, y: 20, w: 120, h: 32, text: '短' });
    editor.fitText(id, 'height');
    const before = getState().doc.nodes[id];
    expect(before.textAutoResize).toBe('height');
    const h0 = before.h;

    editor.updateSilent(id, { text: '这是一段会在窄框里折成很多行的说明文字，用来验证自动高度' });
    const after = getState().doc.nodes[id];
    expect(after.w).toBe(120);
    expect(after.h).toBeGreaterThan(h0);
  });

  it('改字号或行高也会按折行结果重新算高', () => {
    const id = editor.addNode({ type: 'text', parentId: rootId(), x: 20, y: 20, w: 120, h: 32, text: '自动高度的一段文字内容' });
    editor.fitText(id, 'height');
    const h0 = getState().doc.nodes[id].h;
    editor.applyPatch(id, { fontSize: 40 });
    expect(getState().doc.nodes[id].h).toBeGreaterThan(h0);
  });

  it('“适应高”按钮直接按当前宽度折行，不会把窄框撑宽', () => {
    const id = editor.addNode({ type: 'text', parentId: rootId(), x: 20, y: 20, w: 100, h: 20, text: '很短' });
    editor.fitText(id, 'height');
    const node = getState().doc.nodes[id];
    expect(node.w).toBe(100);
    expect(node.h).toBeGreaterThan(0);
  });
});

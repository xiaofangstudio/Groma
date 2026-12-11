import { beforeEach, describe, expect, it } from 'vitest';
import { editor, getState } from './editor';

function rootId(): string {
  return getState().doc.nodes[getState().doc.pages[0].rootId].id;
}

describe('文本图层自动命名', () => {
  beforeEach(() => {
    editor.newDoc('文本命名');
  });

  it('改文字时默认名跟着首行内容走，可撤销', () => {
    const id = editor.addNode({ type: 'text', parentId: rootId(), x: 20, y: 20, w: 240, h: 40 });
    expect(getState().doc.nodes[id].name).toBe('文本 1');

    editor.applyPatch(id, { text: '价格表\n第二行' });
    expect(getState().doc.nodes[id].name).toBe('价格表');

    editor.undo();
    expect(getState().doc.nodes[id].name).toBe('文本 1');
  });

  it('用户自己起过的名字不会被内容覆盖', () => {
    const id = editor.addNode({ type: 'text', parentId: rootId(), x: 20, y: 20, w: 240, h: 40 });
    editor.renameNode(id, '封面标题');
    editor.applyPatch(id, { text: '另一段文字' });
    expect(getState().doc.nodes[id].name).toBe('封面标题');
  });

  it('边打字边改名的静默更新也生效，空内容保持原名', () => {
    const id = editor.addNode({ type: 'text', parentId: rootId(), x: 20, y: 20, w: 240, h: 40 });
    editor.updateSilent(id, { text: '小方字体' });
    expect(getState().doc.nodes[id].name).toBe('小方字体');

    editor.updateSilent(id, { text: '' });
    expect(getState().doc.nodes[id].name).toBe('小方字体');
  });
});

import { describe, expect, it } from 'vitest';
import type { SceneNode } from './types';
import { caretIndexAt } from './textFit';

function textNode(patch: Partial<SceneNode>): SceneNode {
  return {
    id: 'n1',
    type: 'text',
    name: '文本',
    x: 0,
    y: 0,
    w: 200,
    h: 40,
    text: 'abcdef',
    fontSize: 24,
    fontWeight: 400,
    ...patch,
  } as SceneNode;
}

describe('caretIndexAt', () => {
  it('点在行首给 0，点在行尾外给整行长度', () => {
    const node = textNode({});
    expect(caretIndexAt(node, -50, 2)).toBe(0);
    expect(caretIndexAt(node, 9999, 2)).toBe(6);
  });

  it('多行时按纵向位置落到对应行，索引算上前面换行', () => {
    const node = textNode({ text: 'abc\ndefg' });
    expect(caretIndexAt(node, -50, 2)).toBe(0);
    expect(caretIndexAt(node, 9999, 60)).toBe(8);
  });

  it('空文本不越界', () => {
    const node = textNode({ text: '' });
    expect(caretIndexAt(node, 10, 2)).toBe(0);
  });
});

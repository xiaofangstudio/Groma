import { describe, expect, it } from 'vitest';
import { measureTextBox } from './textFit';
import type { SceneNode } from './types';

function textNode(overrides: Partial<SceneNode> = {}): SceneNode {
  return {
    id: 't',
    type: 'text',
    name: '文本',
    parentId: null,
    children: [],
    x: 0,
    y: 0,
    w: 10,
    h: 10,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    clipContent: false,
    fills: [],
    cornerRadius: 0,
    text: '你好 Groma',
    fontSize: 20,
    lineHeight: 1.5,
    ...overrides,
  };
}

describe('text fit', () => {
  it('单行宽度至少覆盖最长一行，高度按行高计算', () => {
    const size = measureTextBox(textNode());
    expect(size.w).toBeGreaterThan(20);
    expect(size.h).toBeGreaterThan(30);
  });

  it('多行与段距增加自然高度，列表前缀参与宽度', () => {
    const single = measureTextBox(textNode());
    const multi = measureTextBox(textNode({ text: '第一行\n第二行', paragraphSpacing: 6, listStyle: 'number' }));
    expect(multi.h).toBeGreaterThan(single.h);
    expect(multi.w).toBeGreaterThan(20);
  });
});

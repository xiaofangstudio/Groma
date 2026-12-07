import { describe, expect, it } from 'vitest';
import { pickStyle } from './style';
import type { SceneNode } from './types';

function node(extra: Partial<SceneNode> = {}): SceneNode {
  return {
    id: 'n1',
    type: 'rect',
    name: '矩形',
    x: 0,
    y: 0,
    w: 10,
    h: 10,
    opacity: 1,
    ...extra,
  } as SceneNode;
}

describe('复制样式', () => {
  it('只取外观字段，不带几何', () => {
    const style = pickStyle(node({ fills: [{ type: 'solid', color: '#F2B705', opacity: 1 }], opacity: 0.4, cornerRadius: 8, cornerSmoothing: 60, rotation: 30 }));
    expect(style).toMatchObject({ opacity: 0.4, cornerRadius: 8, cornerSmoothing: 60 });
    expect(style).not.toHaveProperty('x');
    expect(style).not.toHaveProperty('rotation');
    expect(style).not.toHaveProperty('name');
  });

  it('未设置的字段不会被写成 undefined', () => {
    const style = pickStyle(node({ cornerRadius: undefined }));
    expect(Object.keys(style ?? {})).not.toContain('cornerRadius');
  });

  it('没有节点时返回 null', () => {
    expect(pickStyle(null)).toBeNull();
  });
});

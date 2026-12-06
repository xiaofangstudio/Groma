import { describe, expect, it } from 'vitest';
import { canCreateStyle, detachedStyleKinds, orderedStyles, splitStyleName, styleApplyPatch, styleFromNode, styleMatchesNode } from './styles';
import type { GromaDoc, SceneNode, Style } from './types';

function node(): SceneNode {
  return {
    id: 'rect-style',
    type: 'rect',
    name: '样式源',
    parentId: 'frame',
    children: [],
    x: 0,
    y: 0,
    w: 100,
    h: 100,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    clipContent: false,
    fills: [
      { type: 'solid', color: '#FF0000', opacity: 0.5 },
      { type: 'solid', color: '#0000FF', opacity: 1 },
    ],
    strokes: [{ color: '#221C00', opacity: 1, width: 2, dash: [], cap: 'butt', join: 'miter' }],
    cornerRadius: 0,
  };
}

describe('命名样式', () => {
  it('从节点创建填充样式，套用时带回绑定和完整多填充', () => {
    const source = node();
    const style = styleFromNode('fill', 'style-1', '品牌红蓝', source);
    expect(style).not.toBeNull();
    expect(canCreateStyle('fill', source)).toBe(true);
    const target = { ...node(), id: 'target', fills: [] };
    const patch = styleApplyPatch(style!, target);
    expect(patch.fills).toHaveLength(2);
    expect(patch.styleRefs).toEqual({ fill: 'style-1' });
    expect(styleMatchesNode(style!, source)).toBe(true);
    expect(styleMatchesNode(style!, target)).toBe(false);
  });

  it('识别直接修改属性时该解除哪类样式', () => {
    expect(detachedStyleKinds({ fills: [] }).sort()).toEqual(['fill']);
    expect(detachedStyleKinds({ strokes: [] }).sort()).toEqual(['stroke']);
    expect(detachedStyleKinds({ effects: [] }).sort()).toEqual(['effect']);
    expect(detachedStyleKinds({ layoutGrids: [] }).sort()).toEqual(['grid']);
    expect(detachedStyleKinds({ fontSize: 18, text: '不改内容' }).sort()).toEqual(['text']);
  });

  it('布局网格可存为样式并整组套用', () => {
    const source = {
      ...node(),
      id: 'frame-grid',
      type: 'frame' as const,
      layoutGrids: [
        { id: 'g1', type: 'columns' as const, visible: true, color: '#FF0000', opacity: 0.2, count: 12, gutter: 16, margin: 24, sectionSize: 8 },
        { id: 'g2', type: 'rows' as const, visible: true, color: '#00FF00', opacity: 0.2, count: 6, gutter: 8, margin: 24, sectionSize: 8 },
      ],
    };
    expect(canCreateStyle('grid', source)).toBe(true);
    expect(canCreateStyle('grid', node())).toBe(false);
    const style = styleFromNode('grid', 'style-grid', '12 列栅格', source);
    expect(style).not.toBeNull();
    const target = { ...source, id: 'target', layoutGrids: [] };
    const patch = styleApplyPatch(style!, target);
    expect(patch.layoutGrids).toHaveLength(2);
    expect(patch.layoutGrids?.[0]).not.toBe(source.layoutGrids[0]);
    expect(patch.styleRefs).toEqual({ grid: 'style-grid' });
    expect(styleMatchesNode(style!, source)).toBe(true);
    expect(styleMatchesNode(style!, target)).toBe(false);
  });

  it('样式命名按斜杠拆分命名空间', () => {
    expect(splitStyleName('按钮/主色/默认')).toEqual({ group: '按钮 / 主色', label: '默认' });
    expect(splitStyleName(' / 表单 / 输入框 / 默认 ')).toEqual({ group: '表单 / 输入框', label: '默认' });
    expect(splitStyleName('品牌红')).toEqual({ group: '', label: '品牌红' });
    expect(splitStyleName('  ')).toEqual({ group: '', label: '' });
  });

  it('styleOrder 优先，未列出的旧样式按名称补在末尾', () => {
    const fill = (id: string, name: string): Style => ({ id, name, kind: 'fill', fills: [] });
    const doc = {
      styles: {
        c: fill('c', '丙'),
        a: fill('a', '甲'),
        b: fill('b', '乙'),
      },
      styleOrder: ['b', 'c'],
    } as unknown as GromaDoc;
    expect(orderedStyles(doc).map((style) => style.id)).toEqual(['b', 'c', 'a']);
  });
});

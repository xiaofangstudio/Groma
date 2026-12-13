import { describe, expect, it } from 'vitest';
import type { SceneNode } from '../core/types';
import { stripForeignRefs } from './crossProject';

function node(extra: Record<string, unknown> = {}): SceneNode {
  return {
    id: 'n1',
    type: 'rect',
    name: '草履虫',
    parentId: 'p1',
    x: 12,
    y: 24,
    w: 100,
    h: 60,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    clipContent: false,
    fills: [{ type: 'solid', color: '#F2B705', opacity: 1 }],
    cornerRadius: 8,
    strokes: [],
    ...extra,
  } as unknown as SceneNode;
}

describe('stripForeignRefs', () => {
  it('跨工程粘贴保留名字与几何，断开所有外部引用', () => {
    const source = node({
      assetId: 'asset-1',
      imageFill: { assetId: 'asset-1', mode: 'fill' },
      imageCrop: { x: 0, y: 0, w: 1, h: 1 },
      styleRefs: { fill: 'style-1' },
      componentOf: 'component-1',
      variantSetId: 'set-1',
      librarySource: { projectId: 'other', componentId: 'c1', name: '按钮' },
      prototype: { targetId: 'n9' },
      isComponent: true,
      isVariantSet: true,
    });
    const next = stripForeignRefs(source);
    expect(next.name).toBe('草履虫');
    expect(next.x).toBe(12);
    expect(next.fills).toEqual(source.fills);
    expect(next.assetId).toBeUndefined();
    expect(next.imageFill).toBeUndefined();
    expect(next.imageCrop).toBeUndefined();
    expect(next.styleRefs).toBeUndefined();
    expect(next.componentOf).toBeUndefined();
    expect(next.variantSetId).toBeUndefined();
    expect(next.librarySource).toBeUndefined();
    expect(next.prototype).toBeUndefined();
    expect(next.isComponent).toBe(false);
    expect(next.isVariantSet).toBe(false);
  });

  it('不改动原节点', () => {
    const source = node({ styleRefs: { fill: 'style-1' } });
    stripForeignRefs(source);
    expect(source.styleRefs).toEqual({ fill: 'style-1' });
  });
});

import { describe, expect, it } from 'vitest';
import { createDoc } from './doc';
import { orphanAssetIds } from './assets';

function asset(id: string) {
  return { id, name: `${id}.png`, mime: 'image/png', file: `assets/${id}.png`, w: 10, h: 10, bytes: 20 };
}

describe('图片资产清理', () => {
  it('保留图片节点与图片填充引用的资产，只返回孤儿', () => {
    const doc = createDoc('资产', 400, 300);
    doc.assets = { used: asset('used'), fill: asset('fill'), orphan: asset('orphan') };
    const root = doc.nodes[doc.pages[0].rootId];
    const a = {
      id: 'img',
      type: 'image' as const,
      name: '图片',
      parentId: root.id,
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
      strokes: [],
      cornerRadius: 0,
      assetId: 'used',
    };
    const b = { ...a, id: 'rect', type: 'rect' as const, name: '填充', assetId: undefined, imageFill: { assetId: 'fill', mode: 'fill' as const, focusX: 0.5, focusY: 0.5, opacity: 1 } };
    doc.nodes.img = a;
    doc.nodes.rect = b;
    root.children.push('img', 'rect');
    expect(orphanAssetIds(doc)).toEqual(['orphan']);
  });
});

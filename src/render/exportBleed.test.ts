import { describe, expect, it } from 'vitest';
import type { SceneNode, Stroke } from '../core/types';
import { nodeExportBleed, nodeStrokeBleed } from './exportBleed';

function stroke(patch: Partial<Stroke> = {}): Stroke {
  return { color: '#000000', opacity: 1, width: 10, dash: [], cap: 'butt', join: 'miter', align: 'center', ...patch };
}

function node(patch: Partial<SceneNode> = {}): SceneNode {
  return {
    id: 'n',
    type: 'rect',
    name: '矩形',
    parentId: 'page',
    children: [],
    x: 0,
    y: 0,
    w: 100,
    h: 60,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    clipContent: false,
    fills: [],
    cornerRadius: 0,
    strokes: [],
    ...patch,
  } as SceneNode;
}

describe('nodeExportBleed', () => {
  it('没有描边与效果时不外扩', () => {
    expect(nodeExportBleed(node())).toBe(0);
  });

  it('居中描边取一半，外描边取全宽，内描边不外扩', () => {
    expect(nodeExportBleed(node({ strokes: [stroke({ width: 20 })] }))).toBe(11);
    expect(nodeExportBleed(node({ strokes: [stroke({ width: 20, align: 'outside' })] }))).toBe(21);
    expect(nodeExportBleed(node({ strokes: [stroke({ width: 20, align: 'inside' })] }))).toBe(0);
  });

  it('隐藏或透明描边不参与', () => {
    expect(nodeExportBleed(node({ strokes: [stroke({ visible: false, width: 40 })] }))).toBe(0);
    expect(nodeExportBleed(node({ strokes: [stroke({ opacity: 0, width: 40 })] }))).toBe(0);
  });

  it('投影按偏移、模糊与外扩计算，内阴影也留余量', () => {
    const drop = node({
      effects: [{ type: 'drop-shadow', x: 10, y: -6, blur: 8, spread: 4, color: '#000000', opacity: 1, visible: true }],
    });
    expect(nodeExportBleed(drop)).toBe(29);
    const inner = node({
      effects: [{ type: 'inner-shadow', x: 0, y: 0, blur: 4, spread: 2, color: '#000000', opacity: 1, visible: true }],
    });
    expect(nodeExportBleed(inner)).toBe(7);
  });

  it('图层模糊与 512 上限', () => {
    expect(nodeExportBleed(node({ effects: [{ type: 'layer-blur', blur: 12, visible: true }] }))).toBe(19);
    expect(nodeExportBleed(node({ strokes: [stroke({ width: 4000, align: 'outside' })] }))).toBe(512);
  });

  it('nodeStrokeBleed 只算描边，供画布效果层留边', () => {
    expect(nodeStrokeBleed(node())).toBe(0);
    expect(nodeStrokeBleed(node({ strokes: [stroke({ width: 20, align: 'outside' })] }))).toBe(21);
    expect(nodeStrokeBleed(node({ strokes: [stroke({ width: 20, align: 'inside' })] }))).toBe(0);
    expect(nodeStrokeBleed(node({ effects: [{ type: 'layer-blur', blur: 12, visible: true }] }))).toBe(0);
  });
});

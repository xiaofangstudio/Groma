import { describe, expect, it } from 'vitest';
import { createDoc } from './doc';
import { canHaveStrokeSides, isPartialStroke, strokeSideInset, strokeSidesOf, strokeSideSegments } from './strokeSides';
import type { SceneNode, Stroke } from './types';
import { renderFrameSvg } from '../render/svg';

const stroke = (patch: Partial<Stroke> = {}): Stroke => ({
  color: '#221C00',
  opacity: 1,
  width: 4,
  dash: [],
  cap: 'butt',
  join: 'miter',
  ...patch,
});

describe('描边单边', () => {
  it('旧工程没有 sides 时按四边全开处理', () => {
    expect(strokeSidesOf(stroke())).toEqual({ top: true, right: true, bottom: true, left: true });
    expect(isPartialStroke(stroke())).toBe(false);
    expect(strokeSideInset(stroke({ align: 'inside' }))).toBe(2);
    expect(strokeSideInset(stroke({ align: 'outside' }))).toBe(-2);
    expect(canHaveStrokeSides('ellipse')).toBe(false);
  });

  it('只输出勾选边的线段并保留内缩', () => {
    const segments = strokeSideSegments(10, 20, 100, 50, { top: true, right: false, bottom: false, left: true }, 4);
    expect(segments).toEqual([
      [14, 24, 106, 24],
      [14, 66, 14, 24],
    ]);
    expect(isPartialStroke(stroke({ sides: { top: true, right: false, bottom: false, left: false } }))).toBe(true);
  });

  it('SVG 单边描边只画 line，不再给矩形整圈描边', () => {
    const doc = createDoc('单边描边', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const node: SceneNode = {
      id: 'rect-side',
      type: 'rect',
      name: '只有上边',
      parentId: frameId,
      children: [],
      x: 20,
      y: 30,
      w: 80,
      h: 60,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      clipContent: false,
      cornerRadius: 0,
      fills: [{ type: 'solid', color: '#FF0000', opacity: 1 }],
      strokes: [stroke({ sides: { top: true, right: false, bottom: false, left: false } })],
    };
    doc.nodes[node.id] = node;
    doc.nodes[frameId].children = [node.id];

    const svg = renderFrameSvg(doc, frameId, false, 1)?.svg ?? '';
    expect(svg.match(/<line /g)?.length).toBe(1);
    expect(svg).toContain('x1="20" y1="30" x2="100" y2="30"');
    expect(svg).not.toContain('stroke-width="4" rx');
  });
});

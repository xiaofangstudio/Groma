import { describe, expect, it } from 'vitest';
import { arrowPathData, strokeArrowPoints } from './strokeArrows';

const anchors = [
  { x: 0, y: 0 },
  { x: 50, y: 0 },
  { x: 100, y: 20 },
];

describe('stroke arrows', () => {
  it('终点箭头沿末段切线向外', () => {
    const points = strokeArrowPoints(anchors, 'end', 4);
    expect(points).not.toBeNull();
    const tip = points!.tip;
    expect(tip.x).toBeGreaterThan(100);
    expect(Math.abs(tip.y - 40)).toBeLessThan(20);
  });

  it('起点箭头朝反向', () => {
    const points = strokeArrowPoints(anchors, 'start', 4);
    expect(points!.tip.x).toBeLessThan(0);
  });

    it('箭头随线宽变大但有上限', () => {
    const thin = strokeArrowPoints(anchors, 'end', 1);
    const thick = strokeArrowPoints(anchors, 'end', 20);
    const span = (p: NonNullable<ReturnType<typeof strokeArrowPoints>>) => Math.hypot(p.tip.x - p.left.x, p.tip.y - p.left.y);
    expect(span(thick!)).toBeGreaterThan(span(thin!));
    expect(span(thick!)).toBeLessThan(75);
  });

  it('单一锚点不出箭头', () => {
    expect(strokeArrowPoints([{ x: 0, y: 0 }], 'end', 4)).toBeNull();
  });

  it('手柄与锚点重合时退回相邻锚点求切线', () => {
    const flat = [
      { x: 0, y: 0, inX: 0, inY: 0, outX: 0, outY: 0 },
      { x: 80, y: 0, inX: 80, inY: 0, outX: 80, outY: 0 },
    ];
    const points = strokeArrowPoints(flat, 'end', 4);
    expect(points).not.toBeNull();
    expect(points!.tip.x).toBeGreaterThan(80);
  });

  it('pathData 是闭合三角形', () => {
    const points = strokeArrowPoints(anchors, 'end', 4)!;
    const data = arrowPathData(points);
    expect(data.startsWith('M ')).toBe(true);
    expect(data.endsWith(' Z')).toBe(true);
    expect(data.split(' L ')).toHaveLength(3);
  });
});

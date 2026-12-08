import { describe, expect, it } from 'vitest';
import { pencilAnchors, simplifyStroke, smoothStroke } from './pencil';

const line = Array.from({ length: 40 }, (_, index) => ({ x: index * 4, y: 20 }));

describe('pencil', () => {
  it('直线采样压成两个端点', () => {
    const simplified = simplifyStroke(line, 1.5);
    expect(simplified).toHaveLength(2);
    expect(simplified[0]).toEqual({ x: 0, y: 20 });
    expect(simplified[1]).toEqual({ x: 156, y: 20 });
  });

  it('拐点保留', () => {
    const path = [
      ...Array.from({ length: 10 }, (_, index) => ({ x: index * 5, y: 0 })),
      ...Array.from({ length: 10 }, (_, index) => ({ x: 45, y: (index + 1) * 5 })),
    ];
    const simplified = simplifyStroke(path, 1.5);
    expect(simplified.length).toBeGreaterThanOrEqual(3);
    expect(simplified.some((point) => point.x === 45 && point.y === 0)).toBe(true);
  });

  it('平滑不移动端点', () => {
    const smoothed = smoothStroke(line);
    expect(smoothed[0]).toEqual(line[0]);
    expect(smoothed[smoothed.length - 1]).toEqual(line[line.length - 1]);
    expect(smoothed).toHaveLength(line.length);
  });

  it('开放笔画首尾没有把手，中间把守对称', () => {
    const points = [
      { x: 0, y: 0 },
      { x: 30, y: 0 },
      { x: 60, y: 20 },
    ];
    const { anchors, closed } = pencilAnchors(points, 8);
    expect(closed).toBe(false);
    expect(anchors[0].inX).toBeUndefined();
    expect(anchors[2].outX).toBeUndefined();
    const middle = anchors[1];
    expect(middle.inX).toBeDefined();
    expect(middle.outX).toBeDefined();
    expect((middle.x - (middle.inX ?? 0))).toBeCloseTo((middle.outX ?? 0) - middle.x, 5);
  });

  it('首尾靠近时闭合并去掉重复末点', () => {
    const loop = [
      { x: 0, y: 0 },
      { x: 40, y: 0 },
      { x: 40, y: 40 },
      { x: 0, y: 40 },
      { x: 2, y: 1 },
    ];
    const { closed, anchors } = pencilAnchors(loop, 8);
    expect(closed).toBe(true);
    expect(anchors).toHaveLength(4);
    expect(anchors[0].inX).toBeDefined();
  });
});

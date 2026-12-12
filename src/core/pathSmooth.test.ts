import { describe, expect, it } from 'vitest';
import type { PathContour } from './types';
import { contourAnchorCount, simplifyContour, smoothContour } from './pathSmooth';

function anchor(x: number, y: number) {
  return { x, y, inX: x, inY: y, outX: x, outY: y };
}

function line(extra: Array<[number, number]>): PathContour {
  return { anchors: [[0, 0], ...extra, [100, 0]].map(([x, y]) => anchor(x, y)), closed: false };
}

describe('路径简化', () => {
  it('共线中间点被删掉，端点保留', () => {
    const contour = line([
      [10, 0.1],
      [20, 0],
      [30, 0.2],
      [40, 0],
      [50, 0.1],
      [60, 0],
    ]);
    const simplified = simplifyContour(contour, 1);
    expect(simplified.anchors.length).toBe(2);
    expect(simplified.anchors[0]).toMatchObject({ x: 0, y: 0 });
    expect(simplified.anchors[1]).toMatchObject({ x: 100, y: 0 });
  });

  it('真实转折点不会被简化掉', () => {
    const contour: PathContour = {
      anchors: [anchor(0, 0), anchor(50, 0), anchor(50, 50), anchor(100, 50)],
      closed: false,
    };
    const simplified = simplifyContour(contour, 2);
    expect(simplified.anchors.map((item) => [item.x, item.y])).toEqual([
      [0, 0],
      [50, 0],
      [50, 50],
      [100, 50],
    ]);
  });

  it('闭合轮廓简化后至少保留三个点', () => {
    const square: PathContour = {
      anchors: [anchor(0, 0), anchor(50, 0), anchor(100, 0), anchor(100, 100), anchor(0, 100)],
      closed: true,
    };
    const simplified = simplifyContour(square, 2);
    expect(simplified.closed).toBe(true);
    expect(simplified.anchors.length).toBeGreaterThanOrEqual(3);
    expect(contourAnchorCount([simplified])).toBeLessThan(square.anchors.length);
  });

  it('平滑给中间点生成对称手柄，端点保持尖角', () => {
    const contour: PathContour = {
      anchors: [anchor(0, 0), anchor(50, 40), anchor(100, 0)],
      closed: false,
    };
    const smoothed = smoothContour(contour, 0.6);
    expect(smoothed.anchors[0].outX).toBe(0);
    expect(smoothed.anchors[2].inX).toBe(100);
    const middle = smoothed.anchors[1];
    expect(middle.outX - middle.x).toBeCloseTo(middle.x - middle.inX);
    expect(middle.outY - middle.y).toBeCloseTo(middle.y - middle.inY);
    expect(Math.abs(middle.outX - middle.x)).toBeGreaterThan(0);
  });
});

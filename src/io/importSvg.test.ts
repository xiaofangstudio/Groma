import { describe, expect, it } from 'vitest';
import { svgArcToCubics } from './importSvg';

describe('SVG 椭圆弧转贝塞尔', () => {
  it('半圆弧保留端点并切成两段三次曲线', () => {
    const curves = svgArcToCubics({ x: 0, y: 0 }, { x: 100, y: 0 }, 50, 50, 0, false, true);
    expect(curves.length).toBe(2);
    expect(curves[0][0].x).toBeCloseTo(0, 6);
    expect(curves[0][0].y).toBeCloseTo(0, 6);
    expect(curves[curves.length - 1][3].x).toBeCloseTo(100, 6);
    expect(curves[curves.length - 1][3].y).toBeCloseTo(0, 6);
    for (const curve of curves) {
      for (const point of curve) {
        expect(Number.isFinite(point.x)).toBe(true);
        expect(Number.isFinite(point.y)).toBe(true);
      }
    }
  });

  it('半径不足时按 SVG 规则等比放大，不会 NaN', () => {
    const curves = svgArcToCubics({ x: 0, y: 0 }, { x: 200, y: 0 }, 10, 10, 0, true, false);
    expect(curves.length).toBeGreaterThanOrEqual(2);
    const last = curves[curves.length - 1][3];
    expect(last.x).toBeCloseTo(200, 6);
    expect(last.y).toBeCloseTo(0, 6);
    expect(curves.every((curve) => curve.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y)))).toBe(true);
  });

  it('零半径退化为短直线段但端点不变', () => {
    const curves = svgArcToCubics({ x: 10, y: 20 }, { x: 60, y: 70 }, 0, 30, 0, false, true);
    expect(curves).toHaveLength(1);
    expect(curves[0][0]).toEqual({ x: 10, y: 20 });
    expect(curves[0][3]).toEqual({ x: 60, y: 70 });
  });
});

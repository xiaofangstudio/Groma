import { describe, expect, it } from 'vitest';
import { contourPolyline, pathTextPlacements, pathTextRoute, pointAtPathDistance } from './pathText';
import type { PathContour } from './types';

function line(from: number, to: number): PathContour {
  return {
    closed: false,
    anchors: [
      { x: from, y: 0, inX: from, inY: 0, outX: from, outY: 0 },
      { x: to, y: 0, inX: to, inY: 0, outX: to, outY: 0 },
    ],
  };
}

describe('路径文字几何', () => {
  it('直线轮廓按弧长采样', () => {
    const route = contourPolyline(line(0, 100));
    expect(route.total).toBeCloseTo(100, 3);
    expect(pointAtPathDistance(route, 50).point).toEqual({ x: 50, y: 0 });
  });

  it('居中排版把两字中心放在 40 与 60', () => {
    const placements = pathTextPlacements('AB', pathTextRoute([line(0, 100)]), {
      measure: () => 20,
      align: 'center',
    });
    expect(placements.map((item) => Math.round(item.distance))).toEqual([40, 60]);
  });

  it('字距参与总宽与逐字推进', () => {
    const placements = pathTextPlacements('AB', pathTextRoute([line(0, 120)]), {
      measure: () => 20,
      spacing: 10,
      align: 'start',
    });
    expect(placements.map((item) => Math.round(item.distance))).toEqual([10, 40]);
  });

  it('多轮廓只取最长的一条作为基线', () => {
    const route = pathTextRoute([line(0, 20), line(0, 80)]);
    expect(route.total).toBeCloseTo(80, 3);
  });
});

import { describe, expect, it } from 'vitest';
import { pathDataToContours } from './pathEditable';

describe('pathData 转可编辑锚点', () => {
  it('把闭合折线转成三个锚点', () => {
    const { contours } = pathDataToContours('M 0 0 L 100 0 L 100 100 Z');
    expect(contours).toHaveLength(1);
    expect(contours[0].closed).toBe(true);
    expect(contours[0].anchors.map((anchor) => [anchor.x, anchor.y])).toEqual([
      [0, 0],
      [100, 0],
      [100, 100],
    ]);
  });

  it('保留三次贝塞尔手柄', () => {
    const { contours } = pathDataToContours('M 0 0 C 20 0 80 100 100 100 L 100 0 Z');
    expect(contours[0].anchors[0].outX).toBe(20);
    expect(contours[0].anchors[0].outY).toBe(0);
    expect(contours[0].anchors[1].inX).toBe(80);
    expect(contours[0].anchors[1].inY).toBe(100);
  });

  it('二次曲线按 2/3 规则转三次手柄', () => {
    const { contours } = pathDataToContours('M 0 0 Q 50 100 100 0');
    expect(contours[0].anchors[0].outX).toBeCloseTo(100 / 3, 3);
    expect(contours[0].anchors[0].outY).toBeCloseTo(200 / 3, 3);
    expect(contours[0].anchors[1].inX).toBeCloseTo(200 / 3, 3);
    expect(contours[0].anchors[1].inY).toBeCloseTo(200 / 3, 3);
  });

  it('多个 M 拆成多条轮廓', () => {
    const { contours } = pathDataToContours('M 0 0 L 40 0 M 0 50 L 40 50');
    expect(contours).toHaveLength(2);
    expect(contours.every((contour) => contour.anchors.length === 2)).toBe(true);
  });

  it('相对命令按当前点累计', () => {
    const { contours } = pathDataToContours('M 10 10 l 30 0 l 0 40 z');
    expect(contours[0].anchors.map((anchor) => [anchor.x, anchor.y])).toEqual([
      [10, 10],
      [40, 10],
      [40, 50],
    ]);
  });
});

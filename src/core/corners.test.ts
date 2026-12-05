import { describe, expect, it } from 'vitest';
import { cornerPathData, cornerRadiiOf, cornerSmoothingOf, scaledCornerRadii, smoothedCornerPathData } from './corners';

describe('四角独立圆角', () => {
  it('缺省回退到统一圆角，四角顺序固定', () => {
    expect(cornerRadiiOf({ cornerRadius: 12 })).toEqual([12, 12, 12, 12]);
    expect(cornerRadiiOf({ cornerRadius: 12, cornerRadii: [8, 0, 16, 4] })).toEqual([8, 0, 16, 4]);
  });

  it('缩放到屏幕坐标后按短边限制单角半径', () => {
    expect(scaledCornerRadii({ cornerRadius: 0, cornerRadii: [20, 0, 40, 8] }, 0.5, 100, 60)).toEqual([10, 0, 20, 4]);
    expect(scaledCornerRadii({ cornerRadius: 0, cornerRadii: [200, 0, 0, 0] }, 1, 100, 60)).toEqual([30, 0, 0, 0]);
  });

  it('输出顺时针圆角路径，零角走直线', () => {
    expect(cornerPathData(20, 30, 80, 60, [30, 0, 18, 6])).toBe(
      'M 50 30 L 100 30 L 100 30 L 100 72 A 18 18 0 0 1 82 90 L 26 90 A 6 6 0 0 1 20 84 L 20 60 A 30 30 0 0 1 50 30 Z',
    );
    expect(cornerPathData(0, 0, 100, 100, [0, 0, 0, 0])).toBe(
      'M 0 0 L 100 0 L 100 0 L 100 100 L 100 100 L 0 100 L 0 100 L 0 0 L 0 0 Z',
    );
  });

  it('平滑圆角用三次贝塞尔，越大控制柄越靠角点', () => {
    expect(cornerSmoothingOf({ cornerSmoothing: 160 })).toBe(100);
    expect(cornerSmoothingOf({})).toBe(0);
    const sharp = smoothedCornerPathData(0, 0, 100, 100, [20, 20, 20, 20], 0);
    const smooth = smoothedCornerPathData(0, 0, 100, 100, [20, 20, 20, 20], 100);
    expect(sharp).toContain('C');
    expect(sharp).not.toContain('A');
    expect(smooth).toContain('C');
    // 0% 时右上控制柄 = 80 + 0.5523×20 = 91.046；100% 时 = 80 + 0.9×20 = 98
    expect(sharp).toContain('C 91.046 0 100 8.954 100 20');
    expect(smooth).toContain('C 98 0 100 2 100 20');
  });
});

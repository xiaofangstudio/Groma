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

  it('平滑圆角与 Figma 导出对齐，0.6 为 iOS 超椭圆', () => {
    expect(cornerSmoothingOf({ cornerSmoothing: 160 })).toBe(100);
    expect(cornerSmoothingOf({})).toBe(0);
    const figma = smoothedCornerPathData(
      0,
      0,
      320,
      180,
      [48, 48, 48, 48],
      68,
      (value) => String(Number(value.toFixed(2))),
    );
    expect(figma).toContain('M 80.64 0 L 239.36 0 C 269.87 0 285.13 0 296.43 6.68');
    expect(figma).toContain('C 320 34.87 320 50.13 320 80.64');
    const sharp = smoothedCornerPathData(0, 0, 100, 100, [20, 20, 20, 20], 0);
    const ios = smoothedCornerPathData(0, 0, 100, 100, [20, 20, 20, 20], 60);
    const full = smoothedCornerPathData(0, 0, 100, 100, [20, 20, 20, 20], 100);
    expect(sharp).toContain('M 20 0');
    expect(ios).toContain('M 32 0');
    expect(full).toContain('M 40 0');
    expect(full).not.toContain('NaN');
  });

  it('短边预算不足时先收半径再退平滑，不出现穿插', () => {
    const tight = smoothedCornerPathData(0, 0, 40, 40, [50, 50, 50, 50], 100);
    expect(tight).toContain('M 20 0');
    expect(tight).not.toContain('NaN');
    const wide = smoothedCornerPathData(0, 0, 400, 40, [18, 18, 18, 18], 100);
    expect(wide).not.toContain('NaN');
    expect(wide).toContain('Z');
  });
});

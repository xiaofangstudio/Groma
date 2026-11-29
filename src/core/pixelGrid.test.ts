import { describe, expect, it } from 'vitest';
import { pixelGridRange } from './pixelGrid';

describe('像素网格范围', () => {
  it('把正平移后的屏幕原点换算回世界坐标', () => {
    expect(pixelGridRange({ x: 100, y: 50, scale: 8 }, 900, 600)).toEqual({
      startX: -13,
      endX: 100,
      startY: -7,
      endY: 69,
    });
  });

  it('负平移时从可见区域的世界坐标开始，不退回 0', () => {
    expect(pixelGridRange({ x: -400, y: -240, scale: 8 }, 800, 480)).toEqual({
      startX: 50,
      endX: 150,
      startY: 30,
      endY: 90,
    });
  });

  it('极端缩放下限制最多 2400 条，避免爆循环', () => {
    const range = pixelGridRange({ x: 0, y: 0, scale: 0.01 }, 4000, 3000);
    expect(range.endX - range.startX).toBe(2400);
    expect(range.endY - range.startY).toBe(2400);
  });
});

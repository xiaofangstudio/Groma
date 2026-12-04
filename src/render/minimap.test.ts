import { describe, expect, it } from 'vitest';
import {
  centerViewportAt,
  minimapFit,
  minimapPoint,
  minimapToWorld,
  minimapViewportRect,
  visibleWorldRect,
} from './minimap';

describe('小地图几何', () => {
  it('内容居中装进小地图并受最大放大限制', () => {
    const fit = minimapFit({ x: 80, y: 80, w: 760, h: 560 }, 176, 116, 8, 10);
    expect(fit.width).toBe(176);
    expect(fit.height).toBe(116);
    expect(fit.scale).toBeCloseTo(100 / 560, 6);
    expect(fit.x + 80 * fit.scale).toBeCloseTo((176 - 760 * fit.scale) / 2, 6);
    expect(fit.y + 80 * fit.scale).toBeCloseTo((116 - 560 * fit.scale) / 2, 6);

    const tiny = minimapFit({ x: 0, y: 0, w: 20, h: 10 }, 176, 116, 8, 10);
    expect(tiny.scale).toBe(8);
  });

  it('视口世界矩形随缩放反比变化', () => {
    const rect = visibleWorldRect({ x: -100, y: -50, scale: 2 }, 800, 600);
    expect(rect).toEqual({ x: 50, y: 25, w: 400, h: 300 });
  });

  it('视口框缩到极小时仍保持 3px', () => {
    const fit = minimapFit({ x: 0, y: 0, w: 4000, h: 4000 }, 176, 116, 8, 10);
    const tiny = minimapViewportRect(fit, { x: 1000, y: 1000, w: 100, h: 100 });
    expect(tiny.w).toBe(3);
    expect(tiny.h).toBe(3);
  });

  it('像素与世界坐标互为反函数，跳转把点放在视口中心', () => {
    const fit = minimapFit({ x: 0, y: 0, w: 800, h: 500 }, 176, 116, 8, 10);
    const point = minimapToWorld(fit, 88, 58);
    const back = minimapPoint(fit, point.x, point.y);
    expect(back.x).toBeCloseTo(88, 6);
    expect(back.y).toBeCloseTo(58, 6);

    const next = centerViewportAt({ x: 10, y: 20, scale: 1.5 }, 400, 250, 800, 600);
    expect(next.scale).toBe(1.5);
    expect(400 * next.scale + next.x).toBeCloseTo(400, 6);
    expect(250 * next.scale + next.y).toBeCloseTo(300, 6);
  });
});

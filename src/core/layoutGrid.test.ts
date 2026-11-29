import { describe, expect, it } from 'vitest';
import { defaultLayoutGrid, layoutGridLines, layoutGridRects } from './layoutGrid';

describe('layout grid', () => {
  it('columns respect margin, gutter and count', () => {
    const grid = { ...defaultLayoutGrid('columns'), count: 4, gutter: 10, margin: 20 };
    const bands = layoutGridRects(420, 200, grid);
    expect(bands).toHaveLength(4);
    expect(bands[0]).toMatchObject({ x: 20, y: 20, w: 87.5, h: 160 });
    expect(bands[3]).toMatchObject({ x: 312.5, y: 20, w: 87.5, h: 160 });
  });

  it('rows lay out from top to bottom', () => {
    const grid = { ...defaultLayoutGrid('rows'), count: 3, gutter: 8, margin: 16 };
    const bands = layoutGridRects(200, 320, grid);
    expect(bands.map((band) => band.y)).toEqual([16, 114.66666666666667, 213.33333333333334]);
    expect(bands[1]).toMatchObject({ x: 16, w: 168, h: 90.66666666666667 });
  });

  it('grid lines use section size and skip when too dense on screen', () => {
    const grid = { ...defaultLayoutGrid('grid'), sectionSize: 20, margin: 0 };
    expect(layoutGridLines(100, 60, grid, 2).xs).toEqual([0, 20, 40, 60, 80, 100]);
    expect(layoutGridLines(100, 60, grid, 0.1)).toEqual({ xs: [], ys: [] });
  });
});

import { describe, expect, it } from 'vitest';
import { ellipseArcOf, ellipseArcPath, isFullEllipse } from './ellipseArc';

describe('椭圆弧', () => {
  it('缺省是完整椭圆', () => {
    const arc = ellipseArcOf({});
    expect(arc).toEqual({ start: 0, sweep: 360, ratio: 0 });
    expect(isFullEllipse(arc)).toBe(true);
  });

  it('角度与内径夹在合法范围', () => {
    expect(ellipseArcOf({ arcStart: -720, arcSweep: 999, arcRatio: 2 })).toEqual({ start: -720, sweep: 360, ratio: 1 });
    expect(ellipseArcOf({ arcStart: 45, arcSweep: 90, arcRatio: 0.5 })).toEqual({ start: 45, sweep: 90, ratio: 0.5 });
  });

  it('扇形路径闭合到圆心', () => {
    const d = ellipseArcPath(100, 100, 50, 50, { start: 0, sweep: 90, ratio: 0 });
    expect(d.startsWith('M')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
    expect(d).toContain('L100.000 100.000Z');
  });

  it('扇环路径带内圈，整圈环也走 path', () => {
    const sector = ellipseArcPath(100, 100, 50, 50, { start: 0, sweep: 180, ratio: 0.5 });
    expect(sector).toContain('M');
    expect(sector).toContain('L');
    expect(sector).not.toContain('L100.000 100.000Z');
    const ring = ellipseArcPath(100, 100, 50, 50, { start: 0, sweep: 360, ratio: 0.5 });
    expect(ring.startsWith('M')).toBe(true);
    expect(ring.endsWith('Z')).toBe(true);
    expect(ellipseArcPath(100, 100, 50, 50, { start: 0, sweep: 360, ratio: 0 })).toBe('');
  });
});

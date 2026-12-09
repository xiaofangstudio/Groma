import { describe, expect, it } from 'vitest';
import type { PathContour, Stroke } from './types';
import { profileRatioAt, variableStrokePathData, widthProfilePreset } from './strokeProfile';

function lineContour(): PathContour {
  return {
    closed: false,
    anchors: [
      { x: 0, y: 0, inX: 0, inY: 0, outX: 0, outY: 0 },
      { x: 100, y: 0, inX: 100, inY: 0, outX: 100, outY: 0 },
    ],
  };
}

function stroke(profile: Stroke['widthProfile']): Stroke {
  return {
    color: '#000000',
    opacity: 1,
    width: 10,
    dash: [],
    cap: 'butt',
    join: 'miter',
    align: 'center',
    widthProfile: profile,
  };
}

describe('strokeProfile', () => {
  it('按 at 插值宽度倍率', () => {
    const stops = [
      { at: 0, ratio: 0.1 },
      { at: 0.5, ratio: 1 },
      { at: 1, ratio: 0.2 },
    ];
    expect(profileRatioAt(stops, -1)).toBe(0.1);
    expect(profileRatioAt(stops, 0.25)).toBeCloseTo(0.55);
    expect(profileRatioAt(stops, 0.5)).toBeCloseTo(1);
    expect(profileRatioAt(stops, 2)).toBeCloseTo(0.2);
  });

  it('均匀 profile 不生成可变宽轮廓', () => {
    expect(variableStrokePathData([lineContour()], stroke([{ at: 0, ratio: 1 }, { at: 1, ratio: 1 }]))).toBeNull();
  });

  it('两端尖 profile 生成左右两排点并闭合', () => {
    const data = variableStrokePathData([lineContour()], stroke([{ at: 0, ratio: 0.1 }, { at: 1, ratio: 1 }]));
    expect(data).toContain('M');
    expect(data).toContain('Z');
    expect(data?.split('L').length).toBeGreaterThan(2);
  });

  it('预设能识别并回读', () => {
    expect(widthProfilePreset(undefined)).toBe('uniform');
    expect(widthProfilePreset([{ at: 0, ratio: 0.12 }, { at: 0.5, ratio: 1 }, { at: 1, ratio: 0.12 }])).toBe('taper');
    expect(widthProfilePreset([{ at: 0, ratio: 1 }, { at: 1, ratio: 0.18 }])).toBe('thickStart');
  });

  it('虚线或内对齐不接管可变宽描边', () => {
    const dashed = stroke([{ at: 0, ratio: 0.1 }, { at: 1, ratio: 1 }]);
    dashed.dash = [4, 4];
    expect(variableStrokePathData([lineContour()], dashed)).toBeNull();
    const inside = stroke([{ at: 0, ratio: 0.1 }, { at: 1, ratio: 1 }]);
    inside.align = 'inside';
    expect(variableStrokePathData([lineContour()], inside)).toBeNull();
  });

  it('圆头端点比平头多出弧线采样点', () => {
    const profile = [{ at: 0, ratio: 0.2 }, { at: 1, ratio: 1 }];
    const butt = stroke(profile);
    const round = stroke(profile);
    round.cap = 'round';
    const buttData = variableStrokePathData([lineContour()], butt) ?? '';
    const roundData = variableStrokePathData([lineContour()], round) ?? '';
    expect(roundData.split('L').length).toBeGreaterThan(buttData.split('L').length + 8);
    expect(roundData).toContain('Z');
  });
});

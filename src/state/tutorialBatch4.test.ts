import { beforeEach, describe, expect, it } from 'vitest';
import { editor, getState } from './editor';
import { createPatternPaint, normalizePatternKind, patternCssBackground, patternGeometry } from '../core/pattern';
import { paintPreview, toSolidPaint } from '../core/paint';
import { collectSelectionColors } from '../core/selectionColors';
import { nodeCss } from '../core/css';
import { renderNodeSvg } from '../render/svg';
import type { Paint, PatternKind } from '../core/types';

type PatternPaint = Extract<Paint, { type: 'pattern' }>;

function rootId(): string {
  const s = getState();
  return s.doc.nodes[s.doc.pages[0].rootId].id;
}

const pattern = (
  kind: PatternKind,
  fg: string,
  bg: string,
  size = 26,
  gap = 8,
  angle = 0,
): PatternPaint => ({
  ...createPatternPaint(fg, 1),
  patternKind: kind,
  patternSize: size,
  patternGap: gap,
  patternAngle: angle,
  background: bg,
});

describe('第四批：蒙版羽化/扩展与图案填充', () => {
  beforeEach(() => {
    editor.newDoc('第四批教程验收');
  });

  it('图案种类归一化与几何参数带兜底', () => {
    expect(normalizePatternKind('dots')).toBe('dots');
    expect(normalizePatternKind('zigzag')).toBe('stripes');
    expect(normalizePatternKind(undefined)).toBe('stripes');
    const geometry = patternGeometry(pattern('grid', '#221C00', '#FFFFFF', 2, 99));
    expect(geometry.period).toBeGreaterThanOrEqual(4);
    expect(geometry.gap).toBeLessThanOrEqual(geometry.period);
    expect(geometry.angle).toBe(0);
    expect(createPatternPaint('#00A06A', 1).patternKind).toBe('stripes');
    expect(createPatternPaint('#00A06A', 9).opacity).toBe(1);
  });

  it('图案填充参与颜色统计、CSS 导出与 SVG 输出', () => {
    const frame = editor.addNode({ type: 'frame', parentId: rootId(), x: 0, y: 0, w: 200, h: 120 });
    const node = editor.addNode({ type: 'rect', parentId: frame, x: 0, y: 0, w: 120, h: 80 });
    editor.applyPatch(node, { fills: [pattern('grid', '#221C00', '#F7F5EE')] });
    const colors = collectSelectionColors(getState().doc, [frame]);
    const palette = colors.map((item) => item.color);
    expect(palette).toContain('#221c00');
    expect(palette).toContain('#f7f5ee');
    const css = nodeCss(getState().doc, node);
    expect(css).toContain('background-repeat: repeat');
    expect(css).toContain('background-size:');
    const exported = renderNodeSvg(getState().doc, node);
    expect(exported?.svg).toContain('<pattern');
    expect(exported?.svg).toContain('patternUnits="userSpaceOnUse"');
  });

  it('图案填充的取色与预览走同一套字段', () => {
    const paint = pattern('dots', '#F2B705', '#221C00');
    expect(toSolidPaint(paint, '#000000').color).toBe('#F2B705');
    expect(paintPreview(paint, 100, 60)).toContain('left top /');
    expect(patternCssBackground(paint).backgroundSize).toMatch(/px$/);
  });
});

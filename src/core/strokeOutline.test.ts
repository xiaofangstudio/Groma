import { describe, expect, it } from 'vitest';
import type { SceneNode, Stroke } from './types';
import { nodeStrokeContours, strokeOutlineOf, strokeOutlineSupport } from './strokeOutline';

function stroke(patch: Partial<Stroke> = {}): Stroke {
  return { color: '#112233', opacity: 1, width: 8, dash: [], cap: 'butt', join: 'miter', align: 'center', ...patch };
}

function rect(patch: Partial<SceneNode> = {}): SceneNode {
  return {
    id: 'n1',
    type: 'rect',
    name: '矩形',
    parentId: 'page',
    children: [],
    x: 0,
    y: 0,
    w: 100,
    h: 60,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    clipContent: false,
    fills: [],
    cornerRadius: 0,
    strokes: [stroke()],
    ...patch,
  } as SceneNode;
}

describe('strokeOutline', () => {
  it('矩形在没有圆角时给出 4 个角点，圆角后点数变多', () => {
    expect(nodeStrokeContours(rect())?.[0].anchors).toHaveLength(4);
    const rounded = nodeStrokeContours(rect({ cornerRadius: 12 }))?.[0].anchors ?? [];
    expect(rounded.length).toBeGreaterThan(20);
  });

  it('椭圆采样成闭合轮廓，尺寸等于节点宽高', () => {
    const contours = nodeStrokeContours(rect({ type: 'ellipse', w: 80, h: 80 }));
    expect(contours).toHaveLength(1);
    const xs = contours![0].anchors.map((anchor) => anchor.x);
    expect(Math.min(...xs)).toBeCloseTo(0);
    expect(Math.max(...xs)).toBeCloseTo(80);
  });

  it('居中实线描边可以转轮廓，并继承颜色与透明度', () => {
    const result = strokeOutlineOf(rect({ strokes: [stroke({ width: 6, opacity: 0.5 })] }));
    expect(result?.pathData.length).toBeGreaterThan(10);
    expect(result?.pathContours.length).toBeGreaterThan(0);
    expect(result?.pathContours[0].anchors.length).toBeGreaterThan(3);
    expect(result?.pathContours[0].closed).toBe(true);
    expect(result?.stroke.color).toBe('#112233');
    expect(result?.stroke.opacity).toBe(0.5);
  });

  it('虚线可以转轮廓，拆成多段并保留描边颜色', () => {
    const result = strokeOutlineOf(rect({ strokes: [stroke({ width: 6, dash: [12, 8] })] }));
    expect(result).not.toBeNull();
    expect(result?.pathContours.length).toBeGreaterThan(1);
    const xs = result!.pathContours.flatMap((contour) => contour.anchors.map((anchor) => anchor.x));
    const ys = result!.pathContours.flatMap((contour) => contour.anchors.map((anchor) => anchor.y));
    expect(Math.min(...xs)).toBeGreaterThan(-6);
    expect(Math.max(...xs)).toBeLessThan(106);
    expect(Math.min(...ys)).toBeGreaterThan(-6);
    expect(Math.max(...ys)).toBeLessThan(66);
    expect(result?.pathContours.every((contour) => contour.closed)).toBe(true);
    expect(result?.stroke.color).toBe('#112233');
    expect(strokeOutlineSupport(rect({ strokes: [stroke({ dash: [4, 4] })] })).ok).toBe(true);
  });

  it('内外对齐、无描边、锁定都返回明确原因', () => {
    expect(strokeOutlineSupport(rect({ strokes: [stroke({ align: 'inside' })] })).reason).toContain('居中');
    expect(strokeOutlineSupport(rect({ strokes: [] })).reason).toContain('描边');
    expect(strokeOutlineSupport(rect({ locked: true })).reason).toContain('锁定');
  });

  it('文本和布尔组没有可用轮廓', () => {
    expect(strokeOutlineSupport(rect({ type: 'text' })).ok).toBe(false);
    expect(strokeOutlineSupport(rect({ type: 'boolean' })).ok).toBe(false);
  });
});

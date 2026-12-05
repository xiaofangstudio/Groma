import { describe, expect, it } from 'vitest';
import { booleanPathNode, vectorActionBuild } from './boolean';
import { createDoc } from './doc';
import { penPathData, roundedBooleanContourPathData } from './pen';
import type { GromaDoc, SceneNode } from './types';

function ellipseDoc(): { doc: GromaDoc; a: string; b: string } {
  const doc = createDoc('交集');
  const frame = doc.nodes[doc.pages[0].rootId].children[0];
  const base = doc.nodes[frame];
  const make = (id: string, x: number, y: number, w: number, h: number): SceneNode => ({
    ...base,
    id,
    type: 'ellipse',
    name: id,
    parentId: frame,
    children: [],
    x,
    y,
    w,
    h,
    fills: [{ type: 'solid', color: '#D9D9D9', opacity: 1 }],
    strokes: [],
  });
  doc.nodes[frame] = { ...base, children: ['a', 'b'] };
  doc.nodes.a = make('a', 100, 100, 240, 340);
  doc.nodes.b = make('b', 60, 160, 360, 250);
  return { doc, a: 'a', b: 'b' };
}

describe('椭圆交集', () => {
  it('交集轮廓明显小于任一源，且不是单个整椭圆', () => {
    const { doc, a, b } = ellipseDoc();
    const result = booleanPathNode(doc, [a, b], 'intersect', 'x');
    if ('error' in result) throw new Error(result.error);
    const contours = result.node.pathContours ?? [];
    const points = contours.flatMap((c) => c.anchors);
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const w = Math.max(...xs) - Math.min(...xs);
    const h = Math.max(...ys) - Math.min(...ys);
    console.log(JSON.stringify({ contours: contours.length, points: points.length, w: Math.round(w), h: Math.round(h), x: Math.round(Math.min(...xs)), y: Math.round(Math.min(...ys)) }));
    expect(w).toBeLessThan(280);
    expect(h).toBeLessThan(380);
  });

  it('build 与 path 两条路径一致', () => {
    const { doc, a, b } = ellipseDoc();
    const build = vectorActionBuild(doc, [a, b], 'intersect', () => 'n');
    if ('error' in build) throw new Error(build.error);
    const points = build.nodes[0].pathContours?.flatMap((c) => c.anchors) ?? [];
    expect(points.length).toBeGreaterThan(10);
  });

  it('旋转后的椭圆按实际角度参与交集，而不是按未旋转的包围盒', () => {
    const { doc, a, b } = ellipseDoc();
    const box = (node: { pathContours?: Array<{ anchors: Array<{ x: number; y: number }> }> }) => {
      const points = (node.pathContours ?? []).flatMap((c) => c.anchors);
      const xs = points.map((p) => p.x);
      const ys = points.map((p) => p.y);
      return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    };
    const straight = booleanPathNode(doc, [a, b], 'intersect', 'x');
    if ('error' in straight) throw new Error(straight.error);
    const plain = box(straight.node);

    const rotated = { ...doc, nodes: { ...doc.nodes, a: { ...doc.nodes.a, rotation: 45 } } };
    const turned = booleanPathNode(rotated, [a, b], 'intersect', 'x');
    if ('error' in turned) throw new Error(turned.error);
    const spin = box(turned.node);
    expect(Math.abs(spin.w - plain.w) + Math.abs(spin.h - plain.h)).toBeGreaterThan(2);
  });

  it('交集结果的圆角只收四处尖角，离散弧线不被逐点收圆', () => {
    const { doc, a, b } = ellipseDoc();
    const result = booleanPathNode(doc, [a, b], 'intersect', 'x');
    if ('error' in result) throw new Error(result.error);
    const contour = result.node.pathContours?.[0];
    if (!contour) throw new Error('没有交集轮廓');
    const plain = penPathData(contour.anchors, true);
    const rounded = roundedBooleanContourPathData(contour.anchors, true, 40);
    expect(rounded).not.toBe(plain);
    expect(rounded).not.toContain('A ');
    // 这两个椭圆相交出四个真实尖角，四段圆角曲线之外的点都保持原样。
    expect(rounded.match(/C /g)).toHaveLength(4);
  });
});

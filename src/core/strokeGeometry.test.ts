import { describe, expect, it } from 'vitest';
import { alignedEllipseBox, alignedStrokeBox, strokeOffset } from './strokeGeometry';
import type { SceneNode, Stroke } from './types';

const node = {
  cornerRadius: 20,
  cornerRadii: [20, 20, 20, 20],
} as SceneNode;

function stroke(align: Stroke['align'], width = 10): Stroke {
  return { color: '#000', opacity: 1, width, dash: [], cap: 'butt', join: 'miter', align };
}

describe('stroke alignment geometry', () => {
  it('offset is half width and direction follows align', () => {
    expect(strokeOffset(10, 'inside')).toBe(-5);
    expect(strokeOffset(10, 'center')).toBe(0);
    expect(strokeOffset(10, 'outside')).toBe(5);
  });

  it('inside keeps the stroke inside and shrinks radii', () => {
    const box = alignedStrokeBox(node, 0, 0, 100, 60, 1, stroke('inside'));
    expect(box).toMatchObject({ x: 5, y: 5, w: 90, h: 50 });
    expect(box.radii).toEqual([15, 15, 15, 15]);
  });

  it('outside expands the box and radii', () => {
    const box = alignedStrokeBox(node, 0, 0, 100, 60, 1, stroke('outside'));
    expect(box).toMatchObject({ x: -5, y: -5, w: 110, h: 70 });
    expect(box.radii).toEqual([25, 25, 25, 25]);
  });

  it('ellipse gets the same expansion on both axes', () => {
    expect(alignedEllipseBox(100, 60, 1, stroke('inside'))).toEqual({ w: 90, h: 50 });
    expect(alignedEllipseBox(100, 60, 1, stroke('outside'))).toEqual({ w: 110, h: 70 });
  });
});

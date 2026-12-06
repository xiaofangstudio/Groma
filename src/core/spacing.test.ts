import { describe, expect, it } from 'vitest';
import { spacingHints } from './spacing';

describe('拖动间距提示', () => {
  it('只取四侧最近且投影有重叠的间距', () => {
    const hints = spacingHints(
      { x: 100, y: 100, w: 50, h: 50 },
      [
        { x: 170, y: 100, w: 40, h: 50 },
        { x: 210, y: 100, w: 40, h: 50 },
        { x: 100, y: 30, w: 50, h: 40 },
        { x: 0, y: 0, w: 10, h: 10 },
      ],
      200,
    );
    const bySide = Object.fromEntries(hints.map((hint) => [hint.side, hint.gap]));
    expect(bySide).toEqual({ right: 20, top: 30 });
  });
});

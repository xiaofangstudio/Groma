import { describe, expect, it } from 'vitest';
import { fitWidths, maxWidthFor } from './PanelResizer';

describe('fitWidths', () => {
  it('keeps both panels when the window is wide', () => {
    expect(fitWidths({ left: 280, right: 420 }, 1600)).toEqual({ left: 280, right: 420 });
  });

  it('clamps each side to its own limit first', () => {
    expect(fitWidths({ left: 999, right: 999 }, 1920)).toEqual({ left: 420, right: 560 });
    expect(fitWidths({ left: 1, right: 1 }, 1920)).toEqual({ left: 180, right: 220 });
  });

  it('shrinks the right panel before the left one and keeps canvas room', () => {
    const fitted = fitWidths({ left: 420, right: 560 }, 900);
    expect(fitted.left).toBe(420);
    expect(fitted.left + fitted.right + 240 + 14).toBeLessThanOrEqual(900);
    expect(fitted.right).toBeGreaterThanOrEqual(220);
  });

  it('falls back to the minimums on a tiny window instead of returning negatives', () => {
    expect(fitWidths({ left: 420, right: 560 }, 500)).toEqual({ left: 180, right: 220 });
  });
});

describe('maxWidthFor', () => {
  it('caps a side so the canvas keeps its minimum width', () => {
    expect(maxWidthFor('right', { left: 216, right: 260 }, 900)).toBe(430);
    expect(maxWidthFor('left', { left: 216, right: 430 }, 900)).toBe(216);
  });

  it('never drops below the side minimum', () => {
    expect(maxWidthFor('right', { left: 420, right: 220 }, 600)).toBe(220);
  });

  it('never exceeds the design maximum', () => {
    expect(maxWidthFor('right', { left: 180, right: 220 }, 4000)).toBe(560);
  });
});

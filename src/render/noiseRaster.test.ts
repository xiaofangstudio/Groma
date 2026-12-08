import { describe, expect, it } from 'vitest';
import { noiseTilePixels, parseNoiseColor } from './noiseRaster';

function coverage(pixels: Uint8ClampedArray): number {
  let on = 0;
  let total = 0;
  for (let index = 3; index < pixels.length; index += 4) {
    total += 1;
    if (pixels[index] > 0) on += 1;
  }
  return total === 0 ? 0 : on / total;
}

describe('noiseRaster', () => {
  it('同参数生成完全一致的颗粒，重绘不闪', () => {
    const a = noiseTilePixels({ size: 2, density: 0.5, color: '#000000' }, 32);
    const b = noiseTilePixels({ size: 2, density: 0.5, color: '#000000' }, 32);
    expect(Array.from(a)).toEqual(Array.from(b));
  });

  it('覆盖率跟随 density，且 alpha 只有全透明与全不透明', () => {
    const half = noiseTilePixels({ size: 2, density: 0.5, color: '#000000' }, 32);
    const all = noiseTilePixels({ size: 2, density: 1, color: '#000000' }, 32);
    const none = noiseTilePixels({ size: 2, density: 0, color: '#000000' }, 32);
    expect(coverage(all)).toBe(1);
    expect(coverage(none)).toBe(0);
    expect(coverage(half)).toBeGreaterThan(0.2);
    expect(coverage(half)).toBeLessThan(0.8);
    for (let index = 3; index < half.length; index += 4) {
      expect([0, 255]).toContain(half[index]);
    }
  });

  it('颗粒成团：相邻像素有相关性，不是棋盘格', () => {
    const pixels = noiseTilePixels({ size: 4, density: 0.5, color: '#000000' }, 32);
    let samePairs = 0;
    let pairs = 0;
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 31; x += 1) {
        const a = pixels[(y * 32 + x) * 4 + 3] > 0;
        const b = pixels[(y * 32 + x + 1) * 4 + 3] > 0;
        pairs += 1;
        if (a === b) samePairs += 1;
      }
    }
    expect(samePairs / pairs).toBeGreaterThan(0.6);
  });

  it('颗粒颜色写进 RGB 通道', () => {
    const pixels = noiseTilePixels({ size: 1, density: 1, color: '#2E6BE6' }, 16);
    expect(pixels[0]).toBe(0x2e);
    expect(pixels[1]).toBe(0x6b);
    expect(pixels[2]).toBe(0xe6);
  });

  it('颜色解析容错', () => {
    expect(parseNoiseColor('#ffffff')).toEqual({ r: 255, g: 255, b: 255 });
    expect(parseNoiseColor('2E6BE6')).toEqual({ r: 46, g: 107, b: 230 });
    expect(parseNoiseColor('oops')).toEqual({ r: 0, g: 0, b: 0 });
  });
});

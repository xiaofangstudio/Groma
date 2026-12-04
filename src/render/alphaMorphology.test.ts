import { describe, expect, it } from 'vitest';
import { alphaBounds, windowExtreme } from './alphaMorphology';

function makeImage(width: number, height: number, alpha: number[]): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < width * height; index += 1) {
    data[index * 4] = 0;
    data[index * 4 + 1] = 0;
    data[index * 4 + 2] = 0;
    data[index * 4 + 3] = alpha[index] ?? 0;
  }
  return { data, width, height, colorSpace: 'srgb' } as unknown as ImageData;
}

function morph(source: Uint8Array, width: number, height: number, radius: number, dilate: boolean) {
  const pass = new Uint8Array(width * height);
  const target = new Uint8Array(width * height);
  windowExtreme(source, pass, width, height, 1, width, radius, dilate);
  windowExtreme(pass, target, height, width, width, 1, radius, dilate);
  return target;
}

const box = (width: number, height: number, x0: number, y0: number, x1: number, y1: number) => {
  const alpha = new Array(width * height).fill(0);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) alpha[y * width + x] = 255;
  }
  return alpha;
};

describe('蒙版扩展 alpha 形态学', () => {
  it('膨胀按半径向外扩，收缩按半径向内收', () => {
    const width = 20;
    const height = 20;
    const source = new Uint8Array(box(width, height, 6, 6, 13, 13));
    const grown = morph(source, width, height, 2, true);
    const shrunk = morph(source, width, height, 2, false);
    const grownBox = alphaBounds(makeImage(width, height, [...grown]), 0, 0);
    const shrunkBox = alphaBounds(makeImage(width, height, [...shrunk]), 0, 0);
    expect(grownBox).toEqual({ x: 4, y: 4, w: 12, h: 12 });
    expect(shrunkBox).toEqual({ x: 8, y: 8, w: 4, h: 4 });
  });

  it('半径 0 与全透明蒙版不产生外框', () => {
    const empty = makeImage(8, 8, new Array(64).fill(0));
    expect(alphaBounds(empty, 0, 0)).toBeNull();
    const width = 8;
    const height = 8;
    const source = new Uint8Array(box(width, height, 3, 3, 3, 3));
    const kept = morph(source, width, height, 0, true);
    expect(Array.from(kept).filter((value) => value > 0)).toHaveLength(1);
  });

  it('非方形蒙版四边扩展量一致', () => {
    const width = 30;
    const height = 12;
    const source = new Uint8Array(box(width, height, 10, 4, 15, 7));
    const grown = morph(source, width, height, 3, true);
    const bounds = alphaBounds(makeImage(width, height, [...grown]), 0, 0);
    expect(bounds).toEqual({ x: 7, y: 1, w: 12, h: 10 });
  });
});

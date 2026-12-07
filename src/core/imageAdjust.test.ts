import { describe, expect, it } from 'vitest';
import {
  DEFAULT_IMAGE_ADJUST,
  IMAGE_ADJUST_PRESETS,
  applyImageAdjustPixels,
  hasImageAdjust,
  imageAdjustCss,
  imageAdjustLut,
  imageAdjustOf,
  imageAdjustTableValues,
  uniqueImagePresetName,
} from './imageAdjust';

describe('imageAdjust', () => {
  it('默认全零且不被视为已调整', () => {
    expect(imageAdjustOf(undefined)).toEqual(DEFAULT_IMAGE_ADJUST);
    expect(hasImageAdjust(DEFAULT_IMAGE_ADJUST)).toBe(false);
    expect(hasImageAdjust({ ...DEFAULT_IMAGE_ADJUST, exposure: 1 })).toBe(true);
  });

  it('越界值夹到 -100–100 并取整', () => {
    const adjust = imageAdjustOf({ ...DEFAULT_IMAGE_ADJUST, exposure: 300, contrast: -140.6 });
    expect(adjust.exposure).toBe(100);
    expect(adjust.contrast).toBe(-100);
  });

  it('曝光提高、降低分别让中灰变亮/变暗', () => {
    const up = apply(new Uint8ClampedArray([128, 128, 128, 255]), { ...DEFAULT_IMAGE_ADJUST, exposure: 40 });
    const down = apply(new Uint8ClampedArray([128, 128, 128, 255]), { ...DEFAULT_IMAGE_ADJUST, exposure: -40 });
    expect(up[0]).toBeGreaterThan(128);
    expect(down[0]).toBeLessThan(128);
  });

  it('饱和度 -100 得到灰阶、透明像素不动', () => {
    const pixels = apply(new Uint8ClampedArray([220, 40, 30, 255]), { ...DEFAULT_IMAGE_ADJUST, saturation: -100 });
    expect(pixels[0]).toBe(pixels[1]);
    expect(pixels[1]).toBe(pixels[2]);
    const clear = apply(new Uint8ClampedArray([220, 40, 30, 0]), { ...DEFAULT_IMAGE_ADJUST, exposure: 80 });
    expect([...clear]).toEqual([220, 40, 30, 0]);
  });

  it('色温提高让红通道高于蓝通道', () => {
    const pixels = apply(new Uint8ClampedArray([128, 128, 128, 255]), { ...DEFAULT_IMAGE_ADJUST, temperature: 60 });
    expect(pixels[0]).toBeGreaterThan(pixels[2]);
  });

  it('CSS 与 SVG 表值输出可用', () => {
    expect(imageAdjustCss(DEFAULT_IMAGE_ADJUST)).toBe('');
    expect(imageAdjustCss({ ...DEFAULT_IMAGE_ADJUST, exposure: 20, contrast: 10, saturation: -30 })).toBe(
      'brightness(1.149) contrast(1.1) saturate(0.7)',
    );
    const table = imageAdjustTableValues({ ...DEFAULT_IMAGE_ADJUST, exposure: 20 }, 0).split(' ');
    expect(table).toHaveLength(17);
    expect(Number(table[16])).toBeGreaterThan(Number(table[8]));
  });

  it('LUT 长度 256 且单调递增', () => {
    const lut = imageAdjustLut(DEFAULT_IMAGE_ADJUST, 0);
    expect(lut).toHaveLength(256);
    expect(lut[0]).toBe(0);
    expect(lut[255]).toBe(255);
  });

  it('内置预设：原图全零，黑白饱和 -100，六档齐全', () => {
    expect(IMAGE_ADJUST_PRESETS).toHaveLength(6);
    expect(IMAGE_ADJUST_PRESETS[0].adjust).toEqual(DEFAULT_IMAGE_ADJUST);
    expect(IMAGE_ADJUST_PRESETS.find((preset) => preset.id === 'mono')?.adjust.saturation).toBe(-100);
    expect(IMAGE_ADJUST_PRESETS.every((preset) => preset.label.length > 0)).toBe(true);
  });

  it('自定义预设重名自动追加序号，空名回落为「我的预设」', () => {
    expect(uniqueImagePresetName([], '暖调胶片')).toBe('暖调胶片');
    expect(uniqueImagePresetName([{ name: '暖调胶片' }], '暖调胶片')).toBe('暖调胶片 2');
    expect(uniqueImagePresetName([{ name: '暖调胶片' }, { name: '暖调胶片 2' }], '暖调胶片')).toBe('暖调胶片 3');
    expect(uniqueImagePresetName([], '   ')).toBe('我的预设');
  });
});

function apply(data: Uint8ClampedArray, adjust: Parameters<typeof applyImageAdjustPixels>[1]): Uint8ClampedArray {
  applyImageAdjustPixels(data, adjust);
  return data;
}

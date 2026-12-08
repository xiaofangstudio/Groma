import { describe, expect, it } from 'vitest';
import { hexToHsv, hexToRgb, hslToRgb, hsvToHex, hsvToRgb, normalizeHex, parsePercent, rgbToHex, rgbToHsl } from './color';

describe('颜色换算', () => {
  it('HEX 解析支持带井号、三位缩写与大小写', () => {
    expect(normalizeHex('#f2b705')).toBe('#F2B705');
    expect(normalizeHex('f2b705')).toBe('#F2B705');
    expect(normalizeHex('#abc')).toBe('#AABBCC');
    expect(normalizeHex('GGGGGG')).toBeNull();
    expect(normalizeHex('12345')).toBeNull();
  });

  it('RGB 与 HEX 往返一致', () => {
    expect(hexToRgb('#F2B705')).toEqual({ r: 242, g: 183, b: 5 });
    expect(rgbToHex({ r: 242, g: 183, b: 5 })).toBe('#F2B705');
    expect(rgbToHex({ r: 300, g: -10, b: 127.6 })).toBe('#FF0080');
  });

  it('HSV 换算覆盖纯色与灰阶', () => {
    expect(hexToHsv('#FF0000')).toEqual({ h: 0, s: 1, v: 1 });
    expect(hexToHsv('#00FF00')).toEqual({ h: 120, s: 1, v: 1 });
    expect(hexToHsv('#0000FF')).toEqual({ h: 240, s: 1, v: 1 });
    expect(hexToHsv('#808080')).toEqual({ h: 0, s: 0, v: 128 / 255 });
    expect(hsvToHex({ h: 60, s: 1, v: 1 })).toBe('#FFFF00');
    expect(hsvToHex({ h: 45, s: 1, v: 1 })).toBe('#FFBF00');
    expect(hsvToRgb({ h: -30, s: 1, v: 1 })).toEqual({ r: 255, g: 0, b: 128 });
  });

  it('任意颜色 HEX → HSV → HEX 稳定', () => {
    for (const hex of ['#221C00', '#FDF3D3', '#6D685E', '#123456', '#ABCDEF']) {
      expect(hsvToHex(hexToHsv(hex))).toBe(hex);
    }
  });

  it('HSL 换算覆盖纯色、灰阶与往返', () => {
    expect(rgbToHsl({ r: 255, g: 0, b: 0 })).toEqual({ h: 0, s: 1, l: 0.5 });
    expect(rgbToHsl({ r: 0, g: 255, b: 0 })).toEqual({ h: 120, s: 1, l: 0.5 });
    expect(rgbToHsl({ r: 0, g: 0, b: 255 })).toEqual({ h: 240, s: 1, l: 0.5 });
    expect(rgbToHsl({ r: 128, g: 128, b: 128 })).toEqual({ h: 0, s: 0, l: 128 / 255 });
    expect(hslToRgb({ h: 0, s: 1, l: 0.5 })).toEqual({ r: 255, g: 0, b: 0 });
    expect(hslToRgb({ h: 210, s: 1, l: 0.5 })).toEqual({ r: 0, g: 128, b: 255 });
    for (const hex of ['#221C00', '#FDF3D3', '#6D685E', '#123456', '#ABCDEF']) {
      expect(rgbToHex(hslToRgb(rgbToHsl(hexToRgb(hex))))).toBe(hex);
    }
  });

  it('百分比文本解析钳制在 0–100', () => {
    expect(parsePercent('35', 1)).toBe(0.35);
    expect(parsePercent('120', 1)).toBe(1);
    expect(parsePercent('-5', 0.5)).toBe(0);
    expect(parsePercent('abc', 0.4)).toBe(0.4);
  });
});

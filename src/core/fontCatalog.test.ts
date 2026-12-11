import { describe, expect, it } from 'vitest';
import { filterFonts, primaryFamily, type FontOption } from './fontCatalog';

const FONTS: FontOption[] = [
  { family: 'Microsoft YaHei', note: '黑体' },
  { family: 'Microsoft YaHei UI' },
  { family: 'SimSun', note: '宋体' },
  { family: 'Consolas', note: '等宽' },
  { family: 'Inter' },
  { family: 'Source Han Sans SC', note: '思源黑体' },
];

describe('fontCatalog', () => {
  it('空关键词返回原列表', () => {
    expect(filterFonts(FONTS, '   ')).toHaveLength(FONTS.length);
  });

  it('前缀命中排在子串前面，名字短的优先', () => {
    const result = filterFonts(FONTS, 'micro');
    expect(result[0].family).toBe('Microsoft YaHei');
    expect(result[1].family).toBe('Microsoft YaHei UI');
  });

  it('中文备注也能搜到对应字体', () => {
    expect(filterFonts(FONTS, '宋体').map((item) => item.family)).toEqual(['SimSun']);
    expect(filterFonts(FONTS, '等宽').map((item) => item.family)).toEqual(['Consolas']);
  });

  it('大小写与空格不敏感', () => {
    expect(filterFonts(FONTS, ' INTER ').map((item) => item.family)).toEqual(['Inter']);
    expect(filterFonts(FONTS, 'source  han').map((item) => item.family)).toEqual(['Source Han Sans SC']);
  });

  it('没命中的返回空数组', () => {
    expect(filterFonts(FONTS, '不存在的字体')).toEqual([]);
  });

  it('回退链只保留第一段并去掉引号', () => {
    expect(primaryFamily('"Segoe UI", "Microsoft YaHei", sans-serif')).toBe('Segoe UI');
    expect(primaryFamily("Microsoft YaHei")).toBe('Microsoft YaHei');
    expect(primaryFamily(undefined)).toBe('');
  });
});

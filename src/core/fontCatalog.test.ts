import { describe, expect, it } from 'vitest';
import {
  filterFonts,
  FONT_WEIGHTS,
  nearestWeight,
  orderByRecent,
  primaryFamily,
  pushRecent,
  type FontOption,
} from './fontCatalog';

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

  it('字重归到最近的命名档位，未设置默认 Regular', () => {
    expect(FONT_WEIGHTS.map((item) => item.value)).toEqual([100, 200, 300, 400, 500, 600, 700, 800, 900]);
    expect(nearestWeight(undefined)).toBe(400);
    expect(nearestWeight(640)).toBe(600);
    expect(nearestWeight(680)).toBe(700);
    expect(nearestWeight(50)).toBe(100);
    expect(nearestWeight(1000)).toBe(900);
  });

  it('最近用过的字体排前，其余保持原顺序', () => {
    const ordered = orderByRecent(FONTS, ['consolas', 'Inter']);
    expect(ordered.map((item) => item.family).slice(0, 2)).toEqual(['Consolas', 'Inter']);
    expect(ordered.map((item) => item.family).slice(2)).toEqual([
      'Microsoft YaHei',
      'Microsoft YaHei UI',
      'SimSun',
      'Source Han Sans SC',
    ]);
    expect(orderByRecent(FONTS, [])).toEqual(FONTS);
  });

  it('最近列表去重、忽略大小写、最多 6 条', () => {
    let recent: string[] = [];
    for (const name of ['Inter', 'Consolas', 'inter', 'SimSun', 'Segoe UI', 'Arial', 'Helvetica', 'Georgia']) {
      recent = pushRecent(recent, name);
    }
    expect(recent).toHaveLength(6);
    expect(recent[0]).toBe('Georgia');
    expect(recent.filter((name) => name.toLowerCase() === 'inter')).toHaveLength(1);
    expect(pushRecent(recent, '')).toEqual(recent);
  });
});

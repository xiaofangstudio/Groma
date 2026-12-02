import { describe, expect, it } from 'vitest';
import { buildLayerNames, matchLayerName } from './rename';

describe('批量改名', () => {
  it('当前名称与升序编号', () => {
    expect(buildLayerNames(['A', 'B'], '{name} {n}', 1)).toEqual(['A 1', 'B 2']);
    expect(buildLayerNames(['A', 'B'], '{name}-{n}', 10)).toEqual(['A-10', 'B-11']);
  });

  it('降序编号从大到小', () => {
    expect(buildLayerNames(['A', 'B', 'C'], '图层 {N}', 1)).toEqual(['图层 3', '图层 2', '图层 1']);
  });

  it('没有占位符时全部同名', () => {
    expect(buildLayerNames(['A', 'B'], '图标', 1)).toEqual(['图标', '图标']);
  });

  it('空模板返回 null', () => {
    expect(buildLayerNames(['A'], '   ')).toBeNull();
  });
});

describe('改名筛选 Match（可选）', () => {
  it('空模式全放行，正则按名字筛', () => {
    expect(matchLayerName('图标 1', '')).toBe(true);
    expect(matchLayerName('图标 1', '^图标')).toBe(true);
    expect(matchLayerName('按钮 2', '^图标')).toBe(false);
    expect(matchLayerName('Icon-A', 'icon')).toBe(true);
  });

  it('非法正则视为不匹配而不是抛错', () => {
    expect(matchLayerName('图标', '[')).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { buildLayerNames } from './rename';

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

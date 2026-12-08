import { describe, expect, it } from 'vitest';
import { DEFAULT_RENAME_OPTIONS, planBatchRename, renameByReplace, renameByTemplate, renameOne, renameWarning } from './batchRename';

describe('批量重命名', () => {
  it('模板里 # 递增、{name} 保留原名', () => {
    expect(renameByTemplate('卡片', 0, '按钮 #')).toBe('按钮 1');
    expect(renameByTemplate('卡片', 2, '{name} #', 5, 2)).toBe('卡片 9');
    expect(renameByTemplate('卡片', 0, '')).toBe('卡片');
    expect(renameByTemplate('卡片', 0, '按钮 ##')).toBe('按钮 01');
    expect(renameByTemplate('卡片', 3, '第 {n} 张')).toBe('第 4 张');
  });

  it('# 的连续个数决定补零位数，{n} 是裸序号', () => {
    expect(renameByTemplate('卡片', 0, '按钮 ##')).toBe('按钮 01');
    expect(renameByTemplate('卡片', 9, '按钮 ###')).toBe('按钮 010');
    expect(renameByTemplate('图标', 3, '图标 {n}')).toBe('图标 4');
  });

  it('查找替换支持字面量与正则，非法正则退回字面量', () => {
    expect(renameByReplace('Button / 主组件', 'Button', '按钮')).toBe('按钮 / 主组件');
    expect(renameByReplace('item-01', 'item-(\\d+)', 'row-$1', true)).toBe('row-01');
    expect(renameByReplace('a.b.c', '(', 'X', true)).toBe('a.b.c'.split('(').join('X'));
  });

  it('整批预览按顺序给出原名与新名', () => {
    const plan = planBatchRename(['A', 'B', 'C'], { ...DEFAULT_RENAME_OPTIONS, template: '图层 #' });
    expect(plan.map((item) => item.to)).toEqual(['图层 1', '图层 2', '图层 3']);
  });

  it('没变化或重名时给出提示', () => {
    expect(renameWarning([])).toContain('先选中');
    expect(renameWarning([{ from: 'A', to: 'A' }])).toContain('没有变化');
    expect(renameWarning([{ from: 'A', to: 'X' }, { from: 'B', to: 'X' }])).toContain('重名');
    expect(renameWarning([{ from: 'A', to: 'X' }, { from: 'B', to: 'Y' }])).toBeNull();
  });

  it('重命名模式切换互不影响', () => {
    const base = { ...DEFAULT_RENAME_OPTIONS, template: 'T #', find: 'B', replace: 'β' };
    expect(renameOne('B', 1, { ...base, mode: 'template' })).toBe('T 2');
    expect(renameOne('B', 1, { ...base, mode: 'replace' })).toBe('β');
  });
});

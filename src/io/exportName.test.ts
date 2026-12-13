import { describe, expect, it } from 'vitest';
import { applyNameTemplate, sanitizeFileName, uniqueName } from './exportName';

describe('exportName', () => {
  it('清掉文件系统非法字符但保留中文空格', () => {
    expect(sanitizeFileName('首页 / 主视觉: v2?')).toBe('首页 - 主视觉- v2-');
    expect(sanitizeFileName('   ')).toBe('未命名');
    expect(sanitizeFileName('正常名字')).toBe('正常名字');
  });

  it('按模板替换全部占位符', () => {
    expect(
      applyNameTemplate('{page}-{name}@{scale}x-{format}-{index}', {
        name: '按钮',
        page: '首页',
        scale: 2,
        format: 'png',
        index: 3,
      }),
    ).toBe('首页-按钮@2x-png-3');
  });

  it('没有占位符时当作前缀，不会让整批文件同名', () => {
    const context = { name: '卡片', page: 'P', scale: 1, format: 'svg', index: 1 };
    expect(applyNameTemplate('导出', context)).toBe('导出-卡片');
    expect(applyNameTemplate('', context)).toBe('卡片');
  });

  it('重名自动追加序号', () => {
    const used = new Set<string>();
    expect(uniqueName('图', used)).toBe('图');
    expect(uniqueName('图', used)).toBe('图-2');
    expect(uniqueName('图', used)).toBe('图-3');
  });
});

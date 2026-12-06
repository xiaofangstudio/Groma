import { describe, expect, it } from 'vitest';
import { externalStyles, importedStyleName } from './styleLibrary';
import type { GromaDoc, Style } from './types';

function fill(id: string, name: string): Style {
  return { id, name, kind: 'fill', fills: [{ type: 'solid', color: '#FF0000', opacity: 1 }] };
}

describe('本机样式库', () => {
  it('按当前工程样式顺序导出外部样式，带来源工程', () => {
    const doc = {
      styles: { a: fill('a', '甲'), b: fill('b', '乙') },
      styleOrder: ['b', 'a'],
    } as unknown as GromaDoc;
    expect(externalStyles(doc, 'p1', '品牌工程').map((item) => [item.style.name, item.projectName])).toEqual([
      ['乙', '品牌工程'],
      ['甲', '品牌工程'],
    ]);
  });

  it('同名同类型样式导入时追加副本，不同类型互不影响', () => {
    const doc = {
      styles: {
        a: fill('a', '主色'),
        b: fill('b', '主色 副本'),
        c: { ...fill('c', '另一个'), kind: 'effect' },
      },
    } as unknown as GromaDoc;
    expect(importedStyleName(doc, fill('x', '主色'))).toBe('主色 副本 2');
    expect(importedStyleName(doc, { ...fill('x', '主色'), kind: 'effect' } as unknown as Style)).toBe('主色');
    expect(importedStyleName(doc, fill('x', '辅色'))).toBe('辅色');
  });
});

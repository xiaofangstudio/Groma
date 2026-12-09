import { describe, expect, it } from 'vitest';
import { applyLetterCase, laidOutTextHeight, layoutText, listPrefix, renderLines } from './textLayout';
import type { SceneNode } from './types';

function textNode(overrides: Partial<SceneNode> = {}): SceneNode {
  return {
    id: 't',
    type: 'text',
    name: '文本',
    parentId: null,
    children: [],
    x: 0,
    y: 0,
    w: 100,
    h: 40,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    clipContent: false,
    fills: [],
    cornerRadius: 0,
    text: 'abcdefghijklmnopqrst',
    fontSize: 10,
    lineHeight: 1.4,
    ...overrides,
  };
}

const measure = (text: string) => Array.from(text).length * 10;

describe('text layout', () => {
  it('固定宽度按字符换行，Auto width 不换行', () => {
    const fixed = layoutText(textNode(), measure);
    expect(fixed.lines.length).toBe(2);
    expect(fixed.lines.join('')).toContain('abcdefghij');
    const auto = layoutText(textNode({ textAutoResize: 'width' }), measure);
    expect(auto.lines).toEqual(['abcdefghijklmnopqrst']);
  });

  it('保留显式换行，并按 maxLines 截断补省略号', () => {
    const result = layoutText(
      textNode({ text: '第一段\nabcdefghijklmnopqrst', w: 60, truncateText: true, maxLines: 2 }),
      measure,
    );
    expect(result.lines.length).toBe(2);
    expect(result.truncated).toBe(true);
    expect(result.lines[1].endsWith('…')).toBe(true);
  });

  it('中文行首禁则：句读标点不会落到下一行开头', () => {
    const result = layoutText(textNode({ text: '一二三，四五。', w: 30 }), measure);
    expect(result.lines).toEqual(['一二三，', '四五。']);
    expect(result.lines.every((line) => !/^[，。、；：！？]/.test(line))).toBe(true);
  });

  it('balance 在相同行数下收窄行宽，pretty 避免末行只剩一个词', () => {
    const balanced = layoutText(textNode({ text: 'aa bb cc dd ee ff', wrapStyle: 'balance' }), measure);
    const pretty = layoutText(textNode({ text: 'aa bb cc dd ee ff gg', w: 70, wrapStyle: 'pretty' }), measure);
    expect(balanced.lines.length).toBeGreaterThan(1);
    expect(Math.max(...balanced.lines.map((line) => line.length))).toBeLessThanOrEqual(10);
    expect(pretty.lines.length).toBeGreaterThan(1);
    expect(pretty.lines[pretty.lines.length - 1].trim().split(/\s+/).length).toBeGreaterThan(1);
  });

  it('字母大小写四档转换，小型大写按大写渲染', () => {
    expect(applyLetterCase('Hello World', 'upper')).toBe('HELLO WORLD');
    expect(applyLetterCase('Hello World', 'lower')).toBe('hello world');
    expect(applyLetterCase('hello world', 'capitalize')).toBe('Hello World');
    expect(applyLetterCase('Hello', 'smallCaps')).toBe('HELLO');
    expect(applyLetterCase('Hello', undefined)).toBe('Hello');
    const laid = layoutText(textNode({ text: 'abc', letterCase: 'upper', textAutoResize: 'width' }), measure);
    expect(laid.lines[0]).toBe('ABC');
  });

  it('首行缩进只吃段落第一行，且返回每行缩进', () => {
    const result = layoutText(
      textNode({ text: '第一段内容很长需要换行\n第二段', paragraphIndent: 20, w: 60 }),
      measure,
    );
    expect(result.indents[0]).toBe(20);
    expect(result.paragraphStarts[0]).toBe(true);
    const secondParagraphStart = result.indents.findIndex((value, index) => index > 0 && value === 20);
    expect(secondParagraphStart).toBeGreaterThan(0);
    expect(result.indents.filter((value) => value === 20).length).toBe(2);
  });

  it('悬挂列表把序号挂在框外，悬挂标点给出负偏移', () => {
    const node = textNode({ text: '一二三四五六\n七八九十', w: 60, listStyle: 'number', hangingLists: true });
    const layout = layoutText(node, measure);
    const rows = renderLines(node, layout);
    expect(rows[0].prefix).toBe('1.  ');
    expect(rows[0].prefixOutside).toBe(true);
    expect(rows[1].prefix).toBe('2.  ');
    expect(rows.filter((row) => row.prefix)).toHaveLength(2);
    expect(listPrefix(textNode({ listStyle: 'bullet' }), 0)).toBe('•  ');

    const quoteNode = textNode({ text: '“引号开头的一段话', w: 200, hangingPunctuation: true });
    const quoteRows = renderLines(quoteNode, layoutText(quoteNode, measure));
    expect(quoteRows[0].shift).toBeLessThan(0);
    const plainRows = renderLines(textNode({ text: '普通开头', w: 200 }), layoutText(textNode({ text: '普通开头', w: 200 }), measure));
    expect(plainRows[0].shift).toBe(0);
  });

  it('两端对齐只作用于非段落末行，列表间距抬高整体高度', () => {
    const node = textNode({ text: 'aa bb cc dd ee', w: 70, align: 'justify' });
    const layout = layoutText(node, measure);
    const rows = renderLines(node, layout);
    expect(rows[0].justify).toBe(true);
    expect(rows[rows.length - 1].justify).toBe(false);

    const plainHeight = laidOutTextHeight(textNode({ listStyle: 'bullet' }), layout.lines);
    const spacedHeight = laidOutTextHeight(textNode({ listStyle: 'bullet', listSpacing: 12 }), layout.lines);
    expect(spacedHeight - plainHeight).toBeCloseTo(12 * (layout.lines.length - 1), 5);
  });
});

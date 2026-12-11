import { describe, expect, it } from 'vitest';
import { autoTextName } from './textName';

describe('autoTextName', () => {
  it('默认名跟着首行文字改', () => {
    expect(autoTextName('文本', '小方字体')).toBe('小方字体');
    expect(autoTextName('文本 12', '分类\n说明')).toBe('分类');
  });

  it('跳过空行，取第一行有内容的', () => {
    expect(autoTextName('文本', '\n\n  价格表  \n第二行')).toBe('价格表');
  });

  it('用户自己起过的名字不动', () => {
    expect(autoTextName('封面标题', '别的内容')).toBeUndefined();
    expect(autoTextName('文本标题', '别的内容')).toBeUndefined();
  });

  it('内容为空或与名字相同就不返回新名字', () => {
    expect(autoTextName('文本', '')).toBeUndefined();
    expect(autoTextName('文本', '   \n ')).toBeUndefined();
    expect(autoTextName('价格表', '价格表')).toBeUndefined();
  });

  it('过长的首行截到 24 字', () => {
    const long = '这是一个特别特别长的标题需要被截断到二十四个字符以内才行';
    expect(autoTextName('文本', long)).toHaveLength(24);
  });
});

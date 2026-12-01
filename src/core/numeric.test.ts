import { describe, expect, it } from 'vitest';
import { evalEquation } from './numeric';

describe('字段算式', () => {
  it('加减乘除都按当前值计算', () => {
    expect(evalEquation('+10', 90)).toBe(100);
    expect(evalEquation('-20', 90)).toBe(70);
    expect(evalEquation('*2', 90)).toBe(180);
    expect(evalEquation('/4', 100)).toBe(25);
  });

  it('幂与括号', () => {
    expect(evalEquation('^2', 5)).toBe(25);
    expect(evalEquation('(x/2)+6', 20)).toBe(16);
    expect(evalEquation('*(1+1)', 30)).toBe(60);
  });

  it('Mixed 当作当前值', () => {
    expect(evalEquation('Mixed+100', 12)).toBe(112);
    expect(evalEquation('mixed*2', 12)).toBe(24);
  });

  it('普通数字与非法算式返回 null', () => {
    expect(evalEquation('120', 90)).toBeNull();
    expect(evalEquation('', 90)).toBeNull();
    expect(evalEquation('+', 90)).toBeNull();
    expect(evalEquation('abc', 90)).toBeNull();
    expect(evalEquation('1/0', 90)).toBeNull();
  });
});

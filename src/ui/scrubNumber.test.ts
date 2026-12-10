import { describe, expect, it } from 'vitest';
import { parseNumberInput } from './ScrubNumber';

describe('parseNumberInput', () => {
  it('接受普通数字、小数逗号与负号', () => {
    expect(parseNumberInput('42')).toBe(42);
    expect(parseNumberInput('12,5')).toBe(12.5);
    expect(parseNumberInput('  -8 ')).toBe(-8);
  });

  it('计算常规算式', () => {
    expect(parseNumberInput('120+40')).toBe(160);
    expect(parseNumberInput('300/2')).toBe(150);
    expect(parseNumberInput('(24*3)-2')).toBe(70);
    expect(parseNumberInput('10 + 5 * 2')).toBe(20);
    expect(parseNumberInput('16×4')).toBe(64);
    expect(parseNumberInput('90÷3')).toBe(30);
  });

  it('以运算符开头时基于当前值计算', () => {
    expect(parseNumberInput('+10', 40)).toBe(50);
    expect(parseNumberInput('*2', 40)).toBe(80);
    expect(parseNumberInput('/4', 40)).toBe(10);
    expect(parseNumberInput('-5', 40)).toBe(35);
    expect(parseNumberInput('x/2+6', 40)).toBe(26);
  });

  it('拒绝空值与非法内容', () => {
    expect(parseNumberInput('')).toBeNull();
    expect(parseNumberInput('   ')).toBeNull();
    expect(parseNumberInput('abc')).toBeNull();
    expect(parseNumberInput('1+alert(1)')).toBeNull();
    expect(parseNumberInput('1/0')).toBeNull();
  });
});

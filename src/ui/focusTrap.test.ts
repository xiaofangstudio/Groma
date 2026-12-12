import { describe, expect, it } from 'vitest';
import { nextFocusIndex } from './useFocusTrap';

describe('nextFocusIndex', () => {
  it('容器为空时不返回任何下标', () => {
    expect(nextFocusIndex(0, -1, false)).toBe(-1);
    expect(nextFocusIndex(0, 2, true)).toBe(-1);
  });

  it('焦点在容器外时，Tab 进第一个、Shift+Tab 进最后一个', () => {
    expect(nextFocusIndex(3, -1, false)).toBe(0);
    expect(nextFocusIndex(3, -1, true)).toBe(2);
  });

  it('在首尾之间环绕', () => {
    expect(nextFocusIndex(3, 2, false)).toBe(0);
    expect(nextFocusIndex(3, 0, true)).toBe(2);
  });

  it('中间按顺序前后移动', () => {
    expect(nextFocusIndex(4, 1, false)).toBe(2);
    expect(nextFocusIndex(4, 1, true)).toBe(0);
  });
});

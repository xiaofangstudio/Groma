import { describe, expect, it } from 'vitest';
import { defaultLayoutGrid } from './layoutGrid';
import { exportGridTokens, importGridTokens } from './gridTokens';

describe('布局网格令牌', () => {
  it('导出后能原样重建规则，不带旧 id', () => {
    const grids = [
      { ...defaultLayoutGrid('columns', 0), color: '#2563EB', count: 8, gutter: 24, margin: 40 },
      { ...defaultLayoutGrid('grid', 1), sectionSize: 16, margin: 8 },
    ];
    const text = exportGridTokens(grids);
    expect(text).toContain('"format": "groma.grids"');
    const parsed = importGridTokens(text);
    expect(parsed).not.toBeNull();
    expect(parsed).toHaveLength(2);
    expect(parsed?.[0]).toMatchObject({ type: 'columns', color: '#2563EB', count: 8, gutter: 24, margin: 40 });
    expect(parsed?.[1]).toMatchObject({ type: 'grid', sectionSize: 16, margin: 8 });
    expect(parsed?.[0].id).not.toBe(grids[0].id);
  });

  it('拒绝坏 JSON、错误格式和空网格', () => {
    expect(importGridTokens('not json')).toBeNull();
    expect(importGridTokens(JSON.stringify({ format: 'other', version: 1, grids: [] }))).toBeNull();
    expect(importGridTokens(JSON.stringify({ format: 'groma.grids', version: 1, grids: [] }))).toBeNull();
    expect(importGridTokens(JSON.stringify({ format: 'groma.grids', version: 1, grids: [{ type: 'radial' }] }))).toBeNull();
  });

  it('数值越界会夹到安全范围，颜色非法回退默认色', () => {
    const text = JSON.stringify({
      format: 'groma.grids',
      version: 1,
      grids: [{ type: 'columns', color: 'red', opacity: 9, count: 999, gutter: -4, margin: -1 }],
    });
    const parsed = importGridTokens(text);
    expect(parsed?.[0].opacity).toBe(1);
    expect(parsed?.[0].count).toBe(128);
    expect(parsed?.[0].gutter).toBe(0);
    expect(parsed?.[0].margin).toBe(0);
    expect(parsed?.[0].color).toMatch(/^#[0-9A-F]{6}$/i);
  });
});

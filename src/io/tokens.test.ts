import { describe, expect, it } from 'vitest';
import { createDoc } from '../core/doc';
import { styleTokensCss, styleTokensJson } from './tokens';

describe('设计令牌导出', () => {
  it('把填充样式导出为 CSS 变量，并保留多填充顺序', () => {
    const doc = createDoc('令测试', 400, 300);
    doc.styles = {
      'style-brand': {
        id: 'style-brand',
        name: '品牌 / 主色',
        kind: 'fill',
        fills: [
          { type: 'linear', color: '#0EA5E9', opacity: 1, x1: 0, y1: 0, x2: 100, y2: 0, stops: [{ offset: 0, color: '#0EA5E9', opacity: 1 }, { offset: 1, color: '#6366F1', opacity: 1 }] },
          { type: 'solid', color: '#FFFFFF', opacity: 0.18 },
        ],
      },
    };
    const css = styleTokensCss(doc);
    expect(css).toContain('--groma-fill-1-品牌-主色');
    expect(css).toContain('linear-gradient(90deg');
    expect(css).toContain('rgba(255, 255, 255, 0.18)');
    expect(css.startsWith('/* Groma 设计令牌')).toBe(true);
  });

  it('导出 JSON 令牌清单与样式一一对应', () => {
    const doc = createDoc('令测试', 400, 300);
    doc.styles = {
      'style-text': {
        id: 'style-text',
        name: '标题',
        kind: 'text',
        textStyle: {
          fontSize: 32,
          fontWeight: 700,
          fontFamily: 'Segoe UI, sans-serif',
          italic: false,
          align: 'left',
          lineHeight: 1.2,
          letterSpacing: 0,
          paragraphSpacing: 0,
          listStyle: 'none',
        },
      },
    };
    const parsed = JSON.parse(styleTokensJson(doc)) as { tokens: Array<{ variable: string; value: string }> };
    expect(parsed.tokens).toHaveLength(1);
    expect(parsed.tokens[0].variable).toBe('--groma-text-1-标题');
    expect(parsed.tokens[0].value).toBe('700 32px/1.2 Segoe UI, sans-serif');
  });

  it('布局网格样式导出为 CSS 变量摘要', () => {
    const doc = createDoc('网格令牌', 400, 300);
    doc.styles = {
      'style-grid': {
        id: 'style-grid',
        name: '12 列',
        kind: 'grid',
        layoutGrids: [
          { id: 'g1', type: 'columns', visible: true, color: '#FF0000', opacity: 0.15, count: 12, gutter: 16, margin: 24, sectionSize: 8 },
          { id: 'g2', type: 'grid', visible: false, color: '#00FF00', opacity: 0.15, count: 1, gutter: 0, margin: 0, sectionSize: 8 },
        ],
      },
    };
    const css = styleTokensCss(doc);
    expect(css).toContain('--groma-grid-1-12-列');
    expect(css).toContain('columns 12 · gap 16px · margin 24px');
    expect(css).not.toContain('grid 8px');
  });

  it('变量按当前 Mode 导出为 CSS/JSON 令牌', () => {
    const doc = createDoc('变量令牌', 400, 300);
    doc.variables = {
      theme: {
        id: 'theme',
        name: '主题',
        modes: [{ id: 'light', name: '浅色' }, { id: 'dark', name: '深色' }],
        defaultModeId: 'light',
        variables: {
          'color-primary': {
            id: 'color-primary',
            name: '主色',
            type: 'color',
            collectionId: 'theme',
            values: { light: '#2563EB', dark: '#F2B705' },
          },
          'radius-card': {
            id: 'radius-card',
            name: '卡片圆角',
            type: 'number',
            collectionId: 'theme',
            values: { light: 8, dark: 18 },
          },
        },
      },
    };
    doc.variableModes = { theme: 'dark' };
    const css = styleTokensCss(doc);
    expect(css).toContain('--groma-var-主题-主色: #F2B705;');
    expect(css).toContain('--groma-var-主题-卡片圆角: 18;');
    const parsed = JSON.parse(styleTokensJson(doc)) as { variables: Array<{ variable: string; value: string; mode: string }> };
    expect(parsed.variables).toHaveLength(2);
    expect(parsed.variables[0].mode).toBe('深色');
    expect(parsed.variables[0].variable).toBe('--groma-var-主题-主色');
  });
});

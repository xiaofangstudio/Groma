import { describe, expect, it } from 'vitest';
import { createDoc } from './doc';
import {
  applyVariableImport,
  buildVariableExportCsv,
  buildVariableExportJson,
  coerceColor,
  coerceValue,
  parseCsvRows,
  parseVariableFile,
} from './variablePort';
import type { GromaDoc, VariableCollection } from './types';

function themed(): GromaDoc {
  const doc = createDoc('变量导入导出');
  const light = 'mode-light';
  const dark = 'mode-dark';
  const collection: VariableCollection = {
    id: 'col-theme',
    name: '主题',
    modes: [
      { id: light, name: 'Light' },
      { id: dark, name: 'Dark' },
    ],
    defaultModeId: light,
    variables: {
      'var-brand': {
        id: 'var-brand',
        name: '主色',
        type: 'color',
        collectionId: 'col-theme',
        values: { [light]: '#F2B705', [dark]: '#FFD75E' },
      },
      'var-accent': {
        id: 'var-accent',
        name: '强调色',
        type: 'color',
        collectionId: 'col-theme',
        values: { [light]: '#2563EB', [dark]: '#60A5FA' },
        alias: 'var-brand',
      },
      'var-radius': {
        id: 'var-radius',
        name: '卡片圆角',
        type: 'number',
        collectionId: 'col-theme',
        values: { [light]: 12, [dark]: 8 },
      },
    },
  };
  return {
    ...doc,
    variables: { 'col-theme': collection },
    variableModes: { 'col-theme': light },
  };
}

let seq = 0;
function makeId(prefix: 'collection' | 'mode' | 'var'): string {
  seq += 1;
  return `${prefix}-${seq}`;
}

describe('变量批量导出', () => {
  it('JSON 按 Mode 名字写出值与引用', () => {
    const parsed = JSON.parse(buildVariableExportJson(themed()));
    expect(parsed.format).toBe('groma-variables');
    expect(parsed.collections).toHaveLength(1);
    expect(parsed.collections[0].default).toBe('Light');
    expect(parsed.collections[0].variables[1].alias).toBe('主题/主色');
    expect(parsed.collections[0].variables[2].values).toEqual({ Light: 12, Dark: 8 });
  });

  it('CSV 一行一个集合·Mode·变量，引用写 集合/变量', () => {
    const rows = parseCsvRows(buildVariableExportCsv(themed()));
    expect(rows[0]).toEqual(['集合', 'Mode', '变量', '类型', '值', '引用']);
    expect(rows.length).toBe(1 + 3 * 2);
    const aliasRow = rows.find((row) => row[2] === '强调色');
    expect(aliasRow?.[5]).toBe('主题/主色');
  });

  it('引号内的逗号与双引号不拆列', () => {
    expect(parseCsvRows('a,"b,c","d""e"\n')).toEqual([['a', 'b,c', 'd"e']]);
  });
});

describe('变量批量导入', () => {
  it('JSON 导出再导入空工程，集合、Mode、值与引用都还原', () => {
    seq = 0;
    const source = buildVariableExportJson(themed());
    const data = parseVariableFile(source, 'theme.json');
    const result = applyVariableImport(createDoc('空'), data, makeId);
    const collection = Object.values(result.doc.variables ?? {})[0];
    expect(result.collectionsCreated).toBe(1);
    expect(result.variablesWritten).toBe(3);
    expect(collection.modes.map((mode) => mode.name)).toEqual(['Light', 'Dark']);
    const brand = Object.values(collection.variables).find((variable) => variable.name === '主色');
    const accent = Object.values(collection.variables).find((variable) => variable.name === '强调色');
    expect(Object.values(brand?.values ?? {})).toEqual(['#F2B705', '#FFD75E']);
    expect(accent?.alias).toBe(brand?.id);
  });

  it('同名集合合并：Mode 追加，同名变量覆盖值且 id 不变', () => {
    seq = 0;
    const doc = themed();
    const csv = ['集合,Mode,变量,类型,值,引用', '主题,Light,主色,颜色,#FF0000,', '主题,高对比,主色,颜色,#FFFFFF,'].join('\n');
    const result = applyVariableImport(doc, parseVariableFile(csv, 'theme.csv'), makeId);
    const collection = result.doc.variables?.['col-theme'];
    if (!collection) throw new Error('主题集合应仍在文档里');
    expect(result.collectionsMerged).toBe(1);
    expect(result.collectionsCreated).toBe(0);
    expect(collection.modes.map((mode) => mode.name)).toEqual(['Light', 'Dark', '高对比']);
    expect(collection.variables['var-brand'].values['mode-light']).toBe('#FF0000');
    const contrast = collection.modes[2].id;
    expect(collection.variables['var-brand'].values[contrast]).toBe('#FFFFFF');
    // 其它变量在新 Mode 下沿用当前值
    expect(collection.variables['var-radius'].values[contrast]).toBe(12);
  });

  it('类型不一致与坏值跳过并写进 warning，不炸整次导入', () => {
    seq = 0;
    const doc = themed();
    const csv = [
      '集合,Mode,变量,类型,值,引用',
      '主题,Light,卡片圆角,颜色,#123456,',
      '主题,Light,新数值,数值,abc,',
      '主题,Light,新布尔,布尔,yes,',
    ].join('\n');
    const result = applyVariableImport(doc, parseVariableFile(csv, 'bad.csv'), makeId);
    expect(result.variablesSkipped).toBe(1);
    expect(result.warnings.join(' ')).toContain('类型是数值');
    const collection = result.doc.variables?.['col-theme'];
    if (!collection) throw new Error('主题集合应仍在文档里');
    expect(collection.variables['var-radius'].type).toBe('number');
    expect(Object.values(collection.variables).some((variable) => variable.name === '新数值')).toBe(false);
    expect(Object.values(collection.variables).some((variable) => variable.name === '新布尔')).toBe(false);
  });

  it('颜色与数值的宽松解析', () => {
    expect(coerceColor('#abc')).toBe('#AABBCC');
    expect(coerceColor('abc')).toBeNull();
    expect(coerceValue('number', ' 18 ')).toBe(18);
    expect(coerceValue('boolean', '是')).toBe(true);
    expect(coerceValue('boolean', 'maybe')).toBeNull();
  });
});

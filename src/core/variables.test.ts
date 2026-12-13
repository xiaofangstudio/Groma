import { describe, expect, it } from 'vitest';
import { createDoc } from './doc';
import { validateDoc } from './schema';
import { activeModeId, applyVariableMode, applyVariableValue, canAliasVariable, canBindVariable, effectiveVariableModes, materializeNodeVariables, materializeVariables, stripVariableModes, stripVariableRefs, variableBindingProps, variableById, variableDependsOnCollection, variableValue } from './variables';
import type { GromaDoc, SceneNode, VariableCollection } from './types';

function themedDoc(): GromaDoc {
  const doc = createDoc('变量', 400, 300);
  const modeA = 'mode-a';
  const modeB = 'mode-b';
  const collection: VariableCollection = {
    id: 'theme',
    name: '主题',
    modes: [
      { id: modeA, name: '浅色' },
      { id: modeB, name: '深色' },
    ],
    defaultModeId: modeA,
    variables: {
      'color-primary': {
        id: 'color-primary',
        name: '主色',
        type: 'color',
        collectionId: 'theme',
        values: { [modeA]: '#2563EB', [modeB]: '#F2B705' },
      },
      'radius-card': {
        id: 'radius-card',
        name: '卡片圆角',
        type: 'number',
        collectionId: 'theme',
        values: { [modeA]: 8, [modeB]: 18 },
      },
    },
  };
  const frameId = doc.nodes[doc.pages[0].rootId].children[0];
  return {
    ...doc,
    variables: { theme: collection },
    variableModes: { theme: modeA },
    nodes: {
      ...doc.nodes,
      [frameId]: {
        ...doc.nodes[frameId],
        variableBindings: { fill: 'color-primary', cornerRadius: 'radius-card' },
      },
    },
  };
}

function aliasDoc(): GromaDoc {
  const doc = themedDoc();
  doc.variables = {
    ...(doc.variables ?? {}),
    semantic: {
      id: 'semantic',
      name: '语义',
      modes: [{ id: 'sem-a', name: '默认' }],
      defaultModeId: 'sem-a',
      variables: {
        'color-alias': {
          id: 'color-alias',
          name: '品牌色引用',
          type: 'color',
          collectionId: 'semantic',
          values: { 'sem-a': '#000000' },
          alias: 'color-primary',
        },
      },
    },
  };
  doc.variableModes = { ...(doc.variableModes ?? {}), semantic: 'sem-a' };
  return doc;
}

describe('Variables 与多 Mode 一期', () => {
  it('读取当前 Mode 值并按绑定刷新填充与圆角', () => {
    const doc = themedDoc();
    const collection = doc.variables?.theme as VariableCollection;
    expect(activeModeId(doc, collection)).toBe('mode-a');
    expect(variableValue(doc, 'color-primary')).toBe('#2563EB');
    const next = materializeVariables({ ...doc, variableModes: { theme: 'mode-b' } }, 'theme');
    const frameId = doc.nodes[doc.pages[0].rootId].children[0];
    const frame = next.doc.nodes[frameId];
    expect(frame.fills[0]?.type).toBe('solid');
    expect(frame.fills[0]?.color).toBe('#F2B705');
    expect(frame.cornerRadius).toBe(18);
    expect(next.beforeNodes[frameId]).toBeTruthy();
    expect(validateDoc(next.doc).ok).toBe(true);
  });

  it('位置、尺寸与旋转可绑定数值变量并随 Mode 物化', () => {
    const doc = themedDoc();
    const frameId = doc.nodes[doc.pages[0].rootId].children[0];
    const frame = {
      ...doc.nodes[frameId],
      variableBindings: { x: 'radius-card', y: 'radius-card', w: 'radius-card', h: 'radius-card', rotation: 'radius-card' },
    };
    const next = materializeVariables(
      { ...doc, nodes: { ...doc.nodes, [frameId]: frame }, variableModes: { theme: 'mode-b' } },
      'theme',
    );
    const after = next.doc.nodes[frameId];
    expect(after.x).toBe(18);
    expect(after.y).toBe(18);
    expect(after.w).toBe(18);
    expect(after.h).toBe(18);
    expect(after.rotation).toBe(18);
    expect(validateDoc(next.doc).ok).toBe(true);
  });

  it('描边颜色、描边宽、间距与内边距同批物化', () => {
    const doc = themedDoc();
    const frameId = doc.nodes[doc.pages[0].rootId].children[0];
    const frame = {
      ...doc.nodes[frameId],
      strokes: [{ color: '#111111', opacity: 1, width: 1, dash: [], cap: 'butt' as const, join: 'miter' as const }],
      layout: {
        mode: 'vertical' as const,
        gap: 8,
        padding: { top: 10, right: 10, bottom: 10, left: 10 },
        align: 'start' as const,
        justify: 'start' as const,
        hug: false,
      },
      variableBindings: { stroke: 'color-primary', strokeWidth: 'radius-card', gap: 'radius-card', padding: 'radius-card' },
    };
    const next = materializeVariables(
      { ...doc, nodes: { ...doc.nodes, [frameId]: frame }, variableModes: { theme: 'mode-b' } },
      'theme',
    );
    const after = next.doc.nodes[frameId];
    expect(after.strokes?.[0].color).toBe('#F2B705');
    expect(after.strokes?.[0].width).toBe(18);
    expect(after.layout?.gap).toBe(18);
    expect(after.layout?.padding).toEqual({ top: 18, right: 18, bottom: 18, left: 18 });
    expect(validateDoc(next.doc).ok).toBe(true);
  });

  it('行高、字距与段距可绑定数值变量并随 Mode 物化', () => {
    const doc = themedDoc();
    const theme = doc.variables?.theme as VariableCollection;
    theme.variables['lh'] = {
      id: 'lh', name: '行高', type: 'number', collectionId: 'theme',
      values: { 'mode-a': 1.2, 'mode-b': 1.6 },
    };
    theme.variables['ls'] = {
      id: 'ls', name: '字距', type: 'number', collectionId: 'theme',
      values: { 'mode-a': 0, 'mode-b': 2.5 },
    };
    theme.variables['ps'] = {
      id: 'ps', name: '段距', type: 'number', collectionId: 'theme',
      values: { 'mode-a': 8, 'mode-b': 16 },
    };
    const text = {
      id: 'text-1', type: 'text', name: '正文', parentId: null,
      children: [], x: 0, y: 0, w: 200, h: 24, rotation: 0, opacity: 1,
      visible: true, locked: false, clipContent: false, fills: [], strokes: [],
      cornerRadius: 0, text: '正文', fontSize: 14, fontWeight: 400,
      lineHeight: 1.2, letterSpacing: 0, paragraphSpacing: 8,
      variableBindings: { fontSize: 'radius-card', lineHeight: 'lh', letterSpacing: 'ls', paragraphSpacing: 'ps' },
    } as unknown as SceneNode;
    expect(variableBindingProps(text)).toEqual(expect.arrayContaining(['lineHeight', 'letterSpacing', 'paragraphSpacing']));
    const next = materializeNodeVariables(doc, text, { theme: 'mode-b' });
    expect(next.fontSize).toBe(18);
    expect(next.lineHeight).toBe(1.6);
    expect(next.letterSpacing).toBe(2.5);
    expect(next.paragraphSpacing).toBe(16);
  });

  it('schema 拒绝无效 Mode、类型错配与失效绑定', () => {
    const doc = themedDoc();
    const broken = {
      ...doc,
      variableModes: { theme: 'missing' },
    };
    let result = validateDoc(broken);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected invalid mode');
    expect(result.errors.join(' ')).toContain('无效 Mode');

    const doc2 = themedDoc();
    const collection = doc2.variables?.theme as VariableCollection;
    collection.variables['color-primary'].values['mode-b'] = 7;
    result = validateDoc(doc2);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected bad color value');

    const doc3 = themedDoc();
    const frameId = doc3.nodes[doc3.pages[0].rootId].children[0];
    doc3.nodes[frameId].variableBindings = { fill: 'radius-card' };
    result = validateDoc(doc3);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected bad binding');
    expect(result.errors.join(' ')).toContain('颜色类型');
  });

  it('未知变量返回 null', () => {
    const doc = themedDoc();
    expect(variableById(doc, 'nope')).toBeNull();
    expect(variableValue(doc, 'nope')).toBeNull();
  });

  it('变量引用解析目标当前 Mode 并沿链刷新', () => {
    const doc = aliasDoc();
    expect(variableValue(doc, 'color-alias')).toBe('#2563EB');
    const themed = { ...doc, variableModes: { ...(doc.variableModes ?? {}), theme: 'mode-b' } };
    expect(variableValue(themed, 'color-alias')).toBe('#F2B705');
    expect(variableDependsOnCollection(themed, 'color-alias', 'theme')).toBe(true);
    const frameId = doc.nodes[doc.pages[0].rootId].children[0];
    const bound = {
      ...themed,
      nodes: {
        ...themed.nodes,
        [frameId]: {
          ...themed.nodes[frameId],
          variableBindings: { fill: 'color-alias' },
          fills: [{ type: 'solid' as const, color: '#2563EB', opacity: 1 }],
        },
      },
    };
    const next = materializeVariables(bound, 'theme');
    expect(next.doc.nodes[frameId].fills[0]?.color).toBe('#F2B705');
    expect(validateDoc(next.doc).ok).toBe(true);
  });

  it('拒绝跨类型引用与循环引用', () => {
    const doc = aliasDoc();
    const alias = doc.variables?.semantic?.variables['color-alias'];
    expect(alias && canAliasVariable(doc, alias.id, 'color-primary')).toBe(true);
    expect(canAliasVariable(doc, 'color-primary', 'color-alias')).toBe(false);
    if (!alias) throw new Error('missing alias');
    alias.alias = 'radius-card';
    let result = validateDoc(doc);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected type alias error');
    expect(result.errors.join(' ')).toContain('同类型');

    const cyclic = aliasDoc();
    const color = cyclic.variables?.theme?.variables['color-primary'];
    if (!color) throw new Error('missing color');
    color.alias = 'color-alias';
    result = validateDoc(cyclic);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected cycle error');
    expect(result.errors.join(' ')).toContain('循环引用');
  });

  it('文本、可见性与不透明度绑定同批物化', () => {
    const doc = themedDoc();
    const collection = doc.variables?.theme as VariableCollection;
    collection.variables['copy-title'] = {
      id: 'copy-title',
      name: '标题文案',
      type: 'string',
      collectionId: 'theme',
      values: { 'mode-a': '旧标题', 'mode-b': '新标题' },
    };
    collection.variables['show-title'] = {
      id: 'show-title',
      name: '显示标题',
      type: 'boolean',
      collectionId: 'theme',
      values: { 'mode-a': true, 'mode-b': false },
    };
    collection.variables['alpha-soft'] = {
      id: 'alpha-soft',
      name: '柔和透明度',
      type: 'number',
      collectionId: 'theme',
      values: { 'mode-a': 100, 'mode-b': 140 },
    };
    const frameId = doc.nodes[doc.pages[0].rootId].children[0];
    const base = doc.nodes[frameId];
    const textNode = {
      ...base,
      id: 'text-a',
      type: 'text' as const,
      name: '标题',
      text: '旧标题',
      fontSize: 24,
      fontWeight: 400,
      children: [],
      parentId: frameId,
      variableBindings: { text: 'copy-title', visible: 'show-title', opacity: 'alpha-soft' },
    } as SceneNode;
    const bound: GromaDoc = {
      ...doc,
      nodes: {
        ...doc.nodes,
        'text-a': textNode,
        [frameId]: { ...doc.nodes[frameId], children: [...doc.nodes[frameId].children, 'text-a'] },
      },
      variableModes: { theme: 'mode-b' },
    };
    expect(variableBindingProps(textNode)).toContain('text');
    expect(canBindVariable(collection.variables['copy-title'], 'text')).toBe(true);
    expect(canBindVariable(collection.variables['show-title'], 'text')).toBe(false);
    const next = materializeVariables(bound, 'theme');
    const after = next.doc.nodes['text-a'];
    expect(after.type).toBe('text');
    if (after.type !== 'text') throw new Error('expected text node');
    expect(after.text).toBe('新标题');
    expect(after.visible).toBe(false);
    expect(after.opacity).toBe(1);
    const check = validateDoc(next.doc);
    expect(check.ok).toBe(true);
  });

  it('渐变色标按稳定色标 id 绑定颜色变量，切 Mode 只改绑定色标', () => {
    const doc = themedDoc();
    const frameId = doc.nodes[doc.pages[0].rootId].children[0];
    doc.nodes[frameId] = {
      ...doc.nodes[frameId],
      variableBindings: { cornerRadius: 'radius-card' },
      fills: [
        {
          type: 'linear',
          color: '#2563EB',
          opacity: 1,
          x1: 0,
          y1: 0,
          x2: 1,
          y2: 0,
          stops: [
            { offset: 0, color: '#2563EB', opacity: 1, id: 'stop-a' },
            { offset: 1, color: '#FFFFFF', opacity: 1, id: 'stop-b' },
          ],
        },
      ],
      gradientStopBindings: { 'stop-a': 'color-primary' },
    };
    const light = materializeVariables(doc, 'theme').doc;
    const lightFill = light.nodes[frameId].fills[0];
    if (lightFill.type !== 'linear') throw new Error('expected linear fill');
    expect(lightFill.stops.map((stop) => stop.color)).toEqual(['#2563EB', '#FFFFFF']);
    const dark = materializeVariables({ ...light, variableModes: { theme: 'mode-b' } }, 'theme').doc;
    const darkFill = dark.nodes[frameId].fills[0];
    if (darkFill.type !== 'linear') throw new Error('expected linear fill');
    expect(darkFill.stops.map((stop) => stop.color)).toEqual(['#F2B705', '#FFFFFF']);
    expect(validateDoc(dark).ok).toBe(true);
    const stripped = stripVariableRefs(dark, new Set(['color-primary']));
    expect(stripped.nodes[frameId].gradientStopBindings).toBeUndefined();
  });

  it('删除变量时清掉节点绑定与其它变量引用', () => {
    const doc = aliasDoc();
    const frameId = doc.nodes[doc.pages[0].rootId].children[0];
    doc.nodes[frameId] = { ...doc.nodes[frameId], variableBindings: { fill: 'color-primary', stroke: 'color-alias' } };
    const radius = doc.variables?.theme?.variables['radius-card'];
    if (radius) radius.alias = 'color-primary';
    const cleaned = stripVariableRefs(doc, new Set(['color-primary']));
    expect(cleaned.nodes[frameId].variableBindings).toEqual({ stroke: 'color-alias' });
    expect(cleaned.variables?.semantic?.variables['color-alias'].alias).toBeUndefined();
    expect(cleaned.variables?.theme?.variables['radius-card'].alias).toBeUndefined();
    expect(validateDoc(cleaned).ok).toBe(true);
  });

  it('原型设置变量按类型解析并立即物化绑定层', () => {
    const doc = themedDoc();
    const frameId = doc.nodes[doc.pages[0].rootId].children[0];
    const next = applyVariableValue(doc, 'color-primary', '#27AE60');
    if (!next) throw new Error('expected color update');
    expect(next.variables?.theme.variables['color-primary'].values['mode-a']).toBe('#27ae60');
    expect(next.nodes[frameId].fills[0]?.color).toBe('#27ae60');
    expect(validateDoc(next).ok).toBe(true);

    const radius = applyVariableValue(next, 'radius-card', '42');
    if (!radius) throw new Error('expected number update');
    expect(radius.variables?.theme.variables['radius-card'].values['mode-a']).toBe(42);
    expect(radius.nodes[frameId].cornerRadius).toBe(42);
  });

  it('原型设置变量拒绝非法值与别名变量', () => {
    const doc = aliasDoc();
    expect(applyVariableValue(doc, 'color-primary', 'not-a-color')).toBeNull();
    expect(applyVariableValue(doc, 'radius-card', 'abc')).toBeNull();
    expect(applyVariableValue(doc, 'color-alias', '#111111')).toBeNull();
    expect(applyVariableValue(doc, 'missing', '#111111')).toBeNull();
  });

  it('原型切换变量模式会切当前 Mode 并物化绑定层', () => {
    const doc = themedDoc();
    const frameId = doc.nodes[doc.pages[0].rootId].children[0];
    const next = applyVariableMode(doc, 'theme', 'mode-b');
    if (!next) throw new Error('expected mode switch');
    expect(next.variableModes?.theme).toBe('mode-b');
    expect(next.nodes[frameId].fills[0]?.color).toBe('#F2B705');
    expect(next.nodes[frameId].cornerRadius).toBe(18);
    expect(validateDoc(next).ok).toBe(true);
    expect(applyVariableMode(doc, 'theme', 'missing')).toBeNull();
    expect(applyVariableMode(doc, 'missing', 'mode-b')).toBeNull();
  });

  it('画板级 Mode 覆盖互不影响，子层可再覆盖且继承最近一层', () => {
    const doc = themedDoc();
    const page = doc.nodes[doc.pages[0].rootId];
    const frameId = page.children[0];
    const base = doc.nodes[frameId];
    const child: SceneNode = {
      ...base,
      id: 'child-dark',
      name: '深色里的浅色子画板',
      parentId: 'dark-frame',
      children: [],
      x: 12,
      y: 12,
      w: 120,
      h: 80,
      variableBindings: { fill: 'color-primary' },
      variableModes: { theme: 'mode-a' },
    };
    const dark: SceneNode = {
      ...base,
      id: 'dark-frame',
      name: '深色画板',
      x: 500,
      children: ['child-dark'],
      variableBindings: { fill: 'color-primary' },
      variableModes: { theme: 'mode-b' },
    };
    const light: SceneNode = {
      ...base,
      id: 'light-frame',
      name: '浅色画板',
      x: 1000,
      children: [],
      variableBindings: { fill: 'color-primary' },
    };
    const nodes = {
      ...doc.nodes,
      [frameId]: { ...base, children: [] },
      'dark-frame': dark,
      'child-dark': child,
      'light-frame': light,
      [page.id]: { ...page, children: [frameId, 'dark-frame', 'light-frame'] },
    };
    const next = materializeVariables({ ...doc, nodes }).doc;
    expect(next.nodes['light-frame'].fills[0]?.color).toBe('#2563EB');
    expect(next.nodes['dark-frame'].fills[0]?.color).toBe('#F2B705');
    expect(next.nodes['child-dark'].fills[0]?.color).toBe('#2563EB');
    expect(effectiveVariableModes(next, next.nodes['child-dark'])).toEqual({ theme: 'mode-a' });

    const withoutChildOverride = materializeVariables({
      ...next,
      nodes: { ...next.nodes, 'child-dark': { ...next.nodes['child-dark'], variableModes: undefined } },
    }).doc;
    expect(withoutChildOverride.nodes['child-dark'].fills[0]?.color).toBe('#F2B705');
    expect(effectiveVariableModes(withoutChildOverride, withoutChildOverride.nodes['child-dark'])).toEqual({ theme: 'mode-b' });
    expect(validateDoc(withoutChildOverride).ok).toBe(true);

    const cleaned = stripVariableModes(withoutChildOverride, new Set(['theme']));
    expect(cleaned.nodes['dark-frame'].variableModes).toBeUndefined();
  });
});

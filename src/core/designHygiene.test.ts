import { describe, expect, it } from 'vitest';
import { createDoc } from './doc';
import { unusedStyles, unusedVariables } from './designHygiene';
import type { GromaDoc, SceneNode, Style, VariableCollection } from './types';

function frameOf(doc: GromaDoc): SceneNode {
  return doc.nodes[doc.nodes[doc.pages[0].rootId].children[0]];
}

function style(id: string, name: string): Style {
  return { id, name, kind: 'fill', fills: [{ type: 'solid', color: '#2563EB', opacity: 1 }] };
}

describe('unusedStyles', () => {
  it('被图层引用过的样式不算未使用', () => {
    const doc = createDoc();
    doc.styles = { 'st-used': style('st-used', '主色'), 'st-idle': style('st-idle', '闲置') };
    const frame = frameOf(doc);
    frame.styleRefs = { fill: 'st-used' };
    expect(unusedStyles(doc).map((item) => item.name)).toEqual(['闲置']);
  });
});

describe('unusedVariables', () => {
  it('被绑定或被 alias 的变量都不算未使用', () => {
    const doc = createDoc();
    const collection: VariableCollection = {
      id: 'col-a',
      name: '主题',
      defaultModeId: 'mode-a',
      modes: [{ id: 'mode-a', name: '默认' }],
      variables: {
        'var-bound': { id: 'var-bound', name: '主色', type: 'color', collectionId: 'col-a', values: { 'mode-a': '#2563EB' } },
        'var-alias-source': { id: 'var-alias-source', name: '次色', type: 'color', collectionId: 'col-a', values: { 'mode-a': '#111111' } },
        'var-idle': { id: 'var-idle', name: '闲置色', type: 'color', collectionId: 'col-a', values: { 'mode-a': '#999999' } },
      },
    };
    doc.variables = { 'col-a': collection };
    const frame = frameOf(doc);
    frame.variableBindings = { fill: 'var-bound' };
    collection.variables['var-bound'].alias = 'var-alias-source';
    expect(unusedVariables(doc).map((item) => item.name)).toEqual(['闲置色']);
  });
});

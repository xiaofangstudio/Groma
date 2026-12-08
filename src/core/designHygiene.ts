import type { GromaDoc, Style, VariableCollection } from './types';

export interface UnusedStyle {
  id: string;
  name: string;
  kind: Style['kind'];
}

export interface UnusedVariable {
  id: string;
  name: string;
  collectionName: string;
}

function referencedStyleIds(doc: GromaDoc): Set<string> {
  const used = new Set<string>();
  for (const node of Object.values(doc.nodes)) {
    const refs = node.styleRefs;
    if (!refs) continue;
    for (const value of Object.values(refs)) if (value) used.add(value);
  }
  return used;
}

function referencedVariableIds(doc: GromaDoc): Set<string> {
  const used = new Set<string>();
  for (const node of Object.values(doc.nodes)) {
    const bindings = node.variableBindings;
    if (!bindings) continue;
    for (const value of Object.values(bindings)) if (value) used.add(value);
  }
  // 变量间的 alias 也算引用，被引用的一方不能算未使用。
  for (const collection of Object.values(doc.variables ?? {})) {
    for (const variable of Object.values((collection as VariableCollection).variables ?? {})) {
      if (variable.alias) used.add(variable.alias);
    }
  }
  return used;
}

/** 建了但没有任何图层挂过的样式，删掉能减体积又不影响画面。 */
export function unusedStyles(doc: GromaDoc): UnusedStyle[] {
  const used = referencedStyleIds(doc);
  return Object.values(doc.styles ?? {})
    .filter((style) => !used.has(style.id))
    .map((style) => ({ id: style.id, name: style.name, kind: style.kind }))
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
}

/** 没有任何图层绑定、也没有被其他变量 alias 的变量。 */
export function unusedVariables(doc: GromaDoc): UnusedVariable[] {
  const used = referencedVariableIds(doc);
  const result: UnusedVariable[] = [];
  for (const collection of Object.values(doc.variables ?? {})) {
    const typed = collection as VariableCollection;
    for (const variable of Object.values(typed.variables ?? {})) {
      if (used.has(variable.id)) continue;
      result.push({ id: variable.id, name: variable.name, collectionName: typed.name });
    }
  }
  return result.sort((a, b) => a.collectionName.localeCompare(b.collectionName, 'zh-Hans-CN') || a.name.localeCompare(b.name, 'zh-Hans-CN'));
}

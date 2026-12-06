import type { CodeConnect, ComponentProperty, GromaDoc, SceneNode } from './types';
import { instancePropertyValue } from './componentProperties';

export interface CodeConnectContext {
  master: SceneNode;
  instance: SceneNode | null;
  codeConnect: CodeConnect;
  props: Array<{ name: string; value: string }>;
  code: string;
}

function nearestInstanceRoot(doc: GromaDoc, nodeId: string): SceneNode | null {
  let current = doc.nodes[nodeId];
  const guard = new Set<string>();
  while (current && !guard.has(current.id)) {
    guard.add(current.id);
    if (current.componentOf) return current;
    if (!current.parentId) return null;
    current = doc.nodes[current.parentId];
  }
  return null;
}

function nearestComponentMaster(doc: GromaDoc, nodeId: string): SceneNode | null {
  let current = doc.nodes[nodeId];
  const guard = new Set<string>();
  while (current && !guard.has(current.id)) {
    guard.add(current.id);
    if (current.componentOf) return null;
    if (current.isComponent) return current;
    if (!current.parentId) return null;
    current = doc.nodes[current.parentId];
  }
  return null;
}

function formatValue(
  doc: GromaDoc,
  property: ComponentProperty,
  value: boolean | string | number,
): string {
  if (property.type === 'boolean') return value ? 'true' : 'false';
  if (property.type === 'numeric') return String(value);
  if (property.type === 'swap') {
    const target = doc.nodes[String(value)];
    return target?.codeConnect?.componentName || target?.name || String(value);
  }
  return String(value);
}

/** 选中组件/实例/实例子层时，找到可展示的 Code Connect 上下文。 */
export function codeConnectForNode(doc: GromaDoc, nodeId: string): CodeConnectContext | null {
  const instance = nearestInstanceRoot(doc, nodeId);
  const master = instance
    ? (instance.componentOf ? doc.nodes[instance.componentOf] ?? null : null)
    : nearestComponentMaster(doc, nodeId);
  if (!master?.codeConnect) return null;
  const codeConnect = master.codeConnect;
  const properties = instance ? master.componentProperties ?? [] : master.componentProperties ?? [];
  const props = properties.map((property) => ({
    name: property.name,
    value: formatValue(doc, property, instance ? instancePropertyValue(instance, property) : property.defaultValue),
  }));
  const values = new Map(props.map((item) => [item.name, item.value]));
  const code = codeConnect.template.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_, token: string) => {
    const value = values.get(token.trim());
    return value === undefined ? '' : value;
  });
  return { master, instance, codeConnect, props, code };
}

/** 校验 Code Connect 模板里的占位符都能对上属性名，返回无法识别的占位符。 */
export function unknownCodeConnectTokens(
  template: string,
  properties: Array<Pick<ComponentProperty, 'name'>>,
): string[] {
  const names = new Set(properties.map((property) => property.name));
  const unknown = new Set<string>();
  for (const match of template.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)) {
    const token = match[1].trim();
    if (token && !names.has(token)) unknown.add(token);
  }
  return [...unknown];
}

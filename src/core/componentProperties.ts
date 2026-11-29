import type { ComponentProperty, GromaDoc, SceneNode } from './types';

/** 从实例子层或实例根找到主组件；不是实例时返回 null。 */
export function masterOfInstance(doc: GromaDoc, nodeId: string): SceneNode | null {
  let current = doc.nodes[nodeId];
  const guard = new Set<string>();
  while (current && !guard.has(current.id)) {
    guard.add(current.id);
    if (current.componentOf) return doc.nodes[current.componentOf] ?? null;
    if (!current.parentId) return null;
    current = doc.nodes[current.parentId];
  }
  return null;
}

/** 选中层如果位于主组件内部，返回最近的主组件根；实例内部返回 null。 */
export function componentPropertyOwner(doc: GromaDoc, nodeId: string): SceneNode | null {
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

export function propertiesForInstance(doc: GromaDoc, instance: SceneNode): ComponentProperty[] {
  if (!instance.componentOf) return [];
  return doc.nodes[instance.componentOf]?.componentProperties ?? [];
}

/** 实例属性当前值：实例覆盖优先，其次主组件默认值。 */
export function instancePropertyValue(
  instance: SceneNode,
  property: ComponentProperty,
): boolean | string | number {
  const override = instance.instanceOverrides?.[property.path];
  if (property.type === 'boolean' && typeof override?.visible === 'boolean') return override.visible;
  if (property.type === 'text' && typeof override?.text === 'string') return override.text;
  if (property.type === 'swap' && typeof override?.swapTo === 'string') return override.swapTo;
  if (property.type === 'numeric' && property.numericField) {
    const value = override?.[property.numericField];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
  }
  return property.defaultValue;
}

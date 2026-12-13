import type { GromaDoc, SceneNode, Variable, VariableCollection, VariableType } from './types';

export type VariableProp =
  | 'fill'
  | 'stroke'
  | 'cornerRadius'
  | 'strokeWidth'
  | 'gap'
  | 'padding'
  | 'fontSize'
  | 'lineHeight'
  | 'letterSpacing'
  | 'paragraphSpacing'
  | 'opacity'
  | 'text'
  | 'visible'
  | 'x'
  | 'y'
  | 'w'
  | 'h'
  | 'rotation';

export const VARIABLE_PROP_LABEL: Record<VariableProp, string> = {
  fill: '填充',
  stroke: '描边颜色',
  cornerRadius: '圆角',
  strokeWidth: '描边宽度',
  gap: '自动布局间距',
  padding: '内边距',
  fontSize: '字号',
  lineHeight: '行高',
  letterSpacing: '字距',
  paragraphSpacing: '段距',
  opacity: '不透明度',
  text: '文本内容',
  visible: '图层可见性',
  x: 'X 位置',
  y: 'Y 位置',
  w: '宽度',
  h: '高度',
  rotation: '旋转',
};

const COLOR_PROPS = new Set<VariableProp>(['fill', 'stroke']);

/** 节点当前可绑定的变量属性；只露出节点真正持有的字段。 */
export function variableBindingProps(node: SceneNode): VariableProp[] {
  if (node.type === 'page') return [];
  const props: VariableProp[] = [];
  if (node.type === 'text') props.push('text');
  props.push('fill', 'opacity', 'visible', 'x', 'y', 'w', 'h', 'rotation');
  if (node.strokes?.length) {
    props.push('stroke', 'strokeWidth');
  }
  if (node.type !== 'text') props.push('cornerRadius');
  if (node.layout) props.push('gap', 'padding');
  if (node.fontSize !== undefined) props.push('fontSize');
  if (node.type === 'text') props.push('lineHeight', 'letterSpacing', 'paragraphSpacing');
  return props;
}

export function variableCollections(doc: GromaDoc): VariableCollection[] {
  return Object.values(doc.variables ?? {}).sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
}

export function variableById(doc: GromaDoc, variableId: string): Variable | null {
  for (const collection of Object.values(doc.variables ?? {})) {
    const variable = collection.variables[variableId];
    if (variable) return variable;
  }
  return null;
}

export function activeModeId(doc: GromaDoc, collection: VariableCollection): string {
  const mode = doc.variableModes?.[collection.id];
  return collection.modes.some((item) => item.id === mode) ? (mode as string) : collection.defaultModeId;
}

export function variableValue(
  doc: GromaDoc,
  variableId: string,
  modeId?: string,
  modeOverrides?: Record<string, string>,
): string | number | boolean | null {
  const seen = new Set<string>();
  let currentId = variableId;
  let requestedMode = modeId;
  while (!seen.has(currentId)) {
    seen.add(currentId);
    const variable = variableById(doc, currentId);
    if (!variable) return null;
    if (variable.alias) {
      currentId = variable.alias;
      if (!modeOverrides) requestedMode = undefined;
      continue;
    }
    const collection = doc.variables?.[variable.collectionId];
    if (!collection) return null;
    const override = modeOverrides?.[collection.id];
    const mode =
      override && collection.modes.some((item) => item.id === override)
        ? override
        : requestedMode ?? activeModeId(doc, collection);
    const value = variable.values[mode];
    return value === undefined ? null : value;
  }
  return null;
}

/** 从节点向上收集画板级 Mode 覆盖；离节点最近的覆盖优先，页面根不参与。 */
export function effectiveVariableModes(doc: GromaDoc, node: SceneNode): Record<string, string> {
  const modes: Record<string, string> = {};
  const seen = new Set<string>();
  let cursor: SceneNode | undefined = node;
  while (cursor && cursor.type !== 'page' && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    for (const [collectionId, modeId] of Object.entries(cursor.variableModes ?? {})) {
      if (modes[collectionId]) continue;
      const collection = doc.variables?.[collectionId];
      if (collection?.modes.some((mode) => mode.id === modeId)) modes[collectionId] = modeId;
    }
    cursor = cursor.parentId ? doc.nodes[cursor.parentId] : undefined;
  }
  return modes;
}

export function canAliasVariable(doc: GromaDoc, sourceId: string, targetId: string): boolean {
  const source = variableById(doc, sourceId);
  const target = variableById(doc, targetId);
  if (!source || !target || source.id === target.id || source.type !== target.type) return false;
  const seen = new Set<string>([target.id]);
  let cursor: Variable | null = target;
  while (cursor?.alias) {
    if (cursor.alias === source.id) return false;
    if (seen.has(cursor.alias)) return false;
    seen.add(cursor.alias);
    cursor = variableById(doc, cursor.alias);
  }
  return true;
}

/** 变量本身或 alias 链上是否落在指定集合；用于 Mode/值变更后精确刷新依赖节点。 */
export function variableDependsOnCollection(doc: GromaDoc, variableId: string, collectionId: string): boolean {
  const seen = new Set<string>();
  let cursor = variableById(doc, variableId);
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    if (cursor.collectionId === collectionId) return true;
    if (!cursor.alias) return false;
    cursor = variableById(doc, cursor.alias);
  }
  return false;
}

export function canBindVariable(variable: Variable, prop: VariableProp): boolean {
  if (prop === 'text') return variable.type === 'string';
  if (prop === 'visible') return variable.type === 'boolean';
  return COLOR_PROPS.has(prop) ? variable.type === 'color' : variable.type === 'number';
}

/** 返回把变量当前 Mode 值写入字面属性后的节点；不改变绑定本身。 */
export function materializeNodeVariables(
  doc: GromaDoc,
  node: SceneNode,
  modes?: Record<string, string>,
): SceneNode {
  const bindings = node.variableBindings ?? {};
  if (Object.keys(bindings).length === 0 && !node.gradientStopBindings) return node;
  const resolve = (id: string) => variableValue(doc, id, undefined, modes);
  let next = node;
  const fillId = bindings.fill;
  if (fillId) {
    const value = resolve(fillId);
    if (typeof value === 'string') {
      const first = next.fills[0];
      if (first?.type === 'solid') {
        if (first.color.toLowerCase() !== value.toLowerCase()) {
          next = { ...next, fills: [{ ...first, color: value }, ...next.fills.slice(1)] };
        }
      } else {
        next = { ...next, fills: [{ type: 'solid', color: value, opacity: 1 }, ...next.fills] };
      }
    }
  }
  const stopBindings = node.gradientStopBindings;
  if (stopBindings && Object.keys(stopBindings).length > 0) {
    const fills = next.fills.map((paint) => {
      if (paint.type !== 'linear' && paint.type !== 'radial') return paint;
      let changed = false;
      const stops = paint.stops.map((stop) => {
        const variableId = stop.id ? stopBindings[stop.id] : undefined;
        if (!variableId) return stop;
        const value = resolve(variableId);
        if (typeof value !== 'string' || stop.color.toLowerCase() === value.toLowerCase()) return stop;
        changed = true;
        return { ...stop, color: value };
      });
      return changed ? { ...paint, stops } : paint;
    });
    if (fills.some((paint, index) => paint !== next.fills[index])) {
      next = { ...next, fills };
    }
  }
  const radiusId = bindings.cornerRadius;
  if (radiusId) {
    const value = resolve(radiusId);
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
      const rounded = Math.round(value);
      if (next.cornerRadius !== rounded || next.cornerRadii !== undefined) {
        next = { ...next, cornerRadius: rounded, cornerRadii: undefined };
      }
    }
  }
  const strokeId = bindings.stroke;
  if (strokeId) {
    const value = resolve(strokeId);
    const strokes = next.strokes ?? [];
    const first = strokes[0];
    if (typeof value === 'string' && first && first.color.toLowerCase() !== value.toLowerCase()) {
      next = { ...next, strokes: [{ ...first, color: value }, ...strokes.slice(1)] };
    }
  }
  const strokeWidthId = bindings.strokeWidth;
  if (strokeWidthId) {
    const value = resolve(strokeWidthId);
    const strokes = next.strokes ?? [];
    const first = strokes[0];
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0 && first) {
      const width = Math.round(value * 100) / 100;
      if (first.width !== width) next = { ...next, strokes: [{ ...first, width }, ...strokes.slice(1)] };
    }
  }
  const gapId = bindings.gap;
  if (gapId && next.layout) {
    const value = resolve(gapId);
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
      const gap = Math.round(value);
      if (next.layout.gap !== gap) next = { ...next, layout: { ...next.layout, gap } };
    }
  }
  const paddingId = bindings.padding;
  if (paddingId && next.layout) {
    const value = resolve(paddingId);
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
      const padding = Math.round(value);
      const current = next.layout.padding;
      if (current.top !== padding || current.right !== padding || current.bottom !== padding || current.left !== padding) {
        next = { ...next, layout: { ...next.layout, padding: { top: padding, right: padding, bottom: padding, left: padding } } };
      }
    }
  }
  const fontSizeId = bindings.fontSize;
  if (fontSizeId) {
    const value = resolve(fontSizeId);
    if (typeof value === 'number' && Number.isFinite(value) && value > 0 && next.fontSize !== undefined) {
      const fontSize = Math.round(value);
      if (next.fontSize !== fontSize) next = { ...next, fontSize };
    }
  }
  const lineHeightId = bindings.lineHeight;
  if (lineHeightId && next.type === 'text') {
    const value = resolve(lineHeightId);
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
      const lineHeight = Math.round(value * 100) / 100;
      if (next.lineHeight !== lineHeight) next = { ...next, lineHeight };
    }
  }
  const letterSpacingId = bindings.letterSpacing;
  if (letterSpacingId && next.type === 'text') {
    const value = resolve(letterSpacingId);
    if (typeof value === 'number' && Number.isFinite(value)) {
      const letterSpacing = Math.round(value * 100) / 100;
      if (next.letterSpacing !== letterSpacing) next = { ...next, letterSpacing };
    }
  }
  const paragraphSpacingId = bindings.paragraphSpacing;
  if (paragraphSpacingId && next.type === 'text') {
    const value = resolve(paragraphSpacingId);
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
      const paragraphSpacing = Math.round(value * 100) / 100;
      if (next.paragraphSpacing !== paragraphSpacing) next = { ...next, paragraphSpacing };
    }
  }
  const opacityId = bindings.opacity;
  if (opacityId) {
    const value = resolve(opacityId);
    if (typeof value === 'number' && Number.isFinite(value)) {
      const opacity = Math.round(Math.min(100, Math.max(0, value))) / 100;
      if (next.opacity !== opacity) next = { ...next, opacity };
    }
  }
  const textId = bindings.text;
  if (textId && next.type === 'text') {
    const value = resolve(textId);
    if (typeof value === 'string' && next.text !== value) next = { ...next, text: value };
  }
  const visibleId = bindings.visible;
  if (visibleId) {
    const value = resolve(visibleId);
    if (typeof value === 'boolean' && next.visible !== value) next = { ...next, visible: value };
  }
  const positionSize = [
    ['x', 'x'],
    ['y', 'y'],
    ['w', 'w'],
    ['h', 'h'],
    ['rotation', 'rotation'],
  ] as const;
  for (const [prop, field] of positionSize) {
    const variableId = bindings[prop];
    if (!variableId) continue;
    const value = resolve(variableId);
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    const resolved = prop === 'w' || prop === 'h'
      ? Math.max(1, Math.round(value * 100) / 100)
      : Math.round(value * 100) / 100;
    if (next[field] !== resolved) next = { ...next, [field]: resolved };
  }
  return next;
}

export interface MaterializeResult {
  doc: GromaDoc;
  beforeNodes: Record<string, SceneNode>;
  afterNodes: Record<string, SceneNode>;
}

/** 批量刷新已绑定节点；collectionId 存在时只刷新该集合的变量。 */
export function materializeVariables(doc: GromaDoc, collectionId?: string): MaterializeResult {
  const beforeNodes: Record<string, SceneNode> = {};
  const afterNodes: Record<string, SceneNode> = {};
  const nodes = { ...doc.nodes };
  for (const node of Object.values(doc.nodes)) {
    const bindings = node.variableBindings;
    const stopBindings = node.gradientStopBindings;
    if (!bindings && !stopBindings) continue;
    if (collectionId) {
      const ids = [
        ...Object.values(bindings ?? {}).filter((id): id is string => Boolean(id)),
        ...Object.values(stopBindings ?? {}),
      ];
      if (!ids.some((id) => variableDependsOnCollection(doc, id, collectionId))) continue;
    }
    const next = materializeNodeVariables(doc, node, effectiveVariableModes(doc, node));
    if (JSON.stringify(next) !== JSON.stringify(node)) {
      beforeNodes[node.id] = node;
      afterNodes[node.id] = next;
      nodes[node.id] = next;
    }
  }
  return {
    doc: Object.keys(afterNodes).length ? { ...doc, nodes } : doc,
    beforeNodes,
    afterNodes,
  };
}

/** 删除集合后清掉画板级 Mode 覆盖，避免留下悬空集合 id。 */
export function stripVariableModes(doc: GromaDoc, removedCollectionIds: Set<string>): GromaDoc {
  if (removedCollectionIds.size === 0) return doc;
  let changed = false;
  const nodes = { ...doc.nodes };
  for (const node of Object.values(doc.nodes)) {
    if (!node.variableModes) continue;
    const kept = Object.entries(node.variableModes).filter(([collectionId]) => !removedCollectionIds.has(collectionId));
    if (kept.length === Object.keys(node.variableModes).length) continue;
    changed = true;
    nodes[node.id] = {
      ...node,
      variableModes: kept.length ? Object.fromEntries(kept) : undefined,
    };
  }
  return changed ? { ...doc, nodes } : doc;
}

/** 删除变量/集合前清掉节点绑定与其它变量对它们的引用，避免留下悬空 id。 */
export function stripVariableRefs(doc: GromaDoc, removedIds: Set<string>): GromaDoc {
  if (removedIds.size === 0) return doc;
  let changed = false;
  const nodes = { ...doc.nodes };
  for (const node of Object.values(doc.nodes)) {
    const bindings = node.variableBindings;
    const stopBindings = node.gradientStopBindings;
    if (!bindings && !stopBindings) continue;
    const kept = Object.entries(bindings ?? {}).filter(([, id]) => !removedIds.has(id));
    const keptStops = Object.entries(stopBindings ?? {}).filter(([, id]) => !removedIds.has(id));
    const bindingsChanged = kept.length !== Object.keys(bindings ?? {}).length;
    const stopsChanged = keptStops.length !== Object.keys(stopBindings ?? {}).length;
    if (!bindingsChanged && !stopsChanged) continue;
    changed = true;
    nodes[node.id] = {
      ...node,
      variableBindings: kept.length ? (Object.fromEntries(kept) as SceneNode['variableBindings']) : undefined,
      gradientStopBindings: keptStops.length ? Object.fromEntries(keptStops) : undefined,
    };
  }
  const variables = { ...(doc.variables ?? {}) };
  for (const [collectionId, collection] of Object.entries(variables)) {
    let collectionChanged = false;
    const nextVariables: VariableCollection['variables'] = {};
    for (const [variableId, variable] of Object.entries(collection.variables)) {
      if (variable.alias && removedIds.has(variable.alias)) {
        const { alias: _alias, ...rest } = variable;
        nextVariables[variableId] = rest;
        collectionChanged = true;
      } else {
        nextVariables[variableId] = variable;
      }
    }
    if (collectionChanged) {
      changed = true;
      variables[collectionId] = { ...collection, variables: nextVariables };
    }
  }
  return changed ? { ...doc, nodes, variables } : doc;
}

export function defaultValueForType(type: VariableType): string | number | boolean {
  if (type === 'color') return '#2563EB';
  if (type === 'number') return 12;
  if (type === 'boolean') return true;
  return '';
}

export function variableTypeLabel(type: VariableType): string {
  if (type === 'color') return '颜色';
  if (type === 'number') return '数值';
  if (type === 'boolean') return '布尔';
  return '文本';
}

/**
 * 原型「设置变量」：把原始值按变量类型解析后写入当前 Mode，并物化所有已绑定节点。
 * 别名变量拒绝写入，避免一次点击改到别的集合；非法值返回 null。
 */
export function applyVariableValue(
  doc: GromaDoc,
  variableId: string,
  raw: string | number | boolean,
): GromaDoc | null {
  const variable = variableById(doc, variableId);
  if (!variable || variable.alias) return null;
  const collection = doc.variables?.[variable.collectionId];
  if (!collection) return null;
  let value: string | number | boolean | null = null;
  if (variable.type === 'color') {
    const text = String(raw).trim();
    if (/^#[0-9a-f]{6}$/i.test(text)) value = text.toLowerCase();
  } else if (variable.type === 'number') {
    const number = typeof raw === 'number' ? raw : Number(String(raw).trim());
    if (Number.isFinite(number)) value = number;
  } else if (variable.type === 'boolean') {
    if (typeof raw === 'boolean') value = raw;
    else {
      const text = String(raw).trim().toLowerCase();
      if (text === 'true' || text === '1' || text === '是' || text === '开') value = true;
      else if (text === 'false' || text === '0' || text === '否' || text === '关') value = false;
    }
  } else {
    value = String(raw);
  }
  if (value === null) return null;
  const mode = activeModeId(doc, collection);
  const nextVariable: Variable = {
    ...variable,
    values: { ...variable.values, [mode]: value },
  };
  const nextCollection: VariableCollection = {
    ...collection,
    variables: { ...collection.variables, [variable.id]: nextVariable },
  };
  const nextDoc: GromaDoc = {
    ...doc,
    variables: { ...(doc.variables ?? {}), [collection.id]: nextCollection },
  };
  return materializeVariables(nextDoc, collection.id).doc;
}

/** 原型「切换变量模式」：切集合的当前 Mode 并立即物化该集合绑定层。 */
export function applyVariableMode(doc: GromaDoc, collectionId: string, modeId: string): GromaDoc | null {
  const collection = doc.variables?.[collectionId];
  if (!collection || !collection.modes.some((mode) => mode.id === modeId)) return null;
  const nextDoc: GromaDoc = {
    ...doc,
    variableModes: { ...(doc.variableModes ?? {}), [collectionId]: modeId },
  };
  return materializeVariables(nextDoc, collectionId).doc;
}

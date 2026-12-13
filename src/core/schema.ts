import type { CommentThread, GromaDoc, Guide, ImageAsset, NodeType, Page, Paint, SceneNode, Style, StyleKind, Variable, VariableCollection, VariableMode } from './types';
import { IMAGE_ADJUST_KEYS } from './imageAdjust';
import { isMaterialBlend, isMaterialKind, MAX_MATERIAL_LAYERS, MAX_MATERIAL_PRESETS } from './materials';

const NODE_TYPES: NodeType[] = ['page', 'frame', 'section', 'rect', 'ellipse', 'text', 'path', 'image', 'group', 'boolean', 'slice'];
const NODE_TYPE_SET = new Set<string>(NODE_TYPES);
const HORIZONTAL_CONSTRAINTS = new Set(['left', 'right', 'center', 'leftRight', 'scale']);
const VERTICAL_CONSTRAINTS = new Set(['top', 'bottom', 'center', 'topBottom', 'scale']);
const RESERVED_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
const BLEND_MODES = new Set([
  'normal',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
  'hard-light',
  'soft-light',
  'difference',
  'exclusion',
  'hue',
  'saturation',
  'color',
  'luminosity',
  'pass-through',
]);

export type DocValidation =
  | { ok: true; doc: GromaDoc }
  | { ok: false; errors: string[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string' && item.length > 0);
}

function validateStop(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return (
    isFiniteNumber(value.offset) &&
    value.offset >= 0 &&
    value.offset <= 1 &&
    typeof value.color === 'string' &&
    isFiniteNumber(value.opacity) &&
    value.opacity >= 0 &&
    value.opacity <= 1
  );
}

function validatePaint(value: unknown): value is Paint {
  if (!isRecord(value)) return false;
  if (typeof value.color !== 'string' || !isFiniteNumber(value.opacity)) return false;
  if (value.visible !== undefined && typeof value.visible !== 'boolean') return false;
  if (value.type === 'solid') return true;
  if (value.type === 'pattern') {
    return (
      ['stripes', 'dots', 'grid', 'checks', 'diagonal'].includes(String(value.patternKind)) &&
      isFiniteNumber(value.patternSize) &&
      value.patternSize >= 4 &&
      value.patternSize <= 512 &&
      isFiniteNumber(value.patternGap) &&
      value.patternGap >= 0.5 &&
      value.patternGap <= 512 &&
      isFiniteNumber(value.patternAngle) &&
      typeof value.background === 'string'
    );
  }
  if (!Array.isArray(value.stops) || !value.stops.every(validateStop)) return false;
  if (value.type === 'linear') {
    return ['x1', 'y1', 'x2', 'y2'].every((field) => isFiniteNumber(value[field]));
  }
  if (value.type === 'radial') {
    return ['cx', 'cy', 'r'].every((field) => isFiniteNumber(value[field])) && Number(value.r) >= 0;
  }
  return false;
}

function validateStroke(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (typeof value.color !== 'string' || !isFiniteNumber(value.opacity)) return false;
  if (!isFiniteNumber(value.width) || value.width < 0) return false;
  if (!Array.isArray(value.dash) || !value.dash.every((item) => isFiniteNumber(item) && item >= 0)) {
    return false;
  }
  if (value.dashOffset !== undefined && (!isFiniteNumber(value.dashOffset) || Math.abs(value.dashOffset) > 100000)) {
    return false;
  }
  if (value.visible !== undefined && typeof value.visible !== 'boolean') return false;
  if (value.startArrow !== undefined && typeof value.startArrow !== 'boolean') return false;
  if (value.endArrow !== undefined && typeof value.endArrow !== 'boolean') return false;
  if (value.cap !== undefined && !['butt', 'round', 'square'].includes(String(value.cap))) return false;
  if (value.join !== undefined && !['miter', 'round', 'bevel'].includes(String(value.join))) return false;
  if (value.align !== undefined && !['inside', 'center', 'outside'].includes(String(value.align))) return false;
  if (value.sides !== undefined) {
    const sides = value.sides;
    if (!isRecord(sides)) return false;
    if (!['top', 'right', 'bottom', 'left'].every((side) => typeof sides[side] === 'boolean')) return false;
  }
  if (value.sideWidths !== undefined) {
    const widths = value.sideWidths;
    if (!isRecord(widths)) return false;
    if (!['top', 'right', 'bottom', 'left'].every((side) => isFiniteNumber(widths[side]) && Number(widths[side]) >= 0 && Number(widths[side]) <= 100000)) return false;
  }
  if (value.widthProfile !== undefined) {
    const profile = value.widthProfile;
    if (!Array.isArray(profile) || profile.length < 2 || profile.length > 16) return false;
    let lastAt = -1;
    for (const stop of profile) {
      if (!isRecord(stop)) return false;
      if (!isFiniteNumber(stop.at) || Number(stop.at) < 0 || Number(stop.at) > 1) return false;
      if (!isFiniteNumber(stop.ratio) || Number(stop.ratio) < 0 || Number(stop.ratio) > 8) return false;
      if (Number(stop.at) < lastAt) return false;
      lastAt = Number(stop.at);
    }
  }
  return true;
}

function validateLayoutGrid(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string' || value.id.length === 0) return false;
  if (!['columns', 'rows', 'grid'].includes(String(value.type))) return false;
  if (typeof value.visible !== 'boolean') return false;
  if (typeof value.color !== 'string') return false;
  if (!isFiniteNumber(value.opacity) || value.opacity < 0 || value.opacity > 1) return false;
  if (!isFiniteNumber(value.count) || value.count < 1 || value.count > 128) return false;
  if (!isFiniteNumber(value.gutter) || value.gutter < 0 || value.gutter > 10000) return false;
  if (!isFiniteNumber(value.margin) || value.margin < 0 || value.margin > 100000) return false;
  if (!isFiniteNumber(value.sectionSize) || value.sectionSize < 1 || value.sectionSize > 10000) return false;
  return true;
}

function validateEffect(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (typeof value.visible !== 'boolean') return false;
  if (value.type === 'noise') {
    return (
      isFiniteNumber(value.size) &&
      value.size >= 1 &&
      value.size <= 512 &&
      isFiniteNumber(value.density) &&
      value.density >= 0 &&
      value.density <= 1 &&
      isFiniteNumber(value.opacity) &&
      value.opacity >= 0 &&
      value.opacity <= 1 &&
      typeof value.color === 'string'
    );
  }
  if (!isFiniteNumber(value.blur) || value.blur < 0 || value.blur > 1000) return false;
  if (value.type === 'layer-blur' || value.type === 'background-blur') return true;
  if (value.type !== 'drop-shadow' && value.type !== 'inner-shadow') return false;
  if (
    value.spread !== undefined &&
    (!isFiniteNumber(value.spread) || value.spread < -256 || value.spread > 256)
  ) {
    return false;
  }
  return (
    isFiniteNumber(value.x) &&
    isFiniteNumber(value.y) &&
    typeof value.color === 'string' &&
    isFiniteNumber(value.opacity) &&
    value.opacity >= 0 &&
    value.opacity <= 1
  );
}

function validateMaterialLayer(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string' || value.id.length === 0 || value.id.length > 80) return false;
  if (!isMaterialKind(value.kind)) return false;
  if (typeof value.name !== 'string' || value.name.length > 60) return false;
  if (typeof value.visible !== 'boolean') return false;
  if (!isMaterialBlend(value.blend)) return false;
  if (typeof value.tint !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(value.tint)) return false;
  const ranges: Array<[string, number, number]> = [
    ['opacity', 0, 1],
    ['tintStrength', 0, 1],
    ['depth', 0, 80],
    ['roughness', 0, 1],
    ['grain', 0, 1],
    ['scale', 0.2, 8],
    ['angle', 0, 360],
    ['dispersion', 0, 1],
    ['highlight', 0, 3],
  ];
  for (const [field, min, max] of ranges) {
    const current = value[field];
    if (!isFiniteNumber(current) || current < min || current > max) return false;
  }
  // 液态玻璃的羽化 / 折射参数是可选字段：老工程没有这些字段也合法。
  const optionalRanges: Array<[string, number, number]> = [
    ['featherStart', 0, 1],
    ['featherFloor', 0, 0.55],
    ['featherAnchor', 0, 1],
    ['featherSpread', 0, 1],
    ['featherGamma', 0.6, 3],
    ['refract', 0, 3],
    ['edgeWidth', 4, 64],
    ['saturate', 1, 2.5],
  ];
  for (const [field, min, max] of optionalRanges) {
    const current = value[field];
    if (current === undefined) continue;
    if (!isFiniteNumber(current) || current < min || current > max) return false;
  }
  if (value.solid !== undefined && typeof value.solid !== 'boolean') return false;
  return true;
}

function validateMaterialStack(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.length <= MAX_MATERIAL_LAYERS &&
    value.every(validateMaterialLayer) &&
    new Set(value.map((layer) => (isRecord(layer) ? layer.id : '')).filter(Boolean)).size === value.length
  );
}

const STYLE_KINDS = new Set<StyleKind>(['fill', 'stroke', 'effect', 'text', 'grid']);
const PROTOTYPE_ACTIONS = new Set(['navigate', 'back', 'open-overlay', 'swap-overlay', 'close-overlay', 'change-variant', 'scroll-to', 'set-variable', 'set-variable-mode']);
const OVERLAY_POSITIONS = new Set(['top-left', 'top-center', 'top-right', 'center', 'bottom-left', 'bottom-center', 'bottom-right', 'manual']);

function validateTextStyle(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (!isFiniteNumber(value.fontSize) || value.fontSize <= 0) return false;
  if (!isFiniteNumber(value.fontWeight) || value.fontWeight < 0) return false;
  if (typeof value.fontFamily !== 'string' || value.fontFamily.length === 0) return false;
  if (typeof value.italic !== 'boolean') return false;
  if (!['left', 'center', 'right'].includes(String(value.align))) return false;
  if (!isFiniteNumber(value.lineHeight) || value.lineHeight <= 0) return false;
  if (!isFiniteNumber(value.letterSpacing)) return false;
  if (!isFiniteNumber(value.paragraphSpacing) || value.paragraphSpacing < 0) return false;
  if (!['none', 'bullet', 'number'].includes(String(value.listStyle))) return false;
  return true;
}

function validateStyle(value: unknown): value is Style {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string' || value.id.length === 0) return false;
  if (typeof value.name !== 'string' || value.name.length === 0) return false;
  if (!STYLE_KINDS.has(value.kind as StyleKind)) return false;
  if (value.kind === 'fill') {
    return Array.isArray(value.fills) && value.fills.every(validatePaint);
  }
  if (value.kind === 'stroke') {
    return Array.isArray(value.strokes) && value.strokes.every(validateStroke);
  }
  if (value.kind === 'effect') {
    return Array.isArray(value.effects) && value.effects.length <= 12 && value.effects.every(validateEffect);
  }
  if (value.kind === 'grid') {
    return Array.isArray(value.layoutGrids) && value.layoutGrids.length > 0 && value.layoutGrids.length <= 8 && value.layoutGrids.every(validateLayoutGrid);
  }
  return validateTextStyle(value.textStyle);
}

function validatePathAnchor(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const vertexOk =
    value.vertexId === undefined ||
    (typeof value.vertexId === 'string' && value.vertexId.trim().length > 0);
  return vertexOk && ['x', 'y', 'inX', 'inY', 'outX', 'outY'].every((field) => isFiniteNumber(value[field]));
}

function validatePathContour(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return (
    Array.isArray(value.anchors) &&
    value.anchors.length >= 2 &&
    value.anchors.every(validatePathAnchor) &&
    typeof value.closed === 'boolean'
  );
}

function validateGuide(value: unknown): value is Guide {
  if (!isRecord(value)) return false;
  const colorOk = value.color === undefined || (typeof value.color === 'string' && /^#[0-9a-f]{6}$/i.test(value.color));
  return (value.axis === 'x' || value.axis === 'y') && isFiniteNumber(value.position) && colorOk;
}

function validateAsset(value: unknown): value is ImageAsset {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string' || value.id.length === 0) return false;
  if (typeof value.name !== 'string' || value.name.length === 0) return false;
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(String(value.mime))) return false;
  if (typeof value.file !== 'string' || !value.file.startsWith('assets/')) return false;
  if (value.file.includes('..') || value.file.includes('\\')) return false;
  if (!isFiniteNumber(value.w) || value.w <= 0 || !isFiniteNumber(value.h) || value.h <= 0) return false;
  if (!isFiniteNumber(value.bytes) || value.bytes < 0) return false;
  return true;
}

function validateVariableValue(type: string, value: unknown): boolean {
  if (type === 'color') return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value);
  if (type === 'number') return isFiniteNumber(value);
  if (type === 'string') return typeof value === 'string' && value.length <= 200;
  if (type === 'boolean') return typeof value === 'boolean';
  return false;
}

function validateAutoLayout(value: unknown): boolean {  if (!isRecord(value)) return false;
  if (!['horizontal', 'vertical', 'grid'].includes(String(value.mode))) return false;
  if (!isFiniteNumber(value.gap) || value.gap < 0 || value.gap > 10000) return false;
  if (!isRecord(value.padding)) return false;
  for (const side of ['top', 'right', 'bottom', 'left'] as const) {
    if (!isFiniteNumber(value.padding[side]) || Number(value.padding[side]) < 0 || Number(value.padding[side]) > 100000) {
      return false;
    }
  }
  if (!['start', 'center', 'end', 'stretch'].includes(String(value.align))) return false;
  if (!['start', 'center', 'end', 'space-between'].includes(String(value.justify))) return false;
  if (typeof value.hug !== 'boolean') return false;
  if (value.wrap !== undefined && typeof value.wrap !== 'boolean') return false;
  if (value.rowGap !== undefined && (!isFiniteNumber(value.rowGap) || value.rowGap < 0 || value.rowGap > 10000)) return false;
  if (value.gridColumns !== undefined && (!isFiniteNumber(value.gridColumns) || value.gridColumns < 1 || value.gridColumns > 32)) return false;
  if (value.gridColumnWidths !== undefined) {
    if (!Array.isArray(value.gridColumnWidths) || value.gridColumnWidths.length > 32) return false;
    for (const width of value.gridColumnWidths) {
      if (!isFiniteNumber(width) || width < 0 || width > 100000) return false;
    }
  }
  if (value.hugWidth !== undefined && typeof value.hugWidth !== 'boolean') return false;
  if (value.hugHeight !== undefined && typeof value.hugHeight !== 'boolean') return false;
  if (value.stackOrder !== undefined && !['last', 'first'].includes(String(value.stackOrder))) return false;
  for (const field of ['minWidth', 'minHeight', 'maxWidth', 'maxHeight'] as const) {
    const limit = value[field];
    if (limit !== undefined && (!isFiniteNumber(limit) || limit < 0 || limit > 100000)) return false;
  }
  if (
    typeof value.minWidth === 'number' &&
    typeof value.maxWidth === 'number' &&
    value.minWidth > value.maxWidth
  ) {
    return false;
  }
  if (
    typeof value.minHeight === 'number' &&
    typeof value.maxHeight === 'number' &&
    value.minHeight > value.maxHeight
  ) {
    return false;
  }
  return true;
}

function validatePage(value: unknown): value is Page {
  if (!isRecord(value)) return false;
  const guidesOk =
    value.guides === undefined ||
    (Array.isArray(value.guides) && value.guides.every(validateGuide));
  const coverOk =
    value.coverNodeId === undefined ||
    (typeof value.coverNodeId === 'string' && value.coverNodeId.length > 0);
  return (
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.name === 'string' &&
    typeof value.rootId === 'string' &&
    value.rootId.length > 0 &&
    typeof value.background === 'string' &&
    coverOk &&
    guidesOk
  );
}

function validateInstanceOverrides(value: unknown, key: string, issues: string[]): void {
  if (!isRecord(value)) {
    issues.push(`节点 ${key} 的 instanceOverrides 必须是对象`);
    return;
  }
  const numeric = new Set(['x', 'y', 'w', 'h', 'rotation', 'opacity', 'fontSize', 'fontWeight', 'cornerRadius']);
  const allowed = new Set([...numeric, 'visible', 'text', 'fills', 'swapTo']);
  for (const [path, override] of Object.entries(value)) {
    if (!/^\d+(\.\d+)*$/.test(path)) {
      issues.push(`节点 ${key} 的实例覆盖路径不合法 ${path}`);
      continue;
    }
    if (!isRecord(override)) {
      issues.push(`节点 ${key} 的实例覆盖 ${path} 必须是对象`);
      continue;
    }
    for (const [field, fieldValue] of Object.entries(override)) {
      if (!allowed.has(field)) {
        issues.push(`节点 ${key} 的实例覆盖 ${path} 含未知字段 ${field}`);
        continue;
      }
      if (numeric.has(field) && !isFiniteNumber(fieldValue)) {
        issues.push(`节点 ${key} 的实例覆盖 ${path}.${field} 必须是数字`);
      }
      if (field === 'visible' && typeof fieldValue !== 'boolean') {
        issues.push(`节点 ${key} 的实例覆盖 ${path}.visible 必须是布尔值`);
      }
      if (field === 'text' && typeof fieldValue !== 'string') {
        issues.push(`节点 ${key} 的实例覆盖 ${path}.text 必须是文本`);
      }
      if (field === 'fills' && (!Array.isArray(fieldValue) || !fieldValue.every(validatePaint))) {
        issues.push(`节点 ${key} 的实例覆盖 ${path}.fills 必须是合法填充数组`);
      }
      if (field === 'swapTo' && (typeof fieldValue !== 'string' || fieldValue.length === 0)) {
        issues.push(`节点 ${key} 的实例覆盖 ${path}.swapTo 必须是主组件 id`);
      }
    }
  }
}

function validateNode(node: SceneNode, key: string, assets: Record<string, ImageAsset>, issues: string[]): void {
  if (!isRecord(node)) {
    issues.push(`节点 ${key} 不是对象`);
    return;
  }
  if (node.id !== key) issues.push(`节点 ${key} 的 id 与键名不一致`);
  if (!NODE_TYPE_SET.has(node.type)) issues.push(`节点 ${key} 的类型 ${String(node.type)} 不受支持`);
  if (typeof node.name !== 'string') issues.push(`节点 ${key} 缺少合法名称`);
  if (node.annotation !== undefined && (typeof node.annotation !== 'string' || node.annotation.length > 2000)) {
    issues.push(`节点 ${key} 的标注必须是 2000 字符以内的字符串`);
  }
  if (
    node.componentDescription !== undefined &&
    (typeof node.componentDescription !== 'string' || node.componentDescription.length > 2000)
  ) {
    issues.push(`节点 ${key} 的组件描述必须是 2000 字符以内的字符串`);
  }
  if (node.labelColor !== undefined && (typeof node.labelColor !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(node.labelColor))) {
    issues.push(`节点 ${key} 的 labelColor 必须是 #RRGGBB`);
  }
  if (node.link !== undefined) {
    if (typeof node.link !== 'string' || node.link.length > 2000) {
      issues.push(`节点 ${key} 的 link 必须是 2000 字符以内的字符串`);
    } else if (!/^(https?:\/\/|mailto:)[^\s]+$/i.test(node.link)) {
      issues.push(`节点 ${key} 的 link 必须以 http(s):// 或 mailto: 开头`);
    }
  }
  if (node.frameStatus !== undefined && !['ready', 'progress', 'review', 'blocked'].includes(node.frameStatus)) {
    issues.push(`节点 ${key} 的 frameStatus 必须是 ready / progress / review / blocked`);
  }
  if (
    node.sectionLabelColor !== undefined &&
    (typeof node.sectionLabelColor !== 'string' || !/^#([0-9a-f]{6})$/i.test(node.sectionLabelColor))
  ) {
    issues.push(`节点 ${key} 的区块标签底色必须是 #rrggbb`);
  }
  if (node.sectionTitle !== undefined && (typeof node.sectionTitle !== 'string' || node.sectionTitle.length > 200)) {
    issues.push(`节点 ${key} 的区块标题必须是 200 字符以内的字符串`);
  }
  if (
    node.sectionLabelTextColor !== undefined &&
    (typeof node.sectionLabelTextColor !== 'string' || !/^#([0-9a-f]{6})$/i.test(node.sectionLabelTextColor))
  ) {
    issues.push(`节点 ${key} 的区块标题文字色必须是 #rrggbb`);
  }
  for (const field of ['sectionLabelBold', 'sectionLabelHidden'] as const) {
    if (node[field] !== undefined && typeof node[field] !== 'boolean') {
      issues.push(`节点 ${key} 的 ${field} 必须是布尔值`);
    }
  }
  if (
    node.sectionLabelSize !== undefined &&
    (!isFiniteNumber(node.sectionLabelSize) || node.sectionLabelSize < 8 || node.sectionLabelSize > 32)
  ) {
    issues.push(`节点 ${key} 的区块标题字号必须是 8–32`);
  }
  if (node.sectionCoverAssetId !== undefined && typeof node.sectionCoverAssetId !== 'string') {
    issues.push(`节点 ${key} 的区块封面资产 id 必须是字符串`);
  }
  if (node.parentId !== null && typeof node.parentId !== 'string') {
    issues.push(`节点 ${key} 的 parentId 必须是字符串或 null`);
  }
  if (!isStringArray(node.children)) {
    issues.push(`节点 ${key} 的 children 必须是字符串数组`);
  } else {
    if (new Set(node.children).size !== node.children.length) issues.push(`节点 ${key} 的 children 有重复 id`);
    if (node.children.includes(key)) issues.push(`节点 ${key} 不能把自己列为子节点`);
  }
  for (const field of ['x', 'y', 'w', 'h', 'rotation', 'opacity', 'cornerRadius'] as const) {
    if (!isFiniteNumber(node[field])) issues.push(`节点 ${key} 的 ${field} 不是有限数字`);
  }
  for (const field of ['flipX', 'flipY'] as const) {
    if (node[field] !== undefined && typeof node[field] !== 'boolean') issues.push(`节点 ${key} 的 ${field} 必须是布尔值`);
  }
  if (node.rotationOrigin !== undefined) {
    const origin = node.rotationOrigin;
    const valid =
      origin &&
      typeof origin === 'object' &&
      isFiniteNumber(origin.x) &&
      isFiniteNumber(origin.y) &&
      origin.x >= 0 &&
      origin.x <= 1 &&
      origin.y >= 0 &&
      origin.y <= 1;
    if (!valid) issues.push(`节点 ${key} 的 rotationOrigin 必须是 0–1 的 x/y 比例`);
  }
  if (isFiniteNumber(node.w) && node.w < 0) issues.push(`节点 ${key} 的宽度不能为负`);
  if (isFiniteNumber(node.h) && node.h < 0) issues.push(`节点 ${key} 的高度不能为负`);
  if (isFiniteNumber(node.opacity) && (node.opacity < 0 || node.opacity > 1)) {
    issues.push(`节点 ${key} 的透明度必须在 0–1`);
  }
  if (node.blendMode !== undefined && !BLEND_MODES.has(String(node.blendMode))) {
    issues.push(`节点 ${key} 的 blendMode 非法`);
  }
  if (node.imageAdjust !== undefined) {
    const adjust = node.imageAdjust as unknown as Record<string, unknown>;
    const bad = IMAGE_ADJUST_KEYS.find((field) => {
      const value = adjust[field];
      return !isFiniteNumber(value) || value < -100 || value > 100;
    });
    if (bad) issues.push(`节点 ${key} 的 imageAdjust.${bad} 必须是 -100–100 的有限数字`);
  }
  if (node.cornerRadii !== undefined) {
    if (
      !Array.isArray(node.cornerRadii) ||
      node.cornerRadii.length !== 4 ||
      !node.cornerRadii.every((value) => isFiniteNumber(value) && value >= 0 && value <= 100000)
    ) {
      issues.push(`节点 ${key} 的 cornerRadii 必须是四个 0–100000 的有限数字（左上/右上/右下/左下）`);
    }
  }
  if (node.cornerSmoothing !== undefined && (!isFiniteNumber(node.cornerSmoothing) || node.cornerSmoothing < 0 || node.cornerSmoothing > 100)) {
    issues.push(`节点 ${key} 的 cornerSmoothing 必须是 0–100 的有限数字`);
  }
  if (node.arcStart !== undefined && (!isFiniteNumber(node.arcStart) || node.arcStart < -360 || node.arcStart > 360)) {
    issues.push(`节点 ${key} 的 arcStart 必须是 -360–360 的有限数字`);
  }
  if (node.arcSweep !== undefined && (!isFiniteNumber(node.arcSweep) || node.arcSweep < 0 || node.arcSweep > 360)) {
    issues.push(`节点 ${key} 的 arcSweep 必须是 0–360 的有限数字`);
  }
  if (node.arcRatio !== undefined && (!isFiniteNumber(node.arcRatio) || node.arcRatio < 0 || node.arcRatio > 1)) {
    issues.push(`节点 ${key} 的 arcRatio 必须是 0–1 的有限数字`);
  }
  if (!Array.isArray(node.fills) || !node.fills.every(validatePaint)) {
    issues.push(`节点 ${key} 的 fills 必须是合法的填充数组`);
  }
  if (node.strokes !== undefined && (!Array.isArray(node.strokes) || !node.strokes.every(validateStroke))) {
    issues.push(`节点 ${key} 的 strokes 必须是合法的描边数组`);
  }
  if (
    node.effects !== undefined &&
    (!Array.isArray(node.effects) || node.effects.length > 12 || !node.effects.every(validateEffect))
  ) {
    issues.push(`节点 ${key} 的 effects 必须是合法的效果数组`);
  }
  if (node.appearanceStack !== undefined && !validateMaterialStack(node.appearanceStack)) {
    issues.push(`节点 ${key} 的 appearanceStack 必须是最多 ${MAX_MATERIAL_LAYERS} 层的合法材质数组`);
  }
  for (const field of ['visible', 'locked', 'clipContent'] as const) {
    if (typeof node[field] !== 'boolean') issues.push(`节点 ${key} 的 ${field} 必须是布尔值`);
  }
  if (node.constraints !== undefined) {
    if (
      !isRecord(node.constraints) ||
      !HORIZONTAL_CONSTRAINTS.has(String(node.constraints.horizontal)) ||
      !VERTICAL_CONSTRAINTS.has(String(node.constraints.vertical))
    ) {
      issues.push(`节点 ${key} 的 constraints 必须是合法的水平 / 垂直约束`);
    }
  }
  if (node.layout !== undefined) {
    if (!validateAutoLayout(node.layout)) {
      issues.push(`节点 ${key} 的 layout 必须是合法的自动布局配置`);
    } else if (!['frame', 'section', 'group'].includes(node.type)) {
      issues.push(`节点 ${key} 的自动布局只支持画板/区块/分组`);
    }
  }
  if (node.layoutGrids !== undefined) {
    if (!Array.isArray(node.layoutGrids) || node.layoutGrids.length > 8 || !node.layoutGrids.every(validateLayoutGrid)) {
      issues.push(`节点 ${key} 的 layoutGrids 必须是最多 8 条合法布局网格`);
    } else if (node.type !== 'frame' && node.type !== 'section') {
      issues.push(`节点 ${key} 的布局网格只支持画板/区块`);
    }
  }
  if (node.layoutGrow !== undefined && typeof node.layoutGrow !== 'boolean') {
    issues.push(`节点 ${key} 的 layoutGrow 必须是布尔值`);
  }
  for (const field of ['layoutBaseW', 'layoutBaseH'] as const) {
    const value = node[field];
    if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value) || value <= 0)) {
      issues.push(`节点 ${key} 的 ${field} 必须是大于 0 的有限数字`);
    }
  }
  if (
    node.layoutAlignSelf !== undefined &&
    !['start', 'center', 'end', 'stretch'].includes(String(node.layoutAlignSelf))
  ) {
    issues.push(`节点 ${key} 的 layoutAlignSelf 必须是 start/center/end/stretch`);
  }
  if (
    node.layoutColumnSpan !== undefined &&
    (!Number.isInteger(node.layoutColumnSpan) || node.layoutColumnSpan < 1 || node.layoutColumnSpan > 32)
  ) {
    issues.push(`节点 ${key} 的 layoutColumnSpan 必须是 1–32 的整数`);
  }
  if (node.layoutPositioning !== undefined && !['auto', 'absolute'].includes(String(node.layoutPositioning))) {
    issues.push(`节点 ${key} 的 layoutPositioning 必须是 auto/absolute`);
  }
  if (
    node.scrollOverflow !== undefined &&
    !['none', 'vertical', 'horizontal', 'both'].includes(String(node.scrollOverflow))
  ) {
    issues.push(`节点 ${key} 的 scrollOverflow 非法`);
  }
  if (node.scrollOverflow !== undefined && node.type !== 'frame') {
    issues.push(`节点 ${key} 的 scrollOverflow 只支持画板`);
  }
  if (node.flowStart !== undefined) {
    if (typeof node.flowStart !== 'boolean') issues.push(`节点 ${key} 的 flowStart 必须是布尔值`);
    if (node.type !== 'frame') issues.push(`节点 ${key} 只有画板能作为流程起点`);
  }
  if (node.flowDescription !== undefined && typeof node.flowDescription !== 'string') {
    issues.push(`节点 ${key} 的 flowDescription 必须是字符串`);
  }
  if (node.flowDescription !== undefined && !node.flowStart) {
    issues.push(`节点 ${key} 的 flowDescription 需要先设为流程起点`);
  }
  if (
    node.scrollPosition !== undefined &&
    !['scroll', 'fixed', 'sticky'].includes(String(node.scrollPosition))
  ) {
    issues.push(`节点 ${key} 的 scrollPosition 必须是 scroll/fixed/sticky`);
  }
  if (node.isComponent !== undefined) {
    if (typeof node.isComponent !== 'boolean') issues.push(`节点 ${key} 的 isComponent 必须是布尔值`);
    if (node.type !== 'frame') issues.push(`节点 ${key} 只有画板能作为主组件`);
  }
  if (node.componentOf !== undefined) {
    if (typeof node.componentOf !== 'string' || !node.componentOf) {
      issues.push(`节点 ${key} 的 componentOf 必须是非空 id`);
    } else if (node.type !== 'frame') {
      issues.push(`节点 ${key} 只有画板能作为组件实例`);
    }
    if (node.isComponent) issues.push(`节点 ${key} 不能同时是主组件和实例`);
  }
  if (node.librarySource !== undefined) {
    if (!isRecord(node.librarySource)) {
      issues.push(`节点 ${key} 的 librarySource 必须是对象`);
    } else {
      const source = node.librarySource;
      for (const field of ['projectId', 'nodeId'] as const) {
        if (typeof source[field] !== 'string' || !source[field]) {
          issues.push(`节点 ${key} 的 librarySource.${field} 必须是非空 id`);
        }
      }
      for (const field of ['projectName', 'nodeName'] as const) {
        if (typeof source[field] !== 'string') issues.push(`节点 ${key} 的 librarySource.${field} 必须是字符串`);
      }
      if (!node.isComponent) issues.push(`节点 ${key} 只有主组件能记录本地库来源`);
      if (source.version !== undefined && (!Number.isInteger(source.version) || source.version < 0)) {
        issues.push(`节点 ${key} 的 librarySource.version 必须是非负整数`);
      }
      if (source.publishedAt !== undefined && typeof source.publishedAt !== 'string') {
        issues.push(`节点 ${key} 的 librarySource.publishedAt 必须是字符串`);
      }
      if (source.styleMap !== undefined) {
        if (!isRecord(source.styleMap)) {
          issues.push(`节点 ${key} 的 librarySource.styleMap 必须是对象`);
        } else {
          for (const [from, to] of Object.entries(source.styleMap)) {
            if (!from || typeof to !== 'string' || !to) {
              issues.push(`节点 ${key} 的 librarySource.styleMap 必须是样式 id 映射`);
              break;
            }
          }
        }
      }
    }
  }
  if (node.libraryPublication !== undefined) {
    if (!isRecord(node.libraryPublication)) {
      issues.push(`节点 ${key} 的 libraryPublication 必须是对象`);
    } else {
      const publication = node.libraryPublication;
      if (!Number.isInteger(publication.version) || publication.version < 1) {
        issues.push(`节点 ${key} 的 libraryPublication.version 必须是正整数`);
      }
      if (typeof publication.publishedAt !== 'string' || !publication.publishedAt) {
        issues.push(`节点 ${key} 的 libraryPublication.publishedAt 必须是非空字符串`);
      }
      if (publication.note !== undefined && (typeof publication.note !== 'string' || publication.note.length > 500)) {
        issues.push(`节点 ${key} 的 libraryPublication.note 必须是 500 字符以内的字符串`);
      }
      if (!node.isComponent) issues.push(`节点 ${key} 只有主组件能发布到本机库`);
      if (node.isVariantSet || node.variantSetId) issues.push(`节点 ${key} 的变体组件暂不支持发布`);
    }
  }
  if (node.libraryVersions !== undefined) {
    if (!Array.isArray(node.libraryVersions) || node.libraryVersions.length > 8) {
      issues.push(`节点 ${key} 的 libraryVersions 必须是最多 8 条的数组`);
    } else if (!node.isComponent || node.variantSetId || node.isVariantSet || node.librarySource) {
      issues.push(`节点 ${key} 只有未来自本机库的普通主组件能保存发布历史`);
    } else {
      for (const entry of node.libraryVersions) {
        if (
          !entry ||
          !Number.isInteger(entry.version) ||
          entry.version < 1 ||
          typeof entry.publishedAt !== 'string' ||
          !entry.publishedAt ||
          typeof entry.summary !== 'string' ||
          (entry.note !== undefined && (typeof entry.note !== 'string' || entry.note.length > 500)) ||
          typeof entry.fingerprint !== 'string' ||
          !isRecord(entry.snapshot) ||
          !isRecord(entry.snapshot[key])
        ) {
          issues.push(`节点 ${key} 的发布历史条目结构不合法`);
          break;
        }
        const rootSnapshot = entry.snapshot[key];
        const missing = rootSnapshot.children.find((childId) => !isRecord(entry.snapshot[childId]));
        if (missing) {
          issues.push(`节点 ${key} 的发布历史 v${entry.version} 快照缺少子层 ${missing}`);
          break;
        }
      }
    }
  }
  if (node.instanceOverrides !== undefined) {
    if (!node.componentOf) issues.push(`节点 ${key} 只有组件实例能保存实例覆盖`);
    validateInstanceOverrides(node.instanceOverrides, key, issues);
  }
  if (node.componentProperties !== undefined) {
    if (!node.isComponent || node.componentOf) {
      issues.push(`节点 ${key} 只有主组件能保存组件属性`);
    }
    if (!Array.isArray(node.componentProperties) || node.componentProperties.length > 64) {
      issues.push(`节点 ${key} 的 componentProperties 必须是最多 64 条`);
    } else {
      for (const property of node.componentProperties) {
        if (
          !property ||
          typeof property.id !== 'string' ||
          !property.id ||
          typeof property.name !== 'string' ||
          !property.name ||
          (property.type !== 'boolean' &&
            property.type !== 'text' &&
            property.type !== 'swap' &&
            property.type !== 'numeric') ||
          typeof property.path !== 'string' ||
          !/^\d+(\.\d+)*$/.test(property.path)
        ) {
          issues.push(`节点 ${key} 的组件属性结构不合法`);
          break;
        }
        if (property.type === 'boolean' && typeof property.defaultValue !== 'boolean') {
          issues.push(`节点 ${key} 的布尔组件属性默认值必须是布尔值`);
          break;
        }
        if (property.type === 'text' && typeof property.defaultValue !== 'string') {
          issues.push(`节点 ${key} 的文本组件属性默认值必须是字符串`);
          break;
        }
        if (property.type === 'swap' && typeof property.defaultValue !== 'string') {
          issues.push(`节点 ${key} 的 Instance swap 默认值必须是主组件 id`);
          break;
        }
        if (property.type === 'numeric') {
          if (typeof property.defaultValue !== 'number' || !Number.isFinite(property.defaultValue)) {
            issues.push(`节点 ${key} 的数值组件属性默认值必须是数字`);
            break;
          }
          if (
            property.numericField !== 'opacity' &&
            property.numericField !== 'cornerRadius' &&
            property.numericField !== 'fontSize' &&
            property.numericField !== 'rotation'
          ) {
            issues.push(`节点 ${key} 的数值组件属性字段不合法`);
            break;
          }
        }
      }
    }
  }
  if (node.codeConnect !== undefined) {
    const connect = node.codeConnect;
    if (!node.isComponent || node.componentOf) {
      issues.push(`节点 ${key} 只有主组件能保存 Code Connect`);
    }
    if (
      !connect ||
      (connect.framework !== 'react' &&
        connect.framework !== 'vue' &&
        connect.framework !== 'swiftui' &&
        connect.framework !== 'html') ||
      typeof connect.componentName !== 'string' ||
      !connect.componentName.trim() ||
      connect.componentName.length > 80 ||
      typeof connect.filePath !== 'string' ||
      connect.filePath.length > 300 ||
      typeof connect.template !== 'string' ||
      !connect.template.trim() ||
      connect.template.length > 4000
    ) {
      issues.push(`节点 ${key} 的 Code Connect 结构不合法`);
    }
  }
  if (node.isVariantSet !== undefined) {
    if (typeof node.isVariantSet !== 'boolean') issues.push(`节点 ${key} 的 isVariantSet 必须是布尔值`);
    if (node.type !== 'frame') issues.push(`节点 ${key} 只有画板能作为变体集`);
    if (node.isComponent) issues.push(`节点 ${key} 的变体集不能同时是主组件`);
    if (node.componentOf) issues.push(`节点 ${key} 的变体集不能同时是实例`);
  }
  if (node.variantSetId !== undefined) {
    if (typeof node.variantSetId !== 'string' || !node.variantSetId) {
      issues.push(`节点 ${key} 的 variantSetId 必须是非空 id`);
    }
    if (node.type !== 'frame' || !node.isComponent) {
      issues.push(`节点 ${key} 只有主组件画板能属于变体集`);
    }
    if (node.isVariantSet) issues.push(`节点 ${key} 的变体集不能自己属于另一个变体集`);
  }
  if (node.variantProps !== undefined) {
    if (!isRecord(node.variantProps)) {
      issues.push(`节点 ${key} 的 variantProps 必须是对象`);
    } else {
      const props = Object.entries(node.variantProps);
      if (props.length === 0) issues.push(`节点 ${key} 的 variantProps 不能为空`);
      for (const [prop, value] of props) {
        if (!prop.trim() || prop.length > 64) issues.push(`节点 ${key} 的变体属性名不合法`);
        if (typeof value !== 'string' || !value.trim() || value.length > 128) {
          issues.push(`节点 ${key} 的变体属性 ${prop} 值不合法`);
        }
      }
    }
    if (!node.variantSetId) issues.push(`节点 ${key} 的 variantProps 只能用于变体集内的主组件`);
  }
  if (node.prototype !== undefined) {
    if (!isRecord(node.prototype)) {
      issues.push(`节点 ${key} 的 prototype 必须是对象`);
    } else {
      if (typeof node.prototype.targetId !== 'string') {
        issues.push(`节点 ${key} 的原型目标必须是画板 id 字符串`);
      } else if (!node.prototype.targetId && node.prototype.action !== 'back' && node.prototype.action !== 'close-overlay' && node.prototype.action !== 'set-variable' && node.prototype.action !== 'set-variable-mode') {
        issues.push(`节点 ${key} 的原型目标必须是非空画板 id`);
      }
      if (node.prototype.action !== undefined && !PROTOTYPE_ACTIONS.has(String(node.prototype.action))) {
        issues.push(`节点 ${key} 的原型动作只支持 ${[...PROTOTYPE_ACTIONS].join('/')}`);
      }
      if (node.prototype.variableId !== undefined && typeof node.prototype.variableId !== 'string') {
        issues.push(`节点 ${key} 的原型变量必须是字符串 id`);
      }
      if (
        node.prototype.variableValue !== undefined &&
        typeof node.prototype.variableValue !== 'string' &&
        typeof node.prototype.variableValue !== 'number' &&
        typeof node.prototype.variableValue !== 'boolean'
      ) {
        issues.push(`节点 ${key} 的原型变量值必须是字符串、数字或布尔`);
      }
      if (node.prototype.variableCollectionId !== undefined && typeof node.prototype.variableCollectionId !== 'string') {
        issues.push(`节点 ${key} 的原型变量集合必须是字符串 id`);
      }
      if (node.prototype.variableModeId !== undefined && typeof node.prototype.variableModeId !== 'string') {
        issues.push(`节点 ${key} 的原型变量 Mode 必须是字符串 id`);
      }
      if (node.prototype.conditionVariableId !== undefined && typeof node.prototype.conditionVariableId !== 'string') {
        issues.push(`节点 ${key} 的原型条件变量必须是字符串 id`);
      }
      if (
        node.prototype.conditionOperator !== undefined &&
        !['equals', 'not-equals', 'greater', 'less', 'is-set', 'is-not-set'].includes(String(node.prototype.conditionOperator))
      ) {
        issues.push(`节点 ${key} 的原型条件运算符非法`);
      }
      if (
        node.prototype.conditionValue !== undefined &&
        typeof node.prototype.conditionValue !== 'string' &&
        typeof node.prototype.conditionValue !== 'number' &&
        typeof node.prototype.conditionValue !== 'boolean'
      ) {
        issues.push(`节点 ${key} 的原型条件值必须是字符串、数字或布尔`);
      }
      if (node.prototype.conditionBranches !== undefined) {
        if (!Array.isArray(node.prototype.conditionBranches)) {
          issues.push(`节点 ${key} 的原型多分支必须是数组`);
        } else if (node.prototype.conditionBranches.length > 8) {
          issues.push(`节点 ${key} 的原型多分支最多 8 条`);
        } else {
          node.prototype.conditionBranches.forEach((branch, index) => {
            const label = `节点 ${key} 的原型分支 ${index + 1}`;
            if (!isRecord(branch)) {
              issues.push(`${label} 必须是对象`);
              return;
            }
            if (typeof branch.variableId !== 'string' || !branch.variableId.trim()) {
              issues.push(`${label} 必须绑定变量`);
            }
            if (branch.operator !== undefined && !['equals', 'not-equals', 'greater', 'less', 'is-set', 'is-not-set'].includes(String(branch.operator))) {
              issues.push(`${label} 的运算符非法`);
            }
            if (
              branch.value !== undefined &&
              typeof branch.value !== 'string' &&
              typeof branch.value !== 'number' &&
              typeof branch.value !== 'boolean'
            ) {
              issues.push(`${label} 的条件值必须是字符串、数字或布尔`);
            }
            if (branch.targetId !== undefined && typeof branch.targetId !== 'string') {
              issues.push(`${label} 的目标必须是字符串 id`);
            }
          });
        }
      }
      if (node.prototype.elseTargetId !== undefined && typeof node.prototype.elseTargetId !== 'string') {
        issues.push(`节点 ${key} 的原型否则目标必须是字符串 id`);
      }
      if (node.prototype.trigger !== undefined && !['click', 'hover', 'press', 'mouse-enter', 'mouse-leave', 'mouse-down', 'mouse-up', 'after-delay', 'page-load', 'drag-left', 'drag-right', 'drag-up', 'drag-down', 'key'].includes(String(node.prototype.trigger))) {
        issues.push(`节点 ${key} 的原型触发非法`);
      }
      if (node.prototype.keyName !== undefined && (typeof node.prototype.keyName !== 'string' || node.prototype.keyName.length > 20)) {
        issues.push(`节点 ${key} 的原型按键必须是 20 字符以内的字符串`);
      }
      if (node.prototype.delayMs !== undefined && (!isFiniteNumber(node.prototype.delayMs) || node.prototype.delayMs < 0 || node.prototype.delayMs > 60000)) {
        issues.push(`节点 ${key} 的原型延迟必须是 0–60000 毫秒`);
      }
      if (
        node.prototype.transition !== undefined &&
        !['instant', 'dissolve', 'slide', 'smart'].includes(String(node.prototype.transition))
      ) {
        issues.push(`节点 ${key} 的原型转场只支持 instant/dissolve/slide/smart`);
      }
      if (node.prototype.duration !== undefined && (!isFiniteNumber(node.prototype.duration) || node.prototype.duration < 0 || node.prototype.duration > 10000)) {
        issues.push(`节点 ${key} 的原型转场时长必须是 0–10000 毫秒`);
      }
      if (node.prototype.easing !== undefined) {
        const easing = node.prototype.easing;
        if (
          !Array.isArray(easing) ||
          easing.length !== 4 ||
          !easing.every((value) => isFiniteNumber(value)) ||
          easing[0] < 0 ||
          easing[0] > 1 ||
          easing[2] < 0 ||
          easing[2] > 1
        ) {
          issues.push(`节点 ${key} 的原型缓动必须是四点 cubic-bezier，x 在 0–1`);
        }
      }
      if (node.prototype.direction !== undefined && !['left', 'right', 'up', 'down'].includes(String(node.prototype.direction))) {
        issues.push(`节点 ${key} 的原型滑动方向非法`);
      }
      if (node.prototype.preserveScroll !== undefined && typeof node.prototype.preserveScroll !== 'boolean') {
        issues.push(`节点 ${key} 的原型保持滚动位置必须是布尔值`);
      }
      if (node.prototype.loop !== undefined && typeof node.prototype.loop !== 'boolean') {
        issues.push(`节点 ${key} 的原型循环必须是布尔值`);
      }
    }
  }
  if (node.overlay !== undefined) {
    if (!isRecord(node.overlay)) {
      issues.push(`节点 ${key} 的 overlay 必须是对象`);
    } else if (node.type !== 'frame') {
      issues.push(`节点 ${key} 的 overlay 只支持画板`);
    } else {
      if (!OVERLAY_POSITIONS.has(String(node.overlay.position))) {
        issues.push(`节点 ${key} 的浮层位置非法`);
      }
      for (const field of ['offsetX', 'offsetY'] as const) {
        const value = node.overlay[field];
        if (value !== undefined && !isFiniteNumber(value)) issues.push(`节点 ${key} 的浮层偏移必须是数字`);
      }
      if (node.overlay.closeOnClickOutside !== undefined && typeof node.overlay.closeOnClickOutside !== 'boolean') {
        issues.push(`节点 ${key} 的浮层点击外部关闭必须是布尔值`);
      }
      if (node.overlay.background !== undefined && !['none', 'dim', 'blur'].includes(String(node.overlay.background))) {
        issues.push(`节点 ${key} 的浮层遮罩只支持 none/dim/blur`);
      }
      if (
        node.overlay.backgroundOpacity !== undefined &&
        (!isFiniteNumber(node.overlay.backgroundOpacity) || node.overlay.backgroundOpacity < 0 || node.overlay.backgroundOpacity > 1)
      ) {
        issues.push(`节点 ${key} 的浮层遮罩不透明度必须是 0–1`);
      }
    }
  }
  if (node.styleRefs !== undefined) {
    if (!isRecord(node.styleRefs)) {
      issues.push(`节点 ${key} 的 styleRefs 必须是对象`);
    } else {
      for (const [kind, id] of Object.entries(node.styleRefs)) {
        if (!STYLE_KINDS.has(kind as StyleKind) || typeof id !== 'string' || id.length === 0) {
          issues.push(`节点 ${key} 的 styleRefs 含非法样式引用`);
          break;
        }
      }
    }
  }
  if (node.variableBindings !== undefined) {
    if (!isRecord(node.variableBindings)) {
      issues.push(`节点 ${key} 的 variableBindings 必须是对象`);
    } else {
      const allowed = new Set(['fill', 'stroke', 'cornerRadius', 'strokeWidth', 'gap', 'padding', 'fontSize', 'lineHeight', 'letterSpacing', 'paragraphSpacing', 'opacity', 'text', 'visible', 'x', 'y', 'w', 'h', 'rotation']);
      for (const [prop, id] of Object.entries(node.variableBindings)) {
        if (!allowed.has(prop) || typeof id !== 'string' || !id) {
          issues.push(`节点 ${key} 的 variableBindings 含非法绑定`);
          break;
        }
      }
    }
  }
  if (node.variableModes !== undefined) {
    if (!isRecord(node.variableModes)) {
      issues.push(`节点 ${key} 的 variableModes 必须是对象`);
    } else {
      for (const [collectionId, modeId] of Object.entries(node.variableModes)) {
        if (!collectionId || typeof modeId !== 'string' || !modeId) {
          issues.push(`节点 ${key} 的 variableModes 含非法 Mode 覆盖`);
          break;
        }
      }
    }
  }
  if (node.gradientStopBindings !== undefined) {
    if (!isRecord(node.gradientStopBindings)) {
      issues.push(`节点 ${key} 的 gradientStopBindings 必须是对象`);
    } else {
      for (const [stopId, id] of Object.entries(node.gradientStopBindings)) {
        if (!stopId || typeof id !== 'string' || !id) {
          issues.push(`节点 ${key} 的 gradientStopBindings 含非法绑定`);
          break;
        }
      }
    }
  }
  if (node.isMask !== undefined && typeof node.isMask !== 'boolean') {
    issues.push(`节点 ${key} 的 isMask 必须是布尔值`);
  }
  if (
    node.maskType !== undefined &&
    (node.maskType !== 'geometry' && node.maskType !== 'alpha' && node.maskType !== 'luminance')
  ) {
    issues.push(`节点 ${key} 的 maskType 非法`);
  }
  if (node.maskFeather !== undefined && (!Number.isFinite(node.maskFeather) || node.maskFeather < 0 || node.maskFeather > 512)) {
    issues.push(`节点 ${key} 的 maskFeather 必须是 0–512 的数字`);
  }
  if (node.maskExpand !== undefined && (!Number.isFinite(node.maskExpand) || node.maskExpand < -512 || node.maskExpand > 512)) {
    issues.push(`节点 ${key} 的 maskExpand 必须是 -512–512 的数字`);
  }
  if (node.type === 'boolean') {
    if (
      node.booleanOp !== 'union' &&
      node.booleanOp !== 'subtract' &&
      node.booleanOp !== 'intersect' &&
      node.booleanOp !== 'exclude'
    ) {
      issues.push(`布尔组 ${key} 的 booleanOp 非法`);
    }
    if (node.children.length < 1) issues.push(`布尔组 ${key} 至少需要一个子图层`);
  } else if (node.booleanOp !== undefined) {
    issues.push(`节点 ${key} 只有布尔组能设置 booleanOp`);
  }
  if (node.type === 'path' || node.type === 'boolean') {
    if (typeof node.pathData !== 'string' || node.pathData.trim().length === 0) {
      issues.push(`路径节点 ${key} 缺少 pathData`);
    }
    if (node.pathW !== undefined && (!isFiniteNumber(node.pathW) || node.pathW <= 0)) {
      issues.push(`路径节点 ${key} 的 pathW 非法`);
    }
    if (node.pathH !== undefined && (!isFiniteNumber(node.pathH) || node.pathH <= 0)) {
      issues.push(`路径节点 ${key} 的 pathH 非法`);
    }
    if (node.pathAnchors !== undefined) {
      if (!Array.isArray(node.pathAnchors) || node.pathAnchors.length < 2 || !node.pathAnchors.every(validatePathAnchor)) {
        issues.push(`路径节点 ${key} 的 pathAnchors 必须是至少两个合法锚点`);
      }
    }
    if (node.pathClosed !== undefined && typeof node.pathClosed !== 'boolean') {
      issues.push(`路径节点 ${key} 的 pathClosed 必须是布尔值`);
    }
    if (node.pathContours !== undefined) {
      if (!Array.isArray(node.pathContours) || node.pathContours.length === 0 || !node.pathContours.every(validatePathContour)) {
        issues.push(`路径节点 ${key} 的 pathContours 必须是非空、每条至少两个合法锚点的轮廓`);
      }
    }
    if (node.fillRule !== undefined && node.fillRule !== 'nonzero' && node.fillRule !== 'evenodd') {
      issues.push(`路径节点 ${key} 的 fillRule 非法`);
    }
    if (node.pathText !== undefined && typeof node.pathText !== 'string') {
      issues.push(`路径节点 ${key} 的 pathText 必须是字符串`);
    }
    if (node.pathTextFontSize !== undefined && (!isFiniteNumber(node.pathTextFontSize) || node.pathTextFontSize < 1 || node.pathTextFontSize > 2048)) {
      issues.push(`路径节点 ${key} 的 pathTextFontSize 必须在 1–2048`);
    }
    if (node.pathTextOffset !== undefined && !isFiniteNumber(node.pathTextOffset)) {
      issues.push(`路径节点 ${key} 的 pathTextOffset 必须是有限数字`);
    }
    if (node.pathTextAlign !== undefined && node.pathTextAlign !== 'start' && node.pathTextAlign !== 'center' && node.pathTextAlign !== 'end') {
      issues.push(`路径节点 ${key} 的 pathTextAlign 非法`);
    }
    if (node.pathTextSide !== undefined && node.pathTextSide !== 'left' && node.pathTextSide !== 'right') {
      issues.push(`路径节点 ${key} 的 pathTextSide 非法`);
    }
    if (node.pathTextSpacing !== undefined && (!isFiniteNumber(node.pathTextSpacing) || Math.abs(node.pathTextSpacing) > 2048)) {
      issues.push(`路径节点 ${key} 的 pathTextSpacing 必须在 -2048–2048`);
    }
  }
  if (node.type === 'path') {
    if (node.shapeKind !== undefined && node.shapeKind !== 'polygon' && node.shapeKind !== 'star' && node.shapeKind !== 'arrow') {
      issues.push(`路径节点 ${key} 的 shapeKind 非法`);
    }
    if (node.arrowHeadData !== undefined && (typeof node.arrowHeadData !== 'string' || node.arrowHeadData.length === 0)) {
      issues.push(`路径节点 ${key} 的 arrowHeadData 非法`);
    }
    if (node.shapeSides !== undefined && (!isFiniteNumber(node.shapeSides) || node.shapeSides < 3 || node.shapeSides > 12)) {
      issues.push(`路径节点 ${key} 的 shapeSides 必须在 3–12`);
    }
    if (node.shapeInnerRatio !== undefined && (!isFiniteNumber(node.shapeInnerRatio) || node.shapeInnerRatio < 0.1 || node.shapeInnerRatio > 0.9)) {
      issues.push(`路径节点 ${key} 的 shapeInnerRatio 必须在 0.1–0.9`);
    }
  }
  if (node.type === 'text') {
    if (typeof node.text !== 'string') issues.push(`文本节点 ${key} 缺少 text`);
    if (!isFiniteNumber(node.fontSize) || node.fontSize <= 0) issues.push(`文本节点 ${key} 的 fontSize 非法`);
    if (!isFiniteNumber(node.fontWeight)) issues.push(`文本节点 ${key} 的 fontWeight 非法`);
    if (node.letterSpacing !== undefined && (!isFiniteNumber(node.letterSpacing) || Math.abs(node.letterSpacing) > 200)) {
      issues.push(`文本节点 ${key} 的 letterSpacing 非法`);
    }
    if (node.paragraphSpacing !== undefined && (!isFiniteNumber(node.paragraphSpacing) || node.paragraphSpacing < 0 || node.paragraphSpacing > 200)) {
      issues.push(`文本节点 ${key} 的 paragraphSpacing 非法`);
    }
    if (node.listStyle !== undefined && node.listStyle !== 'none' && node.listStyle !== 'bullet' && node.listStyle !== 'number') {
      issues.push(`文本节点 ${key} 的 listStyle 非法`);
    }
    if (node.textAutoResize !== undefined && !['fixed', 'width', 'height'].includes(String(node.textAutoResize))) {
      issues.push(`文本节点 ${key} 的 textAutoResize 非法`);
    }
    if (node.truncateText !== undefined && typeof node.truncateText !== 'boolean') {
      issues.push(`文本节点 ${key} 的 truncateText 必须是布尔值`);
    }
    if (
      node.maxLines !== undefined &&
      (!Number.isInteger(node.maxLines) || node.maxLines < 1 || node.maxLines > 100)
    ) {
      issues.push(`文本节点 ${key} 的 maxLines 必须是 1–100 的整数`);
    }
    if (node.wrapStyle !== undefined && !['auto', 'balance', 'pretty'].includes(String(node.wrapStyle))) {
      issues.push(`文本节点 ${key} 的 wrapStyle 必须是 auto/balance/pretty`);
    }
    if (node.verticalAlign !== undefined && !['top', 'middle', 'bottom'].includes(String(node.verticalAlign))) {
      issues.push(`文本节点 ${key} 的 verticalAlign 必须是 top/middle/bottom`);
    }
    if (node.textDecoration !== undefined && !['none', 'underline', 'strikethrough'].includes(String(node.textDecoration))) {
      issues.push(`文本节点 ${key} 的 textDecoration 必须是 none/underline/strikethrough`);
    }
    if (
      node.letterCase !== undefined &&
      !['none', 'upper', 'lower', 'capitalize', 'smallCaps'].includes(String(node.letterCase))
    ) {
      issues.push(`文本节点 ${key} 的 letterCase 必须是 none/upper/lower/capitalize/smallCaps`);
    }
    if (node.textScript !== undefined && !['normal', 'super', 'sub'].includes(String(node.textScript))) {
      issues.push(`文本节点 ${key} 的 textScript 必须是 normal/super/sub`);
    }
    if (node.hangingPunctuation !== undefined && typeof node.hangingPunctuation !== 'boolean') {
      issues.push(`文本节点 ${key} 的 hangingPunctuation 必须是布尔值`);
    }
    if (node.hangingLists !== undefined && typeof node.hangingLists !== 'boolean') {
      issues.push(`文本节点 ${key} 的 hangingLists 必须是布尔值`);
    }
    if (node.verticalTrim !== undefined && typeof node.verticalTrim !== 'boolean') {
      issues.push(`文本节点 ${key} 的 verticalTrim 必须是布尔值`);
    }
    if (
      node.paragraphIndent !== undefined &&
      (!isFiniteNumber(node.paragraphIndent) || node.paragraphIndent < 0 || node.paragraphIndent > 500)
    ) {
      issues.push(`文本节点 ${key} 的 paragraphIndent 必须是 0–500 的数字`);
    }
    if (
      node.listSpacing !== undefined &&
      (!isFiniteNumber(node.listSpacing) || node.listSpacing < 0 || node.listSpacing > 500)
    ) {
      issues.push(`文本节点 ${key} 的 listSpacing 必须是 0–500 的数字`);
    }
  }
  if (node.imageFill !== undefined) {
    const fill = node.imageFill;
    if (node.type !== 'rect' && node.type !== 'ellipse' && node.type !== 'path' && node.type !== 'boolean') {
      issues.push(`节点 ${key} 的 imageFill 只允许形状节点`);
    } else if (
      !isRecord(fill) ||
      typeof fill.assetId !== 'string' ||
      !assets[fill.assetId] ||
      (fill.mode !== 'fill' && fill.mode !== 'fit' && fill.mode !== 'tile') ||
      (fill.tileScale !== undefined &&
        (!isFiniteNumber(fill.tileScale) || fill.tileScale < 5 || fill.tileScale > 800)) ||
      !isFiniteNumber(fill.focusX) ||
      !isFiniteNumber(fill.focusY) ||
      fill.focusX < 0 ||
      fill.focusX > 1 ||
      fill.focusY < 0 ||
      fill.focusY > 1 ||
      !isFiniteNumber(fill.opacity) ||
      fill.opacity < 0 ||
      fill.opacity > 1
    ) {
      issues.push(`节点 ${key} 的 imageFill 非法`);
    }
  }
  if (node.type === 'image') {
    if (typeof node.assetId !== 'string' || node.assetId.length === 0) {
      issues.push(`图片节点 ${key} 缺少 assetId`);
    } else if (!assets[node.assetId]) {
      issues.push(`图片节点 ${key} 引用了不存在的资产 ${node.assetId}`);
    }
    if (node.imageCrop !== undefined) {
      const crop = node.imageCrop;
      if (
        !isRecord(crop) ||
        ![crop.x, crop.y, crop.w, crop.h].every(isFiniteNumber) ||
        crop.x < 0 ||
        crop.y < 0 ||
        crop.w <= 0 ||
        crop.h <= 0 ||
        crop.x + crop.w > 1.0001 ||
        crop.y + crop.h > 1.0001
      ) {
        issues.push(`图片节点 ${key} 的 imageCrop 非法`);
      }
    }
  }
}

function validateCommentMessage(value: unknown, label: string, issues: string[]): value is CommentThread {
  if (!isRecord(value)) {
    issues.push(`${label} 结构非法`);
    return false;
  }
  if (typeof value.id !== 'string' || !value.id) issues.push(`${label} 缺少 id`);
  if (typeof value.author !== 'string' || !value.author.trim() || value.author.length > 80) {
    issues.push(`${label} 的作者非法`);
  }
  if (typeof value.body !== 'string' || !value.body.trim() || value.body.length > 4000) {
    issues.push(`${label} 的内容必须是 1–4000 字`);
  }
  if (typeof value.createdAt !== 'string' || !value.createdAt) issues.push(`${label} 缺少创建时间`);
  return true;
}

/** 评论允许挂在已删除的图层/页面上（保留讨论记录），但字段本身必须完整。 */
function validateComments(value: unknown, issues: string[]): void {
  if (value === undefined) return;
  if (!Array.isArray(value)) {
    issues.push('场景 comments 必须是数组');
    return;
  }
  if (value.length > 500) issues.push('评论不能超过 500 条');
  const ids = new Set<string>();
  for (const [index, raw] of value.entries()) {
    const label = `评论 ${index + 1}`;
    if (!validateCommentMessage(raw, label, issues)) continue;
    if (ids.has(raw.id)) issues.push(`${label} 的 id 重复`);
    ids.add(raw.id);
    if (typeof raw.pageId !== 'string' || !raw.pageId) issues.push(`${label} 缺少 pageId`);
    if (!isFiniteNumber(raw.x) || !isFiniteNumber(raw.y)) issues.push(`${label} 的坐标非法`);
    if (raw.nodeId !== undefined && (typeof raw.nodeId !== 'string' || !raw.nodeId)) {
      issues.push(`${label} 的 nodeId 非法`);
    }
    if (typeof raw.resolved !== 'boolean') issues.push(`${label} 的 resolved 必须是布尔值`);
    if (!Array.isArray(raw.replies)) {
      issues.push(`${label} 的 replies 必须是数组`);
      continue;
    }
    if (raw.replies.length > 100) issues.push(`${label} 的回复不能超过 100 条`);
    const replyIds = new Set<string>();
    for (const [replyIndex, reply] of raw.replies.entries()) {
      const replyLabel = `${label} 的第 ${replyIndex + 1} 条回复`;
      if (!validateCommentMessage(reply, replyLabel, issues)) continue;
      if (replyIds.has(reply.id)) issues.push(`${replyLabel} 的 id 重复`);
      replyIds.add(reply.id);
    }
  }
}

function limitIssues(issues: string[]): string[] {
  return issues.length > 40 ? [...issues.slice(0, 40), `……还有 ${issues.length - 40} 个问题`] : issues;
}

/**
 * 结构级校验。宁可拒绝一个损坏工程，也不要把坏节点放进渲染器后崩在用户手里。
 * 校验范围：节点键/id 一致、类型合法、数值有限、父子互指、无重复归属、无环、无孤儿。
 */
export function validateDoc(value: unknown): DocValidation {
  const issues: string[] = [];
  if (!isRecord(value)) return { ok: false, errors: ['场景根不是对象'] };
  if (value.version !== 1) return { ok: false, errors: [`不支持的场景版本 ${String(value.version)}`] };
  if (typeof value.name !== 'string') issues.push('场景 name 必须是字符串');
  if (!Array.isArray(value.pages) || value.pages.length === 0) issues.push('场景必须至少有一页');
  if (!isRecord(value.nodes)) issues.push('场景 nodes 必须是对象');

  if (!Array.isArray(value.pages) || !isRecord(value.nodes)) return { ok: false, errors: limitIssues(issues) };

  const pages: Page[] = [];
  const pageIds = new Set<string>();
  for (const [index, raw] of value.pages.entries()) {
    if (!validatePage(raw)) {
      issues.push(`第 ${index + 1} 页结构非法`);
      continue;
    }
    if (pageIds.has(raw.id)) issues.push(`页面 id ${raw.id} 重复`);
    pageIds.add(raw.id);
    pages.push(raw);
  }

  validateComments(value.comments, issues);

  const assets: Record<string, ImageAsset> = {};
  if (value.assets !== undefined) {    if (!isRecord(value.assets)) {
      issues.push('场景 assets 必须是对象');
    } else {
      for (const [key, raw] of Object.entries(value.assets)) {
        if (RESERVED_KEYS.has(key)) {
          issues.push(`资产 id ${key} 是保留键`);
          continue;
        }
        if (!validateAsset(raw)) {
          issues.push(`资产 ${key} 结构非法`);
          continue;
        }
        if (raw.id !== key) issues.push(`资产 ${key} 的 id 与键名不一致`);
        assets[key] = raw;
      }
    }
  }

  const nodes = value.nodes as Record<string, SceneNode>;
  const nodeIds = Object.keys(nodes);

  const styles: Record<string, Style> = {};
  if (value.styles !== undefined) {
    if (!isRecord(value.styles)) {
      issues.push('场景 styles 必须是对象');
    } else {
      for (const [key, raw] of Object.entries(value.styles)) {
        if (RESERVED_KEYS.has(key)) {
          issues.push(`样式 id ${key} 是保留键`);
          continue;
        }
        if (!validateStyle(raw)) {
          issues.push(`样式 ${key} 结构非法`);
          continue;
        }
        if (raw.id !== key) issues.push(`样式 ${key} 的 id 与键名不一致`);
        styles[key] = raw;
      }
    }
  }

  if (value.styleOrder !== undefined) {
    if (!Array.isArray(value.styleOrder) || value.styleOrder.length > 5000) {
      issues.push('场景 styleOrder 必须是最多 5000 项的 id 数组');
    } else {
      const seen = new Set<string>();
      for (const id of value.styleOrder) {
        if (typeof id !== 'string' || !id) {
          issues.push('场景 styleOrder 只能包含非空字符串 id');
          break;
        }
        if (seen.has(id)) {
          issues.push(`场景 styleOrder 含重复 id ${id}`);
          break;
        }
        seen.add(id);
      }
    }
  }

  const variables: Record<string, VariableCollection> = {};
  if (value.variables !== undefined) {
    if (!isRecord(value.variables)) {
      issues.push('场景 variables 必须是对象');
    } else {
      for (const [collectionId, raw] of Object.entries(value.variables)) {
        if (RESERVED_KEYS.has(collectionId)) {
          issues.push(`变量集合 id ${collectionId} 是保留键`);
          continue;
        }
        if (!isRecord(raw) || !Array.isArray(raw.modes) || !isRecord(raw.variables)) {
          issues.push(`变量集合 ${collectionId} 结构非法`);
          continue;
        }
        if (raw.id !== collectionId) issues.push(`变量集合 ${collectionId} 的 id 与键名不一致`);
        if (typeof raw.name !== 'string' || !raw.name.trim()) issues.push(`变量集合 ${collectionId} 缺少名称`);
        const modes: VariableMode[] = [];
        const modeIds = new Set<string>();
        for (const mode of raw.modes as unknown[]) {
          if (!isRecord(mode) || typeof mode.id !== 'string' || !mode.id || typeof mode.name !== 'string' || !mode.name.trim()) {
            issues.push(`变量集合 ${collectionId} 的 Mode 结构非法`);
            continue;
          }
          if (modeIds.has(mode.id)) issues.push(`变量集合 ${collectionId} 的 Mode id 重复`);
          modeIds.add(mode.id);
          modes.push({ id: mode.id, name: mode.name });
        }
        if (modes.length === 0) issues.push(`变量集合 ${collectionId} 至少需要一个 Mode`);
        if (modes.length > 16) issues.push(`变量集合 ${collectionId} 的 Mode 不能超过 16 个`);
        if (typeof raw.defaultModeId !== 'string' || !modeIds.has(raw.defaultModeId)) {
          issues.push(`变量集合 ${collectionId} 的 defaultModeId 无效`);
        }
        const collectionVars: Record<string, Variable> = {};
        for (const [varId, variable] of Object.entries(raw.variables as Record<string, unknown>)) {
          if (!isRecord(variable)) {
            issues.push(`变量 ${varId} 结构非法`);
            continue;
          }
          if (variable.id !== varId) issues.push(`变量 ${varId} 的 id 与键名不一致`);
          if (typeof variable.name !== 'string' || !variable.name.trim()) issues.push(`变量 ${varId} 缺少名称`);
          if (variable.collectionId !== collectionId) issues.push(`变量 ${varId} 的 collectionId 不一致`);
          if (!['color', 'number', 'string', 'boolean'].includes(String(variable.type))) {
            issues.push(`变量 ${varId} 的类型不受支持`);
          }
          if (!isRecord(variable.values)) {
            issues.push(`变量 ${varId} 的 values 必须是对象`);
            continue;
          }
          for (const mode of modes) {
            if (!(mode.id in variable.values)) {
              issues.push(`变量 ${varId} 缺少 Mode ${mode.name} 的值`);
            } else if (!validateVariableValue(String(variable.type), variable.values[mode.id])) {
              issues.push(`变量 ${varId} 在 Mode ${mode.name} 的值类型不匹配`);
            }
          }
          for (const modeId of Object.keys(variable.values)) {
            if (!modeIds.has(modeId)) issues.push(`变量 ${varId} 含未知 Mode ${modeId}`);
          }
          collectionVars[varId] = variable as unknown as Variable;
        }
        variables[collectionId] = {
          id: collectionId,
          name: String(raw.name ?? ''),
          modes,
          defaultModeId: String(raw.defaultModeId ?? ''),
          variables: collectionVars,
        };
      }
    }
  }

  const allVariables = new Map<string, Variable>();
  for (const collection of Object.values(variables)) {
    for (const variable of Object.values(collection.variables)) allVariables.set(variable.id, variable);
  }
  for (const variable of allVariables.values()) {
    if (variable.alias === undefined) continue;
    if (typeof variable.alias !== 'string' || !variable.alias) {
      issues.push(`变量 ${variable.id} 的 alias 必须是变量 id`);
      continue;
    }
    const target = allVariables.get(variable.alias);
    if (!target) {
      issues.push(`变量 ${variable.id} 引用了不存在的变量 ${variable.alias}`);
    } else if (target.type !== variable.type) {
      issues.push(`变量 ${variable.id} 只能引用同类型变量`);
    }
  }
  for (const variable of allVariables.values()) {
    if (!variable.alias) continue;
    const seen = new Set<string>();
    let cursor: Variable | undefined = variable;
    while (cursor?.alias) {
      if (seen.has(cursor.id)) {
        issues.push(`变量 ${variable.id} 的 alias 形成循环引用`);
        break;
      }
      seen.add(cursor.id);
      cursor = allVariables.get(cursor.alias);
    }
  }

  if (value.variableModes !== undefined) {
    if (!isRecord(value.variableModes)) {
      issues.push('场景 variableModes 必须是对象');
    } else {
      for (const [collectionId, modeId] of Object.entries(value.variableModes)) {
        const collection = variables[collectionId];
        if (!collection) issues.push(`variableModes 引用了不存在的集合 ${collectionId}`);
        else if (typeof modeId !== 'string' || !collection.modes.some((mode) => mode.id === modeId)) {
          issues.push(`variableModes 的集合 ${collectionId} 指向无效 Mode`);
        }
      }
    }
  }

  if (value.guideColor !== undefined && (typeof value.guideColor !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(value.guideColor))) {
    issues.push('场景 guideColor 必须是 #RRGGBB');
  }

  if (value.imagePresets !== undefined) {
    if (!Array.isArray(value.imagePresets)) {
      issues.push('场景 imagePresets 必须是数组');
    } else if (value.imagePresets.length > 50) {
      issues.push('场景 imagePresets 最多 50 条');
    } else {
      const seen = new Set<string>();
      const allowed = new Set<string>(IMAGE_ADJUST_KEYS);
      for (const raw of value.imagePresets) {
        if (!isRecord(raw)) {
          issues.push('imagePresets 的每一项必须是对象');
          break;
        }
        const id = raw.id;
        const name = raw.name;
        const adjust = raw.adjust;
        if (typeof id !== 'string' || !id || id.length > 80 || seen.has(id)) {
          issues.push('imagePresets 含非法或重复 id');
          break;
        }
        seen.add(id);
        if (typeof name !== 'string' || !name.trim() || name.trim().length > 40) {
          issues.push(`图片预设 ${id} 的名称必须为 1–40 字`);
          break;
        }
        if (!isRecord(adjust)) {
          issues.push(`图片预设 ${id} 的 adjust 必须是对象`);
          break;
        }
        let bad = false;
        for (const [key, rawValue] of Object.entries(adjust)) {
          if (!allowed.has(key) || typeof rawValue !== 'number' || !Number.isFinite(rawValue) || rawValue < -100 || rawValue > 100) {
            issues.push(`图片预设 ${id} 的调整项 ${key} 非法`);
            bad = true;
            break;
          }
        }
        if (bad) break;
      }
    }
  }

  if (value.materialPresets !== undefined) {
    if (!Array.isArray(value.materialPresets)) {
      issues.push('场景 materialPresets 必须是数组');
    } else if (value.materialPresets.length > MAX_MATERIAL_PRESETS) {
      issues.push(`场景 materialPresets 最多 ${MAX_MATERIAL_PRESETS} 条`);
    } else {
      const seen = new Set<string>();
      for (const raw of value.materialPresets) {
        if (!isRecord(raw)) {
          issues.push('materialPresets 的每一项必须是对象');
          break;
        }
        if (typeof raw.id !== 'string' || !raw.id || raw.id.length > 80 || seen.has(raw.id)) {
          issues.push('materialPresets 含非法或重复 id');
          break;
        }
        seen.add(raw.id);
        if (typeof raw.name !== 'string' || !raw.name.trim() || raw.name.trim().length > 40) {
          issues.push(`材质预设 ${raw.id} 的名称必须为 1–40 字`);
          break;
        }
        if (!validateMaterialStack(raw.layers) || (raw.layers as unknown[]).length === 0) {
          issues.push(`材质预设 ${raw.id} 的 layers 必须是 1–${MAX_MATERIAL_LAYERS} 层合法材质`);
          break;
        }
      }
    }
  }

  for (const key of nodeIds) {
    if (RESERVED_KEYS.has(key)) {
      issues.push(`节点 id ${key} 是保留键`);
      continue;
    }
    validateNode(nodes[key], key, assets, issues);
  }

  for (const id of nodeIds) {
    const refs = nodes[id]?.styleRefs;
    if (!refs) continue;
    for (const [kind, styleId] of Object.entries(refs)) {
      const style = styles[styleId as string];
      if (!style) {
        issues.push(`节点 ${id} 引用了不存在的样式 ${String(styleId)}`);
      } else if (style.kind !== kind) {
        issues.push(`节点 ${id} 的 ${kind} 样式引用类型不匹配`);
      }
    }
  }

  for (const id of nodeIds) {
    const bindings = nodes[id]?.variableBindings;
    const stopBindings = nodes[id]?.gradientStopBindings;
    const modeOverrides = nodes[id]?.variableModes;
    if (modeOverrides) {
      for (const [collectionId, modeId] of Object.entries(modeOverrides)) {
        const collection = variables[collectionId];
        if (!collection) {
          issues.push(`节点 ${id} 的变量 Mode 覆盖引用了不存在的集合 ${collectionId}`);
        } else if (!collection.modes.some((mode) => mode.id === modeId)) {
          issues.push(`节点 ${id} 的变量 Mode 覆盖指向 ${collectionId} 的无效 Mode`);
        }
      }
    }
    if (bindings) {
      for (const [prop, varId] of Object.entries(bindings)) {
        let variable: Variable | undefined;
        for (const collection of Object.values(variables)) {
          if (collection.variables[String(varId)]) {
            variable = collection.variables[String(varId)];
            break;
          }
        }
        if (!variable) {
          issues.push(`节点 ${id} 绑定了不存在的变量 ${String(varId)}`);
        } else if ((prop === 'fill' || prop === 'stroke') && variable.type !== 'color') {
          issues.push(`节点 ${id} 的${prop === 'fill' ? '填充' : '描边'}变量必须是颜色类型`);
        } else if (prop === 'text' && variable.type !== 'string') {
          issues.push(`节点 ${id} 的文本变量必须是文本类型`);
        } else if (prop === 'visible' && variable.type !== 'boolean') {
          issues.push(`节点 ${id} 的可见性变量必须是布尔类型`);
        } else if (prop !== 'fill' && prop !== 'stroke' && prop !== 'text' && prop !== 'visible' && variable.type !== 'number') {
          issues.push(`节点 ${id} 的${prop}变量必须是数值类型`);
        }
      }
    }
    if (stopBindings) {
      for (const varId of Object.values(stopBindings)) {
        let variable: Variable | undefined;
        for (const collection of Object.values(variables)) {
          if (collection.variables[varId]) {
            variable = collection.variables[varId];
            break;
          }
        }
        if (!variable) {
          issues.push(`节点 ${id} 的渐变色标绑定了不存在的变量 ${varId}`);
        } else if (variable.type !== 'color') {
          issues.push(`节点 ${id} 的渐变色标变量必须是颜色类型`);
        }
      }
    }
  }

  const roots = new Set<string>();
  for (const page of pages) {
    const root = nodes[page.rootId];
    if (!root) {
      issues.push(`页面 ${page.id} 的根节点 ${page.rootId} 不存在`);
      continue;
    }
    if (root.type !== 'page') issues.push(`页面 ${page.id} 的根节点必须是 page`);
    if (root.parentId !== null) issues.push(`页面 ${page.id} 的根节点 parentId 必须为 null`);
    if (roots.has(page.rootId)) issues.push(`根节点 ${page.rootId} 被多个页面复用`);
    roots.add(page.rootId);
  }

  const owners = new Map<string, string>();
  for (const id of nodeIds) {
    const node = nodes[id];
    if (!node || !isStringArray(node.children)) continue;
    for (const childId of node.children) {
      const child = nodes[childId];
      if (!child) {
        issues.push(`节点 ${id} 引用了不存在的子节点 ${childId}`);
        continue;
      }
      if (child.parentId !== id) issues.push(`节点 ${childId} 的 parentId 与父节点 ${id} 不一致`);
      const owner = owners.get(childId);
      if (owner && owner !== id) issues.push(`节点 ${childId} 同时挂在 ${owner} 与 ${id} 下`);
      owners.set(childId, id);
    }
    if (node.parentId !== null) {
      const parent = nodes[node.parentId];
      if (!parent) issues.push(`节点 ${id} 的父节点 ${node.parentId} 不存在`);
      else if (!isStringArray(parent.children) || !parent.children.includes(id)) {
        issues.push(`节点 ${id} 声称父节点是 ${node.parentId}，但父节点 children 里没有它`);
      }
    }
  }

  for (const id of nodeIds) {
    const node = nodes[id];
    if (!node?.isMask) continue;
    const parent = node.parentId ? nodes[node.parentId] : undefined;
    if (!parent) continue;
    if (parent.type !== 'frame' && parent.type !== 'section' && parent.type !== 'group') {
      issues.push(`蒙版 ${id} 的父级必须是画板、区块或编组`);
      continue;
    }
    if (!isStringArray(node.children)) {
      issues.push(`蒙版 ${id} 的子图层列表无效`);
    } else if (node.type === 'group') {
      if (node.children.length === 0) issues.push(`蒙版组 ${id} 至少需要一个子图层`);
    } else if (node.children.length > 0) {
      issues.push(`蒙版 ${id} 不能包含子图层`);
    }
    if (
      node.type !== 'rect' &&
      node.type !== 'ellipse' &&
      node.type !== 'path' &&
      node.type !== 'image' &&
      node.type !== 'text' &&
      node.type !== 'group'
    ) {
      issues.push(`蒙版 ${id} 必须是矩形、椭圆、钢笔路径、图片、文本或蒙版组`);
    }
  }

  for (const id of nodeIds) {
    const node = nodes[id];
    if (!node?.variantSetId) continue;
    const set = nodes[node.variantSetId];
    if (!set) {
      issues.push(`变体 ${id} 引用了不存在的变体集 ${node.variantSetId}`);
      continue;
    }
    if (!set.isVariantSet || set.type !== 'frame') {
      issues.push(`变体 ${id} 的 variantSetId 必须指向变体集画板`);
    }
    if (node.parentId !== set.id) issues.push(`变体 ${id} 必须直接放在变体集 ${set.id} 内`);
  }

  for (const id of nodeIds) {
    const node = nodes[id];
    if (!node?.isVariantSet) continue;
    if (!isStringArray(node.children) || node.children.length === 0) {
      issues.push(`变体集 ${id} 必须至少包含一个变体`);
      continue;
    }
    let propNames: string[] | null = null;
    const combos = new Set<string>();
    for (const childId of node.children) {
      const child = nodes[childId];
      if (!child || child.type !== 'frame' || !child.isComponent || child.variantSetId !== id) {
        issues.push(`变体集 ${id} 的子层 ${childId} 必须是属于本集的变体主组件`);
        continue;
      }
      if (!child.variantProps) {
        issues.push(`变体 ${childId} 缺少 variantProps`);
        continue;
      }
      const names = Object.keys(child.variantProps).sort();
      if (!propNames) propNames = names;
      else if (names.join('|') !== propNames.join('|')) {
        issues.push(`变体集 ${id} 内的属性名不一致`);
      }
      const combo = names.map((name) => `${name}=${child.variantProps?.[name]}`).join('|');
      if (combos.has(combo)) issues.push(`变体集 ${id} 内存在重复变体组合 ${combo}`);
      combos.add(combo);
    }
  }

  const visited = new Set<string>();
  const visiting = new Set<string>();
  const walk = (id: string): void => {
    const node = nodes[id];
    if (!node) return;
    if (visited.has(id)) return;
    if (visiting.has(id)) {
      issues.push(`节点树存在环：${id}`);
      return;
    }
    visiting.add(id);
    const children = isStringArray(node.children) ? node.children : [];
    for (const childId of children) walk(childId);
    visiting.delete(id);
    visited.add(id);
  };
  for (const rootId of roots) walk(rootId);
  for (const id of nodeIds) {
    if (!visited.has(id)) issues.push(`节点 ${id} 不可从任何页面根节点到达`);
  }

  if (issues.length > 0) return { ok: false, errors: limitIssues(issues) };
  return { ok: true, doc: value as unknown as GromaDoc };
}

export function isGromaDoc(value: unknown): value is GromaDoc {
  return validateDoc(value).ok;
}

/** 画布材质：叠在图层上的空间外观层，不是模板，也不复制子层、文本或布局。 */

export type MaterialKind =
  | 'liquid-glass'
  | 'frosted-acrylic'
  | 'brushed-metal'
  | 'holographic-foil'
  | 'ceramic-clay'
  | 'neon-tube'
  | 'paper-ink'
  | 'caustic-glass';

export type MaterialBlend = 'normal' | 'screen' | 'overlay' | 'multiply' | 'soft-light' | 'color-dodge';

export interface MaterialLayer {
  id: string;
  kind: MaterialKind;
  name: string;
  visible: boolean;
  opacity: number;
  blend: MaterialBlend;
  tint: string;
  tintStrength: number;
  /** 厚度：折射位移与边缘纵深，0–80。 */
  depth: number;
  /** 粗糙度：背景模糊与高光扩散，0–1。 */
  roughness: number;
  /** 颗粒量，0–1。 */
  grain: number;
  /** 纹理尺度，0.2–8。 */
  scale: number;
  /** 受光方向，0–360 度。 */
  angle: number;
  /** 色散强度，0–1。 */
  dispersion: number;
  /** 高光强度，0–3。 */
  highlight: number;
  /** 顶部起始黑度，0–1；深色羽化渐变的起点。 */
  featherStart?: number;
  /** 底部保留暗染，0–0.55。 */
  featherFloor?: number;
  /** 起始黑度保持不变的锚定占比，0–1。 */
  featherAnchor?: number;
  /** 羽化过渡占比，0–1；anchor + spread 不超过 1。 */
  featherSpread?: number;
  /** 羽化曲线指数，0.6–3，越大前段掉得越快。 */
  featherGamma?: number;
  /** 边缘折射强度，0–3。 */
  refract?: number;
  /** 折射带宽（px），4–64。 */
  edgeWidth?: number;
  /** 背景饱和度，1–2.5。 */
  saturate?: number;
  /** 实心回退：不采样背景，按纯色玻璃画（降低透明度 / 旧系统）。 */
  solid?: boolean;
}

export interface MaterialPreset {
  id: string;
  name: string;
  layers: MaterialLayer[];
}

export interface MaterialPresetDefinition {
  kind: MaterialKind;
  label: string;
  hint: string;
  swatch: string;
  defaults: Omit<MaterialLayer, 'id' | 'kind' | 'name'>;
}

export const MAX_MATERIAL_LAYERS = 12;
export const MAX_MATERIAL_PRESETS = 80;
export const MATERIAL_KINDS: readonly MaterialKind[] = [
  'liquid-glass',
  'frosted-acrylic',
  'brushed-metal',
  'holographic-foil',
  'ceramic-clay',
  'neon-tube',
  'paper-ink',
  'caustic-glass',
];
export const MATERIAL_BLENDS: readonly MaterialBlend[] = [
  'normal',
  'screen',
  'overlay',
  'multiply',
  'soft-light',
  'color-dodge',
];

const BASE = {
  visible: true,
  opacity: 1,
  blend: 'normal' as MaterialBlend,
  tint: '#FFFFFF',
  tintStrength: 0.1,
  depth: 24,
  roughness: 0.08,
  grain: 0.02,
  scale: 1,
  angle: 135,
  dispersion: 0.35,
  highlight: 1,
  featherStart: 0,
  featherFloor: 0,
  featherAnchor: 0,
  featherSpread: 1,
  featherGamma: 2,
  refract: 1.25,
  edgeWidth: 24,
  saturate: 1.55,
  solid: false,
};

/**
 * 深色羽化四档。默认「无黑边」：画布上的玻璃是纯折射立体材质，
 * 顶黑只有做灵动岛/顶栏那种悬浮控件时才用，属于可选妆效，不是默认外观。
 */
export const GLASS_FEATHER_PRESETS = [
  { id: 'none', label: '无黑边', hint: '不压暗，整块保持清透', start: 0, floor: 0, anchor: 0, spread: 1, gamma: 2 },
  { id: 'tint', label: '微压', hint: '顶边只压一点点，保留通透', start: 0.42, floor: 0.04, anchor: 0.08, spread: 0.7, gamma: 2.2 },
  { id: 'default', label: '岛式', hint: '灵动岛那种上半压黑、下部清透', start: 1, floor: 0.18, anchor: 0.369, spread: 0.486, gamma: 1.65 },
  { id: 'dark', label: '偏黑', hint: '大面积深黑，只在近底羽化', start: 1, floor: 0.18, anchor: 0.7, spread: 0.28, gamma: 1.4 },
] as const;

export type GlassFeatherPreset = (typeof GLASS_FEATHER_PRESETS)[number];

/** 把材质层上的羽化参数收成可渲染的数值，缺字段走规范默认值。 */
export function glassFeather(layer: Pick<MaterialLayer, 'featherStart' | 'featherFloor' | 'featherAnchor' | 'featherSpread' | 'featherGamma'>): {
  start: number;
  floor: number;
  anchor: number;
  spread: number;
  gamma: number;
} {
  const start = clampNumber(layer.featherStart, 0, 1, 0);
  const floor = clampNumber(layer.featherFloor, 0, 0.55, 0);
  const anchor = clampNumber(layer.featherAnchor, 0, 1, 0);
  // anchor + spread 必须 ≤ 100%，超了就把羽化段压短，避免出硬断层。
  const spread = clampNumber(layer.featherSpread, 0, Math.max(0.001, 1 - anchor), 1);
  return { start, floor, anchor, spread, gamma: clampNumber(layer.featherGamma, 0.6, 3, 2) };
}

function clampNumber(value: number | undefined, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export const MATERIAL_PRESET_DEFINITIONS: readonly MaterialPresetDefinition[] = [
  {
    kind: 'liquid-glass',
    label: '液态玻璃',
    hint: '按距离场折射背景，带色散、边缘高光与厚度',
    swatch: 'linear-gradient(135deg,#ffffff 0%,#cfefff 34%,#7dc8ff 62%,#e9d7ff 100%)',
    defaults: { ...BASE, tint: '#FFFFFF', tintStrength: 0.12, depth: 34, roughness: 0.06, grain: 0.015, scale: 1, angle: 135, dispersion: 0.5, highlight: 1.25 },
  },
  {
    kind: 'frosted-acrylic',
    label: '磨砂亚克力',
    hint: '厚背板模糊，细颗粒与柔和内高光',
    swatch: 'linear-gradient(135deg,#ffffff 0%,#efece3 45%,#d9d4c6 100%)',
    defaults: { ...BASE, tint: '#F5F1E8', tintStrength: 0.28, depth: 8, roughness: 0.62, grain: 0.16, scale: 1.6, angle: 120, dispersion: 0, highlight: 0.5, blend: 'overlay' },
  },
  {
    kind: 'brushed-metal',
    label: '拉丝金属',
    hint: '各向异性拉丝、冷灰渐变与硬边高光',
    swatch: 'repeating-linear-gradient(90deg,#8e8d88 0px,#e4e2da 2px,#9b9a93 4px,#d6d3c9 6px)',
    defaults: { ...BASE, tint: '#C8C6BE', tintStrength: 0.4, depth: 4, roughness: 0.16, grain: 0.2, scale: 0.8, angle: 90, dispersion: 0.04, highlight: 1.35, blend: 'overlay' },
  },
  {
    kind: 'holographic-foil',
    label: '全息箔',
    hint: '角度驱动的彩虹箔与细密光栅',
    swatch: 'linear-gradient(115deg,#ff6ec7,#ffe45e,#6ef2ff,#8b7bff,#ff6ec7)',
    defaults: { ...BASE, tint: '#FFFFFF', tintStrength: 0.06, depth: 6, roughness: 0.1, grain: 0.04, scale: 1, angle: 35, dispersion: 0.9, highlight: 1, blend: 'screen' },
  },
  {
    kind: 'ceramic-clay',
    label: '陶瓷黏土',
    hint: '哑光釉面、柔和内阴影与细砂颗粒',
    swatch: 'linear-gradient(135deg,#fffaf1,#e8dcc8 55%,#cbb99c)',
    defaults: { ...BASE, tint: '#EADDC9', tintStrength: 0.32, depth: 2, roughness: 0.52, grain: 0.3, scale: 2.1, angle: 145, dispersion: 0, highlight: 0.55, blend: 'soft-light' },
  },
  {
    kind: 'neon-tube',
    label: '霓虹灯管',
    hint: '边缘发光、内管冷芯与色散晕光',
    swatch: 'radial-gradient(circle,#ffffff 0%,#8df7ff 24%,#7b5bd6 58%,#1d1238 100%)',
    defaults: { ...BASE, tint: '#7B5BD6', tintStrength: 0.62, depth: 0, roughness: 0.18, grain: 0, scale: 1, angle: 90, dispersion: 0.15, highlight: 2.2, blend: 'screen' },
  },
  {
    kind: 'paper-ink',
    label: '纸感墨韵',
    hint: '纸纤维、墨色吸收与边缘晕染',
    swatch: 'linear-gradient(135deg,#f4ecdc,#e4d7be 52%,#b8a98e)',
    defaults: { ...BASE, tint: '#EFE6D3', tintStrength: 0.22, depth: 0, roughness: 0.7, grain: 0.42, scale: 3.2, angle: 45, dispersion: 0, highlight: 0.25, blend: 'multiply' },
  },
  {
    kind: 'caustic-glass',
    label: '焦散水玻璃',
    hint: '强折射、水波纹焦散与青蓝厚边',
    swatch: 'radial-gradient(circle at 30% 25%,#ffffff,#bff6ff 32%,#57bfe0 62%,#0a5570 100%)',
    defaults: { ...BASE, tint: '#D8F4FF', tintStrength: 0.1, depth: 52, roughness: 0.12, grain: 0.03, scale: 1.35, angle: 160, dispersion: 0.8, highlight: 1.45 },
  },
];

export function materialDefinition(kind: MaterialKind): MaterialPresetDefinition {
  return MATERIAL_PRESET_DEFINITIONS.find((item) => item.kind === kind) ?? MATERIAL_PRESET_DEFINITIONS[0];
}

function materialId(): string {
  return `mat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createMaterialLayer(kind: MaterialKind, name?: string): MaterialLayer {
  const definition = materialDefinition(kind);
  return {
    id: materialId(),
    kind,
    name: name ?? definition.label,
    ...definition.defaults,
  };
}

export function activeMaterials(node: { appearanceStack?: MaterialLayer[] } | null | undefined): MaterialLayer[] {
  return (node?.appearanceStack ?? []).filter((layer) => layer.visible);
}

export function cloneMaterialLayers(layers: MaterialLayer[]): MaterialLayer[] {
  return layers.map((layer) => ({ ...layer, id: materialId() }));
}

export function createMaterialPreset(name: string, layers: MaterialLayer[]): MaterialPreset {
  return {
    id: materialId(),
    name: name.trim().slice(0, 40) || '自定义材质',
    layers: cloneMaterialLayers(layers.slice(0, MAX_MATERIAL_LAYERS)),
  };
}

export function isMaterialKind(value: unknown): value is MaterialKind {
  return typeof value === 'string' && (MATERIAL_KINDS as readonly string[]).includes(value);
}

export function isMaterialBlend(value: unknown): value is MaterialBlend {
  return typeof value === 'string' && (MATERIAL_BLENDS as readonly string[]).includes(value);
}

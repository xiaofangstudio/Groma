/** 图片调整：Figma 图片填充的曝光/对比/饱和/色温/色调/高光/阴影。 */
export interface ImageAdjust {
  exposure: number;
  contrast: number;
  saturation: number;
  temperature: number;
  tint: number;
  highlights: number;
  shadows: number;
}

export const IMAGE_ADJUST_KEYS = [
  'exposure',
  'contrast',
  'saturation',
  'temperature',
  'tint',
  'highlights',
  'shadows',
] as const;

export type ImageAdjustKey = (typeof IMAGE_ADJUST_KEYS)[number];

export const DEFAULT_IMAGE_ADJUST: ImageAdjust = {
  exposure: 0,
  contrast: 0,
  saturation: 0,
  temperature: 0,
  tint: 0,
  highlights: 0,
  shadows: 0,
};

export const IMAGE_ADJUST_PRESETS: { id: string; label: string; adjust: ImageAdjust }[] = [
  { id: 'original', label: '原图', adjust: { ...DEFAULT_IMAGE_ADJUST } },
  { id: 'mono', label: '黑白', adjust: { ...DEFAULT_IMAGE_ADJUST, contrast: 8, saturation: -100 } },
  {
    id: 'cinema',
    label: '电影',
    adjust: { ...DEFAULT_IMAGE_ADJUST, contrast: 18, saturation: -15, temperature: 8, highlights: -20, shadows: 20 },
  },
  {
    id: 'warm',
    label: '暖阳',
    adjust: { ...DEFAULT_IMAGE_ADJUST, exposure: 8, temperature: 35, tint: 10, shadows: 15 },
  },
  {
    id: 'cool',
    label: '冷调',
    adjust: { ...DEFAULT_IMAGE_ADJUST, contrast: 10, temperature: -35, tint: -8 },
  },
  {
    id: 'punch',
    label: '高对比',
    adjust: { ...DEFAULT_IMAGE_ADJUST, contrast: 35, saturation: 12, highlights: -25, shadows: -10 },
  },
];

export function clampAdjust(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-100, Math.min(100, Math.round(n)));
}

export function imageAdjustOf(adjust: ImageAdjust | undefined): ImageAdjust {
  const merged = { ...DEFAULT_IMAGE_ADJUST, ...(adjust ?? {}) };
  for (const key of IMAGE_ADJUST_KEYS) merged[key] = clampAdjust(merged[key]);
  return merged;
}

export function hasImageAdjust(adjust: ImageAdjust | undefined): boolean {
  if (!adjust) return false;
  return IMAGE_ADJUST_KEYS.some((key) => clampAdjust(adjust[key]) !== 0);
}

/** 自定义预设重名时自动追加 2、3…，保持用户输入的原名可作为前缀。 */
export function uniqueImagePresetName(existing: { name: string }[], name: string): string {
  const base = name.trim().slice(0, 40) || '我的预设';
  const used = new Set(existing.map((preset) => preset.name));
  if (!used.has(base)) return base;
  let index = 2;
  while (used.has(`${base} ${index}`)) index += 1;
  return `${base} ${index}`;
}

/** 逐通道查找表：曝光、对比、高光/阴影与色温/色调偏移。 */
export function imageAdjustLut(adjust: ImageAdjust, channel: 0 | 1 | 2): Uint8Array {
  const a = imageAdjustOf(adjust);
  const exposure = 2 ** (a.exposure / 100);
  const c = a.contrast * 2.55;
  const cf = (259 * (c + 255)) / (255 * (259 - c));
  const temperature = (a.temperature / 100) * 26;
  const tint = (a.tint / 100) * 26;
  const shift = channel === 0 ? temperature - tint * 0.35 : channel === 1 ? tint * 0.55 : -temperature - tint * 0.35;
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i += 1) {
    let v = i * exposure;
    v = cf * (v - 128) + 128;
    const lum = v / 255;
    const shadow = a.shadows / 100;
    const highlight = a.highlights / 100;
    if (shadow > 0) v += (255 - v) * shadow * 0.55 * (1 - lum) ** 2;
    else if (shadow < 0) v *= 1 + shadow * 0.6 * (1 - lum) ** 2;
    if (highlight > 0) v += (255 - v) * highlight * 0.5 * lum ** 2;
    else if (highlight < 0) v *= 1 + highlight * 0.55 * lum ** 2;
    v += shift;
    lut[i] = Math.max(0, Math.min(255, Math.round(v)));
  }
  return lut;
}

/** 原地调整 RGBA 像素；用于画布渲染与导出的位图。 */
export function applyImageAdjustPixels(data: Uint8ClampedArray, adjust: ImageAdjust): void {
  if (!hasImageAdjust(adjust)) return;
  const rl = imageAdjustLut(adjust, 0);
  const gl = imageAdjustLut(adjust, 1);
  const bl = imageAdjustLut(adjust, 2);
  const saturation = Math.max(0, 1 + clampAdjust(adjust.saturation) / 100);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    let r = rl[data[i]];
    let g = gl[data[i + 1]];
    let b = bl[data[i + 2]];
    if (saturation !== 1) {
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = lum + (r - lum) * saturation;
      g = lum + (g - lum) * saturation;
      b = lum + (b - lum) * saturation;
    }
    data[i] = Math.max(0, Math.min(255, r));
    data[i + 1] = Math.max(0, Math.min(255, g));
    data[i + 2] = Math.max(0, Math.min(255, b));
  }
}

/** HTML/CSS 侧的近似滤镜；精确结果走 SVG filter / 画布像素。 */
export function imageAdjustCss(adjust: ImageAdjust | undefined): string {
  const a = imageAdjustOf(adjust);
  if (!hasImageAdjust(a)) return '';
  const parts = [
    `brightness(${round(2 ** (a.exposure / 100))})`,
    `contrast(${round(1 + a.contrast / 100)})`,
    `saturate(${round(1 + a.saturation / 100)})`,
  ];
  if (a.temperature !== 0 || a.tint !== 0) parts.push(`hue-rotate(${round((a.temperature - a.tint) * 0.12)}deg)`);
  return parts.join(' ');
}

function round(value: number): string {
  return String(Number(value.toFixed(3)));
}

/** SVG feComponentTransfer tableValues（17 个采样点），供图片调整滤镜使用。 */
export function imageAdjustTableValues(adjust: ImageAdjust, channel: 0 | 1 | 2): string {
  const lut = imageAdjustLut(adjust, channel);
  const values: string[] = [];
  for (let i = 0; i <= 16; i += 1) values.push((lut[Math.round((i / 16) * 255)] / 255).toFixed(4));
  return values.join(' ');
}

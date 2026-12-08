import type { Effect, SceneNode } from './types';

export const DEFAULT_DROP_SHADOW: Effect = {
  type: 'drop-shadow',
  x: 0,
  y: 10,
  blur: 18,
  color: '#221C00',
  opacity: 0.35,
  visible: true,
};

export const DEFAULT_LAYER_BLUR: Effect = {
  type: 'layer-blur',
  blur: 6,
  visible: true,
};

export const DEFAULT_INNER_SHADOW: Effect = {
  type: 'inner-shadow',
  x: 0,
  y: 4,
  blur: 10,
  color: '#221C00',
  opacity: 0.28,
  visible: true,
};

export const DEFAULT_BACKGROUND_BLUR: Effect = {
  type: 'background-blur',
  blur: 12,
  visible: true,
};

/** 噪点默认：细颗粒、半覆盖、浅灰，叠在填充上看得出颗粒但不脏。 */
export const DEFAULT_NOISE: Effect = {
  type: 'noise',
  size: 2,
  density: 0.55,
  opacity: 0.18,
  color: '#000000',
  visible: true,
};

/** 只有可见效果参与渲染；旧工程没有 effects 时返回空表。 */
export function activeEffects(node: SceneNode): Effect[] {
  return (node.effects ?? []).filter((effect) => effect.visible);
}

export const MAX_EFFECT_SPREAD = 256;

/** 阴影扩散：正数外扩、负数内收；缺省与越界都收敛到 ±256。 */
export function effectSpread(effect: Extract<Effect, { type: 'drop-shadow' | 'inner-shadow' }>): number {
  const spread = effect.spread;
  if (typeof spread !== 'number' || !Number.isFinite(spread)) return 0;
  return Math.max(-MAX_EFFECT_SPREAD, Math.min(MAX_EFFECT_SPREAD, spread));
}

/** 轨道外扩：投影偏移、模糊半径、扩散和节点自身的圆角/描边留一点余量。 */
export function effectsPadding(effects: Effect[]): number {
  let pad = 4;
  for (const effect of effects) {
    if (effect.type === 'drop-shadow') {
      pad = Math.max(
        pad,
        Math.abs(effect.x) + Math.abs(effect.y) + effect.blur * 2 + Math.abs(effectSpread(effect)) + 8,
      );
    } else if (effect.type === 'layer-blur') {
      pad = Math.max(pad, effect.blur * 3 + 8);
    }
  }
  return pad;
}

export function effectsFilter(effects: Effect[]): string {
  return effects
    .filter((effect) => effect.type === 'layer-blur')
    .map((effect) => `blur(${Math.max(0, effect.blur)}px)`)
    .join(' ');
}

export function shadowColor(
  effect: Extract<Effect, { type: 'drop-shadow' | 'inner-shadow' }>,
): string {
  const alpha = Math.max(0, Math.min(1, effect.opacity));
  const match = /^#([0-9a-f]{6})$/i.exec(effect.color.trim());
  if (!match) return effect.color;
  const value = match[1];
  return `rgba(${parseInt(value.slice(0, 2), 16)}, ${parseInt(value.slice(2, 4), 16)}, ${parseInt(value.slice(4, 6), 16)}, ${alpha})`;
}

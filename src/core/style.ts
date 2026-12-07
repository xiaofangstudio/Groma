import type { SceneNode } from './types';

/** 复制样式时搬运的字段：填充、描边（含粗细/虚线）、效果、混合与圆角；几何与文字内容不动。 */
const STYLE_KEYS = ['fills', 'strokes', 'effects', 'blendMode', 'opacity', 'cornerRadius', 'cornerRadii', 'cornerSmoothing'] as const;

export type StyleKey = (typeof STYLE_KEYS)[number];
export type NodeStyle = Partial<Pick<SceneNode, StyleKey>>;

export function pickStyle(node: SceneNode | null | undefined): NodeStyle | null {
  if (!node) return null;
  const style: NodeStyle = {};
  for (const key of STYLE_KEYS) {
    const value = node[key];
    if (value !== undefined) (style as Record<string, unknown>)[key] = value;
  }
  return Object.keys(style).length > 0 ? style : null;
}

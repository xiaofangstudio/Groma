import type { GromaDoc } from './types';
import { applyConstraintsOnResize } from './constraints';
import { reflowPageFrom } from './autoLayout';

export const RESPONSIVE_WIDTHS = [390, 768, 1024] as const;

function clampWidth(width: number): number {
  if (!Number.isFinite(width)) return 390;
  return Math.max(240, Math.min(4096, Math.round(width)));
}

/**
 * 复制一份文档，把指定画板改成目标宽度，再跑子层约束与自动布局。
 * 原文档不动，预览完直接丢掉。
 */
export function responsiveDoc(doc: GromaDoc, frameId: string, width: number): GromaDoc | null {
  const source = doc.nodes[frameId];
  if (!source || (source.type !== 'frame' && source.type !== 'section')) return null;
  const clone = JSON.parse(JSON.stringify(doc)) as GromaDoc;
  const node = clone.nodes[frameId];
  if (!node) return null;
  const target = clampWidth(width);
  if (target === node.w) return clone;
  const before = { ...node };
  const after = { ...node, w: target };
  const resized = applyConstraintsOnResize(clone, frameId, before, after);
  return reflowPageFrom(resized, frameId);
}

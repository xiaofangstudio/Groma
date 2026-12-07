import type { GromaDoc } from './types';
import { applyConstraintsOnResize } from './constraints';
import { reflowPageFrom } from './autoLayout';

export interface ResponsiveSize {
  width: number;
  height: number;
  label: string;
}

/** 常用设备尺寸；原稿尺寸会另外追加，去重后一起预览。 */
export const RESPONSIVE_SIZES: ResponsiveSize[] = [
  { width: 390, height: 844, label: '手机' },
  { width: 768, height: 1024, label: '平板' },
  { width: 1024, height: 768, label: '桌面' },
];

export const RESPONSIVE_WIDTHS = RESPONSIVE_SIZES.map((item) => item.width);

/** 解析本机记住的自定义预览尺寸；坏 JSON、缺字段和越界值都视为没有。 */
export function parseCustomPreviewSize(raw: string | null): { width: number; height: number } | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { width?: unknown; height?: unknown };
    const width = Math.round(Number(parsed?.width));
    const height = Math.round(Number(parsed?.height));
    if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
    if (width < 240 || width > 4096 || height < 240 || height > 4096) return null;
    return { width, height };
  } catch {
    return null;
  }
}

function clampSize(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(240, Math.min(4096, Math.round(value)));
}

/**
 * 复制一份文档，把指定画板改成目标宽高，再跑子层约束与自动布局。
 * 原文档不动，预览完直接丢掉。
 */
export function responsiveDoc(doc: GromaDoc, frameId: string, width: number, height?: number): GromaDoc | null {
  const source = doc.nodes[frameId];
  if (!source || (source.type !== 'frame' && source.type !== 'section')) return null;
  const clone = JSON.parse(JSON.stringify(doc)) as GromaDoc;
  const node = clone.nodes[frameId];
  if (!node) return null;
  const targetW = clampSize(width, 390);
  const targetH = clampSize(height ?? node.h, node.h);
  if (targetW === node.w && targetH === node.h) return clone;
  const before = { ...node };
  const after = { ...node, w: targetW, h: targetH };
  const resized = applyConstraintsOnResize(clone, frameId, before, after);
  return reflowPageFrom(resized, frameId);
}

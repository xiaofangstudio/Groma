import type { GromaDoc, SceneNode } from './types';

/** 字体浏览器里作为“替换为”候选的本机常见字体名。 */
export const FONT_LIBRARY = [
  'Inter',
  'Segoe UI',
  'Microsoft YaHei',
  'Microsoft YaHei UI',
  'PingFang SC',
  'Source Han Sans SC',
  'Noto Sans SC',
  'Noto Serif SC',
  'HarmonyOS Sans SC',
  '思源宋体',
  '微软雅黑',
  '苹方',
  'SF Pro Display',
  'SF Pro Text',
  'Helvetica Neue',
  'Arial',
  'Georgia',
  'Times New Roman',
  'Roboto',
  'Fira Code',
  'JetBrains Mono',
  'Consolas',
];

/** 未显式指定字体族时画布实际使用的回退字体链。 */
export const DEFAULT_FONT_FAMILY = '"Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif';

export interface FontUsage {
  /** 字体族名；未指定时为默认字体。 */
  family: string;
  /** 使用该字体的文本节点数。 */
  nodes: number;
  /** 其中有多少个节点内容非空。 */
  withText: number;
  /** 该字体是否为文档显式指定。 */
  explicit: boolean;
}

/** 收集文档里所有文本节点用到的字体，按使用量降序。 */
export function collectFonts(doc: GromaDoc): FontUsage[] {
  const stats = new Map<string, FontUsage>();
  for (const node of Object.values(doc.nodes)) {
    if (node.type !== 'text') continue;
    const family = node.fontFamily?.trim() || DEFAULT_FONT_FAMILY;
    const entry = stats.get(family) ?? {
      family,
      nodes: 0,
      withText: 0,
      explicit: Boolean(node.fontFamily?.trim()),
    };
    entry.nodes += 1;
    if ((node.text ?? '').trim().length > 0) entry.withText += 1;
    stats.set(family, entry);
  }
  return [...stats.values()].sort((a, b) => b.nodes - a.nodes || a.family.localeCompare(b.family));
}

/** 字体探测用的样例串：混合拉丁与中文，任何真实字体都会给出不同宽度。 */
const PROBE_TEXT = 'mmmmmmmmmmwwwwwwww中文字形测试0123456789';
/** 确定不存在的字体名，用来量出“系统回退字体”的宽度基线。 */
const SENTINEL = '__groma_missing_font_sentinel__';
let probeCtx: CanvasRenderingContext2D | null = null;

function probeContext(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (probeCtx) return probeCtx;
  const canvas = document.createElement('canvas');
  probeCtx = canvas.getContext('2d');
  return probeCtx;
}

/** 用样例串量宽度；字体缺失时会被系统回退到同一套默认字体。 */
function probeWidth(family: string): number | null {
  const ctx = probeContext();
  if (!ctx) return null;
  ctx.font = `32px ${quoteFamily(family)}, monospace`;
  return ctx.measureText(PROBE_TEXT).width;
}

/**
 * 该字体在当前系统能否解析。
 * document.fonts.check 对未安装的本地字体会误报 true，所以改用宽度指纹：
 * 与“必定缺失”的哨兵字体宽度一致，说明它也被回退到了同一套默认字体。
 */
export function isFontAvailable(family: string): boolean {
  const target = probeWidth(family);
  const fallback = probeWidth(SENTINEL);
  if (target === null || fallback === null) return true;
  return Math.abs(target - fallback) > 0.6;
}

/** 字体族名可能带引号或回退链，取第一个可用名字做探测。 */
export function quoteFamily(family: string): string {
  const first = family.split(',')[0]?.trim() ?? '';
  const bare = first.replace(/^["']|["']$/g, '');
  return /^[A-Za-z0-9_-]+$/.test(bare) ? `"${bare}"` : `"${bare}"`;
}

export interface FontReplacePlan {
  ids: string[];
  /** 替换前后用于撤销的最小节点补丁。 */
  patches: Array<{ id: string; fontFamily: string | undefined }>;
}

/** 把文档里某个字体族全部换成另一个；返回需要打补丁的节点，不改动原文档。 */
export function planFontReplace(doc: GromaDoc, from: string, to: string | null): FontReplacePlan {
  const ids: string[] = [];
  const patches: Array<{ id: string; fontFamily: string | undefined }> = [];
  const normalizedTo = to?.trim() || undefined;
  for (const node of Object.values(doc.nodes)) {
    if (node.type !== 'text') continue;
    const family = node.fontFamily?.trim() || DEFAULT_FONT_FAMILY;
    if (family !== from) continue;
    if ((node.fontFamily?.trim() || undefined) === normalizedTo) continue;
    ids.push(node.id);
    patches.push({ id: node.id, fontFamily: normalizedTo });
  }
  return { ids, patches };
}

/** 文本节点是否显式使用该字体（默认字体只匹配未指定字体族的节点）。 */
export function usesFont(node: SceneNode, family: string): boolean {
  return node.type === 'text' && (node.fontFamily?.trim() || DEFAULT_FONT_FAMILY) === family;
}

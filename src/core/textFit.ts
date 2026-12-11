import type { SceneNode } from './types';
import { laidOutTextHeight, layoutText } from './textLayout';

let measureCanvas: HTMLCanvasElement | null = null;

function measureContext(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!measureCanvas) measureCanvas = document.createElement('canvas');
  return measureCanvas.getContext('2d');
}

/** 文本的自然宽高：按当前字体、字号、字距与列表前缀测量；无 DOM 时用近似宽度。 */
export function measureTextBox(node: SceneNode): { w: number; h: number } {
  const fontSize = Math.max(1, node.fontSize ?? 24);
  const lineHeight = fontSize * (node.lineHeight ?? 1.3);
  const lines = (node.text ?? '文本').split('\n');
  const ctx = measureContext();
  let width = 0;
  for (const line of lines) {
    const display =
      node.listStyle === 'bullet' ? `•  ${line}` : node.listStyle === 'number' ? `1.  ${line}` : line;
    if (ctx) {
      const family = node.fontFamily ?? '"Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif';
      ctx.font = `${node.italic ? 'italic ' : ''}${node.fontWeight ?? 500} ${fontSize}px ${family}`;
      (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${node.letterSpacing ?? 0}px`;
      width = Math.max(width, ctx.measureText(display).width);
    } else {
      width = Math.max(width, Array.from(display).reduce((sum, char) => sum + (char.charCodeAt(0) > 255 ? fontSize : fontSize * 0.56), 0));
    }
  }
  const height =
    lines.length * lineHeight + Math.max(0, lines.length - 1) * Math.max(0, node.paragraphSpacing ?? 0);
  return { w: Math.max(1, Math.ceil(width + 2)), h: Math.max(1, Math.ceil(height + 2)) };
}

/** 固定宽度下的自动高度：按当前宽度真正折行后再算高，窄框不会被算成一行。 */
export function measureWrappedHeight(node: SceneNode): number {
  // 从“适应宽”切过来时节点还标着 width，layoutText 会当成不折行；这里强制按固定宽度排。
  const wrapped = { ...node, textAutoResize: 'height' as const };
  const layout = layoutText(wrapped);
  return Math.max(1, Math.ceil(laidOutTextHeight(wrapped, layout.lines)));
}

/** 双击文本时把光标放到点到的那一行那一字，而不是整段全选。 */
export function caretIndexAt(node: SceneNode, localX: number, localY: number): number {
  const fontSize = Math.max(1, node.fontSize ?? 24);
  const lineHeight = fontSize * (node.lineHeight ?? 1.3);
  const lines = (node.text ?? '').split('\n');
  const lineIndex = Math.min(lines.length - 1, Math.max(0, Math.floor((localY + 2) / Math.max(1, lineHeight))));
  const line = lines[lineIndex] ?? '';
  const ctx = measureContext();
  const prefix = (count: number) => lines.slice(0, lineIndex).reduce((sum, item) => sum + item.length + 1, 0) + count;
  if (!ctx) {
    const approx = Array.from(line).reduce((sum, char) => sum + (char.charCodeAt(0) > 255 ? fontSize : fontSize * 0.56), 0);
    if (approx <= 0) return prefix(0);
    const count = Math.max(0, Math.min(Array.from(line).length, Math.round((localX / approx) * Array.from(line).length)));
    return prefix(count);
  }
  const family = node.fontFamily ?? '"Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif';
  ctx.font = `${node.italic ? 'italic ' : ''}${node.fontWeight ?? 500} ${fontSize}px ${family}`;
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${node.letterSpacing ?? 0}px`;
  const chars = Array.from(line);
  let width = 0;
  for (let index = 0; index < chars.length; index += 1) {
    const next = width + ctx.measureText(chars[index]).width + (node.letterSpacing ?? 0);
    if (localX < (width + next) / 2) return prefix(index);
    width = next;
  }
  return prefix(chars.length);
}

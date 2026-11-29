import type { SceneNode } from './types';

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

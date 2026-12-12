import type { SceneNode } from './types';

const ELLIPSIS = '…';
/** 行首可悬挂的标点：引号、括号、书名号。 */
/** 行首禁则：这些标点不能出现在新行开头，宁可让上一行多挂一个字。 */
const NO_LINE_START = new Set([
  '，', '。', '、', '；', '：', '！', '？', '）', '】', '》', '」', '』', '〉', '”', '’', '…', '—', '·',
  ',', '.', ';', ':', '!', '?', ')', ']', '}',
]);
const HANGING_HEADS = new Set(['“', '‘', '「', '『', '（', '【', '《', '〈', '(', '[', '{', '"', "'"]);
let measureCanvas: HTMLCanvasElement | null = null;
let measureCtx: CanvasRenderingContext2D | null = null;

/** 小型大写用略小的字号近似；其余情况按原始字号。 */
export function textFontSize(node: SceneNode): number {
  const base = Math.max(1, node.fontSize ?? 24);
  return node.letterCase === 'smallCaps' ? Math.max(1, base * 0.85) : base;
}

/** 上标/下标：缩到 70%，并给出相对基线的纵向偏移（负值向上）。 */
export function textScriptStyle(node: SceneNode): { scale: number; shift: number } {
  if (node.textScript === 'super') return { scale: 0.7, shift: -textFontSize(node) * 0.42 };
  if (node.textScript === 'sub') return { scale: 0.7, shift: textFontSize(node) * 0.2 };
  return { scale: 1, shift: 0 };
}

/** 字母大小写转换，对应 Figma Type settings 的 Letter case。 */
export function applyLetterCase(text: string, letterCase?: SceneNode['letterCase']): string {
  switch (letterCase) {
    case 'upper':
    case 'smallCaps':
      return text.toUpperCase();
    case 'lower':
      return text.toLowerCase();
    case 'capitalize':
      return text.replace(/(^|[\s，。、；：！？,.;:!?])([a-zA-Z\u00c0-\u024f])/g, (_match, head: string, char: string) => head + char.toUpperCase());
    default:
      return text;
  }
}

/** 列表前缀，对应项目符号 / 序号；无列表时为空串。 */
export function listPrefix(node: SceneNode, index: number): string {
  if (node.listStyle === 'bullet') return '•  ';
  if (node.listStyle === 'number') return `${index + 1}.  `;
  return '';
}

function canvasMeasure(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!measureCanvas) measureCanvas = document.createElement('canvas');
  if (!measureCtx) measureCtx = measureCanvas.getContext('2d');
  return measureCtx;
}

function approximate(text: string, fontSize: number, letterSpacing: number): number {
  const units = Array.from(text).reduce((sum, char) => sum + (char.charCodeAt(0) > 255 ? 1 : 0.56), 0);
  return units * fontSize + Math.max(0, Array.from(text).length - 1) * letterSpacing;
}

/** 用当前文本样式测量一行；Canvas 可用时与画布渲染同源。 */
export function textMeasure(node: SceneNode): (text: string) => number {
  const fontSize = textFontSize(node);
  const letterSpacing = node.letterSpacing ?? 0;
  const family = node.fontFamily ?? '"Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif';
  const ctx = canvasMeasure();
  if (ctx && typeof ctx.measureText === 'function') {
    ctx.font = `${node.italic ? 'italic ' : ''}${node.fontWeight ?? 500} ${fontSize}px ${family}`;
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${letterSpacing}px`;
    return (text) => ctx.measureText(text).width;
  }
  return (text) => approximate(text, fontSize, letterSpacing);
}

function isSpace(char: string): boolean {
  return /\s/.test(char);
}

function isWide(char: string): boolean {
  const code = char.charCodeAt(0);
  return (
    (code >= 0x2e80 && code <= 0x9fff) ||
    (code >= 0xac00 && code <= 0xd7af) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xff00 && code <= 0xffef)
  );
}

/** 断行候选：中日韩逐字，拉丁按词并保留尾随空格。 */
function tokens(text: string): string[] {
  const out: string[] = [];
  let word = '';
  for (const char of Array.from(text)) {
    if (isSpace(char) || isWide(char)) {
      if (word) {
        out.push(word);
        word = '';
      }
      out.push(char);
    } else {
      word += char;
    }
  }
  if (word) out.push(word);
  return out;
}

function wrapAt(text: string, maxWidth: number, measure: (text: string) => number, firstWidth = maxWidth): string[] {
  if (text === '') return [''];
  const lines: string[] = [];
  let line = '';
  let width = 0;
  const push = () => {
    lines.push(line.replace(/\s+$/, ''));
    line = '';
    width = 0;
  };
  const limit = () => (lines.length === 0 ? Math.max(1, firstWidth) : maxWidth);
  for (const token of tokens(text)) {
    const tokenWidth = measure(token);
    if (line && width + tokenWidth > limit() + 0.01) {
      // 行首禁则：右引号、句号、逗号等不能落到下一行开头，挂在上一行行尾。
      if (NO_LINE_START.has(token)) {
        line += token;
        width += tokenWidth;
        continue;
      }
      push();
      if (isSpace(token)) continue;
    }
    if (!line && tokenWidth > limit() + 0.01) {
      for (const char of Array.from(token)) {
        const charWidth = measure(char);
        if (line && width + charWidth > limit() + 0.01) push();
        line += char;
        width += charWidth;
      }
      continue;
    }
    line += token;
    width += tokenWidth;
  }
  push();
  return lines;
}

function lineWidths(lines: string[], measure: (text: string) => number): number {
  return lines.reduce((max, line) => Math.max(max, measure(line)), 0);
}

function tokenCount(line: string): number {
  return tokens(line.trim()).filter((token) => !isSpace(token)).length;
}

/** 截断最后一行：优先保留完整字符，再用省略号占位。 */
function withEllipsis(line: string, maxWidth: number, measure: (text: string) => number): string {
  let value = line.replace(/\s+$/, '');
  if (measure(value + ELLIPSIS) <= maxWidth + 0.01) return value + ELLIPSIS;
  while (value.length > 0 && measure(value + ELLIPSIS) > maxWidth + 0.01) value = value.slice(0, -1);
  return value + ELLIPSIS;
}

export interface TextLayoutResult {
  /** 最终要绘制的每行文本，不含列表前缀。 */
  lines: string[];
  /** 是否因 maxLines 截断。 */
  truncated: boolean;
  /** 换行时实际采用的宽度。 */
  width: number;
  /** 每行首行缩进（段落第一行），与 lines 等长。 */
  indents: number[];
  /** 每行是否为所在段落的第一行。 */
  paragraphStarts: boolean[];
  /** 每行是否为所在段落的最后一行。 */
  paragraphEnds: boolean[];
}

/**
 * Figma 文本排版：固定宽/固定高按宽度换行，Auto width 不换行；
 * balance 用同分行数下最窄宽度均衡各行，pretty 避免末行只剩一个词；
 * truncateText 按 maxLines 截断并在最后一行补省略号。
 * 段落首行按 paragraphIndent 收窄可用宽度。
 */
export function layoutText(node: SceneNode, measureOverride?: (text: string) => number): TextLayoutResult {
  const measure = measureOverride ?? textMeasure(node);
  const maxWidth = Math.max(1, node.w);
  const wrap = node.textAutoResize !== 'width' && node.w > 0;
  const indent = Math.max(0, Math.min(node.paragraphIndent ?? 0, maxWidth * 0.6));
  const paragraphs = applyLetterCase(node.text ?? '文本', node.letterCase).split('\n');

  const wrapParagraph = (paragraph: string, width: number) =>
    wrap ? wrapAt(paragraph, width, measure, Math.max(1, width - indent)) : [paragraph];
  const laidOut = paragraphs.map((paragraph) => wrapParagraph(paragraph, maxWidth));
  let groups = laidOut;
  let lines = groups.flat();
  let usedWidth = maxWidth;

  if (wrap && node.wrapStyle === 'balance' && lines.length > 1) {
    const lineCount = lines.length;
    let low = 1;
    let high = maxWidth;
    let best = maxWidth;
    for (let step = 0; step < 18; step += 1) {
      const mid = (low + high) / 2;
      const candidate = paragraphs.map((paragraph) => wrapParagraph(paragraph, mid)).flat();
      if (candidate.length <= lineCount) {
        best = mid;
        high = mid;
      } else {
        low = mid;
      }
    }
    if (best < maxWidth) {
      usedWidth = best;
      groups = paragraphs.map((paragraph) => wrapParagraph(paragraph, best));
      lines = groups.flat();
    }
  }

  if (wrap && node.wrapStyle === 'pretty' && lines.length > 1 && tokenCount(lines[lines.length - 1]) === 1) {
    const previous = lines[lines.length - 2];
    const parts = tokens(previous.replace(/\s+$/, ''));
    if (parts.length > 1) {
      const moved = parts[parts.length - 1];
      const nextPrevious = parts.slice(0, -1).join('').replace(/\s+$/, '');
      const lastLine = lines[lines.length - 1];
      const divider = isWide(moved[0]) || isWide(lastLine[0] ?? '') ? '' : ' ';
      const nextLast = `${moved}${divider}${lastLine}`;
      if (measure(nextLast) <= maxWidth + 0.01) {
        lines[lines.length - 2] = nextPrevious;
        lines[lines.length - 1] = nextLast;
      }
    }
  }

  let truncated = false;
  if (node.truncateText) {
    const limit = Math.max(1, Math.min(100, Math.floor(node.maxLines ?? 1)));
    if (lines.length > limit) {
      truncated = true;
      lines = lines.slice(0, limit);
      lines[limit - 1] = withEllipsis(lines[limit - 1], usedWidth, measure);
    }
  }

  const indents: number[] = [];
  const paragraphStarts: boolean[] = [];
  const paragraphEnds: boolean[] = [];
  let cursor = 0;
  for (const group of groups) {
    for (let index = 0; index < group.length && cursor < lines.length; index += 1) {
      indents.push(index === 0 ? indent : 0);
      paragraphStarts.push(index === 0);
      paragraphEnds.push(index === group.length - 1);
      cursor += 1;
    }
    if (cursor >= lines.length) break;
  }
  return { lines, truncated, width: usedWidth, indents, paragraphStarts, paragraphEnds };
}

/** 垂直裁剪省掉的上下留白总量，按字号比例近似。 */
export function verticalTrimInset(node: SceneNode): number {
  return node.verticalTrim ? textFontSize(node) * 0.24 : 0;
}

/** 换行后的自然高度，用于 Auto height / 适应高。 */
export function laidOutTextHeight(node: SceneNode, lines: string[]): number {
  const lineHeight = Math.max(1, node.fontSize ?? 24) * (node.lineHeight ?? 1.3);
  const listGap = node.listStyle && node.listStyle !== 'none' ? Math.max(0, node.listSpacing ?? 0) : 0;
  return Math.max(
    1,
    lines.length * lineHeight +
      Math.max(0, lines.length - 1) * (Math.max(0, node.paragraphSpacing ?? 0) + listGap) +
      2 -
      verticalTrimInset(node),
  );
}

/** 换行后的最大行宽，用于整块适应宽度。 */
export function laidOutTextWidth(node: SceneNode, lines: string[]): number {
  const indent = Math.max(0, node.paragraphIndent ?? 0);
  return Math.ceil(lineWidths(lines, textMeasure(node)) + 2 + indent);
}

/** 绘制用的一行：前缀、缩进、悬挂偏移与两端对齐标记。 */
export interface RenderLine {
  text: string;
  /** 项目符号 / 序号；无列表时为空串。 */
  prefix: string;
  /** 前缀挂在文本框左侧（悬挂列表）。 */
  prefixOutside: boolean;
  /** 段落首行缩进。 */
  indent: number;
  /** 行首悬挂标点的横向偏移（负值）。 */
  shift: number;
  /** 该行参与两端对齐（非段落末行）。 */
  justify: boolean;
}

/** 把排版结果转成三套渲染器共用的行描述，保证序号、缩进、悬挂一致。 */
export function renderLines(node: SceneNode, layout: TextLayoutResult): RenderLine[] {
  const measure = textMeasure(node);
  let item = 0;
  return layout.lines.map((text, index) => {
    const startsParagraph = layout.paragraphStarts[index] ?? index === 0;
    const prefix = startsParagraph ? listPrefix(node, item) : '';
    if (startsParagraph) item += 1;
    const hanging = Boolean(node.hangingPunctuation) && text.length > 0 && HANGING_HEADS.has(text[0]);
    return {
      text,
      prefix,
      prefixOutside: Boolean(node.hangingLists) && prefix.length > 0,
      indent: layout.indents[index] ?? 0,
      shift: hanging ? -measure(text[0]) : 0,
      justify: (node.align ?? 'left') === 'justify' && !(layout.paragraphEnds[index] ?? false),
    };
  });
}

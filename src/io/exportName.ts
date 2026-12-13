export interface NameContext {
  /** 图层 / 画板 / 区块 / 切片名 */
  name: string;
  /** 所在页面名 */
  page: string;
  /** 导出倍数；SVG/HTML/PDF 固定 1 */
  scale: number;
  /** 小写扩展名 */
  format: string;
  /** 本次导出的序号，从 1 开始 */
  index: number;
}

export const NAME_TOKENS = ['{name}', '{page}', '{scale}', '{format}', '{index}'] as const;

/** 只清掉文件系统一定不接受的字符，中文和空格保留。 */
export function sanitizeFileName(raw: string): string {
  const cleaned = raw
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .slice(0, 120);
  return cleaned || '未命名';
}

/**
 * 文件名模板：支持 {name} {page} {scale} {format} {index}。
 * 模板里一个占位符都没有时，原样当作固定前缀，再拼上图层名，避免所有文件重名。
 */
export function applyNameTemplate(template: string, context: NameContext): string {
  const trimmed = template.trim();
  if (!trimmed) return sanitizeFileName(context.name);
  const hasToken = NAME_TOKENS.some((token) => trimmed.includes(token));
  const source = hasToken ? trimmed : `${trimmed}-{name}`;
  const filled = source
    .replace(/\{name\}/g, context.name)
    .replace(/\{page\}/g, context.page)
    .replace(/\{scale\}/g, String(context.scale))
    .replace(/\{format\}/g, context.format)
    .replace(/\{index\}/g, String(context.index));
  return sanitizeFileName(filled);
}

/** 同一批导出里重名时追加 -2、-3，保证不会互相覆盖。 */
export function uniqueName(name: string, used: Set<string>): string {
  if (!used.has(name)) {
    used.add(name);
    return name;
  }
  let n = 2;
  while (used.has(`${name}-${n}`)) n += 1;
  const next = `${name}-${n}`;
  used.add(next);
  return next;
}

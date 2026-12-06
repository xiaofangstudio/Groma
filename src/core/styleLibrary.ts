import { orderedStyles } from './styles';
import type { GromaDoc, Style } from './types';

export interface ExternalStyle {
  style: Style;
  projectId: string;
  projectName: string;
}

/**
 * 跨工程样式库只搬样式值本身。
 * Style 不引用图层、变量或图片资产，所以可以整条复制；
 * 导入时换新 id，不覆盖当前工程任何已有样式。
 */
export function externalStyles(doc: GromaDoc, projectId: string, projectName: string): ExternalStyle[] {
  return orderedStyles(doc).map((style) => ({ style, projectId, projectName }));
}

/** 同类型里已有同名样式时追加「副本」，避免下拉里出现两个无法区分的名字。 */
export function importedStyleName(doc: GromaDoc, style: Style): string {
  const names = new Set(
    Object.values(doc.styles ?? {})
      .filter((item) => item.kind === style.kind)
      .map((item) => item.name),
  );
  if (!names.has(style.name)) return style.name;
  const base = `${style.name} 副本`;
  if (!names.has(base)) return base;
  for (let index = 2; index < 1000; index += 1) {
    const candidate = `${base} ${index}`;
    if (!names.has(candidate)) return candidate;
  }
  return `${base} ${Date.now().toString(36)}`;
}

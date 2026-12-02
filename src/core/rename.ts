/**
 * 批量改名：模板里的 `{name}` 是原名，`{n}` 升序编号，`{N}` 降序编号。
 * Figma 的 Rename layers 弹窗就是这三类占位符的等价物，模板没有占位符时所有层改同一个名字。
 */
export function buildLayerNames(names: string[], template: string, start = 1): string[] | null {
  const tpl = template.trim();
  if (!tpl) return null;
  const base = Number.isFinite(start) ? Math.round(start) : 1;
  const total = names.length;
  return names.map((old, index) =>
    tpl
      .replace(/\{name\}/gi, old)
      .replace(/\{n\}/g, String(base + index))
      .replace(/\{N\}/g, String(base + total - 1 - index)),
  );
}

/** Figma 弹窗里的 Match（可选）：按正则筛出要改名的图层，非法正则视为不匹配。 */
export function matchLayerName(name: string, pattern: string): boolean {
  const p = pattern.trim();
  if (!p) return true;
  try {
    return new RegExp(p, 'i').test(name);
  } catch {
    return false;
  }
}

/** 批量重命名：模板模式（`#` 递增、`{name}` 原名）与查找替换模式。 */
export type RenameMode = 'template' | 'replace';

export interface RenameOptions {
  mode: RenameMode;
  /** 模板，例如 `按钮 #{n}`；`#` 会换成序号，`{name}` 保留原名。 */
  template: string;
  start: number;
  step: number;
  find: string;
  replace: string;
  useRegex: boolean;
}

export const DEFAULT_RENAME_OPTIONS: RenameOptions = {
  mode: 'template',
  template: '{name} #',
  start: 1,
  step: 1,
  find: '',
  replace: '',
  useRegex: false,
};

/** 模板模式的单层结果；`#` 按连续个数补零，`{n}` 为裸序号，`{name}` 保留原名。 */
export function renameByTemplate(name: string, index: number, template: string, start = 1, step = 1): string {
  const serial = start + index * step;
  const serialText = String(serial);
  const text = template
    .replace(/\{name\}/g, name)
    .replace(/#+/g, (match) => serialText.padStart(match.length, '0'))
    .replace(/\{n\}/g, serialText)
    .trim();
  return text || name;
}

/** 查找替换模式；正则非法时退化为字面量替换，避免把整批名字写坏。 */
export function renameByReplace(name: string, find: string, replace: string, useRegex = false): string {
  if (!find) return name;
  if (!useRegex) return name.split(find).join(replace);
  try {
    return name.replace(new RegExp(find, 'g'), replace);
  } catch {
    return name.split(find).join(replace);
  }
}

/** 计算某一层的目标名字。 */
export function renameOne(name: string, index: number, options: RenameOptions): string {
  return options.mode === 'template'
    ? renameByTemplate(name, index, options.template, options.start, options.step)
    : renameByReplace(name, options.find, options.replace, options.useRegex);
}

/** 整批预览：返回每层 [原名, 新名]，供对话框展示前几条。 */
export function planBatchRename(names: string[], options: RenameOptions): Array<{ from: string; to: string }> {
  return names.map((name, index) => ({ from: name, to: renameOne(name, index, options) }));
}

/** 有重名风险时给提示；完全没变化时返回 null。 */
export function renameWarning(plan: Array<{ from: string; to: string }>): string | null {
  if (plan.length === 0) return '先选中要重命的图层';
  if (plan.every((item) => item.to === item.from)) return '名字没有变化，检查模板或查找内容';
  const duplicates = new Set<string>();
  const seen = new Map<string, number>();
  for (const item of plan) {
    seen.set(item.to, (seen.get(item.to) ?? 0) + 1);
    if ((seen.get(item.to) ?? 0) > 1) duplicates.add(item.to);
  }
  return duplicates.size > 0 ? `有 ${duplicates.size} 个重名，建议模板里加 # 序号` : null;
}

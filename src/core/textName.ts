/** 自动命名规则只管“文本 / 文本 2”这种默认名，用户改过的名字不动。 */
const AUTO_TEXT_NAME = /^文本( \d+)?$/;

/** 文本内容变了以后，用第一行非空文字给还在默认名的图层改名。 */
export function autoTextName(currentName: string, text: string): string | undefined {
  if (!AUTO_TEXT_NAME.test(currentName)) return undefined;
  const firstLine = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (!firstLine) return undefined;
  const next = firstLine.slice(0, 24);
  return next === currentName ? undefined : next;
}

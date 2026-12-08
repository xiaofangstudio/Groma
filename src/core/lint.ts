import type { GromaDoc, SceneNode, Style } from './types';

export type LintKind = 'fill' | 'stroke' | 'font' | 'name';

export interface LintFinding {
  nodeId: string;
  nodeName: string;
  pageId: string;
  pageName: string;
  kind: LintKind;
  message: string;
}

export const LINT_KIND_LABEL: Record<LintKind, string> = {
  fill: '填充',
  stroke: '描边',
  font: '字体',
  name: '命名',
};

const DEFAULT_NAME_PATTERNS = [
  /^(矩形|椭圆|文本|画板|图片|切片|区块|布尔组|框架|分组)\s*\d+$/,
  /^(Rectangle|Ellipse|Text|Frame|Group|Image|Slice|Vector)\s*\d*$/,
];

/** 图层名还是自动生成的默认名，说明没人整理过。 */
export function isDefaultLayerName(name: string): boolean {
  const trimmed = name.trim();
  return DEFAULT_NAME_PATTERNS.some((pattern) => pattern.test(trimmed));
}

/** 工程里是否已经建了某一类样式；没建设计系统时不该拿样式去指责图层。 */
function hasStyleOfKind(styles: Record<string, Style>, kind: Style['kind']): boolean {
  return Object.values(styles).some((style) => style.kind === kind);
}

function paintSignature(node: SceneNode): string {
  return node.fills.map((paint) => (paint.type === 'solid' ? paint.color : paint.type)).join('|');
}

/**
 * 设计自查：找出没挂样式/变量的硬编码填充、描边、字号，以及还在用默认名的图层。
 * 只报告能一键修的问题，避免把正常设计当成错误刷屏。
 */
export function lintDoc(doc: GromaDoc): LintFinding[] {
  const styles = doc.styles ?? {};
  const checkFill = hasStyleOfKind(styles, 'fill');
  const checkStroke = hasStyleOfKind(styles, 'stroke');
  const checkText = hasStyleOfKind(styles, 'text');
  const findings: LintFinding[] = [];

  for (const page of doc.pages) {
    const stack: string[] = [page.rootId];
    while (stack.length > 0) {
      const id = stack.pop() as string;
      const node = doc.nodes[id];
      if (!node) continue;
      stack.push(...node.children);
      if (node.type === 'page') continue;

      const push = (kind: LintKind, message: string) => {
        findings.push({ nodeId: node.id, nodeName: node.name, pageId: page.id, pageName: page.name, kind, message });
      };

      if (isDefaultLayerName(node.name)) {
        push('name', `图层还是默认名「${node.name}」`);
      }
      if (
        checkFill &&
        node.type !== 'slice' &&
        node.fills.length > 0 &&
        !node.styleRefs?.fill &&
        !node.variableBindings?.fill
      ) {
        push('fill', `填充 ${paintSignature(node)} 没有挂样式或变量`);
      }
      const strokeCount = node.strokes?.length ?? 0;
      if (
        checkStroke &&
        strokeCount > 0 &&
        !node.styleRefs?.stroke &&
        !node.variableBindings?.stroke
      ) {
        push('stroke', `描边 ${strokeCount} 条没有挂描边样式`);
      }
      if (
        checkText &&
        node.type === 'text' &&
        node.fontSize !== undefined &&
        !node.styleRefs?.text &&
        !node.variableBindings?.fontSize
      ) {
        push('font', `字号 ${node.fontSize} 没有挂文本样式或字号变量`);
      }
    }
  }

  return findings;
}

/** 按类型汇总条数，给面板写一句摘要。 */
export function lintSummary(findings: LintFinding[]): Record<LintKind, number> {
  const counts: Record<LintKind, number> = { fill: 0, stroke: 0, font: 0, name: 0 };
  for (const finding of findings) counts[finding.kind] += 1;
  return counts;
}

export interface LintFixSuggestion {
  styleId: string;
  styleName: string;
  patch: { styleRefs: Record<string, string> };
}

function solidKey(paints: Array<{ type: string; color?: string; opacity?: number }>): string {
  return paints
    .map((paint) => (paint.type === 'solid' ? `${paint.color}@${paint.opacity ?? 1}` : paint.type))
    .sort()
    .join('|');
}

/**
 * 找到取值完全一致的现成样式，可以一键挂上把自查条目消掉。
 * 只做「值一模一样」的匹配，不猜设计意图；文本样式会连带改行高字重，故不给自动修。
 */
export function lintFixFor(doc: GromaDoc, finding: LintFinding): LintFixSuggestion | null {
  if (finding.kind !== 'fill' && finding.kind !== 'stroke') return null;
  const node = doc.nodes[finding.nodeId];
  if (!node) return null;
  const styles = Object.values(doc.styles ?? {});

  const suggestion = (kind: 'fill' | 'stroke', styleId: string, styleName: string): LintFixSuggestion => ({
    styleId,
    styleName,
    patch: { styleRefs: { ...(node.styleRefs ?? {}), [kind]: styleId } as Record<string, string> },
  });

  if (finding.kind === 'fill') {
    const key = solidKey(node.fills);
    const match = styles.find((style) => style.kind === 'fill' && solidKey(style.fills) === key);
    return match ? suggestion('fill', match.id, match.name) : null;
  }

  const strokes = node.strokes ?? [];
  const strokeKey = strokes.map((stroke) => `${stroke.color}@${stroke.opacity}w${stroke.width}`).sort().join('|');
  const match = styles.find(
    (style) =>
      style.kind === 'stroke' &&
      style.strokes.map((stroke) => `${stroke.color}@${stroke.opacity}w${stroke.width}`).sort().join('|') === strokeKey,
  );
  return match ? suggestion('stroke', match.id, match.name) : null;
}

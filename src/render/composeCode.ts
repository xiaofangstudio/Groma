import type { GromaDoc, Paint, SceneNode } from '../core/types';

function hexColor(hex: string): string | null {
  const raw = hex.replace('#', '').trim();
  if (raw.length !== 6 && raw.length !== 3) return null;
  const full = raw.length === 3 ? raw.split('').map((ch) => ch + ch).join('') : raw;
  const value = Number.parseInt(full, 16);
  if (!Number.isFinite(value)) return null;
  return `Color(0xFF${full.toUpperCase()})`;
}

function composeColor(paint: Paint | { type?: string; color: string; opacity?: number } | undefined): string | null {
  if (!paint || (paint.type !== undefined && paint.type !== 'solid')) return null;
  return hexColor(paint.color);
}

function fontWeight(weight: number | undefined): string {
  if (!weight) return 'FontWeight.Normal';
  const rounded = Math.round(weight / 100) * 100;
  return `FontWeight.W${Math.max(100, Math.min(900, rounded))}`;
}

function componentName(name: string): string {
  const ascii = name.replace(/[^A-Za-z0-9]+/g, ' ').trim();
  const camel = ascii.split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('');
  return camel && /^[A-Za-z]/.test(camel) ? camel : 'Layer';
}

function escapeKotlin(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\$/g, '\\$');
}

function shapeModifier(node: SceneNode): string {
  if (node.type === 'ellipse') return '.clip(CircleShape)';
  const radius = Math.round(node.cornerRadius ?? 0);
  return radius > 0 ? `, shape = RoundedCornerShape(${radius}.dp)` : '';
}

function indent(block: string, depth: number): string {
  const pad = '    '.repeat(depth);
  return block.split('\n').map((line) => (line ? pad + line : line)).join('\n');
}

/** 复制为 Jetpack Compose：Box + Modifier.offset 保留父内相对坐标。 */
export function nodeComposeText(doc: GromaDoc, id: string): { text: string; count: number } | null {
  const root = doc.nodes[id];
  if (!root || root.type === 'page' || root.type === 'slice') return null;
  let count = 0;

  const build = (node: SceneNode, depth: number): string => {
    if (node.visible === false) return '';
    count += 1;
    const w = Math.round(node.w);
    const h = Math.round(node.h);
    const offset = `Modifier.offset(${Math.round(node.x)}.dp, ${Math.round(node.y)}.dp)`;
    if (node.type === 'text') {
      const color = composeColor(node.fills?.[0]);
      const args = [`"${escapeKotlin(node.text ?? '')}"`, `modifier = ${offset}.width(${w}.dp)`];
      args.push(`fontSize = ${Math.round(node.fontSize ?? 16)}.sp`);
      args.push(`fontWeight = ${fontWeight(node.fontWeight)}`);
      if (color) args.push(`color = ${color}`);
      return indent(`Text(\n${args.map((a) => `    ${a}`).join(',\n')}\n)`, depth);
    }
    const fill = composeColor(node.fills?.[0]);
    const opacity = (node.opacity ?? 1) < 1 ? `.alpha(${Math.round((node.opacity ?? 1) * 100) / 100}f)` : '';
    const base = fill ? `Modifier.offset(${Math.round(node.x)}.dp, ${Math.round(node.y)}.dp).size(${w}.dp, ${h}.dp).background(color = ${fill}${shapeModifier(node)})${opacity}` : `${offset}.size(${w}.dp, ${h}.dp)${opacity}`;
    const children = node.children
      .map((childId) => doc.nodes[childId])
      .filter((child): child is SceneNode => Boolean(child))
      .map((child) => build(child, depth + 1))
      .filter(Boolean)
      .join('\n');
    if (!children) return indent(`Box(modifier = ${base})`, depth);
    return indent(`Box(modifier = ${base}) {\n${children}\n}`, depth);
  };

  const body = build(root, 2);
  if (count === 0) return null;
  const name = componentName(root.name);
  const text = `// ${root.name} · Groma 复制为 Jetpack Compose\nimport androidx.compose.foundation.background\nimport androidx.compose.foundation.layout.Box\nimport androidx.compose.foundation.layout.offset\nimport androidx.compose.foundation.layout.size\nimport androidx.compose.foundation.layout.width\nimport androidx.compose.foundation.shape.CircleShape\nimport androidx.compose.foundation.shape.RoundedCornerShape\nimport androidx.compose.material3.Text\nimport androidx.compose.runtime.Composable\nimport androidx.compose.ui.Modifier\nimport androidx.compose.ui.draw.alpha\nimport androidx.compose.ui.draw.clip\nimport androidx.compose.ui.graphics.Color\nimport androidx.compose.ui.text.font.FontWeight\nimport androidx.compose.ui.unit.dp\nimport androidx.compose.ui.unit.sp\n\n@Composable\nfun ${name}Content() {\n    Box {\n${body}\n    }\n}\n`;
  return { text, count };
}

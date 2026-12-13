import type { GromaDoc, Paint, SceneNode } from '../core/types';

function hexRgb(hex: string): { r: number; g: number; b: number } | null {
  const raw = hex.replace('#', '').trim();
  if (raw.length !== 6 && raw.length !== 3) return null;
  const full = raw.length === 3 ? raw.split('').map((ch) => ch + ch).join('') : raw;
  const value = Number.parseInt(full, 16);
  if (!Number.isFinite(value)) return null;
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

function unit(v: number): string {
  const s = (v / 255).toFixed(3);
  return s.replace(/(\.\d\d)0$/, '$1');
}

function swiftColor(paint: Paint | { type?: string; color: string; opacity?: number } | undefined): string | null {
  if (!paint || (paint.type !== undefined && paint.type !== 'solid')) return null;
  const rgb = hexRgb(paint.color);
  if (!rgb) return null;
  const base = `Color(red: ${unit(rgb.r)}, green: ${unit(rgb.g)}, blue: ${unit(rgb.b)})`;
  const alpha = paint.opacity ?? 1;
  if (alpha >= 1) return base;
  const rounded = Math.round(alpha * 100) / 100;
  return `${base}.opacity(${rounded})`;
}

function clampUnit(value: number): string {
  return String(Math.round(Math.max(0, Math.min(1, value)) * 1000) / 1000);
}

function swiftStops(paint: Extract<Paint, { type: 'linear' | 'radial' }>): string | null {
  const sorted = [...paint.stops].sort((a, b) => a.offset - b.offset);
  if (sorted.length === 0) return null;
  const stops = sorted.map((stop) => {
    const color = swiftColor({ type: 'solid', color: stop.color, opacity: stop.opacity }) ?? 'Color.clear';
    return `Gradient.Stop(color: ${color}, location: ${clampUnit(stop.offset)})`;
  });
  return `Gradient(stops: [${stops.join(', ')}])`;
}

/**
 * 填充表达式：纯色直接给 Color，渐变给 LinearGradient / RadialGradient。
 * 渐变坐标按图层宽高归一化成 SwiftUI 的 UnitPoint，和画布上的落点一致。
 */
function swiftFill(paint: Paint | undefined, node: SceneNode): string | null {
  if (!paint) return null;
  if (paint.type === 'solid') return swiftColor(paint);
  if (paint.type === 'linear' || paint.type === 'radial') {
    const gradient = swiftStops(paint);
    if (!gradient) return null;
    const w = Math.max(1, node.w);
    const h = Math.max(1, node.h);
    if (paint.type === 'linear') {
      return `LinearGradient(gradient: ${gradient}, startPoint: UnitPoint(x: ${clampUnit(paint.x1 / w)}, y: ${clampUnit(paint.y1 / h)}), endPoint: UnitPoint(x: ${clampUnit(paint.x2 / w)}, y: ${clampUnit(paint.y2 / h)}))`;
    }
    return `RadialGradient(gradient: ${gradient}, center: UnitPoint(x: ${clampUnit(paint.cx / w)}, y: ${clampUnit(paint.cy / h)}), startRadius: 0, endRadius: ${Math.max(1, Math.round(paint.r))})`;
  }
  return null;
}

function swiftWeight(weight: number | undefined): string {  if (!weight) return 'regular';
  if (weight >= 800) return 'heavy';
  if (weight >= 700) return 'bold';
  if (weight >= 600) return 'semibold';
  if (weight >= 500) return 'medium';
  return 'regular';
}

function swiftAlign(align: string | undefined): string {
  if (align === 'center') return 'center';
  if (align === 'right') return 'trailing';
  return 'leading';
}

function componentName(name: string): string {
  const ascii = name.replace(/[^A-Za-z0-9]+/g, ' ').trim();
  const camel = ascii.split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('');
  return camel && /^[A-Za-z]/.test(camel) ? camel : 'Layer';
}

function escapeSwift(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

function shapeFor(node: SceneNode): string {
  if (node.type === 'ellipse') return 'Circle()';
  const radius = Math.round(node.cornerRadius ?? 0);
  if (radius > 0) return `RoundedRectangle(cornerRadius: ${radius})`;
  return 'Rectangle()';
}

function indent(block: string, depth: number): string {
  const pad = '    '.repeat(depth);
  return block.split('\n').map((line) => (line ? pad + line : line)).join('\n');
}

/**
 * 复制为 SwiftUI：每层生成一个视图后接 `.offset`，容器用 ZStack 承载子层，
 * 坐标沿用 Groma 的父内相对位置。
 */
export function nodeSwiftUiText(doc: GromaDoc, id: string): { text: string; count: number } | null {
  const root = doc.nodes[id];
  if (!root || root.type === 'page' || root.type === 'slice') return null;
  let count = 0;

  const leaf = (node: SceneNode, skipOffset = false): string => {
    const base = shapeFor(node);
    const fill = swiftFill(node.fills?.[0], node);
    const lines: string[] = [fill ? `${base}.fill(${fill})` : `${base}.fill(.clear)`];
    const stroke = node.strokes?.[0];
    const strokeColor = swiftColor(stroke);
    if (stroke && strokeColor) lines.push(`.overlay(${base}.stroke(${strokeColor}, lineWidth: ${Math.max(1, Math.round(stroke.width))}))`);
    if ((node.opacity ?? 1) < 1) lines.push(`.opacity(${Math.round((node.opacity ?? 1) * 100) / 100})`);
    lines.push(`.frame(width: ${Math.round(node.w)}, height: ${Math.round(node.h)})`);
    if (!skipOffset) lines.push(`.offset(x: ${Math.round(node.x)}, y: ${Math.round(node.y)})`);
    return lines.join('\n');
  };

  const textView = (node: SceneNode, skipOffset = false): string => {
    const lines = [`Text("${escapeSwift(node.text ?? '')}")`];
    lines.push(`.font(.system(size: ${Math.round(node.fontSize ?? 16)}, weight: .${swiftWeight(node.fontWeight)}))`);
    const color = swiftColor(node.fills?.[0]);
    if (color) lines.push(`.foregroundColor(${color})`);
    lines.push(`.frame(width: ${Math.round(node.w)}, alignment: .${swiftAlign(node.align)})`);
    if ((node.opacity ?? 1) < 1) lines.push(`.opacity(${Math.round((node.opacity ?? 1) * 100) / 100})`);
    if (!skipOffset) lines.push(`.offset(x: ${Math.round(node.x)}, y: ${Math.round(node.y)})`);
    return lines.join('\n');
  };

  const stackAlignment = (node: SceneNode): string => {
    const align = node.layout?.align ?? 'start';
    if (node.layout?.mode === 'vertical') {
      if (align === 'center') return '.center';
      if (align === 'end') return '.trailing';
      return '.leading';
    }
    if (align === 'center' || align === 'stretch') return '.center';
    if (align === 'end') return '.bottom';
    return '.top';
  };

  const build = (node: SceneNode, depth: number, stacked = false): string => {
    if (node.visible === false) return '';
    count += 1;
    if (node.type === 'text') return indent(textView(node, stacked), depth);
    const layout = node.layout && node.layout.mode !== 'grid' ? node.layout : null;
    const children = node.children
      .map((childId) => doc.nodes[childId])
      .filter((child): child is SceneNode => Boolean(child))
      .map((child) => build(child, depth + 1, Boolean(layout)))
      .filter(Boolean)
      .join('\n');
    const geometry = `.frame(width: ${Math.round(node.w)}, height: ${Math.round(node.h)})\n.offset(x: ${Math.round(node.x)}, y: ${Math.round(node.y)})`;
    if (children) {
      const fill = swiftFill(node.fills?.[0], node);
      const background = fill ? `\n.background(${shapeFor(node)}.fill(${fill}))` : '';
      if (layout) {
        const name = layout.mode === 'vertical' ? 'VStack' : 'HStack';
        const pad = layout.padding ?? { top: 0, right: 0, bottom: 0, left: 0 };
        const padding = `\n.padding(EdgeInsets(top: ${Math.round(pad.top)}, leading: ${Math.round(pad.left)}, bottom: ${Math.round(pad.bottom)}, trailing: ${Math.round(pad.right)}))`;
        return indent(
          `${name}(alignment: ${stackAlignment(node)}, spacing: ${Math.round(layout.gap)}) {\n${children}\n}${background}${padding}\n${geometry}`,
          depth,
        );
      }
      return indent(`ZStack(alignment: .topLeading) {\n${children}\n}${background}\n${geometry}`, depth);
    }
    return indent(leaf(node, stacked), depth);
  };

  const body = build(root, 2);
  if (count === 0) return null;
  const name = componentName(root.name);
  const text = `// ${root.name} · Groma 复制为 SwiftUI\nimport SwiftUI\n\nstruct ${name}View: View {\n    var body: some View {\n${body}\n    }\n}\n`;
  return { text, count };
}

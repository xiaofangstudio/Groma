import type { GromaDoc, Paint, SceneNode } from './types';
import { activeEffects } from './effects';
import { cornerRadiiOf } from './corners';
import { visibleFills } from './fills';

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function hexParts(color: string): { r: number; g: number; b: number } | null {
  const full = /^#([0-9a-f]{6})$/i.exec(color.trim());
  const short = /^#([0-9a-f]{3})$/i.exec(color.trim());
  const hex = full ? full[1] : short ? short[1].split('').map((part) => part + part).join('') : null;
  if (!hex) return null;
  return {
    r: parseInt(hex.slice(0, 2), 16),
    g: parseInt(hex.slice(2, 4), 16),
    b: parseInt(hex.slice(4, 6), 16),
  };
}

function solidPaint(node: SceneNode): Paint | null {
  const fills = visibleFills(node.fills);
  return fills.length > 0 && fills[0].type === 'solid' ? fills[0] : null;
}

function swiftColor(node: SceneNode): string {
  const paint = solidPaint(node);
  const parts = paint?.type === 'solid' ? hexParts(paint.color) : null;
  if (!parts) return 'Color.clear';
  const color = `Color(red: ${round(parts.r / 255)}, green: ${round(parts.g / 255)}, blue: ${round(parts.b / 255)})`;
  const opacity = paint?.type === 'solid' ? paint.opacity : 1;
  return opacity < 1 ? `${color}.opacity(${round(opacity)})` : color;
}

function composeColor(color: string, opacity = 1): string {
  const parts = hexParts(color);
  if (!parts) return 'Color.Transparent';
  const value = `0xFF${[parts.r, parts.g, parts.b].map((part) => part.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
  return opacity < 1 ? `Color(${value}).copy(alpha = ${round(opacity)}f)` : `Color(${value})`;
}

function swiftShape(node: SceneNode): string {
  const radii = cornerRadiiOf(node);
  if (node.type === 'ellipse') return 'Ellipse()';
  if (radii.every((radius) => radius === 0)) return 'Rectangle()';
  if (radii.every((radius) => radius === radii[0])) return `RoundedRectangle(cornerRadius: ${round(radii[0])})`;
  return `UnevenRoundedRectangle(topLeadingRadius: ${round(radii[0])}, bottomLeadingRadius: ${round(radii[3])}, bottomTrailingRadius: ${round(radii[2])}, topTrailingRadius: ${round(radii[1])})`;
}

function composeShape(node: SceneNode): string {
  const radii = cornerRadiiOf(node);
  if (node.type === 'ellipse') return 'CircleShape';
  if (radii.every((radius) => radius === 0)) return 'RectangleShape';
  if (radii.every((radius) => radius === radii[0])) return `RoundedCornerShape(${round(radii[0])}.dp)`;
  return `RoundedCornerShape(topStart = ${round(radii[0])}.dp, topEnd = ${round(radii[1])}.dp, bottomEnd = ${round(radii[2])}.dp, bottomStart = ${round(radii[3])}.dp)`;
}

function escapeSwift(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

function escapeCompose(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

function hasChildren(doc: GromaDoc, node: SceneNode): boolean {
  return node.children.some((id) => {
    const child = doc.nodes[id];
    return Boolean(child && child.type !== 'page' && child.type !== 'slice');
  });
}

/** 生成单图层 SwiftUI 片段；容器会递归展开子层，定位用 offset，父容器自行包 ZStack。 */
export function nodeSwiftUI(doc: GromaDoc, nodeId: string): string {
  const node = doc.nodes[nodeId];
  if (!node || node.type === 'page' || node.type === 'slice') return '';
  const lines: string[] = [];
  lines.push(`// Groma · ${node.name} · ${round(node.w)} × ${round(node.h)}`);
  lines.push('ZStack(alignment: .topLeading) {');
  const indent = '  ';
  const children = hasChildren(doc, node);
  let hasBaseView = false;
  if (node.type === 'text') {
    hasBaseView = true;
    lines.push(`${indent}Text("${escapeSwift(node.text ?? '')}")`);
    const weight = node.fontWeight ?? 400;
    const weightName = weight >= 700 ? '.bold' : weight >= 600 ? '.semibold' : weight >= 500 ? '.medium' : '.regular';
    lines.push(`${indent}  .font(.system(size: ${round(node.fontSize ?? 24)}, weight: ${weightName}))`);
    lines.push(`${indent}  .foregroundStyle(${swiftColor(node)})`);
    lines.push(`${indent}  .multilineTextAlignment(.${node.align === 'center' ? 'center' : node.align === 'right' ? 'trailing' : 'leading'})`);
    lines.push(`${indent}  .frame(width: ${round(node.w)}, height: ${round(node.h)}, alignment: .topLeading)`);
  } else if (node.type === 'image') {
    hasBaseView = true;
    lines.push(`${indent}Image("${escapeSwift(node.assetId ?? 'image')}")`);
    lines.push(`${indent}  .resizable()`);
    lines.push(`${indent}  .scaledToFill()`);
    lines.push(`${indent}  .frame(width: ${round(node.w)}, height: ${round(node.h)})`);
  } else {
    const fills = visibleFills(node.fills);
    if (fills.length > 0) {
      hasBaseView = true;
      lines.push(`${indent}${swiftShape(node)}`);
      lines.push(`${indent}  .fill(${swiftColor(node)})`);
      lines.push(`${indent}  .frame(width: ${round(node.w)}, height: ${round(node.h)})`);
    }
  }
  const stroke = node.strokes?.[0];
  if (stroke && stroke.width > 0) {
    if (!hasBaseView) {
      lines.push(`${indent}Color.clear.frame(width: ${round(node.w)}, height: ${round(node.h)})`);
      hasBaseView = true;
    }
    const shape = node.type === 'text' ? 'Rectangle()' : swiftShape(node);
    const strokeColor = hexParts(stroke.color);
    if (strokeColor) {
      const color = `Color(red: ${round(strokeColor.r / 255)}, green: ${round(strokeColor.g / 255)}, blue: ${round(strokeColor.b / 255)})`;
      lines.push(`${indent}.overlay(${shape}.stroke(${color}.opacity(${round(stroke.opacity)}), lineWidth: ${round(stroke.width)}))`);
    }
  }
  if (children) {
    for (const childId of node.children) {
      const child = doc.nodes[childId];
      if (!child || child.type === 'page' || child.type === 'slice') continue;
      const block = nodeSwiftUI(doc, childId).split('\n');
      lines.push(...block.map((line) => `${indent}${line}`));
    }
  }
  if (children) lines.push(`${indent}.frame(width: ${round(node.w)}, height: ${round(node.h)}, alignment: .topLeading)`);
  if (children && node.clipContent) lines.push(`${indent}.clipped()`);
  const shadow = activeEffects(node).find((effect) => effect.type === 'drop-shadow');
  if (shadow) {
    lines.push(`${indent}.shadow(color: Color.black.opacity(${round(shadow.opacity * 0.35)}), radius: ${round(shadow.blur / 2)}, x: ${round(shadow.x)}, y: ${round(shadow.y)})`);
  }
  if (node.opacity < 1) lines.push(`${indent}.opacity(${round(node.opacity)})`);
  if (node.rotation) lines.push(`${indent}.rotationEffect(.degrees(${round(node.rotation)}))`);
  if (node.flipX || node.flipY) lines.push(`${indent}.scaleEffect(x: ${node.flipX ? -1 : 1}, y: ${node.flipY ? -1 : 1})`);
  lines.push(`${indent}.offset(x: ${round(node.x)}, y: ${round(node.y)})`);
  lines.push('}');
  return lines.join('\n');
}

/** 生成单图层 Jetpack Compose 片段；绝对定位由调用方放进 Box。 */
export function nodeCompose(doc: GromaDoc, nodeId: string): string {
  const node = doc.nodes[nodeId];
  if (!node || node.type === 'page' || node.type === 'slice') return '';
  const lines: string[] = [];
  lines.push(`// Groma · ${node.name} · ${round(node.w)} × ${round(node.h)}`);
  const children = hasChildren(doc, node);
  if (node.type === 'text') {
    lines.push('Box(');
    lines.push(`  modifier = Modifier.offset(x = ${round(node.x)}.dp, y = ${round(node.y)}.dp).size(${round(node.w)}.dp, ${round(node.h)}.dp)`);
    lines.push(') {');
    lines.push('  Text(');
    lines.push(`    text = "${escapeCompose(node.text ?? '')}",`);
    lines.push(`    color = ${composeNodeColor(node)},`);
    lines.push(`    fontSize = ${round(node.fontSize ?? 24)}.sp,`);
    const weight = node.fontWeight ?? 400;
    const weightName = weight >= 700 ? 'Bold' : weight >= 600 ? 'SemiBold' : weight >= 500 ? 'Medium' : 'Normal';
    lines.push(`    fontWeight = FontWeight.${weightName}`);
    lines.push('  )');
    lines.push('}');
  } else {
    lines.push('Box(');
    lines.push('  modifier = Modifier');
    lines.push(`    .offset(x = ${round(node.x)}.dp, y = ${round(node.y)}.dp)`);
    lines.push(`    .size(${round(node.w)}.dp, ${round(node.h)}.dp)`);
    const shape = composeShape(node);
    if (shape !== 'RectangleShape') lines.push(`    .clip(${shape})`);
    if (solidPaint(node)) lines.push(`    .background(${composeNodeColor(node)})`);
    const stroke = node.strokes?.[0];
    if (stroke && stroke.width > 0) {
      lines.push(`    .border(${round(stroke.width)}.dp, ${composeColor(stroke.color, stroke.opacity)}, ${shape})`);
    }
    if (node.opacity < 1) lines.push(`    .alpha(${round(node.opacity)}f)`);
    if (!children) {
      lines.push(')');
    } else {
      lines.push(') {');
      for (const childId of node.children) {
        const child = doc.nodes[childId];
        if (!child || child.type === 'page' || child.type === 'slice') continue;
        const block = nodeCompose(doc, childId).split('\n');
        lines.push(...block.map((line) => `  ${line}`));
      }
      lines.push('}');
    }
  }
  return lines.join('\n');
}

function composeNodeColor(node: SceneNode): string {
  const paint = solidPaint(node);
  if (!paint || paint.type !== 'solid') return 'Color.Transparent';
  return composeColor(paint.color, paint.opacity);
}


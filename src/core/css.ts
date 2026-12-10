import type { GromaDoc, Paint, SceneNode, Stroke } from './types';
import { activeEffects, effectSpread } from './effects';
import { cornerRadiiOf, cornerSmoothingOf, smoothedCornerPathData } from './corners';
import { visibleFills } from './fills';
import { rotationPivot } from './geometry';
import { patternCssBackground } from './pattern';
import { isPartialStroke } from './strokeSides';

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function rgba(color: string, opacity: number): string {
  const full = /^#([0-9a-f]{6})$/i.exec(color.trim());
  const short = /^#([0-9a-f]{3})$/i.exec(color.trim());
  const hex = full ? full[1] : short ? short[1].split('').map((part) => part + part).join('') : null;
  if (!hex) return color;
  const alpha = Math.max(0, Math.min(1, opacity));
  return `rgba(${parseInt(hex.slice(0, 2), 16)}, ${parseInt(hex.slice(2, 4), 16)}, ${parseInt(hex.slice(4, 6), 16)}, ${round(alpha)})`;
}

function paintValue(paint: Paint, stacked: boolean): string {
  if (paint.type === 'solid') {
    const color = rgba(paint.color, paint.opacity);
    return stacked ? `linear-gradient(${color}, ${color})` : color;
  }
  if (paint.type === 'pattern') {
    return patternCssBackground(paint).backgroundImage;
  }
  const stops = paint.stops
    .map((stop) => `${rgba(stop.color, stop.opacity * paint.opacity)} ${round(stop.offset * 100)}%`)
    .join(', ');
  if (paint.type === 'linear') {
    const angle = ((Math.atan2(paint.y2 - paint.y1, paint.x2 - paint.x1) * 180) / Math.PI + 90 + 360) % 360;
    return `linear-gradient(${round(angle)}deg, ${stops})`;
  }
  return `radial-gradient(circle ${round(paint.r)}px at ${round(paint.cx)}px ${round(paint.cy)}px, ${stops})`;
}

function strokeValue(stroke: Stroke): string {
  return `${round(stroke.width)}px ${stroke.dash.length > 0 ? 'dashed' : 'solid'} ${rgba(stroke.color, stroke.opacity)}`;
}

function classNameFor(node: SceneNode): string {
  const slug = node.name
    .trim()
    .replace(/[^\w\u4e00-\u9fa5-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return `.${slug || 'layer'}`;
}

function cssBlock(doc: GromaDoc, nodeId: string, className: string, isRoot: boolean): string {
  const node = doc.nodes[nodeId];
  if (!node || node.type === 'page' || node.type === 'slice') return '';
  const lines: string[] = [];
  lines.push(`position: ${isRoot ? 'relative' : 'absolute'};`);
  if (!isRoot) {
    lines.push(`left: ${round(node.x)}px;`);
    lines.push(`top: ${round(node.y)}px;`);
  }
  lines.push(`width: ${round(node.w)}px;`);
  lines.push(`height: ${round(node.h)}px;`);
  lines.push('box-sizing: border-box;');
  if (node.opacity < 1) lines.push(`opacity: ${round(node.opacity)};`);
  if (node.rotation || node.flipX || node.flipY) {
    const parts = [node.rotation ? `rotate(${round(node.rotation)}deg)` : '', node.flipX ? 'scaleX(-1)' : '', node.flipY ? 'scaleY(-1)' : ''].filter(Boolean);
    const pivot = rotationPivot(node);
    lines.push(`transform: ${parts.join(' ')};`);
    lines.push(`transform-origin: ${round(pivot.x * 100)}% ${round(pivot.y * 100)}%;`);
  }
  if (node.visible === false) lines.push('display: none;');
  if (node.clipContent) lines.push('overflow: hidden;');
  const radii = cornerRadiiOf(node);
  if (radii.some((radius) => radius > 0)) lines.push(`border-radius: ${radii.map(round).join('px ')}px;`);
  const smoothing = cornerSmoothingOf(node);
  if (smoothing > 0 && radii.some((radius) => radius > 0) && (!node.children.length || node.clipContent)) {
    const path = smoothedCornerPathData(0, 0, node.w, node.h, radii, smoothing);
    lines.push(`clip-path: path('${path}');`);
  }
  if (node.type === 'ellipse') lines.push('border-radius: 50%;');
  const fills = visibleFills(node.fills);
  if (!node.imageFill && fills.length === 1 && fills[0].type === 'solid') {
    lines.push(`background-color: ${rgba(fills[0].color, fills[0].opacity)};`);
  } else if (!node.imageFill && fills.length > 0) {
    lines.push(`background-image: ${fills.map((paint) => paintValue(paint, fills.length > 1)).join(', ')};`);
    const top = fills[0];
    if (fills.length === 1 && top.type === 'pattern') {
      lines.push(`background-size: ${patternCssBackground(top).backgroundSize};`);
      lines.push('background-repeat: repeat;');
    }
  }
  const strokeStack = (node.strokes ?? []).filter(
    (item) => item.visible !== false && item.width > 0 && item.opacity > 0,
  );
  const ringShadows = strokeStack.length > 1 && !strokeStack.some((item) => isPartialStroke(item))
    ? strokeStack.flatMap((item) => {
        const color = rgba(item.color, item.opacity);
        if (item.align === 'inside') return [`inset 0 0 0 ${round(item.width)}px ${color}`];
        if (item.align === 'outside') return [`0 0 0 ${round(item.width)}px ${color}`];
        const half = item.width / 2;
        return [`0 0 0 ${round(half)}px ${color}`, `inset 0 0 0 ${round(half)}px ${color}`];
      })
    : [];
  const stroke = strokeStack[0];
  if (stroke && ringShadows.length === 0) lines.push(`border: ${strokeValue(stroke)};`);
  const shadows = activeEffects(node).filter(
    (effect) => effect.type === 'drop-shadow' || effect.type === 'inner-shadow',
  );
  const shadowParts = [
    ...ringShadows,
    ...shadows.map((effect) => {
      const spread = effectSpread(effect);
      const spreadPart = spread === 0 ? '' : ` ${round(spread)}px`;
      return `${effect.type === 'inner-shadow' ? 'inset ' : ''}${round(effect.x)}px ${round(effect.y)}px ${round(effect.blur)}px${spreadPart} ${rgba(effect.color, effect.opacity)}`;
    }),
  ];
  if (shadowParts.length > 0) lines.push(`box-shadow: ${shadowParts.join(', ')};`);
  const blurs = activeEffects(node).filter((effect) => effect.type === 'layer-blur');
  if (blurs.length > 0) lines.push(`filter: blur(${blurs.map((effect) => `${round(effect.blur)}px`).join(' ')});`);
  const backdrop = activeEffects(node).find((effect) => effect.type === 'background-blur');
  if (backdrop) lines.push(`backdrop-filter: blur(${round(backdrop.blur)}px);`);
  if (node.type === 'text') {
    const fs = node.fontSize ?? 24;
    lines.push(`font-family: ${node.fontFamily ?? 'sans-serif'};`);
    lines.push(`font-size: ${round(fs)}px;`);
    lines.push(`font-weight: ${node.fontWeight ?? 500};`);
    lines.push(`line-height: ${round(node.lineHeight ?? 1.3)};`);
    if ((node.letterSpacing ?? 0) !== 0) lines.push(`letter-spacing: ${round(node.letterSpacing ?? 0)}px;`);
    lines.push(`text-align: ${node.align ?? 'left'};`);
    if (node.italic) lines.push('font-style: italic;');
    const top = fills[0];
    if (top && top.type === 'solid') lines.push(`color: ${rgba(top.color, top.opacity)};`);
    lines.push('white-space: pre-wrap;');
  }
  return `${className} {\n${lines.map((line) => `  ${line}`).join('\n')}\n}\n`;
}

/** 生成可直接粘贴的 CSS；容器递归展开子层，子层类名带节点 id 尾巴避免同名冲突。 */
export function nodeCss(doc: GromaDoc, nodeId: string): string {
  const root = doc.nodes[nodeId];
  if (!root || root.type === 'page' || root.type === 'slice') return '';
  const out: string[] = [];
  const walk = (id: string, className: string, isRoot: boolean) => {
    const node = doc.nodes[id];
    if (!node || node.type === 'page' || node.type === 'slice') return;
    out.push(cssBlock(doc, id, className, isRoot));
    for (const childId of node.children) {
      const child = doc.nodes[childId];
      if (!child || child.type === 'page' || child.type === 'slice') continue;
      const base = classNameFor(child).slice(1);
      const tail = child.id.replace(/[^a-zA-Z0-9_-]+/g, '').slice(-16);
      walk(childId, `.${base}-${tail}`, false);
    }
  };
  walk(root.id, classNameFor(root), !root.parentId || doc.nodes[root.parentId]?.type === 'page');
  return out.join('\n');
}

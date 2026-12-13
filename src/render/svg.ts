import type { Effect, GromaDoc, Paint, SceneNode, Stroke } from '../core/types';
import { fillStack } from '../core/fills';
import { patternGeometry } from '../core/pattern';
import { absoluteRect, rotationPivot } from '../core/geometry';
import { nodePathContours, penPathData, roundedBooleanContourPathData, roundedContourPathData } from '../core/pen';
import { contourPolyline } from '../core/pathText';
import { arrowPathData, strokeArrowPoints } from '../core/strokeArrows';
import { variableStrokePathData, outlineStrokePathData } from '../core/strokeProfile';
import { nodeStrokeContours } from '../core/strokeOutline';
import { booleanRectShape, nodeWorldRings } from '../core/boolean';
import { maskIndexForParent, maskRenderType } from '../core/mask';
import { imageCropOf, isFullImageCrop } from '../core/image';
import { imageFillBox } from '../core/imageFill';
import { activeEffects, effectSpread } from '../core/effects';
import { getAssetDataUrl } from '../io/images';
import { hasImageAdjust, imageAdjustOf, imageAdjustTableValues } from '../core/imageAdjust';
import { childStackIndices } from '../core/autoLayout';
import { ellipseArcOf, ellipseArcPath } from '../core/ellipseArc';
import { cornerPathData, cornerRadiiOf, cornerSmoothingOf, smoothedCornerPathData, squircleRectCommands, type CornerRadii } from '../core/corners';
import { alignedEllipseBox, alignedStrokeBox, strokeAlignOf } from '../core/strokeGeometry';
import { canHaveStrokeSides, isPartialStroke, STROKE_SIDES, strokeSideInset, strokeSidesOf, strokeSideSegments, strokeSideWidth } from '../core/strokeSides';
import { layoutText, renderLines, textFontSize, textMeasure, textScriptStyle, verticalTrimInset } from '../core/textLayout';

export interface SvgExport {
  svg: string;
  width: number;
  height: number;
  scale: number;
}

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function n(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function fillOf(node: SceneNode): Paint | null {
  const paint = fillStack(node.fills).at(-1);
  if (!paint) return null;
  return paint;
}

interface Defs {
  items: string[];
  seq: number;
}

function stopsSvg(paint: Extract<Paint, { type: 'linear' | 'radial' }>): string {
  return paint.stops
    .map(
      (stop) =>
        `<stop offset="${n(stop.offset)}" stop-color="${esc(stop.color)}"${
          stop.opacity < 1 ? ` stop-opacity="${n(stop.opacity)}"` : ''
        } />`,
    )
    .join('');
}

function patternBodySvg(paint: Extract<Paint, { type: 'pattern' }>, period: number, gap: number): string {
  const fg = esc(paint.color);
  switch (paint.patternKind) {
    case 'dots': {
      const radius = Math.max(0.5, gap / 2);
      const half = period / 2;
      return [
        `<circle cx="${n(half)}" cy="${n(half)}" r="${n(radius)}" fill="${fg}" />`,
        `<circle cx="0" cy="0" r="${n(radius)}" fill="${fg}" />`,
        `<circle cx="${n(period)}" cy="0" r="${n(radius)}" fill="${fg}" />`,
        `<circle cx="0" cy="${n(period)}" r="${n(radius)}" fill="${fg}" />`,
        `<circle cx="${n(period)}" cy="${n(period)}" r="${n(radius)}" fill="${fg}" />`,
      ].join('');
    }
    case 'grid':
      return `<rect x="0" y="0" width="${n(period)}" height="${n(gap)}" fill="${fg}" /><rect x="0" y="0" width="${n(gap)}" height="${n(period)}" fill="${fg}" />`;
    case 'checks': {
      const half = period / 2;
      return `<rect x="0" y="0" width="${n(half)}" height="${n(half)}" fill="${fg}" /><rect x="${n(half)}" y="${n(half)}" width="${n(half)}" height="${n(half)}" fill="${fg}" />`;
    }
    case 'diagonal':
      return `<g stroke="${fg}" stroke-width="${n(Math.max(1, gap))}"><line x1="0" y1="${n(period)}" x2="${n(period)}" y2="0" /><line x1="${n(-period)}" y1="${n(period * 2)}" x2="0" y2="${n(period)}" /><line x1="${n(period)}" y1="0" x2="${n(period * 2)}" y2="${n(-period)}" /></g>`;
    default:
      return `<rect x="0" y="0" width="${n(gap)}" height="${n(period)}" fill="${fg}" />`;
  }
}

function paintAttrs(paint: Paint, defs: Defs): string {
  if (paint.type === 'pattern') {
    const { period, gap, angle } = patternGeometry(paint);
    defs.seq += 1;
    const id = `groma-pattern-${defs.seq}`;
    const rotate = angle ? ` patternTransform="rotate(${n(angle)})"` : '';
    defs.items.push(
      `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${n(period)}" height="${n(period)}"${rotate}><rect width="${n(period)}" height="${n(period)}" fill="${esc(paint.background || '#FFFFFF')}" />${patternBodySvg(paint, period, gap)}</pattern>`,
    );
    return `fill="url(#${id})" fill-opacity="${n(paint.opacity)}"`;
  }
  if (paint.type === 'linear') {
    defs.seq += 1;
    const id = `groma-grad-${defs.seq}`;
    defs.items.push(
      `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n(paint.x1)}" y1="${n(paint.y1)}" x2="${n(paint.x2)}" y2="${n(paint.y2)}">${stopsSvg(paint)}</linearGradient>`,
    );
    return `fill="url(#${id})" fill-opacity="${n(paint.opacity)}"`;
  }
  if (paint.type === 'radial') {
    defs.seq += 1;
    const id = `groma-grad-${defs.seq}`;
    defs.items.push(
      `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${n(paint.cx)}" cy="${n(paint.cy)}" r="${n(paint.r)}">${stopsSvg(paint)}</radialGradient>`,
    );
    return `fill="url(#${id})" fill-opacity="${n(paint.opacity)}"`;
  }
  return `fill="${esc(paint.color)}" fill-opacity="${n(paint.opacity)}"`;
}

/** 按底层到顶层重复同一形状；有描边时最后单独补一层透明填充形状，避免描边被上层填充盖住。 */
function paintStack(
  node: SceneNode,
  defs: Defs,
  wrap: (attrs: string) => string,
  withStroke = true,
): string {
  const body = fillStack(node.fills)
    .map((paint) => wrap(paintAttrs(paint, defs)))
    .join('');
  return body + (withStroke ? strokeStackMarkup(node, wrap) : '');
}

function visibleStrokes(node: SceneNode): Stroke[] {
  return (node.strokes ?? []).filter((stroke) => stroke.visible !== false && stroke.width > 0 && stroke.opacity > 0);
}

/** 数组顶层在 0；SVG 也从底层往顶层输出，保证和画布一致。 */
function strokeStackMarkup(node: SceneNode, wrap: (attrs: string) => string): string {
  return visibleStrokes(node)
    .slice()
    .reverse()
    .map((stroke) => wrap(`fill="none"${strokeAttrs(stroke)}`))
    .join('');
}

function strokeAttrs(stroke: Stroke): string {
  if (stroke.width <= 0 || stroke.opacity <= 0) return '';
  const dash = stroke.dash.length > 0 ? ` stroke-dasharray="${stroke.dash.map(n).join(' ')}"` : '';
  const dashOffset =
    stroke.dash.length > 0 && stroke.dashOffset ? ` stroke-dashoffset="${n(stroke.dashOffset)}"` : '';
  return ` stroke="${esc(stroke.color)}" stroke-opacity="${n(stroke.opacity)}" stroke-width="${n(stroke.width)}" stroke-linecap="${stroke.cap}" stroke-linejoin="${stroke.join}"${dash}${dashOffset}`;
}

/** 路径多描边：每条描边各自输出闭合/开放轮廓；可变宽度用填充轮廓；端点箭头跟着对应描边颜色。 */
function pathStrokeStackMarkup(
  node: SceneNode,
  contours: ReturnType<typeof nodePathContours>,
  closedData: string,
  openData: string,
  transform: string,
): string {
  const strokes = visibleStrokes(node).slice().reverse();
  const topStroke = visibleStrokes(node)[0];
  const pieces: string[] = [];
  if (strokes.length === 0) {
    return openData ? `<path d="${esc(openData)}" transform="${transform}" fill="none" />` : '';
  }
  for (const stroke of strokes) {
    const profile = contours.length > 0 ? variableStrokePathData(contours, stroke) : null;
    if (profile) {
      pieces.push(
        `<path d="${esc(profile)}" transform="${transform}" fill="${esc(stroke.color)}" fill-opacity="${n(stroke.opacity)}" />`,
      );
    } else {
      if (closedData) {
        pieces.push(`<path d="${esc(closedData)}" transform="${transform}" fill="none"${strokeAttrs(stroke)} />`);
      }
      if (openData) {
        pieces.push(`<path d="${esc(openData)}" transform="${transform}" fill="none"${strokeAttrs(stroke)} />`);
      }
    }
    if (stroke.startArrow || stroke.endArrow) {
      const routes = contours.length > 0
        ? contours.filter((contour) => !contour.closed && contour.anchors.length >= 2)
        : node.pathAnchors && node.pathAnchors.length >= 2
          ? [{ anchors: node.pathAnchors, closed: false }]
          : [];
      for (const route of routes) {
        for (const where of ['start', 'end'] as const) {
          if (!(where === 'start' ? stroke.startArrow : stroke.endArrow)) continue;
          const points = strokeArrowPoints(route.anchors, where, stroke.width);
          if (!points) continue;
          pieces.push(
            `<path d="${arrowPathData(points)}" transform="${transform}" fill="${esc(stroke.color)}" fill-opacity="${n(stroke.opacity)}" />`,
          );
        }
      }
    }
  }
  if (topStroke && node.shapeKind === 'arrow' && node.arrowHeadData) {
    pieces.push(
      `<path d="${esc(node.arrowHeadData)}" transform="${transform}" fill="${esc(topStroke.color)}" fill-opacity="${n(topStroke.opacity)}" />`,
    );
  }
  return pieces.join('');
}

/** 路径文字导出为真实 SVG textPath；字形由浏览器沿路径排布，和画布共享同一条 d。 */
function pathTextMarkup(node: SceneNode, defs: Defs, transform: string): string {
  if (!node.pathText) return '';
  const contours = nodePathContours(node);
  if (contours.length === 0) return '';
  let best = contours[0];
  let bestLength = 0;
  for (const contour of contours) {
    const route = contourPolyline(contour);
    if (route.total > bestLength) {
      bestLength = route.total;
      best = contour;
    }
  }
  if (bestLength <= 0) return '';
  const data = penPathData(best.anchors, best.closed);
  if (!data) return '';
  defs.seq += 1;
  const id = `groma-path-text-${defs.seq}`;
  defs.items.push(`<path id="${id}" d="${esc(data)}" />`);
  const fill = fillOf(node);
  const fillAttrs = fill ? paintAttrs(fill, defs) : `fill="${esc(visibleStrokes(node)[0]?.color ?? '#E7DFCC')}"`;
  const fontSize = Math.max(1, node.pathTextFontSize ?? 32);
  const align = node.pathTextAlign ?? 'start';
  const offset = node.pathTextOffset ?? 0;
  const start =
    align === 'center' ? bestLength / 2 + offset : align === 'end' ? bestLength + offset : offset;
  const anchor = align === 'center' ? 'middle' : align === 'end' ? 'end' : 'start';
  const side = node.pathTextSide === 'right' ? 1 : -1;
  const dy = side * fontSize * 0.56;
  const family = node.fontFamily ?? '"Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif';
  const spacing = node.pathTextSpacing ? ` letter-spacing="${n(node.pathTextSpacing)}"` : '';
  return `<text transform="${transform}" ${fillAttrs} font-family="${esc(family)}" font-size="${n(fontSize)}" font-weight="${n(node.fontWeight ?? 500)}"${node.italic ? ' font-style="italic"' : ''}${spacing}><textPath href="#${id}" startOffset="${n(Math.min(bestLength, Math.max(0, start)))}" text-anchor="${anchor}" dy="${n(dy)}">${esc(node.pathText)}</textPath></text>`;
}

function rectAttrs(x: number, y: number, w: number, h: number, radius: number): string {
  return `x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"${radius > 0 ? ` rx="${n(radius)}"` : ''}`;
}

/** 四角一致时保留 rect 快路径；四角不同则输出 path，PNG/SVG 与画布同形。 */
function rectMarkup(node: SceneNode, x: number, y: number, w: number, h: number, attrs = ''): string {
  const radii = cornerRadiiOf(node);
  const smoothing = cornerSmoothingOf(node);
  if (smoothing > 0 && radii.some((radius) => radius > 0)) {
    return `<path d="${smoothedCornerPathData(x, y, w, h, radii, smoothing, n)}"${attrs ? ` ${attrs}` : ''} />`;
  }
  const uniform = radii.every((radius) => Math.abs(radius - radii[0]) < 1e-6);
  if (uniform) return `<rect ${rectAttrs(x, y, w, h, radii[0])}${attrs ? ` ${attrs}` : ''} />`;
  return `<path d="${cornerPathData(x, y, w, h, radii, n)}"${attrs ? ` ${attrs}` : ''} />`;
}

function radiiMarkup(x: number, y: number, w: number, h: number, radii: CornerRadii, attrs: string, smoothing = 0): string {
  const d = smoothing > 0 ? smoothedCornerPathData(x, y, w, h, radii, smoothing, n) : cornerPathData(x, y, w, h, radii, n);
  return `<path d="${d}"${attrs ? ` ${attrs}` : ''} />`;
}

/** 非居中描边单独输出一层；SVG 没有 stroke-align，按整体轮廓内缩/外扩。 */
function alignedRectStroke(node: SceneNode, x: number, y: number, w: number, h: number, stroke: Stroke): string {  if (stroke.width <= 0 || stroke.opacity <= 0 || strokeAlignOf(stroke) === 'center') return '';
  const box = alignedStrokeBox(node, x, y, w, h, 1, stroke);
  return radiiMarkup(box.x, box.y, box.w, box.h, box.radii, `fill="none"${strokeAttrs(stroke)}`, cornerSmoothingOf(node));
}

/**
 * 可变宽度描边：SVG 的 stroke-width 只有单一厚度，导出会退化成等宽。
 * 有 widthProfile 时改输出真正的填充轮廓，和画布看到的一致。
 */
function profiledStrokeMarkup(node: SceneNode, x: number, y: number, stroke: Stroke): string {
  if (!stroke.widthProfile || stroke.widthProfile.length < 2) return '';
  if (strokeAlignOf(stroke) !== 'center') return '';
  const contours = nodeStrokeContours(node);
  if (!contours) return '';
  const pathData = outlineStrokePathData(contours, stroke);
  if (!pathData) return '';
  return `<path d="${esc(pathData)}" transform="translate(${n(x)} ${n(y)})" fill="${esc(stroke.color)}" fill-opacity="${n(stroke.opacity)}" fill-rule="evenodd" />`;
}

/** SVG 没有多圈 stroke-align，逐条描边各自输出一层轮廓。 */
function rectStrokeStackMarkup(node: SceneNode, x: number, y: number, w: number, h: number): string {
  return visibleStrokes(node)
    .slice()
    .reverse()
    .map((stroke) => {
      const profiled = profiledStrokeMarkup(node, x, y, stroke);
      if (profiled) return profiled;
      if (canHaveStrokeSides(node.type) && isPartialStroke(stroke)) {
        return partialStrokeMarkup(node, x, y, w, h, stroke);
      }
      const aligned = alignedRectStroke(node, x, y, w, h, stroke);
      return aligned || rectMarkup(node, x, y, w, h, `fill="none"${strokeAttrs(stroke)}`);
    })
    .join('');
}

function ellipseTag(node: SceneNode, cx: number, cy: number, rx: number, ry: number, attrs = ''): string {
  const arc = ellipseArcOf(node);
  const path = ellipseArcPath(cx, cy, rx, ry, arc);
  if (path) return `<path d="${path}" ${attrs} />`;
  return `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}" ${attrs} />`;
}

function alignedEllipseStroke(node: SceneNode, x: number, y: number, w: number, h: number, stroke: Stroke): string {
  if (stroke.width <= 0 || stroke.opacity <= 0 || strokeAlignOf(stroke) === 'center') return '';
  const box = alignedEllipseBox(w, h, 1, stroke);
  return ellipseTag(node, x + w / 2, y + h / 2, box.w / 2, box.h / 2, `fill="none"${strokeAttrs(stroke)}`);
}

function ellipseStrokeStackMarkup(node: SceneNode, x: number, y: number, w: number, h: number): string {
  return visibleStrokes(node)
    .slice()
    .reverse()
    .map((stroke) => {
      const profiled = profiledStrokeMarkup(node, x, y, stroke);
      if (profiled) return profiled;
      const aligned = alignedEllipseStroke(node, x, y, w, h, stroke);
      return aligned || ellipseTag(node, x + w / 2, y + h / 2, w / 2, h / 2, `fill="none"${strokeAttrs(stroke)}`);
    })
    .join('');
}

function smoothedSideMarkup(
  node: SceneNode,
  x: number,
  y: number,
  w: number,
  h: number,
  smoothing: number,
  stroke: Stroke,
): Record<string, [number, number, number, number]> {
  const box = alignedStrokeBox(node, x, y, w, h, 1, stroke);
  const commands = squircleRectCommands(box.x, box.y, box.w, box.h, box.radii, smoothing);
  let last: { x: number; y: number } | null = null;
  const out: Record<string, [number, number, number, number]> = {};
  for (const command of commands) {
    if (command.type === 'M') {
      last = { x: command.x, y: command.y };
    } else if (command.type === 'L' && last) {
      const midX: number = (last.x + command.x) / 2;
      const midY: number = (last.y + command.y) / 2;
      const side = Math.abs(last.y - command.y) < 1e-6
        ? (midY <= box.y + 1 ? 'top' : 'bottom')
        : (midX <= box.x + 1 ? 'left' : 'right');
      out[side] = [last.x, last.y, command.x, command.y];
      last = { x: command.x, y: command.y };
    } else if (command.type === 'C') {
      last = { x: command.x, y: command.y };
    }
  }
  return out;
}

/** 单边描边：按边输出 line，和整圈描边共用颜色/虚线/端点，每边可单独覆盖线宽。 */
function partialStrokeMarkup(node: SceneNode, x: number, y: number, w: number, h: number, stroke: Stroke): string {
  if (!canHaveStrokeSides(node.type) || !isPartialStroke(stroke)) return '';
  const sides = strokeSidesOf(stroke);
  const baseAttrs = strokeAttrs(stroke);
  const lines: string[] = [];
  const smoothing = cornerSmoothingOf(node);
  const smoothed = smoothing > 0 ? smoothedSideMarkup(node, x, y, w, h, smoothing, stroke) : {};
  for (const side of STROKE_SIDES) {
    if (!sides[side]) continue;
    const width = strokeSideWidth(stroke, side);
    if (width <= 0) continue;
    const attrs = baseAttrs.replace(/stroke-width="[^"]*"/, `stroke-width="${n(width)}"`);
    const segment = smoothed[side];
    if (segment) {
      lines.push(`<line x1="${n(segment[0])}" y1="${n(segment[1])}" x2="${n(segment[2])}" y2="${n(segment[3])}"${attrs} />`);
      continue;
    }
    const inset = strokeSideInset(stroke, width);
    for (const [x1, y1, x2, y2] of strokeSideSegments(x, y, w, h, { top: false, right: false, bottom: false, left: false, [side]: true }, inset)) {
      lines.push(`<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}"${attrs} />`);
    }
  }
  return lines.join('');
}

/** 图片调整输出成 SVG filter（逐通道 table + 饱和度矩阵）。 */
function imageAdjustFilterId(node: SceneNode, defs: Defs): string | null {
  if (!hasImageAdjust(node.imageAdjust)) return null;
  const adjust = imageAdjustOf(node.imageAdjust);
  defs.seq += 1;
  const id = `groma-image-adjust-${defs.seq}`;
  const table = (channel: 0 | 1 | 2) => imageAdjustTableValues(adjust, channel);
  defs.items.push(
    `<filter id="${id}" color-interpolation-filters="sRGB"><feComponentTransfer><feFuncR type="table" tableValues="${table(0)}" /><feFuncG type="table" tableValues="${table(1)}" /><feFuncB type="table" tableValues="${table(2)}" /></feComponentTransfer><feColorMatrix type="saturate" values="${n(1 + adjust.saturation / 100)}" /></filter>`,
  );
  return id;
}

/** 在给定局部框内输出图片填充；clipBody 与 boxW/boxH 使用同一坐标系。 */
function imageFillMarkup(
  doc: GromaDoc,
  node: SceneNode,
  defs: Defs,
  boxW: number,
  boxH: number,
  clipBody: string,
): string | null {
  const fill = node.imageFill;
  const asset = fill ? doc.assets?.[fill.assetId] : undefined;
  const dataUrl = asset ? getAssetDataUrl(asset.id) : null;
  if (!fill || !asset || !dataUrl) return null;
  const box = imageFillBox(asset.w, asset.h, boxW, boxH, fill);
  const adjustId = imageAdjustFilterId(node, defs);
  const adjustAttr = adjustId ? ` filter="url(#${adjustId})"` : '';
  defs.seq += 1;
  const clipId = `groma-image-fill-${defs.seq}`;
  defs.items.push(`<clipPath id="${clipId}">${clipBody}</clipPath>`);
  if (fill.mode === 'tile') {
    const patternId = `groma-image-tile-${defs.seq}`;
    defs.items.push(
      `<pattern id="${patternId}" patternUnits="userSpaceOnUse" x="${n(box.x)}" y="${n(box.y)}" width="${n(box.w)}" height="${n(box.h)}"><image x="0" y="0" width="${n(box.w)}" height="${n(box.h)}" href="${esc(dataUrl)}" preserveAspectRatio="none"${adjustAttr} /></pattern>`,
    );
    return `<g clip-path="url(#${clipId})"><rect x="0" y="0" width="${n(boxW)}" height="${n(boxH)}" fill="url(#${patternId})"${fill.opacity < 1 ? ` opacity="${n(fill.opacity)}"` : ''} /></g>`;
  }
  return `<g clip-path="url(#${clipId})"><image x="${n(box.x)}" y="${n(box.y)}" width="${n(box.w)}" height="${n(box.h)}" href="${esc(dataUrl)}" preserveAspectRatio="none"${adjustAttr}${fill.opacity < 1 ? ` opacity="${n(fill.opacity)}"` : ''} /></g>`;
}

function ringsToPath(doc: GromaDoc, mask: SceneNode, originX: number, originY: number): string {
  return nodeWorldRings(doc, mask)
    .filter((ring) => ring.length >= 3)
    .map((ring) => {
      const points = ring.map(([x, y]) => `${n(x - originX)} ${n(y - originY)}`);
      return `M ${points.join(' L ')} Z`;
    })
    .join(' ');
}

/** 把节点效果输出成一个 SVG filter；多投影用 feMerge 叠在原文上。 */
function effectsFilterId(node: SceneNode, defs: Defs): string | null {
  const effects = activeEffects(node);
  if (effects.length === 0) return null;
  const layerBlur = effects
    .filter((effect) => effect.type === 'layer-blur')
    .reduce((radius, effect) => Math.max(radius, effect.blur), 0);
  const shadows = effects.filter((effect) => effect.type === 'drop-shadow');
  const innerShadows = effects.filter((effect) => effect.type === 'inner-shadow');
  const noises = effects.filter((effect): effect is Extract<Effect, { type: 'noise' }> => effect.type === 'noise' && effect.opacity > 0);
  if (layerBlur <= 0 && shadows.length === 0 && innerShadows.length === 0 && noises.length === 0) return null;

  defs.seq += 1;
  const id = `groma-effect-${defs.seq}`;
  const parts: string[] = [];
  const base = layerBlur > 0 ? 'eff-base' : 'SourceAlpha';
  if (layerBlur > 0) {
    parts.push(`<feGaussianBlur in="SourceAlpha" stdDeviation="${n(layerBlur / 2)}" result="eff-base" />`);
  }
  const shadowResults = shadows.map((effect, index) => {
    const result = `eff-shadow-${index}`;
    const spread = effectSpread(effect);
    if (spread === 0) {
      parts.push(
        `<feDropShadow in="${base}" dx="${n(effect.x)}" dy="${n(effect.y)}" stdDeviation="${n(effect.blur / 2)}" flood-color="${esc(effect.color)}" flood-opacity="${n(effect.opacity)}" result="${result}" />`,
      );
      return result;
    }
    // feDropShadow 没有扩散参数：先对 alpha 做形态学，再模糊、偏移、着色。
    const spreadResult = `eff-spread-${index}`;
    const blurResult = `eff-blur-${index}`;
    const offsetResult = `eff-offset-${index}`;
    parts.push(
      `<feMorphology in="${base}" operator="${spread > 0 ? 'dilate' : 'erode'}" radius="${n(Math.abs(spread))}" result="${spreadResult}" />`,
      `<feGaussianBlur in="${spreadResult}" stdDeviation="${n(effect.blur / 2)}" result="${blurResult}" />`,
      `<feOffset in="${blurResult}" dx="${n(effect.x)}" dy="${n(effect.y)}" result="${offsetResult}" />`,
      `<feFlood flood-color="${esc(effect.color)}" flood-opacity="${n(effect.opacity)}" result="${result}-color" />`,
      `<feComposite in="${result}-color" in2="${offsetResult}" operator="in" result="${result}" />`,
    );
    return result;
  });
  if (layerBlur > 0) {
    parts.push(`<feGaussianBlur in="SourceGraphic" stdDeviation="${n(layerBlur / 2)}" result="eff-main" />`);
  }
  // 噪点：原生 feTurbulence 生成灰噪声，按颗粒大小定频率，再乘透明度、铸色、裁到节点 alpha 内。
  const noiseResults = noises.map((effect, index) => {
    const result = `eff-noise-${index}`;
    const frequency = n(1 / Math.max(2, effect.size * 2));
    parts.push(
      `<feTurbulence type="fractalNoise" baseFrequency="${frequency}" numOctaves="1" stitchTiles="stitch" result="${result}-field" />`,
      `<feColorMatrix in="${result}-field" type="saturate" values="0" result="${result}-mono" />`,
      `<feComponentTransfer in="${result}-mono" result="${result}-alpha"><feFuncA type="linear" slope="${n(effect.opacity)}" intercept="0" /></feComponentTransfer>`,
      `<feFlood flood-color="${esc(effect.color)}" flood-opacity="1" result="${result}-color" />`,
      `<feComposite in="${result}-color" in2="${result}-alpha" operator="in" result="${result}-tinted" />`,
      `<feComposite in="${result}-tinted" in2="${base}" operator="in" result="${result}" />`,
    );
    return result;
  });
  const innerResults = innerShadows.map((effect, index) => {
    const result = `eff-inner-${index}`;
    const spread = effectSpread(effect);
    const source = spread === 0 ? 'SourceAlpha' : `eff-inner-spread-${index}`;
    const offset = `eff-inner-offset-${index}`;
    const blur = `eff-inner-blur-${index}`;
    const mask = `eff-inner-mask-${index}`;
    if (spread !== 0) {
      parts.push(
        `<feMorphology in="SourceAlpha" operator="${spread > 0 ? 'dilate' : 'erode'}" radius="${n(Math.abs(spread))}" result="${source}" />`,
      );
    }
    parts.push(
      `<feOffset in="${source}" dx="${n(effect.x)}" dy="${n(effect.y)}" result="${offset}" />`,
      `<feGaussianBlur in="${offset}" stdDeviation="${n(effect.blur / 2)}" result="${blur}" />`,
      `<feComposite in="SourceAlpha" in2="${blur}" operator="out" result="${mask}" />`,
      `<feFlood flood-color="${esc(effect.color)}" flood-opacity="${n(effect.opacity)}" result="${result}-color" />`,
      `<feComposite in="${result}-color" in2="${mask}" operator="in" result="${result}" />`,
    );
    return result;
  });
  const main = layerBlur > 0 ? 'eff-main' : 'SourceGraphic';
  const mergeNodes = [
    ...shadowResults.map((result) => `<feMergeNode in="${result}" />`),
    `<feMergeNode in="${main}" />`,
    ...noiseResults.map((result) => `<feMergeNode in="${result}" />`),
    ...innerResults.map((result) => `<feMergeNode in="${result}" />`),
  ].join('');
  parts.push(`<feMerge>${mergeNodes}</feMerge>`);
  defs.items.push(
    `<filter id="${id}" x="-100%" y="-100%" width="300%" height="300%" color-interpolation-filters="sRGB">${parts.join('')}</filter>`,
  );
  return id;
}

function emitChildren(
  doc: GromaDoc,
  node: SceneNode,
  originX: number,
  originY: number,
  clipIndex: { value: number },
  defs: Defs,
  hideChrome: boolean,
): string {
  const maskIndex = maskIndexForParent(doc, node);
  if (maskIndex < 0) {
    return childStackIndices(node)
      .map((index) => {
        const child = doc.nodes[node.children[index]];
        return child && !child.isMask ? emitNode(doc, child, originX, originY, clipIndex, defs, hideChrome) : '';
      })
      .filter(Boolean)
      .join('\n');
  }
  const below = node.children
    .slice(0, maskIndex)
    .filter((id) => !doc.nodes[id]?.isMask)
    .map((id) => {
      const child = doc.nodes[id];
      return child ? emitNode(doc, child, originX, originY, clipIndex, defs, hideChrome) : '';
    })
    .join('\n');
  const mask = doc.nodes[node.children[maskIndex]];
  if (!mask) return below;
  const above = node.children
    .slice(maskIndex + 1)
    .filter((id) => !doc.nodes[id]?.isMask)
    .map((id) => {
      const child = doc.nodes[id];
      return child ? emitNode(doc, child, originX, originY, clipIndex, defs, hideChrome) : '';
    })
    .join('\n');
  const path = ringsToPath(doc, mask, originX, originY);
  const type = maskRenderType(mask);
  const feather = Math.max(0, mask.maskFeather ?? 0);
  const expand = mask.maskExpand ?? 0;
  const softening = feather > 0 || expand !== 0;
  if (!path && type === 'geometry') return `${below}${above}`;
  clipIndex.value += 1;
  if (type === 'geometry' && !softening) {
    const clipId = `groma-mask-${clipIndex.value}`;
    defs.items.push(`<clipPath id="${clipId}"><path d="${esc(path)}" fill-rule="evenodd" /></clipPath>`);
    return `${below}<g clip-path="url(#${clipId})">${above}</g>`;
  }
  const maskId = `groma-mask-${clipIndex.value}`;
  const maskType = type === 'geometry' ? 'alpha' : type === 'alpha' ? 'alpha' : 'luminance';
  let content = type === 'geometry' ? `<path d="${esc(path)}" fill="#ffffff" fill-rule="evenodd" />` : emitNode(doc, mask, originX, originY, clipIndex, defs, true);
  if (softening) {
    const filterId = `groma-mask-filter-${clipIndex.value}`;
    const parts: string[] = [];
    if (expand !== 0) {
      parts.push(`<feMorphology operator="${expand > 0 ? 'dilate' : 'erode'}" radius="${Math.abs(expand)}" />`);
    }
    if (feather > 0) parts.push(`<feGaussianBlur stdDeviation="${feather}" />`);
    defs.items.push(
      `<filter id="${filterId}" x="-100000" y="-100000" width="200000" height="200000" color-interpolation-filters="sRGB">${parts.join('')}</filter>`,
    );
    content = `<g filter="url(#${filterId})">${content}</g>`;
  }
  defs.items.push(
    `<mask id="${maskId}" maskUnits="userSpaceOnUse" x="-100000" y="-100000" width="200000" height="200000" mask-type="${maskType}" style="mask-type:${maskType}">${content}</mask>`,
  );
  return `${below}<g mask="url(#${maskId})">${above}</g>`;
}

function emitNode(
  doc: GromaDoc,
  node: SceneNode,
  originX: number,
  originY: number,
  clipIndex: { value: number },
  defs: Defs,
  hideChrome = false,
): string {
  if (!node.visible) return '';
  const r = absoluteRect(doc, node.id);
  const x = r.x - originX;
  const y = r.y - originY;
  const opacity = node.opacity < 1 ? ` opacity="${n(node.opacity)}"` : '';
  const body = (() => {
    if (node.type === 'rect') {
      if (node.imageFill) {
        const body = imageFillMarkup(doc, node, defs, r.w, r.h, rectMarkup(node, 0, 0, r.w, r.h));
        if (body) {
          const stroke = rectStrokeStackMarkup(node, 0, 0, r.w, r.h);
          return `<g transform="translate(${n(x)} ${n(y)})">${body}${stroke}</g>`;
        }
      }
      return (
        paintStack(node, defs, (attrs) => rectMarkup(node, x, y, r.w, r.h, attrs), false) +
        rectStrokeStackMarkup(node, x, y, r.w, r.h)
      );
    }
    if (node.type === 'ellipse') {
      if (node.imageFill) {
        const body = imageFillMarkup(
          doc,
          node,
          defs,
          r.w,
          r.h,
          ellipseTag(node, r.w / 2, r.h / 2, r.w / 2, r.h / 2),
        );
        if (body) {
          const stroke = ellipseStrokeStackMarkup(node, 0, 0, r.w, r.h);
          return `<g transform="translate(${n(x)} ${n(y)})">${body}${stroke}</g>`;
        }
      }
      return (
        paintStack(
          node,
          defs,
          (attrs) => ellipseTag(node, x + r.w / 2, y + r.h / 2, r.w / 2, r.h / 2, attrs),
          false,
        ) + ellipseStrokeStackMarkup(node, x, y, r.w, r.h)
      );
    }
    if (node.type === 'path' || node.type === 'boolean') {
      if (!node.pathData) return '';
      const sourceW = Math.max(0.01, node.pathW ?? r.w);
      const sourceH = Math.max(0.01, node.pathH ?? r.h);
      const sx = r.w / sourceW;
      const sy = r.h / sourceH;
      const pivot = rotationPivot(node);
      const rot = node.rotation ? ` rotate(${n(node.rotation)})` : '';
      const scale = sx !== 1 || sy !== 1 ? ` scale(${n(sx)} ${n(sy)})` : '';
      const transform = node.rotation
        ? `translate(${n(x + r.w * pivot.x)} ${n(y + r.h * pivot.y)})${rot} translate(${n(-r.w * pivot.x)} ${n(-r.h * pivot.y)})${scale}`
        : `translate(${n(x)} ${n(y)})${scale}`;
      if (node.pathContours?.length) {
        const contours = nodePathContours(node);
        const radius =
          node.type === 'boolean'
            ? Math.min(Math.max(0, node.cornerRadius ?? 0), Math.max(0, Math.min(sourceW, sourceH) / 2))
            : 0;
        const rectBoolean = booleanRectShape(node);
        const closedData = rectBoolean
          ? cornerPathData(
              0,
              0,
              sourceW,
              sourceH,
              [radius, radius, radius, radius].map((value) =>
                Math.min(Math.max(0, value), Math.min(sourceW, sourceH) / 2),
              ) as [number, number, number, number],
            )
          : contours
              .filter((contour) => contour.closed && contour.anchors.length >= 3)
              .map((contour) =>
                node.type === 'boolean'
                  ? roundedBooleanContourPathData(contour.anchors, true, radius)
                  : roundedContourPathData(contour.anchors, true, radius),
              )
              .filter(Boolean)
              .join(' ');
        const openData = contours
          .filter((contour) => !contour.closed)
          .map((contour) => penPathData(contour.anchors, false))
          .filter(Boolean)
          .join(' ');
        const filled = closedData
          ? (() => {
              const imageBody = node.imageFill
                ? imageFillMarkup(doc, node, defs, sourceW, sourceH, `<path d="${esc(closedData)}" fill-rule="${node.fillRule ?? 'nonzero'}" />`)
                : null;
              if (imageBody) {
                return `<g transform="${transform}">${imageBody}<path d="${esc(closedData)}" fill="none" /></g>`;
              }
              return paintStack(
                node,
                defs,
                (attrs) => `<path d="${esc(closedData)}" transform="${transform}" fill-rule="${node.fillRule ?? 'nonzero'}" ${attrs} />`,
                false,
              );
            })()
          : '';
        return `${filled}${pathStrokeStackMarkup(node, contours, closedData, openData, transform)}${pathTextMarkup(node, defs, transform)}`;
      }
      const imageBody = node.imageFill
        ? imageFillMarkup(doc, node, defs, sourceW, sourceH, `<path d="${esc(node.pathData)}" fill-rule="${node.fillRule ?? 'nonzero'}" />`)
        : null;
      const simpleStroke = pathStrokeStackMarkup(node, [], node.pathData ?? '', '', transform);
      if (imageBody) {
        return `<g transform="${transform}">${imageBody}${simpleStroke}</g>${pathTextMarkup(node, defs, transform)}`;
      }
      return `${paintStack(
        node,
        defs,
        (attrs) => `<path d="${esc(node.pathData ?? '')}" transform="${transform}" fill-rule="${node.fillRule ?? 'nonzero'}" ${attrs} />`,
        false,
      )}${simpleStroke}${pathTextMarkup(node, defs, transform)}`;
    }
    if (node.type === 'image') {
      const asset = node.assetId ? doc.assets?.[node.assetId] : undefined;
      const dataUrl = asset ? getAssetDataUrl(asset.id) : null;
      if (!dataUrl) {
        return rectMarkup(node, x, y, r.w, r.h, 'fill="#F1EFE9" stroke="#221C00" stroke-opacity="0.22"');
      }
      const crop = imageCropOf(node);
      const full = isFullImageCrop(crop);
      const adjustId = imageAdjustFilterId(node, defs);
      const adjustAttr = adjustId ? ` filter="url(#${adjustId})"` : '';
      const imageStroke = rectStrokeStackMarkup(node, x, y, r.w, r.h);
      if (!full) {
        defs.seq += 1;
        const clipId = `groma-image-crop-${defs.seq}`;
        defs.items.push(`<clipPath id="${clipId}">${rectMarkup(node, x, y, r.w, r.h)}</clipPath>`);
        const drawW = r.w / crop.w;
        const drawH = r.h / crop.h;
        return `<g clip-path="url(#${clipId})"${opacity}><image x="${n(x - crop.x * drawW)}" y="${n(y - crop.y * drawH)}" width="${n(drawW)}" height="${n(drawH)}" href="${esc(dataUrl)}" preserveAspectRatio="none"${adjustAttr} /></g>${imageStroke}`;
      }
      const imageTag = `<image x="${n(x)}" y="${n(y)}" width="${n(r.w)}" height="${n(r.h)}" href="${esc(dataUrl)}" preserveAspectRatio="none"${adjustAttr}${opacity} />`;
      if (cornerRadiiOf(node).some((radius) => radius > 0)) {
        defs.seq += 1;
        const clipId = `groma-image-clip-${defs.seq}`;
        defs.items.push(`<clipPath id="${clipId}">${rectMarkup(node, x, y, r.w, r.h)}</clipPath>`);
        return `<g clip-path="url(#${clipId})">${imageTag}</g>${imageStroke}`;
      }
      return imageTag + imageStroke;
    }
    if (node.type === 'text') {
      const baseFs = textFontSize(node);
      const script = textScriptStyle(node);
      const fs = baseFs * script.scale;
      const layout = layoutText(node);
      const rows = renderLines(node, layout);
      const lineHeight = baseFs * (node.lineHeight ?? 1.3);
      const family = node.fontFamily ?? 'Segoe UI, Microsoft YaHei UI, sans-serif';
      const italic = node.italic ? ' font-style="italic"' : '';
      const spacing = node.letterSpacing !== undefined && node.letterSpacing !== 0 ? ` letter-spacing="${n(node.letterSpacing)}"` : '';
      const decoration = node.link
        ? ' text-decoration="underline"'
        : node.textDecoration === 'underline'
          ? ' text-decoration="underline"'
          : node.textDecoration === 'strikethrough'
            ? ' text-decoration="line-through"'
            : '';
      const anchor = node.align === 'center' ? 'middle' : node.align === 'right' ? 'end' : 'start';
      const measure = textMeasure(node);
      const listGap = node.listStyle && node.listStyle !== 'none' ? Math.max(0, node.listSpacing ?? 0) : 0;
      const step = lineHeight + (node.paragraphSpacing ?? 0) + listGap;
      const total = rows.length > 0 ? rows.length * step - (step - lineHeight) : 0;
      const verticalAlign = node.verticalAlign ?? 'top';
      const textTop =
        (verticalAlign === 'middle' ? y + (r.h - total) / 2 : verticalAlign === 'bottom' ? y + r.h - total : y) -
        verticalTrimInset(node) / 2 + script.shift;
      const spans = rows
        .map((row, index) => {
          const display = row.prefixOutside ? row.text : `${row.prefix}${row.text}`;
          const baseX =
            node.align === 'center' ? x + r.w / 2 : node.align === 'right' ? x + r.w : x + row.indent + row.shift;
          const dy = index === 0 ? 0 : step;
          const justify =
            row.justify && node.align === 'justify'
              ? ` textLength="${n(Math.max(1, r.w - row.indent))}" lengthAdjust="spacing"`
              : '';
          const prefixSpan = row.prefixOutside
            ? `<tspan x="${n(node.align === 'left' || node.align === 'justify' ? x + Math.min(-measure(row.prefix), row.indent + row.shift - measure(row.prefix)) : baseX)}"${index === 0 ? '' : ` dy="${n(dy)}"`}>${esc(row.prefix)}</tspan>`
            : '';
          return `${prefixSpan}<tspan x="${n(baseX)}"${index === 0 ? '' : ` dy="${n(dy)}"`}${justify}>${esc(display)}</tspan>\n`;
        })
        .join('');
      const textMarkup = (attrs: string) =>
        `<text x="${n(x)}" y="${n(textTop)}" font-family="${esc(family)}" font-size="${n(fs)}" font-weight="${n(node.fontWeight ?? 500)}"${italic}${spacing}${decoration} text-anchor="${anchor}" ${attrs} dominant-baseline="text-before-edge">${spans}</text>`;
      const linkWrap = (markup: string) =>
        node.link ? `<a href="${esc(node.link)}" target="_blank" rel="noopener noreferrer">${markup}</a>` : markup;
      const textStrokes = visibleStrokes(node)
        .slice()
        .reverse()
        .map((stroke) => linkWrap(textMarkup(`fill="none"${strokeAttrs(stroke)}`)))
        .join('');
      return `${paintStack(node, defs, (attrs) => linkWrap(textMarkup(attrs)), false)}${textStrokes}`;
    }

    const childSvg = emitChildren(doc, node, originX, originY, clipIndex, defs, hideChrome);

    if (node.type === 'frame' || node.type === 'section') {
      const fill = fillOf(node);
      const frameFills = fill
        ? paintStack(node, defs, (attrs) => rectMarkup(node, x, y, r.w, r.h, attrs), false)
        : '';
      const frameStroke = rectStrokeStackMarkup(node, x, y, r.w, r.h);
      const frameBorder = !hideChrome
        ? rectMarkup(node, x, y, r.w, r.h, 'fill="none" stroke="#221C00" stroke-opacity="0.12"')
        : '';
      if (node.clipContent && node.type === 'frame' && childSvg) {
        clipIndex.value += 1;
        const clipId = `groma-clip-${clipIndex.value}`;
        return `${frameFills}${frameStroke}${frameBorder}<clipPath id="${clipId}">${rectMarkup(node, x, y, r.w, r.h)}</clipPath><g clip-path="url(#${clipId})">${childSvg}</g>`;
      }
      return `${frameFills}${frameStroke}${frameBorder}${childSvg}`;
    }
    return childSvg;
  })();

  const effectId = node.type === 'page' || node.type === 'slice' ? null : effectsFilterId(node, defs);
  const needsOuterRotation =
    Boolean(node.rotation) &&
    node.type !== 'path' &&
    node.type !== 'boolean' &&
    node.type !== 'group' &&
    node.type !== 'page';
  const flipX = node.flipX ? -1 : 1;
  const flipY = node.flipY ? -1 : 1;
  const pivotPoint = rotationPivot(node);
  const cx = x + r.w * pivotPoint.x;
  const cy = y + r.h * pivotPoint.y;
  const flippedBody = flipX === 1 && flipY === 1
    ? body
    : `<g transform="translate(${n(cx)} ${n(cy)}) scale(${flipX} ${flipY}) translate(${n(-cx)} ${n(-cy)})">${body}</g>`;
  const rotatedBody = needsOuterRotation
    ? `<g transform="rotate(${n(node.rotation)} ${n(cx)} ${n(cy)})">${flippedBody}</g>`
    : flippedBody;
  const blendedBody =
    node.blendMode && node.blendMode !== 'normal' && node.blendMode !== 'pass-through'
      ? `<g style="mix-blend-mode:${node.blendMode}">${rotatedBody}</g>`
      : rotatedBody;
  const rendered = effectId ? `<g filter="url(#${effectId})">${blendedBody}</g>` : blendedBody;
  return opacity ? `<g${opacity}>${rendered}</g>` : rendered;
}

/**
 * 切片 SVG：以切片矩形为零点重绘整页可见节点，外层 viewBox 只保留切片区域。
 * 切片自身不产生任何 SVG 节点，所以编辑态虚线不会混进导出文件。
 */
export function renderSliceSvg(
  doc: GromaDoc,
  sliceId: string,
  transparent = false,
  scale = 1,
): SvgExport | null {
  const slice = doc.nodes[sliceId];
  if (!slice || slice.type !== 'slice') return null;
  let root: SceneNode | undefined = doc.nodes[sliceId];
  let guard = 0;
  while (root && root.type !== 'page' && root.parentId && guard < 128) {
    root = doc.nodes[root.parentId];
    guard += 1;
  }
  if (!root || root.type !== 'page') return null;

  const region = absoluteRect(doc, sliceId);
  const safeScale = Math.max(0.5, Math.min(4, scale));
  const width = Math.max(1, Math.round(region.w * safeScale));
  const height = Math.max(1, Math.round(region.h * safeScale));
  const clipIndex = { value: 0 };
  const defs: Defs = { items: [], seq: 0 };
  const children = root.children
    .filter((id) => !doc.nodes[id]?.isMask)
    .map((id) => {
      const child = doc.nodes[id];
      return child ? emitNode(doc, child, region.x, region.y, clipIndex, defs, true) : '';
    })
    .join('\n');
  const clipId = 'groma-slice-export';
  defs.items.push(`<clipPath id="${clipId}"><rect x="0" y="0" width="${n(region.w)}" height="${n(region.h)}" /></clipPath>`);
  const defsWithClip = `<defs>${defs.items.join('')}</defs>`;
  const background = transparent
    ? ''
    : `<rect x="0" y="0" width="${n(region.w)}" height="${n(region.h)}" fill="#FFFFFF" />`;
  const body = `<g clip-path="url(#${clipId})">${children}</g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${n(region.w)} ${n(region.h)}">\n${defsWithClip}${background}${body}\n</svg>`;
  return { svg, width: region.w, height: region.h, scale: safeScale };
}

/**
 * 把单个图层导出成 SVG，以图层包围盒为零点。用于钢笔、形状、文本等
 * 非画板目标的直接导出；画板/区块/切片继续走各自的专用路径。
 */
export function renderNodeSvg(
  doc: GromaDoc,
  nodeId: string,
  transparent = false,
  scale = 1,
): SvgExport | null {
  const node = doc.nodes[nodeId];
  if (!node || node.type === 'page' || node.type === 'slice' || node.type === 'frame' || node.type === 'section') return null;
  const region = absoluteRect(doc, nodeId);
  const safeScale = Math.max(0.5, Math.min(4, scale));
  const width = Math.max(1, Math.round(region.w * safeScale));
  const height = Math.max(1, Math.round(region.h * safeScale));
  const clipIndex = { value: 0 };
  const defs: Defs = { items: [], seq: 0 };
  const body = emitNode(doc, node, region.x, region.y, clipIndex, defs, true);
  const defsBlock = defs.items.length > 0 ? `<defs>${defs.items.join('')}</defs>` : '';
  const background = transparent
    ? ''
    : `<rect x="0" y="0" width="${n(region.w)}" height="${n(region.h)}" fill="#FFFFFF" />`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${n(region.w)} ${n(region.h)}">\n${defsBlock}${background}${body}\n</svg>`;
  return { svg, width: region.w, height: region.h, scale: safeScale };
}

/**
 * 把单个画板/区块导出成 SVG。坐标按目标节点左上角归零；
 * 区块不画自身标签与边框，导出内容与 PNG 区块导出保持一致。
 */
export function renderFrameSvg(
  doc: GromaDoc,
  frameId: string,
  transparent = false,
  scale = 1,
): SvgExport | null {
  const frame = doc.nodes[frameId];
  if (!frame || (frame.type !== 'frame' && frame.type !== 'section')) return null;
  const safeScale = Math.max(0.5, Math.min(4, scale));
  const origin = absoluteRect(doc, frameId);
  const width = Math.max(1, Math.round(frame.w * safeScale));
  const height = Math.max(1, Math.round(frame.h * safeScale));
  const fill = fillOf(frame);
  const background = transparent
    ? ''
    : rectMarkup(frame, 0, 0, frame.w, frame.h, `fill="${esc(fill?.color ?? '#FFFFFF')}"`);
  const clipIndex = { value: 0 };
  const defs: Defs = { items: [], seq: 0 };
  const children = emitChildren(doc, frame, origin.x, origin.y, clipIndex, defs, false);
  const defsBlock = defs.items.length > 0 ? `<defs>${defs.items.join('')}</defs>` : '';
  const body = frame.clipContent
    ? (() => {
        const clipId = 'groma-clip-export';
        return `<clipPath id="${clipId}">${rectMarkup(frame, 0, 0, frame.w, frame.h)}</clipPath><g clip-path="url(#${clipId})">${children}</g>`;
      })()
    : children;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${n(frame.w)} ${n(frame.h)}">\n${defsBlock}${background}${body}\n</svg>`;
  return { svg, width: frame.w, height: frame.h, scale: safeScale };
}

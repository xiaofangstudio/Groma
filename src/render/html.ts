import type { GromaDoc, Paint, SceneNode } from '../core/types';
import { absolutePosition, rotationPivot } from '../core/geometry';
import { activeEffects } from '../core/effects';
import { cornerRadiiOf, cornerSmoothingOf, smoothedCornerPathData } from '../core/corners';
import { visibleFills } from '../core/fills';
import { patternCssBackground } from '../core/pattern';
import { imageCropOf } from '../core/image';
import { imageFillBox } from '../core/imageFill';
import { getAssetDataUrl } from '../io/images';
import { imageAdjustCss } from '../core/imageAdjust';
import { isPartialStroke, STROKE_SIDES, strokeSideWidth, strokeSidesOf } from '../core/strokeSides';
import { renderNodeSvg } from './svg';
import { layoutText, renderLines, textFontSize } from '../core/textLayout';
import { buildPresentationHtml, type DeviceFrameId } from '../io/deviceFrame';

export interface HtmlExport {
  html: string;
  width: number;
  height: number;
}

const num = (value: number) => String(Math.round(value * 1000) / 1000);

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function rgba(color: string, opacity: number): string {
  const alpha = Math.max(0, Math.min(1, opacity));
  const full = /^#([0-9a-f]{6})$/i.exec(color.trim());
  const short = /^#([0-9a-f]{3})$/i.exec(color.trim());
  const hex = full ? full[1] : short ? short[1].split('').map((part) => part + part).join('') : null;
  if (!hex) return color;
  return `rgba(${parseInt(hex.slice(0, 2), 16)}, ${parseInt(hex.slice(2, 4), 16)}, ${parseInt(hex.slice(4, 6), 16)}, ${num(alpha)})`;
}

function gradientLayer(paint: Paint): string {
  if (paint.type === 'pattern') return patternCssBackground(paint).backgroundImage;
  const stops = paint.type === 'solid' ? `${rgba(paint.color, paint.opacity)} 0%, ${rgba(paint.color, paint.opacity)} 100%` : paint.stops
    .map((stop) => `${rgba(stop.color, stop.opacity * paint.opacity)} ${num(stop.offset * 100)}%`)
    .join(', ');
  if (paint.type === 'linear') {
    const angle = ((Math.atan2(paint.y2 - paint.y1, paint.x2 - paint.x1) * 180) / Math.PI + 90 + 360) % 360;
    return `linear-gradient(${num(angle)}deg, ${stops})`;
  }
  if (paint.type === 'radial') {
    return `radial-gradient(circle ${num(paint.r)}px at ${num(paint.cx)}px ${num(paint.cy)}px, ${stops})`;
  }
  return `linear-gradient(90deg, ${stops})`;
}

function fillBackground(node: SceneNode): string {
  if (node.imageFill) return '';
  const layers = visibleFills(node.fills).map((paint) => gradientLayer(paint));
  return layers.length > 0 ? `background-image:${layers.join(', ')};` : '';
}

function imageFillMarkup(doc: GromaDoc, node: SceneNode, width: number, height: number): string {
  const fill = node.imageFill;
  if (!fill) return '';
  const asset = doc.assets?.[fill.assetId];
  const data = asset ? getAssetDataUrl(fill.assetId) : null;
  if (!asset || !data) return '';
  const box = imageFillBox(asset.w, asset.h, width, height, fill);
  const adjust = imageAdjustCss(node.imageAdjust);
  const adjustCss = adjust ? `filter:${adjust};` : '';
  if (fill.mode === 'tile') {
    return `<div class="groma-img" style="left:0;top:0;width:100%;height:100%;opacity:${num(fill.opacity)};${adjustCss}background-image:url('${data}');background-repeat:repeat;background-size:${num(box.w)}px ${num(box.h)}px;background-position:${num(box.x)}px ${num(box.y)}px"></div>`;
  }
  return `<img class="groma-img" alt="" src="${data}" style="left:${num(box.x)}px;top:${num(box.y)}px;width:${num(box.w)}px;height:${num(box.h)}px;opacity:${num(fill.opacity)};${adjustCss}" />`;
}

function imageNodeMarkup(doc: GromaDoc, node: SceneNode): string {
  const asset = node.assetId ? doc.assets?.[node.assetId] : undefined;
  const data = asset ? getAssetDataUrl(asset.id) : null;
  if (!asset || !data) return '<div class="groma-missing">图片缺失</div>';
  const crop = imageCropOf(node);
  const displayW = node.w / Math.max(0.01, crop.w);
  const displayH = node.h / Math.max(0.01, crop.h);
  const adjust = imageAdjustCss(node.imageAdjust);
  const adjustCss = adjust ? `filter:${adjust};` : '';
  return `<img class="groma-img" alt="" src="${data}" style="left:${num(-crop.x * displayW)}px;top:${num(-crop.y * displayH)}px;width:${num(displayW)}px;height:${num(displayH)}px;${adjustCss}" />`;
}

function effectFilter(node: SceneNode): string {
  const parts: string[] = [];
  for (const effect of activeEffects(node)) {
    if (effect.type === 'layer-blur') parts.push(`blur(${num(effect.blur)}px)`);
    else if (effect.type === 'drop-shadow') {
      parts.push(`drop-shadow(${num(effect.x)}px ${num(effect.y)}px ${num(effect.blur)}px ${rgba(effect.color, effect.opacity)})`);
    }
  }
  return parts.length > 0 ? `filter:${parts.join(' ')};` : '';
}

function effectBackdrop(node: SceneNode): string {
  const blur = activeEffects(node).find((effect) => effect.type === 'background-blur');
  if (!blur || blur.type !== 'background-blur' || blur.blur <= 0) return '';
  const value = `blur(${num(blur.blur)}px)`;
  return `backdrop-filter:${value};-webkit-backdrop-filter:${value};`;
}

function effectBoxShadow(node: SceneNode): string {
  const shadows = activeEffects(node)
    .filter((effect) => effect.type === 'inner-shadow')
    .map(
      (effect) =>
        `inset ${num(effect.x)}px ${num(effect.y)}px ${num(effect.blur)}px ${num(effect.spread ?? 0)}px ${rgba(effect.color, effect.opacity)}`,
    );
  return shadows.length > 0 ? `box-shadow:${shadows.join(',')};` : '';
}

function blendStyle(node: SceneNode): string {
  return node.blendMode && node.blendMode !== 'normal' && node.blendMode !== 'pass-through'
    ? `mix-blend-mode:${node.blendMode};`
    : '';
}

function radiusStyle(node: SceneNode): string {
  const radii = cornerRadiiOf(node);
  return radii.some((radius) => radius > 0)
    ? `border-radius:${radii.map((radius) => `${num(radius)}px`).join(' ')};`
    : '';
}

/** 描边转 CSS 边框；逐边描边用四条 border-*，缺边显式透明。 */
function strokeCss(node: SceneNode): string {
  const stroke = node.strokes?.[0];
  if (!stroke || node.type === 'text' || node.type === 'path' || node.type === 'boolean' || stroke.width <= 0 || stroke.opacity <= 0) return '';
  const color = rgba(stroke.color, stroke.opacity);
  if (!isPartialStroke(stroke)) return `border:${num(stroke.width)}px solid ${color};`;
  const sides = strokeSidesOf(stroke);
  return STROKE_SIDES.map((side) => {
    const width = sides[side] ? strokeSideWidth(stroke, side) : 0;
    return width > 0
      ? `border-${side}:${num(width)}px solid ${color};`
      : `border-${side}:0 solid transparent;`;
  }).join('');
}

/** 超椭圆裁剪：只在叶子或自身需要裁剪子层的节点上使用，避免误裁溢出的子层。 */
function squircleClipStyle(node: SceneNode): string {
  const smoothing = cornerSmoothingOf(node);
  const radii = cornerRadiiOf(node);
  if (smoothing <= 0 || !radii.some((radius) => radius > 0)) return '';
  if (node.children?.length && !node.clipContent) return '';
  const d = smoothedCornerPathData(0, 0, node.w, node.h, radii, smoothing);
  return `clip-path:path('${d}');`;
}

function textMarkup(node: SceneNode, common: string): string {
  const fs = textFontSize(node);
  const lineHeight = fs * (node.lineHeight ?? 1.3);
  const fills = visibleFills(node.fills);
  const top = fills[0];
  const paint =
    top && top.type !== 'solid'
      ? `background-image:${gradientLayer(top)};background-clip:text;-webkit-background-clip:text;color:transparent;`
      : `color:${top ? rgba(top.color, top.opacity) : 'transparent'};`;
  const textStroke = (() => {
    const stroke = node.strokes?.[0];
    if (!stroke || stroke.width <= 0 || stroke.opacity <= 0) return '';
    return `-webkit-text-stroke:${num(stroke.width)}px ${rgba(stroke.color, stroke.opacity)};paint-order:stroke fill;`;
  })();
  const layout = layoutText(node);
  const rows = renderLines(node, layout);
  const listGap = node.listStyle && node.listStyle !== 'none' ? Math.max(0, node.listSpacing ?? 0) : 0;
  const content = rows
    .map((row) => `<span style="display:block;${listGap ? `padding-top:${num(listGap)}px;` : ''}">${esc(`${row.prefix}${row.text}`)}</span>`)
    .join('');
  const align = node.align === 'justify' ? 'justify' : (node.align ?? 'left');
  const decoration =
    node.link
      ? 'text-decoration:underline;'
      : node.textDecoration === 'underline'
        ? 'text-decoration:underline;'
        : node.textDecoration === 'strikethrough'
          ? 'text-decoration:line-through;'
          : '';
  const letterCase =
    node.letterCase === 'upper'
      ? 'text-transform:uppercase;'
      : node.letterCase === 'lower'
        ? 'text-transform:lowercase;'
        : node.letterCase === 'capitalize'
          ? 'text-transform:capitalize;'
          : node.letterCase === 'smallCaps'
            ? 'font-variant:small-caps;text-transform:lowercase;'
            : '';
  const vertical =
    node.verticalAlign === 'middle'
      ? 'display:flex;flex-direction:column;justify-content:center;'
      : node.verticalAlign === 'bottom'
        ? 'display:flex;flex-direction:column;justify-content:flex-end;'
        : '';
  const hanging = node.hangingPunctuation ? 'hanging-punctuation:first;' : '';
  const indent = node.paragraphIndent ? `text-indent:${num(node.paragraphIndent)}px;` : '';
  return `<div class="groma-node groma-text" data-node="${esc(node.id)}" style="${common}${vertical}font-family:${esc(node.fontFamily ?? '"Segoe UI", "Microsoft YaHei UI", sans-serif')};font-size:${num(fs)}px;font-weight:${node.fontWeight ?? 500};line-height:${num(lineHeight)}px;letter-spacing:${num(node.letterSpacing ?? 0)}px;text-align:${align};font-style:${node.italic ? 'italic' : 'normal'};${decoration}${letterCase}${hanging}${indent}${paint}${textStroke}">${node.link ? `<a href="${esc(node.link)}" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:inherit;">${content}</a>` : content}</div>`;
}

function nodeMarkup(doc: GromaDoc, node: SceneNode, rootX: number, rootY: number, isRoot = false): string {
  if (!node.visible || node.type === 'slice') return '';
  const position = absolutePosition(doc, node.id);
  const left = isRoot ? 0 : position.x - rootX;
  const top = isRoot ? 0 : position.y - rootY;
  const flipX = node.flipX ? -1 : 1;
  const flipY = node.flipY ? -1 : 1;
  const transforms = [node.rotation ? `rotate(${num(node.rotation)}deg)` : '', flipX === 1 && flipY === 1 ? '' : `scale(${flipX},${flipY})`].filter(Boolean).join(' ');
  const pivot = rotationPivot(node);
  const origin = `${num(pivot.x * 100)}% ${num(pivot.y * 100)}%`;
  const common = `position:absolute;left:${num(left)}px;top:${num(top)}px;width:${num(node.w)}px;height:${num(node.h)}px;opacity:${num(node.opacity)};${radiusStyle(node)}${squircleClipStyle(node)}${strokeCss(node)}${effectBoxShadow(node)}${effectBackdrop(node)}${effectFilter(node)}${blendStyle(node)}${transforms ? `transform:${transforms};transform-origin:${origin};` : ''}`;
  if (node.type === 'text') {
    return textMarkup(node, common);
  }
  if (node.type === 'image') {
    return `<div class="groma-node" data-node="${esc(node.id)}" style="${common}overflow:hidden;">${imageNodeMarkup(doc, node)}</div>`;
  }
  if (node.type === 'path' || node.type === 'boolean') {
    const svg = renderNodeSvg(doc, node.id, true, 1);
    return svg
      ? `<div class="groma-node" data-node="${esc(node.id)}" style="${common}overflow:hidden;">${svg.svg}</div>`
      : '';
  }
  if (node.type === 'rect' || node.type === 'ellipse') {
    const ellipse = node.type === 'ellipse' ? 'border-radius:50%;' : '';
    return `<div class="groma-node" data-node="${esc(node.id)}" style="${common}${ellipse}overflow:hidden;${fillBackground(node)}">${imageFillMarkup(doc, node, node.w, node.h)}</div>`;
  }
  // 子层坐标相对当前节点自身，直接传给下一层，避免祖父偏移被重复计入。
  const children = node.children.map((id) => (doc.nodes[id] ? nodeMarkup(doc, doc.nodes[id], position.x, position.y) : '')).join('');
  return `<div class="groma-node" data-node="${esc(node.id)}" style="${common}${node.clipContent ? 'overflow:hidden;' : ''}${fillBackground(node)}">${imageFillMarkup(doc, node, node.w, node.h)}${children}</div>`;
}

function shell(title: string, width: number, height: number, body: string, transparent: boolean): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)}</title>
<style>
html, body { margin: 0; min-height: 100%; background: ${transparent ? 'transparent' : '#ffffff'}; }
body { display: flex; align-items: flex-start; justify-content: flex-start; }
.groma-artboard { position: relative; overflow: hidden; flex: none; isolation: isolate; }
.groma-node { position: absolute; box-sizing: border-box; }
.groma-img { position: absolute; display: block; object-fit: fill; }
.groma-text { margin: 0; padding: 0; white-space: pre-wrap; overflow: hidden; word-break: break-word; }
.groma-missing { display: flex; width: 100%; height: 100%; align-items: center; justify-content: center; color: #6d685e; background: #f1efe9; font: 12px "Segoe UI", sans-serif; }
</style>
</head>
<body>
<main class="groma-artboard" style="width:${num(width)}px;height:${num(height)}px;background:${transparent ? 'transparent' : '#ffffff'}">
${body}
</main>
</body>
</html>
`;
}

/** 把画板/区块或任意图层导出成可独立打开的 HTML；文字保持可选可编辑。 */
export function renderFrameHtml(
  doc: GromaDoc,
  frameId: string,
  transparent = false,
  device: DeviceFrameId = 'none',
): HtmlExport | null {
  const frame = doc.nodes[frameId];
  if (!frame || (frame.type !== 'frame' && frame.type !== 'section')) return null;
  const root = absolutePosition(doc, frame.id);
  const width = Math.max(1, frame.w);
  const height = Math.max(1, frame.h);
  const children = frame.children.map((id) => (doc.nodes[id] ? nodeMarkup(doc, doc.nodes[id], root.x, root.y) : '')).join('');
  const body = `<div class="groma-node" data-node="${esc(frame.id)}" style="left:0;top:0;width:${num(width)}px;height:${num(height)}px;opacity:${num(frame.opacity)};${fillBackground(frame)}">${imageFillMarkup(doc, frame, width, height)}${children}</div>`;
  const html =
    device === 'none'
      ? shell(frame.name, width, height, body, transparent)
      : buildPresentationHtml({ title: frame.name, width, height, body, frame: device, transparent });
  return { html, width, height };
}

export function renderNodeHtml(doc: GromaDoc, nodeId: string, transparent = false): HtmlExport | null {
  const node = doc.nodes[nodeId];
  if (!node || node.type === 'page' || node.type === 'slice') return null;
  const root = absolutePosition(doc, node.id);
  const width = Math.max(1, node.w);
  const height = Math.max(1, node.h);
  const body = nodeMarkup(doc, node, root.x, root.y, true);
  return { html: shell(node.name, width, height, body, transparent), width, height };
}

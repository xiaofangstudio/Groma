import type { SceneNode } from './types';

export interface EllipseArc {
  /** 起始角，单位度；0 在三点钟方向，顺时针为正。 */
  start: number;
  /** 扫过角，0–360。 */
  sweep: number;
  /** 内径比例 0–1；0 为实心扇形/椭圆，>0 为圆环/扇环。 */
  ratio: number;
}

const TAU = Math.PI * 2;

export function ellipseArcOf(node: Pick<SceneNode, 'arcStart' | 'arcSweep' | 'arcRatio'>): EllipseArc {
  return {
    start: Number.isFinite(node.arcStart) ? (node.arcStart as number) : 0,
    sweep: Math.max(0, Math.min(360, Number.isFinite(node.arcSweep) ? (node.arcSweep as number) : 360)),
    ratio: Math.max(0, Math.min(1, Number.isFinite(node.arcRatio) ? (node.arcRatio as number) : 0)),
  };
}

export function isFullEllipse(arc: EllipseArc): boolean {
  return arc.sweep >= 360 && arc.ratio <= 0;
}

/** 在 Canvas 上描出椭圆弧/扇环路径；调用方负责 beginPath/fill/stroke。 */
export function traceEllipseArc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  arc: EllipseArc,
) {
  const start = (arc.start * Math.PI) / 180;
  const sweep = (arc.sweep * Math.PI) / 180;
  const full = arc.sweep >= 360;
  const innerRx = rx * arc.ratio;
  const innerRy = ry * arc.ratio;

  if (full && arc.ratio <= 0) {
    ctx.ellipse(cx, cy, Math.max(rx, 0.5), Math.max(ry, 0.5), 0, 0, TAU);
    return;
  }

  ctx.ellipse(cx, cy, Math.max(rx, 0.5), Math.max(ry, 0.5), 0, start, start + sweep, false);
  if (full) {
    ctx.moveTo(cx + innerRx * Math.cos(start), cy + innerRy * Math.sin(start));
    ctx.ellipse(cx, cy, Math.max(innerRx, 0.01), Math.max(innerRy, 0.01), 0, start + TAU, start, true);
    ctx.closePath();
    return;
  }
  if (arc.ratio > 0) {
    ctx.lineTo(cx + innerRx * Math.cos(start + sweep), cy + innerRy * Math.sin(start + sweep));
    ctx.ellipse(cx, cy, Math.max(innerRx, 0.01), Math.max(innerRy, 0.01), 0, start + sweep, start, true);
    ctx.closePath();
    return;
  }
  ctx.lineTo(cx, cy);
  ctx.closePath();
}

/** SVG 路径；用折线逼近，保证弧、扇环、整圈环都能被 path 表达。 */
export function ellipseArcPath(cx: number, cy: number, rx: number, ry: number, arc: EllipseArc): string {
  if (isFullEllipse(arc)) return '';
  const steps = Math.max(6, Math.ceil(arc.sweep / 2));
  const outer: string[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = ((arc.start + (arc.sweep * i) / steps) * Math.PI) / 180;
    outer.push(`${i === 0 ? 'M' : 'L'}${(cx + rx * Math.cos(t)).toFixed(3)} ${(cy + ry * Math.sin(t)).toFixed(3)}`);
  }
  if (arc.ratio <= 0) {
    outer.push(`L${cx.toFixed(3)} ${cy.toFixed(3)}Z`);
    return outer.join(' ');
  }
  const inner: string[] = [];
  for (let i = steps; i >= 0; i -= 1) {
    const t = ((arc.start + (arc.sweep * i) / steps) * Math.PI) / 180;
    inner.push(`L${(cx + rx * arc.ratio * Math.cos(t)).toFixed(3)} ${(cy + ry * arc.ratio * Math.sin(t)).toFixed(3)}`);
  }
  return `${outer.join(' ')} ${inner.join(' ')}Z`;
}

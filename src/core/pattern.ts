import type { Paint, PatternKind } from './types';

export type PatternPaint = Extract<Paint, { type: 'pattern' }>;

export const PATTERN_KINDS: Array<{ kind: PatternKind; label: string }> = [
  { kind: 'stripes', label: '条纹' },
  { kind: 'dots', label: '圆点' },
  { kind: 'grid', label: '网格' },
  { kind: 'checks', label: '棋盘' },
  { kind: 'diagonal', label: '斜纹' },
];

export function isPatternPaint(paint: Paint | undefined): paint is PatternPaint {
  return Boolean(paint && paint.type === 'pattern');
}

const KIND_SET = new Set<string>(PATTERN_KINDS.map((item) => item.kind));

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function normalizePatternKind(value: unknown): PatternKind {
  return typeof value === 'string' && KIND_SET.has(value) ? (value as PatternKind) : 'stripes';
}

/** 图案单元边长与内容粗细都夹在可绘制区间，避免 0 尺寸死循环。 */
export function patternGeometry(paint: PatternPaint): { period: number; gap: number; angle: number } {
  const period = clamp(finite(paint.patternSize, 24), 4, 512);
  const gap = clamp(finite(paint.patternGap, 6), 0.5, period);
  const angle = finite(paint.patternAngle, 0);
  return { period, gap, angle };
}

export function createPatternPaint(color: string, opacity: number): PatternPaint {
  return {
    type: 'pattern',
    color,
    opacity: clamp(finite(opacity, 1), 0, 1),
    patternKind: 'stripes',
    patternSize: 24,
    patternGap: 6,
    patternAngle: 0,
    background: '#FFFFFF',
  };
}

export function toPatternPaint(paint: Paint | undefined, fallbackColor: string): PatternPaint {
  if (isPatternPaint(paint)) return paint;
  return createPatternPaint(paint?.color ?? fallbackColor, paint?.opacity ?? 1);
}

/** 在给定 2D 上下文里画一个可无缝平铺的图案单元，边长按 period 缩放。 */
export function drawPatternTile(
  ctx: CanvasRenderingContext2D,
  paint: PatternPaint,
  period: number,
) {
  const { gap } = patternGeometry(paint);
  const fg = paint.color;
  const bg = paint.background || '#FFFFFF';
  const size = Math.max(2, period);
  ctx.save();
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = fg;
  switch (paint.patternKind) {
    case 'dots': {
      const radius = gap / 2;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, radius, 0, Math.PI * 2);
      ctx.fill();
      // 四角补半个点，平铺后连成完整圆点。
      for (const [cx, cy] of [
        [0, 0],
        [size, 0],
        [0, size],
        [size, size],
      ]) {
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'grid': {
      ctx.fillRect(0, 0, size, Math.max(1, gap));
      ctx.fillRect(0, 0, Math.max(1, gap), size);
      break;
    }
    case 'checks': {
      const half = size / 2;
      ctx.fillRect(0, 0, half, half);
      ctx.fillRect(half, half, half, half);
      break;
    }
    case 'diagonal': {
      ctx.lineWidth = Math.max(1, gap);
      ctx.strokeStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-size, size);
      ctx.lineTo(0, size * 2);
      ctx.moveTo(0, 0);
      ctx.lineTo(size, size);
      ctx.moveTo(size, 0);
      ctx.lineTo(size * 2, size);
      ctx.stroke();
      break;
    }
    default: {
      ctx.fillRect(0, 0, Math.max(1, gap), size);
    }
  }
  ctx.restore();
}

/** Canvas 里按图案单元生成离屏 tile，供 createPattern 平铺。 */
export function patternTileCanvas(paint: PatternPaint, scale: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const { period } = patternGeometry(paint);
  const size = Math.max(2, Math.round(period * Math.max(0.25, scale)));
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  drawPatternTile(ctx, paint, size);
  return canvas;
}

/** CSS 导出/预览用的背景简写；角度参与渐变方向，图案尺寸回落到背景尺寸。 */
export function patternCssBackground(paint: PatternPaint): { backgroundImage: string; backgroundSize: string } {
  const { period, gap, angle } = patternGeometry(paint);
  const fg = paint.color;
  const bg = paint.background || '#FFFFFF';
  const size = `${period}px ${period}px`;
  switch (paint.patternKind) {
    case 'dots': {
      const radius = Math.max(1, gap / 2);
      return {
        backgroundImage: `radial-gradient(circle at 50% 50%, ${fg} ${radius}px, ${bg} ${radius}px)`,
        backgroundSize: size,
      };
    }
    case 'grid':
      return {
        backgroundImage: `linear-gradient(90deg, ${fg} ${gap}px, transparent ${gap}px), linear-gradient(180deg, ${fg} ${gap}px, transparent ${gap}px)`,
        backgroundSize: size,
      };
    case 'checks':
      return {
        backgroundImage: `conic-gradient(${fg} 0 25%, ${bg} 0 50%, ${fg} 0 75%, ${bg} 0)`,
        backgroundSize: size,
      };
    case 'diagonal':
      return {
        backgroundImage: `repeating-linear-gradient(${angle + 45}deg, ${fg} 0 ${gap}px, ${bg} ${gap}px ${period}px)`,
        backgroundSize: 'auto',
      };
    default:
      return {
        backgroundImage: `repeating-linear-gradient(${angle + 90}deg, ${fg} 0 ${gap}px, ${bg} ${gap}px ${period}px)`,
        backgroundSize: 'auto',
      };
  }
}

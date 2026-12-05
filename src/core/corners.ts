export type CornerRadii = [number, number, number, number];

type RadiusSource = {
  cornerRadius: number;
  cornerRadii?: CornerRadii;
};

/** 四角顺序固定为左上、右上、右下、左下；缺省时回退到统一圆角。 */
export function cornerRadiiOf(node: RadiusSource): CornerRadii {
  const radii = node.cornerRadii;
  if (Array.isArray(radii) && radii.length === 4 && radii.every((value) => Number.isFinite(value))) {
    return [
      Math.max(0, radii[0]),
      Math.max(0, radii[1]),
      Math.max(0, radii[2]),
      Math.max(0, radii[3]),
    ];
  }
  const radius = Number.isFinite(node.cornerRadius) ? Math.max(0, node.cornerRadius) : 0;
  return [radius, radius, radius, radius];
}

export function hasCornerRadii(node: RadiusSource): boolean {
  return cornerRadiiOf(node).some((radius) => radius > 0);
}

/** 缩放到屏幕/导出坐标，并按短边限制单角半径，避免弧线互相穿插。 */
export function scaledCornerRadii(node: RadiusSource, scale: number, w: number, h: number): CornerRadii {
  const cap = Math.max(0, Math.min(w, h) / 2);
  const factor = Number.isFinite(scale) ? Math.max(0, scale) : 0;
  return cornerRadiiOf(node).map((radius) => Math.min(radius * factor, cap)) as CornerRadii;
}

/** 圆角平滑：0–100，0 为圆弧；数值越高控制柄越靠角点，外形越接近超椭圆。 */
export function cornerSmoothingOf(node: { cornerSmoothing?: number }): number {
  const value = Number(node.cornerSmoothing ?? 0);
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

/**
 * 平滑圆角矩形：每个角用三段控制柄的三次贝塞尔收口，两端切线仍沿直边，
 * 所以轮廓在切点处 G1 连续。smoothing=0 时等价于 0.5523 的圆弧近似。
 */
export function smoothedCornerPathData(
  x: number,
  y: number,
  w: number,
  h: number,
  radii: CornerRadii,
  smoothing: number,
  format: (value: number) => string = (value) => String(Number(value.toFixed(3))),
): string {
  const max = Math.max(0, Math.min(w, h) / 2);
  const [tl, tr, br, bl] = radii.map((radius) => Math.min(Math.max(0, radius), max));
  const s = Math.max(0, Math.min(100, smoothing)) / 100;
  const k = (radius: number) => radius * (0.5522847498 + 0.3477152502 * s);
  const f = format;
  const corner = (
    toX: number,
    toY: number,
    c1x: number,
    c1y: number,
    c2x: number,
    c2y: number,
    radius: number,
  ) =>
    radius > 0
      ? `C ${f(c1x)} ${f(c1y)} ${f(c2x)} ${f(c2y)} ${f(toX)} ${f(toY)}`
      : `L ${f(toX)} ${f(toY)}`;
  return [
    `M ${f(x + tl)} ${f(y)}`,
    `L ${f(x + w - tr)} ${f(y)}`,
    corner(x + w, y + tr, x + w - tr + k(tr), y, x + w, y + tr - k(tr), tr),
    `L ${f(x + w)} ${f(y + h - br)}`,
    corner(x + w - br, y + h, x + w, y + h - br + k(br), x + w - br + k(br), y + h, br),
    `L ${f(x + bl)} ${f(y + h)}`,
    corner(x, y + h - bl, x + bl - k(bl), y + h, x, y + h - bl + k(bl), bl),
    `L ${f(x)} ${f(y + tl)}`,
    corner(x + tl, y, x, y + tl - k(tl), x + tl - k(tl), y, tl),
    'Z',
  ].join(' ');
}

/** 给 SVG 用的圆角矩形路径；四角相同时调用方仍可走原生 rect 快路径。 */
export function cornerPathData(
  x: number,
  y: number,
  w: number,
  h: number,
  radii: CornerRadii,
  format: (value: number) => string = (value) => String(Number(value.toFixed(3))),
): string {
  const max = Math.max(0, Math.min(w, h) / 2);
  const [tl, tr, br, bl] = radii.map((radius) => Math.min(Math.max(0, radius), max));
  const f = format;
  return [
    `M ${f(x + tl)} ${f(y)}`,
    `L ${f(x + w - tr)} ${f(y)}`,
    tr > 0 ? `A ${f(tr)} ${f(tr)} 0 0 1 ${f(x + w)} ${f(y + tr)}` : `L ${f(x + w)} ${f(y + tr)}`,
    `L ${f(x + w)} ${f(y + h - br)}`,
    br > 0 ? `A ${f(br)} ${f(br)} 0 0 1 ${f(x + w - br)} ${f(y + h)}` : `L ${f(x + w - br)} ${f(y + h)}`,
    `L ${f(x + bl)} ${f(y + h)}`,
    bl > 0 ? `A ${f(bl)} ${f(bl)} 0 0 1 ${f(x)} ${f(y + h - bl)}` : `L ${f(x)} ${f(y + h - bl)}`,
    `L ${f(x)} ${f(y + tl)}`,
    tl > 0 ? `A ${f(tl)} ${f(tl)} 0 0 1 ${f(x + tl)} ${f(y)}` : `L ${f(x + tl)} ${f(y)}`,
    'Z',
  ].join(' ');
}

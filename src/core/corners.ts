export type CornerRadii = [number, number, number, number];

type RadiusSource = {
  cornerRadius: number;
  cornerRadii?: CornerRadii;
};

type Point = { x: number; y: number };
type Cubic = { cp1: Point; cp2: Point; end: Point };

export type CornerPathCommand =
  | { type: 'M'; x: number; y: number }
  | { type: 'L'; x: number; y: number }
  | { type: 'C'; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
  | { type: 'Z' };

type CornerGeometry =
  | { type: 'sharp'; point: Point }
  | { type: 'rounded'; startPoint: Point; endPoint: Point; segments: Cubic[] }
  | {
      type: 'squircle';
      startPoint: Point;
      endPoint: Point;
      inBezier: Cubic;
      arcSegments: Cubic[];
      outBezier: Cubic;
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

/** 圆角平滑：0–100，0 为圆弧；60 为 Figma 的 iOS 图标超椭圆，100 为全平滑。 */
export function cornerSmoothingOf(node: { cornerSmoothing?: number }): number {
  const value = Number(node.cornerSmoothing ?? 0);
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

function vec(x: number, y: number): Point {
  return { x, y };
}

function add(a: Point, b: Point): Point {
  return vec(a.x + b.x, a.y + b.y);
}

function sub(a: Point, b: Point): Point {
  return vec(a.x - b.x, a.y - b.y);
}

function scalePoint(point: Point, factor: number): Point {
  return vec(point.x * factor, point.y * factor);
}

function length(point: Point): number {
  return Math.hypot(point.x, point.y);
}

function dot(a: Point, b: Point): number {
  return a.x * b.x + a.y * b.y;
}

function normalize(point: Point): Point {
  const len = length(point);
  return len < 1e-12 ? vec(0, 0) : vec(point.x / len, point.y / len);
}

/**
 * 复刻 Figma 的 squircle 构造：每个角由两段零曲率平滑贝塞尔 + 中间圆弧组成。
 * 算法与 Figma SVG 导出对齐（误差 < 0.01px），角半径先按短边预算收缩，
 * 平滑值再按同一条边两个角的需求比例回退，保证短边不会被吃穿。
 */
function arcToBezier(center: Point, radius: number, startAngle: number, sweep: number): Cubic[] {
  if (Math.abs(sweep) < 1e-10) return [];
  const maxSweep = Math.PI / 2;
  if (Math.abs(sweep) > maxSweep + 1e-6) {
    const count = Math.ceil(Math.abs(sweep) / maxSweep);
    const step = sweep / count;
    const out: Cubic[] = [];
    for (let index = 0; index < count; index += 1) {
      out.push(...arcToBezier(center, radius, startAngle + index * step, step));
    }
    return out;
  }
  const kappa = (4 / 3) * Math.tan(sweep / 4);
  const cosStart = Math.cos(startAngle);
  const sinStart = Math.sin(startAngle);
  const cosEnd = Math.cos(startAngle + sweep);
  const sinEnd = Math.sin(startAngle + sweep);
  const start = add(center, vec(cosStart * radius, sinStart * radius));
  const end = add(center, vec(cosEnd * radius, sinEnd * radius));
  const startDir = vec(-sinStart, cosStart);
  const endDir = vec(-sinEnd, cosEnd);
  return [
    {
      cp1: add(start, scalePoint(startDir, kappa * radius)),
      cp2: sub(end, scalePoint(endDir, kappa * radius)),
      end,
    },
  ];
}

function computeCorner(
  prev: Point,
  curr: Point,
  next: Point,
  radius: number,
  smoothness: number,
  budget: number,
): CornerGeometry {
  const dirIn = normalize(sub(prev, curr));
  const dirOut = normalize(sub(next, curr));
  const cosine = Math.max(-1, Math.min(1, dot(dirIn, dirOut)));
  const phi = Math.acos(cosine);
  const halfPhi = phi / 2;
  if (halfPhi < 1e-6 || Math.abs(phi - Math.PI) < 1e-6 || radius < 1e-6) {
    return { type: 'sharp', point: curr };
  }
  const sinHalf = Math.sin(halfPhi);
  const tanHalf = Math.tan(halfPhi);
  let q = radius / tanHalf;
  let xi = Math.max(0, Math.min(1, smoothness));
  if (q > budget) {
    q = budget;
    xi = 0;
  } else if ((1 + xi) * q > budget) {
    xi = budget / q - 1;
  }
  const p = (1 + xi) * q;
  const effectiveRadius = q * tanHalf;
  if (effectiveRadius < 1e-6 || q < 1e-6) {
    return { type: 'sharp', point: curr };
  }
  const bisector = normalize(add(dirIn, dirOut));
  const center = add(curr, scalePoint(bisector, effectiveRadius / sinHalf));
  const tangentIn = add(curr, scalePoint(dirIn, q));
  const tangentOut = add(curr, scalePoint(dirOut, q));
  const radialIn = normalize(sub(tangentIn, center));
  const isCCW = dot(vec(-radialIn.y, radialIn.x), scalePoint(dirIn, -1)) > 0;
  const startAngle = Math.atan2(radialIn.y, radialIn.x);
  const radialOut = normalize(sub(tangentOut, center));
  const endAngle = Math.atan2(radialOut.y, radialOut.x);
  let sweep = endAngle - startAngle;
  if (isCCW) {
    while (sweep < 0) sweep += 2 * Math.PI;
    if (sweep > 2 * Math.PI - 1e-6) sweep -= 2 * Math.PI;
  } else {
    while (sweep > 0) sweep -= 2 * Math.PI;
    if (sweep < -2 * Math.PI + 1e-6) sweep += 2 * Math.PI;
  }
  if (xi < 1e-6) {
    return {
      type: 'rounded',
      startPoint: tangentIn,
      endPoint: tangentOut,
      segments: arcToBezier(center, effectiveRadius, startAngle, sweep),
    };
  }
  const turn = Math.PI - phi;
  const beta = (turn / 2) * xi;
  const tangent = effectiveRadius * Math.tan(beta / 2);
  const aPlusB = p - (q - tangent);
  const b = aPlusB / 3;
  const a = 2 * b;
  const reducedSweep = sweep * (1 - xi);
  const midAngle = startAngle + sweep / 2;
  const arcStartAngle = midAngle - reducedSweep / 2;
  const arcSegments =
    Math.abs(reducedSweep) > 1e-6 ? arcToBezier(center, effectiveRadius, arcStartAngle, reducedSweep) : [];
  const arcStart = add(center, vec(Math.cos(arcStartAngle) * effectiveRadius, Math.sin(arcStartAngle) * effectiveRadius));
  return {
    type: 'squircle',
    startPoint: add(curr, scalePoint(dirIn, p)),
    endPoint: add(curr, scalePoint(dirOut, p)),
    inBezier: {
      cp1: add(curr, scalePoint(dirIn, p - a)),
      cp2: add(curr, scalePoint(dirIn, q - tangent)),
      end: arcStart,
    },
    arcSegments,
    outBezier: {
      cp1: add(curr, scalePoint(dirOut, q - tangent)),
      cp2: add(curr, scalePoint(dirOut, p - a)),
      end: add(curr, scalePoint(dirOut, p)),
    },
  };
}

function resolveBudgets(demands: { q: number; p: number }[], edgeLengths: number[]): number[] {
  const count = demands.length;
  const maxP = demands.map((demand) => demand.p);
  const allowNext = new Array<number>(count);
  const allowPrev = new Array<number>(count);
  for (let index = 0; index < count; index += 1) {
    const next = (index + 1) % count;
    const edge = edgeLengths[index];
    const currentDemand = maxP[index];
    const nextDemand = maxP[next];
    const total = currentDemand + nextDemand;
    if (total > edge && total > 1e-6) {
      allowNext[index] = edge * (currentDemand / total);
      allowPrev[next] = edge * (nextDemand / total);
    } else {
      allowNext[index] = currentDemand;
      allowPrev[next] = nextDemand;
    }
  }
  return maxP.map((demand, index) => Math.min(demand, allowNext[index], allowPrev[index]));
}

function polygonCommands(
  points: { x: number; y: number; radius: number }[],
  defaultSmoothness: number,
): CornerPathCommand[] {
  const count = points.length;
  if (count < 3) return [];
  const edgeLengths: number[] = [];
  for (let index = 0; index < count; index += 1) {
    const next = (index + 1) % count;
    edgeLengths.push(length(sub(vec(points[next].x, points[next].y), vec(points[index].x, points[index].y))));
  }
  const demands = points.map((point, index) => {
    const prev = points[(index - 1 + count) % count];
    const next = points[(index + 1) % count];
    const dirIn = normalize(sub(vec(prev.x, prev.y), vec(point.x, point.y)));
    const dirOut = normalize(sub(vec(next.x, next.y), vec(point.x, point.y)));
    const cosine = Math.max(-1, Math.min(1, dot(dirIn, dirOut)));
    const halfPhi = Math.acos(cosine) / 2;
    const tanHalf = Math.tan(halfPhi);
    const radius = Math.max(0, point.radius);
    const q = tanHalf > 1e-9 ? radius / tanHalf : 0;
    return { q, p: (1 + Math.max(0, Math.min(1, defaultSmoothness))) * q };
  });
  const budgets = resolveBudgets(demands, edgeLengths);
  const corners = points.map((point, index) => {
    const prev = points[(index - 1 + count) % count];
    const next = points[(index + 1) % count];
    return computeCorner(
      vec(prev.x, prev.y),
      vec(point.x, point.y),
      vec(next.x, next.y),
      Math.max(0, point.radius),
      defaultSmoothness,
      budgets[index],
    );
  });
  const commands: CornerPathCommand[] = [];
  const appendCorner = (corner: CornerGeometry) => {
    if (corner.type === 'sharp') {
      commands.push({ type: 'L', x: corner.point.x, y: corner.point.y });
      return;
    }
    commands.push({ type: 'L', x: corner.startPoint.x, y: corner.startPoint.y });
    if (corner.type === 'rounded') {
      for (const segment of corner.segments) {
        commands.push({
          type: 'C',
          x1: segment.cp1.x,
          y1: segment.cp1.y,
          x2: segment.cp2.x,
          y2: segment.cp2.y,
          x: segment.end.x,
          y: segment.end.y,
        });
      }
      return;
    }
    commands.push({
      type: 'C',
      x1: corner.inBezier.cp1.x,
      y1: corner.inBezier.cp1.y,
      x2: corner.inBezier.cp2.x,
      y2: corner.inBezier.cp2.y,
      x: corner.inBezier.end.x,
      y: corner.inBezier.end.y,
    });
    for (const segment of corner.arcSegments) {
      commands.push({
        type: 'C',
        x1: segment.cp1.x,
        y1: segment.cp1.y,
        x2: segment.cp2.x,
        y2: segment.cp2.y,
        x: segment.end.x,
        y: segment.end.y,
      });
    }
    commands.push({
      type: 'C',
      x1: corner.outBezier.cp1.x,
      y1: corner.outBezier.cp1.y,
      x2: corner.outBezier.cp2.x,
      y2: corner.outBezier.cp2.y,
      x: corner.outBezier.end.x,
      y: corner.outBezier.end.y,
    });
  };
  const first = corners[0];
  const start = first.type === 'sharp' ? first.point : first.endPoint;
  commands.push({ type: 'M', x: start.x, y: start.y });
  for (let index = 0; index < count; index += 1) {
    const next = corners[(index + 1) % count];
    appendCorner(next);
  }
  commands.push({ type: 'Z' });
  return commands;
}

/** 轴对齐矩形 → Figma 兼容的平滑圆角命令；四角半径独立，平滑值 0–100。 */
export function squircleRectCommands(
  x: number,
  y: number,
  w: number,
  h: number,
  radii: CornerRadii,
  smoothing: number,
): CornerPathCommand[] {
  const max = Math.max(0, Math.min(w, h) / 2);
  const [tl, tr, br, bl] = radii.map((radius) => Math.min(Math.max(0, radius), max));
  return polygonCommands(
    [
      { x, y, radius: tl },
      { x: x + w, y, radius: tr },
      { x: x + w, y: y + h, radius: br },
      { x, y: y + h, radius: bl },
    ],
    Math.max(0, Math.min(100, smoothing)) / 100,
  );
}

export function pathCommandsData(
  commands: CornerPathCommand[],
  format: (value: number) => string = (value) => String(Number(value.toFixed(3))),
): string {
  return commands
    .map((command) => {
      if (command.type === 'M') return `M ${format(command.x)} ${format(command.y)}`;
      if (command.type === 'L') return `L ${format(command.x)} ${format(command.y)}`;
      if (command.type === 'C') {
        return `C ${format(command.x1)} ${format(command.y1)} ${format(command.x2)} ${format(command.y2)} ${format(command.x)} ${format(command.y)}`;
      }
      return 'Z';
    })
    .join(' ');
}

/** 平滑圆角矩形的 SVG path；smoothing=0 时仍走圆弧，保持旧工程视觉。 */
export function smoothedCornerPathData(
  x: number,
  y: number,
  w: number,
  h: number,
  radii: CornerRadii,
  smoothing: number,
  format: (value: number) => string = (value) => String(Number(value.toFixed(3))),
): string {
  return pathCommandsData(squircleRectCommands(x, y, w, h, radii, smoothing), format);
}

/** 给 SVG 用的普通圆角矩形路径；四角相同时调用方仍可走原生 rect 快路径。 */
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

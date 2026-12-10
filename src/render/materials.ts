import type { SceneNode } from '../core/types';
import { activeMaterials, glassFeather, type MaterialLayer } from '../core/materials';

export type TraceMaterialShape = (ctx: CanvasRenderingContext2D) => void;

/** 系统「减少透明效果」时，玻璃统一走实心回退（规范第七节优先级 3）。 */
let systemSolidGlass = false;
let systemSolidBound = false;

function refreshSystemSolidGlass(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    const query = window.matchMedia('(prefers-reduced-transparency: reduce)');
    systemSolidGlass = query.matches;
    if (!systemSolidBound) {
      systemSolidBound = true;
      query.addEventListener?.('change', () => {
        systemSolidGlass = query.matches;
      });
    }
  } catch {
    systemSolidGlass = false;
  }
  return systemSolidGlass;
}

/** 手势中复用的两块画布：避免每帧新建 canvas 触发 GC 抖动。 */
let gestureMaskCanvas: HTMLCanvasElement | null = null;
let gestureLayerCanvas: HTMLCanvasElement | null = null;

function gestureCanvas(current: HTMLCanvasElement | null, width: number, height: number): HTMLCanvasElement {
  const canvas = current ?? document.createElement('canvas');
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  } else {
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, width, height);
  }
  return canvas;
}

/** 只填形状，不读像素：手势帧里当 alpha 遮罩用，省掉 getImageData 与两遍距离场。 */
function buildMaskCanvas(
  width: number,
  height: number,
  trace: TraceMaterialShape,
  x: number,
  y: number,
  pixelScale: number,
): HTMLCanvasElement {
  const canvas = gestureCanvas(gestureMaskCanvas, width, height);
  gestureMaskCanvas = canvas;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.setTransform(pixelScale, 0, 0, pixelScale, -x * pixelScale, -y * pixelScale);
  ctx.fillStyle = '#FFFFFF';
  trace(ctx);
  ctx.fill();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return canvas;
}

interface MaskField {
  width: number;
  height: number;
  inside: Uint8Array;
  coverage: Float32Array;
  distance: Float32Array;
  edge: number;
  canvas: HTMLCanvasElement;
}

function rgba(hex: string): [number, number, number] {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return [255, 255, 255];
  return [
    parseInt(match[1].slice(0, 2), 16),
    parseInt(match[1].slice(2, 4), 16),
    parseInt(match[1].slice(4, 6), 16),
  ];
}

function clampByte(value: number): number {
  return value < 0 ? 0 : value > 255 ? 255 : value;
}

function buildMask(width: number, height: number, trace: TraceMaterialShape, x: number, y: number, dpr: number): MaskField {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      width,
      height,
      inside: new Uint8Array(width * height),
      coverage: new Float32Array(width * height),
      distance: new Float32Array(width * height),
      edge: 1,
      canvas,
    };
  }
  ctx.setTransform(dpr, 0, 0, dpr, -x * dpr, -y * dpr);
  ctx.fillStyle = '#FFFFFF';
  trace(ctx);
  ctx.fill();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const data = ctx.getImageData(0, 0, width, height).data;
  const count = width * height;
  const inside = new Uint8Array(count);
  const coverage = new Float32Array(count);
  const distance = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const alpha = data[i * 4 + 3];
    const cover = alpha / 255;
    coverage[i] = cover;
    // 用覆盖率而不是硬阈值参与抗锯齿；距离场仍只传播实心区域。
    inside[i] = cover > 0.02 ? 1 : 0;
    distance[i] = cover > 0.5 ? 1e6 : 0;
  }
  // 两遍倒角距离：足够快，只用于边缘高光与折射衰减，不再拿来算法线。
  for (let yAxis = 0; yAxis < height; yAxis += 1) {
    for (let xAxis = 0; xAxis < width; xAxis += 1) {
      const i = yAxis * width + xAxis;
      if (!inside[i]) continue;
      let best = distance[i];
      if (xAxis > 0) best = Math.min(best, distance[i - 1] + 1);
      if (yAxis > 0) best = Math.min(best, distance[i - width] + 1);
      if (xAxis > 0 && yAxis > 0) best = Math.min(best, distance[i - width - 1] + 1.4142);
      if (xAxis + 1 < width && yAxis > 0) best = Math.min(best, distance[i - width + 1] + 1.4142);
      distance[i] = best;
    }
  }
  for (let yAxis = height - 1; yAxis >= 0; yAxis -= 1) {
    for (let xAxis = width - 1; xAxis >= 0; xAxis -= 1) {
      const i = yAxis * width + xAxis;
      if (!inside[i]) continue;
      let best = distance[i];
      if (xAxis + 1 < width) best = Math.min(best, distance[i + 1] + 1);
      if (yAxis + 1 < height) best = Math.min(best, distance[i + width] + 1);
      if (xAxis + 1 < width && yAxis + 1 < height) best = Math.min(best, distance[i + width + 1] + 1.4142);
      if (xAxis > 0 && yAxis + 1 < height) best = Math.min(best, distance[i + width - 1] + 1.4142);
      distance[i] = best;
    }
  }
  const edge = Math.max(1.5, Math.min(6, Math.min(width, height) / 160));
  return { width, height, inside, coverage, distance, edge, canvas };
}

function backdropPixels(
  backdrop: HTMLCanvasElement,
  x: number,
  y: number,
  sourceWidth: number,
  sourceHeight: number,
  width: number,
  height: number,
  pad: number,
): ImageData | null {
  const targetWidth = width + pad * 2;
  const targetHeight = height + pad * 2;
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  // 快照按「mask 像素 / 屏幕像素」放大，补边同样换算成屏幕像素，保证 1 mask px 对齐 1 采样点。
  const scale = width / Math.max(1, sourceWidth);
  const padDevice = pad / scale;
  const x0 = x - padDevice;
  const y0 = y - padDevice;
  const w0 = sourceWidth + padDevice * 2;
  const h0 = sourceHeight + padDevice * 2;
  const sx = Math.max(0, Math.min(backdrop.width - 1, x0));
  const sy = Math.max(0, Math.min(backdrop.height - 1, y0));
  const sw = Math.max(1, Math.min(w0 - (sx - x0), backdrop.width - sx));
  const sh = Math.max(1, Math.min(h0 - (sy - y0), backdrop.height - sy));
  const dx = (sx - x0) * scale;
  const dy = (sy - y0) * scale;
  ctx.fillStyle = '#191817';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  // 缩放采样本身是双线性；先轻微柔化，避免把画布网格或边缘采样带放大成竖纹。
  ctx.filter = 'blur(1.4px)';
  ctx.drawImage(backdrop, sx, sy, sw, sh, dx, dy, sw * scale, sh * scale);
  ctx.filter = 'none';
  return ctx.getImageData(0, 0, targetWidth, targetHeight);
}

function sample(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
  channel: number,
): number {
  const px = Math.floor(x);
  const py = Math.floor(y);
  const fx = x - px;
  const fy = y - py;
  const x0 = px < 0 ? 0 : px >= width ? width - 1 : px;
  const y0 = py < 0 ? 0 : py >= height ? height - 1 : py;
  const x1 = px + 1 < 0 ? 0 : px + 1 >= width ? width - 1 : px + 1;
  const y1 = py + 1 < 0 ? 0 : py + 1 >= height ? height - 1 : py + 1;
  const a = data[(y0 * width + x0) * 4 + channel];
  const b = data[(y0 * width + x1) * 4 + channel];
  const c = data[(y1 * width + x0) * 4 + channel];
  const d = data[(y1 * width + x1) * 4 + channel];
  return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
}

/** 覆盖率滑动平均：外法线靠它的梯度算，任何形状都连续，不会出现八方向刻面。 */
function buildBlurredCoverage(coverage: Float32Array, width: number, height: number, radius: number): Float32Array {
  const tmp = new Float32Array(coverage.length);
  const out = new Float32Array(coverage.length);
  const win = radius * 2 + 1;
  for (let yAxis = 0; yAxis < height; yAxis += 1) {
    const row = yAxis * width;
    let sum = 0;
    for (let k = -radius; k <= radius; k += 1) sum += coverage[row + Math.min(width - 1, Math.max(0, k))];
    tmp[row] = sum / win;
    for (let xAxis = 1; xAxis < width; xAxis += 1) {
      sum += coverage[row + Math.min(width - 1, xAxis + radius)] - coverage[row + Math.max(0, xAxis - radius - 1)];
      tmp[row + xAxis] = sum / win;
    }
  }
  for (let xAxis = 0; xAxis < width; xAxis += 1) {
    let sum = 0;
    for (let k = -radius; k <= radius; k += 1) sum += tmp[Math.min(height - 1, Math.max(0, k)) * width + xAxis];
    out[xAxis] = sum / win;
    for (let yAxis = 1; yAxis < height; yAxis += 1) {
      sum += tmp[Math.min(height - 1, yAxis + radius) * width + xAxis] - tmp[Math.max(0, yAxis - radius - 1) * width + xAxis];
      out[yAxis * width + xAxis] = sum / win;
    }
  }
  return out;
}

/**
 * 液态玻璃：边缘沿外法线弯折背景（真折射）+ 极低模糊 + 提饱和提亮，
 * 只在内侧 1–4px 做随光向变化的镜面高光/背光压暗，靠它撑立体感，
 * 不再整块压黑、不再有暗角。深色羽化默认全关，需要灵动岛那种顶黑时再手动开。
 */
function liquidGlass(
  ctx: CanvasRenderingContext2D,
  mask: MaskField,
  backdrop: ImageData | null,
  layer: MaterialLayer,
  pixelScale: number,
  padX: number,
  padY: number,
  viewScale: number,
): void {
  const { width, height, inside, distance, coverage } = mask;
  const feather = glassFeather(layer);
  const refract = typeof layer.refract === 'number' ? Math.min(3, Math.max(0, layer.refract)) : 1.2;
  const edgeCss = typeof layer.edgeWidth === 'number' ? Math.min(64, Math.max(4, layer.edgeWidth)) : 22;
  const edgeBand = Math.max(3, edgeCss * pixelScale);
  // 折射强度跟边宽绑定：边带越厚，放大位移越明显。
  const saturate = typeof layer.saturate === 'number' ? Math.min(2.5, Math.max(1, layer.saturate)) : 1.55;
  const brightness = 1.06;
  // 规范：模糊必须很小，一大就变成磨砂。
  const blur = Math.max(0.4, (0.6 + layer.roughness * 2.2) * pixelScale);
  const [tr, tg, tb] = rgba(layer.tint);
  const tint = layer.tintStrength;
  const highlight = layer.highlight;
  const solid = layer.solid === true || refreshSystemSolidGlass();
  const bg = solid ? null : backdrop?.data;
  const bgW = backdrop?.width ?? width;
  const bgH = backdrop?.height ?? height;
  const smooth = buildBlurredCoverage(coverage, width, height, Math.max(2, Math.round(edgeBand * 0.35)));
  const output = ctx.createImageData(width, height);
  const data = output.data;
  const lightAngle = (layer.angle * Math.PI) / 180;
  const lightX = Math.cos(lightAngle);
  const lightY = Math.sin(lightAngle);

  for (let yAxis = 0; yAxis < height; yAxis += 1) {
    for (let xAxis = 0; xAxis < width; xAxis += 1) {
      const i = yAxis * width + xAxis;
      if (!inside[i]) continue;
      const d = distance[i];
      const band = d < edgeBand ? 1 - d / edgeBand : 0;

      // 外法线：覆盖率梯度指向内部，取反即朝外；模糊过所以任何形状都平滑。
      let nx = 0;
      let ny = 0;
      if (band > 0) {
        const xm = smooth[i - (xAxis > 0 ? 1 : 0)];
        const xp = smooth[i + (xAxis + 1 < width ? 1 : 0)];
        const ym = smooth[i - (yAxis > 0 ? width : 0)];
        const yp = smooth[i + (yAxis + 1 < height ? width : 0)];
        const gx = xp - xm;
        const gy = yp - ym;
        const len = Math.hypot(gx, gy);
        if (len > 1e-6) {
          nx = -gx / len;
          ny = -gy / len;
        }
      }

      let r: number;
      let g: number;
      let b: number;

      if (bg) {
        // 边缘只把折射收到 35%（而不是 0）：玻璃边缘本来就该有明显厚度，
        // 完全收 0 会让形状和背景之间出现一道「剪纸」硬口。
        const edgeT = Math.min(1, d / Math.max(1.5, 3.2 * pixelScale));
        const edgeFade = 0.35 + 0.65 * (edgeT * edgeT * (3 - 2 * edgeT));
        // 只在最外侧几个像素做很窄的法线弯折：能看出玻璃有厚度，又不会挤出一圈宽色环。
        const bend = refract * edgeBand * 0.7 * Math.pow(band, 2.8) * edgeFade;
        // 凸透镜放大：靠近边缘时，看到的是更靠外的背景（条纹被明显推出去），这是玻璃「厚」的观感来源，
        // 且位移随位置连续变化，不会像纯法线位移那样把边缘切出硬口。
        const mag = 1 + 0.26 * refract * Math.pow(band, 2.2) * edgeFade;
        const cx = width * 0.5 + (xAxis - width * 0.5) / mag + nx * bend;
        const cy = height * 0.5 + (yAxis - height * 0.5) / mag + ny * bend;
        const bx = cx + padX;
        const by = cy + padY;
        r = 0;
        g = 0;
        b = 0;
        for (let tap = 0; tap < 5; tap += 1) {
          const angle = (tap / 5) * Math.PI * 2;
          const sx = bx + Math.cos(angle) * blur;
          const sy = by + Math.sin(angle) * blur;
          r += sample(bg, bgW, bgH, sx, sy, 0);
          g += sample(bg, bgW, bgH, sx, sy, 1);
          b += sample(bg, bgW, bgH, sx, sy, 2);
        }
        r /= 5;
        g /= 5;
        b /= 5;
        // 清透感：高饱和 + 轻微提亮，而不是靠大模糊压成灰。
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        r = (lum + (r - lum) * saturate) * brightness;
        g = (lum + (g - lum) * saturate) * brightness;
        b = (lum + (b - lum) * saturate) * brightness;
        // 色散只作用在最外一圈。
        const fringe = band * layer.dispersion * 4 * pixelScale;
        if (fringe > 0.35) {
          r = sample(bg, bgW, bgH, xAxis + padX - fringe, yAxis + padY, 0) * 0.15 + r * 0.85;
          b = sample(bg, bgW, bgH, xAxis + padX + fringe, yAxis + padY, 2) * 0.15 + b * 0.85;
        }
        if (layer.grain > 0) {
          const hash = Math.sin(xAxis * 12.9898 + yAxis * 78.233) * 43758.5453;
          const noise = (hash - Math.floor(hash) - 0.5) * layer.grain * 4;
          r += noise;
          g += noise;
          b += noise;
        }
      } else {
        // 实心回退：不读背景，用染色直接铺，只保留内侧立体高光。
        r = tr;
        g = tg;
        b = tb;
      }

      r = r * (1 - tint) + tr * tint;
      g = g * (1 - tint) + tg * tint;
      b = b * (1 - tint) + tb * tint;

      // 不画任何一圈可见的亮边：真实玻璃的边界是靠折射错位和极轻受光交待的，
      // 只在内侧几个屏幕像素里做很淡的方向性提亮，淡到看不出「环」。
      const screenPx = Math.max(0.2, viewScale);
      const rimSoft = Math.max(0, 1 - d / Math.max(2.5, 9 / screenPx));
      const dir = nx * lightX + ny * lightY;
      const spec = 0;
      const backShade = Math.pow(rimSoft, 2.2) * Math.max(0, -dir) * 0.03 * highlight;
      r *= 1 - backShade;
      g *= 1 - backShade;
      b *= 1 - backShade;
      r += 255 * spec;
      g += 255 * spec;
      b += 255 * spec;

      // 深色羽化：默认关（start/floor 全 0），只有手动选灵动岛那种顶黑档才生效。
      if (feather.start > 0 || feather.floor > 0) {
        const ratio = (yAxis + 0.5) / height;
        let shade: number;
        if (ratio <= feather.anchor) shade = feather.start;
        else if (ratio >= feather.anchor + feather.spread) shade = feather.floor;
        else {
          const u = (ratio - feather.anchor) / feather.spread;
          const eased = u * u * (3 - 2 * u);
          shade = feather.floor + (feather.start - feather.floor) * Math.pow(1 - eased, feather.gamma);
        }
        const keep = 1 - shade;
        r *= keep;
        g *= keep;
        b *= keep;
      }

      const offset = i * 4;
      data[offset] = clampByte(r);
      data[offset + 1] = clampByte(g);
      data[offset + 2] = clampByte(b);
      data[offset + 3] = Math.round(coverage[i] * 255);
    }
  }
  ctx.putImageData(output, 0, 0);
}

function frosted(
  ctx: CanvasRenderingContext2D,
  backdrop: ImageData | null,
  layer: MaterialLayer,
  width: number,
  height: number,
  unit: number,
): void {
  const [tr, tg, tb] = rgba(layer.tint);
  const tint = layer.tintStrength;
  const grain = layer.grain;
  const image = ctx.createImageData(width, height);
  const data = image.data;
  const bg = backdrop?.data;
  for (let yAxis = 0; yAxis < height; yAxis += 1) {
    for (let xAxis = 0; xAxis < width; xAxis += 1) {
      const i = (yAxis * width + xAxis) * 4;
      const radius = Math.max(1, layer.roughness * 12 * unit);
      let r = 0;
      let g = 0;
      let b = 0;
      if (bg) {
        for (let tap = 0; tap < 5; tap += 1) {
          const angle = (tap / 5) * Math.PI * 2;
          r += sample(bg, width, height, xAxis + Math.cos(angle) * radius, yAxis + Math.sin(angle) * radius, 0);
          g += sample(bg, width, height, xAxis + Math.cos(angle) * radius, yAxis + Math.sin(angle) * radius, 1);
          b += sample(bg, width, height, xAxis + Math.cos(angle) * radius, yAxis + Math.sin(angle) * radius, 2);
        }
        r /= 5;
        g /= 5;
        b /= 5;
      } else {
        r = 54;
        g = 52;
        b = 48;
      }
      r = r * (1 - tint) + tr * tint;
      g = g * (1 - tint) + tg * tint;
      b = b * (1 - tint) + tb * tint;
      const noise = (((xAxis * 73856093) ^ (yAxis * 19349663)) % 23) / 23 - 0.5;
      const grainValue = noise * 255 * grain * 0.34;
      data[i] = clampByte(r + grainValue);
      data[i + 1] = clampByte(g + grainValue);
      data[i + 2] = clampByte(b + grainValue);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}

function brushedMetal(ctx: CanvasRenderingContext2D, layer: MaterialLayer, width: number, height: number, unit: number): void {
  const [tr, tg, tb] = rgba(layer.tint);
  const angle = (layer.angle * Math.PI) / 180;
  const gradient = ctx.createLinearGradient(0, 0, Math.cos(angle) * width, Math.sin(angle) * height);
  gradient.addColorStop(0, `rgb(${clampByte(tr + 58)},${clampByte(tg + 58)},${clampByte(tb + 58)})`);
  gradient.addColorStop(0.32, `rgb(${clampByte(tr - 24)},${clampByte(tg - 24)},${clampByte(tb - 24)})`);
  gradient.addColorStop(0.56, `rgb(${clampByte(tr + 34)},${clampByte(tg + 34)},${clampByte(tb + 34)})`);
  gradient.addColorStop(0.8, `rgb(${clampByte(tr - 32)},${clampByte(tg - 32)},${clampByte(tb - 32)})`);
  gradient.addColorStop(1, `rgb(${clampByte(tr + 20)},${clampByte(tg + 20)},${clampByte(tb + 20)})`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  const step = Math.max(1, Math.round((2.2 - layer.scale * 0.1) * unit));
  ctx.globalAlpha = 0.16 + layer.grain * 0.2;
  for (let yAxis = 0; yAxis < height; yAxis += step) {
    const wave = Math.sin((yAxis / Math.max(1, height)) * Math.PI * 8 + layer.angle * 0.03);
    ctx.fillStyle = wave > 0 ? 'rgba(255,255,255,0.22)' : 'rgba(30,30,32,0.2)';
    ctx.fillRect(0, yAxis, width, 1);
  }
  ctx.globalAlpha = layer.highlight * 0.18;
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillRect(0, 0, width, Math.max(1, height * 0.08));
  ctx.globalAlpha = 1;
}

function holographic(ctx: CanvasRenderingContext2D, layer: MaterialLayer, width: number, height: number, unit: number): void {
  const [tr, tg, tb] = rgba(layer.tint);
  const angle = (layer.angle * Math.PI) / 180;
  const gradient = ctx.createLinearGradient(0, 0, Math.cos(angle) * width, Math.sin(angle) * height);
  gradient.addColorStop(0, `rgba(${tr}, ${tg}, ${tb}, 0.18)`);
  gradient.addColorStop(0.18, 'rgba(255,110,199,0.72)');
  gradient.addColorStop(0.36, 'rgba(255,228,94,0.7)');
  gradient.addColorStop(0.54, 'rgba(110,242,255,0.72)');
  gradient.addColorStop(0.72, 'rgba(139,123,255,0.7)');
  gradient.addColorStop(1, 'rgba(255,110,199,0.64)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  const period = Math.max(2, layer.scale * 3 * unit);
  ctx.globalAlpha = 0.22 + layer.grain * 0.3;
  for (let xAxis = -height; xAxis < width; xAxis += period) {
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(xAxis, 0);
    ctx.lineTo(xAxis + height, height);
    ctx.stroke();
  }
  ctx.globalAlpha = layer.highlight * 0.1;
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillRect(0, 0, width, height * 0.18);
  ctx.globalAlpha = 1;
}

function ceramic(ctx: CanvasRenderingContext2D, layer: MaterialLayer, width: number, height: number): void {
  const [tr, tg, tb] = rgba(layer.tint);
  const tint = Math.max(0.1, layer.tintStrength);
  ctx.fillStyle = `rgba(${clampByte(tr + 20)},${clampByte(tg + 20)},${clampByte(tb + 20)},${tint})`;
  ctx.fillRect(0, 0, width, height);
  const glow = ctx.createRadialGradient(width * 0.3, height * 0.22, 0, width * 0.5, height * 0.5, Math.max(width, height) * 0.8);
  glow.addColorStop(0, `rgba(255,255,255,${0.36 * layer.highlight})`);
  glow.addColorStop(0.6, 'rgba(255,255,255,0)');
  glow.addColorStop(1, `rgba(${clampByte(tr - 42)},${clampByte(tg - 46)},${clampByte(tb - 52)},0.5)`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
  const count = Math.floor((width * height) / 900) * layer.grain;
  ctx.globalAlpha = 0.2;
  for (let point = 0; point < count; point += 1) {
    const xAxis = ((point * 977) % width) / 1;
    const yAxis = ((point * 1867) % height) / 1;
    ctx.fillStyle = point % 2 ? 'rgba(255,255,255,0.2)' : 'rgba(38,32,24,0.18)';
    ctx.fillRect(xAxis, yAxis, 1, 1);
  }
  ctx.globalAlpha = 1;
}

function neon(ctx: CanvasRenderingContext2D, mask: MaskField, layer: MaterialLayer, unit: number): void {
  const [tr, tg, tb] = rgba(layer.tint);
  const output = ctx.createImageData(mask.width, mask.height);
  const data = output.data;
  const coreWidth = Math.max(1, 2.5 * unit);
  const glowWidth = Math.max(2, 15 * unit);
  for (let yAxis = 0; yAxis < mask.height; yAxis += 1) {
    for (let xAxis = 0; xAxis < mask.width; xAxis += 1) {
      const i = yAxis * mask.width + xAxis;
      if (!mask.inside[i]) continue;
      const d = mask.distance[i];
      const core = Math.exp(-d / coreWidth);
      const glow = Math.exp(-d / glowWidth);
      const value = core * 1.15 + glow * 0.8;
      const alpha = Math.round(Math.min(1, core * 0.95 + glow * 0.7) * 255);
      const offset = i * 4;
      data[offset] = clampByte(tr + value * 145);
      data[offset + 1] = clampByte(tg + value * 135);
      data[offset + 2] = clampByte(tb + value * 155);
      data[offset + 3] = alpha;
    }
  }
  ctx.putImageData(output, 0, 0);
}

function paper(ctx: CanvasRenderingContext2D, layer: MaterialLayer, width: number, height: number): void {
  const [tr, tg, tb] = rgba(layer.tint);
  const tint = Math.max(0.08, layer.tintStrength);
  ctx.fillStyle = `rgba(${tr},${tg},${tb},${tint})`;
  ctx.fillRect(0, 0, width, height);
  ctx.globalAlpha = 0.16 + layer.grain * 0.24;
  for (let line = 0; line < 180; line += 1) {
    const yAxis = (line * 37) % height;
    const xAxis = (line * 71) % width;
    ctx.fillStyle = line % 3 === 0 ? 'rgba(255,255,255,0.25)' : 'rgba(78,65,48,0.2)';
    ctx.fillRect(xAxis, yAxis, Math.max(4, width * 0.06), 1);
  }
  const vignette = ctx.createRadialGradient(width * 0.5, height * 0.45, 0, width * 0.5, height * 0.5, Math.max(width, height) * 0.8);
  vignette.addColorStop(0, 'rgba(255,255,255,0.1)');
  vignette.addColorStop(1, 'rgba(48,36,22,0.28)');
  ctx.globalAlpha = 0.7;
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
  ctx.globalAlpha = 1;
}

function caustic(
  ctx: CanvasRenderingContext2D,
  mask: MaskField,
  backdrop: ImageData | null,
  layer: MaterialLayer,
  width: number,
  height: number,
  unit: number,
  pixelScale: number,
  padX: number,
  padY: number,
  viewScale: number,
): void {
  liquidGlass(ctx, mask, backdrop, { ...layer, tint: '#D8F4FF', tintStrength: 0.1, depth: 52, dispersion: 0.8, highlight: 1.4 }, pixelScale, padX, padY, viewScale);
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = 0.32;
  for (let band = 0; band < 7; band += 1) {
    ctx.beginPath();
    for (let xAxis = 0; xAxis <= width; xAxis += 6) {
      const yAxis =
        height * (0.18 + band * 0.11) +
        Math.sin(xAxis / Math.max(8, width * 0.06) + band * 1.7) * height * 0.07 +
        Math.sin(xAxis / Math.max(5, width * 0.025) + band) * height * 0.025;
      if (xAxis === 0) ctx.moveTo(xAxis, yAxis);
      else ctx.lineTo(xAxis, yAxis);
    }
    ctx.strokeStyle = band % 2 ? 'rgba(168,255,255,0.55)' : 'rgba(255,255,255,0.4)';
    ctx.lineWidth = Math.max(1, (2 + band * 0.4) * unit);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

function drawOneMaterial(
  ctx: CanvasRenderingContext2D,
  layer: MaterialLayer,
  mask: MaskField,
  backdrop: ImageData | null,
  width: number,
  height: number,
  unit: number,
  pixelScale: number,
  padX: number,
  padY: number,
  viewScale: number,
): void {
  switch (layer.kind) {
    case 'liquid-glass':
      liquidGlass(ctx, mask, backdrop, layer, pixelScale, padX, padY, viewScale);
      break;
    case 'frosted-acrylic':
      frosted(ctx, backdrop, layer, width, height, unit);
      break;
    case 'brushed-metal':
      brushedMetal(ctx, layer, width, height, unit);
      break;
    case 'holographic-foil':
      holographic(ctx, layer, width, height, unit);
      break;
    case 'ceramic-clay':
      ceramic(ctx, layer, width, height);
      break;
    case 'neon-tube':
      neon(ctx, mask, layer, unit);
      break;
    case 'paper-ink':
      paper(ctx, layer, width, height);
      break;
    case 'caustic-glass':
      caustic(ctx, mask, backdrop, layer, width, height, unit, pixelScale, padX, padY, viewScale);
      break;
    default:
      break;
  }
}

/**
 * 在节点内容画完之后叠材质。液态玻璃会读取节点绘制前的背景快照，
 * 所以它折射的是身后的画布，而不是自己的填充。
 */
export function drawMaterialStack(
  ctx: CanvasRenderingContext2D,
  node: SceneNode,
  x: number,
  y: number,
  w: number,
  h: number,
  dpr: number,
  viewScale: number,
  backdrop: HTMLCanvasElement | null,
  trace: TraceMaterialShape,
  interactive = false,
): void {
  const layers = activeMaterials(node);
  if (layers.length === 0 || w < 1 || h < 1) return;
  // 材质区域必须比节点包围盒大一圈：路径曲线可能超出声明的 w/h，描边也有外扩，
  // 一旦按 w×h 裁死，草履虫这种自由曲线就会「头尾被切」。补边后形状完整，且 alpha 仍由
  // 形状覆盖率决定，绝不会溢出到形状外。
  const padShape = Math.ceil(Math.min(160, Math.max(16, Math.max(w, h) * 0.2)));
  const regionW = w + padShape * 2;
  const regionH = h + padShape * 2;
  const maxSide = 1400;
  const fit = Math.min(1, maxSide / Math.max(regionW, regionH));
  const pixelScale = Math.max(0.5, dpr * fit);
  const width = Math.max(1, Math.round(regionW * pixelScale));
  const height = Math.max(1, Math.round(regionH * pixelScale));
  if (width * height > 4_000_000) return;
  const unit = pixelScale * Math.max(0.05, viewScale);
  const transform = ctx.getTransform();
  const corners = [
    new DOMPoint(x, y).matrixTransform(transform),
    new DOMPoint(x + w, y).matrixTransform(transform),
    new DOMPoint(x, y + h).matrixTransform(transform),
    new DOMPoint(x + w, y + h).matrixTransform(transform),
  ];
  const sx = Math.min(...corners.map((point) => point.x));
  const sy = Math.min(...corners.map((point) => point.y));
  const sw = Math.max(1, Math.max(...corners.map((point) => point.x)) - sx);
  const sh = Math.max(1, Math.max(...corners.map((point) => point.y)) - sy);
  // 折射要把形状外面的背景弯进来，所以背景快照必须比节点本身大一圈。
  // 补边量按最厚的边带来算（边带 × 0.62 的弯折 + 模糊 + 色散余量）。
  const widestBand = Math.max(...layers.map((item) => (typeof item.edgeWidth === 'number' ? item.edgeWidth : 22)));
  const padX = Math.ceil(Math.min(96, widestBand) * pixelScale * 0.95);
  const padY = padX;
  const perCssX = sw / Math.max(1, w);
  const perCssY = sh / Math.max(1, h);
  const cropX = sx - padShape * perCssX;
  const cropY = sy - padShape * perCssY;
  const cropW = sw + padShape * 2 * perCssX;
  const cropH = sh + padShape * 2 * perCssY;
  if (interactive) {
    // 手势帧走降级通道：不读像素、不算距离场、不做逐像素折射，
    // 只用「放大一点点的背景 + 细模糊 + 形状遮罩」。肉眼几乎分不出，
    // 但每帧省掉几十万次像素运算，拖动才是跟手的。
    const fastMask = buildMaskCanvas(width, height, trace, x - padShape, y - padShape, pixelScale);
    const layerCanvas = gestureCanvas(gestureLayerCanvas, width, height);
    gestureLayerCanvas = layerCanvas;
    const fastCtx = layerCanvas.getContext('2d');
    if (!fastCtx) return;
    fastCtx.save();
    if (backdrop) {
      fastCtx.filter = `blur(${Math.max(0.5, 1.1 * pixelScale).toFixed(2)}px) saturate(1.3)`;
      // 放大 4% 制造凸透镜位移感；对应非手势路径的 mag。
      fastCtx.drawImage(backdrop, cropX, cropY, cropW, cropH, -width * 0.02, -height * 0.02, width * 1.04, height * 1.04);
      fastCtx.filter = 'none';
    } else {
      fastCtx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      fastCtx.fillRect(0, 0, width, height);
    }
    fastCtx.restore();
    fastCtx.globalCompositeOperation = 'destination-in';
    fastCtx.drawImage(fastMask, 0, 0);
    fastCtx.globalCompositeOperation = 'source-over';
    const top = layers.reduce((max, item) => Math.max(max, typeof item.opacity === 'number' ? item.opacity : 1), 0);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, top)) * Math.max(0, Math.min(1, node.opacity));
    ctx.drawImage(layerCanvas, x - padShape, y - padShape, regionW, regionH);
    ctx.restore();
    return;
  }
  const mask = buildMask(width, height, trace, x - padShape, y - padShape, pixelScale);
  const backdropImage = backdrop
    ? backdropPixels(backdrop, cropX, cropY, cropW, cropH, width, height, padX)
    : null;
  for (const layer of layers) {
    if (!layer.visible || layer.opacity <= 0) continue;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const materialCtx = canvas.getContext('2d');
    if (!materialCtx) continue;
    drawOneMaterial(materialCtx, layer, mask, backdropImage, width, height, unit, pixelScale, padX, padY, viewScale);
    // 材质本身可能铺满整块画布（磨砂/箔/纸），统一用 coverage mask 裁回真实形状。
    // 不用 clip()：trace 是 fill 指令，不会留下 current path，clip 会退化成空路径。
    materialCtx.setTransform(1, 0, 0, 1, 0, 0);
    materialCtx.globalCompositeOperation = 'destination-in';
    materialCtx.drawImage(mask.canvas, 0, 0);
    materialCtx.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity)) * Math.max(0, Math.min(1, node.opacity));
    ctx.globalCompositeOperation = layer.blend === 'normal' ? 'source-over' : layer.blend;
    ctx.drawImage(canvas, x - padShape, y - padShape, regionW, regionH);
    ctx.restore();
  }
}

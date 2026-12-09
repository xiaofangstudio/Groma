import type { SceneNode } from '../core/types';
import { activeMaterials, type MaterialLayer } from '../core/materials';

export type TraceMaterialShape = (ctx: CanvasRenderingContext2D) => void;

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
): ImageData | null {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const sx = Math.max(0, Math.min(backdrop.width - 1, Math.round(x)));
  const sy = Math.max(0, Math.min(backdrop.height - 1, Math.round(y)));
  const sw = Math.max(1, Math.min(sourceWidth, backdrop.width - sx));
  const sh = Math.max(1, Math.min(sourceHeight, backdrop.height - sy));
  ctx.fillStyle = '#191817';
  ctx.fillRect(0, 0, width, height);
  // 缩放采样本身是最近邻/双线性混合；先轻微柔化，避免把画布网格或边缘采样带放大成竖纹。
  ctx.filter = 'blur(1.4px)';
  ctx.drawImage(backdrop, sx, sy, sw, sh, 0, 0, width, height);
  ctx.filter = 'none';
  return ctx.getImageData(0, 0, width, height);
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

function liquidGlass(
  ctx: CanvasRenderingContext2D,
  mask: MaskField,
  backdrop: ImageData | null,
  layer: MaterialLayer,
  unit: number,
): void {
  const { width, height, inside, distance, edge } = mask;
  const output = ctx.createImageData(width, height);
  const data = output.data;
  const bg = backdrop?.data;
  const [tr, tg, tb] = rgba(layer.tint);
  const depth = layer.depth * unit;
  const softening = Math.max(1, layer.roughness * 8 * unit + 1);
  const tint = layer.tintStrength;
  const highlight = layer.highlight;
  // 固定方向的轻微折射：不依赖距离场法线，因此放大也不会出现等距条纹。
  const lightAngle = (layer.angle * Math.PI) / 180;
  const shift = Math.min(24, depth * 0.09);
  const shiftX = Math.cos(lightAngle) * shift;
  const shiftY = Math.sin(lightAngle) * shift;

  for (let yAxis = 0; yAxis < height; yAxis += 1) {
    for (let xAxis = 0; xAxis < width; xAxis += 1) {
      const i = yAxis * width + xAxis;
      if (!inside[i]) continue;
      const d = Math.min(distance[i], edge * 2.5);
      const edgeAlpha = Math.min(1, d / Math.max(1, edge * 0.5));
      let r = 54;
      let g = 52;
      let b = 48;
      if (bg) {
        // 固定半径五点采样，玻璃不再按距离场偏移；距离场只负责边缘高光，
        // 这样缩小/放大都不会把法线误差放大成竖纹。
        const taps = 5;
        const radius = (softening * 1.35 + Math.min(16, depth * 0.1)) * Math.max(0.5, layer.scale);
        r = 0;
        g = 0;
        b = 0;
        for (let tap = 0; tap < taps; tap += 1) {
          const angle = (tap / taps) * Math.PI * 2;
          const sx = Math.round(xAxis + shiftX + Math.cos(angle) * radius);
          const sy = Math.round(yAxis + shiftY + Math.sin(angle) * radius);
          r += sample(bg, width, height, sx, sy, 0);
          g += sample(bg, width, height, sx, sy, 1);
          b += sample(bg, width, height, sx, sy, 2);
        }
        r /= taps;
        g /= taps;
        b /= taps;
        // 颗粒只做微小高频扰动；不按距离场生成任何带状纹理。
        if (layer.grain > 0) {
          const hash = Math.sin(xAxis * 12.9898 + yAxis * 78.233) * 43758.5453;
          const noise = (hash - Math.floor(hash) - 0.5) * layer.grain * 4;
          r += noise;
          g += noise;
          b += noise;
        }
        // 轻微色散只作用在边缘，且用固定偏移，避免 R/B 各走不同采样带。
        const fringe = (1 - edgeAlpha) * layer.dispersion * 4;
        if (fringe > 0.35) {
          r = sample(bg, width, height, xAxis - fringe, yAxis, 0) * 0.22 + r * 0.78;
          b = sample(bg, width, height, xAxis + fringe, yAxis, 2) * 0.22 + b * 0.78;
        }
      }
      const edgeLight = (1 - edgeAlpha) * highlight * 22;
      r = r * (1 - tint) + tr * tint + edgeLight;
      g = g * (1 - tint) + tg * tint + edgeLight;
      b = b * (1 - tint) + tb * tint + edgeLight * 1.08;
      const alpha = Math.round(mask.coverage[i] * 255);
      const offset = i * 4;
      data[offset] = clampByte(r);
      data[offset + 1] = clampByte(g);
      data[offset + 2] = clampByte(b);
      data[offset + 3] = alpha;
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
): void {
  liquidGlass(ctx, mask, backdrop, { ...layer, tint: '#D8F4FF', tintStrength: 0.1, depth: 52, dispersion: 0.8, highlight: 1.4 }, unit);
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
): void {
  switch (layer.kind) {
    case 'liquid-glass':
      liquidGlass(ctx, mask, backdrop, layer, unit);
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
      caustic(ctx, mask, backdrop, layer, width, height, unit);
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
): void {
  const layers = activeMaterials(node);
  if (layers.length === 0 || w < 1 || h < 1) return;
  const maxSide = 1400;
  const fit = Math.min(1, maxSide / Math.max(w, h));
  const pixelScale = Math.max(0.5, dpr * fit);
  const width = Math.max(1, Math.round(w * pixelScale));
  const height = Math.max(1, Math.round(h * pixelScale));
  if (width * height > 2_600_000) return;
  const unit = pixelScale * Math.max(0.05, viewScale);
  const mask = buildMask(width, height, trace, x, y, pixelScale);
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
  const backdropImage = backdrop
    ? backdropPixels(backdrop, sx, sy, sw, sh, width, height)
    : null;
  for (const layer of layers) {
    if (!layer.visible || layer.opacity <= 0) continue;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const materialCtx = canvas.getContext('2d');
    if (!materialCtx) continue;
    drawOneMaterial(materialCtx, layer, mask, backdropImage, width, height, unit);
    // 材质本身可能铺满整块画布（磨砂/箔/纸），统一用 coverage mask 裁回真实形状。
    // 不用 clip()：trace 是 fill 指令，不会留下 current path，clip 会退化成空路径。
    materialCtx.setTransform(1, 0, 0, 1, 0, 0);
    materialCtx.globalCompositeOperation = 'destination-in';
    materialCtx.drawImage(mask.canvas, 0, 0);
    materialCtx.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity)) * Math.max(0, Math.min(1, node.opacity));
    ctx.globalCompositeOperation = layer.blend === 'normal' ? 'source-over' : layer.blend;
    ctx.drawImage(canvas, x, y, w, h);
    ctx.restore();
  }
}

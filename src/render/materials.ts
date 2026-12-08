import type { SceneNode } from '../core/types';
import { activeMaterials, type MaterialLayer } from '../core/materials';

export type TraceMaterialShape = (ctx: CanvasRenderingContext2D) => void;

interface MaskField {
  width: number;
  height: number;
  inside: Uint8Array;
  distance: Float32Array;
  edge: number;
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
  if (!ctx) return { width, height, inside: new Uint8Array(width * height), distance: new Float32Array(width * height), edge: 1 };
  ctx.setTransform(dpr, 0, 0, dpr, -x * dpr, -y * dpr);
  ctx.fillStyle = '#FFFFFF';
  trace(ctx);
  ctx.fill();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const data = ctx.getImageData(0, 0, width, height).data;
  const count = width * height;
  const inside = new Uint8Array(count);
  const distance = new Float32Array(count);
  let edgePixels = 0;
  for (let i = 0; i < count; i += 1) {
    const alpha = data[i * 4 + 3];
    inside[i] = alpha > 48 ? 1 : 0;
    distance[i] = alpha > 48 ? 1e6 : 0;
    if (alpha > 48) edgePixels += 1;
  }
  // 两遍倒角距离：足够快，也能给出稳定的边缘法线。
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
  const edge = Math.max(1, Math.sqrt(edgePixels / Math.max(1, width + height)) * 2.2);
  return { width, height, inside, distance, edge };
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
  ctx.drawImage(backdrop, sx, sy, sw, sh, 0, 0, width, height);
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
  const px = x < 0 ? 0 : x >= width ? width - 1 : x;
  const py = y < 0 ? 0 : y >= height ? height - 1 : y;
  return data[(py * width + px) * 4 + channel];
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
  const grain = layer.grain * 0.16;
  const lightAngle = (layer.angle * Math.PI) / 180;
  const lx = Math.cos(lightAngle);
  const ly = Math.sin(lightAngle);
  const tint = layer.tintStrength;
  const highlight = layer.highlight;

  for (let yAxis = 0; yAxis < height; yAxis += 1) {
    for (let xAxis = 0; xAxis < width; xAxis += 1) {
      const i = yAxis * width + xAxis;
      if (!inside[i]) continue;
      const d = distance[i];
      const edgeAlpha = Math.min(1, d / Math.max(1, edge * 0.5));
      const falloff = Math.exp(-d / Math.max(1, depth * 0.55 + edge));
      const left = distance[i - (xAxis > 0 ? 1 : 0)];
      const right = distance[i + (xAxis + 1 < width ? 1 : 0)];
      const top = distance[i - (yAxis > 0 ? width : 0)];
      const bottom = distance[i + (yAxis + 1 < height ? width : 0)];
      let gx = right - left;
      let gy = bottom - top;
      const length = Math.hypot(gx, gy) || 1;
      gx /= length;
      gy /= length;
      const shiftX = -gx * depth * 0.9 * falloff;
      const shiftY = -gy * depth * 0.9 * falloff;
      let r = 0;
      let g = 0;
      let b = 0;
      if (bg) {
        const taps = 5;
        for (let tap = 0; tap < taps; tap += 1) {
          const angle = (tap / taps) * Math.PI * 2;
          const radius = softening * 0.55;
          const sx = Math.round(xAxis + shiftX * (1 + layer.dispersion * 0.35) + Math.cos(angle) * radius);
          const sy = Math.round(yAxis + shiftY + Math.sin(angle) * radius);
          r += sample(bg, width, height, sx, sy, 0);
          g += sample(bg, width, height, Math.round(xAxis + shiftX), Math.round(yAxis + shiftY + Math.sin(angle) * radius), 1);
          b += sample(bg, width, height, Math.round(xAxis + shiftX * (1 - layer.dispersion * 0.35) + Math.cos(angle) * radius), sy, 2);
        }
        r /= taps;
        g /= taps;
        b /= taps;
      } else {
        r = 54;
        g = 52;
        b = 48;
      }
      // 边缘法线朝外，光从 angle 方向来；靠近上缘时给一条细高光。
      const outward = -gx * lx + -gy * ly;
      const rim = Math.exp(-d / Math.max(1, (2.1 + layer.roughness * 5) * unit));
      const specular = Math.max(0, outward) ** 4 * highlight * 36;
      const innerShade = (1 - falloff) * 10;
      const tintMix = tint * (0.55 + falloff * 0.45);
      r = r * (1 - tintMix) + tr * tintMix;
      g = g * (1 - tintMix) + tg * tintMix;
      b = b * (1 - tintMix) + tb * tintMix;
      r += specular + rim * highlight * 42 - innerShade;
      g += specular + rim * highlight * 42 - innerShade;
      b += specular + rim * highlight * 46 - innerShade;
      if (grain > 0) {
        const noise = ((xAxis * 73856093) ^ (yAxis * 19349663)) % 17;
        const grainValue = (noise / 17 - 0.5) * 255 * grain;
        r += grainValue;
        g += grainValue;
        b += grainValue;
      }
      const alpha = Math.round(edgeAlpha * 255);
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
  const backdropImage = backdrop ? backdropPixels(backdrop, x * dpr, y * dpr, Math.max(1, Math.round(w * dpr)), Math.max(1, Math.round(h * dpr)), width, height) : null;
  for (const layer of layers) {
    if (!layer.visible || layer.opacity <= 0) continue;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const materialCtx = canvas.getContext('2d');
    if (!materialCtx) continue;
    materialCtx.setTransform(pixelScale, 0, 0, pixelScale, -x * pixelScale, -y * pixelScale);
    trace(materialCtx);
    materialCtx.clip();
    materialCtx.setTransform(1, 0, 0, 1, 0, 0);
    drawOneMaterial(materialCtx, layer, mask, backdropImage, width, height, unit);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity)) * Math.max(0, Math.min(1, node.opacity));
    ctx.globalCompositeOperation = layer.blend === 'normal' ? 'source-over' : layer.blend;
    ctx.drawImage(canvas, x, y, w, h);
    ctx.restore();
  }
}

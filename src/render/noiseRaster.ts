/** 噪点的像素生成逻辑，和 canvas 无关，便于单测与导出复用。 */

export interface NoiseSpec {
  /** 颗粒边长（像素）；越大颗粒越粗。 */
  size: number;
  /** 覆盖率 0–1：一个格子里落点的概率。 */
  density: number;
  /** 颗粒颜色，支持 #rrggbb。 */
  color: string;
}

const TILE_PX = 64;

function hashSeed(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function makeRandom(seed: number): () => number {
  let state = seed || 1;
  return () => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
    return state / 0x7fffffff;
  };
}

export function parseNoiseColor(color: string): { r: number; g: number; b: number } {
  const match = /^#?([0-9a-f]{6})$/i.exec(color.trim());
  if (!match) return { r: 0, g: 0, b: 0 };
  const value = match[1];
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
  };
}

/**
 * 生成一块可平铺的噪点像素。同一份参数永远得到同一张图，
 * 避免画布每次重绘颗粒位置乱跳。alpha 只有 0 和 255，透明度交给绘制端统一乘。
 * 用可平铺的值噪声做底，再按 density 阈值化，颗粒成团而不是整齐棋盘格。
 */
export function noiseTilePixels(spec: NoiseSpec, tile: number = TILE_PX): Uint8ClampedArray {
  const px = Math.max(8, Math.round(tile));
  const grain = Math.max(1, Math.min(px, Math.round(spec.size)));
  const density = Math.max(0, Math.min(1, spec.density));
  const { r, g: green, b } = parseNoiseColor(spec.color);
  const data = new Uint8ClampedArray(px * px * 4);
  const random = makeRandom(hashSeed(`${grain}|${Math.round(density * 1000)}|${spec.color}|${px}`));
  const cells = Math.max(2, Math.min(px, Math.round(px / grain)));
  const lattice = new Float32Array(cells * cells);
  for (let index = 0; index < lattice.length; index += 1) lattice[index] = random();
  for (let y = 0; y < px; y += 1) {
    for (let x = 0; x < px; x += 1) {
      const gx = (x / px) * cells;
      const gy = (y / px) * cells;
      const x0 = Math.floor(gx) % cells;
      const y0 = Math.floor(gy) % cells;
      const x1 = (x0 + 1) % cells;
      const y1 = (y0 + 1) % cells;
      const fx = gx - Math.floor(gx);
      const fy = gy - Math.floor(gy);
      const sx = fx * fx * (3 - 2 * fx);
      const sy = fy * fy * (3 - 2 * fy);
      const top = lattice[y0 * cells + x0] * (1 - sx) + lattice[y0 * cells + x1] * sx;
      const bottom = lattice[y1 * cells + x0] * (1 - sx) + lattice[y1 * cells + x1] * sx;
      const value = top * (1 - sy) + bottom * sy;
      if (value > density) continue;
      const index = (y * px + x) * 4;
      data[index] = r;
      data[index + 1] = green;
      data[index + 2] = b;
      data[index + 3] = 255;
    }
  }
  return data;
}

const tileCache = new Map<string, HTMLCanvasElement>();

/** 取（并缓存）一块噪点画布，供 ctx.createPattern 平铺。 */
export function noiseTileCanvas(spec: NoiseSpec): HTMLCanvasElement | null {
  const px = TILE_PX;
  const key = `${Math.round(spec.size)}|${Math.round(spec.density * 1000)}|${spec.color}|${px}`;
  const cached = tileCache.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const pixels = noiseTilePixels(spec, px);
  const image = ctx.createImageData(px, px);
  image.data.set(pixels);
  ctx.putImageData(image, 0, 0);
  tileCache.set(key, canvas);
  return canvas;
}

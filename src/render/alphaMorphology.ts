/** 蒙版扩展：正数向外膨胀、负数向内收缩，对 alpha 通道做可分离的最大/最小值滤波。 */
export interface AlphaBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 在整张蒙版图里找不透明像素的外接框；全透明时返回 null。 */
export function alphaBounds(image: ImageData, x0: number, y0: number): AlphaBox | null {
  const data = image.data;
  const w = image.width;
  const h = image.height;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (data[(y * w + x) * 4 + 3] > 1) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  return { x: x0 + minX, y: y0 + minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

/** 一维滑动窗口极值：单调队列，O(n)。 */
export function windowExtreme(
  src: Uint8Array,
  dst: Uint8Array,
  length: number,
  lines: number,
  stride: number,
  lineStride: number,
  radius: number,
  dilate: boolean,
) {
  const deque = new Int32Array(length + radius + 2);
  for (let line = 0; line < lines; line += 1) {
    let head = 0;
    let tail = 0;
    const base = line * lineStride;
    for (let index = 0; index < length; index += 1) {
      const add = index + radius;
      if (add < length) {
        const addPos = base + add * stride;
        while (head < tail) {
          const tailPos = base + deque[tail - 1] * stride;
          if (dilate ? src[tailPos] <= src[addPos] : src[tailPos] >= src[addPos]) tail -= 1;
          else break;
        }
        deque[tail] = add;
        tail += 1;
      }
      while (head < tail && deque[head] < index - radius) head += 1;
      dst[base + index * stride] = src[base + deque[head] * stride];
    }
  }
}

/**
 * 只在不透明外接框（外扩 radius 像素）范围内做两遍 1D 极值，
 * 避免整张大画布重复 getImageData / putImageData。
 */
export function applyMaskMorphology(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  radius: number,
  dilate: boolean,
) {
  const r = Math.round(Math.abs(radius));
  if (r <= 0) return;
  const image = ctx.getImageData(0, 0, width, height);
  const box = alphaBounds(image, 0, 0);
  if (!box) return;
  const x0 = Math.max(0, box.x - r - 1);
  const y0 = Math.max(0, box.y - r - 1);
  const x1 = Math.min(width, box.x + box.w + r + 1);
  const y1 = Math.min(height, box.y + box.h + r + 1);
  const w = x1 - x0;
  const h = y1 - y0;
  if (w <= 0 || h <= 0) return;

  const source = new Uint8Array(w * h);
  const pass = new Uint8Array(w * h);
  const target = new Uint8Array(w * h);
  const data = image.data;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      source[y * w + x] = data[((y0 + y) * width + (x0 + x)) * 4 + 3];
    }
  }
  windowExtreme(source, pass, w, h, 1, w, r, dilate);
  windowExtreme(pass, target, h, w, w, 1, r, dilate);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      data[((y0 + y) * width + (x0 + x)) * 4 + 3] = target[y * w + x];
    }
  }
  ctx.putImageData(image, 0, 0);
}

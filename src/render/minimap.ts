import type { Rect } from '../core/types';
import { worldToScreen, type Viewport } from '../core/viewport';

export interface MinimapFit {
  /** 世界单位 → 小地图像素 */
  scale: number;
  /** 世界原点在小地图里的像素坐标 */
  x: number;
  y: number;
  width: number;
  height: number;
}

/** 把内容包围盒装进小地图，四周留 pad，最大放大到 maxScale 以免单画板占满。 */
export function minimapFit(
  content: Rect,
  cssW: number,
  cssH: number,
  pad = 8,
  maxScale = 10,
): MinimapFit {
  const width = Math.max(1, cssW);
  const height = Math.max(1, cssH);
  const scale = Math.min(
    (width - pad * 2) / Math.max(1, content.w),
    (height - pad * 2) / Math.max(1, content.h),
    maxScale,
  );
  return {
    scale,
    x: (width - content.w * scale) / 2 - content.x * scale,
    y: (height - content.h * scale) / 2 - content.y * scale,
    width,
    height,
  };
}

/** 当前视口覆盖的世界矩形。 */
export function visibleWorldRect(viewport: Viewport, viewW: number, viewH: number): Rect {
  return {
    x: -viewport.x / viewport.scale,
    y: -viewport.y / viewport.scale,
    w: Math.max(1, viewW) / viewport.scale,
    h: Math.max(1, viewH) / viewport.scale,
  };
}

/** 视口框在小地图里的像素矩形；宽高至少保持 3px，缩得再小也能看见。 */
export function minimapViewportRect(fit: MinimapFit, world: Rect): Rect {
  const scale = fit.scale;
  return {
    x: world.x * scale + fit.x,
    y: world.y * scale + fit.y,
    w: Math.max(3, world.w * scale),
    h: Math.max(3, world.h * scale),
  };
}

/** 小地图像素 → 世界坐标（点击/拖动跳转用）。 */
export function minimapToWorld(fit: MinimapFit, cssX: number, cssY: number): { x: number; y: number } {
  return { x: (cssX - fit.x) / fit.scale, y: (cssY - fit.y) / fit.scale };
}

/** 把视口中心移到某个世界点，缩放不变。 */
export function centerViewportAt(
  viewport: Viewport,
  wx: number,
  wy: number,
  viewW: number,
  viewH: number,
): Viewport {
  return {
    scale: viewport.scale,
    x: Math.max(0, viewW) / 2 - wx * viewport.scale,
    y: Math.max(0, viewH) / 2 - wy * viewport.scale,
  };
}

/** 供绘制端复用：世界点 → 小地图像素。 */
export function minimapPoint(fit: MinimapFit, wx: number, wy: number): { x: number; y: number } {
  return worldToScreen({ x: fit.x, y: fit.y, scale: fit.scale }, wx, wy);
}

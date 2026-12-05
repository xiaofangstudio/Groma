import type { OverlayPosition, OverlaySettings, SceneNode } from './types';

export const overlayPositions: { position: OverlayPosition; label: string }[] = [
  { position: 'top-left', label: '左上' },
  { position: 'top-center', label: '顶部居中' },
  { position: 'top-right', label: '右上' },
  { position: 'center', label: '居中' },
  { position: 'bottom-left', label: '左下' },
  { position: 'bottom-center', label: '底部居中' },
  { position: 'bottom-right', label: '右下' },
  { position: 'manual', label: '手动位置' },
];

export const overlayBackgrounds: { value: NonNullable<OverlaySettings['background']>; label: string }[] = [
  { value: 'none', label: '无' },
  { value: 'dim', label: '变暗' },
  { value: 'blur', label: '模糊' },
];

export function defaultOverlaySettings(): OverlaySettings {
  return { position: 'center', closeOnClickOutside: true, background: 'dim', backgroundOpacity: 0.4 };
}

/** 浮层相对当前画板（基准画板）的位置；坐标单位与设计稿一致。 */
export function overlayRect(
  base: Pick<SceneNode, 'w' | 'h'>,
  overlay: Pick<SceneNode, 'w' | 'h'>,
  settings: OverlaySettings | undefined,
): { x: number; y: number; w: number; h: number } {
  const position = settings?.position ?? 'center';
  const w = overlay.w;
  const h = overlay.h;
  const maxX = Math.max(0, base.w - w);
  const maxY = Math.max(0, base.h - h);
  if (position === 'manual') {
    return {
      x: clampRange(settings?.offsetX ?? 0, maxX + w),
      y: clampRange(settings?.offsetY ?? 0, maxY + h),
      w,
      h,
    };
  }
  const x =
    position === 'top-left' || position === 'bottom-left'
      ? 0
      : position === 'top-right' || position === 'bottom-right'
        ? maxX
        : maxX / 2;
  const y =
    position === 'top-left' || position === 'top-center' || position === 'top-right'
      ? 0
      : position === 'bottom-left' || position === 'bottom-center' || position === 'bottom-right'
        ? maxY
        : maxY / 2;
  return { x, y, w, h };
}

function clampRange(value: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(max, value));
}

/** 浮层背后的遮罩：颜色与不透明度；blur 额外加模糊。 */
export function overlayBackdrop(settings: OverlaySettings | undefined): { color: string; opacity: number; blur: number } {
  const kind = settings?.background ?? 'none';
  if (kind === 'none') return { color: 'transparent', opacity: 0, blur: 0 };
  const opacity = Math.max(0, Math.min(1, settings?.backgroundOpacity ?? 0.4));
  return { color: '#000000', opacity, blur: kind === 'blur' ? 6 : 0 };
}

/** 当前页里被浮层动作指向的画板 id 集合。 */
export function overlayDestinationIds(nodes: Record<string, SceneNode>): Set<string> {
  const ids = new Set<string>();
  for (const node of Object.values(nodes)) {
    const link = node.prototype;
    if (!link) continue;
    if (link.action !== 'open-overlay' && link.action !== 'swap-overlay') continue;
    if (link.targetId) ids.add(link.targetId);
  }
  return ids;
}

export const prototypeActionLabels: { value: 'navigate' | 'back' | 'open-overlay' | 'swap-overlay' | 'close-overlay' | 'change-variant' | 'scroll-to' | 'set-variable' | 'set-variable-mode'; label: string }[] = [
  { value: 'navigate', label: '导航到' },
  { value: 'open-overlay', label: '打开浮层' },
  { value: 'swap-overlay', label: '交换浮层' },
  { value: 'close-overlay', label: '关闭浮层' },
  { value: 'scroll-to', label: '滚动到' },
  { value: 'back', label: '返回' },
  { value: 'change-variant', label: '切换变体' },
  { value: 'set-variable', label: '设置变量' },
  { value: 'set-variable-mode', label: '切换变量模式' },
];

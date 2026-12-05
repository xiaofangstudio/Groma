import { describe, expect, it } from 'vitest';
import { defaultOverlaySettings, overlayBackdrop, overlayDestinationIds, overlayRect, prototypeActionLabels } from './overlay';
import type { SceneNode } from './types';

const base = { w: 390, h: 780 };
const small = { w: 300, h: 220 };

describe('overlayRect', () => {
  it('七个预设位置贴着当前画板的边与中线', () => {
    expect(overlayRect(base, small, { position: 'top-left' })).toEqual({ x: 0, y: 0, w: 300, h: 220 });
    expect(overlayRect(base, small, { position: 'top-center' })).toEqual({ x: 45, y: 0, w: 300, h: 220 });
    expect(overlayRect(base, small, { position: 'top-right' })).toEqual({ x: 90, y: 0, w: 300, h: 220 });
    expect(overlayRect(base, small, { position: 'center' })).toEqual({ x: 45, y: 280, w: 300, h: 220 });
    expect(overlayRect(base, small, { position: 'bottom-left' })).toEqual({ x: 0, y: 560, w: 300, h: 220 });
    expect(overlayRect(base, small, { position: 'bottom-center' })).toEqual({ x: 45, y: 560, w: 300, h: 220 });
    expect(overlayRect(base, small, { position: 'bottom-right' })).toEqual({ x: 90, y: 560, w: 300, h: 220 });
  });

  it('手动位置按偏移，并夹在画板范围内', () => {
    expect(overlayRect(base, small, { position: 'manual', offsetX: 32, offsetY: 96 })).toEqual({ x: 32, y: 96, w: 300, h: 220 });
    expect(overlayRect(base, small, { position: 'manual', offsetX: -40, offsetY: 9999 })).toEqual({ x: 0, y: 780, w: 300, h: 220 });
  });

  it('浮层比画板大时贴左上，不出现负偏移', () => {
    expect(overlayRect({ w: 200, h: 160 }, small, { position: 'center' })).toEqual({ x: 0, y: 0, w: 300, h: 220 });
  });

  it('缺省设置是居中', () => {
    expect(overlayRect(base, small, undefined)).toEqual({ x: 45, y: 280, w: 300, h: 220 });
  });
});

describe('overlayBackdrop', () => {
  it('无遮罩时全透明', () => {
    expect(overlayBackdrop({ position: 'center', background: 'none' })).toEqual({ color: 'transparent', opacity: 0, blur: 0 });
  });

  it('变暗与模糊的遮罩带不透明度', () => {
    expect(overlayBackdrop({ position: 'center', background: 'dim', backgroundOpacity: 0.55 })).toEqual({
      color: '#000000',
      opacity: 0.55,
      blur: 0,
    });
    expect(overlayBackdrop({ position: 'center', background: 'blur' }).blur).toBeGreaterThan(0);
  });

  it('不透明度夹在 0–1', () => {
    expect(overlayBackdrop({ position: 'center', background: 'dim', backgroundOpacity: 4 }).opacity).toBe(1);
  });
});

describe('overlayDestinationIds', () => {
  it('只收集打开/交换浮层指向的画板', () => {
    const nodes = {
      a: { id: 'a', prototype: { targetId: 'x', action: 'open-overlay' } },
      b: { id: 'b', prototype: { targetId: 'y', action: 'swap-overlay' } },
      c: { id: 'c', prototype: { targetId: 'z', action: 'navigate' } },
      d: { id: 'd', prototype: { targetId: 'w' } },
    } as unknown as Record<string, SceneNode>;
    const ids = overlayDestinationIds(nodes);
    expect([...ids].sort()).toEqual(['x', 'y']);
  });
});

describe('defaultOverlaySettings', () => {
  it('默认居中、点击外部关闭、四成遮罩', () => {
    expect(defaultOverlaySettings()).toEqual({ position: 'center', closeOnClickOutside: true, background: 'dim', backgroundOpacity: 0.4 });
  });

  it('动作菜单九项齐全', () => {
    expect(prototypeActionLabels.map((item) => item.label)).toEqual(['导航到', '打开浮层', '交换浮层', '关闭浮层', '滚动到', '返回', '切换变体', '设置变量', '切换变量模式']);
  });
});

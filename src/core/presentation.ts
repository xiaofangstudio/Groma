import type { GromaDoc, Page, SceneNode } from './types';
import { topLevelFrames } from './prototype';

/** 演示视图的缩放方式，对应 Figma Options 菜单里的五项。 */
export type PresentationScaleMode = 'actual' | 'responsive' | 'fit-width' | 'fit-width-height' | 'fill-screen';

/** 带设备框时的设备缩放方式。 */
export type DeviceScaleMode = 'fit' | 'fill' | 'actual';

export interface PresentationFlow {
  id: string;
  name: string;
  description: string;
  frameIds: string[];
}

export interface PresentationDevice {
  id: string;
  name: string;
  w: number;
  h: number;
}

/** Figma 设备列表里出现的那几档，尺寸取官方标注的分辨率。 */
export const presentationDevices: PresentationDevice[] = [
  { id: 'none', name: '无设备', w: 0, h: 0 },
  { id: 'iphone-15-pro', name: 'iPhone 15 Pro', w: 393, h: 852 },
  { id: 'pixel-8', name: 'Pixel 8', w: 412, h: 915 },
  { id: 'ipad-pro-11', name: 'iPad Pro 11"', w: 834, h: 1194 },
  { id: 'macbook-air', name: 'MacBook Air', w: 1280, h: 832 },
  { id: 'macbook-pro-14', name: 'MacBook Pro 14"', w: 1512, h: 982 },
  { id: 'macbook-pro-16', name: 'MacBook Pro 16"', w: 1728, h: 1117 },
  { id: 'tv', name: 'TV', w: 1280, h: 720 },
];

export function findPresentationDevice(id: string): PresentationDevice {
  return presentationDevices.find((device) => device.id === id) ?? presentationDevices[0];
}

/**
 * 流程入口：有热区、但自己不是任何热区目标的画板。
 * 没有连线时退回“当前页全部画板”，和 Figma 无 flow 时按画布顺序浏览一致。
 */
export function presentationFlows(doc: GromaDoc, page: Page): PresentationFlow[] {
  const frames = topLevelFrames(doc, page).filter((frame) => !frame.isVariantSet);
  // 显式勾选的流程起点优先：一个顶层画板只能有一个起点，描述随画板保存。
  const explicit = frames.filter((frame) => frame.flowStart === true);
  if (explicit.length) {
    return explicit.map((frame) => ({
      id: frame.id,
      name: frame.name || '流程',
      description: frame.flowDescription?.trim() || '无描述',
      frameIds: [frame.id],
    }));
  }
  const targets = new Set<string>();
  const linked = new Set<string>();
  for (const frame of frames) {
    const stack = [...frame.children];
    while (stack.length) {
      const node = doc.nodes[stack.pop() ?? ''];
      if (!node) continue;
      const target = node.prototype?.targetId;
      if (target) {
        targets.add(target);
        linked.add(frame.id);
      }
      const elseTarget = node.prototype?.elseTargetId;
      if (elseTarget) {
        targets.add(elseTarget);
        linked.add(frame.id);
      }
      stack.push(...node.children);
    }
  }
  const entries = frames.filter((frame) => linked.has(frame.id) && !targets.has(frame.id));
  const fallback = frames.find((frame) => frame.id === presentationOrder(doc, page)[0]) ?? frames[0];
  const list = entries.length ? entries : fallback ? [fallback] : [];
  return list.map((frame) => ({
    id: frame.id,
    name: frame.name || '流程',
    description: '无描述',
    frameIds: [frame.id],
  }));
}

/** 无 flow 时按画布坐标排序：先 x 再 y，与 Figma 说明一致。 */
export function presentationOrder(doc: GromaDoc, page: Page): string[] {
  return topLevelFrames(doc, page)
    .filter((frame) => !frame.isVariantSet)
    .slice()
    .sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x))
    .map((frame) => frame.id);
}

/** 设备框里的画布尺寸：设计按比例缩进设备屏，不放大。 */
export function deviceScreen(frame: SceneNode, device: PresentationDevice): { w: number; h: number; scale: number } {
  if (!device.w || !device.h) return { w: frame.w, h: frame.h, scale: 1 };
  const scale = Math.min(device.w / Math.max(1, frame.w), device.h / Math.max(1, frame.h));
  return { w: frame.w * scale, h: frame.h * scale, scale };
}

/**
 * 计算舞台实际像素尺寸。
 * actual = 设计原尺寸；responsive = 铺满可用区域重排；
 * fit-width = 撑满宽度；fit-width-height = 整幅装下且不放大；fill-screen = 铺满且不溢出。
 */
export function scaleBox(
  mode: PresentationScaleMode,
  box: { w: number; h: number },
  view: { w: number; h: number },
): { w: number; h: number } {
  const vw = Math.max(1, view.w);
  const vh = Math.max(1, view.h);
  const bw = Math.max(1, box.w);
  const bh = Math.max(1, box.h);
  switch (mode) {
    case 'actual':
      return { w: bw, h: bh };
    case 'responsive':
      return { w: vw, h: vh };
    case 'fit-width':
      return { w: vw, h: (vw * bh) / bw };
    case 'fill-screen': {
      const k = Math.max(vw / bw, vh / bh);
      return { w: bw * k, h: bh * k };
    }
    case 'fit-width-height':
    default: {
      const k = Math.min(vw / bw, vh / bh, 1);
      return { w: bw * k, h: bh * k };
    }
  }
}

/** 底部设备缩放：fit 缩进视口，fill 铺满，actual 100%。 */
export function deviceScaleBox(
  mode: DeviceScaleMode,
  device: { w: number; h: number },
  view: { w: number; h: number },
): { w: number; h: number } {
  const vw = Math.max(1, view.w);
  const vh = Math.max(1, view.h);
  const dw = Math.max(1, device.w);
  const dh = Math.max(1, device.h);
  if (mode === 'actual') return { w: dw, h: dh };
  const k = mode === 'fill' ? Math.max(vw / dw, vh / dh) : Math.min(vw / dw, vh / dh, 1);
  return { w: dw * k, h: dh * k };
}

export const scaleModeLabels: { mode: PresentationScaleMode; label: string }[] = [
  { mode: 'actual', label: '实际尺寸 (100%)' },
  { mode: 'responsive', label: '响应式' },
  { mode: 'fit-width', label: '适应宽度' },
  { mode: 'fit-width-height', label: '适应宽高' },
  { mode: 'fill-screen', label: '填满屏幕' },
];

/** Z 键在演示视图里轮换缩放方式。 */
export function nextScaleMode(mode: PresentationScaleMode): PresentationScaleMode {
  const order = scaleModeLabels.map((item) => item.mode);
  return order[(order.indexOf(mode) + 1) % order.length];
}

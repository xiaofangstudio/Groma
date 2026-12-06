import { describe, expect, it } from 'vitest';
import {
  deviceScaleBox,
  deviceScreen,
  findPresentationDevice,
  nextScaleMode,
  presentationFlows,
  presentationOrder,
  scaleBox,
} from './presentation';
import type { GromaDoc, Page, SceneNode } from './types';

function frame(id: string, x: number, y: number, w = 400, h = 800): SceneNode {
  return {
    id,
    type: 'frame',
    name: id,
    x,
    y,
    w,
    h,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    children: [],
    fills: [],
    strokes: [],
    effects: [],
  } as unknown as SceneNode;
}

function docOf(nodes: SceneNode[], pageId = 'p1'): GromaDoc {
  const map: Record<string, SceneNode> = {};
  for (const node of nodes) map[node.id] = node;
  const root = { ...frame('root', 0, 0), type: 'page', children: nodes.map((node) => node.id) } as unknown as SceneNode;
  map.root = root;
  const page: Page = { id: pageId, name: '页', rootId: 'root', background: '#fff' };
  return { id: 'doc', name: 'doc', pages: [page], nodes: map, assets: {} } as unknown as GromaDoc;
}

describe('演示视图缩放', () => {
  it('实际尺寸保持设计像素', () => {
    expect(scaleBox('actual', { w: 400, h: 800 }, { w: 1600, h: 900 })).toEqual({ w: 400, h: 800 });
  });

  it('适应宽度按宽度铺开、等比撑高', () => {
    expect(scaleBox('fit-width', { w: 400, h: 800 }, { w: 800, h: 300 })).toEqual({ w: 800, h: 1600 });
  });

  it('适应宽高整幅装下且不放大', () => {
    expect(scaleBox('fit-width-height', { w: 400, h: 800 }, { w: 800, h: 400 })).toEqual({ w: 200, h: 400 });
    expect(scaleBox('fit-width-height', { w: 400, h: 800 }, { w: 4000, h: 4000 })).toEqual({ w: 400, h: 800 });
  });

  it('填满屏幕取较大比例', () => {
    expect(scaleBox('fill-screen', { w: 400, h: 800 }, { w: 1000, h: 500 })).toEqual({ w: 1000, h: 2000 });
  });

  it('响应式铺满可用区域', () => {
    expect(scaleBox('responsive', { w: 400, h: 800 }, { w: 720, h: 480 })).toEqual({ w: 720, h: 480 });
  });

  it('Z 键在五种缩放之间循环', () => {
    expect(nextScaleMode('actual')).toBe('responsive');
    expect(nextScaleMode('fill-screen')).toBe('actual');
  });
});

describe('设备与流程', () => {
  it('无设备时按画板原尺寸', () => {
    const device = findPresentationDevice('none');
    expect(deviceScreen(frame('a', 0, 0, 400, 800), device)).toEqual({ w: 400, h: 800, scale: 1 });
  });

  it('设备屏按比例缩小画板并居中', () => {
    const device = findPresentationDevice('iphone-15-pro');
    const screen = deviceScreen(frame('a', 0, 0, 400, 800), device);
    expect(screen.w).toBeCloseTo(393);
    expect(screen.h).toBeLessThanOrEqual(852);
    expect(screen.scale).toBeLessThan(1);
  });

  it('设备缩放三档：适应、填满、100%', () => {
    const device = { w: 400, h: 800 };
    expect(deviceScaleBox('fit', device, { w: 200, h: 200 })).toEqual({ w: 100, h: 200 });
    expect(deviceScaleBox('fill', device, { w: 400, h: 400 })).toEqual({ w: 400, h: 800 });
    expect(deviceScaleBox('actual', device, { w: 100, h: 100 })).toEqual({ w: 400, h: 800 });
  });

  it('流程入口取「有连线且不被别人指向」的画板', () => {
    const start = frame('start', 0, 0);
    const second = frame('second', 600, 0);
    start.children = ['btn'];
    second.children = ['btn2'];
    start.prototype = undefined;
    const btn = {
      id: 'btn',
      type: 'rect',
      name: '按钮',
      prototype: { targetId: 'second' },
      children: [],
    } as unknown as SceneNode;
    const btn2 = {
      id: 'btn2',
      type: 'rect',
      name: '返回',
      prototype: { targetId: 'start' },
      children: [],
    } as unknown as SceneNode;
    const doc = docOf([start, second, btn, btn2]);
    const flows = presentationFlows(doc, doc.pages[0]);
    // 两个画板互相指向时没有入口，退回当前页第一屏。
    expect(flows.map((flow) => flow.id)).toEqual(['start']);
  });

  it('条件否则分支也计入被指向的画板', () => {
    const start = frame('start', 0, 0);
    const pass = frame('pass', 600, 0);
    const fallback = frame('fallback', 1200, 0);
    start.children = ['btn'];
    pass.children = [];
    fallback.children = ['back'];
    const btn = {
      id: 'btn',
      type: 'rect',
      name: '按钮',
      prototype: { targetId: 'pass', elseTargetId: 'fallback' },
      children: [],
    } as unknown as SceneNode;
    const back = {
      id: 'back',
      type: 'rect',
      name: '返回',
      prototype: { targetId: 'start' },
      children: [],
    } as unknown as SceneNode;
    const doc = docOf([start, pass, fallback, btn, back]);
    const flows = presentationFlows(doc, doc.pages[0]);
    expect(flows.map((flow) => flow.id)).toEqual(['start']);
  });

  it('显式流程起点优先，并带出流程描述', () => {
    const one = frame('one', 0, 0);
    const two = frame('two', 600, 0);
    one.flowStart = true;
    one.flowDescription = '注册主流程';
    two.flowStart = true;
    const doc = docOf([one, two]);
    const flows = presentationFlows(doc, doc.pages[0]);
    expect(flows.map((flow) => flow.id)).toEqual(['one', 'two']);
    expect(flows[0].description).toBe('注册主流程');
    expect(flows[1].description).toBe('无描述');
  });

  it('画布顺序先 x 后 y', () => {
    const doc = docOf([frame('b', 900, 0), frame('a', 0, 500), frame('c', 0, 100)]);
    expect(presentationOrder(doc, doc.pages[0])).toEqual(['c', 'a', 'b']);
  });
});

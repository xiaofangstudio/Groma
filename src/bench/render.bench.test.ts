import { describe, expect, it, vi } from 'vitest';
import { createDoc } from '../core/doc';
import { fitRect } from '../core/viewport';
import { drawEditor, drawPageThumbnail, drawSelectionLayer, invalidateOverviewFrameCache } from '../render/draw';
import type { GromaDoc, Page, SceneNode } from '../core/types';

function makeDoc(): { doc: GromaDoc; page: Page } {
  const doc = createDoc('渲染基准', 1440, 900);
  const page = doc.pages[0];
  const root = doc.nodes[page.rootId];
  root.children = [];

  let count = 0;
  for (let f = 0; f < 50; f += 1) {
    const frameId = `bench-frame-${f}`;
    const frame: SceneNode = {
      id: frameId,
      type: 'frame',
      name: `画板 ${f + 1}`,
      parentId: root.id,
      children: [],
      x: (f % 10) * 300,
      y: Math.floor(f / 10) * 200,
      w: 280,
      h: 180,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      clipContent: true,
      fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
      cornerRadius: 16,
    };
    root.children.push(frameId);
    doc.nodes[frameId] = frame;
    count += 1;

    for (let i = 0; i < 100; i += 1) {
      const id = `bench-${f}-${i}`;
      const isText = i >= 90;
      const child: SceneNode = {
        id,
        type: isText ? 'text' : 'rect',
        name: isText ? `文本 ${i}` : `矩形 ${i}`,
        parentId: frameId,
        children: [],
        x: 8 + (i % 10) * 26,
        y: 8 + Math.floor(i / 10) * 15,
        w: 20,
        h: isText ? 12 : 8,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        clipContent: false,
        fills: [{ type: 'solid', color: i % 2 ? '#F2B705' : '#221C00', opacity: 1 }],
        cornerRadius: isText ? 0 : 3,
        ...(isText ? { text: '标题', fontSize: 9, fontWeight: 600 } : {}),
      };
      frame.children.push(id);
      doc.nodes[id] = child;
      count += 1;
    }
  }
  return { doc, page };
}

function makeContext() {
  const calls: Record<string, number> = {};
  const strokeColors: string[] = [];
  const ctx: Record<string, unknown> = {
    globalAlpha: 1,
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textBaseline: 'alphabetic',
    textAlign: 'left',
    filter: '',
    globalCompositeOperation: 'source-over',
  };
  const methods = [
    'setTransform',
    'clearRect',
    'fillRect',
    'save',
    'restore',
    'translate',
    'scale',
    'beginPath',
    'rect',
    'clip',
    'moveTo',
    'lineTo',
    'stroke',
    'arcTo',
    'closePath',
    'fill',
    'strokeRect',
    'fillText',
    'ellipse',
    'setLineDash',
    'rotate',
    'drawImage',
  ];
  for (const name of methods) {
    ctx[name] = () => {
      calls[name] = (calls[name] ?? 0) + 1;
      if (name === 'stroke') strokeColors.push(String(ctx.strokeStyle));
    };
  }
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls, strokeColors };
}

describe('渲染基准', () => {
  it('低倍文字不消失：缩到 3px 以下仍画文字代理块', () => {
    const doc = createDoc('文字代理', 1440, 900);
    const page = doc.pages[0];
    const root = doc.nodes[page.rootId];
    root.children = ['proxy-text'];
    doc.nodes['proxy-text'] = {
      id: 'proxy-text',
      type: 'text',
      name: '小字',
      parentId: root.id,
      children: [],
      x: 100,
      y: 100,
      w: 10,
      h: 8,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      clipContent: false,
      cornerRadius: 0,
      text: '小字',
      fontSize: 8,
      fills: [{ type: 'solid', color: '#222222', opacity: 1 }],
    } as SceneNode;
    const { ctx, calls } = makeContext();
    const stats = drawEditor(ctx, doc, page, { x: 0, y: 0, scale: 0.2 }, { w: 1420, h: 880, dpr: 1 }, []);
    expect(stats.nodesDrawn).toBe(1);
    expect(stats.nodesCulled).toBe(0);
    expect(calls.fillRect).toBeGreaterThanOrEqual(1);
  });

  it('多描边：三条描边从底层到顶层都落到画布', () => {
    const doc = createDoc('多描边', 800, 600);
    const page = doc.pages[0];
    const root = doc.nodes[page.rootId];
    root.children = ['stroke-stack'];
    doc.nodes['stroke-stack'] = {
      id: 'stroke-stack',
      type: 'rect',
      name: '三圈描边',
      parentId: root.id,
      children: [],
      x: 100,
      y: 100,
      w: 240,
      h: 140,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      clipContent: false,
      cornerRadius: 18,
      fills: [{ type: 'solid', color: '#F7F3E8', opacity: 1 }],
      strokes: [
        { color: '#FF3B30', opacity: 1, width: 2, dash: [], cap: 'butt', join: 'miter' },
        { color: '#34C759', opacity: 1, width: 6, dash: [], cap: 'butt', join: 'miter' },
        { color: '#0A84FF', opacity: 1, width: 12, dash: [], cap: 'butt', join: 'miter' },
      ],
    } as SceneNode;
    const { ctx, calls, strokeColors } = makeContext();
    drawEditor(ctx, doc, page, { x: 0, y: 0, scale: 1 }, { w: 800, h: 600, dpr: 1 }, []);
    expect(calls.stroke).toBeGreaterThanOrEqual(3);
    expect(strokeColors).toContain('#0A84FF');
    expect(strokeColors).toContain('#34C759');
    expect(strokeColors).toContain('#FF3B30');
  });

  it('多描边：隐藏的描边层不落到画布', () => {
    const doc = createDoc('隐藏描边', 800, 600);
    const page = doc.pages[0];
    const root = doc.nodes[page.rootId];
    root.children = ['stroke-hidden'];
    doc.nodes['stroke-hidden'] = {
      id: 'stroke-hidden',
      type: 'rect',
      name: '隐藏一圈',
      parentId: root.id,
      children: [],
      x: 100,
      y: 100,
      w: 240,
      h: 140,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      clipContent: false,
      cornerRadius: 18,
      fills: [{ type: 'solid', color: '#F7F3E8', opacity: 1 }],
      strokes: [
        { color: '#FF3B30', opacity: 1, width: 2, dash: [], cap: 'butt', join: 'miter' },
        { color: '#34C759', opacity: 1, width: 6, dash: [], cap: 'butt', join: 'miter', visible: false },
        { color: '#0A84FF', opacity: 1, width: 12, dash: [], cap: 'butt', join: 'miter' },
      ],
    } as SceneNode;
    const { ctx, strokeColors } = makeContext();
    drawEditor(ctx, doc, page, { x: 0, y: 0, scale: 1 }, { w: 800, h: 600, dpr: 1 }, []);
    expect(strokeColors).toContain('#0A84FF');
    expect(strokeColors).toContain('#FF3B30');
    expect(strokeColors).not.toContain('#34C759');
  });

  it('5000 节点：统计、交互降级与视口裁剪', () => {
    const { doc, page } = makeDoc();
    const total = Object.keys(doc.nodes).length - 1;
    const view = { w: 1420, h: 880, dpr: 1 };
    const fit = fitRect({ x: 0, y: 0, w: 3000, h: 1000 }, view.w - 20, view.h - 20);
    const { ctx, calls } = makeContext();

    const stats = drawEditor(ctx, doc, page, fit, view, [], { interactive: false });
    expect(total).toBeGreaterThan(5000);
    expect(stats.nodesDrawn).toBeGreaterThan(5000);
    expect(stats.shadowPasses).toBe(50);
    expect(stats.nodesCulled).toBe(0);
    expect(calls.fill + calls.fillText).toBeGreaterThan(5000);

    for (let i = 0; i < 5; i += 1) drawEditor(ctx, doc, page, fit, view, []);
    const start = performance.now();
    for (let i = 0; i < 30; i += 1) drawEditor(ctx, doc, page, fit, view, []);
    const average = (performance.now() - start) / 30;
    // mock context 只量 JS 侧绘制调用，不量 GPU 光栅；这里只做回归参考。
    console.log(`[render] 5000节点 1420×880 平均 ${average.toFixed(2)}ms · fill ${calls.fill}`);

    const quiet = drawEditor(ctx, doc, page, fit, view, [], { interactive: true });
    expect(quiet.shadowPasses).toBe(0);

    const zoomed = drawEditor(ctx, doc, page, { x: 0, y: 0, scale: 2 }, view, []);
    expect(zoomed.nodesCulled).toBeGreaterThan(300);

    // 页缩略图不应该为了 34×22 把 5000 个亚像素节点全画一遍。
    const thumbCanvas = {
      width: 0,
      height: 0,
      getContext: () => ctx,
    } as unknown as HTMLCanvasElement;
    const thumbStats = drawPageThumbnail(thumbCanvas, doc, page, 34, 22, 1);
    expect(thumbStats.nodesDrawn).toBeGreaterThanOrEqual(50);
    expect(thumbStats.nodesDrawn).toBeLessThan(100);
    expect(thumbStats.nodesCulled).toBeGreaterThanOrEqual(5000);

    const thumbStart = performance.now();
    for (let i = 0; i < 30; i += 1) drawPageThumbnail(thumbCanvas, doc, page, 34, 22, 1);
    const thumbAverage = (performance.now() - thumbStart) / 30;
    console.log(`[thumb] 34×22 平均 ${thumbAverage.toFixed(2)}ms · 节点 ${thumbStats.nodesDrawn}/${total}`);
  });

  it('600 个画板时只进入视口附近候选', () => {
    const doc = createDoc('多画板基准', 1440, 900, undefined, false);
    const page = doc.pages[0];
    const root = doc.nodes[page.rootId];
    root.children = [];
    for (let f = 0; f < 600; f += 1) {
      const frameId = `many-frame-${f}`;
      const frame: SceneNode = {
        id: frameId,
        type: 'frame',
        name: `画板 ${f + 1}`,
        parentId: root.id,
        children: [],
        x: (f % 30) * 520,
        y: Math.floor(f / 30) * 420,
        w: 400,
        h: 300,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        clipContent: true,
        fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
        cornerRadius: 16,
      };
      root.children.push(frameId);
      doc.nodes[frameId] = frame;
      for (let i = 0; i < 8; i += 1) {
        const childId = `many-${f}-${i}`;
        const child: SceneNode = {
          ...frame,
          id: childId,
          type: 'rect',
          name: `块 ${i}`,
          parentId: frameId,
          children: [],
          x: 20 + i * 40,
          y: 24,
          w: 28,
          h: 24,
          fills: [{ type: 'solid', color: '#F2B705', opacity: 1 }],
          cornerRadius: 4,
        };
        frame.children.push(childId);
        doc.nodes[childId] = child;
      }
    }
    const view = { w: 1420, h: 880, dpr: 1 };
    const { ctx } = makeContext();
    const stats = drawEditor(ctx, doc, page, { x: 0, y: 0, scale: 1 }, view, [], { interactive: true });
    expect(stats.nodesDrawn).toBeLessThan(100);

    // 10% 总览：画板保留，画板内 2.8px 的细节直接跳过，不为不可见像素做绘制。
    const overview = drawEditor(ctx, doc, page, { x: 0, y: 0, scale: 0.1 }, view, [], { interactive: true });
    expect(overview.nodesDrawn).toBeLessThan(600);
    expect(overview.nodesCulled).toBeGreaterThan(4000);
    expect(overview.shadowPasses).toBe(0);

    doc.nodes['many-frame-0'] = { ...doc.nodes['many-frame-0'], x: 200_000 };
    const moved = drawEditor(ctx, doc, page, { x: 0, y: 0, scale: 1 }, view, [], { interactive: true });
    expect(moved.nodesDrawn).toBe(stats.nodesDrawn - 9);

    const start = performance.now();
    for (let i = 0; i < 30; i += 1) drawEditor(ctx, doc, page, { x: 0, y: 0, scale: 1 }, view, []);
    console.log(`[frames] 600画板 1420×880 平均 ${((performance.now() - start) / 30).toFixed(2)}ms · 节点 ${stats.nodesDrawn}/${Object.keys(doc.nodes).length - 2}`);
  });

  it('选中层独立：只清空覆盖层并画选中框', () => {
    const { doc } = makeDoc();
    const { ctx, calls } = makeContext();
    drawSelectionLayer(ctx, doc, ['bench-frame-0'], { x: 0, y: 0, scale: 1 }, { w: 1420, h: 880, dpr: 1 });
    expect(calls.clearRect).toBe(1);
    expect(calls.strokeRect).toBeGreaterThanOrEqual(5);
    expect(calls.fillRect).toBeGreaterThanOrEqual(4);
  });

  it('百画板总览：小图分帧补齐，编辑只重建一块', () => {
    invalidateOverviewFrameCache();
    const { doc, page } = makeDoc();
    const { ctx } = makeContext();
    vi.stubGlobal('document', {
      createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
    });
    try {
      const view = { w: 1420, h: 880, dpr: 1 };
      const overview = { x: 0, y: 0, scale: 0.1 };
      let stats = drawEditor(ctx, doc, page, overview, view, []);
      expect(stats.overviewBuilt).toBe(6);
      expect(stats.overviewPending).toBe(44);

      for (let i = 0; i < 8; i += 1) stats = drawEditor(ctx, doc, page, overview, view, []);
      expect(stats.overviewPending).toBe(0);
      // 最后一帧补齐剩余小图；机器慢时前几帧少建，会让最后一帧多建 1–2 张。
      expect(stats.overviewBuilt).toBeGreaterThan(0);
      expect(stats.overviewBuilt).toBeLessThanOrEqual(24);

      const before = doc.nodes['bench-0-0'];
      doc.nodes['bench-0-0'] = { ...before, x: before.x + 1 };
      stats = drawEditor(ctx, doc, page, overview, view, []);
      expect(stats.overviewBuilt).toBe(1);
      expect(stats.overviewPending).toBe(0);
    } finally {
      vi.unstubAllGlobals();
      invalidateOverviewFrameCache();
    }
  });

  it('中倍总览：25% 仍贴画板小图', () => {
    const { doc, page } = makeDoc();
    const { ctx } = makeContext();
    vi.stubGlobal('document', {
      createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
    });
    try {
      invalidateOverviewFrameCache();
      const view = { w: 1420, h: 880, dpr: 1 };
      const stats = drawEditor(ctx, doc, page, { x: 0, y: 0, scale: 0.25 }, view, []);
      // 建图按 6 张 / 12ms 双预算；机器慢时 deadline 会先到，只断言“至少建了、没超过 6”。
      expect(stats.overviewBuilt).toBeGreaterThan(0);
      expect(stats.overviewBuilt).toBeLessThanOrEqual(6);
      expect(stats.overviewPending).toBe(50 - stats.overviewBuilt);
      expect(stats.shadowPasses).toBe(0);
    } finally {
      vi.unstubAllGlobals();
      invalidateOverviewFrameCache();
    }
  });

  it('密集画板 35%：阴影预算触发，百块画板不再逐块 blur', () => {
    const doc = createDoc('密集画板', 1440, 900, undefined, false);
    const page = doc.pages[0];
    const root = doc.nodes[page.rootId];
    root.children = [];
    for (let f = 0; f < 100; f += 1) {
      const id = `dense-${f}`;
      root.children.push(id);
      doc.nodes[id] = {
        id,
        type: 'frame',
        name: `画板 ${f + 1}`,
        parentId: root.id,
        children: [],
        x: (f % 10) * 300,
        y: Math.floor(f / 10) * 200,
        w: 280,
        h: 180,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        clipContent: true,
        fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
        cornerRadius: 16,
      };
    }
    const view = { w: 1420, h: 880, dpr: 1 };
    const { ctx } = makeContext();
    vi.stubGlobal('document', {
      createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
    });
    try {
      invalidateOverviewFrameCache();
      const stats = drawEditor(ctx, doc, page, { x: 0, y: 0, scale: 0.35 }, view, [], { interactive: false });
      expect(stats.nodesDrawn).toBe(100);
      expect(stats.overviewBuilt).toBe(6);
      expect(stats.overviewPending).toBe(94);
      expect(stats.shadowPasses).toBe(0);
    } finally {
      vi.unstubAllGlobals();
      invalidateOverviewFrameCache();
    }
  });
});

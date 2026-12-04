import { describe, expect, it } from 'vitest';
import { createDoc } from '../core/doc';
import type { SceneNode } from '../core/types';
import {
  buildPresentationHtml,
  deviceFrames,
  framePreviewSvg,
  frameSpec,
  pickRecommendedFrame,
  screenBoxPercent,
} from './deviceFrame';
import { renderFrameHtml } from '../render/html';

describe('设备边框', () => {
  it('七种边框，屏幕洞都在框内且形状合法', () => {
    const frames = deviceFrames();
    expect(frames.map((spec) => spec.id)).toEqual([
      'phone',
      'phone-android',
      'tablet',
      'laptop',
      'desktop',
      'tv',
      'watch',
    ]);
    for (const spec of frames) {
      expect(spec.screen.x).toBeGreaterThan(0);
      expect(spec.screen.y).toBeGreaterThan(0);
      expect(spec.screen.x + spec.screen.w).toBeLessThan(spec.viewBox.w);
      expect(spec.screen.y + spec.screen.h).toBeLessThan(spec.viewBox.h);
      expect(spec.screen.w).toBeGreaterThan(spec.viewBox.w * 0.5);
      expect(spec.screen.r).toBeLessThanOrEqual(Math.min(spec.screen.w, spec.screen.h) / 2);
      expect(spec.body).toContain('fill-rule="evenodd"');
      expect(spec.defs).toContain('linearGradient');
    }
  });

  it('屏幕比例与像素尺寸', () => {
    const phone = frameSpec('phone');
    expect(phone).not.toBeNull();
    const box = screenBoxPercent(phone!);
    expect(box.left).toBeCloseTo(3.6, 2);
    expect(box.top).toBeCloseTo(1.75, 2);
    expect(box.width).toBeCloseTo(92.8, 2);
    expect(box.height).toBeCloseTo(96.5, 1);
    expect(box.pxWidth).toBeCloseTo(345.2, 1);
    expect(box.pxWidth).toBeLessThan(phone!.deviceWidth);
    expect(box.radius).toBeGreaterThan(30);
  });

  it('按比例推荐边框', () => {
    expect(pickRecommendedFrame(390, 844)).toBe('phone');
    expect(pickRecommendedFrame(1024, 1366)).toBe('tablet');
    expect(pickRecommendedFrame(1180, 820)).toBe('desktop');
    expect(pickRecommendedFrame(1440, 900)).toBe('laptop');
    expect(pickRecommendedFrame(1920, 1080)).toBe('tv');
    expect(pickRecommendedFrame(220, 280)).toBe('watch');
    expect(pickRecommendedFrame(0, 0)).toBe('none');
  });

  it('缩略图带 viewBox 与纸色屏幕占位', () => {
    const svg = framePreviewSvg('laptop', 60);
    expect(svg).toContain('viewBox="0 0 1900 1240"');
    expect(svg).toContain('fill="#D8D2C1"');
    expect(svg).toContain('class="export-frame-art"');
  });
});

describe('设备预览页', () => {
  const body = '<div class="groma-node" data-node="n1" style="left:0;top:0;width:390px;height:844px">内容</div>';

  it('手机边框包住画板，给出屏幕位置与缩放，带切换脚本', () => {
    const html = buildPresentationHtml({
      title: '落地页 A&B',
      width: 390,
      height: 844,
      body,
      frame: 'phone',
      transparent: false,
    });
    expect(html).toContain('data-frame="phone"');
    expect(html).toContain('class="groma-device-frame"');
    expect(html).toContain('left:3.6%;top:1.75%;width:92.8%;height:96.5%');
    expect(html).toContain('width:372px;height:766.32px');
    expect(html).toContain('data-node="n1"');
    expect(html).toContain('落地页 A&amp;B');
    expect(html).toContain('id="groma-toggle"');
    expect(html).toContain('id="groma-fullscreen"');
    expect(html).toContain('transform:scale(0.876');
    expect(html).toContain('left:1.74px;top:0px');
    expect(html).not.toContain('<iframe');
  });

  it('无边框回落到整页画板，不带设备壳', () => {
    const html = buildPresentationHtml({
      title: '纯页面',
      width: 390,
      height: 844,
      body,
      frame: 'none',
      transparent: false,
    });
    expect(html).toContain('<main class="groma-artboard"');
    expect(html).not.toContain('groma-device-frame');
    expect(html).not.toContain('<script');
  });

  it('renderFrameHtml 传入边框后输出设备预览', () => {
    const doc = createDoc('设备预览', 390, 844);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const rect: SceneNode = {
      id: 'rect-a',
      type: 'rect',
      name: '卡片',
      parentId: frameId,
      children: [],
      x: 20,
      y: 30,
      w: 120,
      h: 80,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      clipContent: false,
      fills: [{ type: 'solid', color: '#F2B705', opacity: 1 }],
      cornerRadius: 12,
    };
    doc.nodes['rect-a'] = rect;
    doc.nodes[frameId].children = ['rect-a'];

    const framed = renderFrameHtml(doc, frameId, false, 'phone');
    expect(framed?.html).toContain('data-frame="phone"');
    expect(framed?.html).toContain('data-node="rect-a"');

    const plain = renderFrameHtml(doc, frameId);
    expect(plain?.html).not.toContain('groma-device-frame');
  });
});

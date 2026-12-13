import { describe, expect, it } from 'vitest';
import { createDoc } from '../core/doc';
import type { SceneNode } from '../core/types';
import { nodeSwiftUiText } from './swiftuiCode';

function rectNode(id: string, parentId: string): SceneNode {
  return {
    id,
    type: 'rect',
    name: 'card',
    parentId,
    children: [],
    x: 10,
    y: 12,
    w: 120,
    h: 80,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    clipContent: false,
    fills: [{ type: 'solid', color: '#2563EB', opacity: 1 }],
    cornerRadius: 16,
  };
}

describe('复制为 SwiftUI', () => {
  it('容器用 ZStack 承载子层，子层保留 offset 与圆角', () => {
    const doc = createDoc('SwiftUI 导出', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const card = rectNode('swift-card', frameId);
    const dot: SceneNode = { ...rectNode('swift-dot', card.id), type: 'ellipse', x: 20, y: 20, w: 24, h: 24 };
    const label: SceneNode = { ...rectNode('swift-label', card.id), type: 'text', name: 'label', text: '继续编辑', fontSize: 16, fontWeight: 600, x: 56, y: 22, w: 120, h: 24 };
    doc.nodes[card.id] = card;
    doc.nodes[dot.id] = dot;
    doc.nodes[label.id] = label;
    frameId && (doc.nodes[frameId].children = [card.id]);
    card.children = [dot.id, label.id];
    const code = nodeSwiftUiText(doc, frameId);
    expect(code).not.toBeNull();
    expect(code?.count).toBe(4);
    expect(code?.text).toContain('import SwiftUI');
    expect(code?.text).toContain('ZStack(alignment: .topLeading)');
    expect(code?.text).toContain('RoundedRectangle(cornerRadius: 16)');
    expect(code?.text).toContain('Text("继续编辑")');
    expect(code?.text).toContain('.offset(x: 20, y: 20)');
  });

  it('页面与缺失节点返回 null', () => {
    const doc = createDoc('SwiftUI 空', 400, 300);
    const page = doc.pages[0];
    expect(nodeSwiftUiText(doc, page.id)).toBeNull();
    expect(nodeSwiftUiText(doc, 'nope')).toBeNull();
  });

  it('线性渐变填成 LinearGradient，停止点按位置排序', () => {
    const doc = createDoc('SwiftUI 渐变', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const card = rectNode('swift-grad', frameId);
    card.fills = [
      {
        type: 'linear',
        color: '',
        x1: 0,
        y1: 0,
        x2: 120,
        y2: 0,
        opacity: 1,
        stops: [
          { id: 'a', offset: 1, color: '#FFFFFF', opacity: 1 },
          { id: 'b', offset: 0, color: '#2563EB', opacity: 1 },
        ],
      },
    ];
    doc.nodes[card.id] = card;
    doc.nodes[frameId].children = [card.id];
    const text = nodeSwiftUiText(doc, frameId)?.text ?? '';
    expect(text).toContain('LinearGradient(');
    expect(text).toContain('endPoint: UnitPoint(x: 1, y: 0)');
    // 蓝色（offset 0）必须排在白色（offset 1）前面，说明停止点按位置升序。
    const blue = text.indexOf('Color(red: 0.145, green: 0.388, blue: 0.922)');
    expect(blue).toBeGreaterThanOrEqual(0);
    expect(text.indexOf('location: 0')).toBeLessThan(text.indexOf('location: 1'));
    expect(text.indexOf('Gradient.Stop')).toBeLessThan(text.indexOf('startPoint'));
  });

  it('自动布局横向容器生成 HStack，子层不再写 offset', () => {
    const doc = createDoc('SwiftUI 自动布局', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const bar = rectNode('swift-bar', frameId);
    bar.layout = {
      mode: 'horizontal',
      gap: 8,
      padding: { top: 4, right: 6, bottom: 4, left: 6 },
      align: 'center',
      justify: 'start',
      hug: false,
    };
    const chip: SceneNode = { ...rectNode('swift-chip', bar.id), x: 6, y: 4, w: 32, h: 24 };
    doc.nodes[bar.id] = bar;
    doc.nodes[chip.id] = chip;
    bar.children = [chip.id];
    doc.nodes[frameId].children = [bar.id];
    const text = nodeSwiftUiText(doc, frameId)?.text ?? '';
    expect(text).toContain('HStack(alignment: .center, spacing: 8)');
    expect(text).toContain('.padding(EdgeInsets(top: 4, leading: 6, bottom: 4, trailing: 6))');
    expect(text).toContain('.frame(width: 32, height: 24)');
    expect(text).not.toContain('.offset(x: 6, y: 4)');
  });
});

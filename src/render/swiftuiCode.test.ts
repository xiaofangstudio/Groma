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
});

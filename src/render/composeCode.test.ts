import { describe, expect, it } from 'vitest';
import { createDoc } from '../core/doc';
import type { SceneNode } from '../core/types';
import { nodeComposeText } from './composeCode';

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

describe('复制为 Compose', () => {
  it('容器生成 Box + background，子层 offset 与文本字号正确', () => {
    const doc = createDoc('Compose 导出', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const card = rectNode('compose-card', frameId);
    const dot: SceneNode = { ...rectNode('compose-dot', card.id), type: 'ellipse', x: 20, y: 20, w: 24, h: 24 };
    const label: SceneNode = { ...rectNode('compose-label', card.id), type: 'text', name: 'label', text: '继续 $编辑', fontSize: 16, fontWeight: 600, x: 56, y: 22, w: 120, h: 24 };
    doc.nodes[card.id] = card;
    doc.nodes[dot.id] = dot;
    doc.nodes[label.id] = label;
    doc.nodes[frameId].children = [card.id];
    card.children = [dot.id, label.id];
    const code = nodeComposeText(doc, frameId);
    expect(code).not.toBeNull();
    expect(code?.count).toBe(4);
    expect(code?.text).toContain('@Composable');
    expect(code?.text).toContain('RoundedCornerShape(16.dp)');
    expect(code?.text).toContain('Color(0xFF2563EB)');
    expect(code?.text).toContain('Modifier.offset(20.dp, 20.dp)');
    expect(code?.text).toContain('"继续 \\$编辑"');
    expect(code?.text).toContain('fontSize = 16.sp');
  });

  it('页面与缺失节点返回 null', () => {
    const doc = createDoc('Compose 空', 400, 300);
    const page = doc.pages[0];
    expect(nodeComposeText(doc, page.id)).toBeNull();
    expect(nodeComposeText(doc, 'nope')).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { createDoc } from './doc';
import { nodeCompose, nodeSwiftUI } from './codegen';
import type { SceneNode } from './types';

function card(id: string, parentId: string): SceneNode {
  return {
    id,
    type: 'rect',
    name: '品牌卡片',
    parentId,
    children: [],
    x: 20,
    y: 30,
    w: 240,
    h: 120,
    rotation: 0,
    opacity: 0.9,
    visible: true,
    locked: false,
    clipContent: false,
    fills: [{ type: 'solid', color: '#2563EB', opacity: 1 }],
    strokes: [{ color: '#221C00', opacity: 1, width: 2, dash: [], cap: 'butt', join: 'miter' }],
    effects: [{ type: 'drop-shadow', x: 0, y: 8, blur: 20, color: '#221C00', opacity: 0.25, visible: true }],
    cornerRadius: 16,
  };
}

describe('图层代码生成', () => {
  it('SwiftUI 输出圆角、填充、描边、阴影、透明度与偏移', () => {
    const doc = createDoc('SwiftUI', 400, 300);
    const frameId = doc.nodes[doc.pages[0].rootId].children[0];
    doc.nodes['card'] = card('card', frameId);
    const code = nodeSwiftUI(doc, 'card');
    expect(code).toContain('RoundedRectangle(cornerRadius: 16)');
    expect(code).toContain('.fill(Color(red: 0.15, green: 0.39, blue: 0.92))');
    expect(code).toContain('.stroke(Color(red: 0.13, green: 0.11, blue: 0).opacity(1), lineWidth: 2)');
    expect(code).toContain('.shadow(');
    expect(code).toContain('.opacity(0.9)');
    expect(code).toContain('.offset(x: 20, y: 30)');
  });

  it('Compose 输出尺寸、背景、圆角裁剪、描边与偏移', () => {
    const doc = createDoc('Compose', 400, 300);
    const frameId = doc.nodes[doc.pages[0].rootId].children[0];
    doc.nodes['card'] = card('card', frameId);
    const code = nodeCompose(doc, 'card');
    expect(code).toContain('.offset(x = 20.dp, y = 30.dp)');
    expect(code).toContain('.size(240.dp, 120.dp)');
    expect(code).toContain('.clip(RoundedCornerShape(16.dp))');
    expect(code).toContain('.background(Color(0xFF2563EB))');
    expect(code).toContain('.border(2.dp, Color(0xFF221C00), RoundedCornerShape(16.dp))');
    expect(code).toContain('.alpha(0.9f)');
  });

  it('文本输出字体、颜色与容器定位', () => {
    const doc = createDoc('文本代码', 400, 300);
    const frameId = doc.nodes[doc.pages[0].rootId].children[0];
    doc.nodes['text'] = {
      ...card('text', frameId),
      type: 'text',
      text: '标题',
      fontSize: 32,
      fontWeight: 700,
      fills: [{ type: 'solid', color: '#221C00', opacity: 1 }],
      strokes: [],
      effects: [],
    };
    expect(nodeSwiftUI(doc, 'text')).toContain('.font(.system(size: 32, weight: .bold))');
    expect(nodeCompose(doc, 'text')).toContain('fontWeight = FontWeight.Bold');
    expect(nodeCompose(doc, 'text')).toContain('fontSize = 32.sp');
  });

  it('页面不出代码', () => {
    const doc = createDoc('空', 400, 300);
    expect(nodeSwiftUI(doc, doc.pages[0].rootId)).toBe('');
    expect(nodeCompose(doc, doc.pages[0].rootId)).toBe('');
  });

  it('容器递归展开子层，子层保留自身 offset', () => {
    const doc = createDoc('递归', 400, 300);
    const frameId = doc.nodes[doc.pages[0].rootId].children[0];
    const child = card('child-card', frameId);
    const text: SceneNode = {
      ...card('child-text', frameId),
      type: 'text',
      name: '说明文字',
      x: 36,
      y: 168,
      w: 200,
      h: 36,
      text: '子层内容',
      fontSize: 18,
      fills: [{ type: 'solid', color: '#221C00', opacity: 1 }],
      strokes: [],
      effects: [],
    };
    doc.nodes['child-card'] = child;
    doc.nodes['child-text'] = text;
    doc.nodes[frameId] = {
      ...doc.nodes[frameId],
      children: [...doc.nodes[frameId].children, 'child-card', 'child-text'],
    };
    const swift = nodeSwiftUI(doc, frameId);
    expect(swift).toContain('// Groma · 品牌卡片');
    expect(swift).toContain('Text("子层内容")');
    expect(swift).toContain('.offset(x: 36, y: 168)');
    const compose = nodeCompose(doc, frameId);
    expect(compose).toContain('text = "子层内容"');
    expect(compose).toContain('.offset(x = 20.dp, y = 30.dp)');
  });
});

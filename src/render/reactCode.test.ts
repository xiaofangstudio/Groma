import { describe, expect, it } from 'vitest';
import { createDoc } from '../core/doc';
import type { SceneNode } from '../core/types';
import { nodeReactText } from './reactCode';

function rectNode(id: string, parentId: string): SceneNode {
  return {
    id,
    type: 'rect',
    name: 'block',
    parentId,
    children: [],
    x: 20,
    y: 30,
    w: 80,
    h: 60,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    clipContent: false,
    fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
    cornerRadius: 8,
  };
}

describe('复制为 React', () => {
  it('容器导出函数组件，子层用内联 style 并保留文字', () => {
    const doc = createDoc('React 导出', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const child = rectNode('react-btn', frameId);
    child.name = 'primary button';
    const label: SceneNode = {
      ...rectNode('react-label', child.id),
      type: 'text',
      name: 'label',
      text: '继续 {编辑}',
      fontSize: 16,
    };
    doc.nodes[child.id] = child;
    doc.nodes[label.id] = label;
    doc.nodes[frameId].children = [child.id];
    child.children = [label.id];
    const code = nodeReactText(doc, frameId);
    expect(code).not.toBeNull();
    expect(code?.count).toBe(3);
    expect(code?.text).toContain('return (');
    expect(code?.text).toContain('style={{');
    expect(code?.text).toContain('fontSize: "16px"');
    expect(code?.text).toContain('继续 &#123;编辑&#125;');
  });

  it('画板与切片不导出，空子树返回 null', () => {
    const doc = createDoc('React 空', 400, 300);
    const page = doc.pages[0];
    expect(nodeReactText(doc, page.id)).toBeNull();
    expect(nodeReactText(doc, 'missing')).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { createDoc } from './doc';
import { isDefaultLayerName, lintDoc, lintSummary } from './lint';
import type { GromaDoc, SceneNode, Style } from './types';

function rect(doc: GromaDoc, id: string, name: string, parentId: string): SceneNode {
  const base = Object.values(doc.nodes).find((node) => node.type === 'frame') as SceneNode;
  const node = { ...base, id, name, parentId, children: [], strokes: [], fills: [{ type: 'solid' as const, color: '#2563EB', opacity: 1 }] };
  doc.nodes[id] = node;
  doc.nodes[parentId].children = [...doc.nodes[parentId].children, id];
  return node;
}

const fillStyle: Style = { id: 'st-fill', name: '主色', kind: 'fill', fills: [{ type: 'solid', color: '#2563EB', opacity: 1 }] };
const textStyle: Style = {
  id: 'st-text',
  name: '正文',
  kind: 'text',
  textStyle: {
    fontSize: 14,
    fontWeight: 400,
    fontFamily: 'Inter',
    italic: false,
    align: 'left',
    lineHeight: 1.5,
    letterSpacing: 0,
    paragraphSpacing: 0,
    listStyle: 'none',
  },
};

describe('isDefaultLayerName', () => {
  it('识别中英文默认名，正常名字不算', () => {
    expect(isDefaultLayerName('矩形 1')).toBe(true);
    expect(isDefaultLayerName('Frame 12')).toBe(true);
    expect(isDefaultLayerName('Rectangle')).toBe(true);
    expect(isDefaultLayerName('主按钮')).toBe(false);
    expect(isDefaultLayerName('矩形 / 主组件')).toBe(false);
  });
});

describe('lintDoc', () => {
  it('没建样式时不指责硬编码颜色，但仍报默认名', () => {
    const doc = createDoc();
    const frame = doc.nodes[doc.nodes[doc.pages[0].rootId].children[0]];
    rect(doc, 'r1', '矩形 2', frame.id);
    const findings = lintDoc(doc);
    expect(findings).toHaveLength(1);
    expect(findings[0].kind).toBe('name');
    expect(findings[0].nodeId).toBe('r1');
    expect(findings[0].pageName).toBe(doc.pages[0].name);
  });

  it('有样式时报告未挂样式的填充与字号', () => {
    const doc = createDoc();
    doc.styles = { 'st-fill': fillStyle, 'st-text': textStyle };
    const frame = doc.nodes[doc.nodes[doc.pages[0].rootId].children[0]];
    rect(doc, 'r1', '卡片', frame.id);
    const findings = lintDoc(doc);
    // 画板自己那条白色填充也还没挂样式，一并报出来。
    expect(findings.map((item) => item.kind)).toEqual(['fill', 'fill']);
    expect(findings.some((item) => item.nodeId === 'r1')).toBe(true);

    (doc.nodes.r1 as SceneNode).styleRefs = { fill: 'st-fill' };
    expect(lintDoc(doc).map((item) => item.nodeId)).toEqual([frame.id]);

    (doc.nodes[frame.id] as SceneNode).styleRefs = { fill: 'st-fill' };
    expect(lintDoc(doc)).toHaveLength(0);
  });

  it('摘要按类型计数', () => {
    const counts = lintSummary([
      { nodeId: 'a', nodeName: 'a', pageId: 'p', pageName: 'p', kind: 'fill', message: '' },
      { nodeId: 'b', nodeName: 'b', pageId: 'p', pageName: 'p', kind: 'name', message: '' },
    ]);
    expect(counts).toEqual({ fill: 1, stroke: 0, font: 0, name: 1 });
  });
});

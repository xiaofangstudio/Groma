import { describe, expect, it } from 'vitest';
import { createDoc } from './doc';
import { collectTextReplacements, renamedByQuery, textReplacePatch } from './textReplace';
import type { GromaDoc, SceneNode } from './types';

function textNode(doc: GromaDoc, id: string, parentId: string, name: string, text: string): SceneNode {
  const base = Object.values(doc.nodes).find((node) => node.type === 'frame') as SceneNode;
  const node = {
    ...base,
    id,
    type: 'text' as const,
    name,
    parentId,
    children: [],
    fills: [],
    strokes: [],
    text,
    fontSize: 16,
    fontWeight: 400,
  };
  doc.nodes[id] = node;
  const parent = doc.nodes[parentId];
  parent.children = [...parent.children, id];
  return node;
}

describe('collectTextReplacements', () => {
  it('只在含匹配的文本图层里替换，且全文出现都换', () => {
    const doc = createDoc();
    const page = doc.pages[0];
    const frame = doc.nodes[doc.nodes[page.rootId].children[0]];
    textNode(doc, 't1', frame.id, '报名文案', '立即报名，报名免费');
    textNode(doc, 't2', frame.id, '说明', '与匹配无关');
    const hits = collectTextReplacements(doc, '报名', '申请');
    expect(hits).toHaveLength(1);
    expect(hits[0].nodeId).toBe('t1');
    expect(hits[0].after).toBe('立即申请，申请免费');
    expect(textReplacePatch(hits[0]).patch.text).toBe('立即申请，申请免费');
  });

  it('按页面过滤，空替换等于删除匹配文本', () => {
    const doc = createDoc();
    const page = doc.pages[0];
    const frame = doc.nodes[doc.nodes[page.rootId].children[0]];
    textNode(doc, 't1', frame.id, '按钮', '继续编辑');
    expect(collectTextReplacements(doc, '继续', '', page.id)[0].after).toBe('编辑');
    expect(collectTextReplacements(doc, '继续', '', 'page-not-exist')).toHaveLength(0);
  });

  it('查找与替换相同时不产生命中', () => {
    const doc = createDoc();
    const page = doc.pages[0];
    const frame = doc.nodes[doc.nodes[page.rootId].children[0]];
    textNode(doc, 't1', frame.id, '标题', '欢迎回来');
    expect(collectTextReplacements(doc, '欢迎', '欢迎')).toHaveLength(0);
  });
});

describe('renamedByQuery', () => {
  it('命中才给出新名字，替换后为空则拒绝', () => {
    expect(renamedByQuery('按钮 / 主组件', '按钮', '主按钮')).toBe('主按钮 / 主组件');
    expect(renamedByQuery('按钮', '按钮', '')).toBeNull();
    expect(renamedByQuery('卡片', '按钮', '主按钮')).toBeNull();
  });
});

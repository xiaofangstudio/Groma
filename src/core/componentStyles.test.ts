import { describe, expect, it } from 'vitest';
import { applyCommand, importComponentFromDoc, refreshComponentFromDoc } from './commands';
import { createDoc } from './doc';
import { componentTransferIssues, componentSourceState } from './library';
import type { GromaDoc, SceneNode, Style } from './types';

function rect(id: string, parentId: string, fill: string, styleId?: string): SceneNode {
  return {
    id,
    type: 'rect',
    name: id,
    parentId,
    children: [],
    x: 0,
    y: 0,
    w: 180,
    h: 64,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    clipContent: false,
    fills: [{ type: 'solid', color: fill, opacity: 1 }],
    strokes: [],
    cornerRadius: 12,
    styleRefs: styleId ? { fill: styleId } : undefined,
  };
}

function sourceWithStyle(): GromaDoc {
  let doc = createDoc('来源工程', 600, 400, '来源画板');
  const boardId = doc.nodes[doc.pages[0].rootId].children[0];
  const card: SceneNode = {
    ...rect('card', boardId, '#2563EB', 'style-blue'),
    type: 'frame',
    name: '蓝色按钮',
    w: 220,
    h: 96,
    isComponent: true,
    children: ['card-label'],
  };
  doc = applyCommand(doc, { type: 'insert', parentId: boardId, node: card }).doc;
  doc = applyCommand(doc, { type: 'insert', parentId: 'card', node: rect('card-label', 'card', '#2563EB', 'style-blue') }).doc;
  const style: Style = { id: 'style-blue', name: '主色', kind: 'fill', fills: [{ type: 'solid', color: '#2563EB', opacity: 1 }] };
  return { ...doc, styles: { 'style-blue': style }, styleOrder: ['style-blue'] };
}

function maker(prefix: string): (type: string) => string {
  let seq = 0;
  return (type) => `${prefix}-${type}-${++seq}`;
}

describe('跨工程组件样式', () => {
  it('导入主组件时把命名样式整条带进目标工程并重映射', () => {
    const source = sourceWithStyle();
    const target = createDoc('目标工程', 800, 600);
    const parentId = target.nodes[target.pages[0].rootId].children[0];
    const result = importComponentFromDoc(target, source, 'card', maker('imp'), parentId, 20, 30, {
      projectId: 'p-source',
      projectName: '来源工程',
      nodeId: 'card',
      nodeName: '蓝色按钮',
    });
    const root = result.node as SceneNode;
    const styleId = root.librarySource?.styleMap?.['style-blue'];
    expect(styleId).toBeTruthy();
    expect(result.doc.styles?.[styleId as string]).toMatchObject({ name: '主色', kind: 'fill' });
    expect(result.doc.styleOrder).toContain(styleId);
    expect(result.doc.nodes[root.children[0]].styleRefs?.fill).toBe(styleId);
    expect(componentTransferIssues(source, 'card')).not.toContain('命名样式');
    expect(componentSourceState(result.doc, root.id, source, 'card')).toBe('same');
  });

  it('刷新组件复用已导入样式，不再造重复副本', () => {
    const source = sourceWithStyle();
    const target = createDoc('目标工程', 800, 600);
    const parentId = target.nodes[target.pages[0].rootId].children[0];
    const imported = importComponentFromDoc(target, source, 'card', maker('a'), parentId, 20, 30, {
      projectId: 'p-source',
      projectName: '来源工程',
      nodeId: 'card',
      nodeName: '蓝色按钮',
    });
    const root = imported.node as SceneNode;
    const styleId = root.librarySource?.styleMap?.['style-blue'];
    const refreshed = refreshComponentFromDoc(imported.doc, root.id, source, 'card', maker('b'));
    expect(Object.keys(refreshed.doc.styles ?? {})).toHaveLength(1);
    const nextRoot = refreshed.doc.nodes[root.id];
    expect(nextRoot.librarySource?.styleMap?.['style-blue']).toBe(styleId);
    expect(refreshed.doc.nodes[nextRoot.children[0]].styleRefs?.fill).toBe(styleId);
  });

  it('目标工程已有同名样式时带来源工程后缀，不覆盖本地样式', () => {
    const source = sourceWithStyle();
    const base = createDoc('目标工程', 800, 600);
    const local: Style = { id: 'local-blue', name: '主色', kind: 'fill', fills: [{ type: 'solid', color: '#111111', opacity: 1 }] };
    const target: GromaDoc = { ...base, styles: { 'local-blue': local }, styleOrder: ['local-blue'] };
    const parentId = target.nodes[target.pages[0].rootId].children[0];
    const result = importComponentFromDoc(target, source, 'card', maker('c'), parentId, 20, 30, {
      projectId: 'p-source',
      projectName: '来源工程',
      nodeId: 'card',
      nodeName: '蓝色按钮',
    });
    const imported = Object.values(result.doc.styles ?? {}).filter((style) => style.id !== 'local-blue');
    expect(imported).toHaveLength(1);
    expect(imported[0].name).toBe('主色 · 来源工程');
    expect(result.doc.styles?.['local-blue']).toEqual(local);
  });
});

import { describe, expect, it } from 'vitest';
import { createDoc } from './doc';
import { publishCandidates, publishAllToLibrary, publishedComponents, sourceUpdateCandidates, updateAllFromSources } from './libraryBatch';
import { applyCommand, importComponentFromDoc, publishComponent } from './commands';
import type { SceneNode } from './types';

function frame(id: string, parentId: string, name: string, x = 0): SceneNode {
  return {
    id,
    type: 'frame',
    name,
    parentId,
    children: [],
    x,
    y: 0,
    w: 120,
    h: 60,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    clipContent: false,
    fills: [],
    strokes: [],
    cornerRadius: 0,
    isComponent: true,
  };
}

function docWithComponents() {
  let doc = createDoc('批量发布', 600, 400);
  const root = doc.nodes[doc.pages[0].rootId];
  doc = applyCommand(doc, { type: 'insert', parentId: root.id, node: frame('cmp-a', root.id, '按钮 A', 20) }).doc;
  doc = applyCommand(doc, { type: 'insert', parentId: root.id, node: frame('cmp-b', root.id, '按钮 B', 180) }).doc;
  return doc;
}

describe('批量发布到本机库', () => {
  it('首次发布全部未发布组件，已发布且未改动的下次跳过', () => {
    const doc = docWithComponents();
    expect(publishCandidates(doc).map((item) => item.name)).toEqual(['按钮 A', '按钮 B']);
    const first = publishAllToLibrary(doc, '2026-12-06T08:40:00.000Z');
    expect(first.published).toEqual(['cmp-a', 'cmp-b']);
    expect(first.doc.nodes['cmp-a'].libraryPublication?.version).toBe(1);
    expect(first.doc.nodes['cmp-b'].libraryPublication?.version).toBe(1);
    expect(publishCandidates(first.doc)).toEqual([]);
    expect(publishAllToLibrary(first.doc, '2026-12-06T08:41:00.000Z').published).toEqual([]);
  });

  it('只发布改动过的组件，版本递增且历史摘要记录改动', () => {
    const first = publishAllToLibrary(docWithComponents(), '2026-12-06T08:40:00.000Z');
    const changed = {
      ...first.doc,
      nodes: {
        ...first.doc.nodes,
        'cmp-a': { ...first.doc.nodes['cmp-a'], name: '按钮 A 新版' },
      },
    };
    expect(publishCandidates(changed).map((item) => item.id)).toEqual(['cmp-a']);
    const second = publishAllToLibrary(changed, '2026-12-06T08:42:00.000Z');
    expect(second.published).toEqual(['cmp-a']);
    expect(second.doc.nodes['cmp-a'].libraryPublication?.version).toBe(2);
    expect(second.doc.nodes['cmp-b'].libraryPublication?.version).toBe(1);
    expect(second.doc.nodes['cmp-a'].libraryVersions?.[0].summary).toContain('按钮 A 新版');
  });

  it('跳过变体成员和从本机库导入的组件', () => {
    const doc = docWithComponents();
    const withSkip = {
      ...doc,
      nodes: {
        ...doc.nodes,
        'cmp-a': { ...doc.nodes['cmp-a'], variantSetId: 'set-1' },
        'cmp-b': {
          ...doc.nodes['cmp-b'],
          librarySource: { projectId: 'p', projectName: '来源', nodeId: 'src', nodeName: '按钮 B' },
        },
      },
    };
    expect(publishCandidates(withSkip)).toEqual([]);
  });

  it('列出已发布组件用于取消发布，导入组件与变体成员不混入', () => {
    const first = publishAllToLibrary(docWithComponents(), '2026-12-06T08:40:00.000Z');
    expect(publishedComponents(first.doc)).toEqual([
      { id: 'cmp-a', name: '按钮 A', version: 1 },
      { id: 'cmp-b', name: '按钮 B', version: 1 },
    ]);
    const mixed = {
      ...first.doc,
      nodes: {
        ...first.doc.nodes,
        'cmp-a': { ...first.doc.nodes['cmp-a'], variantSetId: 'set-1' },
        'cmp-b': {
          ...first.doc.nodes['cmp-b'],
          librarySource: { projectId: 'p', projectName: '来源', nodeId: 'src', nodeName: '按钮 B' },
        },
      },
    };
    expect(publishedComponents(mixed)).toEqual([]);
  });

  it('只更新来源已发布新版本的导入组件，并同步实例', () => {
    let source = createDoc('来源', 600, 400, '来源画板');
    const boardId = source.nodes[source.pages[0].rootId].children[0];
    const root: SceneNode = { ...frame('cmp-source', boardId, '导入卡片', 30), w: 220, h: 96, children: ['cmp-label'] };
    source = applyCommand(source, { type: 'insert', parentId: boardId, node: root }).doc;
    const label: SceneNode = {
      ...frame('cmp-label', 'cmp-source', '标题', 0),
      type: 'text',
      w: 160,
      h: 24,
      isComponent: undefined,
      text: 'v1',
      fontSize: 16,
      fontWeight: 500,
      fontFamily: 'Inter',
      fills: [],
    };
    source = applyCommand(source, { type: 'insert', parentId: 'cmp-source', node: label }).doc;
    source = publishComponent(source, 'cmp-source', '2026-12-06T08:00:00.000Z').doc;

    const target = createDoc('目标', 800, 600);
    const targetRoot = target.nodes[target.pages[0].rootId];
    const imported = importComponentFromDoc(target, source, 'cmp-source', (type) => `imp-${type}-${Math.random()}`, targetRoot.id, 40, 40, {
      projectId: 'p-source',
      projectName: '来源',
      nodeId: 'cmp-source',
      nodeName: '导入卡片',
    });
    const master = imported.node as SceneNode;
    const withInstance = applyCommand(imported.doc, { type: 'create-instance', id: master.id, makeId: (type) => `inst-${type}-1` }).doc;
    expect(sourceUpdateCandidates(withInstance, new Map([['p-source', source]]))).toEqual([]);

    source = {
      ...source,
      nodes: {
        ...source.nodes,
        'cmp-source': { ...source.nodes['cmp-source'], w: 300 },
        'cmp-label': { ...source.nodes['cmp-label'], text: 'v2 标题' },
      },
    };
    source = publishComponent(source, 'cmp-source', '2026-12-06T09:00:00.000Z').doc;
    const sources = new Map([['p-source', source]]);
    const candidates = sourceUpdateCandidates(withInstance, sources);
    expect(candidates.map((item) => item.name)).toEqual(['导入卡片']);
    expect(candidates[0].version).toBe(1);
    expect(candidates[0].sourceVersion).toBe(2);

    const result = updateAllFromSources(withInstance, sources, (type) => `up-${type}-1`);
    expect(result.updated).toEqual([master.id]);
    expect(result.doc.nodes[master.id].w).toBe(300);
    const instance = Object.values(result.doc.nodes).find((node) => node.componentOf === master.id);
    expect(instance).toBeTruthy();
    expect(result.doc.nodes[instance!.children[0]].text).toBe('v2 标题');
    expect(result.doc.nodes[master.id].librarySource?.version).toBe(2);
  });
});

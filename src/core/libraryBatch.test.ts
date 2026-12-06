import { describe, expect, it } from 'vitest';
import { createDoc } from './doc';
import { publishCandidates, publishAllToLibrary } from './libraryBatch';
import { applyCommand } from './commands';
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
});

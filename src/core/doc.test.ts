import { describe, expect, it } from 'vitest';
import { childrenOf, countArtboards, createDoc, visibleLayerOrder, visibleLayerRows } from './doc';

describe('createDoc', () => {
  it('新建工程包含一页、一个根节点和一个 1440×900 画板', () => {
    const doc = createDoc('测试工程');
    expect(doc.version).toBe(1);
    expect(doc.name).toBe('测试工程');
    expect(doc.pages).toHaveLength(1);

    const page = doc.pages[0];
    const root = doc.nodes[page.rootId];
    expect(root.type).toBe('page');

    const frames = childrenOf(doc, root.id);
    expect(frames).toHaveLength(1);
    expect(frames[0].type).toBe('frame');
    expect(frames[0].w).toBe(1440);
    expect(frames[0].h).toBe(900);
    expect(frames[0].fills[0].color).toBe('#FFFFFF');
    expect(frames[0].parentId).toBe(root.id);
  });

  it('可以创建指定尺寸与名称的画板', () => {
    const doc = createDoc('手机稿', 390, 844, '手机 390');
    const page = doc.pages[0];
    const frame = doc.nodes[page.rootId].children.map((id) => doc.nodes[id])[0];
    expect(frame.w).toBe(390);
    expect(frame.h).toBe(844);
    expect(frame.name).toBe('手机 390');
  });

  it('尺寸会被夹到可用范围', () => {
    const doc = createDoc('夹取', 0, 99999);
    const page = doc.pages[0];
    const frame = doc.nodes[page.rootId].children.map((id) => doc.nodes[id])[0];
    expect(frame.w).toBe(1);
    expect(frame.h).toBe(16384);
  });

  it('画板计数穿透区块但忽略根级路径', () => {
    const doc = createDoc();
    const page = doc.pages[0];
    const root = doc.nodes[page.rootId];
    const frame = doc.nodes[root.children[0]];
    const section = {
      ...frame,
      id: 'section-x',
      type: 'section' as const,
      parentId: root.id,
      children: [frame.id],
      fills: [],
      clipContent: false,
    };
    const path = {
      ...frame,
      id: 'path-x',
      type: 'path' as const,
      parentId: root.id,
      children: [],
      pathData: 'M 0 0 L 20 20',
    };
    const slice = {
      ...frame,
      id: 'slice-x',
      type: 'slice' as const,
      parentId: root.id,
      children: [],
      fills: [],
    };
    frame.parentId = section.id;
    doc.nodes[section.id] = section;
    doc.nodes[path.id] = path;
    doc.nodes[slice.id] = slice;
    root.children = [section.id, path.id, slice.id];
    expect(countArtboards(doc, root.id)).toBe(1);
  });

  it('每个节点 id 唯一且 children 与 parentId 对应', () => {
    const doc = createDoc();
    const ids = Object.keys(doc.nodes);
    expect(new Set(ids).size).toBe(ids.length);

    for (const node of Object.values(doc.nodes)) {
      for (const childId of node.children) {
        expect(doc.nodes[childId].parentId).toBe(node.id);
      }
    }
  });
});

describe('visibleLayerOrder', () => {
  it('顶层在上，折叠的子层不出现', () => {
    const doc = createDoc();
    const page = doc.pages[0];
    const root = doc.nodes[page.rootId];
    doc.nodes.a = { ...doc.nodes[root.children[0]], id: 'a', parentId: root.id, children: [] };
    doc.nodes.b = { ...doc.nodes[root.children[0]], id: 'b', parentId: root.id, children: [] };
    root.children = ['a', 'b'];
    expect(visibleLayerOrder(doc, root.id, new Set())).toEqual(['b', 'a']);
  });

  it('展开的子层紧跟父层，顺序同样自顶向下', () => {
    const doc = createDoc();
    const page = doc.pages[0];
    const root = doc.nodes[page.rootId];
    const frame = doc.nodes[root.children[0]];
    doc.nodes.c1 = { ...frame, id: 'c1', type: 'rect' as const, parentId: frame.id, children: [], fills: [] };
    doc.nodes.c2 = { ...frame, id: 'c2', type: 'rect' as const, parentId: frame.id, children: [], fills: [] };
    frame.children = ['c1', 'c2'];
    root.children = [frame.id];
    expect(visibleLayerOrder(doc, root.id, new Set())).toEqual([frame.id]);
    expect(visibleLayerOrder(doc, root.id, new Set([frame.id]))).toEqual([frame.id, 'c2', 'c1']);
    expect(visibleLayerRows(doc, root.id, new Set([frame.id]))).toEqual([
      { id: frame.id, depth: 0 },
      { id: 'c2', depth: 1 },
      { id: 'c1', depth: 1 },
    ]);
    expect(visibleLayerOrder(doc, root.id, new Set([frame.id]))).toEqual(
      visibleLayerRows(doc, root.id, new Set([frame.id])).map((row) => row.id),
    );
  });
});

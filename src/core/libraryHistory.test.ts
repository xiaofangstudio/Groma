import { describe, expect, it } from 'vitest';
import { applyCommand } from './commands';
import { createDoc } from './doc';
import { MAX_LIBRARY_VERSIONS, compareSnapshots, componentSnapshot, describeChange, publishVersion, rollbackVersion } from './libraryHistory';
import type { SceneNode } from './types';

function rootId(doc: ReturnType<typeof createDoc>): string {
  return doc.pages[0].rootId;
}

function rect(id: string, parentId: string, x = 0, y = 0): SceneNode {
  return {
    id,
    type: 'rect',
    name: id,
    parentId,
    children: [],
    x,
    y,
    w: 100,
    h: 80,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    clipContent: false,
    fills: [{ type: 'solid', color: '#D9D9D9', opacity: 1 }],
    cornerRadius: 0,
  };
}

function frame(id: string, parentId: string, children: string[] = []): SceneNode {
  return {
    id,
    type: 'frame',
    name: '按钮组件',
    parentId,
    children,
    x: 40,
    y: 20,
    w: 240,
    h: 120,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    clipContent: true,
    fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
    cornerRadius: 12,
    isComponent: true,
  };
}

function componentDoc() {
  let doc = createDoc('发布历史测试');
  const root = rootId(doc);
  doc = applyCommand(doc, { type: 'insert', parentId: root, node: frame('cmp', root) }).doc;
  doc = applyCommand(doc, { type: 'insert', parentId: 'cmp', node: rect('bg', 'cmp') }).doc;
  return applyCommand(doc, { type: 'insert', parentId: 'cmp', node: rect('txt', 'cmp', 8, 12) }).doc;
}

describe('本机库发布历史', () => {
  it('首次发布记录节点数与结构摘要，历史只有一个版本', () => {
    const doc = componentDoc();
    const result = publishVersion(doc, 'cmp', '2026-12-04T13:00:00.000Z');
    const root = result.doc.nodes.cmp;
    expect(root.libraryPublication?.version).toBe(1);
    expect(root.libraryVersions?.length).toBe(1);
    expect(root.libraryVersions?.[0].summary).toBe('首次发布');
    expect(Object.keys(root.libraryVersions?.[0].snapshot ?? {}).sort()).toEqual(['bg', 'cmp', 'txt']);
    expect(root.libraryVersions?.[0].snapshot.cmp.libraryVersions).toBeUndefined();
  });

  it('发布说明去空格后同时写到当前版本与历史条目', () => {
    const result = publishVersion(componentDoc(), 'cmp', '2026-12-04T13:00:00.000Z', '  按钮圆角统一为 12  ');
    const root = result.doc.nodes.cmp;
    expect(root.libraryPublication?.note).toBe('按钮圆角统一为 12');
    expect(root.libraryVersions?.[0].note).toBe('按钮圆角统一为 12');

    const blank = publishVersion(result.doc, 'cmp', '2026-12-04T13:01:00.000Z', '   ');
    expect(blank.doc.nodes.cmp.libraryPublication?.note).toBeUndefined();
    expect(blank.doc.nodes.cmp.libraryVersions?.[0].note).toBeUndefined();
  });

  it('改一层再发布，摘要点出改动层名，快照与上一版不同', () => {
    let doc = publishVersion(componentDoc(), 'cmp', '2026-12-04T13:00:00.000Z').doc;
    doc = applyCommand(doc, { type: 'patch', id: 'bg', patch: { fills: [{ type: 'solid', color: '#111111', opacity: 1 }] } }).doc;
    const result = publishVersion(doc, 'cmp', '2026-12-04T13:01:00.000Z');
    const versions = result.doc.nodes.cmp.libraryVersions ?? [];
    expect(versions.length).toBe(2);
    expect(result.doc.nodes.cmp.libraryPublication?.version).toBe(2);
    expect(versions[0].summary).toContain('改动 1 层');
    expect(versions[0].summary).toContain('bg');
    expect(versions[0].fingerprint).not.toBe(versions[1].fingerprint);
  });

  it('回滚到 v1 还原颜色与子层数量，并生成 v3 摘要“回滚到 v1”', () => {
    let doc = publishVersion(componentDoc(), 'cmp', '2026-12-04T13:00:00.000Z').doc;
    doc = applyCommand(doc, { type: 'patch', id: 'bg', patch: { fills: [{ type: 'solid', color: '#111111', opacity: 1 }] } }).doc;
    doc = applyCommand(doc, { type: 'insert', parentId: 'cmp', node: rect('extra', 'cmp') }).doc;
    doc = publishVersion(doc, 'cmp', '2026-12-04T13:01:00.000Z').doc;
    expect(doc.nodes.cmp.children).toContain('extra');
    const result = rollbackVersion(doc, 'cmp', 1, '2026-12-04T13:02:00.000Z');
    const root = result.doc.nodes.cmp;
    expect(root.children).toEqual(['bg', 'txt']);
    expect(result.doc.nodes.extra).toBeUndefined();
    expect(result.doc.nodes.bg.fills[0]).toMatchObject({ color: '#D9D9D9' });
    expect(root.libraryPublication?.version).toBe(3);
    expect(root.libraryVersions?.[0].summary).toBe('回滚到 v1');
    expect(root.libraryVersions?.length).toBe(3);
    expect(root.x).toBe(40);
    expect(root.y).toBe(20);
  });

  it('不存在的版本拒绝回滚，历史最多 8 条', () => {
    let doc = componentDoc();
    for (let i = 0; i < 10; i += 1) {
      doc = publishVersion(doc, 'cmp', `2026-12-04T13:0${i}:00.000Z`).doc;
    }
    expect(doc.nodes.cmp.libraryVersions?.length).toBe(MAX_LIBRARY_VERSIONS);
    expect(() => rollbackVersion(doc, 'cmp', 99)).toThrow('没有找到 v99');
  });

  it('摘要函数把新增/删除/改动拼成一行，结构不变时说“结构不变”', () => {
    const a = componentSnapshot(componentDoc(), 'cmp');
    expect(describeChange(compareSnapshots(a, a, 'cmp'))).toBe('结构不变');
    const next = { ...a, extra: rect('extra', 'cmp') };
    expect(describeChange(compareSnapshots(a, next, 'cmp'))).toContain('新增 1 层');
  });
});

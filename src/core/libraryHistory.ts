import type { GromaDoc, LibraryVersion, SceneNode } from './types';
import type { CommandResult } from './commands';

/** 本机库每个主组件最多留 8 个发布版本，scene.json 不会被历史撑爆。 */
export const MAX_LIBRARY_VERSIONS = 8;

/** 快照里不保留发布记录本身，否则每版都会嵌进上一版，scene.json 指数膨胀。 */
function snapshotNode(node: SceneNode): SceneNode {
  const { libraryPublication: _pub, libraryVersions: _versions, librarySource: _source, ...rest } = node;
  return { ...rest, children: [...node.children] };
}

/** 主组件当前子树（含根）的快照；根节点保留本地 x/y。 */
export function componentSnapshot(doc: GromaDoc, rootId: string): Record<string, SceneNode> {
  const out: Record<string, SceneNode> = {};
  const stack = [rootId];
  while (stack.length) {
    const id = stack.pop();
    if (!id) continue;
    const node = doc.nodes[id];
    if (!node || out[id]) continue;
    out[id] = snapshotNode(node);
    for (const child of node.children) stack.push(child);
  }
  return out;
}

/**
 * 子树指纹：忽略 id、父级、本机库来源与根节点坐标，
 * 只留会改变组件外观与结构的内容，用于判断“这次发布到底改了什么”。
 */
export function subtreeFingerprint(snapshot: Record<string, SceneNode>, rootId: string): string {
  const walk = (id: string, root: boolean): unknown => {
    const node = snapshot[id];
    if (!node) return null;
    const { libraryPublication: _pub, libraryVersions: _versions, librarySource: _source, ...rest } = node;
    const copy: SceneNode = { ...rest, children: [] as string[], x: root ? 0 : node.x, y: root ? 0 : node.y };
    return [copy, node.children.map((child) => walk(child, false))];
  };
  return JSON.stringify(walk(rootId, true));
}

/** 单层内容指纹：不含子层，避免一层改动把整条祖先链都算成“改动”。 */
function localFingerprint(snapshot: Record<string, SceneNode>, id: string, root: boolean): string {
  const node = snapshot[id];
  if (!node) return 'null';
  const { libraryPublication: _pub, libraryVersions: _versions, librarySource: _source, ...rest } = node;
  return JSON.stringify({ ...rest, children: [], x: root ? 0 : node.x, y: root ? 0 : node.y });
}

export interface SubtreeChange {
  added: number;
  removed: number;
  changed: number;
  /** 改动过的图层名，最多 3 个，用于摘要文案。 */
  changedNames: string[];
}

export function compareSnapshots(
  prev: Record<string, SceneNode> | null,
  next: Record<string, SceneNode>,
  rootId: string,
): SubtreeChange {
  if (!prev) return { added: Object.keys(next).length, removed: 0, changed: 0, changedNames: [] };
  const prevIds = new Set(Object.keys(prev));
  const nextIds = new Set(Object.keys(next));
  let added = 0;
  let removed = 0;
  let changed = 0;
  const changedNames: string[] = [];
  for (const id of nextIds) {
    if (!prevIds.has(id)) {
      added += 1;
      continue;
    }
    if (localFingerprint(prev, id, id === rootId) !== localFingerprint(next, id, id === rootId)) {
      changed += 1;
      if (changedNames.length < 3 && next[id]?.name) changedNames.push(next[id].name);
    }
  }
  for (const id of prevIds) {
    if (!nextIds.has(id)) removed += 1;
  }
  return { added, removed, changed, changedNames };
}

export function describeChange(change: SubtreeChange): string {
  if (change.added === 0 && change.removed === 0 && change.changed === 0) return '结构不变';
  const parts: string[] = [];
  if (change.added > 0) parts.push(`新增 ${change.added} 层`);
  if (change.removed > 0) parts.push(`删除 ${change.removed} 层`);
  if (change.changed > 0) {
    const names = change.changedNames.length ? `（${change.changedNames.join('、')}）` : '';
    parts.push(`改动 ${change.changed} 层${names}`);
  }
  return parts.join(' · ');
}

function buildEntry(
  snapshot: Record<string, SceneNode>,
  rootId: string,
  version: number,
  publishedAt: string,
  prev: LibraryVersion | undefined,
  note?: string,
): LibraryVersion {
  const summary = prev ? describeChange(compareSnapshots(prev.snapshot, snapshot, rootId)) : '首次发布';
  return {
    version,
    publishedAt,
    summary,
    ...(note ? { note } : {}),
    fingerprint: subtreeFingerprint(snapshot, rootId),
    snapshot,
  };
}

/** 发布到本机库：版本递增，并把这次内容留进发布历史。 */
export function publishVersion(
  doc: GromaDoc,
  id: string,
  publishedAt = new Date().toISOString(),
  rawNote = '',
): CommandResult {
  const node = doc.nodes[id];
  if (!node || node.type !== 'frame' || !node.isComponent) throw new Error('只有主组件能发布到本机库');
  if (node.variantSetId || node.isVariantSet) throw new Error('变体组件暂不支持发布到本机库');
  if (node.librarySource) throw new Error('从本机库导入的组件不能再次发布');
  if (!publishedAt) throw new Error('发布时间不能为空');
  const version = (node.libraryPublication?.version ?? 0) + 1;
  const snapshot = componentSnapshot(doc, id);
  const history = node.libraryVersions ?? [];
  const note = rawNote.trim().slice(0, 500);
  const entry = buildEntry(snapshot, id, version, publishedAt, history[0], note);
  const after: SceneNode = {
    ...node,
    libraryPublication: { version, publishedAt, ...(note ? { note } : {}) },
    libraryVersions: [entry, ...history].slice(0, MAX_LIBRARY_VERSIONS),
  };
  return {
    doc: { ...doc, nodes: { ...doc.nodes, [id]: after } },
    node: after,
    before: node,
    after,
  };
}

/** 回滚到某个已发布版本：还原子树，同时把“回滚”本身再记一版，回滚可逆。 */
export function rollbackVersion(
  doc: GromaDoc,
  id: string,
  version: number,
  publishedAt = new Date().toISOString(),
): CommandResult {
  const node = doc.nodes[id];
  if (!node || node.type !== 'frame' || !node.isComponent) throw new Error('只有主组件能回滚版本');
  const history = node.libraryVersions ?? [];
  const target = history.find((entry) => entry.version === version);
  if (!target) throw new Error(`没有找到 v${version} 的发布记录`);
  const targetRoot = target.snapshot[id];
  if (!targetRoot) throw new Error(`v${version} 的快照缺少组件根节点`);
  const current = componentSnapshot(doc, id);
  const nodes = { ...doc.nodes };
  for (const nodeId of Object.keys(current)) delete nodes[nodeId];
  const nextVersion = (node.libraryPublication?.version ?? 0) + 1;
  const entry = buildEntry(target.snapshot, id, nextVersion, publishedAt, history[0]);
  entry.summary = `回滚到 v${version}`;
  for (const [nodeId, snapshot] of Object.entries(target.snapshot)) {
    if (nodeId === id) {
      nodes[nodeId] = {
        ...snapshot,
        parentId: node.parentId,
        libraryPublication: { version: nextVersion, publishedAt },
        libraryVersions: [entry, ...history].slice(0, MAX_LIBRARY_VERSIONS),
      };
    } else {
      nodes[nodeId] = snapshot;
    }
  }
  const after = nodes[id];
  return { doc: { ...doc, nodes }, node: after, before: node, after };
}

/** 发布历史，最新的在前；没有发布过时为空数组。 */
export function libraryHistory(doc: GromaDoc, id: string): LibraryVersion[] {
  return doc.nodes[id]?.libraryVersions ?? [];
}


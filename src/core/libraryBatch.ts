import type { GromaDoc, NodeType } from './types';
import type { CommandResult } from './commands';
import { refreshComponentFromDoc, syncInstancesOfMaster } from './commands';
import { componentSourceState } from './library';
import { componentSnapshot, publishVersion, subtreeFingerprint } from './libraryHistory';

export interface PublishCandidate {
  id: string;
  name: string;
  nextVersion: number;
  /** 从未发布过，仍算首次发布。 */
  firstTime: boolean;
}

/** 当前工程里可以发布、且内容相对上一版有变化的主组件。 */
export function publishCandidates(doc: GromaDoc): PublishCandidate[] {
  const out: PublishCandidate[] = [];
  for (const node of Object.values(doc.nodes)) {
    if (!node.isComponent || node.type !== 'frame') continue;
    if (node.variantSetId || node.isVariantSet || node.librarySource) continue;
    const version = node.libraryPublication?.version ?? 0;
    if (version === 0) {
      out.push({ id: node.id, name: node.name, nextVersion: 1, firstTime: true });
      continue;
    }
    const last = node.libraryVersions?.[0];
    if (!last) {
      out.push({ id: node.id, name: node.name, nextVersion: version + 1, firstTime: false });
      continue;
    }
    const fingerprint = subtreeFingerprint(componentSnapshot(doc, node.id), node.id);
    if (fingerprint !== last.fingerprint) {
      out.push({ id: node.id, name: node.name, nextVersion: version + 1, firstTime: false });
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
}

/** 批量发布会把每个待发布组件各升一版，合并成一笔文档变更。 */
export function publishAllToLibrary(
  doc: GromaDoc,
  publishedAt = new Date().toISOString(),
  note = '',
): CommandResult & { published: string[] } {
  const candidates = publishCandidates(doc);
  let next = doc;
  const published: string[] = [];
  for (const item of candidates) {
    next = publishVersion(next, item.id, publishedAt, note).doc;
    published.push(item.id);
  }
  return { doc: next, published };
}

export interface PublishedCandidate {
  id: string;
  name: string;
  version: number;
}

/** 当前工程里已经发布到本机库、可以取消发布的独立主组件。 */
export function publishedComponents(doc: GromaDoc): PublishedCandidate[] {
  const out: PublishedCandidate[] = [];
  for (const node of Object.values(doc.nodes)) {
    if (!node.isComponent || node.type !== 'frame') continue;
    if (node.variantSetId || node.isVariantSet || node.librarySource) continue;
    if (!node.libraryPublication) continue;
    out.push({ id: node.id, name: node.name, version: node.libraryPublication.version });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
}

export interface SourceUpdateCandidate {
  id: string;
  name: string;
  projectId: string;
  projectName: string;
  version: number;
  sourceVersion: number;
}

/** 当前工程里、来源工程已发布新版本且可以整体替换的导入主组件。 */
export function sourceUpdateCandidates(
  doc: GromaDoc,
  sources: Map<string, GromaDoc>,
): SourceUpdateCandidate[] {
  const out: SourceUpdateCandidate[] = [];
  for (const node of Object.values(doc.nodes)) {
    if (!node.isComponent || node.type !== 'frame' || !node.librarySource) continue;
    const source = sources.get(node.librarySource.projectId);
    if (!source) continue;
    if (componentSourceState(doc, node.id, source, node.librarySource.nodeId) !== 'source-updated') continue;
    out.push({
      id: node.id,
      name: node.name,
      projectId: node.librarySource.projectId,
      projectName: node.librarySource.projectName,
      version: node.librarySource.version ?? 0,
      sourceVersion: source.nodes[node.librarySource.nodeId]?.libraryPublication?.version ?? 0,
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
}

/**
 * 批量把来源已发布的导入主组件换成本机最新版本，并同步各自实例。
 * 只处理来源版本号更高的组件；来源缺失或含外部依赖的组件会被跳过。
 */
export function updateAllFromSources(
  doc: GromaDoc,
  sources: Map<string, GromaDoc>,
  makeId: (type: NodeType) => string,
): CommandResult & { updated: string[]; skipped: string[] } {
  let next = doc;
  const updated: string[] = [];
  const skipped: string[] = [];
  for (const candidate of sourceUpdateCandidates(next, sources)) {
    const source = sources.get(candidate.projectId);
    const target = next.nodes[candidate.id];
    if (!source || !target?.librarySource) {
      skipped.push(candidate.id);
      continue;
    }
    try {
      next = refreshComponentFromDoc(next, candidate.id, source, target.librarySource.nodeId, makeId).doc;
      next = syncInstancesOfMaster(next, candidate.id, makeId);
      updated.push(candidate.id);
    } catch {
      skipped.push(candidate.id);
    }
  }
  return { doc: next, updated, skipped };
}

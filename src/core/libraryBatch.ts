import type { GromaDoc } from './types';
import type { CommandResult } from './commands';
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
): CommandResult & { published: string[] } {
  const candidates = publishCandidates(doc);
  let next = doc;
  const published: string[] = [];
  for (const item of candidates) {
    next = publishVersion(next, item.id, publishedAt).doc;
    published.push(item.id);
  }
  return { doc: next, published };
}

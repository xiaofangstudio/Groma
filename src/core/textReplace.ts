import type { GromaDoc, SceneNode } from './types';

export interface TextReplaceHit {
  pageId: string;
  pageName: string;
  nodeId: string;
  nodeName: string;
  before: string;
  after: string;
}

function pageOfNode(doc: GromaDoc, node: SceneNode): { id: string; name: string } | null {
  let cursor: SceneNode | undefined = node;
  let guard = 0;
  while (cursor && cursor.type !== 'page' && guard < 64) {
    cursor = cursor.parentId ? doc.nodes[cursor.parentId] : undefined;
    guard += 1;
  }
  if (!cursor || cursor.type !== 'page') return null;
  const page = doc.pages.find((item) => item.rootId === cursor!.id);
  return page ? { id: page.id, name: page.name } : null;
}

function replaceLiteral(text: string, query: string, replacement: string): string {
  return text.split(query).join(replacement);
}

/**
 * 列出把文本图层里 query 全部替换成 replacement 后的结果。
 * 只做字面量匹配（不区分正则），返回受影响的图层与替换前后的文本。
 */
export function collectTextReplacements(
  doc: GromaDoc,
  query: string,
  replacement: string,
  pageId?: string,
): TextReplaceHit[] {
  if (!query) return [];
  const hits: TextReplaceHit[] = [];
  for (const node of Object.values(doc.nodes)) {
    if (node.type !== 'text' || typeof node.text !== 'string') continue;
    if (!node.text.includes(query)) continue;
    const page = pageOfNode(doc, node);
    if (!page) continue;
    if (pageId && page.id !== pageId) continue;
    const after = replaceLiteral(node.text, query, replacement);
    if (after === node.text) continue;
    hits.push({
      pageId: page.id,
      pageName: page.name,
      nodeId: node.id,
      nodeName: node.name,
      before: node.text,
      after,
    });
  }
  hits.sort((a, b) => a.pageName.localeCompare(b.pageName, 'zh-Hans-CN') || a.nodeName.localeCompare(b.nodeName, 'zh-Hans-CN'));
  return hits;
}

/** 文本替换的节点补丁，调用方拿去批量写入。 */
export function textReplacePatch(hit: TextReplaceHit): { id: string; patch: { text: string } } {
  return { id: hit.nodeId, patch: { text: hit.after } };
}

/** 图层名替换：把命中图层名里的 query 换成 replacement，返回要写的名字。 */
export function renamedByQuery(name: string, query: string, replacement: string): string | null {
  if (!query || !name.includes(query)) return null;
  const next = name.split(query).join(replacement).trim();
  return next.length > 0 && next !== name ? next : null;
}

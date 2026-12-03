import type { GromaDoc, SceneNode } from './types';

export interface FindReplaceHit {
  id: string;
  name: string;
  count: number;
}

export interface FindReplaceResult {
  hits: FindReplaceHit[];
  total: number;
  layers: number;
}

type TextNode = SceneNode & { type: 'text'; text: string };

function textNodesIn(doc: GromaDoc, ids: string[]): TextNode[] {
  const out: TextNode[] = [];
  const seen = new Set<string>();
  const walk = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    const node = doc.nodes[id];
    if (!node) return;
    if (node.type === 'page') {
      for (const childId of node.children) walk(childId);
      return;
    }
    if (node.type === 'text' && typeof node.text === 'string') out.push(node as TextNode);
    for (const childId of node.children) walk(childId);
  };
  for (const id of ids) walk(id);
  return out;
}

/** 统计一段文本里的命中次数，供查找与替换计数复用。 */
export function countOccurrences(input: string, find: string, caseSensitive: boolean): number {
  if (!find) return 0;
  const haystack = caseSensitive ? input : input.toLowerCase();
  const needle = caseSensitive ? find : find.toLowerCase();
  let count = 0;
  let from = 0;
  while (from <= haystack.length) {
    const at = haystack.indexOf(needle, from);
    if (at < 0) break;
    count += 1;
    from = at + needle.length;
  }
  return count;
}

export function findText(doc: GromaDoc, ids: string[], find: string, caseSensitive = false): FindReplaceResult {
  const hits: FindReplaceHit[] = [];
  let total = 0;
  if (find.trim().length === 0) return { hits, total, layers: 0 };
  for (const node of textNodesIn(doc, ids)) {
    const count = countOccurrences(node.text, find, caseSensitive);
    if (count === 0) continue;
    hits.push({ id: node.id, name: node.name, count });
    total += count;
  }
  return { hits, total, layers: hits.length };
}

export function replaceText(
  doc: GromaDoc,
  ids: string[],
  find: string,
  replacement: string,
  caseSensitive = false,
  limit = 0,
): Array<{ id: string; node: SceneNode }> {
  if (find.trim().length === 0) return [];
  const patches: Array<{ id: string; node: SceneNode }> = [];
  let budget = limit > 0 ? limit : Number.POSITIVE_INFINITY;
  for (const node of textNodesIn(doc, ids)) {
    if (budget <= 0) break;
    let text: string = node.text;
    let changed = false;
    let from = 0;
    let localBudget = budget;
    while (localBudget > 0) {
      const haystack = caseSensitive ? text : text.toLowerCase();
      const needle = caseSensitive ? find : find.toLowerCase();
      const at = haystack.indexOf(needle, from);
      if (at < 0) break;
      text = text.slice(0, at) + replacement + text.slice(at + find.length);
      from = at + replacement.length;
      localBudget -= 1;
      changed = true;
    }
    if (changed) {
      budget = localBudget;
      patches.push({ id: node.id, node: { ...node, text } });
    }
  }
  return patches;
}
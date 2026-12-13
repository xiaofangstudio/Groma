import { collectSubtree } from './commands';
import type { GromaDoc, ImageAsset, Page, SceneNode } from './types';

const STORAGE_KEY = 'groma.pageTemplates.v1';

export interface PageTemplate {
  id: string;
  name: string;
  createdAt: number;
  page: Page;
  nodes: Record<string, SceneNode>;
  assets: Record<string, ImageAsset>;
}

function readAll(): PageTemplate[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is PageTemplate => {
      if (!item || typeof item !== 'object') return false;
      const value = item as Partial<PageTemplate>;
      return (
        typeof value.id === 'string' &&
        typeof value.name === 'string' &&
        typeof value.createdAt === 'number' &&
        Boolean(value.page) &&
        Boolean(value.nodes)
      );
    });
  } catch {
    return [];
  }
}

function writeAll(list: PageTemplate[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // 本地存储满了就放弃这次模板保存，不影响工程本身。
  }
}

export function listPageTemplates(): PageTemplate[] {
  return readAll().sort((a, b) => b.createdAt - a.createdAt);
}

export function savePageTemplate(doc: GromaDoc, pageId: string, name?: string): PageTemplate | null {
  const page = doc.pages.find((item) => item.id === pageId);
  const root = page ? doc.nodes[page.rootId] : undefined;
  if (!page || !root) return null;
  const nodes = collectSubtree(doc, root.id);
  const assetIds = new Set<string>();
  for (const node of Object.values(nodes)) {
    if (node.assetId) assetIds.add(node.assetId);
    if (node.imageFill?.assetId) assetIds.add(node.imageFill.assetId);
  }
  const assets: Record<string, ImageAsset> = {};
  for (const id of assetIds) {
    const asset = doc.assets?.[id];
    if (asset) assets[id] = asset;
  }
  const template: PageTemplate = {
    id: `tpl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name: (name ?? page.name).trim() || page.name,
    createdAt: Date.now(),
    page: { ...page, coverNodeId: page.coverNodeId },
    nodes,
    assets,
  };
  const list = readAll().filter((item) => item.name !== template.name);
  writeAll([template, ...list].slice(0, 24));
  return template;
}

export function removePageTemplate(id: string): void {
  writeAll(readAll().filter((item) => item.id !== id));
}

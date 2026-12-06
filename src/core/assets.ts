import type { GromaDoc } from './types';

/** 收集文档里所有仍被图层引用的图片资产。 */
export function usedAssetIds(doc: GromaDoc): Set<string> {
  const used = new Set<string>();
  for (const node of Object.values(doc.nodes)) {
    if (node.assetId) used.add(node.assetId);
    if (node.imageFill?.assetId) used.add(node.imageFill.assetId);
  }
  return used;
}

/** 返回 assets 里没有被任何图片节点或图片填充引用的 key。 */
export function orphanAssetIds(doc: GromaDoc): string[] {
  const assets = doc.assets ?? {};
  const used = usedAssetIds(doc);
  return Object.keys(assets).filter((id) => !used.has(id));
}

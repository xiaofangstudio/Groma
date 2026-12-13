import type { SceneNode } from '../core/types';

/**
 * 跨工程粘贴时的引用清理：图片资产、样式、组件、变体、原型与库来源都属于原工程，
 * 目标工程里没有对应实体。保留图层名、几何、填充与文字，只断开这些悬空引用，
 * 避免粘贴后出现“图片缺失 / 样式错乱 / 原型指向空节点”。
 */
export function stripForeignRefs(node: SceneNode): SceneNode {
  const next: SceneNode = { ...node };
  delete next.assetId;
  delete next.imageFill;
  delete next.imageCrop;
  delete next.styleRefs;
  delete next.componentOf;
  delete next.variantSetId;
  delete next.librarySource;
  delete next.prototype;
  if (next.isComponent) next.isComponent = false;
  if (next.isVariantSet) next.isVariantSet = false;
  return next;
}

import type { SceneNode } from '../core/types';

/**
 * 描边向外占用的像素：外对齐取整宽，居中对齐取半宽，内对齐为 0。
 * 画布层/导出画布都靠它给描边留位置，否则尖角、圆头会被包围盒切平。
 */
export function nodeStrokeBleed(node: SceneNode): number {
  let bleed = 0;
  for (const stroke of node.strokes ?? []) {
    if (stroke.visible === false || stroke.opacity <= 0 || stroke.width <= 0) continue;
    const align = stroke.align ?? 'center';
    const extent = align === 'outside' ? stroke.width : align === 'center' ? stroke.width / 2 : 0;
    if (extent <= 0) continue;
    // 多留 1px 给抗锯齿，避免边缘出现半透明硬切。
    bleed = Math.max(bleed, extent + 1);
  }
  return Math.ceil(bleed);
}

/**
 * 单层导出/预览需要向外扩出的像素：描边、投影、图层模糊都可能画在几何包围盒之外，
 * 只按 x/y/w/h 建画布会把不规则的尖角、圆头、阴影直接切掉。
 */
export function nodeExportBleed(node: SceneNode): number {
  let bleed = nodeStrokeBleed(node);
  for (const effect of node.effects ?? []) {
    if (effect.visible === false) continue;
    if (effect.type === 'drop-shadow' || effect.type === 'inner-shadow') {
      const spread = Math.max(0, effect.spread ?? 0);
      const reach = Math.abs(effect.x) + Math.abs(effect.y) + Math.max(0, effect.blur) + spread;
      bleed = Math.max(bleed, reach + 1);
    } else if (effect.type === 'layer-blur') {
      bleed = Math.max(bleed, Math.max(0, effect.blur) * 1.5 + 1);
    }
  }
  // 512 是上限：再大就不是正常设计稿，避免误操作生成几万像素画布。
  return Math.min(512, Math.ceil(bleed));
}

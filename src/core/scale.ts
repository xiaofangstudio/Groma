import type { NodePatch } from './commands';
import type { GromaDoc, SceneNode } from './types';
import { topLevelSelection } from './geometry';

/** 父级原点（只累加 x/y，不考虑旋转与自动布局；缩放的锚点用世界坐标）。 */
function parentOrigin(doc: GromaDoc, parentId: string | undefined): { x: number; y: number } {
  let x = 0;
  let y = 0;
  let cursor = parentId ? doc.nodes[parentId] : undefined;
  while (cursor && cursor.type !== 'page') {
    x += cursor.x;
    y += cursor.y;
    cursor = cursor.parentId ? doc.nodes[cursor.parentId] : undefined;
  }
  return { x, y };
}

function scaleNumber(value: number | undefined, factor: number): number | undefined {
  return value === undefined ? undefined : value * factor;
}

/** 单个节点除位置尺寸外需要跟着缩放的样式量。 */
function stylePatch(node: SceneNode, factor: number): NodePatch {
  const patch: NodePatch = {
    w: node.w * factor,
    h: node.h * factor,
  };
  if (node.cornerRadius !== undefined) patch.cornerRadius = node.cornerRadius * factor;
  if (node.cornerRadii) {
    patch.cornerRadii = node.cornerRadii.map((radius) => radius * factor) as [number, number, number, number];
  }
  if (node.strokes?.length) {
    patch.strokes = node.strokes.map((stroke) => ({
      ...stroke,
      width: stroke.width * factor,
      dash: stroke.dash.map((dash) => dash * factor),
    }));
  }
  if (node.effects?.length) {
    patch.effects = node.effects.map((effect) =>
      effect.type === 'drop-shadow' || effect.type === 'inner-shadow'
        ? {
            ...effect,
            x: effect.x * factor,
            y: effect.y * factor,
            blur: effect.blur * factor,
            ...(effect.spread ? { spread: effect.spread * factor } : {}),
          }
        : effect.type === 'noise'
          ? { ...effect, size: Math.max(1, Math.min(512, effect.size * factor)) }
          : { ...effect, blur: effect.blur * factor },
    );
  }
  if (node.fontSize !== undefined) patch.fontSize = node.fontSize * factor;
  if (node.letterSpacing !== undefined) patch.letterSpacing = node.letterSpacing * factor;
  if (node.lineHeight !== undefined) patch.lineHeight = node.lineHeight * factor;
  if (node.paragraphSpacing !== undefined) patch.paragraphSpacing = node.paragraphSpacing * factor;
  if (node.paragraphIndent !== undefined) patch.paragraphIndent = node.paragraphIndent * factor;
  if (node.listSpacing !== undefined) patch.listSpacing = node.listSpacing * factor;
  if (node.layout) {
    patch.layout = {
      ...node.layout,
      gap: node.layout.gap * factor,
      padding: {
        top: node.layout.padding.top * factor,
        right: node.layout.padding.right * factor,
        bottom: node.layout.padding.bottom * factor,
        left: node.layout.padding.left * factor,
      },
      gridColumnWidths: node.layout.gridColumnWidths?.map((width) => width * factor),
      minWidth: scaleNumber(node.layout.minWidth, factor),
      minHeight: scaleNumber(node.layout.minHeight, factor),
      maxWidth: scaleNumber(node.layout.maxWidth, factor),
      maxHeight: scaleNumber(node.layout.maxHeight, factor),
    };
  }
  return patch;
}

/**
 * 生成一次缩放需要的全部节点补丁。
 * - 只取选区里的顶层节点，父子同选时子节点不重复缩；
 * - 根节点按世界锚点换算到父级局部坐标后缩放位置与尺寸；
 * - 子树按各自父级局部坐标整体乘 factor，文字/描边/圆角/效果/自动布局一起缩。
 */
export function scaleSelectionPatches(
  doc: GromaDoc,
  ids: string[],
  factor: number,
  anchor: { x: number; y: number },
): Array<{ id: string; patch: NodePatch }> {
  if (!Number.isFinite(factor) || factor <= 0) return [];
  const roots = topLevelSelection(doc, ids);
  const patches: Array<{ id: string; patch: NodePatch }> = [];
  const walk = (id: string, isRoot: boolean, rootAnchor: { x: number; y: number }) => {
    const node = doc.nodes[id];
    if (!node || node.type === 'page' || node.locked) return;
    const patch = stylePatch(node, factor);
    if (isRoot) {
      patch.x = rootAnchor.x + (node.x - rootAnchor.x) * factor;
      patch.y = rootAnchor.y + (node.y - rootAnchor.y) * factor;
    } else {
      patch.x = node.x * factor;
      patch.y = node.y * factor;
    }
    patches.push({ id, patch });
    // Figma 的缩放不进入组件实例内部：实例本体跟着缩，内部图层保持实例自身尺寸。
    if (node.componentOf) return;
    for (const childId of node.children) walk(childId, false, rootAnchor);
  };
  for (const id of roots) {
    const node = doc.nodes[id];
    if (!node || node.locked) continue;
    const origin = parentOrigin(doc, node.parentId ?? undefined);
    walk(id, true, { x: anchor.x - origin.x, y: anchor.y - origin.y });
  }
  return patches;
}

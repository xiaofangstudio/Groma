import { absoluteRect } from './geometry';
import { pageOfNode } from './variants';
import type { GromaDoc, PrototypeLink, Rect, SceneNode } from './types';

/** 画布上一条可视原型连线。 */
export interface PrototypeConnection {
  nodeId: string;
  targetId: string;
  label: string;
  trigger: NonNullable<PrototypeLink['trigger']>;
  /** 热区在页面坐标里的绝对外框。 */
  source: Rect;
  /** 目标画板在页面坐标里的绝对外框。 */
  target: Rect;
}

const TRIGGER_LABEL: Record<NonNullable<PrototypeLink['trigger']>, string> = {
  click: '点击',
  hover: '悬停',
  press: '按住',
  'mouse-enter': '移入',
  'mouse-leave': '移出',
  'mouse-down': '按下',
  'mouse-up': '松开',
  'after-delay': '延时',
  'page-load': '载入',
  'drag-left': '左滑',
  'drag-right': '右滑',
  'drag-up': '上滑',
  'drag-down': '下滑',
  key: '按键',
};

/** 原型连线标签：触发方式，延时与按键补上具体参数。 */
export function prototypeLinkLabel(link: PrototypeLink): string {
  const trigger = link.trigger ?? 'click';
  const base = TRIGGER_LABEL[trigger] ?? '点击';
  if (trigger === 'after-delay') {
    const ms = Math.max(0, link.delayMs ?? 1000);
    return `${base} ${ms >= 1000 ? `${(ms / 1000).toFixed(ms % 1000 === 0 ? 0 : 1)}s` : `${ms}ms`}`;
  }
  if (trigger === 'key') return `${base} ${link.keyName || 'Enter'}`;
  return base;
}

function collectSubtree(doc: GromaDoc, nodeId: string, out: string[]): void {
  const node: SceneNode | undefined = doc.nodes[nodeId];
  if (!node) return;
  out.push(node.id);
  for (const childId of node.children) collectSubtree(doc, childId, out);
}

/**
 * 选中节点（含其子树）发往同页画板的原型连线。
 * 只返回有可见目标画板的链接；返回 / 关闭浮层等空目标不画。
 */
export function prototypeConnections(doc: GromaDoc, pageId: string, selectedId: string | null): PrototypeConnection[] {
  if (!selectedId) return [];
  const selected = doc.nodes[selectedId];
  if (!selected) return [];
  const page = doc.pages.find((item) => item.id === pageId);
  if (!page) return [];

  const ids: string[] = [];
  collectSubtree(doc, selectedId, ids);

  const connections: PrototypeConnection[] = [];
  for (const id of ids) {
    const node = doc.nodes[id];
    const link = node?.prototype;
    if (!node || !link?.targetId) continue;
    const target = doc.nodes[link.targetId];
    if (!target || target.type !== 'frame' || target.id === node.id) continue;
    if (pageOfNode(doc, target.id)?.id !== pageId) continue;
    connections.push({
      nodeId: node.id,
      targetId: target.id,
      label: prototypeLinkLabel(link),
      trigger: link.trigger ?? 'click',
      source: absoluteRect(doc, node.id),
      target: absoluteRect(doc, target.id),
    });
  }
  return connections;
}

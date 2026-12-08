import { getState } from '../state/editor';
import { renderFramePng, renderNodePng } from '../render/draw';
import { renderFrameSvg, renderNodeSvg } from '../render/svg';
import { nodeCssText, nodeCssTreeText } from '../render/html';
import { nodeReactText } from '../render/reactCode';
import { nodeSwiftUiText } from '../render/swiftuiCode';
import { nodeComposeText } from '../render/composeCode';
import { copyPng, copyText } from './clipboard';

const FRAME_LIKE = new Set(['frame', 'section']);

function toast(text: string) {
  window.dispatchEvent(new CustomEvent('groma:toast', { detail: text }));
}

/** 把当前选中的单个图层/画板复制成 SVG 文本。 */
export async function copySelectionSvg(): Promise<'ok' | 'empty' | 'fail'> {
  const s = getState();
  const id = s.selectedId;
  const node = id ? s.doc.nodes[id] : null;
  if (!node || node.type === 'page') {
    toast('复制 SVG 不可用：先选中一个图层');
    return 'empty';
  }
  const rendered = FRAME_LIKE.has(node.type)
    ? renderFrameSvg(s.doc, node.id, true, 1)
    : renderNodeSvg(s.doc, node.id, true, 1);
  if (!rendered) {
    toast(`复制 SVG 失败：${node.name} 渲染为空`);
    return 'fail';
  }
  const ok = await copyText(rendered.svg);
  toast(ok ? `已复制 SVG · ${node.name}` : '复制 SVG 失败：剪贴板不可用');
  return ok ? 'ok' : 'fail';
}

/** 把当前选中的单个图层/画板复制成 2x PNG 图片。 */
export async function copySelectionPng(): Promise<'ok' | 'empty' | 'fail'> {
  const s = getState();
  const id = s.selectedId;
  const node = id ? s.doc.nodes[id] : null;
  if (!node || node.type === 'page') {
    toast('复制 PNG 不可用：先选中一个图层');
    return 'empty';
  }
  const rendered = FRAME_LIKE.has(node.type)
    ? renderFramePng(s.doc, node.id, 2, true)
    : renderNodePng(s.doc, node.id, 2, true);
  if (!rendered) {
    toast(`复制 PNG 失败：${node.name} 渲染为空`);
    return 'fail';
  }
  const ok = await copyPng(rendered.dataUrl);
  toast(ok ? `已复制 PNG 2x · ${node.name}` : '复制 PNG 失败：剪贴板不可用');
  return ok ? 'ok' : 'fail';
}

/** 把当前选中的单个图层导出成 CSS 规则文本（多选时一次给出多条规则）。 */
export async function copySelectionCss(): Promise<'ok' | 'empty' | 'fail'> {
  const s = getState();
  const ids = s.selectedIds.length > 0 ? s.selectedIds : s.selectedId ? [s.selectedId] : [];
  const nodes = ids.map((id) => s.doc.nodes[id]).filter((node) => node && node.type !== 'page');
  if (nodes.length === 0) {
    toast('复制 CSS 不可用：先选中一个图层');
    return 'empty';
  }
  const rules = nodes
    .map((node) => nodeCssText(s.doc, node.id))
    .filter((css): css is string => Boolean(css));
  if (rules.length === 0) {
    toast(`复制 CSS 失败：${nodes[0].name} 没有可用的样式`);
    return 'fail';
  }
  const ok = await copyText(rules.join('\n\n'));
  const label = nodes.length === 1 ? nodes[0].name : `${nodes.length} 个图层`;
  toast(ok ? `已复制 CSS · ${label}` : '复制 CSS 失败：剪贴板不可用');
  return ok ? 'ok' : 'fail';
}

/** 把选中容器导出成可直接粘进项目的 React 函数组件（内联 style）。 */
export async function copySelectionReact(): Promise<'ok' | 'empty' | 'fail'> {
  const s = getState();
  const id = s.selectedId;
  const node = id ? s.doc.nodes[id] : null;
  if (!node || node.type === 'page' || node.type === 'slice') {
    toast('复制为 React 不可用：先选中一个画板或图层');
    return 'empty';
  }
  const code = nodeReactText(s.doc, node.id);
  if (!code) {
    toast(`复制为 React 失败：${node.name} 没有可导出的子树`);
    return 'fail';
  }
  const ok = await copyText(code.text);
  toast(ok ? `已复制 React · ${node.name}（${code.count} 层）` : '复制为 React 失败：剪贴板不可用');
  return ok ? 'ok' : 'fail';
}

/** 把选中容器导出成 SwiftUI 视图（ZStack + offset 保留层级位置）。 */
export async function copySelectionSwiftUi(): Promise<'ok' | 'empty' | 'fail'> {
  const s = getState();
  const id = s.selectedId;
  const node = id ? s.doc.nodes[id] : null;
  if (!node || node.type === 'page' || node.type === 'slice') {
    toast('复制为 SwiftUI 不可用：先选中一个画板或图层');
    return 'empty';
  }
  const code = nodeSwiftUiText(s.doc, node.id);
  if (!code) {
    toast(`复制为 SwiftUI 失败：${node.name} 没有可导出的子树`);
    return 'fail';
  }
  const ok = await copyText(code.text);
  toast(ok ? `已复制 SwiftUI · ${node.name}（${code.count} 层）` : '复制为 SwiftUI 失败：剪贴板不可用');
  return ok ? 'ok' : 'fail';
}

/** 把选中容器导出成 Jetpack Compose 代码（Box + Modifier.offset）。 */
export async function copySelectionCompose(): Promise<'ok' | 'empty' | 'fail'> {
  const s = getState();
  const id = s.selectedId;
  const node = id ? s.doc.nodes[id] : null;
  if (!node || node.type === 'page' || node.type === 'slice') {
    toast('复制为 Compose 不可用：先选中一个画板或图层');
    return 'empty';
  }
  const code = nodeComposeText(s.doc, node.id);
  if (!code) {
    toast(`复制为 Compose 失败：${node.name} 没有可导出的子树`);
    return 'fail';
  }
  const ok = await copyText(code.text);
  toast(ok ? `已复制 Compose · ${node.name}（${code.count} 层）` : '复制为 Compose 失败：剪贴板不可用');
  return ok ? 'ok' : 'fail';
}

/** 把选中容器的整棵子树导出成 CSS（子层选择器带父链，避免同名覆盖）。 */
export async function copySelectionCssTree(): Promise<'ok' | 'empty' | 'fail'> {
  const s = getState();
  const id = s.selectedId;
  const node = id ? s.doc.nodes[id] : null;
  if (!node || node.type === 'page') {
    toast('复制子树 CSS 不可用：先选中一个画板或容器');
    return 'empty';
  }
  const tree = nodeCssTreeText(s.doc, node.id);
  if (!tree) {
    toast(`复制子树 CSS 失败：${node.name} 没有可用样式`);
    return 'fail';
  }
  const ok = await copyText(tree.text);
  toast(ok ? `已复制 ${tree.count} 条 CSS · ${node.name} 子树` : '复制子树 CSS 失败：剪贴板不可用');
  return ok ? 'ok' : 'fail';
}

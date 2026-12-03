import { getState } from '../state/editor';
import { renderFramePng, renderNodePng } from '../render/draw';
import { renderFrameSvg, renderNodeSvg } from '../render/svg';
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

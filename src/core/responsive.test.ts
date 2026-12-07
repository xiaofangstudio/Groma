import { describe, expect, it } from 'vitest';
import { createDoc } from './doc';
import { responsiveDoc, parseCustomPreviewSize } from './responsive';
import type { SceneNode } from './types';

function child(id: string, parentId: string): SceneNode {
  return {
    id,
    type: 'rect',
    name: '右侧按钮',
    parentId,
    children: [],
    x: 1200,
    y: 40,
    w: 120,
    h: 44,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    clipContent: false,
    fills: [{ type: 'solid', color: '#2563EB', opacity: 1 }],
    strokes: [],
    effects: [],
    cornerRadius: 0,
    constraints: { horizontal: 'right', vertical: 'top' },
  };
}

describe('响应式预览文档', () => {
  it('改宽度后按约束移动右对齐子层，原文档保持不变', () => {
    const doc = createDoc('响应式', 1440, 900);
    const frameId = doc.pages[0].rootId;
    const frame = doc.nodes[frameId].children[0];
    doc.nodes['button'] = child('button', frame);
    doc.nodes[frame].children.push('button');
    const preview = responsiveDoc(doc, frame, 390);
    expect(preview).not.toBeNull();
    expect(preview!.nodes[frame].w).toBe(390);
    expect(preview!.nodes['button'].x).toBe(150);
    expect(doc.nodes[frame].w).toBe(1440);
    expect(doc.nodes['button'].x).toBe(1200);
  });

  it('改高度后按底部约束移动子层，宽度不变', () => {
    const doc = createDoc('响应式高度', 1440, 900);
    const frameId = doc.nodes[doc.pages[0].rootId].children[0];
    const footer: SceneNode = {
      ...child('footer', frameId),
      name: '底部按钮',
      y: 800,
      constraints: { horizontal: 'left', vertical: 'bottom' },
    };
    doc.nodes['footer'] = footer;
    doc.nodes[frameId].children.push('footer');
    const preview = responsiveDoc(doc, frameId, 1440, 600);
    expect(preview).not.toBeNull();
    expect(preview!.nodes[frameId].h).toBe(600);
    expect(preview!.nodes['footer'].y).toBe(500);
    expect(doc.nodes[frameId].h).toBe(900);
    expect(doc.nodes['footer'].y).toBe(800);
  });

  it('非法宽度收敛到 240–4096，非画板返回 null', () => {
    const doc = createDoc('限制', 1440, 900);
    const frameId = doc.nodes[doc.pages[0].rootId].children[0];
    expect(responsiveDoc(doc, frameId, 10)!.nodes[frameId].w).toBe(240);
    expect(responsiveDoc(doc, frameId, 99999)!.nodes[frameId].w).toBe(4096);
    expect(responsiveDoc(doc, frameId, 1440, 10)!.nodes[frameId].h).toBe(240);
    expect(responsiveDoc(doc, frameId, 1440, 99999)!.nodes[frameId].h).toBe(4096);
    const rect = child('rect', frameId);
    doc.nodes['rect'] = rect;
    expect(responsiveDoc(doc, 'rect', 390)).toBeNull();
  });

  it('解析记住的自定义尺寸，坏数据与越界值返回 null', () => {
    expect(parseCustomPreviewSize('{"width":620,"height":920}')).toEqual({ width: 620, height: 920 });
    expect(parseCustomPreviewSize('{"width":"620.4","height":"920.6"}')).toEqual({ width: 620, height: 921 });
    expect(parseCustomPreviewSize(null)).toBeNull();
    expect(parseCustomPreviewSize('')).toBeNull();
    expect(parseCustomPreviewSize('{bad json')).toBeNull();
    expect(parseCustomPreviewSize('{"width":620}')).toBeNull();
    expect(parseCustomPreviewSize('{"width":100,"height":920}')).toBeNull();
    expect(parseCustomPreviewSize('{"width":620,"height":99999}')).toBeNull();
  });
});

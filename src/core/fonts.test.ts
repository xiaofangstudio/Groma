import { describe, expect, it } from 'vitest';
import { createDoc } from './doc';
import { collectFonts, DEFAULT_FONT_FAMILY, planFontReplace, quoteFamily } from './fonts';
import type { SceneNode } from './types';

function text(id: string, parentId: string, fontFamily?: string, body = '文本'): SceneNode {
  return {
    id,
    type: 'text',
    name: id,
    parentId,
    children: [],
    x: 0,
    y: 0,
    w: 120,
    h: 40,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    clipContent: false,
    fills: [{ type: 'solid', color: '#221C00', opacity: 1 }],
    cornerRadius: 0,
    text: body,
    fontSize: 20,
    fontWeight: 500,
    align: 'left',
    ...(fontFamily ? { fontFamily } : {}),
  };
}

describe('字体统计与替换', () => {
  it('按使用量统计字体，未指定归入默认字体', () => {
    const doc = createDoc('字体', 400, 300);
    const root = doc.pages[0].rootId;
    const frameId = doc.nodes[root].children[0];
    doc.nodes['t1'] = text('t1', frameId, 'Inter');
    doc.nodes['t2'] = text('t2', frameId, 'Inter');
    doc.nodes['t3'] = text('t3', frameId, undefined, '');
    doc.nodes[frameId].children = ['t1', 't2', 't3'];

    const usage = collectFonts(doc);
    expect(usage[0]).toMatchObject({ family: 'Inter', nodes: 2, explicit: true });
    expect(usage[1]).toMatchObject({ family: DEFAULT_FONT_FAMILY, nodes: 1, withText: 0, explicit: false });
  });

  it('替换计划只列出真正需要改的节点', () => {
    const doc = createDoc('替换', 400, 300);
    const root = doc.pages[0].rootId;
    const frameId = doc.nodes[root].children[0];
    doc.nodes['t1'] = text('t1', frameId, 'Inter');
    doc.nodes['t2'] = text('t2', frameId, undefined);
    doc.nodes['t3'] = text('t3', frameId, 'Inter');
    doc.nodes[frameId].children = ['t1', 't2', 't3'];

    const plan = planFontReplace(doc, 'Inter', 'Noto Sans SC');
    expect(plan.ids).toEqual(['t1', 't3']);
    expect(plan.patches.every((patch) => patch.fontFamily === 'Noto Sans SC')).toBe(true);

    const revert = planFontReplace(doc, 'Inter', null);
    expect(revert.ids).toEqual(['t1', 't3']);
    expect(revert.patches.every((patch) => patch.fontFamily === undefined)).toBe(true);
  });

  it('替换默认字体只命中未显式指定字体的文本', () => {
    const doc = createDoc('默认字体', 400, 300);
    const root = doc.pages[0].rootId;
    const frameId = doc.nodes[root].children[0];
    doc.nodes['t1'] = text('t1', frameId, 'Inter');
    doc.nodes['t2'] = text('t2', frameId, undefined);
    doc.nodes[frameId].children = ['t1', 't2'];
    const plan = planFontReplace(doc, DEFAULT_FONT_FAMILY, 'Inter');
    expect(plan.ids).toEqual(['t2']);
  });

  it('探测时把回退链拆成首个字体族并加引号', () => {
    expect(quoteFamily('Inter, sans-serif')).toBe('"Inter"');
    expect(quoteFamily('"Microsoft YaHei"')).toBe('"Microsoft YaHei"');
  });
});

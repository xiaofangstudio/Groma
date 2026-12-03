import { beforeEach, describe, expect, it } from 'vitest';
import { editor, getState } from './editor';
import { collectSelectionColors, countLayersWithColor } from '../core/selectionColors';
import { countOccurrences, findText, replaceText } from '../core/findReplace';

function rootId(): string {
  const s = getState();
  return s.doc.nodes[s.doc.pages[0].rootId].id;
}

describe('第三批：选区颜色、查找替换与实例治理', () => {
  beforeEach(() => {
    editor.newDoc('第三批教程验收');
  });

  it('统计次数时区分大小写与不区分大小写结果一致', () => {
    expect(countOccurrences('AaAaA', 'a', false)).toBe(5);
    expect(countOccurrences('AaAaA', 'a', true)).toBe(2);
    expect(countOccurrences('hello', '', false)).toBe(0);
  });

  it('选区颜色按出现次数排序，并忽略隐藏填充', () => {
    const frame = editor.addNode({ type: 'frame', parentId: rootId(), x: 0, y: 0, w: 300, h: 200 });
    const a = editor.addNode({ type: 'rect', parentId: frame, x: 0, y: 0, w: 40, h: 40 });
    const b = editor.addNode({ type: 'rect', parentId: frame, x: 50, y: 0, w: 40, h: 40 });
    const c = editor.addNode({ type: 'rect', parentId: frame, x: 100, y: 0, w: 40, h: 40 });
    editor.applyPatch(a, { fills: [{ type: 'solid', color: '#F2B705', opacity: 1 }] });
    editor.applyPatch(b, { fills: [{ type: 'solid', color: '#F2B705', opacity: 1 }] });
    editor.applyPatch(c, {
      fills: [{ type: 'solid', color: '#221C00', opacity: 1, visible: false }],
      strokes: [{ color: '#000000', opacity: 1, width: 1, dash: [], cap: 'butt', join: 'miter' }],
    });
    const colors = collectSelectionColors(getState().doc, [frame]);
    expect(colors[0]).toMatchObject({ color: '#f2b705', count: 2, fills: 2, strokes: 0 });
    expect(colors.some((item) => item.color === '#221c00')).toBe(false);
    expect(colors.some((item) => item.color === '#000000')).toBe(true);
    expect(countLayersWithColor(getState().doc, [frame], '#F2B705')).toBe(2);
  });

  it('渐变 stop 颜色也参与统计与批量替换', () => {
    const frame = editor.addNode({ type: 'frame', parentId: rootId(), x: 0, y: 0, w: 200, h: 120 });
    const rect = editor.addNode({ type: 'rect', parentId: frame, x: 10, y: 10, w: 60, h: 40 });
    editor.applyPatch(rect, {
      fills: [{
        type: 'linear',
        color: '#F2B705',
        opacity: 1,
        stops: [
          { color: '#F2B705', offset: 0, opacity: 1 },
          { color: '#221C00', offset: 1, opacity: 1 },
        ],
        x1: 0,
        y1: 0,
        x2: 1,
        y2: 0,
      }],
    });
    const colors = collectSelectionColors(getState().doc, [frame]);
    expect(colors.find((item) => item.color === '#f2b705')).toMatchObject({ stops: 1 });
    editor.select(frame);
    expect(editor.replaceSelectionColor('#F2B705', '#3D7BFF')).toBe(1);
    const paint = getState().doc.nodes[rect].fills?.[0];
    expect(paint?.type).toBe('linear');
    if (paint?.type === 'linear') {
      expect(paint.stops.map((stop) => stop.color)).toEqual(['#3d7bff', '#221C00']);
      expect(paint.color).toBe('#3d7bff');
    }
  });

  it('选区颜色替换覆盖填充与描边，并可一步撤销', () => {
    const frame = editor.addNode({ type: 'frame', parentId: rootId(), x: 0, y: 0, w: 300, h: 200 });
    const a = editor.addNode({ type: 'rect', parentId: frame, x: 10, y: 10, w: 40, h: 40 });
    const b = editor.addNode({ type: 'rect', parentId: frame, x: 60, y: 10, w: 40, h: 40 });
    editor.applyPatch(a, { fills: [{ type: 'solid', color: '#F2B705', opacity: 1 }] });
    editor.applyPatch(b, { strokes: [{ color: '#F2B705', opacity: 1, width: 2, dash: [], cap: 'butt', join: 'miter' }] });
    editor.select(frame);
    expect(editor.replaceSelectionColor('#F2B705', '#00A06A')).toBe(2);
    expect(getState().doc.nodes[a].fills?.[0].color).toBe('#00a06a');
    expect(getState().doc.nodes[b].strokes?.[0].color).toBe('#00a06a');
    editor.undo();
    expect(getState().doc.nodes[a].fills?.[0].color).toBe('#F2B705');
    expect(getState().doc.nodes[b].strokes?.[0].color).toBe('#F2B705');
  });

  it('查找文本按当前页统计，替换一处只消耗一次预算', () => {
    const frame = editor.addNode({ type: 'frame', parentId: rootId(), x: 0, y: 0, w: 300, h: 200 });
    const t1 = editor.addNode({ type: 'text', parentId: frame, x: 0, y: 0, w: 160, h: 30 });
    const t2 = editor.addNode({ type: 'text', parentId: frame, x: 0, y: 40, w: 160, h: 30 });
    editor.applyPatch(t1, { text: '封面 · 封面', fontFamily: 'Inter', fontSize: 14 });
    editor.applyPatch(t2, { text: '封面说明', fontFamily: 'Inter', fontSize: 14 });
    const found = editor.findText('封面');
    expect(found.total).toBe(3);
    expect(found.layers).toBe(2);
    expect(editor.replaceText('封面', '首页', false, false, 1)).toBe(1);
    const afterFirst = [getState().doc.nodes[t1].text, getState().doc.nodes[t2].text];
    expect(afterFirst.includes('首页 · 封面') || afterFirst.includes('封面 · 首页')).toBe(true);
    expect(editor.replaceText('封面', '首页', false, false, 0)).toBe(2);
    expect(getState().doc.nodes[t1].text).toBe('首页 · 首页');
    expect(getState().doc.nodes[t2].text).toBe('首页说明');
  });

  it('查找替换可限定在所选子树内', () => {
    const frame = editor.addNode({ type: 'frame', parentId: rootId(), x: 0, y: 0, w: 300, h: 200 });
    const t1 = editor.addNode({ type: 'text', parentId: frame, x: 0, y: 0, w: 160, h: 30 });
    const outside = editor.addNode({ type: 'text', parentId: rootId(), x: 0, y: 260, w: 160, h: 30 });
    editor.applyPatch(t1, { text: '版本 A', fontFamily: 'Inter', fontSize: 14 });
    editor.applyPatch(outside, { text: '版本 A', fontFamily: 'Inter', fontSize: 14 });
    editor.select(frame);
    const scoped = editor.findText('版本', false, true);
    expect(scoped.total).toBe(1);
    expect(editor.replaceText('版本', '批次', false, true, 0)).toBe(1);
    expect(getState().doc.nodes[t1].text).toBe('批次 A');
    expect(getState().doc.nodes[outside].text).toBe('版本 A');
  });

  it('核心 replaceText 保留调用方文档不变', () => {
    const frame = editor.addNode({ type: 'frame', parentId: rootId(), x: 0, y: 0, w: 300, h: 200 });
    const t1 = editor.addNode({ type: 'text', parentId: frame, x: 0, y: 0, w: 160, h: 30 });
    editor.applyPatch(t1, { text: 'abab', fontFamily: 'Inter', fontSize: 14 });
    const doc = getState().doc;
    const patches = replaceText(doc, [frame], 'ab', 'cd', true, 0);
    expect(patches).toHaveLength(1);
    expect(patches[0].node.text).toBe('cdcd');
    expect(doc.nodes[t1].text).toBe('abab');
    expect(findText(doc, [frame], 'cd', true).total).toBe(0);
  });

  it('选中所有相同文本只收同文字的文本层', () => {
    const frame = editor.addNode({ type: 'frame', parentId: rootId(), x: 0, y: 0, w: 300, h: 200 });
    const a = editor.addNode({ type: 'text', parentId: frame, x: 0, y: 0, w: 120, h: 30 });
    const b = editor.addNode({ type: 'text', parentId: frame, x: 0, y: 40, w: 120, h: 30 });
    const c = editor.addNode({ type: 'text', parentId: frame, x: 0, y: 80, w: 120, h: 30 });
    editor.applyPatch(a, { text: '同款标题', fontFamily: 'Inter', fontSize: 14 });
    editor.applyPatch(b, { text: '同款标题', fontFamily: 'Inter', fontSize: 14 });
    editor.applyPatch(c, { text: '别的标题', fontFamily: 'Inter', fontSize: 14 });
    editor.select(a);
    expect(editor.selectAllWithSameText()).toBe(true);
    expect(getState().selectedIds.sort()).toEqual([a, b].sort());
  });

  it('选中所有实例会带上同主组件的实例', () => {
    const master = editor.addNode({ type: 'frame', parentId: rootId(), x: 0, y: 0, w: 120, h: 80 });
    editor.addNode({ type: 'rect', parentId: master, x: 10, y: 10, w: 40, h: 40 });
    editor.select(master);
    editor.createComponent();
    editor.select(master);
    editor.createComponentInstance();
    const instanceIds = Object.values(getState().doc.nodes)
      .filter((node) => node.componentOf === master)
      .map((node) => node.id);
    expect(instanceIds).toHaveLength(1);
    editor.select(master);
    expect(editor.selectAllInstances()).toBe(true);
    expect(getState().selectedIds.sort()).toEqual(instanceIds.sort());
  });

  it('重置全部实例覆盖清空覆盖表并可撤销', () => {
    const master = editor.addNode({ type: 'frame', parentId: rootId(), x: 0, y: 0, w: 120, h: 80 });
    editor.addNode({ type: 'rect', parentId: master, x: 10, y: 10, w: 40, h: 40 });
    editor.select(master);
    editor.createComponent();
    editor.select(master);
    editor.createComponentInstance();
    const instance = Object.values(getState().doc.nodes).find((node) => node.componentOf === master)?.id;
    expect(instance).toBeTruthy();
    if (!instance) return;
    editor.applyPatch(instance, { instanceOverrides: { '0': { x: 12 } } });
    expect(Object.keys(getState().doc.nodes[instance].instanceOverrides ?? {})).toHaveLength(1);
    editor.select(instance);
    editor.resetAllOverrides();
    expect(Object.keys(getState().doc.nodes[instance].instanceOverrides ?? {})).toHaveLength(0);
    editor.undo();
    expect(Object.keys(getState().doc.nodes[instance].instanceOverrides ?? {})).toHaveLength(1);
  });
});
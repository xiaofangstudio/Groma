import { beforeEach, describe, expect, it } from 'vitest';
import { editor, getState } from './editor';
import { validateDoc } from '../core/schema';
import { absolutePosition, absoluteRect, hitTest } from '../core/geometry';

function rootId(): string {
  const s = getState();
  return s.doc.nodes[s.doc.pages[0].rootId].id;
}

describe('editor 命令与历史', () => {
  beforeEach(() => {
    editor.newDoc('测试工程');
  });

  it('粘贴多行纯文本生成文本图层，并可一步撤销', () => {
    const id = editor.pasteText('第一行\n第二行更长的内容');
    expect(id).toBeTruthy();
    const node = getState().doc.nodes[id as string];
    expect(node.type).toBe('text');
    expect(node.text).toBe('第一行\n第二行更长的内容');
    expect(node.w).toBeGreaterThan(24);
    expect(node.h).toBeGreaterThan(30);
    expect(getState().selectedId).toBe(id);

    editor.undo();
    expect(getState().doc.nodes[id as string]).toBeUndefined();
  });

  it('空白文本粘贴不产生图层', () => {
    const before = Object.keys(getState().doc.nodes).length;
    expect(editor.pasteText('   \n  ')).toBeNull();
    expect(Object.keys(getState().doc.nodes).length).toBe(before);
  });

  it('图片调整预设可保存、重名避让、删除并逐步撤销', () => {
    const adjust = { exposure: 12, contrast: 8, saturation: -6, temperature: 24, tint: 4, highlights: -10, shadows: 14 };
    const first = editor.saveImagePreset('暖调胶片', adjust);
    const second = editor.saveImagePreset('暖调胶片', adjust);
    expect(first).toBeTruthy();
    expect(getState().doc.imagePresets?.map((preset) => preset.name)).toEqual(['暖调胶片', '暖调胶片 2']);
    expect(validateDoc(getState().doc).ok).toBe(true);

    expect(editor.deleteImagePreset(first as string)).toBe(true);
    expect(getState().doc.imagePresets).toHaveLength(1);
    editor.undo();
    expect(getState().doc.imagePresets).toHaveLength(2);
    editor.undo();
    expect(getState().doc.imagePresets).toHaveLength(1);
    editor.undo();
    expect(getState().doc.imagePresets).toBeUndefined();
    expect(second).toBeTruthy();
  });

  it('自定义图片预设可重命名、重名避让并一步撤销', () => {
    const adjust = { exposure: 10, contrast: 4, saturation: 0, temperature: 0, tint: 0, highlights: 0, shadows: 0 };
    editor.saveImagePreset('暖调', adjust);
    const second = editor.saveImagePreset('冷调', adjust) as string;
    expect(editor.renameImagePreset(second, '暖调')).toBe(true);
    expect(getState().doc.imagePresets?.map((preset) => preset.name)).toEqual(['暖调', '暖调 2']);
    expect(validateDoc(getState().doc).ok).toBe(true);
    editor.undo();
    expect(getState().doc.imagePresets?.map((preset) => preset.name)).toEqual(['暖调', '冷调']);
    expect(editor.moveImagePreset(second, -1)).toBe(true);
    expect(getState().doc.imagePresets?.map((preset) => preset.name)).toEqual(['冷调', '暖调']);
    expect(editor.moveImagePreset(second, -1)).toBe(false);
    editor.undo();
    expect(getState().doc.imagePresets?.map((preset) => preset.name)).toEqual(['暖调', '冷调']);
    expect(editor.renameImagePreset('missing', '任意')).toBe(false);
    expect(second).toBeTruthy();
  });

  it('批量发布所有主组件只占一步撤销', () => {
    const first = editor.addNode({ type: 'frame', parentId: rootId(), x: 20, y: 20, w: 120, h: 60 });
    editor.select(first);
    editor.createComponent();
    const second = editor.addNode({ type: 'frame', parentId: rootId(), x: 180, y: 20, w: 120, h: 60 });
    editor.select(second);
    editor.createComponent();

    expect(editor.publishAllComponents()).toBe(2);
    expect(getState().doc.nodes[first].libraryPublication?.version).toBe(1);
    expect(getState().doc.nodes[second].libraryPublication?.version).toBe(1);
    expect(editor.publishAllComponents()).toBe(0);

    editor.undo();
    expect(getState().doc.nodes[first].libraryPublication).toBeUndefined();
    expect(getState().doc.nodes[second].libraryPublication).toBeUndefined();
  });

  it('批量取消发布保留组件与实例，只占一步撤销', () => {
    const master = editor.addNode({ type: 'frame', parentId: rootId(), x: 20, y: 20, w: 120, h: 60 });
    editor.select(master);
    editor.createComponent();
    editor.createComponentInstance();
    const instance = getState().selectedId as string;
    expect(editor.publishAllComponents()).toBe(1);
    expect(getState().doc.nodes[master].libraryPublication?.version).toBe(1);

    expect(editor.unpublishAllComponents()).toBe(1);
    expect(getState().doc.nodes[master].libraryPublication).toBeUndefined();
    expect(getState().doc.nodes[master].isComponent).toBe(true);
    expect(getState().doc.nodes[instance].componentOf).toBe(master);
    expect(editor.unpublishAllComponents()).toBe(0);

    editor.undo();
    expect(getState().doc.nodes[master].libraryPublication?.version).toBe(1);
  });

  it('改主组件子层后实例即时联动，并可一步撤销', () => {
    const master = editor.addNode({ type: 'frame', parentId: rootId(), x: 40, y: 40, w: 160, h: 48 });
    const child = editor.addNode({ type: 'rect', parentId: master, x: 10, y: 10, w: 100, h: 20 });
    editor.select(master);
    editor.createComponent();
    editor.createComponentInstance();
    const instance = getState().selectedId as string;
    const firstInstanceChild = getState().doc.nodes[instance].children[0];
    expect(getState().doc.nodes[firstInstanceChild].w).toBe(100);

    editor.select(child);
    editor.applyPatch(child, { w: 120 });
    const syncedChild = getState().doc.nodes[instance].children[0];
    expect(getState().doc.nodes[child].w).toBe(120);
    expect(getState().doc.nodes[syncedChild].w).toBe(120);
    expect(syncedChild).not.toBe(firstInstanceChild);

    editor.undo();
    expect(getState().doc.nodes[child].w).toBe(100);
    const undoneChild = getState().doc.nodes[instance].children[0];
    expect(getState().doc.nodes[undoneChild].w).toBe(100);
  });

  it('新增节点、撤销、重做', () => {
    const id = editor.addNode({ type: 'rect', parentId: rootId(), x: 10, y: 20, w: 100, h: 50 });
    expect(getState().doc.nodes[id]).toBeTruthy();
    expect(getState().selectedId).toBe(id);

    editor.undo();
    expect(getState().doc.nodes[id]).toBeUndefined();

    editor.redo();
    expect(getState().doc.nodes[id]).toBeTruthy();
    expect(getState().doc.nodes[id].x).toBe(10);
  });

  it('布尔并集生成可展开布尔组，源层保留并可一步撤销/重做', () => {
    const a = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 100, h: 100 });
    const b = editor.addNode({ type: 'rect', parentId: rootId(), x: 50, y: 0, w: 100, h: 100 });
    editor.select(a);
    editor.select(b, true);
    expect(editor.booleanSelected('union')).toBe(true);
    const resultId = getState().selectedId;
    const group = getState().doc.nodes[resultId!];
    expect(resultId).toBeTruthy();
    expect(group.type).toBe('boolean');
    expect(group.booleanOp).toBe('union');
    expect(group.children).toEqual([a, b]);
    expect(getState().doc.nodes[a].parentId).toBe(resultId);
    expect(getState().doc.nodes[b].parentId).toBe(resultId);
    expect(group.pathContours?.length).toBe(1);

    editor.undo();
    expect(getState().doc.nodes[a].parentId).toBe(rootId());
    expect(getState().doc.nodes[b].parentId).toBe(rootId());
    expect(getState().doc.nodes[resultId!]).toBeUndefined();

    editor.redo();
    expect(getState().doc.nodes[a].parentId).toBe(resultId);
    expect(getState().doc.nodes[b].parentId).toBe(resultId);
    expect(getState().doc.nodes[resultId!].type).toBe('boolean');
  });

  it('布尔组保持源对象世界位置，缓存重算不会让结果漂移', () => {
    const a = editor.addNode({ type: 'rect', parentId: rootId(), x: 120, y: 120, w: 220, h: 200 });
    const b = editor.addNode({ type: 'rect', parentId: rootId(), x: 240, y: 180, w: 220, h: 200 });
    editor.select(a);
    editor.select(b, true);
    expect(editor.booleanSelected('subtract')).toBe(true);
    const groupId = getState().selectedId!;
    const group = getState().doc.nodes[groupId];
    expect(group.x).toBe(120);
    expect(group.y).toBe(120);
    expect(group.w).toBe(220);
    expect(group.h).toBe(200);
    expect(absoluteRect(getState().doc, groupId)).toEqual({ x: 120, y: 120, w: 220, h: 200 });
    expect(getState().doc.nodes[a].x).toBe(0);
    expect(getState().doc.nodes[a].y).toBe(0);
    expect(getState().doc.nodes[b].x).toBe(120);
    expect(getState().doc.nodes[b].y).toBe(60);

    editor.applyPatch(a, { x: -20 });
    const moved = getState().doc.nodes[groupId];
    expect(moved.x).toBe(100);
    expect(getState().doc.nodes[a].x).toBe(0);
    expect(getState().doc.nodes[b].x).toBe(140);
  });

  it('数值框横向拖拽的连续补丁只产生一步撤销', () => {
    const id = editor.addNode({ type: 'rect', parentId: rootId(), x: 20, y: 10, w: 100, h: 80 });
    const pastBefore = getState().past.length;
    editor.beginScrub();
    editor.applyPatch(id, { x: 24 });
    editor.applyPatch(id, { x: 31 });
    editor.applyPatch(id, { x: 48 });
    editor.endScrub();
    expect(getState().doc.nodes[id].x).toBe(48);
    expect(getState().past.length).toBe(pastBefore + 1);
    editor.undo();
    expect(getState().doc.nodes[id].x).toBe(20);
    expect(getState().past.length).toBe(pastBefore);
  });

  it('开始数值拖拽但没有改动时不写历史', () => {
    const id = editor.addNode({ type: 'rect', parentId: rootId(), x: 20, y: 10, w: 100, h: 80 });
    const pastBefore = getState().past.length;
    editor.beginScrub();
    editor.endScrub();
    expect(getState().doc.nodes[id].x).toBe(20);
    expect(getState().past.length).toBe(pastBefore);
  });

  it('缩放布尔组会同步缩放全部子形状，并可撤销', () => {
    const a = editor.addNode({ type: 'rect', parentId: rootId(), x: 120, y: 120, w: 220, h: 200 });
    const b = editor.addNode({ type: 'rect', parentId: rootId(), x: 240, y: 180, w: 220, h: 200 });
    editor.select(a);
    editor.select(b, true);
    expect(editor.booleanSelected('subtract')).toBe(true);
    const groupId = getState().selectedId!;
    editor.applyPatch(groupId, { w: 440 });
    expect(getState().doc.nodes[groupId].w).toBe(440);
    expect(getState().doc.nodes[a].w).toBe(440);
    expect(getState().doc.nodes[b].w).toBe(440);
    expect(getState().doc.nodes[a].x).toBe(0);
    expect(getState().doc.nodes[b].x).toBe(240);
    editor.undo();
    expect(getState().doc.nodes[groupId].w).toBe(220);
    expect(getState().doc.nodes[a].w).toBe(220);
    expect(getState().doc.nodes[b].x).toBe(120);
  });

  it('布尔组的洞与子形状溢出区域不参与命中', () => {
    const a = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 100, h: 100 });
    const b = editor.addNode({ type: 'rect', parentId: rootId(), x: 20, y: 20, w: 30, h: 30 });
    editor.select(a);
    editor.select(b, true);
    expect(editor.booleanSelected('subtract')).toBe(true);
    const groupId = getState().selectedId!;
    const page = getState().doc.pages[0];
    expect(hitTest(getState().doc, page, 10, 10)?.id).toBe(groupId);
    expect(hitTest(getState().doc, page, 30, 30)?.id).not.toBe(groupId);
  });

  it('布尔组可以作为另一个布尔组的源，嵌套后缓存仍按层级重算', () => {
    const a = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 100, h: 100 });
    const b = editor.addNode({ type: 'rect', parentId: rootId(), x: 50, y: 0, w: 100, h: 100 });
    editor.select(a);
    editor.select(b, true);
    expect(editor.booleanSelected('union')).toBe(true);
    const inner = getState().selectedId!;
    const c = editor.addNode({ type: 'rect', parentId: rootId(), x: 120, y: 40, w: 60, h: 60 });
    editor.select(inner);
    editor.select(c, true);
    expect(editor.booleanSelected('union')).toBe(true);
    const outer = getState().selectedId!;
    expect(getState().doc.nodes[outer].children).toEqual([inner, c]);
    expect(getState().doc.nodes[inner].parentId).toBe(outer);
    expect(getState().doc.nodes[inner].type).toBe('boolean');
    expect(getState().doc.nodes[outer].pathContours?.length).toBe(1);
    expect(getState().doc.nodes[outer].w).toBe(180);
    editor.applyPatch(c, { x: 160 });
    expect(getState().doc.nodes[outer].w).toBe(220);
    expect(getState().doc.nodes[inner].x).toBe(0);
  });

  it('复制粘贴布尔组保留子形状与运算类型，并可撤销', () => {
    const a = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 100, h: 100 });
    const b = editor.addNode({ type: 'rect', parentId: rootId(), x: 30, y: 30, w: 40, h: 40 });
    editor.select(a);
    editor.select(b, true);
    expect(editor.booleanSelected('subtract')).toBe(true);
    const groupId = getState().selectedId!;
    editor.select(groupId);
    expect(editor.copySelected()).toBe(true);
    expect(editor.pasteClipboard()).toBe(true);
    const copyId = getState().selectedId as string;
    const copy = getState().doc.nodes[copyId];
    expect(copy.type).toBe('boolean');
    expect(copy.booleanOp).toBe('subtract');
    expect(copy.children).toHaveLength(2);
    expect(copy.children[0]).not.toBe(a);
    expect(getState().doc.nodes[copy.children[0]].parentId).toBe(copyId);
    expect(copy.pathContours?.length).toBe(2);
    editor.undo();
    expect(getState().doc.nodes[copyId]).toBeUndefined();
  });

  it('旋转后的布尔组按旋转后的形状命中', () => {
    const a = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 100, h: 100 });
    const b = editor.addNode({ type: 'rect', parentId: rootId(), x: 70, y: 70, w: 60, h: 60 });
    editor.select(a);
    editor.select(b, true);
    expect(editor.booleanSelected('union')).toBe(true);
    const groupId = getState().selectedId!;
    editor.applyPatch(groupId, { rotation: 45 });
    const page = getState().doc.pages[0];
    expect(hitTest(getState().doc, page, 50, 50)?.id).toBe(groupId);
    expect(hitTest(getState().doc, page, -30, 50)?.id).not.toBe(groupId);
  });

  it('三对象布尔合并为一个可展开布尔组，一步撤销恢复全部源对象', () => {
    const a = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 100, h: 100 });
    const b = editor.addNode({ type: 'rect', parentId: rootId(), x: 50, y: 0, w: 100, h: 100 });
    const c = editor.addNode({ type: 'rect', parentId: rootId(), x: 75, y: 0, w: 100, h: 100 });
    editor.select(a);
    editor.select(b, true);
    editor.select(c, true);
    expect(getState().selectedIds).toHaveLength(3);
    expect(editor.booleanSelected('union')).toBe(true);
    const resultId = getState().selectedId;
    const group = getState().doc.nodes[resultId!];
    expect(group.type).toBe('boolean');
    expect(group.children).toEqual([a, b, c]);
    expect(group.pathContours?.length).toBe(1);

    editor.undo();
    expect(getState().doc.nodes[a].parentId).toBe(rootId());
    expect(getState().doc.nodes[b].parentId).toBe(rootId());
    expect(getState().doc.nodes[c].parentId).toBe(rootId());
    expect(getState().doc.nodes[resultId!]).toBeUndefined();

    editor.redo();
    expect(getState().doc.nodes[a].parentId).toBe(resultId);
    expect(getState().doc.nodes[b].parentId).toBe(resultId);
    expect(getState().doc.nodes[c].parentId).toBe(resultId);
    expect(getState().doc.nodes[resultId!].type).toBe('boolean');
  });

  it('切换布尔运算与移动子层会即时重算缓存，且能撤销', () => {
    const a = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 100, h: 100 });
    const b = editor.addNode({ type: 'rect', parentId: rootId(), x: 50, y: 0, w: 100, h: 100 });
    editor.select(a);
    editor.select(b, true);
    expect(editor.booleanSelected('exclude')).toBe(true);
    const resultId = getState().selectedId!;
    expect(getState().doc.nodes[resultId].booleanOp).toBe('exclude');
    const beforeHole = getState().doc.nodes[resultId].pathContours?.length ?? 0;

    expect(editor.setBooleanOp('union')).toBe(true);
    expect(getState().doc.nodes[resultId].booleanOp).toBe('union');
    expect(getState().doc.nodes[resultId].pathContours?.length ?? 0).toBeLessThan(beforeHole);

    editor.select(b);
    editor.applyPatch(b, { x: 60 });
    const moved = getState().doc.nodes[resultId];
    expect(moved.pathContours?.length ?? 1).toBe(1);
    expect(moved.w).toBeGreaterThan(150);

    editor.undo();
    expect(getState().doc.nodes[b].x).toBe(50);
    expect(getState().doc.nodes[resultId].w).toBe(150);
  });

  it('布尔组可解散与拍平，拍平后不留子层', () => {
    const a = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 100, h: 100 });
    const b = editor.addNode({ type: 'rect', parentId: rootId(), x: 50, y: 0, w: 100, h: 100 });
    editor.select(a);
    editor.select(b, true);
    expect(editor.booleanSelected('union')).toBe(true);
    const groupId = getState().selectedId!;
    editor.ungroupSelected();
    expect(getState().doc.nodes[groupId]).toBeUndefined();
    expect(getState().doc.nodes[a].parentId).toBe(rootId());
    expect(getState().doc.nodes[b].parentId).toBe(rootId());
    editor.undo();
    expect(getState().doc.nodes[groupId]?.type).toBe('boolean');

    editor.select(groupId);
    expect(editor.vectorSelected('flatten')).toBe(true);
    const flatId = getState().selectedId!;
    expect(getState().doc.nodes[flatId].type).toBe('path');
    expect(getState().doc.nodes[a]).toBeUndefined();
    expect(getState().doc.nodes[b]).toBeUndefined();
    editor.undo();
    expect(getState().doc.nodes[groupId]?.type).toBe('boolean');
    expect(getState().doc.nodes[a]).toBeTruthy();
    expect(getState().doc.nodes[b]).toBeTruthy();
  });

  it('分割生成多个区域并一步撤销全部恢复', () => {
    const a = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 100, h: 100 });
    const b = editor.addNode({ type: 'rect', parentId: rootId(), x: 50, y: 0, w: 100, h: 100 });
    editor.select(a);
    editor.select(b, true);
    expect(editor.vectorSelected('divide')).toBe(true);
    const resultIds = getState().selectedIds;
    expect(resultIds).toHaveLength(3);
    expect(getState().doc.nodes[a]).toBeUndefined();
    expect(getState().doc.nodes[b]).toBeUndefined();
    expect(resultIds.every((id) => getState().doc.nodes[id]?.name.startsWith('分割 '))).toBe(true);

    editor.undo();
    expect(getState().doc.nodes[a]).toBeTruthy();
    expect(getState().doc.nodes[b]).toBeTruthy();
    expect(resultIds.every((id) => !getState().doc.nodes[id])).toBe(true);

    editor.redo();
    expect(getState().doc.nodes[a]).toBeUndefined();
    expect(resultIds.every((id) => getState().doc.nodes[id])).toBe(true);
  });

  it('原型目标写入只接受 Frame，并一步撤销/重做', () => {
    const home = editor.addNode({ type: 'frame', parentId: rootId(), x: 0, y: 0, w: 300, h: 600 });
    const detail = editor.addNode({ type: 'frame', parentId: rootId(), x: 400, y: 0, w: 300, h: 600 });
    const button = editor.addNode({ type: 'rect', parentId: home, x: 20, y: 500, w: 200, h: 48 });

    editor.setPrototypeTarget(button, detail);
    expect(getState().doc.nodes[button].prototype).toEqual({ targetId: detail, trigger: 'click' });

    editor.setPrototypeTarget(button, 'missing-frame');
    expect(getState().doc.nodes[button].prototype).toEqual({ targetId: detail, trigger: 'click' });

    editor.undo();
    expect(getState().doc.nodes[button].prototype).toBeUndefined();
    editor.redo();
    expect(getState().doc.nodes[button].prototype?.targetId).toBe(detail);
  });


  it('描边转形状清空源描边，并一步撤销恢复', () => {
    const a = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 100, h: 100 });
    editor.applyPatch(a, {
      strokes: [{ color: '#FF0000', opacity: 1, width: 10, dash: [], cap: 'butt', join: 'miter' }],
    });
    editor.select(a);
    expect(editor.vectorSelected('outline')).toBe(true);
    const resultId = getState().selectedId;
    expect(getState().doc.nodes[a].strokes).toHaveLength(0);
    expect(getState().doc.nodes[resultId!]?.fills?.[0]).toMatchObject({ type: 'solid', color: '#FF0000' });

    editor.undo();
    expect(getState().doc.nodes[a].strokes?.[0]?.width).toBe(10);
    expect(getState().doc.nodes[resultId!]).toBeUndefined();

    editor.redo();
    expect(getState().doc.nodes[a].strokes).toHaveLength(0);
    expect(getState().doc.nodes[resultId!]).toBeTruthy();
  });

  it('直线以 path 节点落盘，默认无填充并带描边', () => {
    const id = editor.addNode({
      type: 'path',
      parentId: rootId(),
      x: 40,
      y: 60,
      w: 160,
      h: 80,
      pathData: 'M 0 0 L 160 80',
      pathW: 160,
      pathH: 80,
    });
    const node = getState().doc.nodes[id];
    expect(node.type).toBe('path');
    expect(node.pathData).toBe('M 0 0 L 160 80');
    expect(node.pathW).toBe(160);
    expect(node.pathH).toBe(80);
    expect(node.fills).toEqual([]);
    expect(node.strokes?.[0]?.width).toBe(2);
    expect(node.strokes?.[0]?.color).toBe('#221C00');

    editor.undo();
    expect(getState().doc.nodes[id]).toBeUndefined();
  });

  it('多边形与星形以参数化 path 落盘，改边数可撤销', () => {
    const polygon = editor.addNode({
      type: 'path',
      parentId: rootId(),
      x: 40,
      y: 60,
      w: 160,
      h: 160,
      pathData: 'M 80 0 L 160 80 L 80 160 L 0 80 Z',
      shapeKind: 'polygon',
      shapeSides: 4,
      fill: '#D9D9D9',
      strokes: [],
    });
    const polyNode = getState().doc.nodes[polygon];
    expect(polyNode.name).toBe('多边形 1');
    expect(polyNode.shapeKind).toBe('polygon');
    expect(polyNode.shapeSides).toBe(4);
    expect(polyNode.fills).toEqual([{ type: 'solid', color: '#D9D9D9', opacity: 1 }]);
    expect(editor.setShapeParams(polygon, { sides: 6 })).toBe(true);
    expect(getState().doc.nodes[polygon].shapeSides).toBe(6);
    expect(getState().doc.nodes[polygon].pathData).toContain(' L ');

    editor.undo();
    expect(getState().doc.nodes[polygon].shapeSides).toBe(4);

    const star = editor.addNode({
      type: 'path',
      parentId: rootId(),
      x: 220,
      y: 60,
      w: 160,
      h: 160,
      pathData: 'M 0 0 L 160 160 Z',
      shapeKind: 'star',
      shapeSides: 5,
      shapeInnerRatio: 0.5,
      fill: '#D9D9D9',
      strokes: [],
    });
    expect(getState().doc.nodes[star].name).toBe('星形 1');
    expect(getState().doc.nodes[star].shapeInnerRatio).toBe(0.5);
  });

  it('箭头以线身加三角头落盘，默认无填充与 2px 描边', () => {
    const arrow = editor.addNode({
      type: 'path',
      parentId: rootId(),
      x: 20,
      y: 30,
      w: 160,
      h: 42,
      pathData: 'M 0 21 L 160 21',
      pathW: 160,
      pathH: 42,
      shapeKind: 'arrow',
      arrowHeadData: 'M 145 1 L 160 21 L 145 41 Z',
    });
    const node = getState().doc.nodes[arrow];
    expect(node.name).toBe('箭头 1');
    expect(node.shapeKind).toBe('arrow');
    expect(node.shapeSides).toBeUndefined();
    expect(node.arrowHeadData).toContain('Z');
    expect(node.fills).toEqual([]);
    expect(node.strokes?.[0].color).toBe('#221C00');
    expect(node.strokes?.[0].width).toBe(2);
    expect(editor.setShapeParams(arrow, { sides: 8 })).toBe(false);
  });

  it('切片以只标注节点落盘，无填充且不改画板结构', () => {
    const frame = editor.addNode({ type: 'frame', parentId: rootId(), x: 0, y: 0, w: 400, h: 300 });
    const slice = editor.addNode({ type: 'slice', parentId: frame, x: 120, y: 80, w: 160, h: 100 });
    const node = getState().doc.nodes[slice];
    expect(node.type).toBe('slice');
    expect(node.name).toBe('切片 1');
    expect(node.fills).toEqual([]);
    expect(node.children).toEqual([]);
    expect(node.clipContent).toBe(false);

    editor.undo();
    expect(getState().doc.nodes[slice]).toBeUndefined();
    expect(getState().doc.nodes[frame].children).toEqual([]);
  });

  it('导入图片会同时登记资产、选中节点并可撤销重做', () => {
    const asset = {
      id: 'asset-1',
      name: '照片.png',
      mime: 'image/png',
      file: 'assets/照片.png',
      w: 640,
      h: 480,
      bytes: 1200,
    };
    const id = editor.insertImage(asset);
    const s = getState();
    expect(s.doc.nodes[id].type).toBe('image');
    expect(s.doc.nodes[id].assetId).toBe('asset-1');
    expect(s.doc.assets?.['asset-1']).toEqual(asset);
    expect(s.selectedId).toBe(id);

    editor.undo();
    expect(getState().doc.nodes[id]).toBeUndefined();
    expect(getState().doc.assets?.['asset-1']).toBeTruthy();

    editor.redo();
    expect(getState().doc.nodes[id].assetId).toBe('asset-1');
  });

  it('恢复原比例按资产宽高修正节点高度', () => {
    const asset = {
      id: 'asset-2',
      name: '宽图.png',
      mime: 'image/png',
      file: 'assets/宽图.png',
      w: 800,
      h: 400,
      bytes: 1000,
    };
    const id = editor.insertImage(asset, { w: 400, h: 300 });
    expect(editor.fitImageRatio(id)).toBe(true);
    expect(getState().doc.nodes[id].h).toBe(200);
  });

  it('文本对齐、行高与斜体可写入并可撤销', () => {
    const id = editor.addNode({ type: 'text', parentId: rootId(), x: 12, y: 18, w: 240, h: 44 });
    editor.applyPatch(id, { align: 'center', lineHeight: 1.6, italic: true });
    const styled = getState().doc.nodes[id];
    expect(styled.align).toBe('center');
    expect(styled.lineHeight).toBe(1.6);
    expect(styled.italic).toBe(true);

    editor.undo();
    const base = getState().doc.nodes[id];
    expect(base.align).toBeUndefined();
    expect(base.lineHeight).toBeUndefined();
    expect(base.italic).toBeUndefined();
  });

  it('替换图片保留位置尺寸、登记新资产并可撤销', () => {
    const first = {
      id: 'asset-4',
      name: '旧图.png',
      mime: 'image/png',
      file: 'assets/旧图.png',
      w: 640,
      h: 480,
      bytes: 1000,
    };
    const next = {
      id: 'asset-5',
      name: '新图.png',
      mime: 'image/png',
      file: 'assets/新图.png',
      w: 300,
      h: 200,
      bytes: 900,
    };
    const id = editor.insertImage(first, { w: 320, h: 240 });
    const before = getState().doc.nodes[id];
    expect(editor.replaceImageAsset(id, next)).toBe(true);
    const s = getState();
    expect(s.doc.nodes[id].assetId).toBe('asset-5');
    expect(s.doc.nodes[id].name).toBe('新图.png');
    expect(s.doc.nodes[id].w).toBe(before.w);
    expect(s.doc.nodes[id].h).toBe(before.h);
    expect(s.doc.assets?.['asset-5']).toEqual(next);
    expect(s.doc.assets?.['asset-4']).toBeTruthy();

    editor.undo();
    expect(getState().doc.nodes[id].assetId).toBe('asset-4');
  });

  it('图片默认落入视口中心画板，保证画板导出带上图片', () => {
    editor.setCanvasSize(1440, 900);
    const page = getState().doc.pages[0];
    const frameId = getState().doc.nodes[page.rootId].children[0];
    const asset = {
      id: 'asset-3',
      name: '居中.png',
      mime: 'image/png',
      file: 'assets/居中.png',
      w: 320,
      h: 200,
      bytes: 800,
    };
    const id = editor.insertImage(asset);
    expect(getState().doc.nodes[id].parentId).toBe(frameId);
  });

  it('区块节点可容纳画板，删除整块可撤销', () => {
    const section = editor.addNode({ type: 'section', parentId: rootId(), x: 40, y: 60, w: 1200, h: 800 });
    const frame = editor.addNode({ type: 'frame', parentId: section, x: 80, y: 80, w: 480, h: 320 });
    const s = getState();
    expect(s.doc.nodes[section].type).toBe('section');
    expect(s.doc.nodes[section].fills).toEqual([]);
    expect(s.doc.nodes[section].children).toContain(frame);
    expect(s.doc.nodes[frame].parentId).toBe(section);

    editor.select(section);
    editor.deleteSelected();
    expect(getState().doc.nodes[section]).toBeUndefined();
    expect(getState().doc.nodes[frame]).toBeUndefined();

    editor.undo();
    expect(getState().doc.nodes[section]).toBeTruthy();
    expect(getState().doc.nodes[frame].parentId).toBe(section);
  });

  it('拖动事务只产生一条撤销记录', () => {
    const id = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 100, h: 100 });
    const beforeCount = getState().past.length;

    editor.beginTransaction(id);
    editor.updateSilent(id, { x: 10 });
    editor.updateSilent(id, { x: 30 });
    editor.endTransaction();

    expect(getState().doc.nodes[id].x).toBe(30);
    expect(getState().past.length).toBe(beforeCount + 1);

    editor.undo();
    expect(getState().doc.nodes[id].x).toBe(0);
  });

  it('删除节点及子树后可以撤销恢复', () => {
    const frame = editor.addNode({ type: 'frame', parentId: rootId(), x: 0, y: 0, w: 400, h: 300 });
    const child = editor.addNode({ type: 'rect', parentId: frame, x: 20, y: 20, w: 80, h: 60 });
    editor.select(frame);

    editor.deleteSelected();
    expect(getState().doc.nodes[frame]).toBeUndefined();
    expect(getState().doc.nodes[child]).toBeUndefined();

    editor.undo();
    expect(getState().doc.nodes[frame]).toBeTruthy();
    expect(getState().doc.nodes[child]).toBeTruthy();
    expect(getState().doc.nodes[child].parentId).toBe(frame);
  });

  it('属性补丁可撤销可重做', () => {
    const id = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 100, h: 100 });
    editor.applyPatch(id, { cornerRadius: 12, opacity: 0.5 });
    expect(getState().doc.nodes[id].cornerRadius).toBe(12);

    editor.undo();
    expect(getState().doc.nodes[id].cornerRadius).toBe(0);
    expect(getState().doc.nodes[id].opacity).toBe(1);

    editor.redo();
    expect(getState().doc.nodes[id].cornerRadius).toBe(12);
  });

  it('四角独立圆角补丁与统一圆角可撤销', () => {
    const id = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 100, h: 100 });
    editor.applyPatch(id, { cornerRadii: [20, 0, 40, 8], cornerRadius: 40 });
    expect(getState().doc.nodes[id].cornerRadii).toEqual([20, 0, 40, 8]);

    editor.applyPatch(id, { cornerRadius: 12, cornerRadii: undefined });
    expect(getState().doc.nodes[id].cornerRadii).toBeUndefined();
    expect(getState().doc.nodes[id].cornerRadius).toBe(12);

    editor.undo();
    expect(getState().doc.nodes[id].cornerRadii).toEqual([20, 0, 40, 8]);
    editor.undo();
    expect(getState().doc.nodes[id].cornerRadii).toBeUndefined();
  });

  it('复制子树后可以整组撤销与重做', () => {
    const frame = editor.addNode({ type: 'frame', parentId: rootId(), x: 40, y: 60, w: 400, h: 300 });
    const child = editor.addNode({ type: 'rect', parentId: frame, x: 20, y: 20, w: 80, h: 60 });
    editor.select(frame);
    const nodeCount = Object.keys(getState().doc.nodes).length;

    editor.duplicateSelected();
    const cloneId = getState().selectedId as string;
    const clone = getState().doc.nodes[cloneId];
    expect(clone).toBeTruthy();
    expect(clone.parentId).toBe(rootId());
    expect(clone.x).toBe(52);
    expect(clone.y).toBe(72);
    expect(clone.children.length).toBe(1);
    expect(Object.keys(getState().doc.nodes).length).toBe(nodeCount + 2);
    const cloneChild = getState().doc.nodes[clone.children[0]];
    expect(cloneChild).toBeTruthy();
    expect(cloneChild.parentId).toBe(cloneId);

    editor.undo();
    expect(getState().doc.nodes[cloneId]).toBeUndefined();
    expect(getState().doc.nodes[clone.children[0]]).toBeUndefined();

    editor.redo();
    expect(getState().doc.nodes[cloneId]).toBeTruthy();
    expect(getState().doc.nodes[clone.children[0]]).toBeTruthy();
    expect(getState().doc.nodes[child].parentId).toBe(frame);
  });

  it('复制粘贴保留子树并偏移，可撤销与再次粘贴', () => {
    const frame = editor.addNode({ type: 'frame', parentId: rootId(), x: 40, y: 60, w: 400, h: 300 });
    const child = editor.addNode({ type: 'rect', parentId: frame, x: 20, y: 20, w: 80, h: 60 });
    editor.select(frame);
    expect(editor.copySelected()).toBe(true);

    expect(editor.pasteClipboard()).toBe(true);
    const firstId = getState().selectedId as string;
    const first = getState().doc.nodes[firstId];
    expect(first.parentId).toBe(rootId());
    expect(first.x).toBe(52);
    expect(first.y).toBe(72);
    expect(first.children.length).toBe(1);
    expect(first.children[0]).not.toBe(child);
    expect(getState().doc.nodes[first.children[0]].parentId).toBe(firstId);

    expect(editor.pasteClipboard()).toBe(true);
    const secondId = getState().selectedId as string;
    expect(getState().doc.nodes[secondId].x).toBe(64);
    expect(getState().doc.nodes[secondId].y).toBe(84);

    editor.undo();
    editor.undo();
    expect(getState().doc.nodes[firstId]).toBeUndefined();
    expect(getState().doc.nodes[secondId]).toBeUndefined();
    expect(getState().doc.nodes[child].parentId).toBe(frame);
  });

  it('剪切会把节点移入剪贴板并删除，空选区不写入剪贴板', () => {
    const rect = editor.addNode({ type: 'rect', parentId: rootId(), x: 10, y: 10, w: 50, h: 50 });
    editor.select(rect);
    expect(editor.copySelected()).toBe(true);
    editor.deleteSelected();
    expect(getState().doc.nodes[rect]).toBeUndefined();
    expect(editor.pasteClipboard()).toBe(true);
    const pasted = getState().selectedId as string;
    expect(pasted).not.toBe(rect);
    expect(getState().doc.nodes[pasted].x).toBe(22);

    editor.clearSelection();
    expect(editor.copySelected()).toBe(false);
  });


  it('置顶置底保持同级多选顺序并可撤销', () => {
    const frame = editor.addNode({ type: 'frame', parentId: rootId(), x: 0, y: 0, w: 300, h: 200 });
    const a = editor.addNode({ type: 'rect', parentId: frame, x: 0, y: 0, w: 40, h: 40 });
    const b = editor.addNode({ type: 'rect', parentId: frame, x: 50, y: 0, w: 40, h: 40 });
    const c = editor.addNode({ type: 'rect', parentId: frame, x: 100, y: 0, w: 40, h: 40 });
    expect(getState().doc.nodes[frame].children).toEqual([a, b, c]);

    editor.selectMany([a, b]);
    editor.moveSelectedToEdge('front');
    expect(getState().doc.nodes[frame].children).toEqual([c, a, b]);
    editor.undo();
    expect(getState().doc.nodes[frame].children).toEqual([a, b, c]);

    editor.selectMany([b, c]);
    editor.moveSelectedToEdge('back');
    expect(getState().doc.nodes[frame].children).toEqual([b, c, a]);
    editor.undo();
    expect(getState().doc.nodes[frame].children).toEqual([a, b, c]);
  });

  it('上移下移一层保持同级多选顺序并可撤销', () => {
    const frame = editor.addNode({ type: 'frame', parentId: rootId(), x: 0, y: 0, w: 300, h: 200 });
    const a = editor.addNode({ type: 'rect', parentId: frame, x: 0, y: 0, w: 40, h: 40 });
    const b = editor.addNode({ type: 'rect', parentId: frame, x: 50, y: 0, w: 40, h: 40 });
    const c = editor.addNode({ type: 'rect', parentId: frame, x: 100, y: 0, w: 40, h: 40 });
    expect(getState().doc.nodes[frame].children).toEqual([a, b, c]);

    editor.selectMany([a, b]);
    editor.moveSelectedLayer(1);
    expect(getState().doc.nodes[frame].children).toEqual([c, a, b]);
    editor.undo();
    expect(getState().doc.nodes[frame].children).toEqual([a, b, c]);

    editor.selectMany([b, c]);
    editor.moveSelectedLayer(-1);
    expect(getState().doc.nodes[frame].children).toEqual([b, c, a]);
    editor.undo();
    expect(getState().doc.nodes[frame].children).toEqual([a, b, c]);
  });

  it('图层换父级保持世界位置并可撤销', () => {
    const a = editor.addNode({ type: 'frame', parentId: rootId(), x: 0, y: 0, w: 300, h: 200 });
    const b = editor.addNode({ type: 'frame', parentId: rootId(), x: 300, y: 0, w: 300, h: 200 });
    const rect = editor.addNode({ type: 'rect', parentId: a, x: 20, y: 20, w: 40, h: 40 });
    expect(absolutePosition(getState().doc, rect)).toEqual({ x: 20, y: 20 });

    editor.reparentNode(rect, b, 0);
    expect(getState().doc.nodes[rect].parentId).toBe(b);
    expect(getState().doc.nodes[a].children).toEqual([]);
    expect(getState().doc.nodes[b].children).toEqual([rect]);
    expect(getState().doc.nodes[rect].x).toBe(-280);
    expect(absolutePosition(getState().doc, rect)).toEqual({ x: 20, y: 20 });

    editor.undo();
    expect(getState().doc.nodes[rect].parentId).toBe(a);
    expect(getState().doc.nodes[rect].x).toBe(20);
    expect(getState().doc.nodes[b].children).toEqual([]);
  });

  it('Shift 追加选择、再次点击取消，primary 跟随选区', () => {
    const frame = getState().doc.nodes[rootId()].children[0];
    const a = editor.addNode({ type: 'rect', parentId: frame, x: 0, y: 0, w: 40, h: 40 });
    const b = editor.addNode({ type: 'rect', parentId: frame, x: 80, y: 0, w: 40, h: 40 });

    editor.select(a);
    editor.select(b, true);
    expect(getState().selectedIds).toEqual([a, b]);
    expect(getState().selectedId).toBe(a);

    editor.select(a, true);
    expect(getState().selectedIds).toEqual([b]);
    expect(getState().selectedId).toBe(b);

    editor.selectMany([a, b]);
    editor.clearSelection();
    expect(getState().selectedIds).toEqual([]);
    expect(getState().selectedId).toBeNull();
  });

  it('多选拖动只产生一条撤销记录', () => {
    const frame = getState().doc.nodes[rootId()].children[0];
    const a = editor.addNode({ type: 'rect', parentId: frame, x: 0, y: 0, w: 40, h: 40 });
    const b = editor.addNode({ type: 'rect', parentId: frame, x: 80, y: 0, w: 40, h: 40 });
    editor.selectMany([a, b]);
    const beforeCount = getState().past.length;

    editor.beginTransaction([a, b]);
    editor.updateSilent(a, { x: 10, y: 20 });
    editor.updateSilent(b, { x: 90, y: 20 });
    editor.endTransaction();
    expect(getState().past.length).toBe(beforeCount + 1);

    editor.undo();
    expect(getState().doc.nodes[a].x).toBe(0);
    expect(getState().doc.nodes[a].y).toBe(0);
    expect(getState().doc.nodes[b].x).toBe(80);
    expect(getState().doc.nodes[b].y).toBe(0);
  });

  it('对齐与等间距可单步撤销', () => {
    const frame = getState().doc.nodes[rootId()].children[0];
    const a = editor.addNode({ type: 'rect', parentId: frame, x: 0, y: 0, w: 100, h: 50 });
    const b = editor.addNode({ type: 'rect', parentId: frame, x: 200, y: 100, w: 60, h: 80 });
    const c = editor.addNode({ type: 'rect', parentId: frame, x: 500, y: 200, w: 20, h: 20 });
    editor.selectMany([a, b, c]);

    editor.alignSelection('left');
    expect(getState().doc.nodes[a].x).toBe(0);
    expect(getState().doc.nodes[b].x).toBe(0);
    expect(getState().doc.nodes[c].x).toBe(0);
    editor.undo();
    expect(getState().doc.nodes[b].x).toBe(200);
    expect(getState().doc.nodes[c].x).toBe(500);

    editor.distributeSelection('horizontal');
    expect(getState().doc.nodes[b].x).toBe(270);
    editor.undo();
    expect(getState().doc.nodes[b].x).toBe(200);
  });

  it('多选共同属性整批写入并一步撤销', () => {
    const frame = getState().doc.nodes[rootId()].children[0];
    const a = editor.addNode({ type: 'rect', parentId: frame, x: 0, y: 0, w: 40, h: 30 });
    const b = editor.addNode({ type: 'rect', parentId: frame, x: 80, y: 10, w: 60, h: 50 });
    const before = getState().past.length;

    expect(editor.patchSelection([a, b], { opacity: 0.4, cornerRadius: 8 })).toBe(2);
    expect(getState().doc.nodes[a].opacity).toBe(0.4);
    expect(getState().doc.nodes[b].opacity).toBe(0.4);
    expect(getState().doc.nodes[a].cornerRadius).toBe(8);
    expect(getState().doc.nodes[b].cornerRadius).toBe(8);
    expect(getState().past.length).toBe(before + 1);

    expect(editor.patchSelection([a, b], (node) => ({ x: node.x + 12 }))).toBe(2);
    expect(getState().doc.nodes[a].x).toBe(12);
    expect(getState().doc.nodes[b].x).toBe(92);

    editor.undo();
    expect(getState().doc.nodes[a].x).toBe(0);
    expect(getState().doc.nodes[b].x).toBe(80);
    editor.undo();
    expect(getState().doc.nodes[a].opacity).toBe(1);
    expect(getState().doc.nodes[a].cornerRadius).toBe(0);
  });

  it('成组、解组可撤销重做并保持坐标', () => {
    const frame = getState().doc.nodes[rootId()].children[0];
    const a = editor.addNode({ type: 'rect', parentId: frame, x: 10, y: 20, w: 40, h: 40 });
    const b = editor.addNode({ type: 'rect', parentId: frame, x: 100, y: 20, w: 40, h: 40 });
    editor.selectMany([a, b]);

    editor.groupSelected();
    const groupId = getState().selectedId as string;
    const group = getState().doc.nodes[groupId];
    expect(group.type).toBe('group');
    expect(group.parentId).toBe(frame);
    expect(getState().doc.nodes[a].parentId).toBe(groupId);
    expect(getState().doc.nodes[b].parentId).toBe(groupId);

    editor.undo();
    expect(getState().doc.nodes[groupId]).toBeUndefined();
    expect(getState().doc.nodes[a].parentId).toBe(frame);
    expect(getState().doc.nodes[a].x).toBe(10);

    editor.redo();
    expect(getState().doc.nodes[groupId]).toBeTruthy();

    editor.ungroupSelected();
    expect(getState().doc.nodes[groupId]).toBeUndefined();
    expect(getState().doc.nodes[a].parentId).toBe(frame);
    expect(getState().doc.nodes[a].x).toBe(10);
    expect(getState().selectedIds).toEqual([a, b]);

    editor.undo();
    expect(getState().doc.nodes[groupId]).toBeTruthy();
    expect(getState().doc.nodes[a].parentId).toBe(groupId);
    expect(getState().selectedId).toBe(groupId);
  });

  it('手动参考线添加、移动、删除并逐步撤销', () => {
    editor.addGuide('x', 100);
    expect(getState().doc.pages[0].guides).toEqual([{ axis: 'x', position: 100 }]);
    const pastAfterAdd = getState().past.length;

    editor.addGuide('x', 100.4);
    expect(getState().past.length).toBe(pastAfterAdd);

    editor.moveGuide(0, 140.2);
    expect(getState().doc.pages[0].guides).toEqual([{ axis: 'x', position: 140 }]);
    editor.removeGuide(0);
    expect(getState().doc.pages[0].guides).toEqual([]);

    editor.undo();
    expect(getState().doc.pages[0].guides).toEqual([{ axis: 'x', position: 140 }]);
    editor.undo();
    expect(getState().doc.pages[0].guides).toEqual([{ axis: 'x', position: 100 }]);
    editor.undo();
    expect(getState().doc.pages[0].guides).toEqual([]);
  });

  it('单条参考线可单独配色，也能恢复跟随全局并一步撤销', () => {
    editor.addGuide('x', 100);
    editor.addGuide('y', 200);
    editor.setGuideLineColor(0, '#0D99FF');
    expect(getState().doc.pages[0].guides?.[0]).toEqual({ axis: 'x', position: 100, color: '#0D99FF' });
    expect(getState().doc.pages[0].guides?.[1]).toEqual({ axis: 'y', position: 200 });

    editor.setGuideLineColor(0, 'not-a-color');
    expect(getState().doc.pages[0].guides?.[0]?.color).toBe('#0D99FF');

    editor.setGuideLineColor(0, null);
    expect(getState().doc.pages[0].guides?.[0]).toEqual({ axis: 'x', position: 100 });

    editor.undo();
    expect(getState().doc.pages[0].guides?.[0]).toEqual({ axis: 'x', position: 100, color: '#0D99FF' });
  });

  it('批量删除一次撤销即可全部恢复', () => {
    const frame = getState().doc.nodes[rootId()].children[0];
    const a = editor.addNode({ type: 'rect', parentId: frame, x: 0, y: 0, w: 40, h: 40 });
    const b = editor.addNode({ type: 'rect', parentId: frame, x: 80, y: 0, w: 40, h: 40 });
    editor.selectMany([a, b]);
    editor.deleteSelected();
    expect(getState().doc.nodes[a]).toBeUndefined();
    expect(getState().doc.nodes[b]).toBeUndefined();

    editor.undo();
    expect(getState().doc.nodes[a]).toBeTruthy();
    expect(getState().doc.nodes[b]).toBeTruthy();
  });

  it('新建页面会切页、清空选区并进入撤销历史', () => {
    const firstPage = getState().pageId;
    const page2 = editor.addPage();
    const afterAdd = getState();
    expect(afterAdd.pageId).toBe(page2);
    expect(afterAdd.doc.pages).toHaveLength(2);
    expect(afterAdd.selectedIds).toEqual([]);
    const root2 = afterAdd.doc.nodes[afterAdd.doc.pages[1].rootId];
    expect(root2.type).toBe('page');
    expect(root2.children).toEqual([]);

    editor.undo();
    expect(getState().pageId).toBe(firstPage);
    expect(getState().doc.pages).toHaveLength(1);

    editor.redo();
    expect(getState().pageId).toBe(page2);
    expect(getState().doc.pages).toHaveLength(2);
  });

  it('页面改名同步根节点名，可撤销重做', () => {
    const pageId = getState().pageId;
    expect(editor.renamePage(pageId, '封面')).toBe(true);
    expect(getState().doc.pages[0].name).toBe('封面');
    expect(getState().doc.nodes[getState().doc.pages[0].rootId].name).toBe('封面');
    expect(editor.renamePage(pageId, '封面')).toBe(false);

    editor.undo();
    expect(getState().doc.pages[0].name).toBe('页面 1');
    editor.redo();
    expect(getState().doc.pages[0].name).toBe('封面');
  });

  it('复制页面会切到副本，复制整棵页面树并可撤销', () => {
    const page2 = editor.addPage();
    const root2 = getState().doc.nodes[getState().doc.pages[1].rootId];
    const frame2 = editor.addNode({ type: 'frame', parentId: root2.id, x: 0, y: 0, w: 300, h: 200 });
    editor.select(frame2);
    const clonePage = editor.duplicatePage(page2);
    expect(clonePage).not.toBeNull();
    if (!clonePage) return;

    const afterClone = getState();
    expect(afterClone.pageId).toBe(clonePage);
    expect(afterClone.doc.pages).toHaveLength(3);
    expect(afterClone.doc.pages[2].rootId).not.toBe(root2.id);
    const cloneRoot = afterClone.doc.nodes[afterClone.doc.pages[2].rootId];
    expect(cloneRoot.children).toHaveLength(1);
    expect(afterClone.doc.nodes[cloneRoot.children[0]].type).toBe('frame');
    expect(afterClone.selectedIds).toEqual([]);

    editor.undo();
    expect(getState().pageId).toBe(page2);
    expect(getState().doc.pages).toHaveLength(2);
    editor.redo();
    expect(getState().pageId).toBe(clonePage);
    expect(getState().doc.pages).toHaveLength(3);
  });

  it('删除当前页会切到相邻页、清空选区，撤销可恢复页面与选区', () => {
    const page1 = getState().pageId;
    const page2 = editor.addPage();
    const root2 = getState().doc.nodes[getState().doc.pages[1].rootId];
    const frame2 = editor.addNode({ type: 'frame', parentId: root2.id, x: 0, y: 0, w: 300, h: 200 });
    editor.select(frame2);

    expect(editor.deletePage(page2)).toBe(true);
    expect(getState().pageId).toBe(page1);
    expect(getState().selectedIds).toEqual([]);
    expect(getState().doc.pages).toHaveLength(1);

    editor.undo();
    expect(getState().pageId).toBe(page2);
    expect(getState().doc.pages).toHaveLength(2);
    expect(getState().doc.nodes[frame2]).toBeTruthy();
    expect(getState().selectedIds).toEqual([frame2]);

    expect(editor.deletePage(getState().pageId)).toBe(true);
    expect(editor.deletePage(getState().pageId)).toBe(false);
  });

  it('拖动页面排序可撤销重做，当前页不因排序改变', () => {
    editor.addPage();
    const page3 = editor.addPage();
    expect(editor.movePage(page3, 0)).toBe(true);
    expect(getState().doc.pages.map((page) => page.name)).toEqual(['页面 3', '页面 1', '页面 2']);
    expect(getState().pageId).toBe(page3);

    editor.undo();
    expect(getState().doc.pages.map((page) => page.name)).toEqual(['页面 1', '页面 2', '页面 3']);
    expect(getState().pageId).toBe(page3);
    editor.redo();
    expect(getState().doc.pages.map((page) => page.name)).toEqual(['页面 3', '页面 1', '页面 2']);
    expect(editor.movePage(page3, 0)).toBe(false);
  });

  it('钢笔闭合路径落盘为钢笔节点，锚点保留且可撤销', () => {
    const id = editor.addNode({
      type: 'path',
      parentId: rootId(),
      x: 40,
      y: 50,
      w: 120,
      h: 90,
      pathData: 'M 0 0 L 120 0 L 60 90 L 0 0 Z',
      pathW: 120,
      pathH: 90,
      pathAnchors: [
        { x: 0, y: 0, inX: 0, inY: 0, outX: 0, outY: 0 },
        { x: 120, y: 0, inX: 120, inY: 0, outX: 120, outY: 0 },
        { x: 60, y: 90, inX: 60, inY: 90, outX: 60, outY: 90 },
      ],
      pathClosed: true,
      fill: '#D9D9D9',
      strokes: [],
    });
    const node = getState().doc.nodes[id];
    expect(node.name).toBe('钢笔 1');
    expect(node.pathAnchors).toHaveLength(3);
    expect(node.pathAnchors?.[1]).toEqual({ x: 120, y: 0, inX: 120, inY: 0, outX: 120, outY: 0 });
    expect(node.pathClosed).toBe(true);
    expect(node.fills).toEqual([{ type: 'solid', color: '#D9D9D9', opacity: 1 }]);
    expect(node.strokes).toEqual([]);

    editor.undo();
    expect(getState().doc.nodes[id]).toBeUndefined();
  });

  it('钢笔锚点编辑重算包围盒与路径，并可单步撤销', () => {
    const id = editor.addNode({
      type: 'path',
      parentId: rootId(),
      x: 40,
      y: 50,
      w: 120,
      h: 90,
      pathData: 'M 0 0 L 120 0 L 60 90 L 0 0 Z',
      pathW: 120,
      pathH: 90,
      pathAnchors: [
        { x: 0, y: 0, inX: 0, inY: 0, outX: 0, outY: 0 },
        { x: 120, y: 0, inX: 120, inY: 0, outX: 120, outY: 0 },
        { x: 60, y: 90, inX: 60, inY: 90, outX: 60, outY: 90 },
      ],
      pathClosed: true,
      fill: '#D9D9D9',
      strokes: [],
    });
    const changed = editor.setPathAnchors(
      id,
      [
        { x: 40, y: 50 },
        { x: 100, y: 50 },
        { x: 100, y: 140 },
        { x: 40, y: 140 },
      ],
      true,
    );
    expect(changed).toBe(true);
    const node = getState().doc.nodes[id];
    expect(node.pathAnchors).toHaveLength(4);
    expect(node.pathClosed).toBe(true);
    expect(node.x).toBe(40);
    expect(node.y).toBe(50);
    expect(node.w).toBe(60);
    expect(node.h).toBe(90);

    editor.undo();
    expect(getState().doc.nodes[id].pathAnchors).toHaveLength(3);
    expect(getState().doc.nodes[id].w).toBe(120);

    editor.beginTransaction(id);
    editor.setPathAnchors(
      id,
      [
        { x: 40, y: 50 },
        { x: 100, y: 50 },
        { x: 100, y: 140 },
        { x: 40, y: 140 },
      ],
      true,
      true,
    );
    editor.setPathAnchors(
      id,
      [
        { x: 40, y: 50 },
        { x: 110, y: 40 },
        { x: 120, y: 90 },
        { x: 110, y: 140 },
        { x: 40, y: 140 },
      ],
      true,
      true,
    );
    editor.endTransaction();
    expect(getState().doc.nodes[id].pathAnchors).toHaveLength(5);
    editor.undo();
    expect(getState().doc.nodes[id].pathAnchors).toHaveLength(3);
  });

  it('钢笔节点可追加第二条轮廓，更新首条轮廓时保留分支', () => {
    const id = editor.addNode({
      type: 'path',
      parentId: rootId(),
      x: 40,
      y: 50,
      w: 120,
      h: 90,
      pathData: 'M 0 0 L 120 0 L 60 90 L 0 0 Z',
      pathW: 120,
      pathH: 90,
      pathAnchors: [
        { x: 0, y: 0, inX: 0, inY: 0, outX: 0, outY: 0 },
        { x: 120, y: 0, inX: 120, inY: 0, outX: 120, outY: 0 },
        { x: 60, y: 90, inX: 60, inY: 90, outX: 60, outY: 90 },
      ],
      pathClosed: true,
      fill: '#D9D9D9',
      strokes: [],
    });
    const changed = editor.setPathContours(id, [
      {
        closed: true,
        anchors: [
          { x: 40, y: 50 },
          { x: 160, y: 50 },
          { x: 100, y: 140 },
        ],
      },
      {
        closed: false,
        anchors: [
          { x: 220, y: 180 },
          { x: 300, y: 250 },
        ],
      },
    ]);
    expect(changed).toBe(true);
    const node = getState().doc.nodes[id];
    expect(node.pathContours).toHaveLength(2);
    expect(node.pathContours?.[1].closed).toBe(false);
    expect(node.pathAnchors).toHaveLength(3);
    expect(node.x).toBe(40);
    expect(node.y).toBe(50);
    expect(node.w).toBe(260);
    expect(node.h).toBe(200);
    expect(node.pathData?.match(/M /g)).toHaveLength(2);

    editor.setPathAnchors(
      id,
      [
        { x: 40, y: 60 },
        { x: 180, y: 60 },
        { x: 100, y: 160 },
      ],
      true,
    );
    const updated = getState().doc.nodes[id];
    expect(updated.pathContours).toHaveLength(2);
    expect(updated.pathContours?.[1].anchors).toHaveLength(2);
    expect(updated.pathAnchors?.[0].y).toBe(0);
    expect(updated.y).toBe(60);

    editor.undo();
    expect(getState().doc.nodes[id].y).toBe(50);
    editor.undo();
    expect(getState().doc.nodes[id].pathContours).toBeUndefined();
  });

  it('每一页记住自己的缩放与平移，切页后再切回仍恢复', () => {
    editor.setCanvasSize(1000, 800);
    const page1 = getState().pageId;
    editor.setViewport({ x: 12, y: 34, scale: 2 });
    const page2 = editor.addPage();
    editor.setViewport({ x: 56, y: 78, scale: 1.5 });

    editor.setPage(page1);
    expect(getState().viewport).toEqual({ x: 12, y: 34, scale: 2 });
    editor.setPage(page2);
    expect(getState().viewport).toEqual({ x: 56, y: 78, scale: 1.5 });
  });

  it('约束在画板缩放时重排子节点，并一步撤销', () => {
    const frameId = getState().doc.nodes[rootId()].children[0];
    const child = editor.addNode({ type: 'rect', parentId: frameId, x: 100, y: 80, w: 400, h: 300 });
    editor.applyPatch(child, { constraints: { horizontal: 'leftRight', vertical: 'topBottom' } });
    editor.applyPatch(frameId, { w: 1940, h: 1100 });

    expect(getState().doc.nodes[child]).toMatchObject({ x: 100, y: 80, w: 900, h: 500 });
    editor.undo();
    expect(getState().doc.nodes[child]).toMatchObject({ x: 100, y: 80, w: 400, h: 300 });
    expect(getState().doc.nodes[frameId].w).toBe(1440);
  });

  it('画布拖拽事务把约束子节点一起纳入撤销', () => {
    const frameId = getState().doc.nodes[rootId()].children[0];
    const child = editor.addNode({ type: 'rect', parentId: frameId, x: 100, y: 80, w: 400, h: 300 });
    editor.applyPatch(child, { constraints: { horizontal: 'scale', vertical: 'top' } });
    editor.beginTransaction(frameId);
    editor.updateSilent(frameId, { w: 2880, h: 900 });
    editor.endTransaction();

    expect(getState().doc.nodes[child]).toMatchObject({ x: 200, w: 800, h: 300 });
    editor.undo();
    expect(getState().doc.nodes[child]).toMatchObject({ x: 100, w: 400, h: 300 });
    expect(getState().doc.nodes[frameId].w).toBe(1440);
  });

  it('命名样式可创建、套用、同步到全部绑定图层并撤销', () => {
    const frameId = getState().doc.nodes[rootId()].children[0];
    const source = editor.addNode({ type: 'rect', parentId: frameId, x: 0, y: 0, w: 100, h: 100 });
    editor.applyPatch(source, {
      fills: [
        { type: 'solid', color: '#FF0000', opacity: 0.4 },
        { type: 'solid', color: '#0000FF', opacity: 1 },
      ],
    });
    const styleId = editor.createStyle('fill', source);
    expect(styleId).toBeTruthy();
    expect(getState().doc.styles?.[styleId!].kind).toBe('fill');
    expect(getState().doc.nodes[source].styleRefs?.fill).toBe(styleId);

    const target = editor.addNode({ type: 'rect', parentId: frameId, x: 120, y: 0, w: 100, h: 100 });
    expect(editor.applyStyle(styleId!, target)).toBe(true);
    expect(getState().doc.nodes[target].fills).toHaveLength(2);
    expect(getState().doc.nodes[target].styleRefs?.fill).toBe(styleId);

    editor.applyPatch(source, { fills: [{ type: 'solid', color: '#00FF00', opacity: 1 }] });
    expect(getState().doc.nodes[source].styleRefs?.fill).toBeUndefined();
    expect(getState().doc.nodes[target].styleRefs?.fill).toBe(styleId);
    expect(editor.updateStyle(styleId!, source)).toBe(true);
    expect(getState().doc.nodes[source].fills[0].color).toBe('#00FF00');
    expect(getState().doc.nodes[target].fills[0].color).toBe('#00FF00');

    editor.undo();
    expect(getState().doc.nodes[target].fills[0].color).toBe('#FF0000');
    editor.undo();
    expect(getState().doc.nodes[source].fills[0].color).toBe('#FF0000');
    expect(getState().doc.nodes[source].styleRefs?.fill).toBe(styleId);
  });

  it('命名样式可重命名，引用关系不变且可撤销', () => {
    const frameId = getState().doc.nodes[rootId()].children[0];
    const source = editor.addNode({ type: 'rect', parentId: frameId, x: 0, y: 0, w: 100, h: 100 });
    const styleId = editor.createStyle('fill', source);
    expect(styleId).toBeTruthy();
    const before = getState().doc.styles?.[styleId!].name;
    expect(editor.renameStyle(styleId!, '  品牌主色  ')).toBe(true);
    expect(getState().doc.styles?.[styleId!].name).toBe('品牌主色');
    expect(getState().doc.nodes[source].styleRefs?.fill).toBe(styleId);
    expect(editor.renameStyle(styleId!, '   ')).toBe(false);
    editor.undo();
    expect(getState().doc.styles?.[styleId!].name).toBe(before);
  });

  it('样式排序只改展示顺序且可撤销', () => {
    const frameId = getState().doc.nodes[rootId()].children[0];
    const ids: string[] = [];
    for (let index = 0; index < 3; index += 1) {
      const nodeId = editor.addNode({ type: 'rect', parentId: frameId, x: index * 120, y: 0, w: 100, h: 100 });
      const id = editor.createStyle('fill', nodeId);
      if (id) ids.push(id);
    }
    expect(ids).toHaveLength(3);
    expect(getState().doc.styleOrder).toEqual(ids);
    expect(editor.moveStyle(ids[1], -1)).toBe(true);
    expect(getState().doc.styleOrder).toEqual([ids[1], ids[0], ids[2]]);
    expect(editor.moveStyle(ids[1], -1)).toBe(false);
    editor.undo();
    expect(getState().doc.styleOrder).toEqual(ids);
  });

  it('从样式库导入换新 id、同名加副本且可撤销', () => {
    const frameId = getState().doc.nodes[rootId()].children[0];
    const nodeId = editor.addNode({ type: 'rect', parentId: frameId, x: 0, y: 0, w: 100, h: 100 });
    const localId = editor.createStyle('fill', nodeId);
    const local = getState().doc.styles?.[localId!];
    expect(local).toBeTruthy();
    const importedId = editor.importStyle(local!);
    expect(importedId).not.toBe(localId);
    const imported = getState().doc.styles?.[importedId];
    expect(imported?.name).toBe(`${local!.name} 副本`);
    expect(getState().doc.styleOrder?.at(-1)).toBe(importedId);
    expect(getState().doc.nodes[nodeId].styleRefs?.fill).toBe(localId);
    editor.undo();
    expect(getState().doc.styles?.[importedId]).toBeUndefined();
  });

  it('批量导入本机样式同名加副本，整批一步撤销', () => {
    const frameId = getState().doc.nodes[rootId()].children[0];
    const nodeId = editor.addNode({ type: 'rect', parentId: frameId, x: 0, y: 0, w: 100, h: 100 });
    const localId = editor.createStyle('fill', nodeId);
    const local = getState().doc.styles?.[localId!];
    expect(local).toBeTruthy();
    const ids = editor.importStyles([local!, { ...local!, name: '第二个样式' }]);
    expect(ids).toHaveLength(2);
    expect(getState().doc.styles?.[ids[0]].name).toBe(`${local!.name} 副本`);
    expect(getState().doc.styles?.[ids[1]].name).toBe('第二个样式');
    expect(getState().doc.styleOrder?.slice(-2)).toEqual(ids);
    editor.undo();
    expect(getState().doc.styles?.[ids[0]]).toBeUndefined();
    expect(getState().doc.styles?.[ids[1]]).toBeUndefined();
  });

  it('loadDoc 恢复上次当前页与页级视口，非法页回退第一页', () => {
    editor.setCanvasSize(1000, 800);
    const page1 = getState().pageId;
    editor.setViewport({ x: 12, y: 34, scale: 2 });
    const page2 = editor.addPage();
    editor.setViewport({ x: 56, y: 78, scale: 1.5 });
    const doc = getState().doc;

    editor.loadDoc(doc, 'project-ui', {
      pageId: page2,
      viewports: {
        [page1]: { x: 12, y: 34, scale: 2 },
        [page2]: { x: 56, y: 78, scale: 1.5 },
      },
    });
    expect(getState().pageId).toBe(page2);
    expect(getState().viewport).toEqual({ x: 56, y: 78, scale: 1.5 });
    expect(getState().needsFit).toBe(false);

    editor.setPage(page1);
    expect(getState().viewport).toEqual({ x: 12, y: 34, scale: 2 });

    editor.loadDoc(doc, 'project-ui', { pageId: '不存在', viewports: {} });
    expect(getState().pageId).toBe(page1);
    expect(getState().selectedIds).toEqual([]);
    expect(getState().needsFit).toBe(false);
  });

  it('删除页后切到相邻页恢复它的视口，撤销删除也恢复被删页视口', () => {
    editor.setCanvasSize(1000, 800);
    editor.setViewport({ x: 11, y: 22, scale: 1.25 });
    const page2 = editor.addPage();
    editor.setViewport({ x: 33, y: 44, scale: 2.5 });

    expect(editor.deletePage(page2)).toBe(true);
    expect(getState().viewport).toEqual({ x: 11, y: 22, scale: 1.25 });
    editor.undo();
    expect(getState().pageId).toBe(page2);
    expect(getState().viewport).toEqual({ x: 33, y: 44, scale: 2.5 });
  });

  it('Shift+G 切换布局网格显隐，并一步撤销', () => {
    const frame = editor.addNode({ type: 'frame', parentId: rootId(), x: 40, y: 40, w: 400, h: 300 });
    editor.applyPatch(frame, {
      layoutGrids: [{
        id: 'grid-1', type: 'columns', visible: true, color: '#F24E1E',
        opacity: 0.2, count: 4, gutter: 16, margin: 24, sectionSize: 8,
      }],
    });
    editor.select(frame);
    editor.toggleLayoutGrids();
    expect(getState().doc.nodes[frame].layoutGrids?.[0]?.visible).toBe(false);
    editor.undo();
    expect(getState().doc.nodes[frame].layoutGrids?.[0]?.visible).toBe(true);
  });

  it('Shift+A 给选中画板开启自动布局，Shift+Alt+A 移除并可撤销', () => {
    const frame = editor.addNode({ type: 'frame', parentId: rootId(), x: 40, y: 40, w: 320, h: 200 });
    editor.addNode({ type: 'rect', parentId: frame, x: 10, y: 10, w: 80, h: 40 });
    editor.addNode({ type: 'rect', parentId: frame, x: 120, y: 10, w: 80, h: 40 });
    editor.select(frame);
    editor.addAutoLayoutSelected();
    expect(getState().doc.nodes[frame].layout?.mode).toBe('horizontal');
    editor.removeAutoLayoutSelected();
    expect(getState().doc.nodes[frame].layout).toBeUndefined();
    editor.undo();
    expect(getState().doc.nodes[frame].layout?.mode).toBe('horizontal');
  });

  it('主组件暴露布尔/文本属性后，实例可独立切换并一步撤销', () => {
    const master = editor.addNode({ type: 'frame', parentId: rootId(), x: 40, y: 40, w: 180, h: 56 });
    const icon = editor.addNode({ type: 'rect', parentId: master, x: 12, y: 12, w: 24, h: 24 });
    const label = editor.addNode({ type: 'text', parentId: master, x: 44, y: 16, w: 100, h: 24 });
    editor.applyPatch(label, { text: '保存' });
    editor.select(master);
    editor.createComponent();
    editor.select(icon);
    editor.addComponentProperty(icon, 'boolean');
    editor.select(label);
    editor.addComponentProperty(label, 'text');
    const properties = getState().doc.nodes[master].componentProperties ?? [];
    expect(properties).toHaveLength(2);
    const booleanProperty = properties.find((property) => property.type === 'boolean')!;
    const textProperty = properties.find((property) => property.type === 'text')!;

    editor.select(master);
    editor.createComponentInstance();
    const instance = getState().selectedId!;
    const instanceIcon = getState().doc.nodes[instance].children[0];
    const instanceLabel = getState().doc.nodes[instance].children[1];
    expect(instanceIcon).toBeTruthy();
    expect(instanceLabel).toBeTruthy();

    editor.setInstanceProperty(instance, booleanProperty.id, false);
    expect(getState().doc.nodes[instanceIcon].visible).toBe(false);
    expect(getState().doc.nodes[icon].visible).toBe(true);

    editor.setInstanceProperty(instance, textProperty.id, '已保存');
    expect(getState().doc.nodes[instanceLabel].text).toBe('已保存');
    expect(getState().doc.nodes[label].text).toBe('保存');

    editor.undo();
    expect(getState().doc.nodes[instanceLabel].text).toBe('保存');
    editor.undo();
    expect(getState().doc.nodes[instanceIcon].visible).toBe(true);
  });

  it('数值组件属性驱动实例字段，并可换绑圆角', () => {
    const master = editor.addNode({ type: 'frame', parentId: rootId(), x: 40, y: 40, w: 180, h: 56 });
    const shape = editor.addNode({ type: 'rect', parentId: master, x: 12, y: 12, w: 40, h: 40 });
    editor.select(master);
    editor.createComponent();
    editor.select(shape);
    editor.addComponentProperty(shape, 'numeric');
    const property = getState().doc.nodes[master].componentProperties?.find((item) => item.type === 'numeric');
    expect(property?.numericField).toBe('opacity');
    expect(property?.defaultValue).toBe(1);

    editor.select(master);
    editor.createComponentInstance();
    const instance = getState().selectedId!;
    const instanceShape = getState().doc.nodes[instance].children[0];
    editor.setInstanceProperty(instance, property!.id, 0.35);
    expect(getState().doc.nodes[instanceShape].opacity).toBe(0.35);
    expect(getState().doc.nodes[shape].opacity).toBe(1);
    editor.undo();
    expect(getState().doc.nodes[instanceShape].opacity).toBe(1);

    editor.setComponentPropertyNumericField(master, property!.id, 'cornerRadius');
    editor.setInstanceProperty(instance, property!.id, 18);
    const cornerShape = getState().doc.nodes[getState().doc.nodes[instance].children[0]];
    expect(cornerShape.cornerRadius).toBe(18);
    expect(getState().doc.nodes[shape].cornerRadius).toBe(0);
  });
});

describe('翻移图层选择', () => {
  beforeEach(() => {
    editor.newDoc('层级选择');
  });

  it('Enter 进入容器时选最上层可见子层，Shift+Enter 回到父层', () => {
    const frameId = editor.addNode({ type: 'frame', parentId: rootId(), x: 0, y: 0, w: 300, h: 200, name: '卡片' });
    const first = editor.addNode({ type: 'rect', parentId: frameId, x: 10, y: 10, w: 80, h: 40, name: '底层' });
    const second = editor.addNode({ type: 'rect', parentId: frameId, x: 20, y: 60, w: 80, h: 40, name: '上层' });
    editor.select(frameId);
    expect(editor.selectChildLayer()).toBe(true);
    expect(getState().selectedIds).toEqual([second]);
    expect(editor.selectParentLayer()).toBe(true);
    expect(getState().selectedIds).toEqual([frameId]);
    expect(first).not.toBe(second);
  });

  it('叶子层没有子层时 Enter 不改变选择', () => {
    const rect = editor.addNode({ type: 'rect', parentId: rootId(), x: 0, y: 0, w: 60, h: 60, name: '方块' });
    editor.select(rect);
    expect(editor.selectChildLayer()).toBe(false);
    expect(getState().selectedIds).toEqual([rect]);
  });
});

describe('翻转图层', () => {
  beforeEach(() => {
    editor.newDoc('翻转测试');
  });

  it('水平翻转切换自身标记，再翻一次复原', () => {
    const id = editor.addNode({ type: 'rect', parentId: rootId(), x: 10, y: 10, w: 80, h: 60 });
    editor.select(id);
    expect(editor.flipSelected('x')).toBe(true);
    expect(getState().doc.nodes[id].flipX).toBe(true);
    expect(getState().doc.nodes[id].flipY).toBeUndefined();
    editor.flipSelected('x');
    expect(getState().doc.nodes[id].flipX).toBeFalsy();
  });

  it('多选一起垂直翻转，并可一步撤销', () => {
    const a = editor.addNode({ type: 'rect', parentId: rootId(), x: 10, y: 10, w: 40, h: 40 });
    const b = editor.addNode({ type: 'rect', parentId: rootId(), x: 60, y: 10, w: 40, h: 40 });
    editor.selectMany([a, b]);
    editor.flipSelected('y');
    expect(getState().doc.nodes[a].flipY).toBe(true);
    expect(getState().doc.nodes[b].flipY).toBe(true);
    editor.undo();
    expect(getState().doc.nodes[a].flipY).toBeFalsy();
    expect(getState().doc.nodes[b].flipY).toBeFalsy();
  });

  it('吸管取色改已有纯色填充，并保留渐变里的其它层', () => {
    const a = editor.addNode({ type: 'rect', parentId: rootId(), x: 10, y: 10, w: 80, h: 40, fill: '#8E8E8E' });
    editor.select(a);
    editor.applySampledColor('#27AE60');
    expect(getState().doc.nodes[a].fills![0]).toMatchObject({ type: 'solid', color: '#27AE60' });
    editor.undo();
    expect(getState().doc.nodes[a].fills![0]).toMatchObject({ type: 'solid', color: '#8E8E8E' });
  });

  it('吸管取色遇到只有描边的图层改描边，非法色值不动', () => {
    const a = editor.addNode({
      type: 'rect',
      parentId: rootId(),
      x: 10,
      y: 10,
      w: 80,
      h: 40,
    });
    editor.applyPatch(a, {
      fills: [],
      strokes: [{ color: '#221C00', opacity: 1, width: 2, dash: [], cap: 'butt', join: 'miter' }],
    });
    editor.select(a);
    editor.applySampledColor('#not-a-color');
    expect(getState().doc.nodes[a].strokes![0].color).toBe('#221C00');
    editor.applySampledColor('#F2B705');
    expect(getState().doc.nodes[a].strokes![0].color).toBe('#F2B705');
  });

  it('标注写入工程并可一步撤销', () => {
    const a = editor.addNode({
      type: 'rect',
      parentId: rootId(),
      x: 10,
      y: 10,
      w: 80,
      h: 40,
    });
    expect(editor.setAnnotation(a, '  按钮 hover 切深色  ')).toBe(true);
    expect(getState().doc.nodes[a].annotation).toBe('按钮 hover 切深色');
    editor.undo();
    expect(getState().doc.nodes[a].annotation).toBeUndefined();
  });
});


describe('本地评论', () => {
  beforeEach(() => {
    editor.newDoc('评论工程');
  });

  it('新增、回复、解决并随工程通过校验', () => {
    const pageId = getState().doc.pages[0].id;
    const nodeId = editor.addNode({ type: 'rect', parentId: rootId(), x: 20, y: 20, w: 100, h: 60 });
    const id = editor.addComment(pageId, 72.5, 48.25, '  这里的圆角再小一点  ', nodeId);
    expect(id).toBeTruthy();
    const thread = getState().doc.comments?.find((item) => item.id === id);
    expect(thread?.body).toBe('这里的圆角再小一点');
    expect(thread?.nodeId).toBe(nodeId);
    expect(thread?.x).toBe(72.5);
    expect(thread?.author).toBe('小方');

    expect(editor.replyComment(id as string, '收到，改成 8')).toBeTruthy();
    expect(editor.replyComment('missing', '无效')).toBeNull();
    expect(getState().doc.comments?.[0].replies[0].body).toBe('收到，改成 8');

    editor.setCommentResolved(id as string, true);
    expect(getState().doc.comments?.[0].resolved).toBe(true);
    expect(validateDoc(JSON.parse(JSON.stringify(getState().doc))).ok).toBe(true);

    editor.deleteComment(id as string);
    expect(getState().doc.comments).toHaveLength(0);
    expect(editor.addComment(pageId, 0, 0, '   ')).toBeNull();
  });

  it('损坏的评论结构会被场景校验拒绝', () => {
    const pageId = getState().doc.pages[0].id;
    const id = editor.addComment(pageId, 10, 20, '正常评论');
    expect(id).toBeTruthy();
    const broken = JSON.parse(JSON.stringify(getState().doc));
    broken.comments[0].replies = 'not-an-array';
    expect(validateDoc(broken).ok).toBe(false);
    const badBody = JSON.parse(JSON.stringify(getState().doc));
    badBody.comments[0].body = '';
    expect(validateDoc(badBody).ok).toBe(false);
  });
});

describe('文本实时编辑', () => {
  beforeEach(() => {
    editor.newDoc('文本编辑工程');
  });

  it('输入过程中静默更新，失焦后合并为一步撤销', () => {
    const id = editor.addNode({
      type: 'text',
      parentId: rootId(),
      x: 20,
      y: 20,
      w: 220,
      h: 60,
      text: '原文',
    });
    editor.select(id);
    const before = getState().past.length;
    editor.beginTransaction(id);
    editor.updateSilent(id, { text: '原文改一版' });
    editor.updateSilent(id, { text: '原文改一版，再加一句更长的内容。' });
    editor.endTransaction();
    expect(getState().past.length).toBe(before + 1);
    expect(getState().doc.nodes[id].text).toBe('原文改一版，再加一句更长的内容。');
    editor.undo();
    expect(getState().doc.nodes[id].text).toBe('原文');
    editor.redo();
    expect(getState().doc.nodes[id].text).toBe('原文改一版，再加一句更长的内容。');
  });

  it('删除样式与变量都能一步撤销', () => {
    const frameId = getState().doc.nodes[rootId()].children[0];
    const source = editor.addNode({ type: 'rect', parentId: frameId, x: 0, y: 0, w: 80, h: 40 });
    const styleId = editor.createStyle('fill', source);
    expect(styleId).toBeTruthy();
    expect(editor.deleteStyle(styleId!)).toBe(true);
    expect(getState().doc.styles?.[styleId!]).toBeUndefined();
    editor.undo();
    expect(getState().doc.styles?.[styleId!]).toBeTruthy();

    const collectionId = editor.createVariableCollection('主题');
    const variableId = editor.addVariable(collectionId, '主色', 'color');
    expect(variableId).toBeTruthy();
    expect(getState().doc.variables?.[collectionId].variables[variableId!]).toBeTruthy();
    expect(editor.deleteVariable(collectionId, variableId!)).toBe(true);
    expect(getState().doc.variables?.[collectionId].variables[variableId!]).toBeUndefined();
    editor.undo();
    expect(getState().doc.variables?.[collectionId].variables[variableId!]).toBeTruthy();
  });

  it('变量绑定可整组复制到同级层，并且一步撤销', () => {
    const frameId = editor.addNode({ type: 'frame', parentId: rootId(), x: 0, y: 0, w: 320, h: 200 });
    const source = editor.addNode({ type: 'rect', parentId: frameId, x: 0, y: 0, w: 80, h: 40 });
    const sibling = editor.addNode({ type: 'rect', parentId: frameId, x: 100, y: 0, w: 80, h: 40 });
    const other = editor.addNode({ type: 'rect', parentId: frameId, x: 200, y: 0, w: 80, h: 40 });
    const collectionId = editor.createVariableCollection('主题');
    const variableId = editor.addVariable(collectionId, '主色', 'color');
    expect(variableId).toBeTruthy();
    expect(editor.bindVariable('fill', variableId!, source)).toBe(true);

    editor.select(source);
    expect(editor.copyVariableBindingsToSiblings()).toBe(2);
    expect(getState().doc.nodes[sibling].variableBindings?.fill).toBe(variableId);
    expect(getState().doc.nodes[other].variableBindings?.fill).toBe(variableId);

    editor.undo();
    expect(getState().doc.nodes[sibling].variableBindings).toBeUndefined();
    expect(getState().doc.nodes[other].variableBindings).toBeUndefined();
    expect(getState().doc.nodes[source].variableBindings?.fill).toBe(variableId);
  });
});

import { describe, expect, it } from 'vitest';
import { createDoc } from './doc';
import { nearestFrame, prototypeHotspots, prototypeScrollExtent, prototypeScrollLayers, prototypeStart, smartAnimatePairs, stickyTopInParent, topLevelFrames } from './prototype';
import { prototypeConnections, prototypeLinkLabel } from './prototypeLinks';
import { validateDoc } from './schema';
import type { GromaDoc, SceneNode } from './types';

function frame(id: string, name: string, parentId: string, x: number): SceneNode {
  return {
    id,
    type: 'frame',
    name,
    parentId,
    children: [],
    x,
    y: 0,
    w: 400,
    h: 300,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    clipContent: true,
    fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
    cornerRadius: 0,
  };
}

function prototypeDoc(): GromaDoc {
  const doc = createDoc('原型', 900, 600);
  const page = doc.pages[0];
  const root = doc.nodes[page.rootId];
  const staleIds = root.children.slice();
  root.children = ['frame-a', 'frame-b'];
  for (const id of staleIds) delete doc.nodes[id];
  doc.nodes['frame-a'] = frame('frame-a', '首页', root.id, 0);
  doc.nodes['frame-b'] = frame('frame-b', '详情', root.id, 460);
  const button: SceneNode = {
    id: 'button',
    type: 'rect',
    name: '进入详情',
    parentId: 'frame-a',
    children: [],
    x: 40,
    y: 60,
    w: 160,
    h: 52,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    clipContent: false,
    fills: [{ type: 'solid', color: '#2563EB', opacity: 1 }],
    cornerRadius: 12,
    prototype: { targetId: 'frame-b', trigger: 'click' },
  };
  doc.nodes.button = button;
  doc.nodes['frame-a'].children = ['button'];
  return doc;
}

describe('原型一期', () => {
  it('列出页内顶层画板并支持从选区向上找画板', () => {
    const doc = prototypeDoc();
    expect(topLevelFrames(doc, doc.pages[0]).map((node) => node.name)).toEqual(['首页', '详情']);
    expect(nearestFrame(doc, 'button')?.id).toBe('frame-a');
    expect(prototypeStart(doc, doc.pages[0], 'button')?.id).toBe('frame-a');
  });

  it('热区坐标换算到画板本地', () => {
    const doc = prototypeDoc();
    const hotspots = prototypeHotspots(doc, 'frame-a');
    expect(hotspots).toHaveLength(1);
    expect(hotspots[0].targetId).toBe('frame-b');
    expect(hotspots[0].rect).toEqual({ x: 40, y: 60, w: 160, h: 52 });
  });

  it('画板自身的链接铺满整块画板，点空白处也能推进', () => {
    const doc = prototypeDoc();
    doc.nodes['frame-a'].prototype = { targetId: 'frame-b', trigger: 'click', action: 'navigate' };
    const hotspots = prototypeHotspots(doc, 'frame-a');
    expect(hotspots).toHaveLength(2);
    expect(hotspots[0].node.id).toBe('frame-a');
    expect(hotspots[0].targetId).toBe('frame-b');
    expect(hotspots[0].rect).toEqual({ x: 0, y: 0, w: 400, h: 300 });
    expect(hotspots[1].node.id).toBe('button');
  });

  it('页面加载触发也作为画板热区进入演示', () => {
    const doc = prototypeDoc();
    doc.nodes['frame-a'].prototype = { targetId: 'frame-b', trigger: 'page-load' };
    const hotspots = prototypeHotspots(doc, 'frame-a');
    expect(hotspots[0].node.id).toBe('frame-a');
    expect(hotspots[0].node.prototype?.trigger).toBe('page-load');
  });

  it('Smart Animate 按深度、类型和名字配对，家长变化时不重复动子层', () => {
    const doc = prototypeDoc();
    const cardA: SceneNode = {
      id: 'card-a',
      type: 'frame',
      name: '卡片',
      parentId: 'frame-a',
      children: ['label-a'],
      x: 40,
      y: 60,
      w: 160,
      h: 100,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      clipContent: false,
      fills: [],
      cornerRadius: 12,
    };
    const labelA: SceneNode = {
      ...cardA,
      id: 'label-a',
      type: 'text',
      name: '标题',
      parentId: 'card-a',
      children: [],
      x: 12,
      y: 12,
      w: 80,
      h: 24,
      text: '打开',
      fontSize: 16,
    };
    const cardB: SceneNode = {
      ...cardA,
      id: 'card-b',
      parentId: 'frame-b',
      children: ['label-b'],
      x: 100,
      y: 120,
      w: 220,
      h: 80,
      opacity: 0.8,
    };
    const labelB: SceneNode = {
      ...labelA,
      id: 'label-b',
      parentId: 'card-b',
      x: 20,
      y: 16,
      w: 120,
    };
    doc.nodes['card-a'] = cardA;
    doc.nodes['label-a'] = labelA;
    doc.nodes['card-b'] = cardB;
    doc.nodes['label-b'] = labelB;
    doc.nodes['frame-a'].children.push('card-a');
    doc.nodes['frame-b'].children.push('card-b');

    const pairs = smartAnimatePairs(doc, 'frame-a', 'frame-b');
    expect(pairs).toHaveLength(1);
    expect(pairs[0].name).toBe('卡片');
    expect(pairs[0].from).toEqual({ x: 40, y: 60, w: 160, h: 100 });
    expect(pairs[0].to).toEqual({ x: 100, y: 120, w: 220, h: 80 });
    expect(pairs[0].fromOpacity).toBe(1);
    expect(pairs[0].toOpacity).toBe(0.8);
  });

  it('schema 拒绝空目标和非法触发', () => {
    const doc = prototypeDoc();
    doc.nodes.button.prototype = { targetId: '' };
    const result = validateDoc(doc);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected invalid prototype');
    expect(result.errors.join(' ')).toContain('原型目标');

    doc.nodes.button.prototype = { targetId: 'frame-b', trigger: 'hover' as 'click' };
    expect(validateDoc(doc).ok).toBe(true);

    doc.nodes.button.prototype = { targetId: 'frame-b', trigger: 'after-delay', delayMs: 800 };
    expect(validateDoc(doc).ok).toBe(true);

    doc.nodes.button.prototype = { targetId: 'frame-b', trigger: 'page-load' };
    expect(validateDoc(doc).ok).toBe(true);

    doc.nodes.button.prototype = { targetId: 'frame-b', trigger: 'drag-left' };
    expect(validateDoc(doc).ok).toBe(true);

    doc.nodes.button.prototype = { targetId: 'frame-b', action: 'scroll-to' };
    expect(validateDoc(doc).ok).toBe(true);

    doc.nodes.button.prototype = { targetId: 'frame-b', trigger: 'key', keyName: 'Space' };
    expect(validateDoc(doc).ok).toBe(true);

    doc.nodes.button.prototype = { targetId: '', action: 'set-variable', variableId: 'color-primary', variableValue: '#27AE60' };
    expect(validateDoc(doc).ok).toBe(true);

    doc.nodes.button.prototype = { targetId: '', action: 'set-variable-mode', variableCollectionId: 'theme', variableModeId: 'dark' };
    expect(validateDoc(doc).ok).toBe(true);

    doc.nodes.button.prototype = { targetId: '', action: 'set-variable-mode', variableCollectionId: 3 as unknown as string, variableModeId: 'dark' };
    expect(validateDoc(doc).ok).toBe(false);

    doc.nodes.button.prototype = {
      targetId: '',
      action: 'set-variable',
      variableId: 'color-primary',
      variableValue: { bad: true } as unknown as string,
    };
    expect(validateDoc(doc).ok).toBe(false);

    doc.nodes.button.prototype = { targetId: 'frame-b', trigger: 'after-delay', delayMs: -1 };
    expect(validateDoc(doc).ok).toBe(false);

    doc.nodes.button.prototype = { targetId: 'frame-b', trigger: 'drag' as 'click' };
    const result2 = validateDoc(doc);
    expect(result2.ok).toBe(false);
    if (result2.ok) throw new Error('expected invalid trigger');
    expect(result2.errors.join(' ')).toContain('原型触发');
  });

  it('schema 接受四点缓动并拒绝越界 x', () => {
    const doc = prototypeDoc();
    doc.nodes.button.prototype = { targetId: 'frame-b', transition: 'slide', easing: [0.2, 0.8, 0.2, 1] };
    expect(validateDoc(doc).ok).toBe(true);
    doc.nodes.button.prototype = { targetId: 'frame-b', transition: 'slide', easing: [1.4, 0.8, 0.2, 1] };
    expect(validateDoc(doc).ok).toBe(false);
    doc.nodes.button.prototype = {
      targetId: 'frame-b',
      transition: 'slide',
      easing: [0.2, 0.8] as unknown as [number, number, number, number],
    };
    expect(validateDoc(doc).ok).toBe(false);
  });

  it('设置变量动作没有目标画板也生成热区', () => {
    const doc = prototypeDoc();
    doc.nodes.button.prototype = { targetId: '', action: 'set-variable', variableId: 'color-primary', variableValue: '#27AE60' };
    const hotspots = prototypeHotspots(doc, 'frame-a');
    expect(hotspots).toHaveLength(1);
    expect(hotspots[0].node.id).toBe('button');
    expect(hotspots[0].targetId).toBe('');
  });

  it('切换变量模式没有目标画板也生成热区', () => {
    const doc = prototypeDoc();
    doc.nodes.button.prototype = { targetId: '', action: 'set-variable-mode', variableCollectionId: 'theme', variableModeId: 'dark' };
    const hotspots = prototypeHotspots(doc, 'frame-a');
    expect(hotspots).toHaveLength(1);
    expect(hotspots[0].node.id).toBe('button');
  });

  it('滚动外沿取所有可见子层的最右/最下，不把画板自身算成负数', () => {
    const doc = prototypeDoc();
    const long: SceneNode = {
      id: 'long',
      type: 'rect',
      name: '长内容',
      parentId: 'frame-a',
      children: [],
      x: 30,
      y: 400,
      w: 120,
      h: 220,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      clipContent: false,
      fills: [],
      cornerRadius: 0,
    };
    doc.nodes.long = long;
    doc.nodes['frame-a'].children.push('long');
    expect(prototypeScrollExtent(doc, 'frame-a')).toEqual({ w: 400, h: 620 });
  });

  it('固定/吸顶层递归收集，遇到滚动层就停止，避免子树重复贴回', () => {
    const doc = prototypeDoc();
    const group: SceneNode = {
      id: 'group',
      type: 'group',
      name: '卡片组',
      parentId: 'frame-a',
      children: ['sticky-child'],
      x: 0,
      y: 200,
      w: 400,
      h: 180,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      clipContent: false,
      fills: [],
      cornerRadius: 0,
    };
    const stickyChild: SceneNode = {
      ...group,
      id: 'sticky-child',
      type: 'rect',
      name: '组内吸顶',
      parentId: 'group',
      children: ['sticky-grandchild'],
      x: 20,
      y: 40,
      w: 200,
      h: 40,
      scrollPosition: 'sticky',
    };
    doc.nodes.group = group;
    doc.nodes['sticky-child'] = stickyChild;
    doc.nodes['frame-a'].children.push('group');
    const layers = prototypeScrollLayers(doc, 'frame-a');
    expect(layers).toHaveLength(1);
    expect(layers[0].node.id).toBe('sticky-child');
    expect(layers[0].parentId).toBe('group');
  });

  it('Sticky 先随父层滚动、到顶停住，父层滚出时一起离开', () => {
    expect(stickyTopInParent(240, 200, 400, 40, 0, 300)).toBe(240);
    expect(stickyTopInParent(240, 200, 400, 40, 150, 300)).toBe(90);
    expect(stickyTopInParent(240, 200, 400, 40, 300, 300)).toBe(0);
    expect(stickyTopInParent(240, 200, 400, 40, 380, 300)).toBe(-20);
    expect(stickyTopInParent(40, 0, 300, 40, 30, 300)).toBe(10);
  });

  it('选中画板时收出子树里的原型连线，坐标与触发标签正确', () => {
    const doc = prototypeDoc();
    const links = prototypeConnections(doc, doc.pages[0].id, 'frame-a');
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({
      nodeId: 'button',
      targetId: 'frame-b',
      label: '点击',
      trigger: 'click',
    });
    expect(links[0].source).toEqual({ x: 40, y: 60, w: 160, h: 52 });
    expect(links[0].target).toEqual({ x: 460, y: 0, w: 400, h: 300 });

    doc.nodes.button.prototype = { targetId: 'frame-b', trigger: 'after-delay', delayMs: 1500 };
    expect(prototypeConnections(doc, doc.pages[0].id, 'button')[0].label).toBe('延时 1.5s');
    doc.nodes.button.prototype = { targetId: 'frame-b', trigger: 'key', keyName: 'A' };
    expect(prototypeConnections(doc, doc.pages[0].id, 'button')[0].label).toBe('按键 A');
    expect(prototypeLinkLabel({ targetId: 'frame-b', trigger: 'page-load' })).toBe('载入');
  });

  it('没有选中、目标跨页或目标不是画板时不画连线', () => {
    const doc = prototypeDoc();
    expect(prototypeConnections(doc, doc.pages[0].id, null)).toEqual([]);
    expect(prototypeConnections(doc, 'missing-page', 'frame-a')).toEqual([]);
    doc.nodes.button.prototype = { targetId: 'missing-frame' };
    expect(prototypeConnections(doc, doc.pages[0].id, 'frame-a')).toEqual([]);
    doc.nodes.button.prototype = { targetId: 'button' };
    expect(prototypeConnections(doc, doc.pages[0].id, 'frame-a')).toEqual([]);
  });
});

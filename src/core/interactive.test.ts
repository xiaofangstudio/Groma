import { describe, expect, it } from 'vitest';
import { applyCommand } from './commands';
import { createDoc } from './doc';
import { prototypeHotspots } from './prototype';
import { validateDoc } from './schema';
import type { GromaDoc, SceneNode } from './types';

function interactiveDoc(): { doc: GromaDoc; frame: string; set: string; first: string; second: string; instance: string } {
  const doc = createDoc('互动组件测试');
  const frameId = doc.nodes[doc.pages[0].rootId].children[0];
  const frame = doc.nodes[frameId];
  const base: SceneNode = {
    ...frame,
    id: 'set',
    type: 'frame',
    name: '状态按钮',
    parentId: doc.pages[0].rootId,
    children: [],
    x: 500,
    y: 0,
    w: 440,
    h: 140,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    clipContent: false,
    isVariantSet: true,
    fills: [],
    strokes: [],
  };
  const variant = (id: string, label: string, x: number): SceneNode => ({
    ...base,
    id,
    name: `状态=${label}`,
    parentId: 'set',
    isVariantSet: undefined,
    isComponent: true,
    variantSetId: 'set',
    variantProps: { 状态: label },
    children: [],
    x,
    y: 20,
    w: 200,
    h: 56,
    fills: [{ type: 'solid', color: label === '默认' ? '#F2B705' : '#221C00', opacity: 1 }],
    prototype: label === '默认' ? { targetId: 'variant-hover', action: 'change-variant', trigger: 'hover' } : undefined,
  });
  const pageRoot = doc.pages[0].rootId;
  doc.nodes[pageRoot] = { ...doc.nodes[pageRoot], children: [...doc.nodes[pageRoot].children, 'set'] };
  doc.nodes.set = { ...base, children: ['variant-default', 'variant-hover'] };
  doc.nodes['variant-default'] = variant('variant-default', '默认', 20);
  doc.nodes['variant-hover'] = variant('variant-hover', '悬停', 240);
  const instance: SceneNode = {
    ...doc.nodes['variant-default'],
    id: 'btn-inst',
    name: '状态按钮',
    parentId: frameId,
    isComponent: undefined,
    variantSetId: undefined,
    variantProps: undefined,
    componentOf: 'variant-default',
    children: [],
    x: 32,
    y: 220,
    prototype: { targetId: 'variant-hover', action: 'change-variant', trigger: 'hover' },
  };
  doc.nodes[frameId] = { ...frame, children: [...frame.children, 'btn-inst'] };
  doc.nodes['btn-inst'] = instance;
  return { doc, frame: frameId, set: 'set', first: 'variant-default', second: 'variant-hover', instance: 'btn-inst' };
}

describe('互动组件', () => {
  it('切换变体动作能通过工程校验并生成热区', () => {
    const { doc, frame } = interactiveDoc();
    const result = validateDoc(doc);
    expect(result.ok ? '' : result.errors.join(' / ')).toBe('');
    const hotspots = prototypeHotspots(doc, frame);
    expect(hotspots.some((spot) => spot.node.prototype?.action === 'change-variant')).toBe(true);
  });

  it('switch-variant 把实例换成目标变体并保留互动', () => {
    const { doc, instance, second } = interactiveDoc();
    const next = applyCommand(doc, {
      type: 'switch-variant',
      id: instance,
      targetId: second,
      makeId: (type) => `t-${type}`,
    }).doc;
    expect(next.nodes[instance].componentOf).toBe(second);
    expect(next.nodes[instance].prototype?.action).toBe('change-variant');
  });
});

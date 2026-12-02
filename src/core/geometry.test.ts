import { describe, expect, it } from 'vitest';
import { createDoc } from './doc';
import {
  absolutePosition,
  absoluteRect,
  deepestFrame,
  deepestFrameOrSection,
  hitTest,
  hitTestDeep,
  marqueeSelection,
  rotationPivot,
  snapRotationDegrees,
} from './geometry';
import type { SceneNode } from './types';

function makeChild(id: string, parentId: string, x: number, y: number, w: number, h: number): SceneNode {
  return {
    id,
    type: 'rect',
    name: id,
    parentId,
    children: [],
    x,
    y,
    w,
    h,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    clipContent: false,
    fills: [],
    cornerRadius: 0,
  };
}

function makeGroup(id: string, parentId: string, x: number, y: number, w: number, h: number, children: string[]): SceneNode {
  return {
    id,
    type: 'group',
    name: id,
    parentId,
    children,
    x,
    y,
    w,
    h,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    clipContent: false,
    fills: [],
    cornerRadius: 0,
  };
}

describe('geometry', () => {
  it('嵌套节点的绝对坐标逐级累加', () => {
    const doc = createDoc();
    const page = doc.pages[0];
    const root = doc.nodes[page.rootId];
    const frame = doc.nodes[root.children[0]];
    frame.x = 100;
    frame.y = 50;

    const child = makeChild('rect-1', frame.id, 20, 10, 200, 100);
    doc.nodes[child.id] = child;
    doc.nodes[frame.id] = { ...frame, children: [child.id] };

    expect(absolutePosition(doc, child.id)).toEqual({ x: 120, y: 60 });
    expect(absoluteRect(doc, child.id)).toEqual({ x: 120, y: 60, w: 200, h: 100 });
  });

  it('命中测试优先子节点，其次画板，画板外为空', () => {
    const doc = createDoc();
    const page = doc.pages[0];
    const root = doc.nodes[page.rootId];
    const frame = doc.nodes[root.children[0]];
    const child = makeChild('rect-1', frame.id, 20, 10, 200, 100);
    doc.nodes[child.id] = child;
    doc.nodes[frame.id] = { ...frame, children: [child.id] };

    expect(hitTest(doc, page, 120, 60)?.id).toBe(child.id);
    expect(hitTest(doc, page, 500, 500)?.id).toBe(frame.id);
    expect(hitTest(doc, page, -20, -20)).toBeNull();
  });

  it('旋转后的节点命中按自身坐标逆旋转，不再用未旋转包围盒', () => {
    const doc = createDoc();
    const page = doc.pages[0];
    const root = doc.nodes[page.rootId];
    const frame = doc.nodes[root.children[0]];
    const child = { ...makeChild('rect-rot', frame.id, 0, 0, 100, 100), rotation: 45 };
    doc.nodes[child.id] = child;
    doc.nodes[frame.id] = { ...frame, children: [child.id] };

    expect(hitTestDeep(doc, page, 50, 50)?.id).toBe(child.id);
    // 未旋转包围盒的右上角附近，旋转后已经落在菱形外。
    expect(hitTestDeep(doc, page, 95, 5)?.id).not.toBe(child.id);
  });

  it('新图形会挂到最深一层可用画板', () => {
    const doc = createDoc();
    const page = doc.pages[0];
    const root = doc.nodes[page.rootId];
    const frame = doc.nodes[root.children[0]];
    expect(deepestFrame(doc, page, 100, 100)?.id).toBe(frame.id);
    expect(deepestFrame(doc, page, -100, -100)).toBeNull();
  });

  it('新画板可以挂到区块，区块不会被当作普通图形父级', () => {
    const doc = createDoc();
    const page = doc.pages[0];
    const root = doc.nodes[page.rootId];
    const section: SceneNode = {
      ...makeGroup('section-1', root.id, 1000, 1000, 900, 700, ['inner-frame']),
      type: 'section',
      name: '区块 1',
    };
    const inner: SceneNode = {
      ...makeChild('inner-frame', section.id, 100, 100, 400, 300),
      type: 'frame',
      clipContent: true,
    };
    root.children.push(section.id);
    doc.nodes[section.id] = section;
    doc.nodes[inner.id] = inner;

    expect(deepestFrame(doc, page, 1200, 1200)).toBeNull();
    expect(deepestFrameOrSection(doc, page, 1200, 1200)?.id).toBe(inner.id);
    expect(deepestFrameOrSection(doc, page, 1050, 1050)?.id).toBe(section.id);
  });

  it('框选完整框住分组时选分组，只压到一部分时选真正命中的子节点', () => {
    const doc = createDoc();
    const page = doc.pages[0];
    const root = doc.nodes[page.rootId];
    const frame = doc.nodes[root.children[0]];
    const r1 = makeChild('r1', 'g', 0, 0, 30, 30);
    const r2 = makeChild('r2', 'g', 70, 70, 30, 30);
    const group = makeGroup('g', frame.id, 20, 10, 100, 100, ['r1', 'r2']);
    doc.nodes.g = group;
    doc.nodes.r1 = r1;
    doc.nodes.r2 = r2;
    doc.nodes[frame.id] = { ...frame, children: ['g'] };

    expect(marqueeSelection(doc, page, { x: 10, y: 0, w: 120, h: 120 })).toEqual(['g']);
    expect(marqueeSelection(doc, page, { x: 15, y: 5, w: 50, h: 50 })).toEqual(['r1']);

    doc.nodes.g = { ...group, locked: true };
    expect(marqueeSelection(doc, page, { x: 15, y: 5, w: 50, h: 50 })).toEqual([frame.id]);
  });

  it('单击分组选最外层组，双击可穿透到组内子节点', () => {
    const doc = createDoc();
    const page = doc.pages[0];
    const root = doc.nodes[page.rootId];
    const frame = doc.nodes[root.children[0]];
    const inner = makeChild('inner', 'g', 10, 10, 50, 50);
    const group = makeGroup('g', frame.id, 100, 100, 200, 100, ['inner']);
    doc.nodes.g = group;
    doc.nodes.inner = inner;
    doc.nodes[frame.id] = { ...frame, children: ['g'] };

    expect(hitTest(doc, page, 120, 120)?.id).toBe('g');
    expect(hitTestDeep(doc, page, 120, 120)?.id).toBe('inner');
  });

  it('分组外接框跟随子节点，子节点拖出旧范围后仍可命中', () => {
    const doc = createDoc();
    const page = doc.pages[0];
    const root = doc.nodes[page.rootId];
    const frame = doc.nodes[root.children[0]];
    const inner = makeChild('inner', 'g', 300, 10, 50, 50);
    const group = makeGroup('g', frame.id, 100, 100, 200, 100, ['inner']);
    doc.nodes.g = group;
    doc.nodes.inner = inner;
    doc.nodes[frame.id] = { ...frame, children: ['g'] };

    expect(absoluteRect(doc, 'g')).toEqual({ x: 400, y: 110, w: 50, h: 50 });
    expect(hitTest(doc, page, 420, 130)?.id).toBe('g');
  });
});

describe('拖手旋转吸附', () => {
  it('默认取整度，不保留 0.0x 碎角度', () => {
    expect(snapRotationDegrees(12.37, false)).toBe(12);
    expect(snapRotationDegrees(-12.6, false)).toBe(347);
    expect(snapRotationDegrees(359.4, false)).toBe(359);
  });

  it('按住 Shift 每 10° 一跳，并回到 0–360', () => {
    expect(snapRotationDegrees(12.37, true)).toBe(10);
    expect(snapRotationDegrees(16, true)).toBe(20);
    expect(snapRotationDegrees(-3, true)).toBe(0);
    expect(snapRotationDegrees(364, true)).toBe(0);
    expect(snapRotationDegrees(725, true)).toBe(10);
  });
});

describe('旋转原点', () => {
  it('缺省居中，越界夹到 0–1', () => {
    const node = makeChild('r', 'p', 0, 0, 100, 50);
    expect(rotationPivot(node)).toEqual({ x: 0.5, y: 0.5 });
    expect(rotationPivot({ ...node, rotationOrigin: { x: -0.2, y: 1.6 } })).toEqual({ x: 0, y: 1 });
  });

  it('绕非中心原点旋转后命中跟随原点', () => {
    const doc = createDoc();
    const page = doc.pages[0];
    const root = doc.nodes[page.rootId];
    const frame = doc.nodes[root.children[0]];
    const rect: SceneNode = {
      ...makeChild('r', frame.id, 100, 100, 100, 100),
      rotation: 90,
      rotationOrigin: { x: 0, y: 0.5 },
    };
    doc.nodes.r = rect;
    doc.nodes[frame.id] = { ...frame, children: [...frame.children, 'r'] };

    // 绕左边中点转 90° 后，方块落在 x 50–150、y 150–250；旧的中心旋转会落在 100–200 的方形里。
    expect(hitTest(doc, page, 145, 245)?.id).toBe('r');
    expect(hitTest(doc, page, 195, 195)?.id).not.toBe('r');
  });
});

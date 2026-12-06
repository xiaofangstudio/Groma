import { describe, expect, it } from 'vitest';
import { createDoc } from './doc';
import { validateDoc } from './schema';
import { syncInstancesOfMaster } from './commands';
import { codeConnectForNode, unknownCodeConnectTokens } from './codeConnect';
import type { GromaDoc, SceneNode } from './types';

function setup(): GromaDoc {
  const doc = createDoc('Code Connect', 500, 300);
  const page = doc.nodes[doc.pages[0].rootId];
  const master = doc.nodes[page.children[0]];
  master.name = 'Button';
  master.isComponent = true;
  master.children = ['text-1'];
  master.componentProperties = [
    { id: 'p1', name: '标题', type: 'text', path: '0', defaultValue: '默认文案' },
  ];
  master.codeConnect = {
    framework: 'react',
    componentName: 'Button',
    filePath: 'src/components/Button.tsx',
    template: '<Button label="{{标题}}" />',
  };
  const text: SceneNode = {
    id: 'text-1',
    type: 'text',
    name: '标题',
    parentId: master.id,
    children: [],
    x: 16,
    y: 12,
    w: 120,
    h: 24,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    clipContent: false,
    fills: [{ type: 'solid', color: '#221C00', opacity: 1 }],
    cornerRadius: 0,
    text: '默认文案',
    fontSize: 16,
  };
  doc.nodes[text.id] = text;
  const instance: SceneNode = {
    ...master,
    id: 'inst-1',
    name: 'Button 实例',
    parentId: page.id,
    children: [],
    isComponent: false,
    componentProperties: undefined,
    codeConnect: undefined,
    componentOf: master.id,
    instanceOverrides: { '0': { text: '去支付' } },
  };
  doc.nodes[instance.id] = instance;
  page.children.push(instance.id);
  return doc;
}

describe('Code Connect', () => {
  it('实例按当前属性填充模板，主组件用默认值', () => {
    const doc = setup();
    const instance = codeConnectForNode(doc, 'inst-1');
    expect(instance?.code).toBe('<Button label="去支付" />');
    expect(instance?.codeConnect.filePath).toBe('src/components/Button.tsx');
    const master = codeConnectForNode(doc, doc.nodes['inst-1'].componentOf!);
    expect(master?.code).toBe('<Button label="默认文案" />');
    expect(master?.instance).toBeNull();
  });

  it('实例子层也能继承主组件映射', () => {
    const doc = setup();
    const master = doc.nodes[Object.keys(doc.nodes).find((id) => doc.nodes[id].name === 'Button')!];
    const instance = doc.nodes['inst-1'];
    instance.children = ['inst-text'];
    doc.nodes['inst-text'] = {
      ...doc.nodes['text-1'],
      id: 'inst-text',
      parentId: instance.id,
    };
    expect(codeConnectForNode(doc, 'inst-text')?.master.id).toBe(master.id);
    expect(codeConnectForNode(doc, 'inst-text')?.code).toBe('<Button label="去支付" />');
  });

  it('能找出模板里不存在的占位符', () => {
    expect(
      unknownCodeConnectTokens('<Button label="{{标题}}" icon="{{图标}}" />', [{ name: '标题' }]),
    ).toEqual(['图标']);
    expect(unknownCodeConnectTokens('<Button />', [])).toEqual([]);
  });

  it('同步实例不会把主组件 Code Connect 拷到实例根上', () => {
    const doc = setup();
    let seq = 0;
    const next = syncInstancesOfMaster(doc, doc.nodes['inst-1'].componentOf!, () => `sync-${++seq}`);
    expect(next.nodes['inst-1'].codeConnect).toBeUndefined();
    expect(next.nodes['inst-1'].componentOf).toBe(doc.nodes['inst-1'].componentOf);
    const report = validateDoc(next);
    expect(report.ok || !report.errors.some((issue) => issue.includes('Code Connect'))).toBe(true);
  });

  it('schema 拒绝把 Code Connect 写到实例或空模板', () => {
    const doc = setup();
    doc.nodes['inst-1'].codeConnect = {
      framework: 'react',
      componentName: 'Button',
      filePath: 'src/Button.tsx',
      template: '<Button />',
    };
    expect(validateDoc(doc).ok).toBe(false);
    const badInstance = validateDoc(doc);
    expect(!badInstance.ok && badInstance.errors.some((issue) => issue.includes('只有主组件能保存 Code Connect'))).toBe(true);
    const bad = setup();
    const master = bad.nodes['inst-1'].componentOf!;
    bad.nodes[master].codeConnect = {
      framework: 'react',
      componentName: 'Button',
      filePath: 'src/Button.tsx',
      template: '   ',
    };
    const badTemplate = validateDoc(bad);
    expect(!badTemplate.ok && badTemplate.errors.some((issue) => issue.includes('Code Connect 结构不合法'))).toBe(true);
  });
});

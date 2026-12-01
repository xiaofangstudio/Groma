import { mkdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = join(homedir(), 'Documents', 'Groma', '互动组件验收.groma');
await rm(root, { recursive: true, force: true });
await mkdir(root, { recursive: true });
await mkdir(join(root, 'assets'), { recursive: true });
await mkdir(join(root, 'exports'), { recursive: true });

const base = (id, type, name, parentId, x, y, w, h) => ({
  id, type, name, parentId, children: [], x, y, w, h,
  rotation: 0, opacity: 1, visible: true, locked: false, clipContent: false,
  fills: [], strokes: [], cornerRadius: 0,
});

const text = (id, name, parentId, x, y, w, h, value, size, weight, color) => ({
  ...base(id, 'text', name, parentId, x, y, w, h),
  text: value,
  fontSize: size,
  fontWeight: weight,
  fills: [{ type: 'solid', color, opacity: 1 }],
});

const nodes = {};
nodes['root-1'] = base('root-1', 'page', '页面 1', null, 0, 0, 0, 0);
nodes['root-1'].children = ['home', 'btn-set'];

nodes.home = {
  ...base('home', 'frame', '主页', 'root-1', 0, 0, 390, 780),
  clipContent: true,
  fills: [{ type: 'solid', color: '#F8F7F4', opacity: 1 }],
  children: ['home-title', 'home-sub', 'btn-inst'],
};
nodes['home-title'] = text('home-title', '标题', 'home', 32, 96, 320, 40, '互动组件演示', 28, 700, '#1F2937');
nodes['home-sub'] = text('home-sub', '说明', 'home', 32, 148, 326, 40, '把指针移到按钮上：变体自己切换', 13, 400, '#6B6355');

// 变体集：两个 200×56 的按钮变体，默认变体自带 hover → Change to 悬停 的互动。
nodes['btn-set'] = {
  ...base('btn-set', 'frame', '状态按钮', 'root-1', 440, 0, 440, 140),
  isVariantSet: true,
  fills: [{ type: 'solid', color: '#F8F7F4', opacity: 0 }],
  children: ['btn-default', 'btn-hover'],
};
nodes['btn-default'] = {
  ...base('btn-default', 'frame', '状态=默认', 'btn-set', 20, 20, 200, 56),
  isComponent: true,
  variantSetId: 'btn-set',
  variantProps: { 状态: '默认' },
  cornerRadius: 12,
  clipContent: true,
  fills: [{ type: 'solid', color: '#F2B705', opacity: 1 }],
  prototype: { targetId: 'btn-hover', action: 'change-variant', trigger: 'hover' },
  children: ['btn-default-label'],
};
nodes['btn-default-label'] = {
  ...text('btn-default-label', '文字', 'btn-default', 0, 0, 200, 56, '悬停切换', 15, 700, '#221C00'),
  align: 'center',
  verticalAlign: 'middle',
};
nodes['btn-hover'] = {
  ...base('btn-hover', 'frame', '状态=悬停', 'btn-set', 240, 20, 200, 56),
  isComponent: true,
  variantSetId: 'btn-set',
  variantProps: { 状态: '悬停' },
  cornerRadius: 12,
  clipContent: true,
  fills: [{ type: 'solid', color: '#221C00', opacity: 1 }],
  children: ['btn-hover-label'],
};
nodes['btn-hover-label'] = {
  ...text('btn-hover-label', '文字', 'btn-hover', 0, 0, 200, 56, '已悬停', 15, 700, '#FFFFFF'),
  align: 'center',
  verticalAlign: 'middle',
};

// 实例：默认变体的一份拷贝，互动随主组件一起带过来。
nodes['btn-inst'] = {
  ...base('btn-inst', 'frame', '状态按钮', 'home', 32, 220, 200, 56),
  componentOf: 'btn-default',
  cornerRadius: 12,
  clipContent: true,
  fills: [{ type: 'solid', color: '#F2B705', opacity: 1 }],
  prototype: { targetId: 'btn-hover', action: 'change-variant', trigger: 'hover' },
  children: ['btn-inst-label'],
};
nodes['btn-inst-label'] = {
  ...text('btn-inst-label', '文字', 'btn-inst', 0, 0, 200, 56, '悬停切换', 15, 700, '#221C00'),
  align: 'center',
  verticalAlign: 'middle',
};

const doc = {
  version: 1,
  name: '互动组件验收',
  pages: [{ id: 'page-1', name: '页面 1', rootId: 'root-1', background: '#E9E8E4' }],
  nodes,
  assets: {},
  variables: {},
  styles: {},
};

await writeFile(join(root, 'scene.json'), JSON.stringify(doc, null, 2));
await writeFile(join(root, 'meta.json'), JSON.stringify({ name: '互动组件验收', updatedAt: new Date().toISOString() }, null, 2));
console.log(root);

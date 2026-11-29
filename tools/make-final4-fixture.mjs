import { mkdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = join(homedir(), 'Documents', 'Groma', '四项收尾验收.groma');
await rm(root, { recursive: true, force: true });
await mkdir(root, { recursive: true });
await mkdir(join(root, 'assets'), { recursive: true });
await mkdir(join(root, 'exports'), { recursive: true });

const base = (id, type, name, parentId, x, y, w, h) => ({
  id, type, name, parentId, children: [], x, y, w, h,
  rotation: 0, opacity: 1, visible: true, locked: false, clipContent: false,
  fills: [], strokes: [], cornerRadius: 0,
});

const nodes = {};
nodes['root-1'] = base('root-1', 'page', '页面 1', null, 0, 0, 0, 0);
nodes['root-1'].children = ['main', 'smart-a', 'smart-b'];

nodes.main = {
  ...base('main', 'frame', '四项收尾验收', 'root-1', 0, 0, 1000, 900),
  clipContent: true,
  fills: [{ type: 'solid', color: '#FAF8F3', opacity: 1 }],
  children: ['title', 'caption', 'grid-card', 'component-card'],
};
nodes.title = {
  ...base('title', 'text', '标题', 'main', 48, 34, 860, 40),
  text: 'Instance swap · Numeric · PDF · Smart Animate',
  fontSize: 28,
  fontWeight: 700,
  fills: [{ type: 'solid', color: '#1F1B16', opacity: 1 }],
};
nodes.caption = {
  ...base('caption', 'text', '副标题', 'main', 48, 80, 880, 22),
  text: '自动布局逐列宽 / 跨列 · 组件数值属性 · 单页 PDF · 按图层匹配的智能动画',
  fontSize: 13,
  fontWeight: 400,
  fills: [{ type: 'solid', color: '#777066', opacity: 1 }],
};

nodes['grid-card'] = {
  ...base('grid-card', 'frame', '网格列宽卡', 'main', 48, 128, 548, 330),
  fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
  cornerRadius: 18,
  children: ['grid-label', 'grid-board'],
};
nodes['grid-label'] = {
  ...base('grid-label', 'text', '列宽标签', 'grid-card', 24, 16, 460, 20),
  text: '逐列宽 140 / 弹性 / 弹性 · 首块跨 3 列',
  fontSize: 12,
  fontWeight: 500,
  fills: [{ type: 'solid', color: '#6B6459', opacity: 1 }],
};
nodes['grid-board'] = {
  ...base('grid-board', 'frame', '跨列网格', 'grid-card', 20, 48, 508, 258),
  fills: [{ type: 'solid', color: '#F4F1EA', opacity: 1 }],
  cornerRadius: 14,
  layout: {
    mode: 'grid', gap: 12,
    padding: { top: 18, right: 18, bottom: 18, left: 18 },
    align: 'start', justify: 'start', hug: false,
    hugWidth: false, hugHeight: true,
    gridColumns: 3,
    gridColumnWidths: [140, 0, 0],
  },
  children: ['grid-wide', 'grid-a', 'grid-b', 'grid-tall', 'grid-last'],
};
nodes['grid-wide'] = {
  ...base('grid-wide', 'rect', '横跨三列', 'grid-board', 18, 18, 472, 64),
  fills: [{ type: 'solid', color: '#BFDBFE', opacity: 1 }],
  cornerRadius: 10,
  layoutColumnSpan: 3,
};
nodes['grid-a'] = {
  ...base('grid-a', 'rect', '固定列 140', 'grid-board', 18, 94, 140, 72),
  fills: [{ type: 'solid', color: '#FBBF24', opacity: 1 }],
  cornerRadius: 10,
};
nodes['grid-b'] = {
  ...base('grid-b', 'rect', '弹性列 B', 'grid-board', 170, 94, 154, 72),
  fills: [{ type: 'solid', color: '#34D399', opacity: 1 }],
  cornerRadius: 10,
};
nodes['grid-tall'] = {
  ...base('grid-tall', 'rect', '跨两列', 'grid-board', 18, 178, 306, 54),
  fills: [{ type: 'solid', color: '#A78BFA', opacity: 1 }],
  cornerRadius: 10,
  layoutColumnSpan: 2,
};
nodes['grid-last'] = {
  ...base('grid-last', 'rect', '尾列', 'grid-board', 336, 178, 154, 54),
  fills: [{ type: 'solid', color: '#FB7185', opacity: 1 }],
  cornerRadius: 10,
};

nodes['component-card'] = {
  ...base('component-card', 'frame', '组件属性卡', 'main', 620, 128, 332, 600),
  fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
  cornerRadius: 18,
  children: ['comp-label', 'button-master', 'button-instance', 'icon-a', 'icon-b'],
};
nodes['comp-label'] = {
  ...base('comp-label', 'text', '属性标签', 'component-card', 24, 16, 290, 20),
  text: 'Instance swap / Numeric / Text 三属性',
  fontSize: 12,
  fontWeight: 500,
  fills: [{ type: 'solid', color: '#6B6459', opacity: 1 }],
};

nodes['icon-a'] = {
  ...base('icon-a', 'frame', 'Icon / Search', 'component-card', 24, 474, 56, 56),
  isComponent: true,
  fills: [{ type: 'solid', color: '#E0F2FE', opacity: 1 }],
  cornerRadius: 14,
  children: ['icon-a-shape'],
};
nodes['icon-a-shape'] = {
  ...base('icon-a-shape', 'ellipse', '搜', 'icon-a', 14, 14, 28, 28),
  fills: [{ type: 'solid', color: '#2563EB', opacity: 1 }],
};
nodes['icon-b'] = {
  ...base('icon-b', 'frame', 'Icon / Heart', 'component-card', 100, 474, 56, 56),
  isComponent: true,
  fills: [{ type: 'solid', color: '#FCE7F3', opacity: 1 }],
  cornerRadius: 14,
  children: ['icon-b-shape'],
};
nodes['icon-b-shape'] = {
  ...base('icon-b-shape', 'ellipse', '心', 'icon-b', 12, 12, 32, 32),
  fills: [{ type: 'solid', color: '#DB2777', opacity: 1 }],
};

nodes['button-master'] = {
  ...base('button-master', 'frame', 'Button / Save', 'component-card', 24, 52, 284, 68),
  isComponent: true,
  fills: [{ type: 'solid', color: '#DEB0FB', opacity: 1 }],
  strokes: [{ color: '#1F1B16', opacity: 1, width: 1, align: 'inside', dash: [], cap: 'butt', join: 'miter' }],
  cornerRadius: 20,
  children: ['master-swap', 'master-label'],
  componentProperties: [
    { id: 'prop-swap', name: '左侧图标', type: 'swap', path: '0', defaultValue: 'icon-a' },
    { id: 'prop-opacity', name: '文字不透明度', type: 'numeric', path: '1', defaultValue: 1, numericField: 'opacity' },
    { id: 'prop-text', name: '按钮文字', type: 'text', path: '1', defaultValue: '保存' },
  ],
};
nodes['master-swap'] = {
  ...base('master-swap', 'frame', 'Icon / Search 实例', 'button-master', 20, 20, 40, 40),
  componentOf: 'icon-a',
  fills: [{ type: 'solid', color: '#E0F2FE', opacity: 1 }],
  cornerRadius: 10,
  children: ['master-swap-shape'],
};
nodes['master-swap-shape'] = {
  ...base('master-swap-shape', 'ellipse', '搜', 'master-swap', 9, 9, 22, 22),
  fills: [{ type: 'solid', color: '#2563EB', opacity: 1 }],
};
nodes['master-label'] = {
  ...base('master-label', 'text', '标签', 'button-master', 74, 20, 150, 28),
  text: '保存',
  fontSize: 18,
  fontWeight: 600,
  fills: [{ type: 'solid', color: '#1F1B16', opacity: 1 }],
};

nodes['button-instance'] = {
  ...base('button-instance', 'frame', 'Button / Save 实例', 'component-card', 24, 168, 284, 68),
  componentOf: 'button-master',
  fills: [{ type: 'solid', color: '#F5E8FF', opacity: 1 }],
  strokes: [{ color: '#1F1B16', opacity: 1, width: 1, align: 'inside', dash: [], cap: 'butt', join: 'miter' }],
  cornerRadius: 20,
  children: ['instance-swap', 'instance-label'],
  instanceOverrides: {
    '0': { swapTo: 'icon-b' },
    '1': { opacity: 0.55, text: '已保存' },
  },
};
nodes['instance-swap'] = {
  ...base('instance-swap', 'frame', 'Icon / Heart 实例', 'button-instance', 20, 20, 40, 40),
  componentOf: 'icon-b',
  fills: [{ type: 'solid', color: '#FCE7F3', opacity: 1 }],
  cornerRadius: 10,
  children: ['instance-swap-shape'],
};
nodes['instance-swap-shape'] = {
  ...base('instance-swap-shape', 'ellipse', '心', 'instance-swap', 8, 8, 24, 24),
  fills: [{ type: 'solid', color: '#DB2777', opacity: 1 }],
};
nodes['instance-label'] = {
  ...base('instance-label', 'text', '标签', 'button-instance', 74, 20, 150, 28),
  text: '已保存',
  fontSize: 18,
  fontWeight: 600,
  opacity: 0.55,
  fills: [{ type: 'solid', color: '#1F1B16', opacity: 1 }],
};

nodes['smart-a'] = {
  ...base('smart-a', 'frame', '智能动画·起点', 'root-1', 1060, 0, 520, 360),
  clipContent: true,
  fills: [{ type: 'solid', color: '#FDF2F8', opacity: 1 }],
  children: ['smart-a-title', 'smart-a-card', 'smart-trigger'],
};
nodes['smart-a-title'] = {
  ...base('smart-a-title', 'text', '卡片标题', 'smart-a', 32, 32, 300, 28),
  text: 'Smart Animate',
  fontSize: 22,
  fontWeight: 700,
  fills: [{ type: 'solid', color: '#831843', opacity: 1 }],
};
nodes['smart-a-card'] = {
  ...base('smart-a-card', 'frame', '会动的卡片', 'smart-a', 40, 110, 180, 120),
  fills: [{ type: 'solid', color: '#FBCFE8', opacity: 1 }],
  cornerRadius: 16,
  children: ['smart-a-card-label'],
};
nodes['smart-a-card-label'] = {
  ...base('smart-a-card-label', 'text', '卡片文字', 'smart-a-card', 18, 18, 120, 20),
  text: '起点 180×120',
  fontSize: 12,
  fontWeight: 400,
  fills: [{ type: 'solid', color: '#831843', opacity: 1 }],
};
nodes['smart-trigger'] = {
  ...base('smart-trigger', 'rect', '播放热区', 'smart-a', 380, 280, 100, 44),
  fills: [{ type: 'solid', color: '#BE185D', opacity: 1 }],
  cornerRadius: 12,
  prototype: { targetId: 'smart-b', trigger: 'click', transition: 'smart', duration: 700 },
};

nodes['smart-b'] = {
  ...base('smart-b', 'frame', '智能动画·终点', 'root-1', 1620, 0, 520, 360),
  clipContent: true,
  fills: [{ type: 'solid', color: '#ECFDF5', opacity: 1 }],
  children: ['smart-b-title', 'smart-b-card'],
};
nodes['smart-b-title'] = {
  ...base('smart-b-title', 'text', '卡片标题', 'smart-b', 32, 32, 300, 28),
  text: 'Smart Animate',
  fontSize: 22,
  fontWeight: 700,
  fills: [{ type: 'solid', color: '#065F46', opacity: 1 }],
};
nodes['smart-b-card'] = {
  ...base('smart-b-card', 'frame', '会动的卡片', 'smart-b', 260, 64, 210, 200),
  fills: [{ type: 'solid', color: '#A7F3D0', opacity: 1 }],
  cornerRadius: 16,
  children: ['smart-b-card-label'],
};
nodes['smart-b-card-label'] = {
  ...base('smart-b-card-label', 'text', '卡片文字', 'smart-b-card', 18, 18, 150, 20),
  text: '终点 210×200',
  fontSize: 12,
  fontWeight: 400,
  fills: [{ type: 'solid', color: '#065F46', opacity: 1 }],
};

const doc = {
  version: 1,
  name: '四项收尾验收',
  pages: [{ id: 'page-1', name: '页面 1', rootId: 'root-1', background: '#E9E8E4' }],
  nodes,
  assets: {},
};
await writeFile(join(root, 'scene.json'), JSON.stringify(doc), 'utf8');
await writeFile(join(root, 'project.json'), JSON.stringify({
  format: 'groma', formatVersion: 1, name: '四项收尾验收',
  createdAt: Date.now(), updatedAt: Date.now(),
}, null, 2), 'utf8');
console.log(root);


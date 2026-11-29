import { mkdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = join(homedir(), 'Documents', 'Groma', '教程能力验收2.groma');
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
nodes['root-1'].children = ['frame-1'];

nodes['frame-1'] = {
  ...base('frame-1', 'frame', '教程能力验收 2', 'root-1', 0, 0, 940, 820),
  clipContent: true,
  fills: [{ type: 'solid', color: '#FAF8F3', opacity: 1 }],
};
nodes['frame-1'].children = ['headline', 'subline', 'measure-card', 'limit-card', 'component-card'];

nodes.headline = {
  ...base('headline', 'text', '标题', 'frame-1', 48, 36, 720, 44),
  text: '测量 · 像素 · 尺寸约束 · 组件属性',
  fontSize: 30,
  fontWeight: 700,
  fills: [{ type: 'solid', color: '#1F1B16', opacity: 1 }],
};
nodes.subline = {
  ...base('subline', 'text', '副标题', 'frame-1', 48, 86, 820, 24),
  text: 'Figma 教程里反复出现、Groma 这一轮补齐的四个入口',
  fontSize: 14,
  fontWeight: 400,
  fills: [{ type: 'solid', color: '#777066', opacity: 1 }],
};

nodes['measure-card'] = {
  ...base('measure-card', 'frame', '测量区', 'frame-1', 48, 130, 844, 200),
  fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
  cornerRadius: 18,
};
nodes['measure-card'].children = ['measure-label', 'measure-a', 'measure-b', 'measure-c'];
nodes['measure-label'] = {
  ...base('measure-label', 'text', '测量标签', 'measure-card', 24, 16, 360, 20),
  text: '选中显示尺寸 · Alt 悬停显示两图层距离',
  fontSize: 12,
  fontWeight: 400,
  fills: [{ type: 'solid', color: '#6B6459', opacity: 1 }],
};
nodes['measure-a'] = {
  ...base('measure-a', 'rect', '起始块', 'measure-card', 40, 64, 160, 100),
  fills: [{ type: 'solid', color: '#93C5FD', opacity: 1 }],
  cornerRadius: 14,
  strokes: [{ color: '#2563EB', opacity: 1, width: 2, align: 'inside', dash: [], cap: 'butt', join: 'miter' }],
};
nodes['measure-b'] = {
  ...base('measure-b', 'rect', '测量目标', 'measure-card', 250, 92, 120, 44),
  fills: [{ type: 'solid', color: '#FDE68A', opacity: 1 }],
  cornerRadius: 12,
};
nodes['measure-c'] = {
  ...base('measure-c', 'ellipse', '图标像素网格', 'measure-card', 460, 64, 96, 96),
  fills: [{ type: 'solid', color: '#F24E1E', opacity: 1 }],
};

nodes['limit-card'] = {
  ...base('limit-card', 'frame', '尺寸约束', 'frame-1', 48, 360, 404, 210),
  fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
  cornerRadius: 18,
};
nodes['limit-card'].children = ['limit-label', 'limit-auto'];
nodes['limit-label'] = {
  ...base('limit-label', 'text', '约束标签', 'limit-card', 24, 16, 300, 18),
  text: 'Hug + Min 360 / Max 392',
  fontSize: 11,
  fontWeight: 500,
  fills: [{ type: 'solid', color: '#6B6459', opacity: 1 }],
};
nodes['limit-auto'] = {
  ...base('limit-auto', 'frame', '自适应按钮组', 'limit-card', 20, 50, 360, 120),
  fills: [{ type: 'solid', color: '#EEF2FF', opacity: 1 }],
  cornerRadius: 14,
  layout: {
    mode: 'horizontal', gap: 12,
    padding: { top: 20, right: 20, bottom: 20, left: 20 },
    align: 'center', justify: 'start', hug: false,
    hugWidth: true, hugHeight: true, minWidth: 360, maxWidth: 392, minHeight: 120,
  },
};
nodes['limit-auto'].children = ['limit-a', 'limit-b'];
nodes['limit-a'] = {
  ...base('limit-a', 'rect', '约束子层 A', 'limit-auto', 20, 22, 120, 76),
  fills: [{ type: 'solid', color: '#C7D2FE', opacity: 1 }],
  cornerRadius: 12,
};
nodes['limit-b'] = {
  ...base('limit-b', 'rect', '约束子层 B', 'limit-auto', 152, 22, 120, 76),
  fills: [{ type: 'solid', color: '#A5B4FC', opacity: 1 }],
  cornerRadius: 12,
};

nodes['component-card'] = {
  ...base('component-card', 'frame', '组件属性', 'frame-1', 492, 360, 400, 260),
  fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
  cornerRadius: 18,
};
nodes['component-card'].children = ['component-label', 'button-master', 'button-instance'];
nodes['component-label'] = {
  ...base('component-label', 'text', '组件标签', 'component-card', 24, 16, 340, 20),
  text: '主组件暴露 Boolean / Text 属性',
  fontSize: 12,
  fontWeight: 400,
  fills: [{ type: 'solid', color: '#6B6459', opacity: 1 }],
};

nodes['button-master'] = {
  ...base('button-master', 'frame', 'Button / Save', 'component-card', 24, 48, 220, 60),
  isComponent: true,
  fills: [{ type: 'solid', color: '#DEB0FB', opacity: 1 }],
  strokes: [{ color: '#1F1B16', opacity: 1, width: 1, align: 'inside', dash: [], cap: 'butt', join: 'miter' }],
  cornerRadius: 20,
  componentProperties: [
    { id: 'prop-icon', name: '显示图标', type: 'boolean', path: '0', defaultValue: true },
    { id: 'prop-label', name: '按钮文字', type: 'text', path: '1', defaultValue: '保存' },
  ],
};
nodes['button-master'].children = ['master-icon', 'master-label'];
nodes['master-icon'] = {
  ...base('master-icon', 'rect', '图标', 'button-master', 22, 18, 24, 24),
  fills: [{ type: 'solid', color: '#1F1B16', opacity: 1 }],
  cornerRadius: 5,
};
nodes['master-label'] = {
  ...base('master-label', 'text', '标签', 'button-master', 58, 17, 120, 26),
  text: '保存',
  fontSize: 18,
  fontWeight: 600,
  fills: [{ type: 'solid', color: '#1F1B16', opacity: 1 }],
};

nodes['button-instance'] = {
  ...base('button-instance', 'frame', 'Button / Save 实例', 'component-card', 24, 132, 220, 60),
  componentOf: 'button-master',
  fills: [{ type: 'solid', color: '#F5E8FF', opacity: 1 }],
  strokes: [{ color: '#1F1B16', opacity: 1, width: 1, align: 'inside', dash: [], cap: 'butt', join: 'miter' }],
  cornerRadius: 20,
  children: ['instance-icon', 'instance-label'],
};
nodes['instance-icon'] = {
  ...base('instance-icon', 'rect', '图标', 'button-instance', 22, 18, 24, 24),
  fills: [{ type: 'solid', color: '#1F1B16', opacity: 1 }],
  cornerRadius: 5,
};
nodes['instance-label'] = {
  ...base('instance-label', 'text', '标签', 'button-instance', 58, 17, 120, 26),
  text: '保存',
  fontSize: 18,
  fontWeight: 600,
  fills: [{ type: 'solid', color: '#1F1B16', opacity: 1 }],
};

const doc = {
  version: 1,
  name: '教程能力验收 2',
  pages: [{ id: 'page-1', name: '页面 1', rootId: 'root-1', background: '#E9E8E4' }],
  nodes,
  assets: {},
};
await writeFile(join(root, 'scene.json'), JSON.stringify(doc), 'utf8');
await writeFile(join(root, 'project.json'), JSON.stringify({
  format: 'groma', formatVersion: 1, name: '教程能力验收 2',
  createdAt: Date.now(), updatedAt: Date.now(),
}, null, 2), 'utf8');
console.log(root);

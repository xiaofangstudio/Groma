import { mkdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = join(homedir(), 'Documents', 'Groma', '教程能力验收.groma');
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
  ...base('frame-1', 'frame', '教程能力验收', 'root-1', 0, 0, 900, 760),
  clipContent: true,
  fills: [{ type: 'solid', color: '#FAF8F3', opacity: 1 }],
  layoutGrids: [{
    id: 'grid-columns-1', type: 'columns', visible: true,
    color: '#F24E1E', opacity: 0.18, count: 4, gutter: 16, margin: 24, sectionSize: 8,
  }],
};
nodes['frame-1'].children = ['headline', 'subline', 'stroke-card', 'blend-card', 'grid-card'];

nodes.headline = {
  ...base('headline', 'text', '从教程到画布', 'frame-1', 48, 40, 520, 48),
  text: '从教程到画布',
  fontSize: 32,
  fontWeight: 700,
  textAutoResize: 'width',
  fills: [{ type: 'solid', color: '#1F1B16', opacity: 1 }],
};
nodes.subline = {
  ...base('subline', 'text', '副标题', 'frame-1', 48, 94, 560, 26),
  text: '布局网格 · 描边对齐 · 混合模式 · 自动布局网格',
  fontSize: 15,
  fontWeight: 400,
  fills: [{ type: 'solid', color: '#777066', opacity: 1 }],
};

nodes['stroke-card'] = {
  ...base('stroke-card', 'frame', '描边对齐', 'frame-1', 48, 150, 804, 184),
  fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
  cornerRadius: 20,
};
nodes['stroke-card'].children = ['stroke-label', 'stroke-in', 'stroke-center', 'stroke-out'];
nodes['stroke-label'] = {
  ...base('stroke-label', 'text', '描边标签', 'stroke-card', 24, 18, 240, 20),
    text: '10px 描边 · 内 / 中 / 外',
  fontSize: 13,
  fontWeight: 400,
  fills: [{ type: 'solid', color: '#6B6459', opacity: 1 }],
};
const strokeNodes = [
  ['stroke-in', 24, '内', 'inside', '#2563EB'],
  ['stroke-center', 290, '中', 'center', '#0EA5E9'],
  ['stroke-out', 556, '外', 'outside', '#F59E0B'],
];
for (const [id, x, label, align, color] of strokeNodes) {
  nodes[id] = {
    ...base(id, 'rect', `描边${label}`, 'stroke-card', x, 52, 200, 100),
    fills: [{ type: 'solid', color: '#F3F0E9', opacity: 1 }],
    strokes: [{ color, opacity: 1, width: 10, align, dash: [], cap: 'butt', join: 'miter' }],
    cornerRadius: 18,
  };
}

nodes['blend-card'] = {
  ...base('blend-card', 'frame', '混合模式', 'frame-1', 48, 362, 388, 184),
  fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
  cornerRadius: 20,
};
nodes['blend-card'].children = ['blend-label', 'blend-a', 'blend-b'];
nodes['blend-label'] = {
  ...base('blend-label', 'text', '混合标签', 'blend-card', 24, 18, 240, 20),
  text: 'Multiply / Screen',
  fontSize: 13,
  fontWeight: 400,
  fills: [{ type: 'solid', color: '#6B6459', opacity: 1 }],
};
nodes['blend-a'] = {
  ...base('blend-a', 'ellipse', '底层', 'blend-card', 36, 54, 150, 110),
  fills: [{ type: 'solid', color: '#F97316', opacity: 1 }],
};
nodes['blend-b'] = {
  ...base('blend-b', 'ellipse', '混合层', 'blend-card', 136, 54, 150, 110),
  fills: [{ type: 'solid', color: '#2563EB', opacity: 1 }],
  blendMode: 'multiply',
};

nodes['grid-card'] = {
  ...base('grid-card', 'frame', '网格容器', 'frame-1', 464, 362, 388, 184),
  fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
  cornerRadius: 20,
  layout: {
    mode: 'grid', gap: 10,
    padding: { top: 20, right: 20, bottom: 20, left: 20 },
    align: 'stretch', justify: 'start', hug: false,
    gridColumns: 3, hugWidth: false, hugHeight: true,
  },
};
nodes['grid-card'].children = ['cell-1', 'cell-2', 'cell-3', 'cell-4', 'cell-5', 'cell-6'];
const cells = ['#DBEAFE', '#BFDBFE', '#93C5FD', '#60A5FA', '#3B82F6', '#2563EB'];
for (let i = 0; i < 6; i += 1) {
  const col = i % 3;
  const row = Math.floor(i / 3);
  nodes[`cell-${i + 1}`] = {
    ...base(`cell-${i + 1}`, 'rect', `格子 ${i + 1}`, 'grid-card', 20 + col * 119.33, 20 + row * 54, 109.33, 44),
    fills: [{ type: 'solid', color: cells[i], opacity: 1 }],
    cornerRadius: 10,
  };
}

const doc = {
  version: 1,
  name: '教程能力验收',
  pages: [{ id: 'page-1', name: '页面 1', rootId: 'root-1', background: '#E9E8E4' }],
  nodes,
  assets: {},
};
await writeFile(join(root, 'scene.json'), JSON.stringify(doc), 'utf8');
await writeFile(join(root, 'project.json'), JSON.stringify({
  format: 'groma', formatVersion: 1, name: '教程能力验收',
  createdAt: Date.now(), updatedAt: Date.now(),
}, null, 2), 'utf8');
console.log(root);

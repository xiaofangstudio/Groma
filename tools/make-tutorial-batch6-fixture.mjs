import { mkdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = join(homedir(), 'Documents', 'Groma', '第六批验收.groma');
await rm(root, { recursive: true, force: true });
await mkdir(root, { recursive: true });
await mkdir(join(root, 'assets'), { recursive: true });
await mkdir(join(root, 'exports'), { recursive: true });

const base = (id, type, name, parentId, x, y, w, h) => ({
  id, type, name, parentId, children: [], x, y, w, h,
  rotation: 0, opacity: 1, visible: true, locked: false, clipContent: false,
  fills: [], strokes: [], effects: [], cornerRadius: 0,
});
const solid = (color) => [{ type: 'solid', color, opacity: 1 }];
const text = (id, name, parentId, x, y, w, h, content, color = '#221C00', size = 26) => ({
  ...base(id, 'text', name, parentId, x, y, w, h),
  text: content,
  fontSize: size,
  fontWeight: 600,
  fontFamily: 'Inter',
  italic: false,
  align: 'left',
  lineHeight: 1.25,
  fills: solid(color),
});

const nodes = {};
nodes['root-1'] = base('root-1', 'page', '页面 1', null, 0, 0, 0, 0);
nodes['root-1'].children = ['徽章', '变量色块', '说明牌'];

// —— 主组件「徽章」：已有两个发布版本，v1 是蓝底旧文案，v2 是黄底新文案 ——
const badgeBase = {
  ...base('徽章', 'frame', '徽章', 'root-1', 60, 80, 360, 180),
  fills: solid('#F2B705'),
  cornerRadius: 22,
  isComponent: true,
  children: ['徽章底', '徽章字'],
};
nodes['徽章'] = badgeBase;
nodes['徽章底'] = {
  ...base('徽章底', 'rect', '徽章底', '徽章', 0, 0, 360, 180),
  fills: solid('#F2B705'),
  cornerRadius: 22,
};
nodes['徽章字'] = text('徽章字', '徽章字', '徽章', 28, 56, 260, 60, 'v2 徽章', '#221C00', 40);

const subtree = (rootId) => {
  const out = {};
  const walk = (id) => {
    const node = nodes[id];
    if (!node) return;
    const copy = { ...node, children: [...node.children] };
    delete copy.libraryPublication;
    delete copy.libraryVersions;
    out[id] = copy;
    for (const child of node.children) walk(child);
  };
  walk(rootId);
  return out;
};

// v1：蓝底 + “v1 徽章”
const v1Nodes = subtree('徽章');
v1Nodes['徽章'] = { ...v1Nodes['徽章'], fills: solid('#4B8BF5') };
v1Nodes['徽章底'] = { ...v1Nodes['徽章底'], fills: solid('#4B8BF5') };
v1Nodes['徽章字'] = { ...v1Nodes['徽章字'], text: 'v1 徽章' };
const v2Snapshot = subtree('徽章');
nodes['徽章'].libraryPublication = { version: 2, publishedAt: '2026-12-04T12:40:00.000Z' };
nodes['徽章'].libraryVersions = [
  {
    version: 2,
    publishedAt: '2026-12-04T12:40:00.000Z',
    summary: '改动 1 层（徽章字）',
    fingerprint: 'v2',
    snapshot: v2Snapshot,
  },
  {
    version: 1,
    publishedAt: '2026-12-04T12:30:00.000Z',
    summary: '首次发布',
    fingerprint: 'v1',
    snapshot: v1Nodes,
  },
];

// —— 绑定变量的色块：导入新值后画布应刷新 ——
nodes['变量色块'] = {
  ...base('变量色块', 'frame', '变量色块', 'root-1', 500, 80, 420, 260),
  fills: solid('#FFFFFF'),
  cornerRadius: 18,
  children: ['主题块'],
};
nodes['主题块'] = {
  ...base('主题块', 'rect', '主题块', '变量色块', 28, 28, 364, 204),
  fills: solid('#F2B705'),
  cornerRadius: 18,
  variableBindings: { fill: 'var-brand' },
};
nodes['说明牌'] = {
  ...base('说明牌', 'frame', '说明牌', 'root-1', 60, 320, 860, 240),
  fills: solid('#FFFDF7'),
  strokes: [{ color: '#E2DDCE', opacity: 1, width: 1, dash: [], cap: 'butt', join: 'miter', align: 'inside' }],
  cornerRadius: 16,
  children: ['说明标题', '说明行'],
};
nodes['说明标题'] = text('说明标题', '说明标题', '说明牌', 28, 26, 700, 44, '第六批：库版本 / 变量导入导出 / 命名版本', '#221C00', 28);
nodes['说明行'] = text('说明行', '说明行', '说明牌', 28, 90, 780, 120,
  '徽章已有 v1（蓝底）与 v2（黄底）两次发布；变量「主题」有 Light/Dark 两个 Mode。', '#6B6558', 18);

const doc = {
  version: 1,
  name: '第六批验收',
  pages: [{ id: 'page-1', name: '页面 1', rootId: 'root-1', background: '#E9E8E4' }],
  nodes,
  assets: {},
  variables: {
    'col-theme': {
      id: 'col-theme',
      name: '主题',
      modes: [
        { id: 'mode-light', name: 'Light' },
        { id: 'mode-dark', name: 'Dark' },
      ],
      defaultModeId: 'mode-light',
      variables: {
        'var-brand': {
          id: 'var-brand', name: '主色', type: 'color', collectionId: 'col-theme',
          values: { 'mode-light': '#F2B705', 'mode-dark': '#FFD75E' },
        },
        'var-radius': {
          id: 'var-radius', name: '卡片圆角', type: 'number', collectionId: 'col-theme',
          values: { 'mode-light': 18, 'mode-dark': 10 },
        },
        'var-accent': {
          id: 'var-accent', name: '强调色', type: 'color', collectionId: 'col-theme',
          values: { 'mode-light': '#2563EB', 'mode-dark': '#60A5FA' },
          alias: 'var-brand',
        },
      },
    },
  },
  variableModes: { 'col-theme': 'mode-light' },
};
await writeFile(join(root, 'scene.json'), JSON.stringify(doc), 'utf8');
await writeFile(join(root, 'project.json'), JSON.stringify({
  format: 'groma', formatVersion: 1, name: '第六批验收',
  createdAt: Date.now(), updatedAt: Date.now(),
}, null, 2), 'utf8');
console.log(root);

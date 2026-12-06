import { mkdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = join(homedir(), 'Documents', 'Groma', '页面加载验收.groma');
await mkdir(root, { recursive: true });
await mkdir(join(root, 'assets'), { recursive: true });
await mkdir(join(root, 'exports'), { recursive: true });

const base = (id, type, name, parentId, x, y, w, h) => ({
  id, type, name, parentId, children: [], x, y, w, h,
  rotation: 0, opacity: 1, visible: true, locked: false, clipContent: false,
  fills: [], strokes: [], cornerRadius: 0,
});

const nodes = {};
nodes.root = base('root', 'page', '页面 1', null, 0, 0, 0, 0);
nodes.root.children = ['frame-a', 'frame-b'];
nodes['frame-a'] = {
  ...base('frame-a', 'frame', '首页', 'root', 0, 0, 520, 360),
  clipContent: true,
  fills: [{ type: 'solid', color: '#EAF2FF', opacity: 1 }],
  prototype: { targetId: 'frame-b', trigger: 'page-load', action: 'navigate', transition: 'dissolve' },
};
nodes['frame-a'].children = ['a-title'];
nodes['a-title'] = {
  ...base('a-title', 'text', '首页标题', 'frame-a', 48, 132, 420, 64),
  text: '首页正在加载', fontSize: 40, fontWeight: 700,
  fills: [{ type: 'solid', color: '#1D4ED8', opacity: 1 }],
  align: 'left', lineHeight: 1.2, letterSpacing: 0, paragraphSpacing: 0,
};
nodes['frame-b'] = {
  ...base('frame-b', 'frame', '详情', 'root', 580, 0, 520, 360),
  clipContent: true,
  fills: [{ type: 'solid', color: '#EAFBF1', opacity: 1 }],
};
nodes['frame-b'].children = ['b-title', 'b-card'];
nodes['b-title'] = {
  ...base('b-title', 'text', '详情标题', 'frame-b', 48, 96, 420, 56),
  text: '页面加载后自动到这里', fontSize: 30, fontWeight: 700,
  fills: [{ type: 'solid', color: '#047857', opacity: 1 }],
  align: 'left', lineHeight: 1.2, letterSpacing: 0, paragraphSpacing: 0,
};
nodes['b-card'] = {
  ...base('b-card', 'rect', '详情卡片', 'frame-b', 48, 176, 424, 120),
  fills: [{ type: 'solid', color: '#10B981', opacity: 1 }],
  cornerRadius: 20,
};

const doc = {
  version: 1,
  name: '页面加载验收',
  pages: [{ id: 'page-1', name: '页面 1', rootId: 'root', background: '#E9E8E4', guides: [] }],
  nodes,
  assets: {},
};
await writeFile(join(root, 'scene.json'), JSON.stringify(doc), 'utf8');
await writeFile(
  join(root, 'project.json'),
  JSON.stringify({ format: 'groma', formatVersion: 1, name: '页面加载验收', createdAt: Date.now(), updatedAt: Date.now() }, null, 2),
  'utf8',
);
console.log(root);

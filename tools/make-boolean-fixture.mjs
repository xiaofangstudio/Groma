import { mkdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = join(homedir(), 'Documents', 'Groma', '布尔验收.groma');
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
nodes['root-1'].children = ['board'];

nodes.board = {
  ...base('board', 'frame', '布尔测试板', 'root-1', 0, 0, 720, 520),
  fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
  children: ['rect-a', 'rect-b', 'circle-c'],
};
nodes['rect-a'] = {
  ...base('rect-a', 'rect', '矩形 A', 'board', 120, 120, 220, 180),
  fills: [{ type: 'solid', color: '#F2B705', opacity: 1 }],
};
nodes['rect-b'] = {
  ...base('rect-b', 'rect', '矩形 B', 'board', 260, 200, 220, 180),
  fills: [{ type: 'solid', color: '#1F2937', opacity: 1 }],
};
nodes['circle-c'] = {
  ...base('circle-c', 'ellipse', '圆形 C', 'board', 520, 100, 140, 140),
  fills: [{ type: 'solid', color: '#2563EB', opacity: 1 }],
};

const doc = {
  version: 1,
  name: '布尔验收',
  pages: [{ id: 'page-1', name: '页面 1', rootId: 'root-1', background: '#E9E8E4' }],
  nodes,
  assets: {},
};
await writeFile(join(root, 'scene.json'), JSON.stringify(doc), 'utf8');
await writeFile(join(root, 'project.json'), JSON.stringify({
  format: 'groma', formatVersion: 1, name: '布尔验收',
  createdAt: Date.now(), updatedAt: Date.now(),
}, null, 2), 'utf8');
console.log(root);

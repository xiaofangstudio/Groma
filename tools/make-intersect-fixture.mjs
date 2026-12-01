import { mkdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = join(homedir(), 'Documents', 'Groma', '交集验收.groma');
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
  ...base('board', 'frame', '交集板', 'root-1', 0, 0, 900, 640),
  fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
  children: ['ell-a', 'ell-b'],
};
nodes['ell-a'] = {
  ...base('ell-a', 'ellipse', '竖椭圆', 'board', 335, 150, 229, 337),
  fills: [{ type: 'solid', color: '#8E8E8E', opacity: 1 }],
};
nodes['ell-b'] = {
  ...base('ell-b', 'ellipse', '横椭圆', 'board', 335, 150, 229, 337),
  fills: [{ type: 'solid', color: '#8E8E8E', opacity: 1 }],
  rotation: 90,
};

const doc = {
  version: 1,
  name: '交集验收',
  pages: [{ id: 'page-1', name: '页面 1', rootId: 'root-1', background: '#E9E8E4' }],
  nodes,
  assets: {},
};
await writeFile(join(root, 'scene.json'), JSON.stringify(doc), 'utf8');
await writeFile(join(root, 'project.json'), JSON.stringify({
  format: 'groma', formatVersion: 1, name: '交集验收',
  createdAt: Date.now(), updatedAt: Date.now(),
}, null, 2), 'utf8');
console.log(root);

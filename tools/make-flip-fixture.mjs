import { mkdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = join(homedir(), 'Documents', 'Groma', '翻转验收.groma');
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
  ...base('board', 'frame', '翻转板', 'root-1', 0, 0, 760, 520),
  fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
  children: ['letter-f', 'corner-rect', 'turn-rect'],
};
nodes['letter-f'] = {
  ...base('letter-f', 'text', '字母 F', 'board', 90, 90, 220, 240),
  text: 'F',
  fontSize: 180,
  fontWeight: 700,
  fontFamily: 'Arial',
  fills: [{ type: 'solid', color: '#1F1B16', opacity: 1 }],
};
nodes['corner-rect'] = {
  ...base('corner-rect', 'rect', '缺角矩形', 'board', 360, 110, 240, 160),
  cornerRadii: [64, 0, 0, 0],
  fills: [{ type: 'solid', color: '#F2B705', opacity: 1 }],
};
nodes['turn-rect'] = {
  ...base('turn-rect', 'rect', '待旋转矩形', 'board', 120, 380, 300, 90),
  fills: [{ type: 'solid', color: '#8E8E8E', opacity: 1 }],
};

const doc = {
  version: 1,
  name: '翻转验收',
  pages: [{ id: 'page-1', name: '页面 1', rootId: 'root-1', background: '#E9E8E4' }],
  nodes,
  assets: {},
};
await writeFile(join(root, 'scene.json'), JSON.stringify(doc), 'utf8');
await writeFile(join(root, 'project.json'), JSON.stringify({
  format: 'groma', formatVersion: 1, name: '翻转验收',
  createdAt: Date.now(), updatedAt: Date.now(),
}, null, 2), 'utf8');
console.log(root);

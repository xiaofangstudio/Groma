import { mkdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = join(homedir(), 'Documents', 'Groma', '吸管验收.groma');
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
  ...base('board', 'frame', '吸管板', 'root-1', 80, 80, 440, 320),
  fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
  children: ['source', 'target', 'caption'],
};
nodes.source = {
  ...base('source', 'rect', '来源块', 'board', 40, 40, 120, 120),
  cornerRadius: 16,
  fills: [{ type: 'solid', color: '#27AE60', opacity: 1 }],
};
nodes.target = {
  ...base('target', 'rect', '目标卡', 'board', 240, 40, 160, 120),
  cornerRadius: 12,
  fills: [{ type: 'solid', color: '#D9D9D9', opacity: 1 }],
  strokes: [{ color: '#221C00', opacity: 1, width: 3, dash: [], cap: 'butt', join: 'miter' }],
};
nodes.caption = {
  ...base('caption', 'text', '文字', 'board', 40, 220, 320, 56),
  text: '吸管取色 Eyedropper',
  fontSize: 26,
  fontWeight: 700,
  fontFamily: 'Arial',
  fills: [{ type: 'solid', color: '#221C00', opacity: 1 }],
};

const doc = {
  version: 1,
  name: '吸管验收',
  pages: [{ id: 'page-1', name: '页面 1', rootId: 'root-1', background: '#E9E8E4' }],
  nodes,
  assets: {},
};
await writeFile(join(root, 'scene.json'), JSON.stringify(doc), 'utf8');
await writeFile(join(root, 'project.json'), JSON.stringify({
  format: 'groma', formatVersion: 1, name: '吸管验收',
  createdAt: Date.now(), updatedAt: Date.now(),
}, null, 2), 'utf8');
console.log(root);

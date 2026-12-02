import { mkdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = join(homedir(), 'Documents', 'Groma', '十项批量验收.groma');
await rm(root, { recursive: true, force: true });
await mkdir(root, { recursive: true });
await mkdir(join(root, 'assets'), { recursive: true });
await mkdir(join(root, 'exports'), { recursive: true });

const base = (id, type, name, parentId, x, y, w, h) => ({
  id, type, name, parentId, children: [], x, y, w, h,
  rotation: 0, opacity: 1, visible: true, locked: false, clipContent: false,
  fills: [], strokes: [], cornerRadius: 0,
});
const solid = (color) => [{ type: 'solid', color, opacity: 1 }];

const nodes = {};
nodes['root-1'] = base('root-1', 'page', '页面 1', null, 0, 0, 0, 0);
nodes['root-1'].children = ['board'];
nodes.board = {
  ...base('board', 'frame', '批量板', 'root-1', 80, 80, 560, 380),
  fills: solid('#FFFFFF'),
  children: ['gold-a', 'gold-b', 'ink', 'fraction', 'rotate', 'tidy-a', 'tidy-b', 'tidy-c'],
};
nodes['gold-a'] = { ...base('gold-a', 'rect', '金色 A', 'board', 20, 20, 80, 60), cornerRadius: 12, fills: solid('#F2B705') };
nodes['gold-b'] = { ...base('gold-b', 'rect', '金色 B', 'board', 140, 20, 80, 60), cornerRadius: 12, fills: solid('#F2B705') };
nodes.ink = { ...base('ink', 'rect', '墨色卡', 'board', 260, 20, 80, 60), cornerRadius: 12, fills: solid('#221C00') };
nodes.fraction = { ...base('fraction', 'rect', '小数卡', 'board', 40.4, 120.6, 80.5, 60.2), cornerRadius: 10, fills: solid('#4B8BF5') };
nodes.rotate = { ...base('rotate', 'rect', '旋转卡', 'board', 300, 120, 100, 60), cornerRadius: 10, fills: solid('#E85D5D') };
nodes['tidy-a'] = { ...base('tidy-a', 'rect', '整理 A', 'board', 20, 250, 60, 50), cornerRadius: 10, fills: solid('#8E7CC3') };
nodes['tidy-b'] = { ...base('tidy-b', 'rect', '整理 B', 'board', 100, 250, 60, 50), cornerRadius: 10, fills: solid('#6AA84F') };
nodes['tidy-c'] = { ...base('tidy-c', 'rect', '整理 C', 'board', 240, 250, 60, 50), cornerRadius: 10, fills: solid('#E69138') };

const doc = {
  version: 1,
  name: '十项批量验收',
  pages: [{ id: 'page-1', name: '页面 1', rootId: 'root-1', background: '#E9E8E4' }],
  nodes,
  assets: {},
};
await writeFile(join(root, 'scene.json'), JSON.stringify(doc), 'utf8');
await writeFile(join(root, 'project.json'), JSON.stringify({
  format: 'groma', formatVersion: 1, name: '十项批量验收',
  createdAt: Date.now(), updatedAt: Date.now(),
}, null, 2), 'utf8');
console.log(root);

import { mkdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = join(homedir(), 'Documents', 'Groma', '第五批验收.groma');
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
const dropShadow = (spread) => [
  { type: 'drop-shadow', x: 0, y: 12, blur: 24, spread, color: '#221C00', opacity: 0.34, visible: true },
];

const nodes = {};
nodes['root-1'] = base('root-1', 'page', '页面 1', null, 0, 0, 0, 0);
const boardChildren = ['扩散零', '扩散外', '扩散内', '内阴影扩散', '扩散实心'];
nodes['root-1'].children = ['阴影板', '画板A', '画板B', '画板C', '画板D', '画板E'];

nodes['阴影板'] = {
  ...base('阴影板', 'frame', '阴影板', 'root-1', 60, 60, 720, 520),
  fills: solid('#F7F5EE'),
  children: boardChildren,
  cornerRadius: 8,
};

nodes['扩散零'] = {
  ...base('扩散零', 'rect', '扩散零', '阴影板', 60, 60, 160, 90),
  fills: solid('#FFFFFF'),
  cornerRadius: 14,
  effects: dropShadow(0),
};
nodes['扩散外'] = {
  ...base('扩散外', 'rect', '扩散外', '阴影板', 280, 60, 160, 90),
  fills: solid('#FFFFFF'),
  cornerRadius: 14,
  effects: dropShadow(26),
};
nodes['扩散内'] = {
  ...base('扩散内', 'rect', '扩散内', '阴影板', 500, 60, 160, 90),
  fills: solid('#FFFFFF'),
  cornerRadius: 14,
  effects: dropShadow(-14),
};
nodes['内阴影扩散'] = {
  ...base('内阴影扩散', 'rect', '内阴影扩散', '阴影板', 60, 240, 220, 120),
  fills: solid('#F2B705'),
  cornerRadius: 18,
  effects: [
    { type: 'inner-shadow', x: 0, y: 6, blur: 14, spread: 12, color: '#221C00', opacity: 0.35, visible: true },
  ],
};
nodes['扩散实心'] = {
  ...base('扩散实心', 'rect', '扩散实心', '阴影板', 500, 240, 160, 120),
  fills: solid('#221C00'),
  cornerRadius: 14,
  effects: dropShadow(18),
};

const palette = ['#4B8BF5', '#00A06A', '#E85D5D', '#8E7CC3', '#CBD8EC'];
for (let i = 0; i < 5; i += 1) {
  const id = `画板${'ABCDE'[i]}`;
  nodes[id] = {
    ...base(id, 'frame', id, 'root-1', 840 + i * 340, 60, 300, 400),
    fills: solid(i % 2 === 0 ? '#FFFDF7' : '#FBF9F4'),
    cornerRadius: 10,
    children: [`色块${'ABCDE'[i]}`],
  };
  nodes[`色块${'ABCDE'[i]}`] = {
    ...base(`色块${'ABCDE'[i]}`, 'rect', `色块${'ABCDE'[i]}`, id, 30, 30, 240, 200),
    fills: solid(palette[i]),
    cornerRadius: 16,
  };
}

const doc = {
  version: 1,
  name: '第五批验收',
  pages: [{ id: 'page-1', name: '页面 1', rootId: 'root-1', background: '#E9E8E4' }],
  nodes,
  assets: {},
};
await writeFile(join(root, 'scene.json'), JSON.stringify(doc), 'utf8');
await writeFile(join(root, 'project.json'), JSON.stringify({
  format: 'groma', formatVersion: 1, name: '第五批验收',
  createdAt: Date.now(), updatedAt: Date.now(),
}, null, 2), 'utf8');
console.log(root);

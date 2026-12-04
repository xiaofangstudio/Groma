import { mkdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = join(homedir(), 'Documents', 'Groma', '第四批验收.groma');
await rm(root, { recursive: true, force: true });
await mkdir(root, { recursive: true });
await mkdir(join(root, 'assets'), { recursive: true });
await mkdir(join(root, 'exports'), { recursive: true });

const base = (id, type, name, parentId, x, y, w, h) => ({
  id, type, name, parentId, children: [], x, y, w, h,
  rotation: 0, opacity: 1, visible: true, locked: false, clipContent: false,
  fills: [], strokes: [], effects: [], cornerRadius: 0,
});
const solid = (color, extra = {}) => [{ type: 'solid', color, opacity: 1, ...extra }];
const pattern = (kind, size, gap, angle, fg, bg) => [{
  type: 'pattern', color: fg, opacity: 1,
  patternKind: kind, patternSize: size, patternGap: gap, patternAngle: angle, background: bg,
}];

const nodes = {};
nodes['root-1'] = base('root-1', 'page', '页面 1', null, 0, 0, 0, 0);
nodes['root-1'].children = ['board'];
nodes.board = {
  ...base('board', 'frame', '第四板', 'root-1', 80, 80, 760, 560),
  fills: solid('#F7F5EE'),
  children: ['羽化组', '扩边组', '收边组', '图案圆点', '图案网格', '图案斜纹', '图案棋盘'],
};

// 羽化：圆形蒙版边缘柔化
nodes['羽化组'] = { ...base('羽化组', 'frame', '羽化组', 'board', 40, 36, 220, 200), children: ['羽化蒙版', '羽化内容'] };
nodes['羽化蒙版'] = {
  ...base('羽化蒙版', 'rect', '羽化蒙版', '羽化组', 30, 20, 160, 160),
  cornerRadius: 80,
  isMask: true,
  maskFeather: 14,
  fills: solid('#E6E1D3'),
};
nodes['羽化内容'] = {
  ...base('羽化内容', 'rect', '羽化内容', '羽化组', 0, 0, 220, 200),
  fills: solid('#00A06A'),
};

// 扩展：正数外扩
nodes['扩边组'] = { ...base('扩边组', 'frame', '扩边组', 'board', 290, 36, 220, 200), children: ['扩边蒙版', '扩边内容'] };
nodes['扩边蒙版'] = {
  ...base('扩边蒙版', 'rect', '扩边蒙版', '扩边组', 50, 40, 120, 120),
  cornerRadius: 24,
  isMask: true,
  maskExpand: 22,
  fills: solid('#CBD8EC'),
};
nodes['扩边内容'] = { ...base('扩边内容', 'rect', '扩边内容', '扩边组', 0, 0, 220, 200), fills: solid('#4B8BF5') };

// 收缩：负数内收
nodes['收边组'] = { ...base('收边组', 'frame', '收边组', 'board', 540, 36, 200, 200), children: ['收边蒙版', '收边内容'] };
nodes['收边蒙版'] = {
  ...base('收边蒙版', 'rect', '收边蒙版', '收边组', 30, 30, 140, 140),
  cornerRadius: 18,
  isMask: true,
  maskExpand: -18,
  fills: solid('#C9E6D8'),
};
nodes['收边内容'] = { ...base('收边内容', 'rect', '收边内容', '收边组', 0, 0, 200, 200), fills: solid('#00A06A') };

nodes['图案圆点'] = {
  ...base('图案圆点', 'rect', '图案圆点', 'board', 40, 290, 200, 110),
  fills: pattern('dots', 26, 10, 0, '#F2B705', '#221C00'),
};
nodes['图案网格'] = {
  ...base('图案网格', 'rect', '图案网格', 'board', 260, 290, 200, 110),
  fills: pattern('grid', 28, 3, 0, '#221C00', '#F7F5EE'),
};
nodes['图案斜纹'] = {
  ...base('图案斜纹', 'rect', '图案斜纹', 'board', 480, 290, 200, 110),
  fills: pattern('diagonal', 24, 8, 0, '#4B8BF5', '#FFFFFF'),
};
nodes['图案棋盘'] = {
  ...base('图案棋盘', 'rect', '图案棋盘', 'board', 40, 420, 200, 110),
  fills: pattern('checks', 32, 4, 12, '#8E7CC3', '#FFFFFF'),
};

const doc = {
  version: 1,
  name: '第四批验收',
  pages: [{ id: 'page-1', name: '页面 1', rootId: 'root-1', background: '#E9E8E4' }],
  nodes,
  assets: {},
};
await writeFile(join(root, 'scene.json'), JSON.stringify(doc), 'utf8');
await writeFile(join(root, 'project.json'), JSON.stringify({
  format: 'groma', formatVersion: 1, name: '第四批验收',
  createdAt: Date.now(), updatedAt: Date.now(),
}, null, 2), 'utf8');
console.log(root);

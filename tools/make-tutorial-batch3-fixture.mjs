import { mkdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = join(homedir(), 'Documents', 'Groma', '第三批验收.groma');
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
const stroke = (color, width = 2) => [{ color, opacity: 1, width, dash: [], cap: 'butt', join: 'miter', align: 'center' }];
const gradient = (a, b) => [{
  type: 'linear', color: a, opacity: 1,
  x1: 0, y1: 0, x2: 90, y2: 0,
  stops: [{ offset: 0, color: a, opacity: 1 }, { offset: 1, color: b, opacity: 1 }],
}];

const nodes = {};
nodes['root-1'] = base('root-1', 'page', '页面 1', null, 0, 0, 0, 0);
nodes['root-1'].children = ['board', '外一', '外二'];
nodes.board = {
  ...base('board', 'frame', '第三板', 'root-1', 80, 80, 700, 620),
  fills: solid('#FFFFFF'),
  children: [
    '色调甲', '色调乙', '色调丙', '色调丁', '色调隐',
    '同文标题', '同文标题二', '同文副标题',
    'master', 'instance-a', 'instance-b',
  ],
};
nodes['色调甲'] = { ...base('色调甲', 'rect', '色调甲', 'board', 24, 24, 90, 60), fills: solid('#F2B705') };
nodes['色调乙'] = { ...base('色调乙', 'rect', '色调乙', 'board', 130, 24, 90, 60), fills: solid('#F2B705') };
nodes['色调丙'] = { ...base('色调丙', 'rect', '色调丙', 'board', 236, 24, 90, 60), fills: solid('#FFFFFF'), strokes: stroke('#F2B705') };
nodes['色调丁'] = { ...base('色调丁', 'rect', '色调丁', 'board', 342, 24, 90, 60), fills: gradient('#F2B705', '#221C00') };
nodes['色调隐'] = { ...base('色调隐', 'rect', '色调隐', 'board', 448, 24, 90, 60), fills: solid('#F2B705', { visible: false }) };

nodes['同文标题'] = {
  ...base('同文标题', 'text', '同文标题', 'board', 24, 120, 200, 36),
  fills: solid('#221C00'), text: '同款标题', fontFamily: 'Inter', fontWeight: 700, italic: false, fontSize: 20,
};
nodes['同文标题二'] = {
  ...base('同文标题二', 'text', '同文标题二', 'board', 24, 164, 200, 36),
  fills: solid('#221C00'), text: '同款标题', fontFamily: 'Inter', fontWeight: 700, italic: false, fontSize: 20,
};
nodes['同文副标题'] = {
  ...base('同文副标题', 'text', '同文副标题', 'board', 24, 208, 220, 32),
  fills: solid('#6B665C'), text: '同款标题·说明', fontFamily: 'Inter', fontWeight: 400, italic: false, fontSize: 16,
};

nodes.master = {
  ...base('master', 'frame', '主卡', 'board', 24, 270, 140, 96),
  fills: solid('#F7F5EE'),
  isComponent: true,
  children: ['主卡底', '主卡条'],
};
nodes['主卡底'] = { ...base('主卡底', 'rect', '主卡底', 'master', 10, 10, 100, 36), fills: solid('#4B8BF5') };
nodes['主卡条'] = { ...base('主卡条', 'rect', '主卡条', 'master', 10, 56, 100, 18), fills: solid('#221C00') };

nodes['instance-a'] = {
  ...base('instance-a', 'frame', '甲卡', 'board', 200, 270, 140, 96),
  fills: solid('#F7F5EE'),
  componentOf: 'master',
  instanceOverrides: { '0': { fills: solid('#E85D5D') } },
  children: ['甲卡底', '甲卡条'],
};
nodes['甲卡底'] = { ...base('甲卡底', 'rect', '主卡底', 'instance-a', 10, 10, 100, 36), fills: solid('#E85D5D') };
nodes['甲卡条'] = { ...base('甲卡条', 'rect', '主卡条', 'instance-a', 10, 56, 100, 18), fills: solid('#221C00') };

nodes['instance-b'] = {
  ...base('instance-b', 'frame', '乙卡', 'board', 380, 270, 140, 96),
  fills: solid('#F7F5EE'),
  componentOf: 'master',
  children: ['乙卡底', '乙卡条'],
};
nodes['乙卡底'] = { ...base('乙卡底', 'rect', '主卡底', 'instance-b', 10, 10, 100, 36), fills: solid('#4B8BF5') };
nodes['乙卡条'] = { ...base('乙卡条', 'rect', '主卡条', 'instance-b', 10, 56, 100, 18), fills: solid('#221C00') };

nodes['外一'] = { ...base('外一', 'rect', '外一', 'root-1', 820, 100, 110, 70), fills: solid('#8E7CC3') };
nodes['外二'] = { ...base('外二', 'text', '外二', 'root-1', 820, 200, 160, 34), fills: solid('#221C00'), text: '同款标题', fontFamily: 'Inter', fontWeight: 400, italic: false, fontSize: 20 };

const doc = {
  version: 1,
  name: '第三批验收',
  pages: [{ id: 'page-1', name: '页面 1', rootId: 'root-1', background: '#E9E8E4' }],
  nodes,
  assets: {},
};
await writeFile(join(root, 'scene.json'), JSON.stringify(doc), 'utf8');
await writeFile(join(root, 'project.json'), JSON.stringify({
  format: 'groma', formatVersion: 1, name: '第三批验收',
  createdAt: Date.now(), updatedAt: Date.now(),
}, null, 2), 'utf8');
console.log(root);

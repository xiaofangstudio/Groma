import { mkdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = join(homedir(), 'Documents', 'Groma', '第二批验收.groma');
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
const stroke = (color, width) => [{ color, opacity: 1, width, dash: [], cap: 'butt', join: 'miter', align: 'center' }];
const shadow = (blur) => [{ type: 'drop-shadow', x: 0, y: 4, blur, color: '#000000', opacity: 0.3, visible: true }];

const nodes = {};
nodes['root-1'] = base('root-1', 'page', '页面 1', null, 0, 0, 0, 0);
nodes['root-1'].children = ['board', '外一', '外二', '外三'];
nodes.board = {
  ...base('board', 'frame', '验收板', 'root-1', 80, 80, 640, 560),
  fills: solid('#FFFFFF'),
  children: [
    'source', 'target',
    'stroke-a', 'stroke-b', 'stroke-c',
    'effect-a', 'effect-b', 'effect-c',
    'title-a', 'title-b', 'body-c',
    'match-1', 'match-2',
    'group', 'order-a', 'order-b', 'order-c',
  ],
};
nodes.source = { ...base('source', 'rect', '源块', 'board', 20, 20, 100, 70), cornerRadius: 12, fills: solid('#F2B705') };
nodes.target = { ...base('target', 'rect', '目标块', 'board', 160, 20, 100, 70), cornerRadius: 6, fills: solid('#4B8BF5') };
nodes['stroke-a'] = { ...base('stroke-a', 'rect', '描边甲', 'board', 20, 120, 80, 60), fills: solid('#FFFFFF'), strokes: stroke('#221C00', 2) };
nodes['stroke-b'] = { ...base('stroke-b', 'rect', '描边乙', 'board', 120, 120, 80, 60), fills: solid('#E9E8E4'), strokes: stroke('#221C00', 2) };
nodes['stroke-c'] = { ...base('stroke-c', 'rect', '描边丙', 'board', 220, 120, 80, 60), fills: solid('#FFFFFF'), strokes: stroke('#221C00', 1) };
nodes['effect-a'] = { ...base('effect-a', 'rect', '效果甲', 'board', 20, 210, 80, 60), fills: solid('#FFFFFF'), effects: shadow(12) };
nodes['effect-b'] = { ...base('effect-b', 'rect', '效果乙', 'board', 120, 210, 80, 60), fills: solid('#E9E8E4'), effects: shadow(12) };
nodes['effect-c'] = { ...base('effect-c', 'rect', '效果丙', 'board', 220, 210, 80, 60), fills: solid('#FFFFFF'), effects: shadow(4) };
nodes['title-a'] = { ...base('title-a', 'text', '标题甲', 'board', 20, 300, 140, 34), fills: solid('#221C00'), text: '标题甲', fontFamily: 'Inter', fontWeight: 700, italic: false, fontSize: 20 };
nodes['title-b'] = { ...base('title-b', 'text', '标题乙', 'board', 180, 300, 140, 34), fills: solid('#221C00'), text: '标题乙', fontFamily: 'Inter', fontWeight: 700, italic: false, fontSize: 20 };
nodes['body-c'] = { ...base('body-c', 'text', '正文丙', 'board', 340, 300, 160, 34), fills: solid('#221C00'), text: '正文丙', fontFamily: 'Inter', fontWeight: 400, italic: false, fontSize: 20 };
nodes['match-1'] = { ...base('match-1', 'rect', '匹配卡', 'board', 20, 370, 60, 50), fills: solid('#8E7CC3') };
nodes['match-2'] = { ...base('match-2', 'rect', '匹配卡', 'board', 100, 370, 60, 50), fills: solid('#6AA84F') };
nodes.group = {
  ...base('group', 'frame', '小组', 'board', 260, 360, 160, 160),
  fills: solid('#F7F5EE'),
  children: ['子块甲', '子块乙', '子块丙'],
};
nodes['子块甲'] = { ...base('子块甲', 'rect', '子块甲', 'group', 12, 12, 60, 36), fills: solid('#F2B705') };
nodes['子块乙'] = { ...base('子块乙', 'rect', '子块乙', 'group', 12, 60, 60, 36), fills: solid('#4B8BF5') };
nodes['子块丙'] = { ...base('子块丙', 'rect', '子块丙', 'group', 12, 108, 60, 36), fills: solid('#E85D5D') };
nodes['order-a'] = { ...base('order-a', 'rect', '顺序甲', 'board', 20, 460, 60, 50), fills: solid('#F2B705') };
nodes['order-b'] = { ...base('order-b', 'rect', '顺序乙', 'board', 100, 460, 60, 50), fills: solid('#4B8BF5') };
nodes['order-c'] = { ...base('order-c', 'rect', '顺序丙', 'board', 180, 460, 60, 50), fills: solid('#E85D5D') };
nodes['外一'] = { ...base('外一', 'rect', '外一', 'root-1', 800, 80, 100, 70), fills: solid('#F2B705') };
nodes['外二'] = { ...base('外二', 'rect', '外二', 'root-1', 800, 180, 100, 70), fills: solid('#4B8BF5') };
nodes['外三'] = { ...base('外三', 'rect', '外三', 'root-1', 800, 280, 100, 70), fills: solid('#E85D5D') };

const doc = {
  version: 1,
  name: '第二批验收',
  pages: [{ id: 'page-1', name: '页面 1', rootId: 'root-1', background: '#E9E8E4' }],
  nodes,
  assets: {},
};
await writeFile(join(root, 'scene.json'), JSON.stringify(doc), 'utf8');
await writeFile(join(root, 'project.json'), JSON.stringify({
  format: 'groma', formatVersion: 1, name: '第二批验收',
  createdAt: Date.now(), updatedAt: Date.now(),
}, null, 2), 'utf8');
console.log(root);

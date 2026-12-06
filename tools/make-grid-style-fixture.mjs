import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const source = 'C:/Users/ASUS/Documents/Groma/间距验收.groma';
const root = 'C:/Users/ASUS/Documents/Groma/网格样式验收.groma';
mkdirSync(`${root}/assets`, { recursive: true });
mkdirSync(`${root}/exports`, { recursive: true });
mkdirSync(`${root}/snapshots`, { recursive: true });

const scene = JSON.parse(readFileSync(`${source}/scene.json`, 'utf8'));
scene.name = '网格样式验收';
scene.styles = {};
scene.nodes['frame-1'].name = '12 列源画板';
scene.nodes['frame-1'].layoutGrids = [
  { id: 'grid-1', type: 'columns', visible: true, color: '#FF5A5F', opacity: 0.18, count: 12, gutter: 16, margin: 24, sectionSize: 8 },
];

const frame2 = structuredClone(scene.nodes['frame-1']);
frame2.id = 'frame-2';
frame2.name = '待套用画板';
frame2.x = 1000;
frame2.y = 80;
frame2.w = 600;
frame2.h = 400;
frame2.children = ['cell-7'];
frame2.layoutGrids = [];
frame2.fills = [{ type: 'solid', color: '#FFFFFF', opacity: 1 }];
delete frame2.link;
delete frame2.styleRefs;
scene.nodes['frame-2'] = frame2;
scene.nodes['cell-7'] = {
  ...structuredClone(scene.nodes['cell-1']),
  id: 'cell-7',
  name: '占位卡片',
  parentId: 'frame-2',
  x: 24,
  y: 24,
  w: 220,
  h: 100,
  fills: [{ type: 'solid', color: '#2563EB', opacity: 1 }],
};
scene.nodes['root'].children.push('frame-2');
scene.assets = {};
scene.guides = [];
writeFileSync(`${root}/scene.json`, JSON.stringify(scene));

writeFileSync(
  `${root}/project.json`,
  JSON.stringify(
    { format: 'groma', formatVersion: 1, name: '网格样式验收', createdAt: Date.now(), updatedAt: Date.now() },
    null,
    2,
  ),
);
console.log(root);

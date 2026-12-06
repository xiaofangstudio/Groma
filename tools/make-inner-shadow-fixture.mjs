import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = 'C:/Users/ASUS/Documents/Groma/内阴影验收.groma';
mkdirSync(`${root}/assets`, { recursive: true });
mkdirSync(`${root}/exports`, { recursive: true });
mkdirSync(`${root}/snapshots`, { recursive: true });

const scene = JSON.parse(readFileSync('C:/Users/ASUS/Documents/Groma/间距验收.groma/scene.json', 'utf8'));
scene.name = '内阴影验收';
scene.nodes['frame-1'].name = '内阴影验收';
scene.nodes['frame-1'].link = 'https://github.com/xiaofang/groma/issues/42';
scene.nodes['cell-1'].name = '内阴影方块';
scene.nodes['cell-1'].cornerRadius = 28;
scene.nodes['cell-1'].effects = [
  { type: 'inner-shadow', x: 0, y: 10, blur: 16, spread: 10, color: '#000000', opacity: 0.75, visible: true },
];
scene.nodes['cell-2'].name = '外投影对照';
scene.nodes['cell-2'].effects = [
  { type: 'drop-shadow', x: 0, y: 10, blur: 20, spread: 2, color: '#0B1B3A', opacity: 0.35, visible: true },
];
scene.assets = {};
writeFileSync(`${root}/scene.json`, JSON.stringify(scene));

writeFileSync(
  `${root}/project.json`,
  JSON.stringify(
    { format: 'groma', formatVersion: 1, name: '内阴影验收', createdAt: Date.now(), updatedAt: Date.now() },
    null,
    2,
  ),
);
console.log(root);

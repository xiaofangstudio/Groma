import { readFileSync, writeFileSync } from 'node:fs';

const root = 'C:/Users/ASUS/Documents/Groma/样式命名空间验收.groma';
const scene = JSON.parse(readFileSync(`${root}/scene.json`, 'utf8'));
scene.name = '样式命名空间验收';
const existing = Object.values(scene.styles)[0];
if (!existing) throw new Error('缺少网格样式');
const baseGrid = structuredClone(existing.layoutGrids[0]);
existing.name = '布局/网格/十二列';

const variants = [
  ['style-ns-b', '布局/网格/八列', 8],
  ['style-ns-c', '营销/落地页/十二列', 12],
  ['style-ns-d', '旧版栅格', 6],
];
for (const [id, name, count] of variants) {
  scene.styles[id] = {
    id,
    name,
    kind: 'grid',
    layoutGrids: [{ ...structuredClone(baseGrid), id: `${id}-grid`, count }],
  };
}
writeFileSync(`${root}/scene.json`, JSON.stringify(scene));

const project = JSON.parse(readFileSync(`${root}/project.json`, 'utf8'));
project.name = '样式命名空间验收';
project.updatedAt = Date.now();
writeFileSync(`${root}/project.json`, JSON.stringify(project, null, 2));
console.log(root);

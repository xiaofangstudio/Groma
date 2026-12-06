import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = 'C:/Users/ASUS/Documents/Groma/批量发布验收.groma';
for (const name of ['assets', 'exports', 'snapshots']) mkdirSync(join(dir, name), { recursive: true });

const node = (id, type, name, parentId, x, y, w, h, extra = {}) => ({
  id,
  type,
  name,
  parentId,
  children: [],
  x,
  y,
  w,
  h,
  rotation: 0,
  opacity: 1,
  visible: true,
  locked: false,
  clipContent: false,
  fills: [],
  strokes: [],
  cornerRadius: 0,
  ...extra,
});

const root = node('root-batch', 'page', '组件页', null, 0, 0, 0, 0);
root.children = ['batch-primary', 'batch-ghost'];
const primary = node('batch-primary', 'frame', '主按钮', 'root-batch', 80, 80, 220, 64, {
  isComponent: true,
  fills: [{ type: 'solid', color: '#2563EB', opacity: 1 }],
  cornerRadius: 16,
  clipContent: true,
});
primary.children = ['batch-primary-label'];
const primaryLabel = node('batch-primary-label', 'text', '按钮文字', 'batch-primary', 24, 20, 172, 24, {
  text: '发布我',
  fontSize: 16,
  fontWeight: 600,
  fontFamily: 'Inter',
  fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
  align: 'center',
});
const ghost = node('batch-ghost', 'frame', '次按钮', 'root-batch', 80, 180, 220, 64, {
  isComponent: true,
  fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
  strokes: [{ color: '#2563EB', opacity: 1, width: 1.5, dash: [], cap: 'butt', join: 'miter' }],
  cornerRadius: 16,
  clipContent: true,
});
ghost.children = ['batch-ghost-label'];
const ghostLabel = node('batch-ghost-label', 'text', '按钮文字', 'batch-ghost', 24, 20, 172, 24, {
  text: '也发布我',
  fontSize: 16,
  fontWeight: 600,
  fontFamily: 'Inter',
  fills: [{ type: 'solid', color: '#2563EB', opacity: 1 }],
  align: 'center',
});

const scene = {
  version: 1,
  name: '批量发布验收',
  pages: [{ id: 'page-batch', name: '组件页', rootId: 'root-batch', background: '#E9E8E4' }],
  nodes: {
    'root-batch': root,
    'batch-primary': primary,
    'batch-primary-label': primaryLabel,
    'batch-ghost': ghost,
    'batch-ghost-label': ghostLabel,
  },
  assets: {},
  styles: {},
  styleOrder: [],
  variables: {},
  variableModes: {},
};

writeFileSync(join(dir, 'scene.json'), JSON.stringify(scene, null, 2));
writeFileSync(
  join(dir, 'project.json'),
  JSON.stringify(
    { format: 'groma', formatVersion: 1, name: '批量发布验收', createdAt: Date.now(), updatedAt: Date.now() },
    null,
    2,
  ),
);
console.log(dir);

import { mkdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = join(homedir(), 'Documents', 'Groma', '行距验收.groma');
await mkdir(root, { recursive: true });
await mkdir(join(root, 'assets'), { recursive: true });
await mkdir(join(root, 'exports'), { recursive: true });

const base = (id, type, name, parentId, x, y, w, h) => ({
  id, type, name, parentId, children: [], x, y, w, h,
  rotation: 0, opacity: 1, visible: true, locked: false, clipContent: false,
  fills: [], strokes: [], cornerRadius: 0,
});

const nodes = {};
nodes.root = base('root', 'page', '页面 1', null, 0, 0, 0, 0);
nodes.root.children = ['frame-1'];
nodes['frame-1'] = {
  ...base('frame-1', 'frame', '网格行距验收', 'root', 0, 0, 900, 620),
  clipContent: true,
  fills: [{ type: 'solid', color: '#F6F4EF', opacity: 1 }],
  layout: {
    mode: 'grid',
    gap: 16,
    rowGap: 64,
    gridColumns: 3,
    padding: { top: 40, right: 40, bottom: 40, left: 40 },
    align: 'start',
    justify: 'start',
    hug: false,
    hugWidth: false,
    hugHeight: true,
  },
};
nodes['frame-1'].children = [];
const colors = ['#2563EB', '#0EA5E9', '#6366F1', '#F2B705', '#16A34A', '#DC2626'];
for (let i = 0; i < 6; i += 1) {
  const id = `cell-${i + 1}`;
  nodes[id] = {
    ...base(id, 'rect', `格子 ${i + 1}`, 'frame-1', 40 + (i % 3) * 236, 40 + Math.floor(i / 3) * 164, 220, 100),
    fills: [{ type: 'solid', color: colors[i], opacity: 1 }],
    cornerRadius: 16,
  };
  nodes['frame-1'].children.push(id);
}

nodes['cell-1'].visible = false;
nodes['cell-2'].locked = true;

const doc = {  version: 1,
  name: '行距验收',
  pages: [{ id: 'page-1', name: '页面 1', rootId: 'root', background: '#E9E8E4', guides: [
    { axis: 'x', position: 200 },
    { axis: 'x', position: 700 },
    { axis: 'y', position: 300 },
    { axis: 'y', position: 520 },
  ] }],
  nodes,
  assets: {},
};
await writeFile(join(root, 'scene.json'), JSON.stringify(doc), 'utf8');
await writeFile(
  join(root, 'project.json'),
  JSON.stringify({ format: 'groma', formatVersion: 1, name: '行距验收', createdAt: Date.now(), updatedAt: Date.now() }, null, 2),
  'utf8',
);
console.log(root);

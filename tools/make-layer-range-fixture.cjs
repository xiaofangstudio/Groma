const fs = require('fs');
const path = require('path');

const dir = 'C:\\Users\\ASUS\\Documents\\Groma\\图层范围选验收.groma';
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
fs.mkdirSync(path.join(dir, 'snapshots'), { recursive: true });

const node = (o) => ({
  id: o.id,
  type: o.type,
  name: o.name,
  parentId: o.parentId,
  children: o.children ?? [],
  x: o.x ?? 0,
  y: o.y ?? 0,
  w: o.w ?? 100,
  h: o.h ?? 40,
  rotation: 0,
  opacity: 1,
  visible: true,
  locked: false,
  clipContent: false,
  fills: o.fills ?? [],
  strokes: o.strokes ?? [],
  cornerRadius: o.cornerRadius ?? 0,
  ...(o.rest ?? {}),
});

const solid = (color) => [{ type: 'solid', color, opacity: 1 }];
const colors = ['#2E6BE6', '#2BB673', '#E8A33D', '#B0563C'];

const blocks = colors.map((color, i) =>
  node({
    id: `blk-${i + 1}`,
    type: 'rect',
    name: `方块 ${'一二三四'[i]}`,
    parentId: 'root-a',
    x: 40 + i * 100,
    y: 96,
    w: 80,
    h: 80,
    cornerRadius: 18,
    fills: solid(color),
  }),
);

const scene = {
  version: 1,
  name: '图层范围选验收',
  pages: [{ id: 'page-a', name: '范围选页', rootId: 'root-a', background: '#E9E8E4' }],
  nodes: {
    'root-a': node({
      id: 'root-a', type: 'page', name: '范围选页', parentId: null,
      children: ['hint', 'blk-1', 'blk-2', 'blk-3', 'blk-4'],
    }),
    hint: node({
      id: 'hint', type: 'text', name: '说明', parentId: 'root-a',
      x: 40, y: 30, w: 700, h: 34,
      fills: solid('#221C00'),
      rest: { text: '点击「方块 一」→ Shift 点击「方块 四」→ 四层整段选中', fontSize: 18, fontWeight: 600, align: 'left' },
    }),
    ...Object.fromEntries(blocks.map((b) => [b.id, b])),
  },
  selection: [],
  currentPageId: 'page-a',
};

fs.writeFileSync(path.join(dir, 'scene.json'), JSON.stringify(scene, null, 2));
fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ name: '图层范围选验收', createdAt: new Date().toISOString() }, null, 2));
console.log('WROTE', dir, Object.keys(scene.nodes).length, 'nodes');

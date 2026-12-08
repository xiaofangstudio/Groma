const fs = require('fs');
const path = require('path');

const dir = 'C:\\Users\\ASUS\\Documents\\Groma\\虚线偏移验收.groma';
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
const dashed = (offset) => [
  { color: '#2E6BE6', opacity: 1, width: 3, dash: [10, 6], cap: 'butt', join: 'round', align: 'inside', ...(offset ? { dashOffset: offset } : {}) },
];

const scene = {
  version: 1,
  name: '虚线偏移验收',
  pages: [{ id: 'page-a', name: '虚线页', rootId: 'root-a', background: '#E9E8E4' }],
  styles: {},
  nodes: {
    'root-a': node({ id: 'root-a', type: 'page', name: '虚线页', parentId: null, children: ['board'] }),
    board: node({
      id: 'board', type: 'frame', name: '主画板', parentId: 'root-a',
      x: 40, y: 50, w: 740, h: 380, clipContent: true,
      fills: solid('#FFFFFF'),
      children: ['title', 'hint', 'd0', 'd6', 'd14', 'l0', 'l6', 'l14'],
    }),
    title: node({
      id: 'title', type: 'text', name: '标题', parentId: 'board',
      x: 32, y: 24, w: 520, h: 40,
      fills: solid('#1B1A17'),
      rest: { text: '虚线相位偏移', fontSize: 26, fontWeight: 700, align: 'left', lineHeight: 1.2 },
    }),
    hint: node({
      id: 'hint', type: 'text', name: '说明', parentId: 'board',
      x: 32, y: 68, w: 660, h: 28,
      fills: solid('#6B6760'),
      rest: { text: '同一条 dash 10/6，只改偏移：0 → 6 → 14', fontSize: 14, fontWeight: 400, align: 'left', lineHeight: 1.4 },
    }),
    d0: node({
      id: 'd0', type: 'rect', name: '虚线 偏移 0', parentId: 'board',
      x: 32, y: 120, w: 200, h: 150, cornerRadius: 18,
      fills: solid('#F6F5F1'),
      strokes: dashed(0),
    }),
    d6: node({
      id: 'd6', type: 'rect', name: '虚线 偏移 6', parentId: 'board',
      x: 260, y: 120, w: 200, h: 150, cornerRadius: 18,
      fills: solid('#F6F5F1'),
      strokes: dashed(6),
    }),
    d14: node({
      id: 'd14', type: 'rect', name: '虚线 偏移 14', parentId: 'board',
      x: 488, y: 120, w: 200, h: 150, cornerRadius: 18,
      fills: solid('#F6F5F1'),
      strokes: dashed(14),
    }),
    l0: node({
      id: 'l0', type: 'text', name: '标签 0', parentId: 'board',
      x: 32, y: 288, w: 200, h: 24,
      fills: solid('#4A4640'),
      rest: { text: '偏移 0', fontSize: 13, fontWeight: 500, align: 'left', lineHeight: 1.3 },
    }),
    l6: node({
      id: 'l6', type: 'text', name: '标签 6', parentId: 'board',
      x: 260, y: 288, w: 200, h: 24,
      fills: solid('#4A4640'),
      rest: { text: '偏移 6', fontSize: 13, fontWeight: 500, align: 'left', lineHeight: 1.3 },
    }),
    l14: node({
      id: 'l14', type: 'text', name: '标签 14', parentId: 'board',
      x: 488, y: 288, w: 200, h: 24,
      fills: solid('#4A4640'),
      rest: { text: '偏移 14', fontSize: 13, fontWeight: 500, align: 'left', lineHeight: 1.3 },
    }),
  },
  selection: [],
  currentPageId: 'page-a',
};

fs.writeFileSync(path.join(dir, 'scene.json'), JSON.stringify(scene, null, 2));
console.log('dash offset fixture ok', dir);

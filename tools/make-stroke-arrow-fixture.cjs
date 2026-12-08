const fs = require('fs');
const path = require('path');

const dir = 'C:\\Users\\ASUS\\Documents\\Groma\\描边箭头验收.groma';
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
const stroke = (extra = {}) => ({
  color: '#2E6BE6',
  opacity: 1,
  width: 4,
  dash: [],
  align: 'center',
  cap: 'round',
  join: 'round',
  ...extra,
});

const anchors = [
  { x: 12, y: 78 },
  { x: 92, y: 18 },
  { x: 176, y: 86 },
  { x: 260, y: 26 },
].map((point, index) => ({
  ...point,
  inX: point.x,
  inY: point.y,
  outX: point.x,
  outY: point.y,
  vertexId: `v-${index}`,
}));
const data = 'M 12 78 L 92 18 L 176 86 L 260 26';

const wave = (id, name, y, extra, label) =>
  node({
    id,
    type: 'path',
    name,
    parentId: 'board',
    x: 36,
    y,
    w: 280,
    h: 100,
    fills: [],
    strokes: [stroke(extra)],
    rest: { pathData: data, pathW: 280, pathH: 100, pathAnchors: anchors },
  });

const scene = {
  version: 1,
  name: '描边箭头验收',
  pages: [{ id: 'page-a', name: '箭头页', rootId: 'root-a', background: '#E9E8E4' }],
  styles: {},
  nodes: {
    'root-a': node({ id: 'root-a', type: 'page', name: '箭头页', parentId: null, children: ['board'] }),
    board: node({
      id: 'board', type: 'frame', name: '主画板', parentId: 'root-a',
      x: 40, y: 50, w: 760, h: 500, clipContent: true,
      fills: solid('#FFFFFF'),
      children: ['title', 'hint', 'plain', 'endonly', 'both', 'l1', 'l2', 'l3'],
    }),
    title: node({
      id: 'title', type: 'text', name: '标题', parentId: 'board',
      x: 32, y: 24, w: 520, h: 40,
      fills: solid('#1B1A17'),
      rest: { text: '描边端点箭头', fontSize: 26, fontWeight: 700, align: 'left', lineHeight: 1.2 },
    }),
    hint: node({
      id: 'hint', type: 'text', name: '说明', parentId: 'board',
      x: 32, y: 68, w: 690, h: 28,
      fills: solid('#6B6760'),
      rest: {
        text: '同一组锚点，只改描边「起点箭头 / 终点箭头」；画布与 SVG 同源',
        fontSize: 14,
        fontWeight: 400,
        align: 'left',
        lineHeight: 1.4,
      },
    }),
    plain: wave('plain', '无箭头', 108, {}, '无箭头'),
    endonly: wave('endonly', '终点箭头', 238, { endArrow: true }, '终点箭头'),
    both: wave('both', '双向箭头', 368, { startArrow: true, endArrow: true }, '起点 + 终点'),
    l1: node({
      id: 'l1', type: 'text', name: '标签无', parentId: 'board',
      x: 336, y: 160, w: 200, h: 22, fills: solid('#4A4640'),
      rest: { text: '无箭头', fontSize: 13, fontWeight: 500, align: 'left', lineHeight: 1.3 },
    }),
    l2: node({
      id: 'l2', type: 'text', name: '标签终点', parentId: 'board',
      x: 336, y: 290, w: 200, h: 22, fills: solid('#4A4640'),
      rest: { text: '终点箭头 · endArrow', fontSize: 13, fontWeight: 500, align: 'left', lineHeight: 1.3 },
    }),
    l3: node({
      id: 'l3', type: 'text', name: '标签双向', parentId: 'board',
      x: 336, y: 420, w: 200, h: 22, fills: solid('#4A4640'),
      rest: { text: '起点 + 终点', fontSize: 13, fontWeight: 500, align: 'left', lineHeight: 1.3 },
    }),
  },
  selection: [],
  currentPageId: 'page-a',
};

fs.writeFileSync(path.join(dir, 'scene.json'), JSON.stringify(scene, null, 2));
console.log('stroke arrow fixture ok', dir);

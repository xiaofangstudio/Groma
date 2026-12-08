const fs = require('fs');
const path = require('path');

const dir = 'C:\\Users\\ASUS\\Documents\\Groma\\颜色格式验收.groma';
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

const scene = {
  version: 1,
  name: '颜色格式验收',
  pages: [{ id: 'page-a', name: '颜色页', rootId: 'root-a', background: '#E9E8E4' }],
  styles: {},
  nodes: {
    'root-a': node({ id: 'root-a', type: 'page', name: '颜色页', parentId: null, children: ['board'] }),
    board: node({
      id: 'board', type: 'frame', name: '主画板', parentId: 'root-a',
      x: 40, y: 50, w: 760, h: 500, clipContent: true,
      fills: solid('#FFFFFF'),
      children: ['title', 'hint', 'blue', 'red', 'green'],
    }),
    title: node({
      id: 'title', type: 'text', name: '标题', parentId: 'board',
      x: 32, y: 24, w: 520, h: 40,
      fills: solid('#1B1A17'),
      rest: { text: '颜色 · HEX / RGB / HSL', fontSize: 26, fontWeight: 700, align: 'left', lineHeight: 1.2 },
    }),
    hint: node({
      id: 'hint', type: 'text', name: '说明', parentId: 'board',
      x: 32, y: 68, w: 690, h: 28,
      fills: solid('#6B6760'),
      rest: { text: '选中色块，点右栏颜色块，在取色器里切换 HEX / RGB / HSL 三种数值格式', fontSize: 14, fontWeight: 400, align: 'left', lineHeight: 1.4 },
    }),
    blue: node({
      id: 'blue', type: 'rect', name: '品牌蓝', parentId: 'board',
      x: 40, y: 140, w: 180, h: 160, cornerRadius: 20,
      fills: solid('#2E6BE6'),
    }),
    red: node({
      id: 'red', type: 'rect', name: '警示红', parentId: 'board',
      x: 260, y: 140, w: 180, h: 160, cornerRadius: 20,
      fills: solid('#E05252'),
    }),
    green: node({
      id: 'green', type: 'rect', name: '生长绿', parentId: 'board',
      x: 480, y: 140, w: 180, h: 160, cornerRadius: 20,
      fills: solid('#2F855A'),
    }),
  },
  selection: [],
  currentPageId: 'page-a',
};

fs.writeFileSync(path.join(dir, 'scene.json'), JSON.stringify(scene, null, 2));
console.log('color fixture ok', dir);

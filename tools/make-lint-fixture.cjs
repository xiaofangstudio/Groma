const fs = require('fs');
const path = require('path');

const dir = 'C:\\Users\\ASUS\\Documents\\Groma\\设计自查验收.groma';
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
  name: '设计自查验收',
  pages: [{ id: 'page-a', name: '自查页', rootId: 'root-a', background: '#E9E8E4' }],
  styles: {
    'style-blue': { id: 'style-blue', name: '主色', kind: 'fill', fills: solid('#2563EB') },
    'style-text': {
      id: 'style-text',
      name: '正文',
      kind: 'text',
      textStyle: {
        fontSize: 15,
        fontWeight: 400,
        fontFamily: 'Inter',
        italic: false,
        align: 'left',
        lineHeight: 1.5,
        letterSpacing: 0,
        paragraphSpacing: 0,
        listStyle: 'none',
      },
    },
  },
  nodes: {
    'root-a': node({ id: 'root-a', type: 'page', name: '自查页', parentId: null, children: ['board'] }),
    board: node({
      id: 'board', type: 'frame', name: '主画板', parentId: 'root-a',
      x: 40, y: 60, w: 720, h: 420, clipContent: true,
      fills: solid('#FFFFFF'),
      children: ['title', 'card', 'btn'],
    }),
    title: node({
      id: 'title', type: 'text', name: '标题', parentId: 'board',
      x: 32, y: 28, w: 400, h: 44,
      fills: solid('#1B1A17'),
      rest: { text: '设计自查面板', fontSize: 30, fontWeight: 700, align: 'left', lineHeight: 1.2 },
    }),
    card: node({
      id: 'card', type: 'rect', name: '矩形 1', parentId: 'board',
      x: 32, y: 96, w: 480, h: 200, cornerRadius: 20,
      fills: solid('#F3F1EA'),
      strokes: [{ color: '#D8D6CE', opacity: 1, width: 1, dash: [], align: 'inside' }],
    }),
    btn: node({
      id: 'btn', type: 'rect', name: '主按钮', parentId: 'board',
      x: 32, y: 324, w: 180, h: 56, cornerRadius: 16,
      fills: solid('#2563EB'),
    }),
  },
  selection: [],
  currentPageId: 'page-a',
};

fs.writeFileSync(path.join(dir, 'scene.json'), JSON.stringify(scene, null, 2));
fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ name: '设计自查验收', createdAt: new Date().toISOString() }, null, 2));
console.log('WROTE', dir, Object.keys(scene.nodes).length, 'nodes');

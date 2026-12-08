const fs = require('fs');
const path = require('path');

const dir = 'C:\\Users\\ASUS\\Documents\\Groma\\复制子树CSS验收.groma';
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
  name: '复制子树CSS验收',
  pages: [{ id: 'page-a', name: '卡片页', rootId: 'root-a', background: '#E9E8E4' }],
  nodes: {
    'root-a': node({ id: 'root-a', type: 'page', name: '卡片页', parentId: null, children: ['hint', 'card'] }),
    hint: node({
      id: 'hint', type: 'text', name: '说明', parentId: 'root-a',
      x: 40, y: 22, w: 720, h: 34,
      fills: solid('#221C00'),
      rest: { text: '选中「卡片容器」→ 右键「复制子树 CSS」', fontSize: 18, fontWeight: 600, align: 'left' },
    }),
    card: node({
      id: 'card', type: 'frame', name: '卡片容器', parentId: 'root-a',
      x: 40, y: 78, w: 520, h: 320, cornerRadius: 24, clipContent: true,
      fills: solid('#FFFFFF'),
      strokes: [{ color: '#D8D6CE', opacity: 1, width: 1, dash: [], align: 'inside' }],
      children: ['card-title', 'card-body', 'btn'],
    }),
    'card-title': node({
      id: 'card-title', type: 'text', name: '卡片标题', parentId: 'card',
      x: 32, y: 28, w: 300, h: 40,
      fills: solid('#1B1A17'),
      rest: { text: '路线卡片', fontSize: 26, fontWeight: 700, align: 'left', lineHeight: 1.2 },
    }),
    'card-body': node({
      id: 'card-body', type: 'text', name: '卡片正文', parentId: 'card',
      x: 32, y: 84, w: 440, h: 60,
      fills: solid('#6B6A64'),
      rest: { text: '子树 CSS 会写成 .卡片容器 .按钮 .圆点 这样的父链，同名子层不会互相覆盖。', fontSize: 15, fontWeight: 400, align: 'left', lineHeight: 1.6 },
    }),
    btn: node({
      id: 'btn', type: 'frame', name: '按钮', parentId: 'card',
      x: 32, y: 232, w: 220, h: 60, cornerRadius: 16,
      fills: solid('#2563EB'),
      children: ['btn-dot', 'btn-label'],
    }),
    'btn-dot': node({
      id: 'btn-dot', type: 'ellipse', name: '圆点', parentId: 'btn',
      x: 18, y: 18, w: 24, h: 24,
      fills: solid('#FFFFFF'),
    }),
    'btn-label': node({
      id: 'btn-label', type: 'text', name: '按钮文字', parentId: 'btn',
      x: 56, y: 18, w: 140, h: 24,
      fills: solid('#FFFFFF'),
      rest: { text: '继续编辑', fontSize: 16, fontWeight: 600, align: 'left', lineHeight: 1.2 },
    }),
  },
  selection: [],
  currentPageId: 'page-a',
};

fs.writeFileSync(path.join(dir, 'scene.json'), JSON.stringify(scene, null, 2));
fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ name: '复制子树CSS验收', createdAt: new Date().toISOString() }, null, 2));
console.log('WROTE', dir, Object.keys(scene.nodes).length, 'nodes');

const fs = require('fs');
const path = require('path');

const dir = 'C:\\Users\\ASUS\\Documents\\Groma\\噪点效果验收.groma';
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
  name: '噪点效果验收',
  pages: [{ id: 'page-a', name: '噪点页', rootId: 'root-a', background: '#E9E8E4' }],
  styles: {},
  nodes: {
    'root-a': node({ id: 'root-a', type: 'page', name: '噪点页', parentId: null, children: ['board'] }),
    board: node({
      id: 'board', type: 'frame', name: '主画板', parentId: 'root-a',
      x: 40, y: 50, w: 760, h: 460, clipContent: true,
      fills: solid('#FFFFFF'),
      children: ['title', 'hint', 'plain', 'soft', 'strong', 'labelPlain', 'labelSoft', 'labelStrong'],
    }),
    title: node({
      id: 'title', type: 'text', name: '标题', parentId: 'board',
      x: 32, y: 24, w: 520, h: 42,
      fills: solid('#1B1A17'),
      rest: { text: '噪点 Noise 效果', fontSize: 28, fontWeight: 700, align: 'left', lineHeight: 1.2 },
    }),
    hint: node({
      id: 'hint', type: 'text', name: '说明', parentId: 'board',
      x: 32, y: 72, w: 700, h: 30,
      fills: solid('#6B6760'),
      rest: { text: '颗粒大小 / 密度 / 透明度 / 颜色，画布与 SVG 同源', fontSize: 14, fontWeight: 400, align: 'left', lineHeight: 1.4 },
    }),
    plain: node({
      id: 'plain', type: 'rect', name: '卡片 无噪点', parentId: 'board',
      x: 32, y: 120, w: 200, h: 180, cornerRadius: 18,
      fills: solid('#2E6BE6'),
    }),
    soft: node({
      id: 'soft', type: 'rect', name: '卡片 细噪点', parentId: 'board',
      x: 260, y: 120, w: 200, h: 180, cornerRadius: 18,
      fills: solid('#2E6BE6'),
      rest: {
        effects: [{ type: 'noise', size: 2, density: 0.55, opacity: 0.2, color: '#000000', visible: true }],
      },
    }),
    strong: node({
      id: 'strong', type: 'rect', name: '卡片 粗噪点', parentId: 'board',
      x: 488, y: 120, w: 200, h: 180, cornerRadius: 18,
      fills: solid('#2BB673'),
      rest: {
        effects: [{ type: 'noise', size: 4, density: 0.8, opacity: 0.45, color: '#0B2A1B', visible: true }],
      },
    }),
    labelPlain: node({
      id: 'labelPlain', type: 'text', name: '标签 无', parentId: 'board',
      x: 32, y: 336, w: 200, h: 24,
      fills: solid('#4A4640'),
      rest: { text: '无噪点', fontSize: 13, fontWeight: 500, align: 'left', lineHeight: 1.3 },
    }),
    labelSoft: node({
      id: 'labelSoft', type: 'text', name: '标签 细', parentId: 'board',
      x: 260, y: 336, w: 200, h: 24,
      fills: solid('#4A4640'),
      rest: { text: '细颗粒 2px · 55% · 20%', fontSize: 13, fontWeight: 500, align: 'left', lineHeight: 1.3 },
    }),
    labelStrong: node({
      id: 'labelStrong', type: 'text', name: '标签 粗', parentId: 'board',
      x: 488, y: 336, w: 220, h: 24,
      fills: solid('#4A4640'),
      rest: { text: '粗颗粒 4px · 80% · 45%', fontSize: 13, fontWeight: 500, align: 'left', lineHeight: 1.3 },
    }),
  },
  selection: [],
  currentPageId: 'page-a',
};

fs.writeFileSync(path.join(dir, 'scene.json'), JSON.stringify(scene, null, 2));
console.log('noise fixture ok', dir);

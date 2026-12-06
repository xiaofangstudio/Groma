import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const source = 'C:/Users/ASUS/Documents/Groma/间距验收.groma';
const root = 'C:/Users/ASUS/Documents/Groma/文本Hug验收.groma';
mkdirSync(`${root}/assets`, { recursive: true });
mkdirSync(`${root}/exports`, { recursive: true });
mkdirSync(`${root}/snapshots`, { recursive: true });

const scene = JSON.parse(readFileSync(`${source}/scene.json`, 'utf8'));
scene.name = '文本Hug验收';
scene.styles = {};
const frame = scene.nodes['frame-1'];
frame.name = '文案卡片';
frame.x = 80;
frame.y = 120;
frame.w = 300;
frame.h = 120;
frame.fills = [{ type: 'solid', color: '#FFFFFF', opacity: 1 }];
frame.cornerRadius = 20;
frame.effects = [{ type: 'drop-shadow', x: 0, y: 8, blur: 24, spread: 0, color: '#0B1B3A', opacity: 0.16, visible: true }];
frame.layout = {
  mode: 'vertical',
  gap: 12,
  padding: { top: 24, right: 24, bottom: 24, left: 24 },
  align: 'start',
  justify: 'start',
  hug: true,
  hugWidth: true,
  hugHeight: true,
};
frame.children = ['text-1', 'text-2'];
for (const id of ['cell-1', 'cell-2', 'cell-3', 'cell-4', 'cell-5', 'cell-6']) delete scene.nodes[id];

const baseText = {
  type: 'text',
  name: '文本',
  parentId: 'frame-1',
  children: [],
  x: 0,
  y: 0,
  w: 120,
  h: 40,
  rotation: 0,
  opacity: 1,
  visible: true,
  locked: false,
  clipContent: false,
  cornerRadius: 0,
  fills: [{ type: 'solid', color: '#111827', opacity: 1 }],
  strokes: [],
  fontSize: 24,
  fontWeight: 700,
  fontFamily: '"Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif',
  lineHeight: 1.4,
  align: 'left',
  letterSpacing: 0,
};
scene.nodes['text-1'] = {
  ...baseText,
  id: 'text-1',
  name: '自动宽度标题',
  text: '自动布局里的长标题会推开卡片',
  textAutoResize: 'width',
};
scene.nodes['text-2'] = {
  ...baseText,
  id: 'text-2',
  name: '自动高度正文',
  w: 220,
  h: 32,
  fontSize: 16,
  fontWeight: 400,
  lineHeight: 1.6,
  fills: [{ type: 'solid', color: '#475569', opacity: 1 }],
  text: '这段正文固定宽度，输入更多文字时会自动换行，并把整张卡片的高度一起撑高，不需要手动拉高画板。',
  textAutoResize: 'height',
};
scene.assets = {};
scene.guides = [];
writeFileSync(`${root}/scene.json`, JSON.stringify(scene));
writeFileSync(
  `${root}/project.json`,
  JSON.stringify({ format: 'groma', formatVersion: 1, name: '文本Hug验收', createdAt: Date.now(), updatedAt: Date.now() }, null, 2),
);
console.log(root);

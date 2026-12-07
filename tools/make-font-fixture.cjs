const fs = require('fs');
const path = require('path');

const dir = 'C:\\Users\\ASUS\\Documents\\Groma\\字体检查验收.groma';
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });
fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
fs.mkdirSync(path.join(dir, 'snapshots'), { recursive: true });

const base = (extra) => ({
  id: extra.id,
  type: extra.type,
  name: extra.name,
  parentId: extra.parentId,
  children: extra.children ?? [],
  x: extra.x ?? 0,
  y: extra.y ?? 0,
  w: extra.w ?? 100,
  h: extra.h ?? 40,
  rotation: 0,
  opacity: 1,
  visible: true,
  locked: false,
  clipContent: false,
  fills: extra.fills ?? [],
  strokes: [],
  cornerRadius: extra.cornerRadius ?? 0,
  ...(extra.rest ?? {}),
});

const frameId = 'frame-fonts';
const textNodes = [
  ['t-title', '字体缺失也能修好', 'Inter', 34, 700, 60, 60, 520],
  ['t-missing', '这一行用了不存在的字体：Groma Missing Font X', 'Groma Missing Font X', 20, 500, 60, 150, 860],
  ['t-zh', '这一行用微软雅黑：中文排版正常', '"Microsoft YaHei", sans-serif', 20, 500, 60, 210, 860],
  ['t-serif', '这一行用宋体：衬线体阅读感', '"Noto Serif SC", "SimSun", serif', 20, 500, 60, 270, 860],
  ['t-note', '点右栏“字体库”可查看全部字体、标出缺失并整篇替换。', 'Inter', 14, 400, 60, 360, 860],
];

const nodes = {
  'root-fonts': base({
    id: 'root-fonts', type: 'page', name: '页面 1', parentId: null, children: [frameId],
    fills: [], rest: {},
  }),
  [frameId]: base({
    id: frameId, type: 'frame', name: '字体验收画板', parentId: 'root-fonts',
    children: textNodes.map(([id]) => id),
    x: 0, y: 0, w: 1000, h: 620, cornerRadius: 24,
    fills: [{ type: 'solid', color: '#FBFAF6', opacity: 1 }],
    rest: { clipContent: true, textAutoResize: 'none' },
  }),
};

for (const [id, text, fontFamily, fontSize, fontWeight, x, y, w] of textNodes) {
  nodes[id] = base({
    id, type: 'text', name: text.slice(0, 12), parentId: frameId,
    x, y, w, h: fontSize * 2.2,
    fills: [{ type: 'solid', color: '#221C00', opacity: 1 }],
    rest: { text, fontFamily, fontSize, fontWeight, align: 'left', lineHeight: 1.4 },
  });
}

const scene = {
  version: 1,
  name: '字体检查验收',
  pages: [{ id: 'page-fonts', name: '页面 1', rootId: 'root-fonts', background: '#E9E8E4' }],
  nodes,
  assets: {},
};

fs.writeFileSync(path.join(dir, 'scene.json'), JSON.stringify(scene, null, 2), 'utf8');
fs.writeFileSync(
  path.join(dir, 'project.json'),
  JSON.stringify({ format: 'groma', formatVersion: 1, name: '字体检查验收', createdAt: Date.now(), updatedAt: Date.now() }, null, 2),
  'utf8',
);
console.log('fixture ok', Object.keys(nodes).length);

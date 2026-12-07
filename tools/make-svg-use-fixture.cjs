const fs = require('fs');
const path = require('path');

const dir = 'C:\\Users\\ASUS\\Documents\\Groma\\SVG引用验收.groma';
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

const scene = {
  version: 1,
  name: 'SVG 引用验收',
  pages: [{ id: 'page-use', name: '页面 1', rootId: 'root-use', background: '#E9E8E4' }],
  nodes: {
    'root-use': base({
      id: 'root-use', type: 'page', name: '页面 1', parentId: null, children: ['frame-use'],
    }),
    'frame-use': base({
      id: 'frame-use', type: 'frame', name: 'SVG <use> 导入验收', parentId: 'root-use',
      x: 0, y: 0, w: 900, h: 620, cornerRadius: 20, children: ['use-title'],
      fills: [{ type: 'solid', color: '#FBFAF6', opacity: 1 }],
      rest: { clipContent: true },
    }),
    'use-title': base({
      id: 'use-title', type: 'text', name: '说明', parentId: 'frame-use',
      x: 40, y: 28, w: 620, h: 44,
      fills: [{ type: 'solid', color: '#221C00', opacity: 1 }],
      rest: { text: 'symbol + use 引用会被展开成真实图形', fontSize: 22, fontWeight: 600, align: 'left' },
    }),
  },
  assets: {},
};

fs.writeFileSync(path.join(dir, 'scene.json'), JSON.stringify(scene, null, 2), 'utf8');
fs.writeFileSync(
  path.join(dir, 'project.json'),
  JSON.stringify({ format: 'groma', formatVersion: 1, name: 'SVG 引用验收', createdAt: Date.now(), updatedAt: Date.now() }, null, 2),
  'utf8',
);
console.log('fixture ok');

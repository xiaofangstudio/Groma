const fs = require('fs');
const path = require('path');

const dir = 'C:\\Users\\ASUS\\Documents\\Groma\\跳到主组件验收.groma';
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
  strokes: [],
  cornerRadius: o.cornerRadius ?? 0,
  ...(o.rest ?? {}),
});

const scene = {
  version: 1,
  name: '跳到主组件验收',
  pages: [
    { id: 'page-inst', name: '实例页', rootId: 'root-inst', background: '#E9E8E4' },
    { id: 'page-main', name: '主组件库', rootId: 'root-main', background: '#E9E8E4' },
  ],
  nodes: {
    'root-inst': node({ id: 'root-inst', type: 'page', name: '实例页', parentId: null, children: ['inst-a', 'inst-title'] }),
    'inst-title': node({
      id: 'inst-title', type: 'text', name: '说明', parentId: 'root-inst',
      x: 40, y: 40, w: 640, h: 40,
      fills: [{ type: 'solid', color: '#221C00', opacity: 1 }],
      rest: { text: '选中下面的实例，点右栏「跳到主组件」会切到主组件库页面', fontSize: 20, fontWeight: 600, align: 'left' },
    }),
    'inst-a': node({
      id: 'inst-a', type: 'frame', name: '按钮 实例', parentId: 'root-inst', children: ['inst-a-bg'],
      x: 40, y: 120, w: 260, h: 96, cornerRadius: 20,
      fills: [{ type: 'solid', color: '#0E7490', opacity: 1 }],
      rest: { componentOf: 'main-a' },
    }),
    'inst-a-bg': node({
      id: 'inst-a-bg', type: 'text', name: '标签', parentId: 'inst-a',
      x: 28, y: 32, w: 180, h: 34,
      fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
      rest: { text: '实例按钮', fontSize: 20, fontWeight: 600, align: 'left' },
    }),
    'root-main': node({ id: 'root-main', type: 'page', name: '主组件库', parentId: null, children: ['main-a', 'main-title'] }),
    'main-title': node({
      id: 'main-title', type: 'text', name: '说明', parentId: 'root-main',
      x: 40, y: 40, w: 640, h: 40,
      fills: [{ type: 'solid', color: '#221C00', opacity: 1 }],
      rest: { text: '这里是主组件所在页面，跳转后会被选中并居中', fontSize: 20, fontWeight: 600, align: 'left' },
    }),
    'main-a': node({
      id: 'main-a', type: 'frame', name: '按钮 / 主组件', parentId: 'root-main', children: ['main-a-bg'],
      x: 60, y: 160, w: 320, h: 120, cornerRadius: 24,
      fills: [{ type: 'solid', color: '#F2B705', opacity: 1 }],
      rest: { isComponent: true },
    }),
    'main-a-bg': node({
      id: 'main-a-bg', type: 'text', name: '标签', parentId: 'main-a',
      x: 30, y: 42, w: 220, h: 34,
      fills: [{ type: 'solid', color: '#221C00', opacity: 1 }],
      rest: { text: '主组件按钮', fontSize: 20, fontWeight: 600, align: 'left' },
    }),
  },
  assets: {},
};

fs.writeFileSync(path.join(dir, 'scene.json'), JSON.stringify(scene, null, 2), 'utf8');
fs.writeFileSync(
  path.join(dir, 'project.json'),
  JSON.stringify({ format: 'groma', formatVersion: 1, name: '跳到主组件验收', createdAt: Date.now(), updatedAt: Date.now() }, null, 2),
  'utf8',
);
console.log('fixture ok');

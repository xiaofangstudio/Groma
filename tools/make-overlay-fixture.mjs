import { mkdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = join(homedir(), 'Documents', 'Groma', '浮层验收.groma');
await rm(root, { recursive: true, force: true });
await mkdir(root, { recursive: true });
await mkdir(join(root, 'assets'), { recursive: true });
await mkdir(join(root, 'exports'), { recursive: true });

const base = (id, type, name, parentId, x, y, w, h) => ({
  id, type, name, parentId, children: [], x, y, w, h,
  rotation: 0, opacity: 1, visible: true, locked: false, clipContent: false,
  fills: [], strokes: [], cornerRadius: 0,
});

const text = (id, name, parentId, x, y, w, h, value, size, weight, color) => ({
  ...base(id, 'text', name, parentId, x, y, w, h),
  text: value,
  fontSize: size,
  fontWeight: weight,
  fills: [{ type: 'solid', color, opacity: 1 }],
});

const nodes = {};
nodes['root-1'] = base('root-1', 'page', '页面 1', null, 0, 0, 0, 0);
nodes['root-1'].children = ['home', 'menu', 'confirm'];

nodes.home = {
  ...base('home', 'frame', '主页', 'root-1', 0, 0, 390, 780),
  clipContent: true,
  fills: [{ type: 'solid', color: '#F8F7F4', opacity: 1 }],
  children: ['home-title', 'home-open', 'home-open-label'],
};
nodes['home-title'] = text('home-title', '标题', 'home', 32, 96, 320, 40, '浮层演示', 28, 700, '#1F2937');
nodes['home-open'] = {
  ...base('home-open', 'rect', '打开菜单', 'home', 32, 200, 326, 56),
  fills: [{ type: 'solid', color: '#F2B705', opacity: 1 }],
  cornerRadius: 12,
  prototype: { targetId: 'menu', action: 'open-overlay', trigger: 'click', transition: 'dissolve', duration: 200 },
};
nodes['home-open-label'] = {
  ...text('home-open-label', '按钮文字', 'home', 32, 200, 326, 56, '打开浮层菜单', 15, 700, '#221C00'),
  align: 'center',
  verticalAlign: 'middle',
};

nodes.menu = {
  ...base('menu', 'frame', '菜单浮层', 'root-1', 440, 0, 300, 220),
  clipContent: true,
  fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
  cornerRadius: 14,
  overlay: { position: 'center', closeOnClickOutside: true, background: 'dim', backgroundOpacity: 0.45 },
  children: ['menu-title', 'menu-swap', 'menu-swap-label', 'menu-close', 'menu-close-label'],
};
nodes['menu-title'] = text('menu-title', '标题', 'menu', 20, 18, 260, 24, '相册操作', 16, 700, '#111827');
nodes['menu-swap'] = {
  ...base('menu-swap', 'rect', '删除', 'menu', 20, 56, 260, 40),
  fills: [{ type: 'solid', color: '#FEE2E2', opacity: 1 }],
  cornerRadius: 8,
  prototype: { targetId: 'confirm', action: 'swap-overlay', trigger: 'click', transition: 'dissolve', duration: 160 },
};
nodes['menu-swap-label'] = {
  ...text('menu-swap-label', '删除文字', 'menu', 20, 56, 260, 40, '删除照片…', 13, 600, '#B91C1C'),
  align: 'center',
  verticalAlign: 'middle',
};
nodes['menu-close'] = {
  ...base('menu-close', 'rect', '关闭', 'menu', 20, 108, 260, 40),
  fills: [{ type: 'solid', color: '#F1EFE9', opacity: 1 }],
  cornerRadius: 8,
  prototype: { targetId: '', action: 'close-overlay', trigger: 'click' },
};
nodes['menu-close-label'] = {
  ...text('menu-close-label', '关闭文字', 'menu', 20, 108, 260, 40, '取消', 13, 600, '#454033'),
  align: 'center',
  verticalAlign: 'middle',
};

nodes.confirm = {
  ...base('confirm', 'frame', '删除确认浮层', 'root-1', 880, 0, 300, 180),
  clipContent: true,
  fills: [{ type: 'solid', color: '#FFFDF6', opacity: 1 }],
  cornerRadius: 14,
  overlay: { position: 'center', closeOnClickOutside: false, background: 'blur', backgroundOpacity: 0.2 },
  children: ['confirm-title', 'confirm-body', 'confirm-close', 'confirm-close-label'],
};
nodes['confirm-title'] = text('confirm-title', '标题', 'confirm', 20, 18, 260, 24, '删除 11 张照片？', 15, 700, '#111827');
nodes['confirm-body'] = {
  ...text('confirm-body', '说明', 'confirm', 20, 52, 260, 60, '浮层会沿用原浮层的位置，只换内容。', 12, 400, '#4B5563'),
  lineHeight: 1.6,
};
nodes['confirm-close'] = {
  ...base('confirm-close', 'rect', '确认删除', 'confirm', 20, 120, 260, 40),
  fills: [{ type: 'solid', color: '#B91C1C', opacity: 1 }],
  cornerRadius: 8,
  prototype: { targetId: '', action: 'close-overlay', trigger: 'click' },
};
nodes['confirm-close-label'] = {
  ...text('confirm-close-label', '确认文字', 'confirm', 20, 120, 260, 40, '删除照片', 13, 600, '#FFFFFF'),
  align: 'center',
  verticalAlign: 'middle',
};

const doc = {
  version: 1,
  name: '浮层验收',
  pages: [{ id: 'page-1', name: '页面 1', rootId: 'root-1', background: '#E9E8E4' }],
  nodes,
  assets: {},
};
await writeFile(join(root, 'scene.json'), JSON.stringify(doc), 'utf8');
await writeFile(join(root, 'project.json'), JSON.stringify({
  format: 'groma', formatVersion: 1, name: '浮层验收',
  createdAt: Date.now(), updatedAt: Date.now(),
}, null, 2), 'utf8');
console.log(root);

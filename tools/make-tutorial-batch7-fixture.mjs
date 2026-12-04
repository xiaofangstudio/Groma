import { mkdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = join(homedir(), 'Documents', 'Groma', '第七批验收.groma');
await rm(root, { recursive: true, force: true });
await mkdir(root, { recursive: true });
await mkdir(join(root, 'assets'), { recursive: true });
await mkdir(join(root, 'exports'), { recursive: true });
await mkdir(join(root, 'snapshots'), { recursive: true });

const base = (id, type, name, parentId, x, y, w, h) => ({
  id, type, name, parentId, children: [], x, y, w, h,
  rotation: 0, opacity: 1, visible: true, locked: false, clipContent: false,
  fills: [], strokes: [], effects: [], cornerRadius: 0,
});
const solid = (color, opacity = 1) => [{ type: 'solid', color, opacity }];
const linear = (from, to) => [
  {
    type: 'linear', color: from, opacity: 1, x1: 0, y1: 0, x2: 1, y2: 1,
    stops: [
      { offset: 0, color: from, opacity: 1 },
      { offset: 1, color: to, opacity: 1 },
    ],
  },
];
const text = (id, name, parentId, x, y, w, h, content, color = '#221C00', size = 26, weight = 600, align = 'left') => ({
  ...base(id, 'text', name, parentId, x, y, w, h),
  text: content,
  fontSize: size,
  fontWeight: weight,
  fontFamily: 'Inter',
  italic: false,
  align,
  lineHeight: 1.3,
  fills: solid(color),
});
const rect = (id, name, parentId, x, y, w, h, fills, radius = 0) => ({
  ...base(id, 'rect', name, parentId, x, y, w, h),
  fills,
  cornerRadius: radius,
});

const nodes = {};
nodes['root-1'] = base('root-1', 'page', '页面 1', null, 0, 0, 0, 0);
nodes['root-1'].children = ['手机落地页', '桌面官网', '电视开屏'];

/* —— 390 × 844：手机落地页 —— */
nodes['手机落地页'] = {
  ...base('手机落地页', 'frame', '手机落地页', 'root-1', 80, 80, 390, 844),
  fills: solid('#FFFDF7'),
  clipContent: true,
  children: ['手机顶栏', '手机标题', '手机副题', '手机主卡', '手机主卡标题', '手机主卡副题', '手机按钮', '手机底注', '手机卡1', '手机卡2', '手机卡3'],};
nodes['手机顶栏'] = {
  ...base('手机顶栏', 'frame', '顶栏', '手机落地页', 24, 24, 342, 44),
  fills: [],
  children: ['品牌字', '菜单字'],
};
nodes['品牌字'] = text('品牌字', '品牌', '手机顶栏', 0, 10, 120, 26, 'Groma', '#221C00', 20, 700);
nodes['菜单字'] = text('菜单字', '菜单', '手机顶栏', 262, 12, 80, 24, '开始设计', '#6B6558', 13, 500, 'right');
nodes['手机标题'] = text('手机标题', '标题', '手机落地页', 24, 104, 336, 92, '把设计放进真实设备里', '#221C00', 32, 700);
nodes['手机副题'] = text('手机副题', '副题', '手机落地页', 24, 208, 330, 56, '写完就能导出带边框的网页，手机、平板、电脑、电视都能看。', '#6B6558', 15, 400);
nodes['手机主卡'] = rect('手机主卡', '主卡', '手机落地页', 24, 284, 342, 300, linear('#2B6CF6', '#7C3AED'), 24);
nodes['手机主卡标题'] = text('手机主卡标题', '主卡标题', '手机落地页', 48, 320, 260, 40, '设备预览', '#FFFFFF', 26, 700);
nodes['手机主卡副题'] = text('手机主卡副题', '主卡副题', '手机落地页', 48, 366, 270, 60, '屏幕中间是真空的，内容就在里面运行。', '#FFFFFF', 14, 400);
nodes['手机按钮'] = rect('手机按钮', '按钮', '手机落地页', 48, 700, 294, 56, solid('#F2B705'), 28);
nodes['手机按钮字'] = text('手机按钮字', '按钮字', '手机落地页', 48, 716, 294, 24, '导出 HTML', '#221C00', 16, 700, 'center');
nodes['手机底注'] = text('手机底注', '底注', '手机落地页', 24, 786, 342, 22, 'Groma · 小方工作室', '#B4AC9A', 11, 400, 'center');
nodes['手机卡1'] = rect('手机卡1', '卡片 1', '手机落地页', 24, 610, 104, 68, solid('#F4F0E4'), 14);
nodes['手机卡2'] = rect('手机卡2', '卡片 2', '手机落地页', 143, 610, 104, 68, solid('#F4F0E4'), 14);
nodes['手机卡3'] = rect('手机卡3', '卡片 3', '手机落地页', 262, 610, 104, 68, solid('#F4F0E4'), 14);
nodes['手机落地页'].children.push('手机按钮字');

/* —— 1440 × 900：桌面官网 —— */
nodes['桌面官网'] = {
  ...base('桌面官网', 'frame', '桌面官网', 'root-1', 560, 80, 1440, 900),
  fills: solid('#FFFDF7'),
  children: ['桌面标题', '桌面副题', '桌面主图', '桌面按钮', '桌面按钮字', '桌面脚注'],
};
nodes['桌面标题'] = text('桌面标题', '主标题', '桌面官网', 96, 150, 620, 120, '设计一次，四端呈现', '#221C00', 52, 700);
nodes['桌面副题'] = text('桌面副题', '副标题', '桌面官网', 96, 288, 560, 70, 'Groma 的网页导出带真实设备边框，屏幕区域可交互。', '#6B6558', 19, 400);
nodes['桌面主图'] = rect('桌面主图', '主图', '桌面官网', 720, 130, 624, 520, linear('#0EA5E9', '#6366F1'), 28);
nodes['桌面按钮'] = rect('桌面按钮', '按钮', '桌面官网', 96, 390, 208, 60, solid('#F2B705'), 30);
nodes['桌面按钮字'] = text('桌面按钮字', '按钮字', '桌面官网', 96, 406, 208, 28, '查看导出', '#221C00', 17, 700, 'center');
nodes['桌面脚注'] = text('桌面脚注', '脚注', '桌面官网', 96, 800, 800, 24, 'Groma · 网页导出 / 设备边框 · 2026', '#B4AC9A', 13, 400);

/* —— 1920 × 1080：电视开屏 —— */
nodes['电视开屏'] = {
  ...base('电视开屏', 'frame', '电视开屏', 'root-1', 80, 1060, 1920, 1080),
  fills: linear('#0B1220', '#1B2A4A'),
  children: ['电视标题', '电视副题', '电视线'],
};
nodes['电视标题'] = text('电视标题', '标题', '电视开屏', 160, 380, 1300, 120, 'Groma', '#FFFFFF', 96, 700);
nodes['电视副题'] = text('电视副题', '副题', '电视开屏', 160, 520, 1200, 60, '把网页放进客厅大屏，中间一样可以点。', '#AEBBD4', 30, 400);
nodes['电视线'] = rect('电视线', '黄线', '电视开屏', 160, 620, 260, 8, solid('#F2B705'), 4);

const doc = {
  version: 1,
  name: '第七批验收',
  pages: [{ id: 'page-1', name: '页面 1', rootId: 'root-1', background: '#E9E8E4' }],
  nodes,
  assets: {},
  variables: {},
  variableModes: {},
};
await writeFile(join(root, 'scene.json'), JSON.stringify(doc), 'utf8');
await writeFile(join(root, 'project.json'), JSON.stringify({
  format: 'groma', formatVersion: 1, name: '第七批验收',
  createdAt: Date.now(), updatedAt: Date.now(),
}, null, 2), 'utf8');
console.log(root);

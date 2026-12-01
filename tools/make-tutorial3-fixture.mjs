import { mkdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = join(homedir(), 'Documents', 'Groma', '教程三组验收.groma');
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
nodes['root-1'].children = ['scroll-phone', 'abs-frame', 'text-card', 'type-panel'];

nodes['scroll-phone'] = {
  ...base('scroll-phone', 'frame', '滚动原型 / Fixed & Sticky', 'root-1', 0, 0, 390, 700),
  clipContent: true,
  scrollOverflow: 'vertical',
  fills: [{ type: 'solid', color: '#F6F4EF', opacity: 1 }],
  children: ['feed', 'sticky-head', 'fixed-nav'],
};

nodes.feed = {
  ...base('feed', 'frame', '长内容', 'scroll-phone', 0, 0, 390, 980),
  fills: [],
  children: Array.from({ length: 9 }, (_, index) => `feed-${index + 1}`),
};
const colors = ['#DBEAFE', '#DCFCE7', '#FEF3C7', '#FCE7F3', '#E0E7FF', '#CFFAFE', '#FFE4E6', '#EDE9FE', '#FEF9C3'];
for (let index = 1; index <= 9; index += 1) {
  const id = `feed-${index}`;
  nodes[id] = {
    ...base(id, 'frame', `内容卡 ${index}`, 'feed', 18, 12 + (index - 1) * 104, 354, 90),
    fills: [{ type: 'solid', color: colors[index - 1], opacity: 1 }],
    cornerRadius: 14,
    children: [`${id}-title`, `${id}-body`],
  };
  nodes[`${id}-title`] = text(`${id}-title`, '卡片标题', id, 18, 16, 260, 24, `滚动内容 ${index} · 随父层移动`, 15, 700, '#1F2937');
  nodes[`${id}-body`] = text(`${id}-body`, '卡片说明', id, 18, 46, 300, 20, '滚轮向上推进，Fixed 底栏保持不动', 11, 400, '#475569');
}

nodes['sticky-head'] = {
  ...base('sticky-head', 'frame', 'Sticky 吸顶条', 'scroll-phone', 0, 280, 390, 56),
  scrollPosition: 'sticky',
  fills: [{ type: 'solid', color: '#FDE68A', opacity: 1 }],
  children: ['sticky-label'],
};
nodes['sticky-label'] = text('sticky-label', '吸顶标题', 'sticky-head', 18, 16, 320, 24, 'Sticky · 滚到顶边后停住', 13, 700, '#78350F');

nodes['fixed-nav'] = {
  ...base('fixed-nav', 'frame', 'Fixed 底栏', 'scroll-phone', 0, 620, 390, 80),
  scrollPosition: 'fixed',
  fills: [{ type: 'solid', color: '#0F172A', opacity: 1 }],
  children: ['nav-home', 'nav-search', 'nav-me'],
};
nodes['nav-home'] = text('nav-home', '首页', 'fixed-nav', 32, 26, 60, 24, '首页', 13, 700, '#F8FAFC');
nodes['nav-search'] = text('nav-search', '搜索', 'fixed-nav', 160, 26, 60, 24, '搜索', 13, 500, '#94A3B8');
nodes['nav-me'] = text('nav-me', '我的', 'fixed-nav', 296, 26, 60, 24, '我的', 13, 500, '#94A3B8');

nodes['abs-frame'] = {
  ...base('abs-frame', 'frame', '自动布局 / 忽略流', 'root-1', 450, 0, 360, 300),
  clipContent: true,
  fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
  cornerRadius: 18,
  layout: {
    mode: 'vertical',
    gap: 12,
    padding: { top: 16, right: 16, bottom: 16, left: 16 },
    align: 'start',
    justify: 'start',
    hug: false,
  },
  children: ['abs-a', 'abs-b', 'abs-badge'],
};
nodes['abs-a'] = {
  ...base('abs-a', 'rect', '流式 A', 'abs-frame', 16, 16, 220, 44),
  fills: [{ type: 'solid', color: '#BFDBFE', opacity: 1 }],
  cornerRadius: 10,
};
nodes['abs-b'] = {
  ...base('abs-b', 'rect', '流式 B', 'abs-frame', 16, 72, 240, 56),
  fills: [{ type: 'solid', color: '#BBF7D0', opacity: 1 }],
  cornerRadius: 10,
};
nodes['abs-badge'] = {
  ...base('abs-badge', 'frame', '绝对定位徽标', 'abs-frame', 236, 18, 96, 32),
  layoutPositioning: 'absolute',
  fills: [{ type: 'solid', color: '#FB923C', opacity: 1 }],
  cornerRadius: 16,
  children: ['abs-badge-label'],
};
nodes['abs-badge-label'] = text('abs-badge-label', '徽标文字', 'abs-badge', 16, 7, 66, 18, 'ABS', 12, 700, '#7C2D12');

nodes['text-card'] = {
  ...base('text-card', 'frame', '文本 / 截断与换行', 'root-1', 850, 0, 360, 360),
  clipContent: true,
  fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
  cornerRadius: 18,
  children: ['text-title', 'text-body', 'text-caption'],
};
nodes['text-title'] = {
  ...text(
    'text-title',
    '截断标题',
    'text-card',
    24,
    28,
    240,
    58,
    '这是一个固定宽度的长标题，超过两行之后必须截断并显示省略号，绝不越过文本框。',
    17,
    700,
    '#1F2937',
  ),
  truncateText: true,
  maxLines: 2,
  wrapStyle: 'balance',
  lineHeight: 1.35,
};
nodes['text-body'] = {
  ...text(
    'text-body',
    '均衡换行正文',
    'text-card',
    24,
    112,
    240,
    118,
    '均衡换行会在同样行数下收窄行宽，让每行长度更接近，而不是留下特别短的一行。',
    14,
    400,
    '#475569',
  ),
  wrapStyle: 'balance',
  lineHeight: 1.5,
};
nodes['text-caption'] = text('text-caption', '说明', 'text-card', 24, 248, 240, 40, 'Wrap style: Balance  ·  Max lines: 2  ·  Truncate', 11, 500, '#94A3B8');

nodes['type-panel'] = {
  ...base('type-panel', 'frame', '文本面板全部选项', 'root-1', 450, 330, 380, 470),
  clipContent: true,
  fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
  cornerRadius: 18,
  children: ['type-heading', 'type-justify', 'type-indent', 'type-vmiddle', 'type-caption'],
};
nodes['type-heading'] = {
  ...text('type-heading', '标题 · 大写 + 下划线', 'type-panel', 24, 24, 300, 30, 'type settings basics', 20, 700, '#111827'),
  letterCase: 'upper',
  textDecoration: 'underline',
};
nodes['type-justify'] = {
  ...text(
    'type-justify',
    '两端对齐正文',
    'type-panel',
    24,
    70,
    300,
    96,
    'Justify 把每一行撑到文本框右边缘，只有段落最后一行保持自然长度，这样两端看起来才整齐。',
    14,
    400,
    '#334155',
  ),
  align: 'justify',
  lineHeight: 1.5,
};
nodes['type-indent'] = {
  ...text(
    'type-indent',
    '首行缩进 + 悬挂列表 + 段距',
    'type-panel',
    24,
    180,
    300,
    150,
    '“悬挂标点把行首标点推到文本框外，正文因此对齐得更干净。\n悬挂列表让序号挂在左侧，条目正文仍然整齐成一条竖线。',
    14,
    400,
    '#334155',
  ),
  listStyle: 'number',
  hangingLists: true,
  hangingPunctuation: true,
  paragraphIndent: 24,
  listSpacing: 10,
  paragraphSpacing: 6,
  lineHeight: 1.5,
};
nodes['type-vmiddle'] = {
  ...text('type-vmiddle', '垂直居中 + 垂直裁剪', 'type-panel', 24, 320, 300, 96, 'MIDDLE', 22, 700, '#0F172A'),
  verticalAlign: 'middle',
  verticalTrim: true,
  letterCase: 'smallCaps',
  fills: [{ type: 'solid', color: '#0F172A', opacity: 1 }],
};
nodes['type-vmiddle'].h = 96;
nodes['type-caption'] = text('type-caption', '排版说明', 'type-panel', 24, 426, 300, 20, 'Case · Decoration · Justify · Indent · Hanging · Trim', 11, 500, '#94A3B8');

const doc = {
  version: 1,
  name: '教程三组验收',
  pages: [{ id: 'page-1', name: '页面 1', rootId: 'root-1', background: '#E9E8E4' }],
  nodes,
  assets: {},
};
await writeFile(join(root, 'scene.json'), JSON.stringify(doc), 'utf8');
await writeFile(join(root, 'project.json'), JSON.stringify({
  format: 'groma', formatVersion: 1, name: '教程三组验收',
  createdAt: Date.now(), updatedAt: Date.now(),
}, null, 2), 'utf8');
console.log(root);

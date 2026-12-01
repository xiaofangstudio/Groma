import { mkdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = join(homedir(), 'Documents', 'Groma', '演示视图验收.groma');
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
nodes['root-1'].children = ['home', 'list', 'detail'];

const screen = (id, name, x, children, fill = '#F8F7F4') => ({
  ...base(id, 'frame', name, 'root-1', x, 0, 390, 780),
  clipContent: true,
  fills: [{ type: 'solid', color: fill, opacity: 1 }],
  children,
});

nodes.home = screen('home', '欢迎页', 0, ['home-title', 'home-sub', 'home-cta', 'home-cta-label', 'home-note']);
nodes['home-title'] = text('home-title', '标题', 'home', 32, 96, 320, 40, 'Earthling', 30, 700, '#1F2937');
nodes['home-sub'] = text('home-sub', '副标题', 'home', 32, 142, 320, 24, '从第二屏开始，按顺序走完三屏', 13, 400, '#6B7280');
nodes['home-cta'] = {
  ...base('home-cta', 'rect', '开始按钮', 'home', 32, 210, 326, 56),
  fills: [{ type: 'solid', color: '#F2B705', opacity: 1 }],
  cornerRadius: 12,
  prototype: { targetId: 'list', trigger: 'click', transition: 'dissolve', duration: 280 },
  children: [],
};
nodes['home-cta-label'] = {
  ...text('home-cta-label', '按钮文字', 'home', 32, 210, 326, 56, '查看列表', 15, 700, '#221C00'),
  align: 'center',
  verticalAlign: 'middle',
};
nodes['home-note'] = text('home-note', '脚注', 'home', 32, 720, 320, 20, '入口屏（不被其他画板指向）', 11, 400, '#9CA3AF');

nodes.list = screen('list', '列表页', 440, ['list-head', 'list-body', 'list-bar'], '#FFFFFF');
nodes.list.scrollOverflow = 'vertical';
nodes['list-head'] = text('list-head', '标题', 'list', 24, 96, 320, 34, '列表', 24, 700, '#111827');
nodes['list-body'] = {
  ...base('list-body', 'frame', '长内容', 'list', 0, 140, 390, 900),
  fills: [],
  children: Array.from({ length: 7 }, (_, index) => `row-${index + 1}`),
};
const tints = ['#FEF3C7', '#DBEAFE', '#DCFCE7', '#FCE7F3', '#E0E7FF', '#CFFAFE', '#FDE68A'];
for (let index = 1; index <= 7; index += 1) {
  nodes[`row-${index}`] = {
    ...base(`row-${index}`, 'frame', `条目 ${index}`, 'list-body', 24, (index - 1) * 112, 342, 96),
    fills: [{ type: 'solid', color: tints[index - 1], opacity: 1 }],
    cornerRadius: 14,
    children: [`row-${index}-title`, `row-${index}-sub`],
  };
  nodes[`row-${index}-title`] = text(`row-${index}-title`, '条目标题', `row-${index}`, 16, 20, 260, 22, `条目 ${index}`, 15, 700, '#1F2937');
  nodes[`row-${index}-sub`] = text(`row-${index}-sub`, '条目说明', `row-${index}`, 16, 50, 280, 20, '滚轮推进，底部栏固定不动', 11, 400, '#475569');
}
nodes['list-bar'] = {
  ...base('list-bar', 'frame', '固定底栏', 'list', 0, 720, 390, 60),
  scrollPosition: 'fixed',
  fills: [{ type: 'solid', color: '#221C00', opacity: 1 }],
  children: ['list-back'],
};
nodes['list-back'] = {
  ...text('list-back', '返回', 'list-bar', 24, 18, 200, 24, '‹ 返回欢迎页', 13, 600, '#F2B705'),
  prototype: { targetId: 'home', trigger: 'click', transition: 'slide', direction: 'right', duration: 240 },
};

nodes.detail = screen('detail', '详情页', 880, ['detail-title', 'detail-body'], '#FFFDF6');
nodes['detail-title'] = text('detail-title', '标题', 'detail', 32, 96, 320, 36, '详情', 26, 700, '#111827');
nodes['detail-body'] = {
  ...text('detail-body', '正文', 'detail', 32, 148, 326, 120, '用 ← → 或底部箭头切屏；R 回到流程起点；Z 轮换缩放。', 13, 400, '#4B5563'),
  lineHeight: 1.7,
};

const doc = {
  version: 1,
  name: '演示视图验收',
  pages: [{ id: 'page-1', name: '页面 1', rootId: 'root-1', background: '#E9E8E4' }],
  nodes,
  assets: {},
};
await writeFile(join(root, 'scene.json'), JSON.stringify(doc), 'utf8');
await writeFile(join(root, 'project.json'), JSON.stringify({
  format: 'groma', formatVersion: 1, name: '演示视图验收',
  createdAt: Date.now(), updatedAt: Date.now(),
}, null, 2), 'utf8');
console.log(root);

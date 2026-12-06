import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const name = '间距与跨页导出验收';
const dir = `C:/Users/ASUS/Documents/Groma/${name}.groma`;
for (const child of ['assets', 'exports', 'snapshots']) mkdirSync(join(dir, child), { recursive: true });

const node = (id, type, nodeName, parentId, x, y, w, h, extra = {}) => ({
  id,
  type,
  name: nodeName,
  parentId,
  children: [],
  x,
  y,
  w,
  h,
  rotation: 0,
  opacity: 1,
  visible: true,
  locked: false,
  clipContent: false,
  fills: [],
  strokes: [],
  cornerRadius: 0,
  ...extra,
});

const root1 = node('root-gap', 'page', '间距页', null, 0, 0, 0, 0);
root1.children = ['gap-frame'];
const frame = node('gap-frame', 'frame', '间距实验', 'root-gap', 120, 120, 520, 220, {
  fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
  cornerRadius: 18,
  clipContent: true,
});
frame.children = ['gap-title', 'gap-a', 'gap-b', 'gap-c'];
const title = node('gap-title', 'text', '标题', 'gap-frame', 28, 20, 240, 26, {
  text: '按 24px 间距分布',
  fontSize: 18,
  fontWeight: 700,
  fontFamily: 'Inter',
  fills: [{ type: 'solid', color: '#221C00', opacity: 1 }],
  align: 'left',
});
const rect = (id, label, x, w, color) => {
  const card = node(id, 'rect', label, 'gap-frame', x, 80, w, 88, {
    fills: [{ type: 'solid', color, opacity: 1 }],
    cornerRadius: 14,
  });
  card.children = [`${id}-text`];
  const text = node(`${id}-text`, 'text', `${label}文字`, id, 12, 30, w - 24, 24, {
    text: label,
    fontSize: 16,
    fontWeight: 700,
    fontFamily: 'Inter',
    fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
    align: 'center',
  });
  return [card, text];
};
const [a, aText] = rect('gap-a', 'A · 80', 40, 80, '#F2B705');
const [b, bText] = rect('gap-b', 'B · 90', 180, 90, '#2563EB');
const [c, cText] = rect('gap-c', 'C · 70', 380, 70, '#16A34A');

const root2 = node('root-export', 'page', '导出页', null, 0, 0, 0, 0);
root2.children = ['export-frame'];
const second = node('export-frame', 'frame', '第二页画板', 'root-export', 160, 120, 460, 300, {
  fills: [{ type: 'solid', color: '#FDF9EC', opacity: 1 }],
  cornerRadius: 20,
  clipContent: true,
});
second.children = ['export-title', 'export-card'];
const secondTitle = node('export-title', 'text', '跨页标题', 'export-frame', 32, 26, 340, 30, {
  text: '全部页面一起导出',
  fontSize: 22,
  fontWeight: 700,
  fontFamily: 'Inter',
  fills: [{ type: 'solid', color: '#221C00', opacity: 1 }],
  align: 'left',
});
const secondCard = node('export-card', 'rect', '跨页色块', 'export-frame', 32, 86, 396, 160, {
  fills: [{ type: 'solid', color: '#2563EB', opacity: 1 }],
  cornerRadius: 24,
});

const scene = {
  version: 1,
  name,
  pages: [
    { id: 'page-gap', name: '间距页', rootId: 'root-gap', background: '#E9E8E4' },
    { id: 'page-export', name: '导出页', rootId: 'root-export', background: '#E9E8E4' },
  ],
  nodes: {
    'root-gap': root1,
    'gap-frame': frame,
    'gap-title': title,
    'gap-a': a,
    'gap-a-text': aText,
    'gap-b': b,
    'gap-b-text': bText,
    'gap-c': c,
    'gap-c-text': cText,
    'root-export': root2,
    'export-frame': second,
    'export-title': secondTitle,
    'export-card': secondCard,
  },
  assets: {},
  styles: {},
  styleOrder: [],
  variables: {},
  variableModes: {},
};

writeFileSync(join(dir, 'scene.json'), JSON.stringify(scene, null, 2));
writeFileSync(
  join(dir, 'project.json'),
  JSON.stringify(
    { format: 'groma', formatVersion: 1, name, createdAt: Date.now(), updatedAt: Date.now() },
    null,
    2,
  ),
);
console.log(dir);

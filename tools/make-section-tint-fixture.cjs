const fs = require('fs');
const path = require('path');

const dir = 'C:\\Users\\ASUS\\Documents\\Groma\\区块色板验收.groma';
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
  name: '区块色板验收',
  pages: [{ id: 'page-a', name: '区块页', rootId: 'root-a', background: '#E9E8E4' }],
  styles: {},
  nodes: {
    'root-a': node({ id: 'root-a', type: 'page', name: '区块页', parentId: null, children: ['sec-a', 'sec-b', 'sec-c'] }),
    'sec-a': node({
      id: 'sec-a', type: 'section', name: '基础组件', parentId: 'root-a',
      x: 60, y: 100, w: 420, h: 260, cornerRadius: 8,
      fills: solid('#F7F6F2'),
      strokes: [{ color: '#D8D6CE', opacity: 1, width: 1, dash: [], align: 'inside' }],
      rest: { sectionLabelColor: '#2E6BE6' },
      children: ['btn-a', 'txt-a'],
    }),
    'btn-a': node({
      id: 'btn-a', type: 'rect', name: '主按钮', parentId: 'sec-a',
      x: 28, y: 40, w: 160, h: 48, cornerRadius: 12,
      fills: solid('#2E6BE6'),
    }),
    'txt-a': node({
      id: 'txt-a', type: 'text', name: '标签文字', parentId: 'sec-a',
      x: 28, y: 112, w: 220, h: 30,
      fills: solid('#1B1A17'),
      rest: { text: '蓝色标签区块', fontSize: 15, fontWeight: 500, align: 'left', lineHeight: 1.4 },
    }),
    'sec-b': node({
      id: 'sec-b', type: 'section', name: '表单区域', parentId: 'root-a',
      x: 520, y: 100, w: 380, h: 260, cornerRadius: 8,
      fills: solid('#F7F6F2'),
      strokes: [{ color: '#D8D6CE', opacity: 1, width: 1, dash: [], align: 'inside' }],
      rest: { sectionLabelColor: '#2F855A' },
      children: ['field-b'],
    }),
    'field-b': node({
      id: 'field-b', type: 'rect', name: '输入框', parentId: 'sec-b',
      x: 28, y: 40, w: 300, h: 44, cornerRadius: 10,
      fills: solid('#FFFFFF'),
      strokes: [{ color: '#C9C6BE', opacity: 1, width: 1, dash: [], align: 'inside' }],
    }),
    'sec-c': node({
      id: 'sec-c', type: 'section', name: '默认灰区块', parentId: 'root-a',
      x: 60, y: 400, w: 420, h: 180, cornerRadius: 8,
      fills: solid('#F7F6F2'),
      strokes: [{ color: '#D8D6CE', opacity: 1, width: 1, dash: [], align: 'inside' }],
      children: ['note-c'],
    }),
    'note-c': node({
      id: 'note-c', type: 'text', name: '说明文字', parentId: 'sec-c',
      x: 28, y: 40, w: 300, h: 30,
      fills: solid('#6B6760'),
      rest: { text: '没设色板时用默认灰', fontSize: 14, fontWeight: 400, align: 'left', lineHeight: 1.4 },
    }),
  },
  selection: [],
  currentPageId: 'page-a',
};

fs.writeFileSync(path.join(dir, 'scene.json'), JSON.stringify(scene, null, 2));
console.log('section tint fixture ok', dir);

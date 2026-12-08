const fs = require('fs');
const path = require('path');

const dir = 'C:\\Users\\ASUS\\Documents\\Groma\\变量文本验收.groma';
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
  name: '变量文本验收',
  pages: [{ id: 'page-a', name: '变量页', rootId: 'root-a', background: '#E9E8E4' }],
  styles: {},
  variables: {
    theme: {
      id: 'theme',
      name: '主题',
      modes: [{ id: 'mode-a', name: '默认' }],
      defaultModeId: 'mode-a',
      variables: {
        lh: { id: 'lh', name: '行高', type: 'number', collectionId: 'theme', values: { 'mode-a': 1.6 } },
        ls: { id: 'ls', name: '字距', type: 'number', collectionId: 'theme', values: { 'mode-a': 2.5 } },
        ps: { id: 'ps', name: '段距', type: 'number', collectionId: 'theme', values: { 'mode-a': 16 } },
      },
    },
  },
  variableModes: { theme: 'mode-a' },
  nodes: {
    'root-a': node({ id: 'root-a', type: 'page', name: '变量页', parentId: null, children: ['board'] }),
    board: node({
      id: 'board', type: 'frame', name: '主画板', parentId: 'root-a',
      x: 40, y: 50, w: 760, h: 500, clipContent: true,
      fills: solid('#FFFFFF'),
      children: ['title', 'hint', 'body'],
    }),
    title: node({
      id: 'title', type: 'text', name: '标题', parentId: 'board',
      x: 32, y: 24, w: 560, h: 40,
      fills: solid('#1B1A17'),
      rest: { text: '文本变量 · 行高 / 字距 / 段距', fontSize: 26, fontWeight: 700, align: 'left', lineHeight: 1.2 },
    }),
    hint: node({
      id: 'hint', type: 'text', name: '说明', parentId: 'board',
      x: 32, y: 68, w: 690, h: 28,
      fills: solid('#6B6760'),
      rest: {
        text: '选中正文，右栏变量段可绑定行高、字距与段距；切换 Mode 会刷新排版',
        fontSize: 14,
        fontWeight: 400,
        align: 'left',
        lineHeight: 1.4,
      },
    }),
    body: node({
      id: 'body', type: 'text', name: '正文', parentId: 'board',
      x: 40, y: 130, w: 470, h: 220,
      fills: solid('#221C00'),
      rest: {
        text: '行高变量让多行正文的呼吸感统一；字距变量负责标题或按钮的松紧；段距变量把段落之间的留白也纳入同一套主题。切到另一个 Mode，三个值一起变。',
        fontSize: 18,
        fontWeight: 400,
        align: 'left',
        lineHeight: 1.6,
        letterSpacing: 2.5,
        paragraphSpacing: 16,
        variableBindings: { lineHeight: 'lh', letterSpacing: 'ls', paragraphSpacing: 'ps' },
      },
    }),
  },
  selection: [],
  currentPageId: 'page-a',
};

fs.writeFileSync(path.join(dir, 'scene.json'), JSON.stringify(scene, null, 2));
console.log('variable text fixture ok', dir);

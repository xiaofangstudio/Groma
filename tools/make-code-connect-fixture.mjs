import fs from 'node:fs';
const path = 'C:/Users/ASUS/Documents/Groma/CodeConnect验收.groma';
console.log('start', fs.existsSync(path));
const scene = JSON.parse(fs.readFileSync(`${path}/scene.json`, 'utf8'));
console.log('parsed', scene.pages.length);
const page = scene.nodes[scene.pages[0].rootId];
const oldFrame = scene.nodes[page.children[0]];
const rectTemplate = Object.values(scene.nodes).find((node) => node.type === 'rect');

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function frame(id, name, x, y, extra = {}) {
  return {
    ...clone(oldFrame),
    id,
    name,
    parentId: page.id,
    children: [],
    x,
    y,
    w: 320,
    h: 120,
    fills: [{ type: 'solid', color: '#F7F5EE', opacity: 1 }],
    strokes: [{ color: '#221C00', width: 1, opacity: 0.12, align: 'inside', dash: [], cap: 'butt', join: 'miter' }],
    cornerRadius: 16,
    clipContent: false,
    ...extra,
  };
}

function rect(id, parentId, x, y, w, h, color) {
  return {
    ...clone(rectTemplate),
    id,
    name: '按钮底',
    parentId,
    children: [],
    x,
    y,
    w,
    h,
    fills: [{ type: 'solid', color, opacity: 1 }],
    strokes: [],
    cornerRadius: 12,
  };
}

function text(id, parentId, value) {
  return {
    id,
    type: 'text',
    name: '标签',
    parentId,
    children: [],
    x: 24,
    y: 44,
    w: 272,
    h: 32,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    clipContent: false,
    cornerRadius: 0,
    fills: [{ type: 'solid', color: '#FFFDF6', opacity: 1 }],
    strokes: [],
    fontSize: 18,
    fontWeight: 600,
    fontFamily: '"Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif',
    lineHeight: 1.4,
    align: 'center',
    letterSpacing: 0,
    text: value,
    textAutoResize: 'fixed',
  };
}

const master = frame('cc-master', 'PrimaryButton', 80, 80, {
  isComponent: true,
  children: ['cc-master-bg', 'cc-master-label'],
  componentProperties: [
    { id: 'cc-prop-label', name: '标签', type: 'text', path: '1', defaultValue: '立即开始' },
  ],
  codeConnect: {
    framework: 'react',
    componentName: 'PrimaryButton',
    filePath: 'src/components/PrimaryButton.tsx',
    template: '<PrimaryButton label="{{标签}}" tone="primary" />',
  },
});

const instance = frame('cc-instance', 'PrimaryButton 实例', 460, 80, {
  children: ['cc-instance-bg', 'cc-instance-label'],
  componentOf: 'cc-master',
  instanceOverrides: { '1': { text: '去支付' } },
});

page.children = ['cc-master', 'cc-instance'];
scene.nodes = {
  [page.id]: page,
  'cc-master': master,
  'cc-master-bg': rect('cc-master-bg', 'cc-master', 24, 34, 272, 56, '#2F6BFF'),
  'cc-master-label': text('cc-master-label', 'cc-master', '立即开始'),
  'cc-instance': instance,
  'cc-instance-bg': rect('cc-instance-bg', 'cc-instance', 24, 34, 272, 56, '#F2B705'),
  'cc-instance-label': text('cc-instance-label', 'cc-instance', '去支付'),
};
scene.name = 'CodeConnect验收';
fs.writeFileSync(`${path}/scene.json`, JSON.stringify(scene));

const project = JSON.parse(fs.readFileSync(`${path}/project.json`, 'utf8'));
project.name = 'CodeConnect验收';
project.updatedAt = Date.now();
fs.writeFileSync(`${path}/project.json`, JSON.stringify(project, null, 2));
console.log('fixture ready', page.id, Object.keys(scene.nodes).length);

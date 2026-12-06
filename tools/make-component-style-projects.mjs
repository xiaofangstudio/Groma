import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const base = 'C:/Users/ASUS/Documents/Groma';
const sourceDir = join(base, '组件样式来源.groma');
const targetDir = join(base, '组件样式接收.groma');
for (const dir of [sourceDir, targetDir]) {
  mkdirSync(join(dir, 'assets'), { recursive: true });
  mkdirSync(join(dir, 'exports'), { recursive: true });
  mkdirSync(join(dir, 'snapshots'), { recursive: true });
}

const node = (id, type, name, parentId, x, y, w, h, extra = {}) => ({
  id,
  type,
  name,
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

const sourceRoot = node('root-style-source', 'page', '来源页面', null, 0, 0, 0, 0);
sourceRoot.children = ['style-button'];
const button = node('style-button', 'frame', '带样式按钮', 'root-style-source', 120, 120, 240, 96, {
  isComponent: true,
  fills: [{ type: 'solid', color: '#2563EB', opacity: 1 }],
  cornerRadius: 18,
  clipContent: true,
  styleRefs: { fill: 'style-brand' },
});
button.children = ['style-button-label'];
const label = node('style-button-label', 'text', '按钮文字', 'style-button', 32, 32, 176, 32, {
  text: '样式随组件走',
  fontSize: 18,
  fontWeight: 600,
  fontFamily: 'Inter',
  fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
  align: 'center',
});

const sourceScene = {
  version: 1,
  name: '组件样式来源',
  pages: [{ id: 'page-style-source', name: '来源页面', rootId: 'root-style-source', background: '#E9E8E4' }],
  nodes: {
    'root-style-source': sourceRoot,
    'style-button': button,
    'style-button-label': label,
  },
  assets: {},
  styles: {
    'style-brand': {
      id: 'style-brand',
      name: '按钮主色',
      kind: 'fill',
      fills: [{ type: 'solid', color: '#2563EB', opacity: 1 }],
    },
  },
  styleOrder: ['style-brand'],
  variables: {},
  variableModes: {},
};

const targetRoot = node('root-style-target', 'page', '接收页面', null, 0, 0, 0, 0);
const targetFrame = node('frame-style-target', 'frame', '桌面 1440', 'root-style-target', 0, 0, 1440, 900, {
  clipContent: true,
  fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
});
targetRoot.children = ['frame-style-target'];
const targetScene = {
  version: 1,
  name: '组件样式接收',
  pages: [{ id: 'page-style-target', name: '接收页面', rootId: 'root-style-target', background: '#E9E8E4' }],
  nodes: {
    'root-style-target': targetRoot,
    'frame-style-target': targetFrame,
  },
  assets: {},
  styles: {},
  styleOrder: [],
  variables: {},
  variableModes: {},
};

const project = (name) => ({
  format: 'groma',
  formatVersion: 1,
  name,
  createdAt: Date.now(),
  updatedAt: Date.now(),
});

writeFileSync(join(sourceDir, 'scene.json'), JSON.stringify(sourceScene, null, 2));
writeFileSync(join(sourceDir, 'project.json'), JSON.stringify(project('组件样式来源'), null, 2));
writeFileSync(join(targetDir, 'scene.json'), JSON.stringify(targetScene, null, 2));
writeFileSync(join(targetDir, 'project.json'), JSON.stringify(project('组件样式接收'), null, 2));
console.log(sourceDir);
console.log(targetDir);

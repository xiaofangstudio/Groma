import fs from 'node:fs';

const file = 'C:/Users/ASUS/Documents/Groma/Groma-自检.groma/scene.json';
const scene = JSON.parse(fs.readFileSync(file, 'utf8'));
const frame = scene.nodes['frame-1'];

frame.fills = [{
  type: 'linear', color: '#F7F3EA', opacity: 1,
  x1: 0, y1: 0, x2: 1440, y2: 900,
  stops: [
    { offset: 0, color: '#F8F2E7', opacity: 1 },
    { offset: 0.34, color: '#DCE8FA', opacity: 1 },
    { offset: 0.66, color: '#E5DCF6', opacity: 1 },
    { offset: 1, color: '#D6F0E6', opacity: 1 },
  ],
}];

const base = (id, type, name, x, y, w, h, fill, radius = 0) => ({
  id, type, name, parentId: 'frame-1', children: [], x, y, w, h, rotation: 0, opacity: 1,
  visible: true, locked: false, clipContent: false, cornerRadius: radius, cornerSmoothing: radius ? 60 : 0,
  fills: fill ? [{ type: 'solid', color: fill, opacity: 1 }] : [],
});

const bg1 = base('bg-1', 'rect', '珊瑚色块', 420, 120, 300, 300, '#E86A5E', 54);
const bg2 = base('bg-2', 'rect', '蓝色块', 610, 210, 260, 260, '#6B8CFF', 130);
const bg3 = base('bg-3', 'ellipse', '暖黄圆', 880, 180, 170, 170, '#F7C948');
const glass1 = base('glass-1', 'rect', '液态玻璃卡', 470, 230, 420, 230, null, 42);
glass1.fills = [{ type: 'solid', color: '#FFFFFF', opacity: 0.08 }];
glass1.strokes = [{ color: '#FFFFFF', opacity: 0.45, width: 1.5, align: 'inside', cap: 'butt', join: 'round', dash: [] }];
glass1.appearanceStack = [{
  id: 'mat-demo-glass', kind: 'liquid-glass', name: '液态玻璃', visible: true, opacity: 1, blend: 'normal',
  tint: '#FFFFFF', tintStrength: 0.08, depth: 52, roughness: 0.03, grain: 0.015, scale: 1, angle: 132, dispersion: 0.62, highlight: 1.45,
}];

const frost = base('glass-2', 'rect', '磨砂亚克力', 830, 460, 260, 180, null, 36);
frost.fills = [{ type: 'solid', color: '#FFFFFF', opacity: 0.16 }];
frost.strokes = [{ color: '#FFFFFF', opacity: 0.32, width: 1, align: 'inside', cap: 'butt', join: 'round', dash: [] }];
frost.appearanceStack = [{
  id: 'mat-demo-frost', kind: 'frosted-acrylic', name: '磨砂亚克力', visible: true, opacity: 1, blend: 'overlay',
  tint: '#FFF8EF', tintStrength: 0.32, depth: 9, roughness: 0.58, grain: 0.2, scale: 1.8, angle: 120, dispersion: 0, highlight: 0.52,
}];

const neon = base('neon-1', 'rect', '霓虹胶囊', 830, 160, 270, 104, '#1B1430', 52);
neon.appearanceStack = [{
  id: 'mat-demo-neon', kind: 'neon-tube', name: '霓虹灯管', visible: true, opacity: 1, blend: 'screen',
  tint: '#53D8FF', tintStrength: 0.58, depth: 0, roughness: 0.18, grain: 0, scale: 1, angle: 90, dispersion: 0.15, highlight: 2.2,
}];

const holo = base('holo-1', 'rect', '全息箔', 830, 300, 270, 130, null, 30);
holo.fills = [{ type: 'solid', color: '#FFFFFF', opacity: 0.05 }];
holo.appearanceStack = [{
  id: 'mat-demo-holo', kind: 'holographic-foil', name: '全息箔', visible: true, opacity: 1, blend: 'screen',
  tint: '#FFFFFF', tintStrength: 0.04, depth: 6, roughness: 0.1, grain: 0.04, scale: 1, angle: 35, dispersion: 0.9, highlight: 1,
}];

const caption = base('text-3', 'text', '材质演示标题', 470, 490, 620, 60, '#2A2418');
Object.assign(caption, {
  text: '空间材质栈 · 液态玻璃 / 磨砂 / 霓虹 / 全息',
  fontSize: 26,
  fontWeight: 600,
  fills: [{ type: 'solid', color: '#2A2418', opacity: 1 }],
});

for (const node of [bg1, bg2, bg3, glass1, frost, neon, holo, caption]) scene.nodes[node.id] = node;
frame.children = ['rect-1', 'bg-1', 'bg-2', 'bg-3', 'ellipse-1', 'text-1', 'text-2', 'rect-2', 'glass-1', 'glass-2', 'neon-1', 'holo-1', 'text-3'];

fs.writeFileSync(file, JSON.stringify(scene, null, 2));
console.log('material demo patched');

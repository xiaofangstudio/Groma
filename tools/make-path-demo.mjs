import fs from 'node:fs';
import path from 'node:path';

const root = 'C:/Users/ASUS/Documents/Groma/Groma-路径自检.groma';
fs.mkdirSync(path.join(root, 'assets'), { recursive: true });
fs.mkdirSync(path.join(root, 'snapshots'), { recursive: true });

const r2 = (v) => Math.round(v * 100) / 100;

function penPathData(anchors, closed) {
  if (!anchors.length) return '';
  const parts = [`M ${r2(anchors[0].x)} ${r2(anchors[0].y)}`];
  for (let i = 1; i < anchors.length; i += 1) {
    const a = anchors[i - 1];
    const b = anchors[i];
    const curved = Math.hypot(a.x - a.outX, a.y - a.outY) > 0.01 || Math.hypot(b.x - b.inX, b.y - b.inY) > 0.01;
    parts.push(curved
      ? `C ${r2(a.outX)} ${r2(a.outY)} ${r2(b.inX)} ${r2(b.inY)} ${r2(b.x)} ${r2(b.y)}`
      : `L ${r2(b.x)} ${r2(b.y)}`);
  }
  if (closed && anchors.length >= 3) {
    const a = anchors[anchors.length - 1];
    const b = anchors[0];
    const curved = Math.hypot(a.x - a.outX, a.y - a.outY) > 0.01 || Math.hypot(b.x - b.inX, b.y - b.inY) > 0.01;
    parts.push(curved
      ? `C ${r2(a.outX)} ${r2(a.outY)} ${r2(b.inX)} ${r2(b.inY)} ${r2(b.x)} ${r2(b.y)}`
      : `L ${r2(b.x)} ${r2(b.y)}`);
    parts.push('Z');
  }
  return parts.join(' ');
}

const anchor = (x, y, inX = x, inY = y, outX = x, outY = y, vertexId) => ({
  x, y, inX, inY, outX, outY, ...(vertexId ? { vertexId } : {}),
});

const base = (id, type, name, x, y, w, h, parentId = 'frame-1') => ({
  id, type, name, parentId, children: [], x, y, w, h, rotation: 0, opacity: 1,
  visible: true, locked: false, clipContent: false, cornerRadius: 0, fills: [],
});

const frame = base('frame-1', 'frame', '路径内核 1440', 0, 0, 1440, 900, 'root-1');
frame.clipContent = true;
frame.fills = [{
  type: 'linear', color: '#F7F3EA', opacity: 1, x1: 0, y1: 0, x2: 1440, y2: 900,
  stops: [
    { offset: 0, color: '#F8F0E1', opacity: 1 },
    { offset: 0.4, color: '#DCE8FA', opacity: 1 },
    { offset: 0.72, color: '#E7DAF9', opacity: 1 },
    { offset: 1, color: '#D3F0E5', opacity: 1 },
  ],
}];

const bg1 = base('bg-1', 'rect', '珊瑚', 190, 180, 330, 300);
bg1.cornerRadius = 70;
bg1.fills = [{ type: 'solid', color: '#E86A5E', opacity: 1 }];
const bg2 = base('bg-2', 'ellipse', '蓝圆', 420, 230, 280, 280);
bg2.fills = [{ type: 'solid', color: '#6B8CFF', opacity: 1 }];
const bg3 = base('bg-3', 'rect', '暖黄', 600, 180, 220, 260);
bg3.cornerRadius = 48;
bg3.fills = [{ type: 'solid', color: '#F7C948', opacity: 1 }];

const waveAnchors = [
  anchor(0, 90, 0, 90, 140, 0),
  anchor(350, 30, 230, 0, 460, 70),
  anchor(700, 100, 560, 70, 700, 100),
  anchor(700, 250, 700, 250, 560, 250),
  anchor(350, 200, 460, 250, 230, 200),
  anchor(0, 230, 140, 230, 0, 230),
];
const wave = base('path-glass', 'path', '液态玻璃波浪', 150, 160, 700, 250);
wave.pathW = 700;
wave.pathH = 250;
wave.pathContours = [{ anchors: waveAnchors, closed: true }];
wave.pathData = penPathData(waveAnchors, true);
wave.fills = [{ type: 'solid', color: '#FFFFFF', opacity: 0.1 }];
wave.strokes = [{ color: '#FFFFFF', opacity: 0.5, width: 1.5, align: 'inside', cap: 'butt', join: 'round', dash: [] }];
wave.appearanceStack = [{
  id: 'mat-path-glass', kind: 'liquid-glass', name: '液态玻璃', visible: true, opacity: 1, blend: 'normal',
  tint: '#FFFFFF', tintStrength: 0.07, depth: 58, roughness: 0.02, grain: 0.012, scale: 1, angle: 132, dispersion: 0.7, highlight: 1.5,
}];

const textAnchors = [
  anchor(0, 160, 0, 160, 120, 20, 'v-text-0'),
  anchor(260, 40, 160, 20, 360, 60, 'v-text-1'),
  anchor(520, 160, 420, 140, 520, 160, 'v-text-2'),
  anchor(720, 60, 620, 160, 720, 60, 'v-text-3'),
];
const pathText = base('path-text', 'path', '路径文字', 130, 530, 720, 220);
pathText.pathW = 720;
pathText.pathH = 220;
pathText.pathContours = [{ anchors: textAnchors, closed: false }];
pathText.pathData = penPathData(textAnchors, false);
pathText.fills = [{ type: 'solid', color: '#201A12', opacity: 1 }];
pathText.pathText = 'Groma 路径内核 · 文字贴着任意曲线走';
pathText.pathTextFontSize = 28;
pathText.pathTextAlign = 'center';
pathText.pathTextSide = 'left';
pathText.pathTextOffset = 0;
pathText.pathTextSpacing = 1;

const main = [anchor(0, 170), anchor(160, 170, 160, 170, 160, 170, 'v-branch'), anchor(320, 170)];
const up = [anchor(160, 170, 160, 170, 160, 170, 'v-branch'), anchor(160, 40, 160, 40, 160, 40), anchor(280, 40, 280, 40, 280, 40)];
const down = [anchor(160, 170, 160, 170, 160, 170, 'v-branch'), anchor(160, 300, 160, 300, 160, 300), anchor(50, 380, 50, 380, 50, 380)];
const network = base('path-network', 'path', '矢量网络分支', 1030, 260, 320, 380);
network.pathW = 320;
network.pathH = 380;
network.pathContours = [{ anchors: main, closed: false }, { anchors: up, closed: false }, { anchors: down, closed: false }];
network.pathData = [penPathData(main, false), penPathData(up, false), penPathData(down, false)].join(' ');
network.fills = [];
network.strokes = [{ color: '#1E3A5F', opacity: 1, width: 3, align: 'center', cap: 'round', join: 'round', dash: [], startArrow: false, endArrow: false }];

const imported = base('path-imported', 'path', '导入路径', 980, 700, 380, 90);
imported.pathW = 380;
imported.pathH = 90;
imported.pathData = 'M 0 70 C 40 0 120 0 170 45 C 220 90 300 90 380 20';
imported.fills = [];
imported.strokes = [{ color: '#8A5A17', opacity: 1, width: 2.5, align: 'center', cap: 'round', join: 'round', dash: [], startArrow: false, endArrow: false }];

const profile = base('path-profile', 'path', '可变宽描边', 980, 820, 320, 48);
profile.pathW = 320;
profile.pathH = 48;
const profileAnchors = [
  anchor(0, 24, 0, 24, 40, 2),
  anchor(110, 24, 80, 2, 140, 46),
  anchor(210, 24, 180, 46, 240, 2),
  anchor(320, 24, 280, 2, 320, 24),
];
profile.pathContours = [{ anchors: profileAnchors, closed: false }];
profile.pathData = penPathData(profileAnchors, false);
profile.fills = [];
profile.strokes = [{
  color: '#8A5A17', opacity: 1, width: 16, align: 'center', cap: 'butt', join: 'round', dash: [],
  startArrow: false, endArrow: false,
  widthProfile: [{ at: 0, ratio: 0.12 }, { at: 0.5, ratio: 1 }, { at: 1, ratio: 0.12 }],
}];

const title = base('text-title', 'text', '标题', 150, 74, 900, 54);
Object.assign(title, {
  text: 'Path Kernel · 路径网络 / 路径文字 / 任意形状材质',
  fontSize: 34,
  fontWeight: 700,
  fills: [{ type: 'solid', color: '#201A12', opacity: 1 }],
});

const captionGlass = base('text-glass', 'text', '玻璃说明', 170, 410, 640, 28);
Object.assign(captionGlass, {
  text: '液态玻璃沿真实波浪轮廓折射，不再按包围盒铺矩形',
  fontSize: 14,
  fontWeight: 600,
  fills: [{ type: 'solid', color: '#5D5344', opacity: 1 }],
});

const captionText = base('text-path-caption', 'text', '路径文字说明', 130, 790, 760, 26);
Object.assign(captionText, {
  text: '路径文字支持字号、偏移、居中/终点、左右侧与字距，SVG 同步导出 textPath',
  fontSize: 13,
  fontWeight: 500,
  fills: [{ type: 'solid', color: '#6B6050', opacity: 1 }],
});

const captionNetwork = base('text-network', 'text', '网络说明', 1010, 650, 320, 26);
Object.assign(captionNetwork, {
  text: '共享顶点起分支：一个节点三条边',
  fontSize: 13,
  fontWeight: 600,
  fills: [{ type: 'solid', color: '#1E3A5F', opacity: 1 }],
});

const rootNode = {
  id: 'root-1', type: 'page', name: '页面 1', parentId: null, children: ['frame-1'],
  x: 0, y: 0, w: 0, h: 0, rotation: 0, opacity: 1, visible: true, locked: false,
  clipContent: false, fills: [], cornerRadius: 0,
};

frame.children = ['bg-1', 'bg-2', 'bg-3', 'path-glass', 'text-title', 'text-glass', 'path-text', 'text-path-caption', 'path-network', 'text-network', 'path-imported', 'path-profile'];
const nodes = {
  'root-1': rootNode,
  'frame-1': frame,
  'bg-1': bg1,
  'bg-2': bg2,
  'bg-3': bg3,
  'path-glass': wave,
  'path-text': pathText,
  'path-network': network,
  'path-imported': imported,
  'path-profile': profile,
  'text-title': title,
  'text-glass': captionGlass,
  'text-path-caption': captionText,
  'text-network': captionNetwork,
};

const scene = { version: 1, name: 'Groma-路径自检', pages: [{ id: 'page-1', name: '页面 1', rootId: 'root-1', background: '#E9E8E4' }], nodes, materialPresets: [] };
fs.writeFileSync(path.join(root, 'project.json'), JSON.stringify({
  format: 'groma', formatVersion: 1, name: 'Groma-路径自检', createdAt: Date.now(), updatedAt: Date.now(),
}, null, 2));
fs.writeFileSync(path.join(root, 'scene.json'), JSON.stringify(scene, null, 2));
console.log(root);

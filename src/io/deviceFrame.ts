/**
 * 设备边框：写实矢量外壳 + 中间挖空的屏幕区域。
 *
 * 全部用 SVG 画（金属渐变、按键、刘海/打孔、下巴、底座、表带），
 * 不依赖外部图片：离线可用、任意分辨率清晰、没有版权问题。
 * 屏幕是 evenodd 挖出的真洞，画板内容从洞里透出来，天然可交互。
 */
export type DeviceFrameId =
  | 'none'
  | 'phone'
  | 'phone-android'
  | 'tablet'
  | 'laptop'
  | 'desktop'
  | 'tv'
  | 'watch';

export interface DeviceScreen {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
}

export interface DeviceFrameSpec {
  id: Exclude<DeviceFrameId, 'none'>;
  label: string;
  hint: string;
  viewBox: { w: number; h: number };
  screen: DeviceScreen;
  /** 网页预览里的设备宽度（CSS px），高度按 viewBox 比例推出来 */
  deviceWidth: number;
  /** 位图合成时的目标宽度（像素） */
  rasterWidth: number;
  defs: string;
  body: string;
  glass: string;
}

const n = (value: number) => String(Math.round(value * 100) / 100);
const n3 = (value: number) => String(Math.round(value * 1000) / 1000);

/** 圆角矩形路径（顺时针）。 */
export function roundRect(x: number, y: number, w: number, h: number, r: number): string {
  const k = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  return [
    `M${n(x + k)} ${n(y)}`,
    `H${n(x + w - k)}`,
    `A${n(k)} ${n(k)} 0 0 1 ${n(x + w)} ${n(y + k)}`,
    `V${n(y + h - k)}`,
    `A${n(k)} ${n(k)} 0 0 1 ${n(x + w - k)} ${n(y + h)}`,
    `H${n(x + k)}`,
    `A${n(k)} ${n(k)} 0 0 1 ${n(x)} ${n(y + h - k)}`,
    `V${n(y + k)}`,
    `A${n(k)} ${n(k)} 0 0 1 ${n(x + k)} ${n(y)}Z`,
  ].join('');
}

/** 外框减屏幕洞，一条 path 两个子路径，evenodd 挖空。 */
function ring(outer: string, inner: string): string {
  return `${outer}${inner.replace(/^M/, 'M')}`;
}

const metalGradient = (
  id: string,
  stops: [number, string][],
  angle = { x1: 0.05, y1: 0, x2: 0.95, y2: 1 },
) =>
  `<linearGradient id="${id}" x1="${angle.x1}" y1="${angle.y1}" x2="${angle.x2}" y2="${angle.y2}">${stops
    .map(([offset, color]) => `<stop offset="${offset}" stop-color="${color}"/>`)
    .join('')}</linearGradient>`;

const PHONE: DeviceFrameSpec = (() => {
  const viewBox = { w: 1000, h: 2060 };
  const screen = { x: 36, y: 36, w: 928, h: 1988, r: 122 };
  const outer = roundRect(10, 10, 980, 2040, 150);
  const inner = roundRect(screen.x, screen.y, screen.w, screen.h, screen.r);
  const defs = [
    metalGradient('df-phone-metal', [
      [0, '#55585D'],
      [0.06, '#9A9DA2'],
      [0.17, '#EAECEE'],
      [0.34, '#AEB1B6'],
      [0.5, '#DEE0E3'],
      [0.66, '#8B8E93'],
      [0.83, '#C8CACE'],
      [1, '#4A4D52'],
    ]),
    `<linearGradient id="df-phone-glass" x1="0" y1="0" x2="0.75" y2="1">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.13"/>
      <stop offset="0.32" stop-color="#FFFFFF" stop-opacity="0.03"/>
      <stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>`,
    `<radialGradient id="df-phone-cam" cx="0.38" cy="0.3" r="0.85">
      <stop offset="0" stop-color="#33465C"/>
      <stop offset="0.55" stop-color="#0B1220"/>
      <stop offset="1" stop-color="#04060A"/>
    </radialGradient>`,
    `<linearGradient id="df-phone-btn" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#5E6166"/>
      <stop offset="0.45" stop-color="#C4C6CA"/>
      <stop offset="1" stop-color="#6B6E73"/>
    </linearGradient>`,
  ].join('');
  const body = [
    `<path d="${ring(outer, inner)}" fill="url(#df-phone-metal)" fill-rule="evenodd"/>`,
    `<path d="${inner}" fill="none" stroke="#05060A" stroke-width="18"/>`,
    `<path d="${outer}" fill="none" stroke="#FFFFFF" stroke-opacity="0.30" stroke-width="1.6"/>`,
    `<path d="${inner}" fill="none" stroke="#FFFFFF" stroke-opacity="0.10" stroke-width="1.4"/>`,
    `<rect x="2" y="372" width="10" height="60" rx="5" fill="url(#df-phone-btn)"/>`,
    `<rect x="2" y="468" width="10" height="94" rx="5" fill="url(#df-phone-btn)"/>`,
    `<rect x="2" y="586" width="10" height="94" rx="5" fill="url(#df-phone-btn)"/>`,
    `<rect x="988" y="512" width="10" height="132" rx="5" fill="url(#df-phone-btn)"/>`,
    `<rect x="365" y="62" width="270" height="78" rx="39" fill="#07080A"/>`,
    `<circle cx="600" cy="101" r="15" fill="url(#df-phone-cam)"/>`,
    `<circle cx="600" cy="101" r="6" fill="#0C1626"/>`,
    `<circle cx="596" cy="97" r="2" fill="#7FA7D6" fill-opacity="0.55"/>`,
  ].join('');
  const glass = `<path d="${inner}" fill="url(#df-phone-glass)"/>`;
  return {
    id: 'phone',
    label: '手机',
    hint: '钛金属直边 · 灵动岛',
    viewBox,
    screen,
    deviceWidth: 372,
    rasterWidth: 1000,
    defs,
    body,
    glass,
  };
})();

const PHONE_ANDROID: DeviceFrameSpec = (() => {
  const viewBox = { w: 1000, h: 2100 };
  const screen = { x: 24, y: 24, w: 952, h: 2052, r: 108 };
  const outer = roundRect(8, 8, 984, 2084, 130);
  const inner = roundRect(screen.x, screen.y, screen.w, screen.h, screen.r);
  const defs = [
    metalGradient('df-android-metal', [
      [0, '#26282C'],
      [0.08, '#4B4E54'],
      [0.22, '#7D8086'],
      [0.4, '#3A3D42'],
      [0.62, '#6E7177'],
      [0.85, '#2D3035'],
      [1, '#17191C'],
    ]),
    `<linearGradient id="df-android-glass" x1="0" y1="0" x2="0.7" y2="1">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.10"/>
      <stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>`,
    `<radialGradient id="df-android-cam" cx="0.35" cy="0.3" r="0.9">
      <stop offset="0" stop-color="#3A4A60"/>
      <stop offset="1" stop-color="#05070A"/>
    </radialGradient>`,
  ].join('');
  const body = [
    `<path d="${ring(outer, inner)}" fill="url(#df-android-metal)" fill-rule="evenodd"/>`,
    `<path d="${inner}" fill="none" stroke="#07080B" stroke-width="14"/>`,
    `<path d="${outer}" fill="none" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="1.4"/>`,
    `<rect x="2" y="470" width="8" height="120" rx="4" fill="#5A5D63"/>`,
    `<rect x="990" y="500" width="8" height="150" rx="4" fill="#5A5D63"/>`,
    `<circle cx="500" cy="70" r="26" fill="#08090C"/>`,
    `<circle cx="500" cy="70" r="11" fill="url(#df-android-cam)"/>`,
  ].join('');
  const glass = `<path d="${inner}" fill="url(#df-android-glass)"/>`;
  return {
    id: 'phone-android',
    label: '手机 · 打孔',
    hint: '窄边直屏 · 居中打孔',
    viewBox,
    screen,
    deviceWidth: 372,
    rasterWidth: 1000,
    defs,
    body,
    glass,
  };
})();

const TABLET: DeviceFrameSpec = (() => {
  const viewBox = { w: 1200, h: 1600 };
  const screen = { x: 52, y: 52, w: 1096, h: 1496, r: 58 };
  const outer = roundRect(8, 8, 1184, 1584, 106);
  const inner = roundRect(screen.x, screen.y, screen.w, screen.h, screen.r);
  const defs = [
    metalGradient('df-tablet-metal', [
      [0, '#7C7F84'],
      [0.1, '#C3C5C9'],
      [0.24, '#EDEEF0'],
      [0.44, '#A8ABB0'],
      [0.6, '#DCDEE1'],
      [0.78, '#8F9297'],
      [1, '#63666B'],
    ]),
    `<radialGradient id="df-tablet-cam" cx="0.35" cy="0.3" r="0.9">
      <stop offset="0" stop-color="#33465C"/>
      <stop offset="1" stop-color="#05070A"/>
    </radialGradient>`,
  ].join('');
  const body = [
    `<path d="${ring(outer, inner)}" fill="url(#df-tablet-metal)" fill-rule="evenodd"/>`,
    `<path d="${inner}" fill="none" stroke="#06070A" stroke-width="12"/>`,
    `<path d="${outer}" fill="none" stroke="#FFFFFF" stroke-opacity="0.32" stroke-width="1.5"/>`,
    `<circle cx="600" cy="30" r="9" fill="#2A2D33"/>`,
    `<circle cx="600" cy="30" r="4" fill="url(#df-tablet-cam)"/>`,
  ].join('');
  const glass = `<path d="${inner}" fill="#FFFFFF" fill-opacity="0.02"/>`;
  return {
    id: 'tablet',
    label: '平板',
    hint: '等宽铝边 · 竖屏',
    viewBox,
    screen,
    deviceWidth: 616,
    rasterWidth: 1300,
    defs,
    body,
    glass,
  };
})();

const LAPTOP: DeviceFrameSpec = (() => {
  const viewBox = { w: 1900, h: 1240 };
  const screen = { x: 148, y: 44, w: 1604, h: 1030, r: 8 };
  const lid = roundRect(110, 6, 1680, 1108, 30);
  const inner = roundRect(screen.x, screen.y, screen.w, screen.h, screen.r);
  const base = 'M52 1114H1848A16 16 0 0 1 1864 1128L1842 1168A18 18 0 0 1 1824 1178H76A18 18 0 0 1 58 1168L36 1128A16 16 0 0 1 52 1114Z';
  const defs = [
    metalGradient('df-laptop-metal', [
      [0, '#8A8D92'],
      [0.12, '#D6D8DB'],
      [0.3, '#F1F2F4'],
      [0.55, '#B7BABF'],
      [0.78, '#E3E5E7'],
      [1, '#7E8186'],
    ]),
    `<linearGradient id="df-laptop-base" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#DFE2E5"/>
      <stop offset="0.45" stop-color="#C3C7CC"/>
      <stop offset="1" stop-color="#8E9297"/>
    </linearGradient>`,
    `<linearGradient id="df-laptop-lip" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.75"/>
      <stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>`,
  ].join('');
  const body = [
    `<path d="${ring(lid, inner)}" fill="url(#df-laptop-metal)" fill-rule="evenodd"/>`,
    `<path d="${inner}" fill="none" stroke="#0A0B0D" stroke-width="10"/>`,
    `<path d="${lid}" fill="none" stroke="#FFFFFF" stroke-opacity="0.38" stroke-width="1.5"/>`,
    `<path d="M830 44H1070V62A10 10 0 0 1 1060 72H840A10 10 0 0 1 830 62Z" fill="#07080A"/>`,
    `<circle cx="950" cy="54" r="4.5" fill="#243040"/>`,
    `<circle cx="950" cy="54" r="2" fill="#5E87B5" fill-opacity="0.7"/>`,
    `<path d="${base}" fill="url(#df-laptop-base)"/>`,
    `<path d="M56 1122H1844" stroke="#FFFFFF" stroke-opacity="0.8" stroke-width="2"/>`,
    `<path d="M66 1170H1834" stroke="#6E7176" stroke-opacity="0.42" stroke-width="1.4"/>`,
    `<path d="${base}" fill="none" stroke="#6B6E73" stroke-opacity="0.35" stroke-width="1"/>`,
  ].join('');
  const glass = `<path d="${inner}" fill="url(#df-laptop-lip)" fill-opacity="0.06"/>`;
  return {
    id: 'laptop',
    label: '笔记本',
    hint: '窄边屏 · 金属底座',
    viewBox,
    screen,
    deviceWidth: 1180,
    rasterWidth: 1900,
    defs,
    body,
    glass,
  };
})();

const DESKTOP: DeviceFrameSpec = (() => {
  const viewBox = { w: 1800, h: 1420 };
  const screen = { x: 58, y: 26, w: 1684, h: 1000, r: 6 };
  const panel = roundRect(30, 6, 1740, 1064, 22);
  const inner = roundRect(screen.x, screen.y, screen.w, screen.h, screen.r);
  const defs = [
    metalGradient('df-desktop-metal', [
      [0, '#3F4247'],
      [0.14, '#6F7278'],
      [0.38, '#494C52'],
      [0.62, '#7A7D83'],
      [0.86, '#3A3D42'],
      [1, '#232529'],
    ]),
    `<linearGradient id="df-desktop-stand" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#5E6166"/>
      <stop offset="0.45" stop-color="#C9CBCF"/>
      <stop offset="0.62" stop-color="#E4E6E8"/>
      <stop offset="1" stop-color="#5A5D62"/>
    </linearGradient>`,
  ].join('');
  const body = [
    `<path d="${ring(panel, inner)}" fill="url(#df-desktop-metal)" fill-rule="evenodd"/>`,
    `<path d="${inner}" fill="none" stroke="#06070A" stroke-width="10"/>`,
    `<path d="${panel}" fill="none" stroke="#FFFFFF" stroke-opacity="0.20" stroke-width="1.4"/>`,
    `<circle cx="900" cy="1044" r="7" fill="#8F9297"/>`,
    `<path d="M836 1070H964L986 1330H814Z" fill="url(#df-desktop-stand)"/>`,
    `<path d="M814 1330H986L1010 1344H790Z" fill="#B9BCC1"/>`,
    `<rect x="620" y="1342" width="560" height="34" rx="17" fill="url(#df-desktop-stand)"/>`,
    `<ellipse cx="900" cy="1376" rx="286" ry="7" fill="#1E2024" fill-opacity="0.18"/>`,
  ].join('');
  const glass = `<path d="${inner}" fill="#FFFFFF" fill-opacity="0.02"/>`;
  return {
    id: 'desktop',
    label: '显示器',
    hint: '窄边显示器 · 金属底座',
    viewBox,
    screen,
    deviceWidth: 1080,
    rasterWidth: 1800,
    defs,
    body,
    glass,
  };
})();

const TV: DeviceFrameSpec = (() => {
  const viewBox = { w: 2000, h: 1250 };
  const screen = { x: 68, y: 21, w: 1864, h: 1048, r: 3 };
  const panel = roundRect(4, 0, 1992, 1092, 8);
  const inner = roundRect(screen.x, screen.y, screen.w, screen.h, screen.r);
  const defs = [
    metalGradient('df-tv-metal', [
      [0, '#141518'],
      [0.2, '#2C2E33'],
      [0.5, '#1A1C20'],
      [0.8, '#303237'],
      [1, '#101113'],
    ], { x1: 0, y1: 0, x2: 1, y2: 0 }),
    `<linearGradient id="df-tv-stand" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3C3F44"/>
      <stop offset="0.55" stop-color="#22242A"/>
      <stop offset="1" stop-color="#0E0F12"/>
    </linearGradient>`,
  ].join('');
  const body = [
    `<path d="${ring(panel, inner)}" fill="url(#df-tv-metal)" fill-rule="evenodd"/>`,
    `<path d="${inner}" fill="none" stroke="#000000" stroke-width="6"/>`,
    `<path d="${panel}" fill="none" stroke="#FFFFFF" stroke-opacity="0.16" stroke-width="1.2"/>`,
    `<circle cx="1000" cy="1074" r="4" fill="#5EE6A8" fill-opacity="0.9"/>`,
    `<path d="M940 1092H1060L1042 1180H958Z" fill="url(#df-tv-stand)"/>`,
    `<rect x="766" y="1178" width="468" height="34" rx="17" fill="url(#df-tv-stand)"/>`,
    `<rect x="766" y="1178" width="468" height="7" rx="3.5" fill="#FFFFFF" fill-opacity="0.10"/>`,
    `<ellipse cx="1000" cy="1218" rx="360" ry="8" fill="#000000" fill-opacity="0.18"/>`,
  ].join('');
  const glass = `<path d="${inner}" fill="#FFFFFF" fill-opacity="0.02"/>`;
  return {
    id: 'tv',
    label: '电视',
    hint: '超窄边框 · 客厅大屏',
    viewBox,
    screen,
    deviceWidth: 1240,
    rasterWidth: 2000,
    defs,
    body,
    glass,
  };
})();

const WATCH: DeviceFrameSpec = (() => {
  const viewBox = { w: 800, h: 1160 };
  const screen = { x: 176, y: 316, w: 448, h: 528, r: 110 };
  const caseRect = roundRect(140, 280, 520, 600, 150);
  const inner = roundRect(screen.x, screen.y, screen.w, screen.h, screen.r);
  const defs = [
    metalGradient('df-watch-metal', [
      [0, '#6E7176'],
      [0.14, '#C9CBCF'],
      [0.3, '#F0F1F3'],
      [0.5, '#A9ACB1'],
      [0.7, '#DEE0E2'],
      [0.88, '#8B8E93'],
      [1, '#5B5E63'],
    ]),
    `<linearGradient id="df-watch-band" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#2A2C31"/>
      <stop offset="0.3" stop-color="#4A4D53"/>
      <stop offset="0.55" stop-color="#33363B"/>
      <stop offset="1" stop-color="#1B1D21"/>
    </linearGradient>`,
    `<linearGradient id="df-watch-crown" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#9A9DA2"/>
      <stop offset="0.4" stop-color="#E6E8EA"/>
      <stop offset="1" stop-color="#83868B"/>
    </linearGradient>`,
  ].join('');
  const body = [
    `<path d="M258 300H542L556 0H244Z" fill="url(#df-watch-band)"/>`,
    `<path d="M258 860H542L556 1160H244Z" fill="url(#df-watch-band)"/>`,
    `<path d="M300 40H500M300 82H500M300 1080H500M300 1118H500" stroke="#000000" stroke-opacity="0.25" stroke-width="3"/>`,
    `<path d="${ring(caseRect, inner)}" fill="url(#df-watch-metal)" fill-rule="evenodd"/>`,
    `<path d="${inner}" fill="none" stroke="#05060A" stroke-width="12"/>`,
    `<path d="${caseRect}" fill="none" stroke="#FFFFFF" stroke-opacity="0.34" stroke-width="1.5"/>`,
    `<rect x="656" y="452" width="36" height="96" rx="18" fill="url(#df-watch-crown)"/>`,
    `<rect x="656" y="576" width="28" height="60" rx="14" fill="#7B7E83"/>`,
    `<path d="M664 470V530M674 470V530M684 470V530" stroke="#6F7277" stroke-opacity="0.55" stroke-width="1.6"/>`,
  ].join('');
  const glass = `<path d="${inner}" fill="#FFFFFF" fill-opacity="0.03"/>`;
  return {
    id: 'watch',
    label: '手表',
    hint: '圆角方表 · 数码表冠',
    viewBox,
    screen,
    deviceWidth: 292,
    rasterWidth: 700,
    defs,
    body,
    glass,
  };
})();

const SPECS: DeviceFrameSpec[] = [PHONE, PHONE_ANDROID, TABLET, LAPTOP, DESKTOP, TV, WATCH];

export function deviceFrames(): DeviceFrameSpec[] {
  return SPECS;
}

export function frameSpec(id: DeviceFrameId): DeviceFrameSpec | null {
  return SPECS.find((spec) => spec.id === id) ?? null;
}

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** 完整边框 SVG（含 defs），屏幕是 evenodd 挖出来的透明洞。 */
export function frameSvgMarkup(spec: DeviceFrameSpec, extraClass = ''): string {
  return `<svg class="groma-device-frame${extraClass ? ` ${extraClass}` : ''}" viewBox="0 0 ${spec.viewBox.w} ${spec.viewBox.h}" width="100%" height="100%" preserveAspectRatio="none" aria-hidden="true"><defs>${spec.defs}</defs>${spec.body}${spec.glass}</svg>`;
}

/** 位图合成用的独立 SVG（显式宽高，方便当成图片画进 canvas）。 */
export function standaloneFrameSvg(spec: DeviceFrameSpec, width: number): string {
  const height = Math.round((width * spec.viewBox.h) / spec.viewBox.w);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${spec.viewBox.w} ${spec.viewBox.h}" width="${width}" height="${height}" preserveAspectRatio="none"><defs>${spec.defs}</defs>${spec.body}${spec.glass}</svg>`;
}

/** 弹窗里的缩略图：屏幕位置先铺一块纸色占位。 */
export function framePreviewSvg(id: Exclude<DeviceFrameId, 'none'>, width = 54): string {
  const spec = frameSpec(id);
  if (!spec) return '';
  const height = Math.round((spec.viewBox.h / spec.viewBox.w) * width * 100) / 100;
  const { screen } = spec;
  return `<svg class="export-frame-art" viewBox="0 0 ${spec.viewBox.w} ${spec.viewBox.h}" width="${width}" height="${height}" aria-hidden="true"><defs>${spec.defs}</defs><rect x="${screen.x}" y="${screen.y}" width="${screen.w}" height="${screen.h}" rx="${screen.r}" fill="#D8D2C1" stroke="#B9B1A0" stroke-width="4"/>${spec.body}</svg>`;
}

export interface ScreenBox {
  left: number;
  top: number;
  width: number;
  height: number;
  radius: number;
  /** 屏幕在设备里实际渲染的像素尺寸 */
  pxWidth: number;
  pxHeight: number;
}

/** 屏幕在设备盒子里的百分比位置（边框和内容共用同一套比例）。 */
export function screenBoxPercent(spec: DeviceFrameSpec): ScreenBox {
  const sx = spec.deviceWidth / spec.viewBox.w;
  return {
    left: (spec.screen.x / spec.viewBox.w) * 100,
    top: (spec.screen.y / spec.viewBox.h) * 100,
    width: (spec.screen.w / spec.viewBox.w) * 100,
    height: (spec.screen.h / spec.viewBox.h) * 100,
    radius: spec.screen.r * sx,
    pxWidth: spec.screen.w * sx,
    pxHeight: spec.screen.h * sx,
  };
}

/** 按画板比例给一个合适的默认边框。 */
export function pickRecommendedFrame(width: number, height: number): DeviceFrameId {
  if (width <= 0 || height <= 0) return 'none';
  const ratio = width / height;
  if (width <= 340 && ratio > 0.6 && ratio < 0.95) return 'watch';
  if (ratio < 0.62) return 'phone';
  if (ratio < 0.95) return width >= 680 ? 'tablet' : 'phone';
  if (ratio <= 1.12) return 'tablet';
  if (ratio <= 1.5) return 'desktop';
  if (ratio <= 1.62) return 'laptop';
  return 'tv';
}

export interface PresentationOptions {
  title: string;
  width: number;
  height: number;
  body: string;
  frame: DeviceFrameId;
  transparent: boolean;
}

const STAGE_CSS = `
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  html, body { margin: 0; min-height: 100%; }
  body {
    background:
      radial-gradient(1100px 720px at 50% 36%, #FDFCF8 0%, #F2EFE5 46%, #E1DCCD 100%);
    color: #221C00;
    font: 13px/1.5 "Segoe UI", "Microsoft YaHei UI", "Noto Sans SC", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  body::before {
    content: ""; position: fixed; inset: 0; pointer-events: none;
    background-image: radial-gradient(rgba(34, 28, 0, 0.055) 1px, transparent 1px);
    background-size: 22px 22px;
  }
  .groma-stage { position: fixed; inset: 0; display: grid; place-items: center; padding: 46px 28px 68px; overflow: hidden; }
  .groma-floor { position: absolute; left: 50%; bottom: 6%; width: 62%; height: 90px; transform: translateX(-50%);
    background: radial-gradient(ellipse at center, rgba(34, 28, 0, 0.20), rgba(34, 28, 0, 0) 70%); filter: blur(6px); }
  .groma-device { position: relative; flex: none; transform-origin: center center; }
  .groma-screen { position: absolute; overflow: hidden; background: #FFFFFF; isolation: isolate; }
  body[data-frame="laptop"] .groma-screen,
  body[data-frame="desktop"] .groma-screen,
  body[data-frame="tv"] .groma-screen { background: #0C0D10; }
  .groma-screen > .groma-artboard { position: absolute; transform-origin: top left; }
  .groma-device-frame { position: absolute; inset: 0; pointer-events: none; display: block; }
  .groma-plain { position: fixed; inset: 0; display: none; background: #FFFFFF; overflow: hidden; }
  .groma-plain > .groma-artboard { position: absolute; transform-origin: top left; }
  body.is-plain .groma-plain { display: block; }
  body.is-plain .groma-device, body.is-plain .groma-floor { display: none; }
  body.is-plain .groma-caption { display: none; }
  .groma-bar { position: fixed; right: 18px; top: 16px; display: flex; gap: 8px; z-index: 6; }
  .groma-bar button {
    height: 32px; padding: 0 14px; border: 1px solid rgba(34, 28, 0, 0.16); border-radius: 999px;
    background: rgba(255, 255, 255, 0.82); color: #221C00; font: inherit; font-size: 12px; font-weight: 600;
    cursor: pointer; backdrop-filter: blur(8px); box-shadow: 0 1px 2px rgba(34, 28, 0, 0.06);
    transition: background 120ms ease, transform 120ms ease;
  }
  .groma-bar button:hover { background: #FFFFFF; transform: translateY(-1px); }
  .groma-bar button:focus-visible { outline: 2px solid #F2B705; outline-offset: 2px; }
  .groma-caption {
    position: fixed; left: 0; right: 0; bottom: 18px; text-align: center; font-size: 11px;
    letter-spacing: 0.08em; color: rgba(34, 28, 0, 0.45); z-index: 4;
  }
  .groma-caption strong { font-weight: 600; color: rgba(34, 28, 0, 0.62); }
  .groma-caption span { margin-left: 8px; }
  .groma-artboard { overflow: hidden; flex: none; isolation: isolate; background: #FFFFFF; }
  .groma-node { position: absolute; box-sizing: border-box; }
  .groma-img { position: absolute; display: block; object-fit: fill; }
  .groma-text { margin: 0; padding: 0; white-space: pre-wrap; overflow: hidden; word-break: break-word; }
  .groma-missing { display: flex; width: 100%; height: 100%; align-items: center; justify-content: center; color: #6D685E; background: #F1EFE9; font: 12px "Segoe UI", sans-serif; }
`;

/** 无边框：整页就是个画板，可被 iframe / 站点直接引用。 */
function plainShell(title: string, width: number, height: number, body: string, transparent: boolean): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="generator" content="Groma" />
<title>${esc(title)}</title>
<style>
html, body { margin: 0; min-height: 100%; background: ${transparent ? 'transparent' : '#FFFFFF'}; }
body { display: flex; align-items: flex-start; justify-content: flex-start; }
.groma-artboard { position: relative; overflow: hidden; flex: none; isolation: isolate; }
.groma-node { position: absolute; box-sizing: border-box; }
.groma-img { position: absolute; display: block; object-fit: fill; }
.groma-text { margin: 0; padding: 0; white-space: pre-wrap; overflow: hidden; word-break: break-word; }
.groma-missing { display: flex; width: 100%; height: 100%; align-items: center; justify-content: center; color: #6D685E; background: #F1EFE9; font: 12px "Segoe UI", sans-serif; }
</style>
</head>
<body>
<main class="groma-artboard" style="width:${n(width)}px;height:${n(height)}px;background:${transparent ? 'transparent' : '#FFFFFF'}">
${body}
</main>
</body>
</html>
`;
}

/**
 * 设备预览页：写实边框居中，画板按 contain 缩放进屏幕洞里；
 * 右上角可切「无边框」，点屏幕或按 Esc / F 进入全屏预览。
 */
export function buildPresentationHtml(options: PresentationOptions): string {
  const { title, width, height, body, frame, transparent } = options;
  const spec = frameSpec(frame);
  if (!spec) return plainShell(title, width, height, body, transparent);

  const box = screenBoxPercent(spec);
  const scale = Math.min(box.pxWidth / width, box.pxHeight / height);
  const cssWidth = spec.deviceWidth;
  const cssHeight = Math.round((spec.viewBox.h / spec.viewBox.w) * cssWidth * 100) / 100;
  const offsetX = Math.round(((box.pxWidth - width * scale) / 2) * 100) / 100;
  const offsetY = Math.round(((box.pxHeight - height * scale) / 2) * 100) / 100;
  const design = `<main class="groma-artboard" id="groma-artboard" style="width:${n(width)}px;height:${n(height)}px;background:#FFFFFF;left:${n3(offsetX)}px;top:${n3(offsetY)}px;transform:scale(${n3(scale)});transform-origin:top left">${body}</main>`;

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="generator" content="Groma" />
<title>${esc(title)} · 设备预览</title>
<style>${STAGE_CSS}</style>
</head>
<body data-frame="${spec.id}">
<div class="groma-stage">
  <div class="groma-floor" aria-hidden="true"></div>
  <div class="groma-device" id="groma-device" style="width:${cssWidth}px;height:${cssHeight}px">
    <div class="groma-screen" id="groma-screen" style="left:${n(box.left)}%;top:${n(box.top)}%;width:${n(box.width)}%;height:${n(box.height)}%;border-radius:${n(box.radius)}px">
      ${design}
    </div>
    ${frameSvgMarkup(spec)}
  </div>
</div>
<div class="groma-plain" id="groma-plain"></div>
<div class="groma-bar">
  <button type="button" id="groma-toggle">无边框</button>
  <button type="button" id="groma-fullscreen">全屏</button>
</div>
<p class="groma-caption"><strong>${esc(title)}</strong><span>Groma · ${n(width)} × ${n(height)} · ${esc(spec.label)}</span></p>
<script>
(function () {
  var W = ${n(width)}, H = ${n(height)};
  var artboard = document.getElementById('groma-artboard');
  var device = document.getElementById('groma-device');
  var screenBox = document.getElementById('groma-screen');
  var plain = document.getElementById('groma-plain');
  var toggle = document.getElementById('groma-toggle');
  var full = document.getElementById('groma-fullscreen');
  var baseLeft = ${n3(offsetX)}, baseTop = ${n3(offsetY)}, baseScale = ${n3(scale)};
  var deviceW = ${cssWidth}, deviceH = ${cssHeight};
  var plainMode = false;
  function fitDevice() {
    var s = Math.min(1, (window.innerWidth - 56) / deviceW, (window.innerHeight - 118) / deviceH);
    device.style.transform = 'scale(' + s + ')';
  }
  function fitPlain() {
    var s = Math.min((window.innerWidth - 24) / W, (window.innerHeight - 24) / H);
    artboard.style.left = ((window.innerWidth - W * s) / 2) + 'px';
    artboard.style.top = ((window.innerHeight - H * s) / 2) + 'px';
    artboard.style.transform = 'scale(' + s + ')';
  }
  function setPlain(next) {
    plainMode = next;
    document.body.classList.toggle('is-plain', next);
    if (next) {
      plain.appendChild(artboard);
      fitPlain();
    } else {
      screenBox.appendChild(artboard);
      artboard.style.left = baseLeft + 'px';
      artboard.style.top = baseTop + 'px';
      artboard.style.transform = 'scale(' + baseScale + ')';
      fitDevice();
    }
    toggle.textContent = next ? '设备边框' : '无边框';
  }
  toggle.addEventListener('click', function () { setPlain(!plainMode); });
  full.addEventListener('click', function () {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
  });
  device.addEventListener('click', function () { setPlain(true); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && plainMode) setPlain(false);
    if (e.key === 'f' || e.key === 'F') setPlain(!plainMode);
  });
  window.addEventListener('resize', function () { plainMode ? fitPlain() : fitDevice(); });
  fitDevice();
})();
</script>
</body>
</html>
`;
}

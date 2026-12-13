import { describe, expect, it } from 'vitest';
import { createDoc } from '../core/doc';
import { polygonPath, starPath } from '../core/shapes';
import type { SceneNode } from '../core/types';
import { registerImageAsset } from '../io/images';
import { renderFrameSvg, renderNodeSvg, renderSliceSvg } from './svg';

function rectNode(id: string, parentId: string): SceneNode {
  return {
    id,
    type: 'rect',
    name: '红色矩形',
    parentId,
    children: [],
    x: 20,
    y: 30,
    w: 80,
    h: 60,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    clipContent: false,
    fills: [{ type: 'solid', color: '#FF0000', opacity: 1 }],
    cornerRadius: 6,
  };
}

describe('SVG 导出', () => {
  it('开放路径的描边箭头导出为填充三角', () => {
    const doc = createDoc('SVG 箭头', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const anchors = [
      { x: 0, y: 50, inX: 0, inY: 50, outX: 0, outY: 50, vertexId: 'a' },
      { x: 120, y: 10, inX: 120, inY: 10, outX: 120, outY: 10, vertexId: 'b' },
    ];
    doc.nodes['arrow-p'] = {
      ...rectNode('arrow-p', frameId),
      type: 'path',
      fills: [],
      pathData: 'M 0 50 L 120 10',
      pathW: 140,
      pathH: 80,
      pathAnchors: anchors,
      pathClosed: false,
      strokes: [
        { color: '#2E6BE6', opacity: 1, width: 4, dash: [], align: 'center', cap: 'round', join: 'round', endArrow: true },
      ],
    };
    doc.nodes[frameId].children = ['arrow-p'];
    const result = renderNodeSvg(doc, 'arrow-p', false);
    expect(result?.svg).toContain('fill="#2E6BE6"');
    expect(result?.svg.match(/<path /g)?.length ?? 0).toBeGreaterThanOrEqual(2);
  });


  it('椭圆弧导出为 path，完整椭圆仍导出 ellipse', () => {
    const doc = createDoc('SVG 弧', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const arc = { ...rectNode('arc-a', frameId), type: 'ellipse' as const, w: 100, h: 100, arcStart: 30, arcSweep: 240, arcRatio: 0.4 };
    doc.nodes['arc-a'] = arc;
    doc.nodes[frameId].children = ['arc-a'];
    const result = renderFrameSvg(doc, frameId, false, 1);
    expect(result?.svg).toContain('<path d="M');
    expect(result?.svg).not.toContain('<ellipse cx="70" cy="80"');
  });

  it('按目标画板归零坐标并输出形状和尺寸', () => {
    const doc = createDoc('SVG 测试', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    doc.nodes['rect-a'] = rectNode('rect-a', frameId);
    doc.nodes[frameId].children = ['rect-a'];

    const result = renderFrameSvg(doc, frameId, false, 1);
    expect(result).not.toBeNull();
    expect(result?.width).toBe(400);
    expect(result?.height).toBe(300);
    expect(result?.svg).toContain('viewBox="0 0 400 300"');
    expect(result?.svg).toContain('x="20" y="30" width="80" height="60"');
    expect(result?.svg).toContain('fill="#FF0000"');
    expect(result?.svg).toContain('rx="6"');
  });

  it('可变宽度描边导出为填充轮廓，不退化成等宽', () => {
    const doc = createDoc('SVG 变宽', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    doc.nodes['profiled'] = {
      ...rectNode('profiled', frameId),
      fills: [],
      strokes: [
        {
          color: '#2E6BE6',
          opacity: 1,
          width: 12,
          dash: [],
          align: 'center',
          cap: 'round',
          join: 'round',
          widthProfile: [
            { at: 0, ratio: 0.2 },
            { at: 1, ratio: 1 },
          ],
        },
      ],
    };
    doc.nodes[frameId].children = ['profiled'];
    const svg = renderFrameSvg(doc, frameId, false, 1)?.svg ?? '';
    expect(svg).toContain('fill="#2E6BE6"');
    expect(svg).not.toContain('stroke-width="12"');
  });

  it('等宽描边仍走原生 stroke-width', () => {
    const doc = createDoc('SVG 等宽', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    doc.nodes['plain'] = {
      ...rectNode('plain', frameId),
      fills: [],
      strokes: [{ color: '#2E6BE6', opacity: 1, width: 4, dash: [], align: 'center', cap: 'butt', join: 'miter' }],
    };
    doc.nodes[frameId].children = ['plain'];
    const svg = renderFrameSvg(doc, frameId, false, 1)?.svg ?? '';
    expect(svg).toContain('stroke-width="4"');
  });

  it('图层混合模式导出为 mix-blend-mode', () => {
    const doc = createDoc('SVG 混合', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const node = { ...rectNode('rect-blend', frameId), blendMode: 'multiply' as const };
    doc.nodes[node.id] = node;
    doc.nodes[frameId].children = [node.id];

    const result = renderFrameSvg(doc, frameId, false, 1);
    expect(result?.svg).toContain('mix-blend-mode:multiply');
  });

  it('内描边把描边轮廓缩进半个宽度', () => {
    const doc = createDoc('SVG 描边对齐', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const node = rectNode('rect-stroke', frameId);
    node.strokes = [{ color: '#000000', opacity: 1, width: 10, dash: [], cap: 'butt', join: 'miter', align: 'inside' }];
    doc.nodes[node.id] = node;
    doc.nodes[frameId].children = [node.id];

    const result = renderFrameSvg(doc, frameId, false, 1);
    expect(result?.svg).toContain('stroke-width="10"');
    expect(result?.svg).toContain('M 26');
    expect(result?.svg).toContain('L 94');
    expect(result?.svg).not.toContain('width="80" height="60" fill="none"');
  });

  it('旋转形状导出时绕自身中心旋转，画布与 SVG 一致', () => {
    const doc = createDoc('SVG 旋转', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const node = { ...rectNode('rect-rot', frameId), rotation: 45 };
    doc.nodes[node.id] = node;
    doc.nodes[frameId].children = [node.id];

    const result = renderFrameSvg(doc, frameId, false, 1);
    expect(result?.svg).toContain('rotate(45 60 60)');
    expect(result?.svg).toContain('x="20" y="30" width="80" height="60"');
  });

  it('四角独立圆角导出为 path，四角一致仍保留 rect', () => {
    const doc = createDoc('SVG 四角', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const node = rectNode('rect-radii', frameId);
    node.cornerRadii = [30, 0, 18, 6];
    doc.nodes[node.id] = node;
    doc.nodes[frameId].children = [node.id];

    const result = renderFrameSvg(doc, frameId, true, 1);
    expect(result?.svg).toContain('d="M 50 30 L 100 30 L 100 30 L 100 72 A 18 18 0 0 1 82 90');
    expect(result?.svg).not.toContain('rx="6"');

    node.cornerRadii = [6, 6, 6, 6];
    const uniform = renderFrameSvg(doc, frameId, true, 1);
    expect(uniform?.svg).toContain('rx="6"');
  });

  it('圆角平滑导出为连续贝塞尔 path，不再输出圆弧 rect', () => {
    const doc = createDoc('SVG 平滑', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const node = rectNode('rect-squircle', frameId);
    node.cornerSmoothing = 60;
    doc.nodes[node.id] = node;
    doc.nodes[frameId].children = [node.id];

    const result = renderFrameSvg(doc, frameId, true, 1);
    expect(result?.svg).toContain('d="M ');
    expect(result?.svg).toContain(' C ');
    expect(result?.svg).not.toContain('rx="12"');
  });

  it('单边描边在平滑圆角处收口，不铺进曲线', () => {
    const doc = createDoc('SVG 单边', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const node = rectNode('rect-side', frameId);
    node.cornerRadius = 12;
    node.cornerSmoothing = 60;
    node.strokes = [{
      color: '#FFFFFF', opacity: 1, width: 4, dash: [], cap: 'butt', join: 'miter', align: 'center',
      sides: { top: true, right: false, bottom: false, left: false },
    }];
    doc.nodes[node.id] = node;
    doc.nodes[frameId].children = [node.id];

    const result = renderFrameSvg(doc, frameId, true, 1);
    expect(result?.svg).toMatch(/<line x1="39\.2" y1="30" x2="80\.8" y2="30"/);
  });

  it('多填充按底层到顶层输出，隐藏层不进入 SVG', () => {
    const doc = createDoc('SVG 多填充', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const node = rectNode('rect-multi', frameId);
    node.fills = [
      { type: 'solid', color: '#FF0000', opacity: 0.4 },
      { type: 'solid', color: '#0000FF', opacity: 1 },
      { type: 'solid', color: '#00FF00', opacity: 1, visible: false },
    ];
    doc.nodes[node.id] = node;
    doc.nodes[frameId].children = [node.id];
    const result = renderFrameSvg(doc, frameId, true, 1);
    const blue = result?.svg.indexOf('fill="#0000FF"') ?? -1;
    const red = result?.svg.indexOf('fill="#FF0000"') ?? -1;
    expect(blue).toBeGreaterThanOrEqual(0);
    expect(red).toBeGreaterThan(blue);
    expect(result?.svg).not.toContain('fill="#00FF00"');
  });

  it('两层渐变叠加按底层到顶层导出，两个渐变定义都保留', () => {
    const doc = createDoc('SVG 多层渐变', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const node = rectNode('rect-gradients', frameId);
    node.fills = [
      {
        type: 'linear',
        color: '#FF0000',
        opacity: 1,
        x1: 0,
        y1: 0,
        x2: 1,
        y2: 1,
        stops: [
          { offset: 0, color: '#FF0000', opacity: 1 },
          { offset: 1, color: '#0000FF', opacity: 1 },
        ],
      },
      {
        type: 'radial',
        color: '#00FF00',
        opacity: 0.8,
        cx: 0.5,
        cy: 0.5,
        r: 0.5,
        stops: [
          { offset: 0, color: '#FFFFFF', opacity: 1 },
          { offset: 1, color: '#00FF00', opacity: 1 },
        ],
      },
    ];
    doc.nodes[node.id] = node;
    doc.nodes[frameId].children = [node.id];
    const result = renderFrameSvg(doc, frameId, false, 1);
    const svg = result?.svg ?? '';
    expect(svg).toContain('<linearGradient');
    expect(svg).toContain('<radialGradient');
    expect(svg.match(/fill="url\(#/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
  });

  it('投影与整层模糊输出 SVG filter，并按节点包裹', () => {
    const doc = createDoc('SVG 效果', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const node = rectNode('rect-effect', frameId);
    node.effects = [
      { type: 'drop-shadow', x: 0, y: 8, blur: 16, color: '#221C00', opacity: 0.25, visible: true },
      { type: 'layer-blur', blur: 6, visible: true },
    ];
    doc.nodes[node.id] = node;
    doc.nodes[frameId].children = [node.id];
    const result = renderFrameSvg(doc, frameId, false, 1);
    expect(result?.svg).toContain('<filter id="groma-effect-1"');
    expect(result?.svg).toContain('feDropShadow in="eff-base" dx="0" dy="8" stdDeviation="8" flood-color="#221C00" flood-opacity="0.25"');
    expect(result?.svg).toContain('feGaussianBlur in="SourceGraphic" stdDeviation="3" result="eff-main"');
    expect(result?.svg).toContain('<g filter="url(#groma-effect-1)"><rect');
  });

  it('内阴影单独存在时也输出 SVG filter，并裁进形状内部', () => {
    const doc = createDoc('SVG 内阴影', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const node = rectNode('rect-inner', frameId);
    node.effects = [{ type: 'inner-shadow', x: 0, y: 6, blur: 12, spread: 2, color: '#000000', opacity: 0.35, visible: true }];
    doc.nodes[node.id] = node;
    doc.nodes[frameId].children = [node.id];
    const result = renderFrameSvg(doc, frameId, false, 1);
    expect(result?.svg).toContain('feMorphology in="SourceAlpha" operator="dilate" radius="2"');
    expect(result?.svg).toContain('feComposite in="SourceAlpha" in2="eff-inner-blur-0" operator="out"');
    expect(result?.svg).toContain('feMergeNode in="eff-inner-0"');
  });

  it('透明背景不会补白底，文本内容按 XML 转义', () => {
    const doc = createDoc('SVG 透明', 200, 120);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    doc.nodes['text-a'] = {
      ...rectNode('text-a', frameId),
      type: 'text',
      name: '文本',
      text: 'A < B & C',
      fontSize: 18,
      fontWeight: 600,
      w: 120,
      fills: [{ type: 'solid', color: '#221C00', opacity: 1 }],
    };
    doc.nodes[frameId].children = ['text-a'];

    const result = renderFrameSvg(doc, frameId, true, 1);
    expect(result?.svg).not.toContain('width="200" height="120" fill="#FFFFFF"');
    expect(result?.svg).toContain('A &lt; B &amp; C');
    expect(result?.svg).toContain('<text');
  });

  it('数字列表与段距输出前缀和累计 dy', () => {
    const doc = createDoc('SVG 列表', 200, 120);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    doc.nodes['text-list'] = {
      ...rectNode('text-list', frameId),
      type: 'text',
      name: '列表',
      x: 20,
      y: 30,
      w: 140,
      h: 80,
      text: '第一行\n第二行',
      fontSize: 18,
      fontWeight: 500,
      lineHeight: 1.3,
      paragraphSpacing: 10,
      listStyle: 'number',
    };
    doc.nodes[frameId].children = ['text-list'];
    const result = renderFrameSvg(doc, frameId, false, 1);
    expect(result?.svg).toContain('1.  第一行');
    expect(result?.svg).toContain('2.  第二行');
    expect(result?.svg).toContain('dy="33.4"');
  });

  it('居中文本按文本框中心输出 SVG 锚点', () => {
    const doc = createDoc('SVG 居中', 200, 120);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    doc.nodes['text-center'] = {
      ...rectNode('text-center', frameId),
      type: 'text',
      name: '居中标题',
      x: 20,
      y: 30,
      w: 100,
      h: 40,
      text: '居中',
      fontSize: 18,
      fontWeight: 600,
      align: 'center',
      letterSpacing: 2,
      fills: [{ type: 'solid', color: '#221C00', opacity: 1 }],
    };
    doc.nodes[frameId].children = ['text-center'];
    const result = renderFrameSvg(doc, frameId, false, 1);
    expect(result?.svg).toContain('x="70"');
    expect(result?.svg).toContain('<tspan x="70">居中</tspan>');
    expect(result?.svg).toContain('text-anchor="middle"');
    expect(result?.svg).toContain('letter-spacing="2"');
  });

  it('图片节点把资产内嵌为 SVG image，圆角走 clipPath', async () => {
    const doc = createDoc('SVG 图片', 200, 120);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const dataUrl = 'data:image/png;base64,AAAA';
    const asset = {
      id: 'asset-1',
      name: '图片.png',
      mime: 'image/png',
      file: 'assets/图片.png',
      w: 200,
      h: 120,
      bytes: 3,
    };
    doc.assets = { 'asset-1': asset };
    await registerImageAsset(asset, dataUrl);
    doc.nodes['image-a'] = {
      ...rectNode('image-a', frameId),
      type: 'image',
      name: '图片',
      x: 0,
      y: 0,
      w: 200,
      h: 120,
      fills: [],
      cornerRadius: 8,
      assetId: 'asset-1',
    };
    doc.nodes[frameId].children = ['image-a'];

    const result = renderFrameSvg(doc, frameId, false, 1);
    expect(result?.svg).toContain('<image');
    expect(result?.svg).toContain('href="data:image/png;base64,AAAA"');
    expect(result?.svg).toContain('groma-image-clip');
  });

  it('形状图片填充输出 clipPath 与放大后的 image', async () => {
    const doc = createDoc('SVG 图片填充', 200, 120);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const dataUrl = 'data:image/png;base64,BBBB';
    const asset = {
      id: 'asset-fill',
      name: '填充.png',
      mime: 'image/png',
      file: 'assets/填充.png',
      w: 400,
      h: 200,
      bytes: 3,
    };
    doc.assets = { 'asset-fill': asset };
    await registerImageAsset(asset, dataUrl);
    doc.nodes['rect-fill'] = {
      ...rectNode('rect-fill', frameId),
      x: 20,
      y: 20,
      w: 100,
      h: 100,
      fills: [{ type: 'solid', color: '#D9D9D9', opacity: 1 }],
      imageFill: { assetId: 'asset-fill', mode: 'fill', focusX: 0.5, focusY: 0.5, opacity: 1 },
    };
    doc.nodes[frameId].children = ['rect-fill'];

    const result = renderFrameSvg(doc, frameId, false, 1);
    expect(result?.svg).toContain('groma-image-fill-');
    expect(result?.svg).toContain('href="data:image/png;base64,BBBB"');
    expect(result?.svg).toContain('<clipPath');
    expect(result?.svg).toContain('width="200" height="100"');
  });

  it('图片平铺输出 pattern 与重复单元', async () => {
    const doc = createDoc('SVG 图片平铺', 200, 120);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const dataUrl = 'data:image/png;base64,CCCC';
    const asset = {
      id: 'asset-tile',
      name: '平铺.png',
      mime: 'image/png',
      file: 'assets/平铺.png',
      w: 400,
      h: 200,
      bytes: 3,
    };
    doc.assets = { 'asset-tile': asset };
    await registerImageAsset(asset, dataUrl);
    doc.nodes['rect-tile'] = {
      ...rectNode('rect-tile', frameId),
      x: 20,
      y: 20,
      w: 100,
      h: 100,
      fills: [{ type: 'solid', color: '#D9D9D9', opacity: 1 }],
      imageFill: { assetId: 'asset-tile', mode: 'tile', focusX: 0, focusY: 0, opacity: 1, tileScale: 50 },
    };
    doc.nodes[frameId].children = ['rect-tile'];

    const result = renderFrameSvg(doc, frameId, false, 1);
    expect(result?.svg).toContain('<pattern');
    expect(result?.svg).toContain('patternUnits="userSpaceOnUse"');
    expect(result?.svg).toContain('width="200" height="100"');
    expect(result?.svg).toContain('fill="url(#groma-image-tile-');
  });

  it('图片裁剪用嵌套 SVG 只截取源图区域', async () => {
    const doc = createDoc('SVG 裁剪', 200, 120);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const dataUrl = 'data:image/png;base64,BBBB';
    const asset = {
      id: 'asset-crop',
      name: '裁剪.png',
      mime: 'image/png',
      file: 'assets/裁剪.png',
      w: 400,
      h: 240,
      bytes: 3,
    };
    doc.assets = { 'asset-crop': asset };
    await registerImageAsset(asset, dataUrl);
    doc.nodes['image-crop'] = {
      ...rectNode('image-crop', frameId),
      type: 'image',
      name: '裁剪图片',
      x: 0,
      y: 0,
      w: 200,
      h: 120,
      fills: [],
      cornerRadius: 0,
      assetId: 'asset-crop',
      imageCrop: { x: 0.25, y: 0.5, w: 0.5, h: 0.5 },
    };
    doc.nodes[frameId].children = ['image-crop'];

    const result = renderFrameSvg(doc, frameId, true, 1);
    expect(result?.svg).toContain('groma-image-crop-');
    expect(result?.svg).toContain('x="-100" y="-120" width="400" height="240"');
    expect(result?.svg).toContain('href="data:image/png;base64,BBBB"');
    expect(result?.svg).toContain('clip-path="url(#groma-image-crop-');
  });

  it('参数化多边形与星形导出为带填充的闭合路径', () => {
    const doc = createDoc('SVG 形状', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    doc.nodes['polygon-a'] = {
      ...rectNode('polygon-a', frameId),
      type: 'path',
      name: '多边形 1',
      pathData: polygonPath(120, 100, 6),
      shapeKind: 'polygon',
      shapeSides: 6,
      fills: [{ type: 'solid', color: '#D9D9D9', opacity: 1 }],
    };
    doc.nodes['star-a'] = {
      ...rectNode('star-a', frameId),
      type: 'path',
      name: '星形 1',
      x: 160,
      pathData: starPath(120, 100, 5, 0.55),
      shapeKind: 'star',
      shapeSides: 5,
      shapeInnerRatio: 0.55,
      fills: [{ type: 'solid', color: '#112233', opacity: 1 }],
    };
    doc.nodes[frameId].children = ['polygon-a', 'star-a'];

    const result = renderFrameSvg(doc, frameId, false, 1);
    expect(result?.svg.match(/<path /g)?.length).toBe(2);
    expect(result?.svg).toContain('fill="#D9D9D9"');
    expect(result?.svg).toContain('fill="#112233"');
    expect(result?.svg).toContain('fill-rule="nonzero"');
  });

  it('箭头导出线身与用描边色填充的三角头', () => {
    const doc = createDoc('SVG 箭头', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    doc.nodes['arrow-a'] = {
      ...rectNode('arrow-a', frameId),
      type: 'path',
      name: '箭头 1',
      x: 0,
      y: 0,
      w: 160,
      h: 42,
      pathData: 'M 0 21 L 160 21',
      pathW: 160,
      pathH: 42,
      shapeKind: 'arrow',
      arrowHeadData: 'M 145 1 L 160 21 L 145 41 Z',
      fills: [],
      strokes: [{ color: '#221C00', opacity: 1, width: 2, dash: [], cap: 'butt', join: 'miter' }],
    };
    doc.nodes[frameId].children = ['arrow-a'];

    const result = renderFrameSvg(doc, frameId, false, 1);
    expect(result?.svg.match(/<path /g)?.length).toBe(2);
    expect(result?.svg).toContain('stroke="#221C00"');
    expect(result?.svg).toContain('d="M 145 1 L 160 21 L 145 41 Z"');
    expect(result?.svg).toContain('fill="#221C00"');
  });

  it('切片按区域裁切导出，且不输出切片自身标记', () => {
    const doc = createDoc('SVG 切片', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    doc.nodes['rect-a'] = rectNode('rect-a', frameId);
    doc.nodes[frameId].children = ['rect-a'];
    const slice: SceneNode = {
      ...rectNode('slice-a', frameId),
      type: 'slice',
      name: '切片 1',
      x: 100,
      y: 80,
      w: 160,
      h: 100,
      fills: [],
      cornerRadius: 0,
    };
    doc.nodes[slice.id] = slice;
    doc.nodes[frameId].children.push(slice.id);

    const result = renderSliceSvg(doc, slice.id, false, 1);
    expect(result).not.toBeNull();
    expect(result?.width).toBe(160);
    expect(result?.height).toBe(100);
    expect(result?.svg).toContain('viewBox="0 0 160 100"');
    expect(result?.svg).toContain('groma-slice-export');
    expect(result?.svg).toContain('x="-80" y="-50" width="80" height="60"');
    expect(result?.svg).not.toContain('切片 1');
  });

  it('区块导出不生成自身标签，只输出子内容', () => {
    const doc = createDoc('SVG 区块', 800, 600);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const sectionId = 'section-a';
    doc.nodes[sectionId] = {
      ...rectNode(sectionId, page.rootId),
      type: 'section',
      name: '区块 1',
      x: 0,
      y: 0,
      w: 800,
      h: 600,
      fills: [],
      cornerRadius: 0,
    };
    doc.nodes[page.rootId].children = [sectionId];
    doc.nodes[sectionId].children = [frameId];
    doc.nodes[frameId].parentId = sectionId;

    const result = renderFrameSvg(doc, sectionId, false, 1);
    expect(result?.svg).toContain('viewBox="0 0 800 600"');
    expect(result?.svg).toContain('<rect x="0" y="0" width="800" height="600" fill="#FFFFFF" />');
    expect(result?.svg).not.toContain('区块 1');
  });

  it('单个钢笔图层以自身包围盒为零点导出 SVG', () => {
    const doc = createDoc('SVG 钢笔', 300, 200);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const pen: SceneNode = {
      ...rectNode('pen-a', frameId),
      type: 'path',
      name: '钢笔 1',
      x: 10,
      y: 20,
      w: 100,
      h: 80,
      pathW: 100,
      pathH: 80,
      pathClosed: true,
      pathAnchors: [
        { x: 0, y: 0, inX: 0, inY: 0, outX: 0, outY: 0 },
        { x: 100, y: 80, inX: 100, inY: 80, outX: 100, outY: 80 },
      ],
      pathData: 'M 0 0 L 100 0 L 100 80 Z',
      fills: [{ type: 'solid', color: '#D9D9D9', opacity: 1 }],
      strokes: [],
    };
    doc.nodes[pen.id] = pen;
    doc.nodes[frameId].children = [pen.id];

    const result = renderNodeSvg(doc, pen.id, true, 1);
    expect(result).not.toBeNull();
    expect(result?.width).toBe(100);
    expect(result?.height).toBe(80);
    expect(result?.svg).toContain('viewBox="0 0 100 80"');
    expect(result?.svg).toContain('transform="translate(0 0)"');
    expect(result?.svg).toContain('d="M 0 0 L 100 0 L 100 80 Z"');
    expect(result?.svg).not.toContain('fill="#FFFFFF"');
  });

  it('多轮廓只给闭合轮廓填充，开放轮廓不隐式闭合', () => {
    const doc = createDoc('SVG 多轮廓', 300, 200);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const anchors = [
      { x: 0, y: 0, inX: 0, inY: 0, outX: 0, outY: 0 },
      { x: 80, y: 0, inX: 80, inY: 0, outX: 80, outY: 0 },
      { x: 80, y: 80, inX: 80, inY: 80, outX: 80, outY: 80 },
    ];
    const open = [
      { x: 10, y: 90, inX: 10, inY: 90, outX: 10, outY: 90 },
      { x: 50, y: 90, inX: 50, inY: 90, outX: 50, outY: 90 },
      { x: 90, y: 120, inX: 90, inY: 120, outX: 90, outY: 120 },
    ];
    const pen: SceneNode = {
      ...rectNode('pen-b', frameId),
      type: 'path',
      name: '钢笔 2',
      x: 10,
      y: 20,
      w: 100,
      h: 100,
      pathW: 100,
      pathH: 100,
      pathClosed: true,
      pathAnchors: anchors,
      pathContours: [
        { closed: true, anchors },
        { closed: false, anchors: open },
      ],
      pathData: 'M 0 0 L 80 0 L 80 80 Z M 10 90 L 50 90 L 90 120',
      fills: [{ type: 'solid', color: '#D9D9D9', opacity: 1 }],
      strokes: [],
    };
    doc.nodes[pen.id] = pen;
    doc.nodes[frameId].children = [pen.id];

    const result = renderNodeSvg(doc, pen.id, true, 1);
    expect(result).not.toBeNull();
    expect(result?.svg.match(/<path /g)?.length).toBe(2);
    expect(result?.svg).toContain('fill="#D9D9D9"');
    expect(result?.svg).toContain('fill="none"');
    expect(result?.svg).not.toContain('M 10 90 L 50 90 L 90 120 Z');
  });

  it('蒙版羽化导出为 feGaussianBlur 的 alpha 蒙版', () => {
    const doc = createDoc('SVG 蒙版羽化', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const mask = { ...rectNode('mask-soft', frameId), isMask: true, maskFeather: 12 };
    const content = { ...rectNode('mask-content', frameId), fills: [{ type: 'solid' as const, color: '#F2B705', opacity: 1 }] };
    doc.nodes[mask.id] = mask;
    doc.nodes[content.id] = content;
    doc.nodes[frameId].children = [mask.id, content.id];

    const result = renderFrameSvg(doc, frameId, false, 1);
    expect(result?.svg).toContain('feGaussianBlur stdDeviation="12"');
    expect(result?.svg).toContain('mask-type="alpha"');
    expect(result?.svg).not.toContain('clip-path="url(#groma-mask-1)"');
  });

  it('蒙版扩展导出为 feMorphology，负数走 erode', () => {
    const doc = createDoc('SVG 蒙版扩展', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const mask = { ...rectNode('mask-grow', frameId), isMask: true, maskExpand: -8 };
    const content = { ...rectNode('mask-content2', frameId) };
    doc.nodes[mask.id] = mask;
    doc.nodes[content.id] = content;
    doc.nodes[frameId].children = [mask.id, content.id];

    const result = renderFrameSvg(doc, frameId, false, 1);
    expect(result?.svg).toContain('feMorphology operator="erode" radius="8"');
  });

  it('图案填充导出为 pattern 定义并铺底色', () => {
    const doc = createDoc('SVG 图案', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const node: SceneNode = {
      ...rectNode('rect-pattern', frameId),
      fills: [
        {
          type: 'pattern',
          color: '#F2B705',
          opacity: 1,
          patternKind: 'dots',
          patternSize: 24,
          patternGap: 8,
          patternAngle: 30,
          background: '#221C00',
        },
      ],
    };
    doc.nodes[node.id] = node;
    doc.nodes[frameId].children = [node.id];

    const result = renderFrameSvg(doc, frameId, false, 1);
    expect(result?.svg).toContain('patternUnits="userSpaceOnUse" width="24" height="24"');
    expect(result?.svg).toContain('patternTransform="rotate(30)"');
    expect(result?.svg).toContain('fill="#221C00"');
    expect(result?.svg).toContain('fill="url(#groma-pattern-1)"');
  });

  it('条纹图案的粗细写进 pattern 内矩形宽度', () => {
    const doc = createDoc('SVG 条纹', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const node: SceneNode = {
      ...rectNode('rect-stripes', frameId),
      fills: [
        {
          type: 'pattern',
          color: '#00A06A',
          opacity: 0.8,
          patternKind: 'stripes',
          patternSize: 40,
          patternGap: 7,
          patternAngle: 0,
          background: '#FFFFFF',
        },
      ],
    };
    doc.nodes[node.id] = node;
    doc.nodes[frameId].children = [node.id];

    const result = renderFrameSvg(doc, frameId, false, 1);
    expect(result?.svg).toContain('<rect x="0" y="0" width="7" height="40" fill="#00A06A" />');
    expect(result?.svg).toContain('fill-opacity="0.8"');
  });

  it('无羽化无扩展时几何蒙版仍走 clipPath', () => {
    const doc = createDoc('SVG 硬边蒙版', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const mask = { ...rectNode('mask-hard', frameId), isMask: true };
    const content = { ...rectNode('mask-content3', frameId) };
    doc.nodes[mask.id] = mask;
    doc.nodes[content.id] = content;
    doc.nodes[frameId].children = [mask.id, content.id];

    const result = renderFrameSvg(doc, frameId, false, 1);
    expect(result?.svg).toContain('<clipPath id="groma-mask-1">');
  });

  it('投影带扩散时用 feMorphology 链路，不带扩散仍用 feDropShadow', () => {
    const doc = createDoc('SVG 扩散投影', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const spreadNode = { ...rectNode('spread-shadow', frameId) };
    spreadNode.effects = [
      { type: 'drop-shadow', x: 0, y: 10, blur: 20, spread: 18, color: '#221C00', opacity: 0.4, visible: true },
    ];
    const plainNode = { ...rectNode('plain-shadow', frameId) };
    plainNode.effects = [
      { type: 'drop-shadow', x: 0, y: 10, blur: 20, color: '#221C00', opacity: 0.4, visible: true },
    ];
    doc.nodes[spreadNode.id] = spreadNode;
    doc.nodes[plainNode.id] = plainNode;
    doc.nodes[frameId].children = [spreadNode.id, plainNode.id];

    const result = renderFrameSvg(doc, frameId, false, 1);
    expect(result?.svg).toContain('<feMorphology in="SourceAlpha" operator="dilate" radius="18"');
    expect(result?.svg).toContain('<feComposite in="eff-shadow-0-color"');
    expect(result?.svg).toContain('<feDropShadow in="SourceAlpha"');
  });

  it('多描边导出：三条描边各自生成一层轮廓', () => {
    const doc = createDoc('SVG 多描边', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const node = rectNode('multi-stroke', frameId);
    node.strokes = [
      { color: '#FF3B30', opacity: 1, width: 2, dash: [], cap: 'butt', join: 'miter' },
      { color: '#34C759', opacity: 1, width: 6, dash: [], cap: 'butt', join: 'miter' },
      { color: '#0A84FF', opacity: 1, width: 12, dash: [], cap: 'butt', join: 'miter' },
    ];
    doc.nodes[node.id] = node;
    doc.nodes[frameId].children = [node.id];

    const result = renderFrameSvg(doc, frameId, false, 1);
    expect(result?.svg).toContain('stroke="#0A84FF"');
    expect(result?.svg).toContain('stroke="#34C759"');
    expect(result?.svg).toContain('stroke="#FF3B30"');
    expect(result?.svg).toContain('stroke-width="12"');
    expect(result?.svg).toContain('stroke-width="6"');
    expect(result?.svg).toContain('stroke-width="2"');
  });

  it('多描边导出：隐藏层不生成轮廓', () => {
    const doc = createDoc('SVG 隐藏描边', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const node = rectNode('hidden-stroke', frameId);
    node.strokes = [
      { color: '#FF3B30', opacity: 1, width: 2, dash: [], cap: 'butt', join: 'miter' },
      { color: '#34C759', opacity: 1, width: 6, dash: [], cap: 'butt', join: 'miter', visible: false },
      { color: '#0A84FF', opacity: 1, width: 12, dash: [], cap: 'butt', join: 'miter' },
    ];
    doc.nodes[node.id] = node;
    doc.nodes[frameId].children = [node.id];

    const result = renderFrameSvg(doc, frameId, false, 1);
    expect(result?.svg).toContain('stroke="#0A84FF"');
    expect(result?.svg).toContain('stroke="#FF3B30"');
    expect(result?.svg).not.toContain('stroke="#34C759"');
  });

  it('Section 背景填充和内部图层一起整体导出', () => {
    const doc = createDoc('Section 导出', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const child = rectNode('section-child', 'section-export');
    const section: SceneNode = {
      ...rectNode('section-export', frameId),
      type: 'section',
      name: '营销区块',
      x: 0,
      y: 0,
      w: 320,
      h: 200,
      fills: [{ type: 'solid', color: '#101820', opacity: 0.6 }],
      children: [child.id],
    };
    doc.nodes[section.id] = section;
    doc.nodes[child.id] = child;
    doc.nodes[frameId].children = [section.id];
    const result = renderFrameSvg(doc, section.id, false, 1);
    const svg = result?.svg ?? '';
    expect(svg).toContain('#101820');
    expect(svg).toContain('#FF0000');
    expect(result?.width).toBe(320);
    expect(result?.height).toBe(200);
  });
});

import { describe, expect, it } from 'vitest';
import { createDoc } from './doc';
import { DEFAULT_IMAGE_ADJUST } from './imageAdjust';
import { validateDoc } from './schema';
import type { GromaDoc, Paint, SceneNode } from './types';

function brokenDoc(): GromaDoc {
  return structuredClone(createDoc('校验测试'));
}

function firstError(value: unknown): string {
  const result = validateDoc(value);
  return result.ok ? '' : result.errors.join(' / ');
}

describe('场景校验', () => {
  it('新建场景通过结构级校验', () => {
    const result = validateDoc(createDoc('正常'));
    expect(result.ok).toBe(true);
  });

  it('接受合法标注并拒绝超长/非字符串标注', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const node = doc.nodes[root.children[0]];
    node.annotation = '按钮 hover 时切到深色，数据来自 /api/theme';
    expect(validateDoc(doc).ok).toBe(true);

    const tooLong = structuredClone(doc);
    tooLong.nodes[root.children[0]].annotation = 'x'.repeat(2001);
    expect(firstError(tooLong)).toContain('标注');

    const wrong = structuredClone(doc);
    wrong.nodes[root.children[0]].annotation = 42 as unknown as string;
    expect(firstError(wrong)).toContain('标注');
  });

  it('区块标签底色只接受 #rrggbb', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const node = doc.nodes[root.children[0]];
    node.type = 'section';
    node.sectionLabelColor = '#2E6BE6';
    expect(validateDoc(doc).ok).toBe(true);

    const wrong = structuredClone(doc);
    wrong.nodes[root.children[0]].sectionLabelColor = 'blue';
    expect(firstError(wrong)).toContain('区块标签底色');

    const short = structuredClone(doc);
    short.nodes[root.children[0]].sectionLabelColor = '#2E6BE';
    expect(firstError(short)).toContain('区块标签底色');
  });

  it('接受区块标题文字色与样式开关并拒绝非法值', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const node = doc.nodes[root.children[0]];
    node.type = 'section';
    node.sectionLabelTextColor = '#FFFFFF';
    node.sectionLabelBold = false;
    node.sectionLabelHidden = true;
    node.sectionCoverAssetId = 'asset-1';
    expect(validateDoc(doc).ok).toBe(true);

    const wrong = structuredClone(doc);
    wrong.nodes[root.children[0]].sectionLabelTextColor = 'white';
    expect(firstError(wrong)).toContain('区块标题文字色');

    const badCover = structuredClone(doc);
    (badCover.nodes[root.children[0]] as { sectionCoverAssetId?: unknown }).sectionCoverAssetId = 42;
    expect(firstError(badCover)).toContain('区块封面资产');

    const badBold = structuredClone(doc);
    (badBold.nodes[root.children[0]] as { sectionLabelBold?: unknown }).sectionLabelBold = 'yes';
    expect(firstError(badBold)).toContain('sectionLabelBold');
  });

  it('接受合法自动布局并拒绝非法方向与负间距', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const node = doc.nodes[root.children[0]];
    node.layout = {
      mode: 'horizontal',
      gap: 12,
      padding: { top: 16, right: 16, bottom: 16, left: 16 },
      align: 'stretch',
      justify: 'center',
      hug: false,
    };
    expect(validateDoc(doc).ok).toBe(true);

    const badMode = structuredClone(doc);
    badMode.nodes[root.children[0]].layout!.mode = 'diagonal' as 'horizontal';
    expect(firstError(badMode)).toContain('layout');

    const badGap = structuredClone(doc);
    badGap.nodes[root.children[0]].layout!.gap = -1;
    expect(firstError(badGap)).toContain('layout');
  });

  it('接受布局网格并拒绝超过 8 条或非法参数', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const node = doc.nodes[root.children[0]];
    node.layoutGrids = [
      { id: 'g1', type: 'columns', visible: true, color: '#FF3B30', opacity: 0.12, count: 12, gutter: 20, margin: 24, sectionSize: 8 },
      { id: 'g2', type: 'grid', visible: false, color: '#0F766E', opacity: 0.08, count: 1, gutter: 0, margin: 0, sectionSize: 8 },
    ];
    expect(validateDoc(doc).ok).toBe(true);

    const tooMany = structuredClone(doc);
    tooMany.nodes[root.children[0]].layoutGrids = Array.from({ length: 9 }, (_, index) => ({
      ...doc.nodes[root.children[0]].layoutGrids![0],
      id: `g${index}`,
    }));
    expect(firstError(tooMany)).toContain('layoutGrids');

    const badCount = structuredClone(doc);
    badCount.nodes[root.children[0]].layoutGrids![0].count = 0;
    expect(firstError(badCount)).toContain('layoutGrids');
  });

  it('接受描边内中外对齐并拒绝非法值', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const node = doc.nodes[root.children[0]];
    node.strokes = [{ color: '#221C00', opacity: 1, width: 2, dash: [], cap: 'butt', join: 'miter', align: 'inside' }];
    expect(validateDoc(doc).ok).toBe(true);

    const bad = structuredClone(doc);
    bad.nodes[root.children[0]].strokes![0].align = 'middle' as 'center';
    expect(firstError(bad)).toContain('描边');
  });

  it('接受图层混合模式并拒绝未知模式', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const childId = root.children[0];
    doc.nodes[childId].blendMode = 'multiply';
    expect(validateDoc(doc).ok).toBe(true);

    const bad = brokenDoc();
    bad.nodes[bad.nodes[bad.pages[0].rootId].children[0]].blendMode = 'average' as 'multiply';
    expect(firstError(bad)).toContain('blendMode');
  });

  it('接受页级手动参考线并拒绝非法参考线', () => {
    const doc = brokenDoc();
    doc.pages[0].guides = [
      { axis: 'x', position: 120 },
      { axis: 'y', position: 240 },
    ];
    expect(validateDoc(doc).ok).toBe(true);

    const bad = brokenDoc();
    bad.pages[0].guides = [{ axis: 'y', position: Number.NaN }];
    expect(firstError(bad)).toContain('页结构非法');
  });

  it('接受页面封面画板引用并拒绝空字符串', () => {
    const doc = brokenDoc();
    doc.pages[0].coverNodeId = 'frame-cover';
    expect(validateDoc(doc).ok).toBe(true);

    const bad = brokenDoc();
    bad.pages[0].coverNodeId = '';
    expect(firstError(bad)).toContain('页结构非法');
  });

  it('四角独立圆角必须是四个非负有限数字', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const node = doc.nodes[root.children[0]];
    node.cornerRadii = [12, 0, 24, 6];
    expect(validateDoc(doc).ok).toBe(true);

    const short = brokenDoc();
    const shortNode = short.nodes[short.nodes[short.pages[0].rootId].children[0]];
    shortNode.cornerRadii = [12, 0, 24] as unknown as [number, number, number, number];
    expect(firstError(short)).toContain('cornerRadii');

    const negative = brokenDoc();
    const negativeNode = negative.nodes[negative.nodes[negative.pages[0].rootId].children[0]];
    negativeNode.cornerRadii = [12, -1, 24, 6];
    expect(firstError(negative)).toContain('cornerRadii');
  });

  it('接受区块节点并校验其容器字段', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const section: SceneNode = {
      ...doc.nodes[root.children[0]],
      id: 'section-x',
      type: 'section',
      name: '区块 1',
      parentId: root.id,
      children: [],
      fills: [],
      clipContent: false,
    };
    root.children.push('section-x');
    doc.nodes['section-x'] = section;
    expect(validateDoc(doc).ok).toBe(true);

    section.children = ['ghost'];
    expect(firstError(doc)).toContain('不存在的子节点');
  });

  it('接受切片节点并拒绝其非法几何', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const frame = doc.nodes[root.children[0]];
    const slice: SceneNode = {
      ...frame,
      id: 'slice-x',
      type: 'slice',
      name: '切片 1',
      parentId: frame.id,
      children: [],
      fills: [],
      clipContent: false,
    };
    frame.children = ['slice-x'];
    doc.nodes['slice-x'] = slice;
    expect(validateDoc(doc).ok).toBe(true);

    slice.w = Number.NaN;
    expect(firstError(doc)).toContain('w 不是有限数字');
  });

  it('接受钢笔锚点并拒绝非法手柄或残缺锚点', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const frame = doc.nodes[root.children[0]];
    const pen: SceneNode = {
      ...frame,
      id: 'pen-x',
      type: 'path',
      name: '钢笔 1',
      parentId: frame.id,
      children: [],
      fills: [],
      pathData: 'M 0 0 L 80 0 L 80 60 Z',
      pathW: 80,
      pathH: 60,
      pathClosed: true,
      pathAnchors: [
        { x: 0, y: 0, inX: 0, inY: 0, outX: 0, outY: 0 },
        { x: 80, y: 0, inX: 80, inY: 0, outX: 80, outY: 0 },
        { x: 80, y: 60, inX: 80, inY: 60, outX: 80, outY: 60 },
      ],
      strokes: [],
    };
    frame.children = ['pen-x'];
    doc.nodes['pen-x'] = pen;
    expect(validateDoc(doc).ok).toBe(true);

    pen.pathContours = [
      {
        closed: true,
        anchors: [
          { x: 0, y: 0, inX: 0, inY: 0, outX: 0, outY: 0 },
          { x: 80, y: 0, inX: 80, inY: 0, outX: 80, outY: 0 },
        ],
      },
      {
        closed: false,
        anchors: [
          { x: 20, y: 70, inX: 20, inY: 70, outX: 20, outY: 70 },
          { x: 60, y: 90, inX: 60, inY: 90, outX: 60, outY: 90 },
        ],
      },
    ];
    expect(validateDoc(doc).ok).toBe(true);

    pen.pathContours[0].anchors[0].vertexId = 'v-shared';
    pen.pathContours[1].anchors[0].vertexId = 'v-shared';
    expect(validateDoc(doc).ok).toBe(true);
    pen.pathContours[1].anchors[0].vertexId = '';
    expect(firstError(doc)).toContain('pathContours');
    pen.pathContours[1].anchors[0].vertexId = 'v-shared';

    pen.pathContours = [{ closed: true, anchors: [{ x: 0, y: 0, inX: 0, inY: 0, outX: 0, outY: 0 }] }];
    expect(firstError(doc)).toContain('pathContours');

    pen.pathContours = undefined;
    pen.pathAnchors = [{ x: 0, y: 0, inX: 0, inY: 0, outX: 0, outY: 0 }];
    expect(firstError(doc)).toContain('至少两个合法锚点');

    pen.pathAnchors = [
      { x: 0, y: 0, inX: 0, inY: 0, outX: 0, outY: 0 },
      { x: 80, y: 0, inX: Number.NaN, inY: 0, outX: 80, outY: 0 },
    ];
    expect(firstError(doc)).toContain('至少两个合法锚点');
  });

  it('接受图片节点与资产表，拒绝缺失资产', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const frame = doc.nodes[root.children[0]];
    doc.assets = {
      'asset-1': {
        id: 'asset-1',
        name: '照片.png',
        mime: 'image/png',
        file: 'assets/照片.png',
        w: 640,
        h: 480,
        bytes: 1200,
      },
    };
    const image: SceneNode = {
      ...frame,
      id: 'image-1',
      type: 'image',
      name: '照片',
      parentId: frame.id,
      children: [],
      fills: [],
      assetId: 'asset-1',
    };
    frame.children = ['image-1'];
    doc.nodes['image-1'] = image;
    expect(validateDoc(doc).ok).toBe(true);

    image.imageCrop = { x: 0.2, y: 0.1, w: 0.5, h: 0.5 };
    expect(validateDoc(doc).ok).toBe(true);
    image.imageCrop = { x: 0.6, y: 0.1, w: 0.5, h: 0.5 };
    expect(firstError(doc)).toContain('imageCrop');
    image.imageCrop = { x: 0, y: 0, w: 0, h: 1 };
    expect(firstError(doc)).toContain('imageCrop');

    delete doc.assets;
    expect(firstError(doc)).toContain('不存在的资产');
  });

  it('拒绝非法资产路径与格式', () => {
    const doc = brokenDoc();
    doc.assets = {
      bad: {
        id: 'bad',
        name: '坏图',
        mime: 'image/gif',
        file: '../evil.png',
        w: 10,
        h: 10,
        bytes: 10,
      },
    };
    expect(firstError(doc)).toContain('资产 bad 结构非法');
  });

  it('拒绝不存在的子节点引用', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    root.children.push('ghost');
    expect(firstError(doc)).toContain('不存在的子节点');
  });

  it('拒绝父子关系不一致', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const frame = doc.nodes[root.children[0]];
    frame.parentId = null;
    expect(firstError(doc)).toContain('parentId 与父节点');
  });

  it('拒绝环', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const a: SceneNode = { ...doc.nodes[root.children[0]], id: 'a', parentId: root.id, children: [] };
    const b: SceneNode = { ...a, id: 'b', parentId: 'a', children: ['a'] };
    a.children = ['b'];
    root.children = ['a'];
    doc.nodes.a = a;
    doc.nodes.b = b;
    expect(firstError(doc)).toContain('存在环');
  });

  it('拒绝同一节点挂两个父节点', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const frame = doc.nodes[root.children[0]];
    root.children.push(frame.id, frame.id);
    expect(firstError(doc)).toContain('children 有重复 id');
  });

  it('拒绝非法数值和文本必填字段', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const frame = doc.nodes[root.children[0]];
    frame.opacity = 2;
    frame.w = -1;
    const text = { ...frame, id: 'text-x', type: 'text' as const, parentId: frame.id, children: [] };
    frame.children = ['text-x'];
    doc.nodes['text-x'] = text;
    const error = firstError(doc);
    expect(error).toContain('透明度');
    expect(error).toContain('宽度');
    expect(error).toContain('缺少 text');
  });

  it('文本字距允许负值但拒绝越界', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const source = doc.nodes[root.children[0]];
    const text: SceneNode = {
      ...source,
      id: 'text-spacing',
      type: 'text',
      name: '字距',
      parentId: source.id,
      children: [],
      text: 'Spacing',
      fontSize: 24,
      fontWeight: 600,
      letterSpacing: -2,
    };
    doc.nodes[text.id] = text;
    source.children = [text.id];
    expect(validateDoc(doc).ok).toBe(true);
    text.letterSpacing = 201;
    expect(firstError(doc)).toContain('letterSpacing');
  });

  it('形状图片填充校验资产、模式与焦点', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const source = doc.nodes[root.children[0]];
    doc.assets = {
      'asset-x': { id: 'asset-x', name: 'x.png', mime: 'image/png', file: 'assets/x.png', w: 100, h: 100, bytes: 1 },
    };
    const shape: SceneNode = {
      ...source,
      id: 'rect-fill',
      type: 'rect',
      name: '图片填充',
      parentId: source.id,
      children: [],
      fills: [{ type: 'solid', color: '#D9D9D9', opacity: 1 }],
      imageFill: { assetId: 'asset-x', mode: 'fill', focusX: 0.5, focusY: 0.5, opacity: 1 },
    };
    doc.nodes[shape.id] = shape;
    source.children = [shape.id];
    expect(validateDoc(doc).ok).toBe(true);
    shape.imageFill = { ...shape.imageFill!, assetId: 'missing' };
    expect(firstError(doc)).toContain('imageFill');
  });

  it('多填充接受 visible，非法显隐值被拒绝', () => {    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const source = doc.nodes[root.children[0]];
    const shape: SceneNode = {
      ...source,
      id: 'rect-multi',
      type: 'rect',
      name: '多填充',
      parentId: source.id,
      children: [],
      fills: [
        { type: 'solid', color: '#FF0000', opacity: 0.4 },
        { type: 'solid', color: '#0000FF', opacity: 1, visible: false },
      ],
    };
    doc.nodes[shape.id] = shape;
    source.children = [shape.id];
    expect(validateDoc(doc).ok).toBe(true);

    shape.fills = [{ type: 'solid', color: '#FF0000', opacity: 1, visible: 'no' } as never];
    expect(firstError(doc)).toContain('fills');
  });

  it('液态玻璃的羽化与折射参数可缺省，越界则拒绝', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const source = doc.nodes[root.children[0]];
    const layer = {
      id: 'mat-glass',
      kind: 'liquid-glass',
      name: '液态玻璃',
      visible: true,
      opacity: 1,
      blend: 'normal',
      tint: '#FFFFFF',
      tintStrength: 0.12,
      depth: 34,
      roughness: 0.06,
      grain: 0.015,
      scale: 1,
      angle: 135,
      dispersion: 0.5,
      highlight: 1.25,
    };
    const shape: SceneNode = {
      ...source,
      id: 'rect-glass',
      type: 'rect',
      name: '玻璃',
      parentId: source.id,
      children: [],
      appearanceStack: [layer as never],
    };
    doc.nodes[shape.id] = shape;
    source.children = [shape.id];
    // 老工程没有羽化字段也要通过。
    expect(validateDoc(doc).ok).toBe(true);

    shape.appearanceStack = [
      { ...layer, featherStart: 1, featherFloor: 0.18, featherAnchor: 0.369, featherSpread: 0.486, featherGamma: 1.65, refract: 1, edgeWidth: 18, saturate: 1.6, solid: false } as never,
    ];
    expect(validateDoc(doc).ok).toBe(true);

    shape.appearanceStack = [{ ...layer, featherFloor: 0.9 } as never];
    expect(firstError(doc)).toContain('appearanceStack');
    shape.appearanceStack = [{ ...layer, edgeWidth: 200 } as never];
    expect(firstError(doc)).toContain('appearanceStack');
    shape.appearanceStack = [{ ...layer, solid: 'yes' } as never];
    expect(firstError(doc)).toContain('appearanceStack');
  });

  it('图案填充校验种类、单元尺寸与底色', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const source = doc.nodes[root.children[0]];
    const shape: SceneNode = {
      ...source,
      id: 'rect-pattern-schema',
      type: 'rect',
      name: '图案',
      parentId: source.id,
      children: [],
      fills: [
        {
          type: 'pattern',
          color: '#F2B705',
          opacity: 1,
          patternKind: 'checks',
          patternSize: 32,
          patternGap: 8,
          patternAngle: 15,
          background: '#221C00',
        },
      ],
    };
    doc.nodes[shape.id] = shape;
    source.children = [shape.id];
    expect(validateDoc(doc).ok).toBe(true);

    shape.fills = [{ ...(shape.fills[0] as Extract<Paint, { type: 'pattern' }>), patternKind: 'zigzag' as never }];
    expect(firstError(doc)).toContain('fills');

    shape.fills = [{ ...(shape.fills[0] as Extract<Paint, { type: 'pattern' }>), patternKind: 'grid', patternSize: 2 }];
    expect(firstError(doc)).toContain('fills');
  });

  it('约束接受合法枚举，非法方向被拒绝', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const source = doc.nodes[root.children[0]];
    const shape: SceneNode = {
      ...source,
      id: 'rect-constraints',
      type: 'rect',
      name: '约束',
      parentId: source.id,
      children: [],
      constraints: { horizontal: 'leftRight', vertical: 'topBottom' },
    };
    doc.nodes[shape.id] = shape;
    source.children = [shape.id];
    expect(validateDoc(doc).ok).toBe(true);

    shape.constraints = { horizontal: 'diagonal', vertical: 'top' } as never;
    expect(firstError(doc)).toContain('constraints');
  });

  it('命名样式校验类型与绑定，引用必须存在且类型匹配', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const source = doc.nodes[root.children[0]];
    const shape: SceneNode = {
      ...source,
      id: 'rect-style',
      type: 'rect',
      name: '样式',
      parentId: source.id,
      children: [],
      fills: [{ type: 'solid', color: '#FF0000', opacity: 1 }],
      styleRefs: { fill: 'style-fill' },
    };
    doc.nodes[shape.id] = shape;
    source.children = [shape.id];
    doc.styles = {
      'style-fill': { id: 'style-fill', name: '品牌红', kind: 'fill', fills: [{ type: 'solid', color: '#FF0000', opacity: 1 }] },
    };
    expect(validateDoc(doc).ok).toBe(true);

    shape.styleRefs = { fill: 'style-missing' };
    expect(firstError(doc)).toContain('不存在的样式');
    shape.styleRefs = { fill: 'style-stroke' };
    doc.styles['style-stroke'] = {
      id: 'style-stroke',
      name: '描边',
      kind: 'stroke',
      strokes: [{ color: '#221C00', opacity: 1, width: 1, dash: [], cap: 'butt', join: 'miter' }],
    };
    expect(firstError(doc)).toContain('类型不匹配');
  });

  it('文本列表与段距合法，非法列表值被拒绝', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const source = doc.nodes[root.children[0]];
    const text: SceneNode = {
      ...source,
      id: 'text-list',
      type: 'text',
      name: '列表',
      parentId: source.id,
      children: [],
      text: '一\n二',
      fontSize: 24,
      fontWeight: 500,
      listStyle: 'number',
      paragraphSpacing: 12,
    };
    doc.nodes[text.id] = text;
    source.children = [text.id];
    expect(validateDoc(doc).ok).toBe(true);
    text.listStyle = 'square' as SceneNode['listStyle'];
    expect(firstError(doc)).toContain('listStyle');
  });

  it('文本装饰、大小写、垂直对齐与缩进合法，非法值被拒绝', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const source = doc.nodes[root.children[0]];
    const text: SceneNode = {
      ...source,
      id: 'text-type',
      type: 'text',
      name: '排版',
      parentId: source.id,
      children: [],
      text: 'Hello',
      fontSize: 24,
      fontWeight: 500,
      align: 'justify',
      verticalAlign: 'middle',
      textDecoration: 'underline',
      letterCase: 'capitalize',
      hangingPunctuation: true,
      hangingLists: true,
      paragraphIndent: 16,
      listSpacing: 8,
    };
    doc.nodes[text.id] = text;
    source.children = [text.id];
    expect(validateDoc(doc).ok).toBe(true);

    text.verticalAlign = 'baseline' as SceneNode['verticalAlign'];
    expect(firstError(doc)).toContain('verticalAlign');
    text.verticalAlign = 'top';

    text.textDecoration = 'overline' as SceneNode['textDecoration'];
    expect(firstError(doc)).toContain('textDecoration');
    text.textDecoration = undefined;

    text.letterCase = 'title' as SceneNode['letterCase'];
    expect(firstError(doc)).toContain('letterCase');
    text.letterCase = undefined;

    text.paragraphIndent = -1;
    expect(firstError(doc)).toContain('paragraphIndent');
    text.paragraphIndent = 0;

    text.listSpacing = 999;
    expect(firstError(doc)).toContain('listSpacing');
  });

  it('接受投影与整层模糊并拒绝非法效果', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const source = doc.nodes[root.children[0]];
    const shape: SceneNode = {
      ...source,
      id: 'effect-x',
      type: 'rect',
      name: '效果',
      parentId: source.id,
      children: [],
      fills: [{ type: 'solid', color: '#D9D9D9', opacity: 1 }],
      effects: [
        { type: 'drop-shadow', x: 0, y: 8, blur: 16, color: '#221C00', opacity: 0.25, visible: true },
        { type: 'layer-blur', blur: 6, visible: true },
      ],
    };
    doc.nodes[shape.id] = shape;
    source.children = [shape.id];
    expect(validateDoc(doc).ok).toBe(true);

    shape.effects = [{ type: 'inner-shadow', blur: 4, visible: true } as never];
    expect(firstError(doc)).toContain('effects');
    shape.effects = [{ type: 'layer-blur', blur: -1, visible: true }];
    expect(firstError(doc)).toContain('effects');
    shape.effects = [{ type: 'drop-shadow', x: 0, y: 0, blur: 4, color: '#000000', opacity: 2, visible: true }];
    expect(firstError(doc)).toContain('effects');
    shape.effects = [{ type: 'drop-shadow', x: 0, y: 0, blur: 4, spread: 300, color: '#000000', opacity: 0.4, visible: true }];
    expect(firstError(doc)).toContain('effects');
    shape.effects = [{ type: 'inner-shadow', x: 0, y: 0, blur: 4, spread: -260, color: '#000000', opacity: 0.4, visible: true }];
    expect(firstError(doc)).toContain('effects');
    shape.effects = [{ type: 'inner-shadow', x: 0, y: 2, blur: 6, spread: -12, color: '#000000', opacity: 0.4, visible: true }];
    expect(validateDoc(doc).ok).toBe(true);
  });

  it('接受参数化多边形与星形并拒绝越界参数', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const source = doc.nodes[root.children[0]];
    const shape: SceneNode = {
      ...source,
      id: 'shape-x',
      type: 'path',
      name: '多边形 1',
      parentId: root.id,
      children: [],
      pathData: 'M 0 0 L 10 0 L 5 10 Z',
      shapeKind: 'polygon',
      shapeSides: 5,
      fills: [{ type: 'solid', color: '#D9D9D9', opacity: 1 }],
    };
    root.children = [...root.children, 'shape-x'];
    doc.nodes['shape-x'] = shape;
    expect(firstError(doc)).toBe('');

    shape.shapeSides = 13;
    expect(firstError(doc)).toContain('shapeSides');
    shape.shapeSides = 5;
    shape.shapeKind = 'star';
    shape.shapeInnerRatio = 0.05;
    expect(firstError(doc)).toContain('shapeInnerRatio');
  });

  it('接受箭头线身与三角头并拒绝空头部路径', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const source = doc.nodes[root.children[0]];
    const arrow: SceneNode = {
      ...source,
      id: 'arrow-x',
      type: 'path',
      name: '箭头 1',
      parentId: root.id,
      children: [],
      pathData: 'M 0 21 L 160 21',
      shapeKind: 'arrow',
      arrowHeadData: 'M 145 1 L 160 21 L 145 41 Z',
      fills: [],
      strokes: [{ color: '#221C00', opacity: 1, width: 2, dash: [], cap: 'butt', join: 'miter' }],
    };
    root.children = [...root.children, 'arrow-x'];
    doc.nodes['arrow-x'] = arrow;
    expect(firstError(doc)).toBe('');
    arrow.arrowHeadData = '';
    expect(firstError(doc)).toContain('arrowHeadData');
  });

  it('接受路径文字参数并拒绝非法对齐与字号', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const source = doc.nodes[root.children[0]];
    const path: SceneNode = {
      ...source,
      id: 'path-text-x',
      type: 'path',
      name: '路径文字',
      parentId: root.id,
      children: [],
      pathData: 'M 0 0 C 80 90 160 90 240 0',
      pathText: '沿路径排字',
      pathTextFontSize: 30,
      pathTextOffset: 12,
      pathTextAlign: 'center',
      pathTextSide: 'right',
      pathTextSpacing: 2,
      fills: [{ type: 'solid', color: '#221C00', opacity: 1 }],
    };
    root.children = [...root.children, 'path-text-x'];
    doc.nodes['path-text-x'] = path;
    expect(firstError(doc)).toBe('');

    path.pathTextAlign = 'middle' as never;
    expect(firstError(doc)).toContain('pathTextAlign');
    path.pathTextAlign = 'center';
    path.pathTextFontSize = 0;
    expect(firstError(doc)).toContain('pathTextFontSize');
    path.pathTextFontSize = 30;
    path.pathTextSpacing = 4096;
    expect(firstError(doc)).toContain('pathTextSpacing');
  });

  it('拒绝保留键与孤儿节点', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const frame = doc.nodes[root.children[0]];
    const orphan = { ...frame, id: 'orphan', parentId: root.id, children: [] };
    frame.children = [];
    doc.nodes.orphan = orphan;
    Object.defineProperty(doc.nodes, '__proto__', { value: frame, enumerable: true, configurable: true });
    const error = firstError(doc);
    expect(error).toContain('保留键');
    expect(error).toContain('不可从任何页面根节点到达');
  });

  it('校验形状蒙版的父级与类型，允许删除上层后的惰性蒙版', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const frame = doc.nodes[root.children[0]];
    const mask: SceneNode = {
      ...frame,
      id: 'mask-x',
      type: 'rect',
      name: '蒙版',
      parentId: frame.id,
      children: [],
      x: 20,
      y: 20,
      w: 100,
      h: 100,
      isMask: true,
      fills: [],
    };
    const top: SceneNode = { ...mask, id: 'top-x', name: '上层', isMask: undefined, x: 0, y: 0, w: 300, h: 300 };
    frame.children = ['mask-x', 'top-x'];
    doc.nodes['mask-x'] = mask;
    doc.nodes['top-x'] = top;
    expect(firstError(doc)).toBe('');

    frame.children = ['top-x', 'mask-x'];
    expect(firstError(doc)).toBe('');

    frame.children = ['mask-x', 'top-x', 'mask-y'];
    doc.nodes['mask-y'] = { ...mask, id: 'mask-y' };
    expect(firstError(doc)).toBe('');

    frame.children = ['mask-x', 'top-x'];
    delete doc.nodes['mask-y'];
    doc.nodes['mask-x'] = {
      ...mask,
      type: 'text',
      text: '蒙版文字',
      fontSize: 16,
      fontWeight: 400,
      fontFamily: 'Inter',
      align: 'left',
    };
    expect(firstError(doc)).toBe('');

    doc.nodes['mask-x'] = { ...mask, type: 'group', children: [] };
    expect(firstError(doc)).toContain('至少需要一个子图层');

    doc.nodes['mask-x'] = { ...mask, type: 'slice' };
    expect(firstError(doc)).toContain('必须是矩形、椭圆、钢笔路径、图片、文本或蒙版组');

    doc.nodes['mask-x'] = { ...mask, maskType: 'soft' as never };
    expect(firstError(doc)).toContain('maskType');

    doc.nodes['mask-x'] = { ...mask, maskFeather: 24, maskExpand: -6 };
    expect(firstError(doc)).toBe('');

    doc.nodes['mask-x'] = { ...mask, maskFeather: -1 };
    expect(firstError(doc)).toContain('maskFeather');

    doc.nodes['mask-x'] = { ...mask, maskExpand: 900 };
    expect(firstError(doc)).toContain('maskExpand');
  });

  it('校验逐列宽、跨列、Instance swap 与数值组件属性', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const frame = doc.nodes[root.children[0]];
    frame.layout = {
      mode: 'grid',
      gap: 12,
      padding: { top: 16, right: 16, bottom: 16, left: 16 },
      align: 'start',
      justify: 'start',
      hug: false,
      gridColumns: 3,
      gridColumnWidths: [120, 0, 80],
    };
    frame.layoutColumnSpan = 2;
    expect(firstError(doc)).toBe('');

    const badWidth = structuredClone(doc);
    badWidth.nodes[root.children[0]].layout!.gridColumnWidths = [120, -1];
    expect(firstError(badWidth)).toContain('layout');

    const badSpan = structuredClone(doc);
    badSpan.nodes[root.children[0]].layoutColumnSpan = 0;
    expect(firstError(badSpan)).toContain('layoutColumnSpan');

    frame.isComponent = true;
    frame.componentProperties = [
      {
        id: 'swap-prop',
        name: '图标',
        type: 'swap',
        path: '0',
        defaultValue: 'icon-a',
      },
      {
        id: 'num-prop',
        name: '不透明度',
        type: 'numeric',
        path: '1',
        defaultValue: 0.6,
        numericField: 'opacity',
      },
    ];
    expect(firstError(doc)).toBe('');

    const badNumeric = structuredClone(doc);
    badNumeric.nodes[root.children[0]].componentProperties![1].numericField = 'blur' as 'opacity';
    expect(firstError(badNumeric)).toContain('数值组件属性字段');

    const swapOverride = structuredClone(doc);
    const instance: SceneNode = {
      ...frame,
      id: 'swap-instance',
      isComponent: undefined,
      componentProperties: undefined,
      componentOf: frame.id,
      instanceOverrides: { '0': { swapTo: 'icon-a' } },
    };
    swapOverride.nodes['swap-instance'] = instance;
    swapOverride.nodes[root.id].children.push('swap-instance');
    expect(firstError(swapOverride)).toBe('');
    swapOverride.nodes['swap-instance'].instanceOverrides = { '0': { swapTo: '' } };
    expect(firstError(swapOverride)).toContain('swapTo');
  });
});

describe('流程起点', () => {
  it('只允许画板，描述必须依附流程起点', () => {
    const doc = brokenDoc();
    const id = doc.nodes[doc.pages[0].rootId].children[0];
    doc.nodes[id].flowStart = 'yes' as unknown as boolean;
    expect(firstError(doc)).toContain('flowStart');

    const desc = brokenDoc();
    const id2 = desc.nodes[desc.pages[0].rootId].children[0];
    desc.nodes[id2].flowDescription = '孤立描述';
    expect(firstError(desc)).toContain('flowDescription');
  });

  it('接受合法图片调整预设并拒绝重复 id、超长名与越界值', () => {
    const doc = brokenDoc();
    doc.imagePresets = [
      { id: 'warm', name: '暖调胶片', adjust: { ...DEFAULT_IMAGE_ADJUST, temperature: 24, saturation: -8 } },
    ];
    expect(validateDoc(doc).ok).toBe(true);

    const duplicate = structuredClone(doc);
    duplicate.imagePresets = [...(doc.imagePresets ?? []), ...(doc.imagePresets ?? [])];
    expect(firstError(duplicate)).toContain('重复');

    const tooLong = structuredClone(doc);
    tooLong.imagePresets = [{ id: 'x', name: 'x'.repeat(41), adjust: DEFAULT_IMAGE_ADJUST }];
    expect(firstError(tooLong)).toContain('1–40');

    const outOfRange = structuredClone(doc);
    outOfRange.imagePresets = [{ id: 'x', name: '过曝', adjust: { ...DEFAULT_IMAGE_ADJUST, exposure: 180 } }];
    expect(firstError(outOfRange)).toContain('exposure');
  });
});

describe('旋转原点', () => {
  it('接受 0–1 比例并拒绝越界或非数字', () => {
    const doc = brokenDoc();
    const root = doc.nodes[doc.pages[0].rootId];
    const id = root.children[0];
    doc.nodes[id].rotationOrigin = { x: 0, y: 1 };
    expect(validateDoc(doc).ok).toBe(true);

    const bad = structuredClone(doc);
    bad.nodes[id].rotationOrigin = { x: 1.4, y: 0.5 };
    expect(firstError(bad)).toContain('rotationOrigin');

    const nan = structuredClone(doc);
    nan.nodes[id].rotationOrigin = { x: Number.NaN, y: 0.5 };
    expect(firstError(nan)).toContain('rotationOrigin');
  });
});

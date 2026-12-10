import { describe, expect, it } from 'vitest';
import { createDoc } from '../core/doc';
import type { SceneNode } from '../core/types';
import { renderFrameHtml, renderNodeHtml, nodeCssText, nodeCssTreeText } from './html';

function rectNode(id: string, parentId: string): SceneNode {
  return {
    id,
    type: 'rect',
    name: '渐变卡片',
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
    fills: [
      { type: 'linear', color: '#0EA5E9', opacity: 1, x1: 0, y1: 0, x2: 80, y2: 0, stops: [{ offset: 0, color: '#0EA5E9', opacity: 1 }, { offset: 1, color: '#6366F1', opacity: 1 }] },
      { type: 'solid', color: '#FFFFFF', opacity: 0.2 },
    ],
    cornerRadius: 12,
    cornerSmoothing: 60,
  };
}

describe('HTML 导出', () => {
  it('背景模糊输出 backdrop-filter，同时保留 webkit 前缀', () => {
    const doc = createDoc('HTML 背景模糊', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const node = rectNode('rect-backdrop', frameId);
    node.effects = [{ type: 'background-blur', blur: 14, visible: true }];
    doc.nodes[node.id] = node;
    doc.nodes[frameId].children = [node.id];
    const result = renderFrameHtml(doc, frameId);
    expect(result?.html).toContain('backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)');
  });

  it('内阴影输出 inset box-shadow，保留扩散半径', () => {
    const doc = createDoc('HTML 内阴影', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const node = rectNode('rect-inner', frameId);
    node.effects = [{ type: 'inner-shadow', x: 2, y: 4, blur: 10, spread: 3, color: '#111827', opacity: 0.3, visible: true }];
    doc.nodes[node.id] = node;
    doc.nodes[frameId].children = [node.id];
    const result = renderFrameHtml(doc, frameId);
    expect(result?.html).toContain('box-shadow:inset 2px 4px 10px 3px rgba(17, 24, 39, 0.3)');
  });

  it('混合模式输出 mix-blend-mode，pass-through 与 normal 不输出', () => {
    const doc = createDoc('HTML 混合', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const multiply = { ...rectNode('rect-multiply', frameId), blendMode: 'multiply' as const };
    const through = { ...rectNode('rect-through', frameId), blendMode: 'pass-through' as const, x: 120 };
    doc.nodes[multiply.id] = multiply;
    doc.nodes[through.id] = through;
    doc.nodes[frameId].children = [multiply.id, through.id];
    const result = renderFrameHtml(doc, frameId);
    expect(result?.html).toContain('mix-blend-mode:multiply');
    expect(result?.html).toContain('data-node="rect-through"');
    expect(result?.html).not.toContain('mix-blend-mode:pass-through');
  });

  it('描边输出 CSS 边框，逐边描边缺边透明', () => {
    const doc = createDoc('HTML 描边', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const node = rectNode('rect-border', frameId);
    node.strokes = [{
      color: '#111827', opacity: 0.5, width: 4, dash: [], cap: 'butt', join: 'miter', align: 'center',
      sides: { top: true, right: false, bottom: false, left: false },
    }];
    doc.nodes[node.id] = node;
    doc.nodes[frameId].children = [node.id];
    const result = renderFrameHtml(doc, frameId);
    expect(result?.html).toContain('border-top:4px solid rgba(17, 24, 39, 0.5)');
    expect(result?.html).toContain('border-right:0 solid transparent');
  });

  it('多描边输出多层 box-shadow 环', () => {
    const doc = createDoc('HTML 多描边', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const node = rectNode('rect-multi-stroke', frameId);
    node.strokes = [
      { color: '#FF3B30', opacity: 1, width: 2, dash: [], cap: 'butt', join: 'miter' },
      { color: '#34C759', opacity: 1, width: 6, dash: [], cap: 'butt', join: 'miter' },
      { color: '#0A84FF', opacity: 1, width: 12, dash: [], cap: 'butt', join: 'miter' },
    ];
    doc.nodes[node.id] = node;
    doc.nodes[frameId].children = [node.id];
    const result = renderFrameHtml(doc, frameId);
    expect(result?.html).toContain('box-shadow:');
    expect(result?.html).toContain('rgba(255, 59, 48, 1)');
    expect(result?.html).toContain('rgba(52, 199, 89, 1)');
    expect(result?.html).toContain('rgba(10, 132, 255, 1)');
    expect(result?.html).not.toContain('border:2px');
  });

  it('输出独立网页、尺寸、坐标、渐变与圆角', () => {
    const doc = createDoc('HTML 测试', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    doc.nodes['rect-a'] = rectNode('rect-a', frameId);
    doc.nodes[frameId].children = ['rect-a'];

    const result = renderFrameHtml(doc, frameId);
    expect(result).not.toBeNull();
    expect(result?.html.startsWith('<!doctype html>')).toBe(true);
    expect(result?.html).toContain('width:400px;height:300px');
    expect(result?.html).toContain('left:20px;top:30px;width:80px;height:60px');
    expect(result?.html).toContain('linear-gradient(');
    expect(result?.html).toContain('border-radius:12px 12px 12px 12px');
    expect(result?.html).toContain("clip-path:path('M");
    expect(result?.html).toContain('rgba(255, 255, 255, 0.2)');
    expect(result?.html).not.toContain('<script');
  });

  it('根画板保留超椭圆圆角、描边与裁剪', () => {
    const doc = createDoc('HTML 画板外观', 480, 320);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const frame = doc.nodes[frameId];
    frame.cornerRadius = 36;
    frame.cornerSmoothing = 60;
    frame.strokes = [{ color: '#F2B705', opacity: 1, width: 4, dash: [], cap: 'butt', join: 'miter', align: 'center' }];
    frame.clipContent = true;
    const result = renderFrameHtml(doc, frameId);
    expect(result?.html).toContain("clip-path:path('M");
    expect(result?.html).toContain('border:4px solid rgba(242, 183, 5, 1)');
    expect(result?.html).toContain('overflow:hidden');
  });

  it('文字保持为可编辑 HTML，并转义内容', () => {
    const doc = createDoc('HTML 文本', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const text: SceneNode = {
      id: 'text-a',
      type: 'text',
      name: '标题',
      parentId: frameId,
      children: [],
      x: 10,
      y: 10,
      w: 200,
      h: 60,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      clipContent: false,
      fills: [{ type: 'solid', color: '#221C00', opacity: 1 }],
      cornerRadius: 0,
      text: 'A & B <C>',
      fontSize: 24,
      fontWeight: 700,
      align: 'left',
    };
    doc.nodes['text-a'] = text;
    doc.nodes[frameId].children = ['text-a'];

    const result = renderNodeHtml(doc, 'text-a');
    expect(result?.html).toContain('class="groma-node groma-text"');
    expect(result?.html).toContain('A &amp; B &lt;C&gt;');
    expect(result?.html).toContain('font-size:24px');
    expect(result?.html).toContain('font-weight:700');
  });

  it('文字描边输出 webkit-text-stroke，不画盒子边框', () => {
    const doc = createDoc('HTML 文字描边', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const text: SceneNode = {
      id: 'text-stroke', type: 'text', name: '描边字', parentId: frameId, children: [],
      x: 10, y: 10, w: 200, h: 60, rotation: 0, opacity: 1, visible: true, locked: false, clipContent: false,
      fills: [{ type: 'solid', color: '#F8FAFC', opacity: 1 }],
      strokes: [{ color: '#111827', opacity: 1, width: 3, dash: [], cap: 'butt', join: 'miter', align: 'center' }],
      cornerRadius: 0, text: '描边', fontSize: 32, fontWeight: 700, align: 'left',
    };
    doc.nodes[text.id] = text;
    doc.nodes[frameId].children = [text.id];
    const result = renderNodeHtml(doc, text.id);
    expect(result?.html).toContain('-webkit-text-stroke:3px rgba(17, 24, 39, 1)');
    expect(result?.html).not.toContain('border:3px solid');
  });

  it('带链接的文本导出为可点击锚点', () => {
    const doc = createDoc('HTML 链接', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const text: SceneNode = {
      id: 'text-link',
      type: 'text',
      name: '链接',
      parentId: frameId,
      children: [],
      x: 10,
      y: 10,
      w: 200,
      h: 40,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      clipContent: false,
      fills: [{ type: 'solid', color: '#221C00', opacity: 1 }],
      cornerRadius: 0,
      text: '去官网',
      fontSize: 16,
      fontWeight: 500,
      align: 'left',
      link: 'https://groma.design',
    };
    doc.nodes['text-link'] = text;
    doc.nodes[frameId].children = ['text-link'];

    const result = renderNodeHtml(doc, 'text-link');
    expect(result?.html).toContain('href="https://groma.design"');
    expect(result?.html).toContain('text-decoration:underline');
  });

  it('隐藏图层不进入 HTML', () => {
    const doc = createDoc('HTML 隐藏', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    doc.nodes['rect-a'] = { ...rectNode('rect-a', frameId), visible: false };
    doc.nodes[frameId].children = ['rect-a'];
    const result = renderFrameHtml(doc, frameId);
    expect(result?.html).not.toContain('data-node="rect-a"');
  });

  it('嵌套子层只按父层相对坐标定位，不重复累加祖父偏移', () => {
    const doc = createDoc('HTML 嵌套', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const parent = doc.nodes[frameId];
    parent.x = 40;
    parent.y = 20;
    const group: SceneNode = { ...rectNode('group-a', frameId), type: 'frame', x: 30, y: 10, w: 200, h: 100 };
    const child: SceneNode = { ...rectNode('child-a', 'group-a'), x: 6, y: 8 };
    doc.nodes['group-a'] = group;
    doc.nodes['child-a'] = child;
    parent.children = ['group-a'];
    group.children = ['child-a'];
    const result = renderFrameHtml(doc, frameId);
    // group 相对画板 30/10；child 相对 group 6/8（父层已在 30/10 的盒子里）
    expect(result?.html).toContain('data-node="group-a" style="position:absolute;left:30px;top:10px');
    expect(result?.html).toContain('data-node="child-a" style="position:absolute;left:6px;top:8px');
  });
});

describe('复制为 CSS', () => {
  it('矩形导出圆角、超椭圆裁剪、描边与内阴影', () => {
    const doc = createDoc('CSS 矩形', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const node = rectNode('rect-css', frameId);
    node.strokes = [{ color: '#F2B705', opacity: 1, width: 5 } as never];
    node.effects = [{ type: 'inner-shadow', x: 0, y: 2, blur: 8, spread: 1, color: '#111827', opacity: 0.4, visible: true }];
    doc.nodes[node.id] = node;
    doc.nodes[frameId].children = [node.id];
    const css = nodeCssText(doc, node.id) ?? '';
    expect(css).toContain('/* 渐变卡片 */');
    expect(css).toContain('width: 80px;');
    expect(css).toContain('border-radius: 12px;');
    expect(css).toContain("clip-path: path('");
    expect(css).toContain('border: 5px solid rgba(242, 183, 5, 1);');
    expect(css).toContain('box-shadow: inset 0px 2px 8px 1px rgba(17, 24, 39, 0.4);');
    expect(css).toContain('background-image: linear-gradient(');
  });

  it('文本导出字体、行高与字距', () => {
    const doc = createDoc('CSS 文本', 400, 300);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const text: SceneNode = {
      ...rectNode('text-css', frameId),
      type: 'text',
      fills: [{ type: 'solid', color: '#221C00', opacity: 1 }],
      fontFamily: '"Noto Serif SC", serif',
      fontSize: 34,
      fontWeight: 700,
      lineHeight: 1.4,
      letterSpacing: 1.5,
      align: 'center',
    };
    doc.nodes[text.id] = text;
    doc.nodes[frameId].children = [text.id];
    const css = nodeCssText(doc, text.id) ?? '';
    expect(css).toContain('font-family: "Noto Serif SC", serif;');
    expect(css).toContain('font-size: 34px;');
    expect(css).toContain('font-weight: 700;');
    expect(css).toContain('line-height: 47.6px;');
    expect(css).toContain('letter-spacing: 1.5px;');
    expect(css).toContain('text-align: center;');
    expect(css).toContain('color: rgba(34, 28, 0, 1);');
  });

  it('子树按父链选择器分组导出，父层样式不重复绑定到子层', () => {
    const doc = createDoc('CSS 子树', 600, 400);
    const page = doc.pages[0];
    const frameId = doc.nodes[page.rootId].children[0];
    const child = rectNode('card-inner', frameId);
    child.name = '按钮';
    const dot: SceneNode = { ...rectNode('card-dot', child.id), type: 'ellipse', name: '圆点', w: 20, h: 20 };
    doc.nodes[child.id] = child;
    doc.nodes[dot.id] = dot;
    doc.nodes[frameId].children = [child.id];
    child.children = [dot.id];
    const tree = nodeCssTreeText(doc, frameId);
    expect(tree).not.toBeNull();
    expect(tree?.count).toBe(3);
    expect(tree?.text).toMatch(/\.按钮 \{/);
    expect(tree?.text).toMatch(/\.按钮 \.圆点 \{/);
    expect(tree?.text).toContain('border-radius: 50%;');
  });
});

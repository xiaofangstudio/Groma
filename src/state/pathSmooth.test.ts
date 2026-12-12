import { beforeEach, describe, expect, it } from 'vitest';
import { editor, getState } from './editor';

describe('路径简化与平滑', () => {
  beforeEach(() => {
    editor.newDoc('路径简化验收');
  });

  function makePath() {
    const doc = getState().doc;
    const root = doc.nodes[doc.pages[0].rootId];
    const id = editor.addNode({ type: 'path', parentId: root.id, x: 10, y: 20, w: 120, h: 8 });
    const anchors = [
      { x: 0, y: 4 },
      { x: 20, y: 4.2 },
      { x: 40, y: 3.8 },
      { x: 60, y: 4 },
      { x: 80, y: 4.1 },
      { x: 120, y: 4 },
    ].map((point) => ({ ...point, inX: point.x, inY: point.y, outX: point.x, outY: point.y }));
    editor.applyPatch(id, {
      pathContours: [{ anchors, closed: false }],
      pathData: 'M0 4 L120 4',
      pathW: 120,
      pathH: 8,
    });
    return id;
  }

  it('简化丢掉共线点并收紧包围盒，撤销恢复原锚点', () => {
    const id = makePath();
    editor.select(id);
    expect(editor.simplifySelectedPath(1)).toBe(true);
    const node = getState().doc.nodes[id];
    expect(node.type).toBe('path');
    expect(node.pathContours?.[0].anchors.length).toBe(2);
    expect(Math.round(node.x)).toBe(10);
    expect(node.w).toBeLessThanOrEqual(121);

    editor.undo();
    expect(getState().doc.nodes[id].pathContours?.[0].anchors.length).toBe(6);
  });

  it('平滑给中间锚点生成手柄，可以一步撤销', () => {
    const id = makePath();
    editor.select(id);
    expect(editor.smoothSelectedPath(0.6)).toBe(true);
    const anchors = getState().doc.nodes[id].pathContours?.[0].anchors ?? [];
    expect(anchors.length).toBe(6);
    expect(anchors[0].outX).toBe(anchors[0].x);
    expect(Math.abs((anchors[3].outX ?? 0) - anchors[3].x)).toBeGreaterThan(0);
    editor.undo();
    const restored = getState().doc.nodes[id].pathContours?.[0].anchors ?? [];
    expect(restored[3].outX).toBe(restored[3].x);
  });
});

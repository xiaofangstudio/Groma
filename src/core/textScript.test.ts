import { beforeEach, describe, expect, it } from 'vitest';
import { textScriptStyle } from './textLayout';
import { validateDoc } from './schema';
import { editor, getState } from '../state/editor';
import type { SceneNode } from './types';

function textNode(extra: Partial<SceneNode> = {}): SceneNode {
  return {
    id: 'text-script',
    type: 'text',
    name: '上标验收',
    parentId: 'page-root',
    children: [],
    x: 0,
    y: 0,
    w: 200,
    h: 60,
    rotation: 0,
    visible: true,
    locked: false,
    opacity: 1,
    fills: [{ type: 'solid', color: '#221C00', opacity: 1 }],
    strokes: [],
    text: 'H2O x2',
    fontSize: 40,
    fontWeight: 500,
    fontFamily: 'Segoe UI',
    italic: false,
    align: 'left',
    lineHeight: 1.3,
    letterSpacing: 0,
    paragraphSpacing: 0,
    listStyle: 'none',
    ...extra,
  } as SceneNode;
}

describe('文本上标 / 下标', () => {
  beforeEach(() => {
    editor.newDoc('上标验收');
  });

  it('上标缩到 70% 并向上偏，下标向下偏，正常不动', () => {
    expect(textScriptStyle(textNode())).toEqual({ scale: 1, shift: 0 });
    const sup = textScriptStyle(textNode({ textScript: 'super' }));
    const sub = textScriptStyle(textNode({ textScript: 'sub' }));
    expect(sup.scale).toBeCloseTo(0.7);
    expect(sup.shift).toBeLessThan(0);
    expect(sub.shift).toBeGreaterThan(0);
  });

  it('schema 只接受 normal/super/sub', () => {
    const id = editor.addNode({
      type: 'text',
      parentId: getState().doc.pages[0].rootId,
      x: 0,
      y: 0,
      w: 200,
      h: 60,
      text: 'H2O x2',
      fontSize: 40,
    });
    editor.applyPatch(id, { textScript: 'super' });
    expect(validateDoc(getState().doc).ok).toBe(true);
    editor.applyPatch(id, { textScript: 'sub' });
    expect(validateDoc(getState().doc).ok).toBe(true);
    editor.applyPatch(id, { textScript: 'middle' as never });
    const bad = validateDoc(getState().doc);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors.join(' ')).toContain('textScript');
  });
});

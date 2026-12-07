import { describe, expect, it } from 'vitest';
import { createDoc } from './doc';
import { prototypeBranch, prototypeConditionPasses } from './prototypeCondition';
import { applyVariableValue } from './variables';
import { validateDoc } from './schema';
import type { GromaDoc } from './types';

function conditionDoc(): GromaDoc {
  const doc = createDoc('条件', 800, 600);
  doc.variables = {
    theme: {
      id: 'theme',
      name: '主题',
      modes: [{ id: 'light', name: 'Light' }],
      defaultModeId: 'light',
      variables: {
        role: {
          id: 'role',
          name: '角色',
          type: 'string',
          collectionId: 'theme',
          values: { light: 'guest' },
        },
        age: {
          id: 'age',
          name: '年龄',
          type: 'number',
          collectionId: 'theme',
          values: { light: 18 },
        },
        paid: {
          id: 'paid',
          name: '已付款',
          type: 'boolean',
          collectionId: 'theme',
          values: { light: false },
        },
        empty: {
          id: 'empty',
          name: '空值',
          type: 'string',
          collectionId: 'theme',
          values: { light: '' },
        },
      },
    },
  };
  return doc;
}

describe('原型条件', () => {
  it('没有条件变量时总是通过', () => {
    const doc = conditionDoc();
    expect(prototypeConditionPasses(doc, { targetId: 'a' })).toBe(true);
  });

  it('字符串等于与不等于', () => {
    const doc = conditionDoc();
    expect(prototypeConditionPasses(doc, { targetId: 'a', conditionVariableId: 'role', conditionOperator: 'equals', conditionValue: 'guest' })).toBe(true);
    expect(prototypeConditionPasses(doc, { targetId: 'a', conditionVariableId: 'role', conditionOperator: 'equals', conditionValue: 'admin' })).toBe(false);
    expect(prototypeConditionPasses(doc, { targetId: 'a', conditionVariableId: 'role', conditionOperator: 'not-equals', conditionValue: 'admin' })).toBe(true);
  });

  it('数字比较与布尔值', () => {
    const doc = conditionDoc();
    expect(prototypeConditionPasses(doc, { targetId: 'a', conditionVariableId: 'age', conditionOperator: 'greater', conditionValue: 16 })).toBe(true);
    expect(prototypeConditionPasses(doc, { targetId: 'a', conditionVariableId: 'age', conditionOperator: 'less', conditionValue: 18 })).toBe(false);
    expect(prototypeConditionPasses(doc, { targetId: 'a', conditionVariableId: 'paid', conditionOperator: 'equals', conditionValue: false })).toBe(true);
    expect(prototypeConditionPasses(doc, { targetId: 'a', conditionVariableId: 'paid', conditionOperator: 'equals', conditionValue: true })).toBe(false);
  });

  it('已有值 / 没有值与失效变量', () => {
    const doc = conditionDoc();
    expect(prototypeConditionPasses(doc, { targetId: 'a', conditionVariableId: 'role', conditionOperator: 'is-set' })).toBe(true);
    expect(prototypeConditionPasses(doc, { targetId: 'a', conditionVariableId: 'empty', conditionOperator: 'is-not-set' })).toBe(true);
    expect(prototypeConditionPasses(doc, { targetId: 'a', conditionVariableId: 'missing', conditionOperator: 'is-set' })).toBe(false);
  });

  it('设置变量后条件从未通过变为通过', () => {
    const doc = conditionDoc();
    const link = { targetId: 'a', conditionVariableId: 'step', conditionOperator: 'greater' as const, conditionValue: 100 };
    doc.variables = {
      membership: {
        id: 'membership',
        name: '会员',
        modes: [{ id: 'mode-1', name: '默认' }],
        defaultModeId: 'mode-1',
        variables: {
          step: { id: 'step', name: '成长值', type: 'number', collectionId: 'membership', values: { 'mode-1': 0 } },
        },
      },
    };
    doc.variableModes = { membership: 'mode-1' };
    expect(prototypeConditionPasses(doc, link)).toBe(false);
    const next = applyVariableValue(doc, 'step', 140);
    expect(next).not.toBeNull();
    if (!next) throw new Error('expected variable update');
    expect(prototypeConditionPasses(next, link)).toBe(true);
  });

  it('条件分支解析 if / else', () => {
    const doc = conditionDoc();
    const link = {
      targetId: 'a',
      conditionVariableId: 'role',
      conditionOperator: 'equals' as const,
      conditionValue: 'guest',
      elseTargetId: 'fallback',
    };
    expect(prototypeBranch(doc, link)).toEqual({ run: true, elseTargetId: null });
    expect(prototypeBranch(doc, { ...link, conditionValue: 'admin' })).toEqual({ run: false, elseTargetId: 'fallback' });
    expect(prototypeBranch(doc, { ...link, conditionValue: 'admin', elseTargetId: '  ' })).toEqual({ run: false, elseTargetId: null });
  });

  it('多分支按顺序命中首个满足项', () => {
    const doc = conditionDoc();
    const link = {
      targetId: 'main',
      conditionBranches: [
        { variableId: 'age', operator: 'greater' as const, value: 30, targetId: 'senior' },
        { variableId: 'role', operator: 'equals' as const, value: 'guest', targetId: 'guest-home' },
      ],
      elseTargetId: 'fallback',
    };
    expect(prototypeBranch(doc, link)).toEqual({ run: false, elseTargetId: 'guest-home' });
  });

  it('多分支命中但没有目标时继续原动作', () => {
    const doc = conditionDoc();
    const link = {
      targetId: 'main',
      conditionBranches: [{ variableId: 'role', operator: 'equals' as const, value: 'guest' }],
      elseTargetId: 'fallback',
    };
    expect(prototypeBranch(doc, link)).toEqual({ run: true, elseTargetId: null });
  });

  it('多分支全不满足时走否则，失效变量跳过', () => {
    const doc = conditionDoc();
    const link = {
      targetId: 'main',
      conditionBranches: [
        { variableId: 'missing', operator: 'equals' as const, value: 'x', targetId: 'broken' },
        { variableId: 'age', operator: 'greater' as const, value: 30, targetId: 'senior' },
      ],
      elseTargetId: '  fallback  ',
    };
    expect(prototypeBranch(doc, link)).toEqual({ run: false, elseTargetId: 'fallback' });
    expect(prototypeBranch(doc, { ...link, elseTargetId: undefined })).toEqual({ run: false, elseTargetId: null });
  });

  it('多分支优先于单条件', () => {
    const doc = conditionDoc();
    const link = {
      targetId: 'main',
      conditionVariableId: 'role',
      conditionOperator: 'equals' as const,
      conditionValue: 'admin',
      elseTargetId: 'single-fallback',
      conditionBranches: [{ variableId: 'role', operator: 'equals' as const, value: 'guest', targetId: 'guest-home' }],
    };
    expect(prototypeBranch(doc, link)).toEqual({ run: false, elseTargetId: 'guest-home' });
  });

  it('schema 校验收多分支字段', () => {
    const doc = conditionDoc();
    doc.nodes[doc.pages[0].rootId].prototype = {
      targetId: '',
      action: 'back',
      conditionBranches: [
        { variableId: 'role', operator: 'equals', value: 'guest', targetId: 'frame-b' },
        { variableId: 'age', operator: 'greater', value: 16, targetId: '' },
      ],
    };
    expect(validateDoc(doc).ok).toBe(true);
    doc.nodes[doc.pages[0].rootId].prototype = {
      targetId: '',
      action: 'back',
      conditionBranches: [{ variableId: '', operator: 'starts-with' as never, targetId: 8 as never }],
    };
    const invalid = validateDoc(doc);
    expect(invalid.ok).toBe(false);
    if (invalid.ok) throw new Error('expected invalid branches');
    expect(invalid.errors.join(' ')).toContain('必须绑定变量');
    expect(invalid.errors.join(' ')).toContain('运算符非法');
    expect(invalid.errors.join(' ')).toContain('目标必须是字符串 id');
  });

  it('schema 接受条件字段并拒绝非法运算符', () => {
    const doc = conditionDoc();
    doc.nodes[doc.pages[0].rootId].prototype = {
      targetId: '',
      action: 'back',
      conditionVariableId: 'role',
      conditionOperator: 'equals',
      conditionValue: 'guest',
    };
    expect(validateDoc(doc).ok).toBe(true);
    doc.nodes[doc.pages[0].rootId].prototype = {
      targetId: '',
      action: 'back',
      conditionOperator: 'starts-with' as never,
      elseTargetId: 3 as never,
    };
    const invalid = validateDoc(doc);
    expect(invalid.ok).toBe(false);
    if (invalid.ok) throw new Error('expected invalid condition');
    expect(invalid.errors.join(' ')).toContain('原型条件运算符非法');
    expect(invalid.errors.join(' ')).toContain('原型否则目标必须是字符串 id');
  });
});

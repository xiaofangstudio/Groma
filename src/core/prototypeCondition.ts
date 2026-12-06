import type { GromaDoc, PrototypeLink } from './types';
import { variableById, variableValue } from './variables';

/** 原型条件：变量当前值是否允许这条动作执行；没有条件时恒为 true。 */
export function prototypeConditionPasses(doc: GromaDoc, link: PrototypeLink): boolean {
  const variableId = link.conditionVariableId;
  if (!variableId) return true;
  const variable = variableById(doc, variableId);
  if (!variable) return false;
  const current = variableValue(doc, variableId);
  const operator = link.conditionOperator ?? 'equals';
  if (operator === 'is-set') return current !== null && current !== undefined && current !== '';
  if (operator === 'is-not-set') return current === null || current === undefined || current === '';
  const expected = link.conditionValue;
  if (current === null || current === undefined || expected === undefined) return false;
  if (operator === 'greater' || operator === 'less') {
    const left = Number(current);
    const right = Number(expected);
    if (!Number.isFinite(left) || !Number.isFinite(right)) return false;
    return operator === 'greater' ? left > right : left < right;
  }
  const same =
    variable.type === 'number'
      ? Number(current) === Number(expected)
      : variable.type === 'boolean'
        ? Boolean(current) === (expected === true || expected === 'true' || expected === 1)
        : String(current) === String(expected);
  return operator === 'equals' ? same : !same;
}

export interface PrototypeBranch {
  run: boolean;
  /** 条件不满足时要改跳的画板；null 表示原地不动。 */
  elseTargetId: string | null;
}

/** 把条件解析成 if / else 两个分支；没有条件时永远走 run。 */
export function prototypeBranch(doc: GromaDoc, link: PrototypeLink): PrototypeBranch {
  if (prototypeConditionPasses(doc, link)) return { run: true, elseTargetId: null };
  const elseTargetId = link.elseTargetId?.trim() || null;
  return { run: false, elseTargetId };
}

import type { GromaDoc, PrototypeConditionBranch, PrototypeConditionOperator, PrototypeLink } from './types';
import { variableById, variableValue } from './variables';

function conditionPasses(
  doc: GromaDoc,
  variableId: string | undefined,
  operator: PrototypeConditionOperator = 'equals',
  expected: string | number | boolean | undefined,
): boolean {
  if (!variableId) return true;
  const variable = variableById(doc, variableId);
  if (!variable) return false;
  const current = variableValue(doc, variableId);
  if (operator === 'is-set') return current !== null && current !== undefined && current !== '';
  if (operator === 'is-not-set') return current === null || current === undefined || current === '';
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

function branchPasses(doc: GromaDoc, branch: PrototypeConditionBranch): boolean {
  return conditionPasses(doc, branch.variableId, branch.operator, branch.value);
}

/** 原型条件：变量当前值是否允许这条动作执行；没有条件时恒为 true。 */
export function prototypeConditionPasses(doc: GromaDoc, link: PrototypeLink): boolean {
  return conditionPasses(doc, link.conditionVariableId, link.conditionOperator, link.conditionValue);
}

export interface PrototypeBranch {
  run: boolean;
  /** 条件不满足时要改跳的画板；null 表示原地不动。 */
  elseTargetId: string | null;
}

/** 把条件解析成是否执行主动作 / 改跳哪个画板；多分支按顺序命中首个满足项。 */
export function prototypeBranch(doc: GromaDoc, link: PrototypeLink): PrototypeBranch {
  const branches = link.conditionBranches ?? [];
  if (branches.length > 0) {
    for (const branch of branches) {
      if (!branch.variableId || !branchPasses(doc, branch)) continue;
      const targetId = branch.targetId?.trim() || null;
      // 分支命中但没有目标：继续执行连接自己的动作。
      return targetId ? { run: false, elseTargetId: targetId } : { run: true, elseTargetId: null };
    }
    return { run: false, elseTargetId: link.elseTargetId?.trim() || null };
  }
  if (prototypeConditionPasses(doc, link)) return { run: true, elseTargetId: null };
  const elseTargetId = link.elseTargetId?.trim() || null;
  return { run: false, elseTargetId };
}

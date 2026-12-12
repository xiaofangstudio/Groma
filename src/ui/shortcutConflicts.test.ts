import { describe, expect, it } from 'vitest';
import { findShortcutConflicts, SHORTCUT_GROUPS } from './ShortcutsDialog';

describe('快捷键冲突检查', () => {
  it('现有快捷键表没有重复组合（Esc 属于上下文键，允许重复）', () => {
    expect(findShortcutConflicts()).toEqual([]);
    expect(SHORTCUT_GROUPS.length).toBeGreaterThan(5);
  });

  it('同一个组合键挂到两个命令上会被抓出来', () => {
    const conflicts = findShortcutConflicts([
      { title: 'A', items: [{ keys: ['Ctrl', 'K'], label: '打开命令面板' }] },
      { title: 'B', items: [{ keys: ['Ctrl', 'K'], label: '插入链接' }] },
    ]);
    expect(conflicts).toEqual([{ key: 'Ctrl+K', labels: ['打开命令面板', '插入链接'] }]);
  });
});

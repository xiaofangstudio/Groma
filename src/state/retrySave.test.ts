import { beforeEach, describe, expect, it } from 'vitest';
import { editor, getState } from './editor';

describe('自动保存重试入口', () => {
  beforeEach(() => {
    editor.newDoc('保存重试验收');
    editor.setProjectId('project-retry');
  });

  it('失败后点重试把状态改回 saving 并推进 nonce', () => {
    editor.setSaveState('error');
    const before = getState().saveNonce;
    editor.retrySave();
    expect(getState().saveState).toBe('saving');
    expect(getState().saveNonce).toBe(before + 1);
  });

  it('没有工程时不伪造 saving', () => {
    editor.setProjectId(null);
    editor.setSaveState('local');
    editor.retrySave();
    expect(getState().saveState).toBe('local');
  });
});

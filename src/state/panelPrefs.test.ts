import { describe, expect, it } from 'vitest';
import { DEFAULT_PANEL_PREFS, parsePanelPrefs, serializePanelPrefs } from './panelPrefs';

describe('panelPrefs', () => {
  it('没存过时两栏都开', () => {
    expect(parsePanelPrefs(null)).toEqual(DEFAULT_PANEL_PREFS);
  });

  it('坏 JSON 不抛错，回到默认', () => {
    expect(parsePanelPrefs('{oops')).toEqual(DEFAULT_PANEL_PREFS);
  });

  it('字段类型不对时逐项回落', () => {
    expect(parsePanelPrefs(JSON.stringify({ leftOpen: 'no', rightOpen: false }))).toEqual({
      leftOpen: true,
      rightOpen: false,
    });
  });

  it('序列化只保留两个开关', () => {
    const raw = serializePanelPrefs({ leftOpen: false, rightOpen: true });
    expect(JSON.parse(raw)).toEqual({ leftOpen: false, rightOpen: true });
  });

  it('往返一致', () => {
    const prefs = { leftOpen: false, rightOpen: false };
    expect(parsePanelPrefs(serializePanelPrefs(prefs))).toEqual(prefs);
  });
});

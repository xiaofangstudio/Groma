const STORAGE_KEY = 'groma.panels.v1';

export interface PanelPrefs {
  leftOpen: boolean;
  rightOpen: boolean;
}

export const DEFAULT_PANEL_PREFS: PanelPrefs = { leftOpen: true, rightOpen: true };

/** 容错读取：没存过、坏 JSON、字段类型不对，都回到“两栏都开”。 */
export function parsePanelPrefs(raw: string | null): PanelPrefs {
  if (!raw) return DEFAULT_PANEL_PREFS;
  try {
    const value = JSON.parse(raw) as Partial<PanelPrefs> | null;
    if (!value || typeof value !== 'object') return DEFAULT_PANEL_PREFS;
    return {
      leftOpen: typeof value.leftOpen === 'boolean' ? value.leftOpen : true,
      rightOpen: typeof value.rightOpen === 'boolean' ? value.rightOpen : true,
    };
  } catch {
    return DEFAULT_PANEL_PREFS;
  }
}

export function serializePanelPrefs(prefs: PanelPrefs): string {
  return JSON.stringify({ leftOpen: prefs.leftOpen, rightOpen: prefs.rightOpen });
}

export function readPanelPrefs(): PanelPrefs {
  try {
    return parsePanelPrefs(localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_PANEL_PREFS;
  }
}

export function writePanelPrefs(prefs: PanelPrefs): void {
  try {
    localStorage.setItem(STORAGE_KEY, serializePanelPrefs(prefs));
  } catch {
    /* 隐私模式写不进去，忽略即可，不影响本次使用 */
  }
}

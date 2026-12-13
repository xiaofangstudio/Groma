import { isFontAvailable } from './fonts';

/**
 * 字体挑选器用的候选表。
 * 浏览器拿不到完整的系统字体清单，只能拿一批常见字族去探；
 * 探不到的会自动从列表里去掉，不会出现选了没变化的“幽灵字体”。
 */
const CANDIDATES = [
  'Inter',
  'Segoe UI',
  'Segoe UI Variable',
  'Microsoft YaHei',
  'Microsoft YaHei UI',
  'PingFang SC',
  'HarmonyOS Sans SC',
  'Source Han Sans SC',
  'Noto Sans SC',
  'Noto Serif SC',
  'LXGW WenKai',
  '思源黑体',
  '思源宋体',
  '微软雅黑',
  '苹方',
  'SimSun',
  'SimHei',
  'KaiTi',
  'FangSong',
  'DengXian',
  'Microsoft JhengHei',
  'Yu Gothic',
  'Meiryo',
  'Malgun Gothic',
  'Arial',
  'Arial Black',
  'Helvetica',
  'Helvetica Neue',
  'Verdana',
  'Tahoma',
  'Trebuchet MS',
  'Calibri',
  'Cambria',
  'Candara',
  'Georgia',
  'Times New Roman',
  'Palatino Linotype',
  'Garamond',
  'Courier New',
  'Consolas',
  'Cascadia Code',
  'Cascadia Mono',
  'JetBrains Mono',
  'Fira Code',
  'Roboto',
  'Source Code Pro',
  'Impact',
  'Comic Sans MS',
  'Bahnschrift',
  'Sitka Text',
];

export interface FontOption {
  family: string;
  /** 中文名或等宽/衬线等提示，用于列表右侧的小字。 */
  note?: string;
}

const NOTES: Record<string, string> = {
  'Microsoft YaHei': '黑体',
  'Microsoft YaHei UI': '界面黑体',
  '微软雅黑': '黑体',
  'PingFang SC': '苹方',
  '苹方': '苹方',
  'SimSun': '宋体',
  'SimHei': '黑体',
  'KaiTi': '楷体',
  'FangSong': '仿宋',
  'Source Han Sans SC': '思源黑体',
  '思源黑体': '思源黑体',
  'Noto Serif SC': '思源宋体',
  '思源宋体': '思源宋体',
  'LXGW WenKai': '霞鹜文楷',
  Consolas: '等宽',
  'Courier New': '等宽',
  'Cascadia Code': '等宽',
  'Cascadia Mono': '等宽',
  'JetBrains Mono': '等宽',
  'Fira Code': '等宽',
  'Source Code Pro': '等宽',
  Arial: '无衬线',
  Helvetica: '无衬线',
  'Helvetica Neue': '无衬线',
  Georgia: '衬线',
  'Times New Roman': '衬线',
  Cambria: '衬线',
  'Palatino Linotype': '衬线',
  Garamond: '衬线',
};

let cache: FontOption[] | null = null;

/** 探测本机可用的字体，结果缓存一次；字体安装变化后需要重开应用才刷新。 */
export function availableFonts(): FontOption[] {
  if (cache) return cache;
  const seen = new Set<string>();
  const list: FontOption[] = [];
  for (const family of CANDIDATES) {
    if (seen.has(family)) continue;
    seen.add(family);
    if (!isFontAvailable(family)) continue;
    list.push({ family, note: NOTES[family] });
  }
  cache = list;
  return list;
}

/** 测试用：清掉探测缓存。 */
export function resetFontCache(): void {
  cache = null;
  localCache = null;
}

/** 本机字体清单，首次调用才向 Chromium 要；拿不到就静默退回候选表。 */
let localCache: string[] | null = null;

export async function localFontFamilies(): Promise<string[]> {
  if (localCache) return localCache;
  const query = (globalThis as { queryLocalFonts?: () => Promise<Array<{ family?: string }>> }).queryLocalFonts;
  if (typeof query !== 'function') {
    localCache = [];
    return localCache;
  }
  try {
    const fonts = await query();
    const seen = new Set<string>();
    for (const font of fonts) {
      const family = font.family?.trim();
      if (family) seen.add(family);
    }
    localCache = [...seen].sort((a, b) => a.localeCompare(b));
  } catch {
    localCache = [];
  }
  return localCache;
}

/** 把本机字体并入候选表；已存在的保留原有中文注释。 */
export function mergeLocalFonts(local: string[]): FontOption[] {
  const list = [...availableFonts()];
  const seen = new Set(list.map((item) => item.family.toLowerCase()));
  for (const family of local) {
    const key = family.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    list.push({ family, note: '本机' });
  }
  return list.sort((a, b) => a.family.localeCompare(b.family));
}

/**
 * 搜索过滤：先精确前缀，再子串，最后按名字长度短的优先。
 * 匹配忽略大小写与空格，中文名与英文名都能搜到。
 */
export function filterFonts(options: FontOption[], query: string): FontOption[] {
  const keyword = query.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!keyword) return options;
  const scored: Array<{ option: FontOption; score: number }> = [];
  for (const option of options) {
    const family = option.family.toLowerCase();
    const note = (option.note ?? '').toLowerCase();
    let score = -1;
    if (family === keyword || note === keyword) score = 0;
    else if (family.startsWith(keyword) || note.startsWith(keyword)) score = 1;
    else if (family.includes(keyword) || note.includes(keyword)) score = 2;
    if (score >= 0) scored.push({ option, score });
  }
  return scored
    .sort((a, b) => a.score - b.score || a.option.family.length - b.option.family.length || a.option.family.localeCompare(b.option.family))
    .map((entry) => entry.option);
}

/** 字体名去掉回退链与引号，只留第一段，用于显示与再次挑选。 */
export function primaryFamily(family: string | undefined): string {
  const first = (family ?? '').split(',')[0]?.trim() ?? '';
  return first.replace(/^["']|["']$/g, '');
}

/** 字重档位：图层面板直接给名字，比记 100–900 好认。 */
export const FONT_WEIGHTS: Array<{ value: number; label: string }> = [
  { value: 100, label: 'Thin' },
  { value: 200, label: 'ExtraLight' },
  { value: 300, label: 'Light' },
  { value: 400, label: 'Regular' },
  { value: 500, label: 'Medium' },
  { value: 600, label: 'SemiBold' },
  { value: 700, label: 'Bold' },
  { value: 800, label: 'ExtraBold' },
  { value: 900, label: 'Black' },
];

/** 把任意数值归到最近的档位，避免下拉出现空白项。 */
export function nearestWeight(value: number | undefined): number {
  const raw = Number.isFinite(value) ? (value as number) : 400;
  let best = FONT_WEIGHTS[0].value;
  let distance = Infinity;
  for (const item of FONT_WEIGHTS) {
    const diff = Math.abs(item.value - raw);
    if (diff < distance) {
      distance = diff;
      best = item.value;
    }
  }
  return best;
}

/** 当前字体族本机是否真的装了；没装要明说，不能让人以为换了字体。 */
export function isFamilyMissing(family: string | undefined): boolean {
  const name = primaryFamily(family);
  if (!name) return false;
  return !isFontAvailable(name);
}

const RECENT_KEY = 'groma.fonts.recent';
const RECENT_MAX = 6;

/** 最近用过的字体排到最前；比较时忽略大小写，避免同名字体重复出现。 */
export function orderByRecent<T extends { family: string }>(items: T[], recent: string[]): T[] {
  if (recent.length === 0) return items;
  const rank = new Map<string, number>();
  recent.forEach((name, index) => {
    const key = name.toLowerCase();
    if (!rank.has(key)) rank.set(key, index);
  });
  return items
    .map((item, index) => ({ item, index, rank: rank.get(item.family.toLowerCase()) ?? Number.MAX_SAFE_INTEGER }))
    .sort((a, b) => (a.rank === b.rank ? a.index - b.index : a.rank - b.rank))
    .map((entry) => entry.item);
}

/** 把字体推到最近列表最前并去重。 */
export function pushRecent(recent: string[], family: string): string[] {
  const name = primaryFamily(family);
  if (!name) return recent;
  const rest = recent.filter((item) => item.toLowerCase() !== name.toLowerCase());
  return [name, ...rest].slice(0, RECENT_MAX);
}

export function readRecentFonts(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).slice(0, RECENT_MAX);
  } catch {
    return [];
  }
}

export function rememberRecentFont(family: string): string[] {
  const next = pushRecent(readRecentFonts(), family);
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* 存储被禁用时只是没有最近记录，不影响换字体 */
  }
  return next;
}

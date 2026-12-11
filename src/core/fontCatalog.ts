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

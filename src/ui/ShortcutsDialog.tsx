import { useMemo, useState } from 'react';
import { FloatingWindow } from './FloatingWindow';

interface Shortcut {
  keys: string[];
  label: string;
}

interface Group {
  title: string;
  items: Shortcut[];
}

/**
 * 快捷键一览：只列真正接在 keydown 上的组合，改快捷键时同步这里。
 * 来源：EditorShell 全局监听、CanvasView 画布监听、RightPanel 检查器监听。
 */
export const SHORTCUT_GROUPS: Group[] = [
  {
    title: '工具',
    items: [
      { keys: ['V'], label: '移动' },
      { keys: ['F'], label: '画板' },
      { keys: ['S'], label: '区块' },
      { keys: ['R'], label: '矩形' },
      { keys: ['O'], label: '椭圆' },
      { keys: ['L'], label: '直线' },
      { keys: ['A'], label: '箭头' },
      { keys: ['G'], label: '多边形' },
      { keys: ['Y'], label: '星形' },
      { keys: ['P'], label: '钢笔' },
      { keys: ['Shift', 'P'], label: '铅笔' },
      { keys: ['T'], label: '文本' },
      { keys: ['K'], label: '缩放' },
      { keys: ['H'], label: '抓手' },
      { keys: ['I'], label: '吸管' },
      { keys: ['Shift', 'K'], label: '切片' },
    ],
  },
  {
    title: '选择与图层',
    items: [
      { keys: ['Enter'], label: '进入子层 / 编辑文字' },
      { keys: ['Shift', 'Enter'], label: '选父层' },
      { keys: ['Tab'], label: '下一个同级图层' },
      { keys: ['Shift', 'Tab'], label: '上一个同级图层' },
      { keys: ['Ctrl', 'A'], label: '全选' },
      { keys: ['Ctrl', 'Alt', 'A'], label: '选择同类型图层' },
      { keys: ['Ctrl', 'Shift', 'A'], label: '反选' },
      { keys: ['Esc'], label: '取消选择 / 退出工具' },
      { keys: ['M'], label: '切换点击追加选择' },
      { keys: [']'], label: '上移一层' },
      { keys: ['['], label: '下移一层' },
      { keys: ['Ctrl', ']'], label: '置于顶层' },
      { keys: ['Ctrl', '['], label: '置于底层' },
    ],
  },
  {
    title: '编辑',
    items: [
      { keys: ['Ctrl', 'Z'], label: '撤销' },
      { keys: ['Ctrl', 'Shift', 'Z'], label: '重做' },
      { keys: ['Ctrl', 'C'], label: '复制' },
      { keys: ['Ctrl', 'X'], label: '剪切' },
      { keys: ['Ctrl', 'V'], label: '粘贴' },
      { keys: ['Ctrl', 'Shift', 'V'], label: '粘贴到原位' },
      { keys: ['Ctrl', 'Shift', 'R'], label: '粘贴并替换' },
      { keys: ['Ctrl', 'D'], label: '创建副本' },
      { keys: ['Ctrl', 'R'], label: '重命名图层' },
      { keys: ['Ctrl', 'G'], label: '编组' },
      { keys: ['Ctrl', 'Shift', 'G'], label: '取消编组' },
      { keys: ['Ctrl', 'Alt', 'K'], label: '创建组件' },
      { keys: ['Ctrl', 'Alt', 'C'], label: '复制图层属性' },
      { keys: ['Ctrl', 'Alt', 'V'], label: '粘贴图层属性' },
      { keys: ['Del'], label: '删除' },
      { keys: ['Ctrl', 'Shift', 'O'], label: '描边转轮廓' },
      { keys: ['Esc'], label: '拖动中放弃本次修改' },
    ],
  },
  {
    title: '排列与变换',
    items: [
      { keys: ['↑', '↓', '←', '→'], label: '微调位置（Shift 加大步长）' },
      { keys: ['Shift', 'R'], label: '逆时针旋转 90°' },
      { keys: ['Shift', 'Alt', 'R'], label: '顺时针旋转 90°' },
      { keys: ['Shift', 'H'], label: '水平翻转' },
      { keys: ['Shift', 'V'], label: '垂直翻转' },
      { keys: ['Shift', 'A'], label: '添加自动布局' },
      { keys: ['Shift', 'Alt', 'A'], label: '移除自动布局' },
      { keys: ['Shift', 'G'], label: '显示 / 隐藏布局网格' },
      { keys: ['0'], label: '不透明度 100%（1–9 为 10%–90%，连按两位精确取值）' },
    ],
  },
  {
    title: '视图',
    items: [
      { keys: ['Ctrl', '+'], label: '放大' },
      { keys: ['Ctrl', '-'], label: '缩小' },
      { keys: ['Ctrl', '0'], label: '100%' },
      { keys: ['Shift', '1'], label: '适应全部画板' },
      { keys: ['Shift', '2'], label: '适应选区' },
      { keys: ['Ctrl', 'Shift', '\\'], label: '轮廓视图' },
      { keys: ['空格'], label: '临时抓手平移' },
      { keys: ['Alt'], label: '悬停测量距离' },
    ],
  },
  {
    title: '检查器与面板',
    items: [
      { keys: ['Alt', '1…6'], label: '切换检查器页签' },
      { keys: ['Ctrl', 'Tab'], label: '下一个页签' },
      { keys: ['Ctrl', 'Shift', 'Tab'], label: '上一个页签' },
      { keys: ['Esc'], label: '页签聚焦时回到画布' },
      { keys: ['Ctrl', '\\'], label: '隐藏 / 显示左右面板' },
      { keys: ['Ctrl', '/'], label: '快速操作面板' },
    ],
  },
  {
    title: '文件与其他',
    items: [
      { keys: ['Ctrl', 'S'], label: '保存' },
      { keys: ['Ctrl', 'Shift', 'F'], label: '查找替换' },
      { keys: ['Ctrl', 'Alt', 'M'], label: '评论模式' },
      { keys: ['Ctrl', 'Alt', '↵'], label: '从当前页开始演示' },
      { keys: ['Shift', '空格'], label: '预览' },
      { keys: ['?'], label: '打开这份快捷键表' },
    ],
  },
];

interface Props {
  onClose: () => void;
}

/** 同一组合键出现在两个不同命令上就是冲突；Esc 属于上下文键，允许重复。 */
export function findShortcutConflicts(groups: Group[] = SHORTCUT_GROUPS): Array<{ key: string; labels: string[] }> {
  const map = new Map<string, string[]>();
  for (const group of groups) {
    for (const item of group.items) {
      const key = item.keys.join('+');
      if (key === 'Esc') continue;
      map.set(key, [...(map.get(key) ?? []), item.label]);
    }
  }
  return [...map.entries()]
    .filter(([, labels]) => labels.length > 1)
    .map(([key, labels]) => ({ key, labels }));
}

export function ShortcutsDialog({ onClose }: Props) {
  const [query, setQuery] = useState('');
  const conflicts = useMemo(() => findShortcutConflicts(), []);

  const filteredGroups = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return SHORTCUT_GROUPS;
    return SHORTCUT_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        `${item.label} ${item.keys.join(' ')}`.toLowerCase().includes(needle),
      ),
    })).filter((group) => group.items.length > 0);
  }, [query]);

  return (
    <FloatingWindow
      storageKey="groma.window.shortcuts"
      title="快捷键"
      subtitle="键盘上的全部操作 · 按 ? 随时打开"
      onClose={onClose}
      defaultSize={{ w: 640, h: 520 }}
      minSize={{ w: 460, h: 360 }}
      cascade={8}
    >
      <div className="shortcuts-body">
        <input
          className="shortcuts-search"
          type="search"
          value={query}
          autoFocus
          placeholder="搜索命令，例如 编组、旋转、页签"
          aria-label="搜索快捷键"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') onClose();
          }}
        />
        <div className="shortcuts-scroll">
          {conflicts.length > 0 && (
            <p className="shortcuts-empty" role="alert">
              快捷键冲突：{conflicts.map((item) => `${item.key}（${item.labels.join(' / ')}）`).join('；')}
            </p>
          )}
          {filteredGroups.length === 0 ? (
            <p className="shortcuts-empty">没有匹配的命令。换个词，或清空搜索看全部。</p>
          ) : (
            filteredGroups.map((group) => (
              <section className="shortcuts-group" key={group.title}>
                <h3>{group.title}</h3>
                <ul>
                  {group.items.map((item) => (
                    <li key={`${group.title}-${item.label}`}>
                      <span className="shortcuts-label">{item.label}</span>
                      <span className="shortcuts-keys">
                        {item.keys.map((key, index) => (
                          <kbd key={`${key}-${index}`}>{key}</kbd>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
        <p className="shortcuts-foot">
          面板宽度可直接拖动左右分隔条，双击复位；检查器里的数字框单击输入、按住左右拖动改值，Shift ×10、Alt ×0.1。
        </p>
      </div>
    </FloatingWindow>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { editor, useEditor } from '../state/editor';
import { IconSearch } from './icons';
import { copySelectionCss, copySelectionCssTree, copySelectionPng, copySelectionReact, copySelectionSwiftUi, copySelectionCompose, copySelectionSvg } from './copyExport';
import { copyText } from './clipboard';
import { orphanAssetIds } from '../core/assets';
import { strokeOutlineSupport } from '../core/strokeOutline';
import { exportAssets } from '../io/project';

interface ActionItem {
  id: string;
  label: string;
  hint?: string;
  shortcut?: string;
  run: () => void;
  enabled?: boolean;
  disabledReason?: string;
}

export function QuickActions({ onClose, selectedIds }: { onClose: () => void; selectedIds: string[] }) {
  const s = useEditor();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const selected = selectedIds.length;
  const selectedText = selectedIds.some((id) => s.doc.nodes[id]?.type === 'text');
  const singleContainer = selected === 1 && (s.doc.nodes[selectedIds[0]]?.children.length ?? 0) > 0;
  const outlineNode = selected === 1 ? s.doc.nodes[selectedIds[0]] : undefined;
  const outlineSupport = outlineNode
    ? strokeOutlineSupport(outlineNode)
    : { ok: false, reason: '先选中一个图层' };
  const orphanAssets = useMemo(() => orphanAssetIds(s.doc), [s.doc]);
  const assetCount = Object.keys(s.doc.assets ?? {}).length;
  const pageGuides = s.doc.pages.find((page) => page.id === s.pageId)?.guides?.length ?? 0;

  const actions = useMemo<ActionItem[]>(() => [
    {
      id: 'paste-in-place',
      label: '粘贴到原位',
      hint: '保持复制时的坐标，不产生偏移',
      shortcut: 'Ctrl+Shift+V',
      run: () => editor.pasteClipboard(true),
    },
    {
      id: 'copy-style',
      label: '复制图层属性',
      hint: '复制填充、描边、效果、圆角与透明度，再选中其它图层粘贴',
      shortcut: 'Ctrl+Alt+C',
      enabled: selected > 0,
      disabledReason: '先选择一个图层',
      run: () => {
        const ok = editor.copyStyle();
        window.dispatchEvent(new CustomEvent('groma:toast', {
          detail: ok ? '已复制图层属性' : '这个图层没有可复制的属性',
        }));
      },
    },
    {
      id: 'paste-style',
      label: '粘贴图层属性',
      hint: '把刚复制的填充、描边、效果、圆角与透明度贴到选中图层',
      shortcut: 'Ctrl+Alt+V',
      enabled: selected > 0,
      disabledReason: '先选择要粘贴到的图层',
      run: () => {
        const ok = editor.pasteStyle();
        window.dispatchEvent(new CustomEvent('groma:toast', {
          detail: ok ? '已粘贴图层属性' : '剪贴板里还没有图层属性',
        }));
      },
    },
    {
      id: 'clear-guides',
      label: pageGuides ? `清空本页参考线（${pageGuides}）` : '清空本页参考线',
      hint: '删除当前页所有手动参考线，可整步撤销',
      enabled: pageGuides > 0,
      disabledReason: '本页没有手动参考线',
      run: () => {
        const ok = editor.clearGuides();
        window.dispatchEvent(new CustomEvent('groma:toast', {
          detail: ok ? `已清空 ${pageGuides} 条参考线` : '本页没有手动参考线',
        }));
      },
    },
    {
      id: 'rotate-cw',
      label: '顺时针旋转 90°',
      hint: '绕图层中心旋转',
      shortcut: 'Shift+R',
      enabled: selected > 0,
      disabledReason: '先选择一个图层',
      run: () => editor.rotateSelected(-90),
    },
    {
      id: 'rotate-ccw',
      label: '逆时针旋转 90°',
      hint: '绕图层中心旋转',
      shortcut: 'Alt+Shift+R',
      enabled: selected > 0,
      disabledReason: '先选择一个图层',
      run: () => editor.rotateSelected(90),
    },
    {
      id: 'opacity-50',
      label: '不透明度设为 50%',
      hint: '数字键 1–9 / 0 可直接设置整层不透明度',
      shortcut: '5',
      enabled: selected > 0,
      disabledReason: '先选择一个图层',
      run: () => editor.setSelectedOpacity(50),
    },
    {
      id: 'hide-others',
      label: '隐藏其他图层',
      hint: '保留当前层，隐藏同父级其余图层',
      run: () => {
        if (selectedIds.length === 1) editor.hideOtherSiblings(selectedIds[0]);
      },
      enabled: selected === 1,
      disabledReason: '只选中一个图层时可用',
    },
    {
      id: 'show-all',
      label: '显示本页全部图层',
      hint: '把所有隐藏图层恢复显示，整批一条撤销',
      run: () => editor.showAllLayers(),
    },
    {
      id: 'export-assets',
      label: '导出全部图片资产',
      hint: '把 assets 目录里的原图（含未引用文件）复制到工程 exports/assets，文件名保持可读',
      enabled: assetCount > 0,
      disabledReason: '工程里还没有图片资产',
      run: () => {
        if (!s.projectId) {
          window.dispatchEvent(new CustomEvent('groma:toast', { detail: '先保存工程再导出资产' }));
          return;
        }
        exportAssets(s.projectId).then(
          (result) => window.dispatchEvent(new CustomEvent('groma:toast', {
            detail: result.count > 0 ? `已导出 ${result.count} 个图片资产到 exports/assets` : '没有可导出的图片资产',
          })),
          (error: unknown) => window.dispatchEvent(new CustomEvent('groma:toast', {
            detail: `导出资产失败：${error instanceof Error ? error.message : String(error)}`,
          })),
        );
      },
    },
    {
      id: 'purge-unused-assets',
      label: orphanAssets.length ? `清理未使用图片资产（${orphanAssets.length}）` : '清理未使用图片资产',
      hint: '删除没有被图片节点或图片填充引用的 assets，可整步撤销',
      enabled: orphanAssets.length > 0,
      disabledReason: '没有未使用的图片资产',
      run: () => {
        const count = editor.purgeUnusedAssets();
        window.dispatchEvent(new CustomEvent('groma:toast', {
          detail: count > 0 ? `已清理 ${count} 个未使用图片资产` : '没有未使用的图片资产',
        }));
      },
    },
    {
      id: 'unlock-all',
      label: '解锁本页全部图层',
      hint: '解除本页所有图层锁定，整批一条撤销',
      run: () => editor.unlockAllLayers(),
    },
    {
      id: 'lock-others',
      label: '锁定其他图层',
      hint: '锁定同父级其余图层，防止误移动',
      run: () => {
        if (selectedIds.length === 1) editor.lockOtherSiblings(selectedIds[0]);
      },
      enabled: selected === 1,
      disabledReason: '只选中一个图层时可用',
    },
    {
      id: 'paste-replace',
      label: '粘贴并替换',
      hint: '用复制的内容替换所选对象，保留原位置与约束',
      shortcut: 'Ctrl+Shift+R',
      run: () => editor.pasteToReplace(),
      enabled: selected > 0,
      disabledReason: '先复制一个对象，再选择要替换的图层',
    },
    {
      id: 'outline-stroke',
      label: '描边转轮廓',
      hint: '把居中实线/虚线描边变成可编辑的填充路径',
      shortcut: 'Ctrl+Shift+O',
      run: () => {
        if (editor.outlineStroke() === 0) {
          window.dispatchEvent(new CustomEvent('groma:toast', { detail: outlineSupport.reason ?? '没有可转轮廓的描边' }));
        }
      },
      enabled: outlineSupport.ok,
      disabledReason: outlineSupport.reason ?? '选一个带居中描边的图层',
    },
    {
      id: 'same-fill',
      label: '选择所有相同填充',
      hint: '在当前页按填充完全匹配批量选中',
      run: () => editor.selectAllWithSameFill(),
      enabled: selected > 0,
      disabledReason: '先选择一个有填充的图层',
    },
    {
      id: 'same-stroke',
      label: '选择所有相同描边',
      hint: '在当前页按描边栈完全匹配批量选中',
      run: () => editor.selectAllWithSameStroke(),
      enabled: selected > 0,
      disabledReason: '先选择一个有描边的图层',
    },
    {
      id: 'same-effect',
      label: '选择所有相同效果',
      hint: '在当前页按阴影 / 模糊效果完全匹配',
      run: () => editor.selectAllWithSameEffect(),
      enabled: selected > 0,
      disabledReason: '先选择一个有效果的图层',
    },
    {
      id: 'same-font',
      label: '选择所有相同字体',
      hint: '按字族、字重、斜体匹配当前页文本',
      run: () => editor.selectAllWithSameFont(),
      enabled: selected > 0,
      disabledReason: '先选择一个文本图层',
    },
    {
      id: 'matching-layers',
      label: '选择匹配图层',
      hint: '按同名同类型批量选中，适合统一改尺寸',
      run: () => editor.selectMatchingLayers(),
      enabled: selected > 0,
      disabledReason: '先选择一个图层',
    },
    {
      id: 'select-inverse',
      label: '反选图层',
      hint: '选中当前页上所有未选中的顶层图层',
      shortcut: 'Ctrl+Shift+A',
      run: () => editor.selectInverse(),
    },
    {
      id: 'select-siblings',
      label: '选择所有兄弟层',
      hint: '选中与当前层同父级的全部图层',
      run: () => editor.selectAllSiblings(),
      enabled: selected > 0,
      disabledReason: '先选择一个图层',
    },
    {
      id: 'select-parent',
      label: '选择父级图层',
      hint: '从当前层跳到它所在的画板或分组',
      shortcut: 'Shift+Enter',
      run: () => editor.selectParentLayer(),
      enabled: selected > 0,
      disabledReason: '先选择一个图层',
    },
    {
      id: 'select-next-sibling',
      label: '选择下一个兄弟层',
      hint: '按图层树显示顺序往下切换，末尾会循环',
      shortcut: 'Tab',
      run: () => editor.selectSibling('next'),
      enabled: selected === 1,
      disabledReason: '只选中一个图层时可用',
    },
    {
      id: 'select-previous-sibling',
      label: '选择上一个兄弟层',
      hint: '按图层树显示顺序往上切换，开头会循环',
      shortcut: 'Shift+Tab',
      run: () => editor.selectSibling('previous'),
      enabled: selected === 1,
      disabledReason: '只选中一个图层时可用',
    },
    {
      id: 'reverse-order',
      label: '反转图层顺序',
      hint: '同级多选时反转它们的上下堆叠顺序，坐标不变',
      run: () => editor.reverseSelectedOrder(),
      enabled: selected > 1,
      disabledReason: '至少选择两个同级图层',
    },
    {
      id: 'pixel-grid',
      label: '对齐到像素网格',
      hint: '把所选图层的 X / Y / W / H 取整',
      shortcut: 'Ctrl+Shift+\'',
      run: () => editor.alignSelectionToPixelGrid(),
      enabled: selected > 0,
      disabledReason: '先选择图层',
    },
    {
      id: 'tidy',
      label: '整理所选图层',
      hint: '按主方向排成一行或一列，沿用最常见间距',
      run: () => editor.tidySelected(),
      enabled: selected > 1,
      disabledReason: '至少选择两个同父级图层',
    },
    {
      id: 'select-children',
      label: '选择容器内所有子层',
      hint: '选中当前画板 / 分组的全部直接子层',
      run: () => editor.selectChildrenOfSelection(),
      enabled: singleContainer,
      disabledReason: '只选中一个容器时可用',
    },
    {
      id: 'select-all',
      label: '选择全部图层',
      shortcut: 'Ctrl+A',
      run: () => editor.selectAll(),
    },
    {
      id: 'group',
      label: '成组',
      shortcut: 'Ctrl+G',
      enabled: selected > 1,
      disabledReason: '至少选择两个图层',
      run: () => editor.groupSelected(),
    },
    {
      id: 'ungroup',
      label: '取消编组',
      shortcut: 'Ctrl+Shift+G',
      enabled: selected === 1 && ['group', 'boolean'].includes(s.doc.nodes[selectedIds[0]]?.type ?? ''),
      disabledReason: '只选中一个分组时可用',
      run: () => editor.ungroupSelected(),
    },
    {
      id: 'fit-all',
      label: '适应画布',
      shortcut: 'Shift+1',
      run: () => editor.fitAll(),
    },
    {
      id: 'fit-selection',
      label: '缩放到所选图层',
      shortcut: 'Shift+2',
      enabled: selected > 0,
      disabledReason: '先选择图层',
      run: () => editor.fitSelection(),
    },
    {
      id: 'find-replace',
      label: '查找与替换文本…',
      hint: '在当前页或选中范围内按文字查找，可逐处或全部替换',
      shortcut: 'Ctrl+Shift+F',
      run: () => window.dispatchEvent(new CustomEvent('groma:find-replace')),
    },
    {
      id: 'select-same-label-color',
      label: '选中所有相同颜色标签',
      hint: '把同页里打了相同图层颜色标签的图层一起选中',
      enabled: selected === 1 && Boolean(s.doc.nodes[selectedIds[0]]?.labelColor),
      disabledReason: '先给图层设置颜色标签，再选中它',
      run: () => editor.selectAllWithSameLabelColor(),
    },
    {
      id: 'select-same-text',
      label: '选中所有相同文本',
      hint: '与当前文本图层文字完全一致的图层一起选中',
      enabled: selected === 1 && s.doc.nodes[selectedIds[0]]?.type === 'text',
      disabledReason: '只选中一个文本图层时可用',
      run: () => editor.selectAllWithSameText(),
    },
    {
      id: 'select-all-instances',
      label: '选中所有实例',
      hint: '按主组件收集同页的全部实例',
      enabled: selected === 1 && Boolean(s.doc.nodes[selectedIds[0]]?.isComponent || s.doc.nodes[selectedIds[0]]?.componentOf),
      disabledReason: '只选中一个组件或实例时可用',
      run: () => editor.selectAllInstances(),
    },
    {
      id: 'reset-all-overrides',
      label: '重置全部实例覆盖',
      hint: '清掉选中实例上所有被改过的属性，回到主组件样式',
      enabled: selectedIds.some((id) => Object.keys(s.doc.nodes[id]?.instanceOverrides ?? {}).length > 0),
      disabledReason: '选中的实例没有被覆盖的属性',
      run: () => editor.resetAllOverrides(),
    },
    {
      id: 'copy-text-content',
      label: '复制文本内容',
      hint: '把选中文本图层的内容按图层顺序拼成纯文本放进剪贴板',
      enabled: selectedText,
      disabledReason: '先选中文本图层',
      run: () => { const text = editor.selectedTextContent(); if (text) void copyText(text); },
    },
    {
      id: 'copy-as-svg',
      label: '复制为 SVG',
      hint: '把选中图层渲染成矢量 SVG 文本放进剪贴板',
      enabled: selected === 1,
      disabledReason: '只选中一个图层时可用',
      run: () => { void copySelectionSvg(); },
    },
    {
      id: 'copy-as-png',
      label: '复制为 PNG 2x',
      hint: '把选中图层渲染成两倍图放进剪贴板，可直接贴到其他软件',
      enabled: selected === 1,
      disabledReason: '只选中一个图层时可用',
      run: () => { void copySelectionPng(); },
    },
    {
      id: 'copy-as-css',
      label: '复制为 CSS',
      hint: '把选中图层的圆角、描边、阴影、字体等导出成 CSS 规则（多选就是多条）',
      enabled: selected >= 1,
      disabledReason: '先选中图层',
      run: () => { void copySelectionCss(); },
    },
    {
      id: 'copy-as-css-tree',
      label: '复制子树 CSS',
      hint: '选中画板或容器，把它的整棵子树样式按父链选择器导出',
      enabled: selected === 1 && singleContainer,
      disabledReason: '只选中一个画板或容器时可用',
      run: () => { void copySelectionCssTree(); },
    },
    {
      id: 'copy-as-react',
      label: '复制为 React',
      hint: '把选中画板导成函数组件，每层用内联 style，直接粘进项目',
      enabled: selected === 1,
      disabledReason: '只选中一个画板或图层时可用',
      run: () => { void copySelectionReact(); },
    },
    {
      id: 'copy-as-swiftui',
      label: '复制为 SwiftUI',
      hint: '生成 SwiftUI 视图代码，ZStack 叠加、offset 保留层级位置',
      enabled: selected === 1,
      disabledReason: '只选中一个画板或图层时可用',
      run: () => { void copySelectionSwiftUi(); },
    },
    {
      id: 'copy-as-compose',
      label: '复制为 Compose',
      hint: '生成 Jetpack Compose 代码，Box + Modifier.offset 保留位置',
      enabled: selected === 1,
      disabledReason: '只选中一个画板或图层时可用',
      run: () => { void copySelectionCompose(); },
    },
    {
      id: 'batch-rename',
      label: '批量重命名…',
      hint: '模板或用查找替换一次改多个图层名，# 会递增',
      enabled: selected >= 1,
      disabledReason: '先选中图层',
      run: () => window.dispatchEvent(new CustomEvent('groma:batch-rename')),
    },
  ], [selected, singleContainer, s.doc, s.projectId, selectedIds, orphanAssets, assetCount, pageGuides]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return actions;
    return actions.filter((item) => `${item.label} ${item.hint ?? ''} ${item.shortcut ?? ''}`.toLowerCase().includes(term));
  }, [actions, query]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const row = listRef.current?.querySelector<HTMLElement>(`[data-action-index="${active}"]`);
    row?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const run = (item: ActionItem | undefined) => {
    if (!item || item.enabled === false) return;
    onClose();
    window.setTimeout(() => item.run(), 0);
  };

  return (
    <div className="quick-actions-shade" onMouseDown={onClose}>
      <div
        className="quick-actions"
        role="dialog"
        aria-label="快速操作"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="quick-actions-search">
          <IconSearch size={15} />
          <input
            ref={inputRef}
            value={query}
            spellCheck={false}
            placeholder="搜索操作，例如：旋转、整理、相同填充"
            aria-label="搜索操作"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((value) => (filtered.length === 0 ? 0 : (value + 1) % filtered.length));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((value) => (filtered.length === 0 ? 0 : (value - 1 + filtered.length) % filtered.length));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                run(filtered[active]);
              }
            }}
          />
          <span className="quick-actions-count">{filtered.length} 项</span>
        </div>

        <div className="quick-actions-list" ref={listRef} role="listbox" aria-label="操作列表">
          {filtered.length === 0 ? (
            <div className="quick-actions-empty">没有匹配的操作</div>
          ) : filtered.map((item, index) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={index === active}
              data-action-index={index}
              data-action-id={item.id}
              className={`quick-action${index === active ? ' is-active' : ''}${item.enabled === false ? ' is-disabled' : ''}`}
              disabled={item.enabled === false}
              title={item.enabled === false ? item.disabledReason : item.hint}
              onMouseEnter={() => setActive(index)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => run(item)}
            >
              <span className="quick-action-text">
                <span className="quick-action-label">{item.label}</span>
                <span className="quick-action-hint">
                  {item.enabled === false ? item.disabledReason : item.hint ?? ''}
                </span>
              </span>
              {item.shortcut && <span className="quick-action-key">{item.shortcut}</span>}
            </button>
          ))}
        </div>

        <div className="quick-actions-foot">
          <span><b>↑↓</b> 选择</span>
          <span><b>Enter</b> 执行</span>
          <span><b>Esc</b> 关闭</span>
          <span className="quick-actions-brand">Figma 式快速操作</span>
        </div>
      </div>
    </div>
  );
}

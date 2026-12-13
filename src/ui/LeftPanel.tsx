import { memo, useCallback, useEffect, useMemo, useRef, useState, type DragEvent as ReactDragEvent, type MouseEvent as ReactMouseEvent } from 'react';
import { editor, useEditor } from '../state/editor';
import { childrenOf, countArtboards, visibleLayerRows } from '../core/doc';
import { searchPageNodes, type NodeSearchHit } from '../core/search';
import { collectTextReplacements } from '../core/textReplace';
import { libraryComponents } from '../core/variants';
import { externalComponents, type ExternalComponent } from '../core/library';
import { publishCandidates, publishedComponents, sourceUpdateCandidates } from '../core/libraryBatch';
import { externalStyles, type ExternalStyle } from '../core/styleLibrary';
import { STYLE_KIND_LABEL } from '../core/styles';
import { listPageTemplates, savePageTemplate, removePageTemplate, type PageTemplate } from '../core/pageTemplates';
import { listProjects, loadProject } from '../io/project';
import type { GromaDoc, NodeType, Page, SceneNode } from '../core/types';
import { PageThumbnail } from './PageThumbnail';import { copySelectionCss, copySelectionCssTree, copySelectionPng, copySelectionReact, copySelectionSwiftUi, copySelectionCompose, copySelectionSvg } from './copyExport';
import {
  IconChevronLeft,
  IconChevronRight,
  IconComponent,
  IconBoolean,
  IconEllipse,
  IconEye,
  IconEyeOff,
  IconFrame,
  IconGroup,
  IconImage,
  IconLock,
  IconMore,
  IconPage,
  IconPath,
  IconPen,
  IconPlus,
  IconRect,
  IconSearch,
  IconSection,
  IconSlice,
  IconText,
  IconUnlock,
} from './icons';

const FRAME_STATUS_LABEL: Record<NonNullable<SceneNode['frameStatus']>, string> = {
  ready: '待开发',
  progress: '进行中',
  review: '待评审',
  blocked: '已阻塞',
};

function NodeIcon({ node, type }: { node?: SceneNode; type?: NodeType }) {
  const kind = node?.type ?? type;
  if (kind === 'frame') return <IconFrame size={14} />;
  if (kind === 'section') return <IconSection size={14} />;
  if (kind === 'rect') return <IconRect size={14} />;
  if (kind === 'ellipse') return <IconEllipse size={14} />;
  if (kind === 'text') return <IconText size={14} />;
  if (kind === 'path') return (node?.pathAnchors?.length ?? 0) > 0 ? <IconPen size={14} /> : <IconPath size={14} />;
  if (kind === 'image') return <IconImage size={14} />;
  if (kind === 'group') return <IconGroup size={14} />;
  if (kind === 'boolean') return <IconBoolean op={node?.booleanOp ?? 'union'} size={14} />;
  if (kind === 'slice') return <IconSlice size={14} />;
  return <IconPage size={14} />;
}

const LayerName = memo(function LayerName({ node }: { node: SceneNode }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(node.name);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) setDraft(node.name);
  }, [node.name, editing]);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const commit = () => {
    const name = draft.trim();
    if (name && name !== node.name) editor.renameNode(node.id, name);
    setEditing(false);
  };

  if (editing) {
    return (
      <input
        ref={inputRef}
        className="layer-name-input"
        value={draft}
        spellCheck={false}
        aria-label="图层名称"
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') {
            e.preventDefault();
            commit();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            setDraft(node.name);
            setEditing(false);
          }
        }}
      />
    );
  }
  return (
    <span
      className="layer-name"
      title={`${node.name}（双击改名）`}
      onDoubleClick={(e) => {
        e.stopPropagation();
        setDraft(node.name);
        setEditing(true);
      }}
    >
      {node.name}
    </span>
  );
});

const LayerNode = memo(function LayerNode({
  node,
  depth,
  doc,
  selectedIds,
  dimmed,
  expanded,
  clickAdditive,
  onToggle,
  onMenu,
  onSelect,
  rowOnly = false,
}: {
  node: SceneNode;
  depth: number;
  doc: GromaDoc;
  selectedIds: Set<string>;
  dimmed: boolean;
  expanded: Set<string>;
  clickAdditive: boolean;
  onToggle: (id: string) => void;
  onMenu: (e: ReactMouseEvent<HTMLDivElement>, node: SceneNode) => void;
  onSelect: (node: SceneNode, e: ReactMouseEvent<HTMLDivElement>) => void;
  /** 虚拟滚动下只渲染这一行，子层由扁平列表负责。 */
  rowOnly?: boolean;
}) {
  const children = [...childrenOf(doc, node.id)].reverse();
  const dim = dimmed || !node.visible;
  const open = expanded.has(node.id);
  const selected = selectedIds.has(node.id);

  return (
    <>
      <div
        className={`layer-row${selected ? ' is-selected' : ''}${dim ? ' is-hidden' : ''}`}
        data-node-id={node.id}
        draggable={!node.locked}
        style={{ paddingLeft: 6 + depth * 14 }}
        onClick={(e) => onSelect(node, e)}
        onContextMenu={(e) => onMenu(e, node)}
        role="button"
        tabIndex={0}
        aria-pressed={selected}
        aria-expanded={children.length > 0 ? open : undefined}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            editor.select(node.id);
          }
        }}
      >
        <button
          className={`layer-caret${children.length === 0 ? ' is-empty' : ''}${open ? ' is-open' : ''}`}
          title={children.length === 0 ? '' : open ? '折叠图层' : '展开图层'}
          aria-label={children.length === 0 ? '' : open ? '折叠图层' : '展开图层'}
          aria-hidden={children.length === 0 ? true : undefined}
          tabIndex={children.length === 0 ? -1 : 0}
          onClick={(e) => {
            e.stopPropagation();
            if (children.length > 0) onToggle(node.id);
          }}
        >
          {children.length > 0 && <IconChevronRight size={11} />}
        </button>
        {node.labelColor && (
          <span className="layer-color-dot" style={{ background: node.labelColor }} title="图层颜色标签" aria-hidden="true" />
        )}
        <NodeIcon node={node} />
        <LayerName node={node} />
        {node.annotation && (
          <button
            type="button"
            className="layer-annotation-dot"
            title="编辑本地标注"
            aria-label={`${node.name} 有本地标注`}
            onClick={(e) => {
              e.stopPropagation();
              editor.select(node.id);
              window.setTimeout(() => {
                document.querySelector<HTMLTextAreaElement>('textarea.annotation-field')?.focus();
              }, 60);
            }}
          />
        )}
        {node.frameStatus && (
          <span
            className={`layer-status-dot is-${node.frameStatus}`}
            title={`交接状态：${FRAME_STATUS_LABEL[node.frameStatus]}`}
            aria-hidden="true"
          />
        )}
        {node.isVariantSet && <span className="mask-chip">变体集</span>}
        {node.variantSetId && <span className="mask-chip">变体</span>}
        {node.isComponent && !node.variantSetId && <span className="mask-chip">组件</span>}
        {node.componentOf && <span className="mask-chip">实例</span>}
        {node.prototype?.targetId && <span className="mask-chip">交互</span>}
        {node.isMask && <span className="mask-chip">蒙版</span>}
        <span className="layer-actions" onClick={(e) => e.stopPropagation()}>
          <button
            className={`layer-act${node.visible ? '' : ' is-on'}`}
            title={node.visible ? '隐藏（Alt+点击隐藏其他）' : '显示（Alt+点击隐藏其他）'}
            aria-label={node.visible ? '隐藏' : '显示'}
            onClick={(e) => {
              if (e.altKey) editor.hideOtherSiblings(node.id);
              else editor.applyPatch(node.id, { visible: !node.visible });
            }}
          >
            {node.visible ? <IconEye size={13} /> : <IconEyeOff size={13} />}
          </button>
          <button
            className={`layer-act${node.locked ? ' is-on' : ''}`}
            title={node.locked ? '解锁（Alt+点击锁定其他）' : '锁定（Alt+点击锁定其他）'}
            aria-label={node.locked ? '解锁' : '锁定'}
            onClick={(e) => {
              if (e.altKey) editor.lockOtherSiblings(node.id);
              else editor.applyPatch(node.id, { locked: !node.locked });
            }}
          >
            {node.locked ? <IconLock size={13} /> : <IconUnlock size={13} />}
          </button>
        </span>
      </div>
      {!rowOnly && open && children.map((child) => (
        <LayerNode
          key={child.id}
          node={child}
          depth={depth + 1}
          doc={doc}
          selectedIds={selectedIds}
          dimmed={dim}
          expanded={expanded}
          clickAdditive={clickAdditive}
          onToggle={onToggle}
          onMenu={onMenu}
          onSelect={onSelect}
        />
      ))}
    </>
  );
});

function countLayers(doc: GromaDoc, id: string): number {
  const node = doc.nodes[id];
  if (!node) return 0;
  let total = 0;
  for (const childId of node.children) total += 1 + countLayers(doc, childId);
  return total;
}
export function LeftPanel() {
  const s = useEditor();
  const page = s.doc.pages.find((p) => p.id === s.pageId) ?? s.doc.pages[0];
  const root = s.doc.nodes[page.rootId];
  const top = root ? [...childrenOf(s.doc, root.id)].reverse() : [];  // 只数页面顶层的画板/区块，避免把画板内部的嵌套 frame 也算成“画板”，
  // 让左栏页脚、页面卡片与状态栏三处的数字对得上。
  const frameCount = top.filter((node) => node.type === 'frame').length;
  const sectionCount = top.filter((node) => node.type === 'section').length;
  const total = countLayers(s.doc, page.rootId);
  const selectedIds = useMemo(() => new Set(s.selectedIds), [s.selectedIds]);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  /** 展开态下图层列表的真实行顺序，Shift 点击时按它做区间多选。 */
  const flatRows = useMemo(
    () => visibleLayerRows(s.doc, page.rootId, expanded),
    [s.doc, page.rootId, expanded],
  );
  const rowOrder = useMemo(() => flatRows.map((row) => row.id), [flatRows]);
  const [layerScrollTop, setLayerScrollTop] = useState(0);
  const lastRowRef = useRef<string | null>(null);
  const onRowSelect = useCallback(
    (node: SceneNode, e: ReactMouseEvent<HTMLDivElement>) => {
      if (e.shiftKey && lastRowRef.current && lastRowRef.current !== node.id) {
        const from = rowOrder.indexOf(lastRowRef.current);
        const to = rowOrder.indexOf(node.id);
        if (from >= 0 && to >= 0) {
          const lo = Math.min(from, to);
          const hi = Math.max(from, to);
          const ids = rowOrder.slice(lo, hi + 1);
          if (ids.length > 1) {
            editor.selectMany(ids);
            return;
          }
        }
      }
      editor.select(node.id, e.shiftKey || e.ctrlKey || e.metaKey || s.clickAdditive);
      lastRowRef.current = node.id;
    },
    [rowOrder, s.clickAdditive],
  );
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [menu, setMenu] = useState<{ pageId: string; x: number; y: number } | null>(null);
  const [layerMenu, setLayerMenu] = useState<{ nodeId: string; x: number; y: number } | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropLine, setDropLine] = useState<{ y: number; left: number; width: number } | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [replaceDraft, setReplaceDraft] = useState('');
  const [searchActive, setSearchActive] = useState(0);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryQuery, setLibraryQuery] = useState('');
  const [libraryTab, setLibraryTab] = useState<'local' | 'external' | 'styles'>('local');
  const [externalItems, setExternalItems] = useState<ExternalComponent[]>([]);
  const [externalStatus, setExternalStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [styleItems, setStyleItems] = useState<ExternalStyle[]>([]);
  const [styleStatus, setStyleStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [libraryNotice, setLibraryNotice] = useState('');
  const [publishNote, setPublishNote] = useState('');
  const externalDocs = useRef(new Map<string, GromaDoc>());
  const externalCache = useRef(new Map<string, { stamp: number; items: ExternalComponent[] }>());
  const styleCache = useRef(new Map<string, { stamp: number; items: ExternalStyle[] }>());
  const pageRows = useRef(new Map<string, HTMLDivElement>());
  const pageListRef = useRef<HTMLDivElement>(null);
  const suppressClickRef = useRef<string | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const renameInput = useRef<HTMLInputElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  const searchPopRef = useRef<HTMLDivElement>(null);
  const libraryInput = useRef<HTMLInputElement>(null);
  const libraryButtonRef = useRef<HTMLButtonElement>(null);
  const libraryPopRef = useRef<HTMLDivElement>(null);
  const cancelRenameRef = useRef(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const layerMenuRef = useRef<HTMLDivElement>(null);
  const layerScrollRef = useRef<HTMLDivElement>(null);
  /**
   * 万级图层时只渲染视口附近的行：行高与 .layer-row 的 30px 对齐，
   * 阈值以下仍走原来的递归渲染，行为完全不变。
   */
  const LAYER_ROW_H = 30;
  const virtualLayers = flatRows.length > 300;
  const layerViewH = layerScrollRef.current?.clientHeight || 520;
  const layerStart = virtualLayers
    ? Math.max(0, Math.floor(layerScrollTop / LAYER_ROW_H) - 12)
    : 0;
  const layerEnd = virtualLayers
    ? Math.min(flatRows.length, Math.ceil((layerScrollTop + layerViewH) / LAYER_ROW_H) + 12)
    : flatRows.length;
  const layerDragRef = useRef<{ id: string; targetId: string; mode: 'before' | 'after' | 'inside'; parentId: string; index: number } | null>(null);
  const layerDropRowRef = useRef<HTMLDivElement | null>(null);
  const layerDragIdRef = useRef<string | null>(null);
  /** 正被图层拖拽悬停的页面行，用来出跨页投放提示。 */
  const [pageDropId, setPageDropId] = useState<string | null>(null);
  const [templates, setTemplates] = useState<PageTemplate[]>(() => listPageTemplates());

  const searchResults = useMemo(
    () => (searchOpen ? searchPageNodes(s.doc, searchQuery, 30) : []),
    [searchOpen, searchQuery, s.doc],
  );
  const queryActive = searchQuery.trim().length > 0;
  const pageHitCount = useMemo(
    () => searchResults.filter((hit) => hit.pageId === s.pageId).length,
    [searchResults, s.pageId],
  );
  const selectSearchHits = () => {
    const ids = searchResults.filter((hit) => hit.pageId === s.pageId).map((hit) => hit.nodeId);
    if (ids.length === 0) {
      window.dispatchEvent(new CustomEvent('groma:toast', { detail: '命中都在其他页面 · 先切到对应页' }));
      return;
    }
    editor.selectMany(ids);
  };
  const replaceQuery = searchQuery.trim();
  const pageTextHits = useMemo(
    () => (replaceQuery ? collectTextReplacements(s.doc, replaceQuery, replaceDraft, s.pageId) : []),
    [s.doc, replaceQuery, replaceDraft, s.pageId],
  );
  const allTextHits = useMemo(
    () => (replaceQuery ? collectTextReplacements(s.doc, replaceQuery, replaceDraft) : []),
    [s.doc, replaceQuery, replaceDraft],
  );
  useEffect(() => {
    setSearchActive(0);
  }, [searchQuery, searchOpen]);
  useEffect(() => {
    if (!searchOpen) return;
    const row = searchPopRef.current?.querySelectorAll<HTMLElement>('.page-search-row')[searchActive];
    row?.scrollIntoView({ block: 'nearest' });
  }, [searchActive, searchResults.length, searchOpen]);
  const libraryItems = useMemo(() => {
    const items = libraryComponents(s.doc);
    const query = libraryQuery.trim().toLowerCase();
    if (!query) return items;
    return items.filter((item) =>
      [item.name, item.pageName, item.variantLabel ?? '', item.description ?? ''].some((value) =>
        value.toLowerCase().includes(query),
      ),
    );
  }, [s.doc, libraryQuery]);
  const publishQueue = useMemo(() => publishCandidates(s.doc), [s.doc]);
  const publishedList = useMemo(() => publishedComponents(s.doc), [s.doc]);
  const sourceUpdates = useMemo(() => sourceUpdateCandidates(s.doc, externalDocs.current), [s.doc, externalStatus]);
  const externalFiltered = useMemo(() => {
    const query = libraryQuery.trim().toLowerCase();
    if (!query) return externalItems;
    return externalItems.filter((item) =>
      [item.name, item.pageName, item.projectName, item.variantLabel ?? ''].some((value) =>
        value.toLowerCase().includes(query),
      ),
    );
  }, [externalItems, libraryQuery]);
  const importableCount = externalItems.filter((item) => item.transferable).length;
  const styleFiltered = useMemo(() => {
    const query = libraryQuery.trim().toLowerCase();
    if (!query) return styleItems;
    return styleItems.filter((item) =>
      [item.style.name, item.projectName, STYLE_KIND_LABEL[item.style.kind]].some((value) =>
        value.toLowerCase().includes(query),
      ),
    );
  }, [styleItems, libraryQuery]);

  useEffect(() => {
    if (!libraryOpen || libraryTab !== 'external') return;
    let alive = true;
    setExternalStatus('loading');
    setLibraryNotice('');
    const currentId = s.projectId;
    listProjects()
      .then((entries) => {
        const others = entries
          .filter((entry) => entry.id !== currentId)
          .sort((a, b) => b.updatedAt - a.updatedAt)
          .slice(0, 12);
        return Promise.allSettled(
          others.map(async (entry) => {
            const cached = externalCache.current.get(entry.id);
            if (cached && cached.stamp === entry.updatedAt) return cached.items;
            const doc = await loadProject(entry.id);
            const items = externalComponents(doc, entry.id, entry.name);
            externalDocs.current.set(entry.id, doc);
            externalCache.current.set(entry.id, { stamp: entry.updatedAt, items });
            return items;
          }),
        );
      })
      .then((results) => {
        if (!alive) return;
        const groups = results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
        const failed = results.length - groups.length;
        const flat = groups
          .flat()
          .sort(
            (a, b) =>
              a.projectName.localeCompare(b.projectName, 'zh-Hans-CN') ||
              a.name.localeCompare(b.name, 'zh-Hans-CN'),
          );
        setExternalItems(flat);
        setExternalStatus('ready');
        if (failed > 0) setLibraryNotice(`已跳过 ${failed} 个无法读取的工程`);
      })
      .catch((err) => {
        if (!alive) return;
        setExternalItems([]);
        setExternalStatus('error');
        setLibraryNotice(err instanceof Error ? err.message : '读取本机工程失败');
      });
    return () => {
      alive = false;
    };
  }, [libraryOpen, libraryTab, s.projectId]);

  useEffect(() => {
    if (!libraryOpen || libraryTab !== 'styles') return;
    let alive = true;
    setStyleStatus('loading');
    setLibraryNotice('');
    const currentId = s.projectId;
    listProjects()
      .then((entries) => {
        const others = entries
          .filter((entry) => entry.id !== currentId)
          .sort((a, b) => b.updatedAt - a.updatedAt)
          .slice(0, 12);
        return Promise.allSettled(
          others.map(async (entry) => {
            const cached = styleCache.current.get(entry.id);
            if (cached && cached.stamp === entry.updatedAt) return cached.items;
            const doc = externalDocs.current.get(entry.id) ?? (await loadProject(entry.id));
            externalDocs.current.set(entry.id, doc);
            const items = externalStyles(doc, entry.id, entry.name);
            styleCache.current.set(entry.id, { stamp: entry.updatedAt, items });
            return items;
          }),
        );
      })
      .then((results) => {
        if (!alive) return;
        const groups = results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
        const failed = results.length - groups.length;
        setStyleItems(
          groups
            .flat()
            .sort(
              (a, b) =>
                a.projectName.localeCompare(b.projectName, 'zh-Hans-CN') ||
                a.style.name.localeCompare(b.style.name, 'zh-Hans-CN'),
            ),
        );
        setStyleStatus('ready');
        if (failed > 0) setLibraryNotice(`已跳过 ${failed} 个无法读取的工程`);
      })
      .catch((err) => {
        if (!alive) return;
        setStyleItems([]);
        setStyleStatus('error');
        setLibraryNotice(err instanceof Error ? err.message : '读取本机样式失败');
      });
    return () => {
      alive = false;
    };
  }, [libraryOpen, libraryTab, s.projectId]);

  async function importExternalComponent(item: ExternalComponent) {
    if (!item.transferable) {
      setLibraryNotice(`「${item.name}」含${item.issues.join('、')}，跨工程导入会丢失引用`);
      return;
    }
    setLibraryNotice('正在导入组件…');
    try {
      let doc = externalDocs.current.get(item.projectId);
      if (!doc) {
        doc = await loadProject(item.projectId);
        externalDocs.current.set(item.projectId, doc);
      }
      const created = editor.importExternalComponent(doc, item.id, {
        projectId: item.projectId,
        projectName: item.projectName,
        nodeId: item.id,
        nodeName: item.name,
      });
      if (!created) throw new Error('导入失败：目标页面不可写');
      closeLibrary(false);
    } catch (err) {
      setLibraryNotice(err instanceof Error ? err.message : '导入失败');
    }
  }

  async function updateAllExternalComponents() {
    const projectIds = new Set(
      Object.values(s.doc.nodes)
        .filter((node) => node.isComponent && node.librarySource)
        .map((node) => node.librarySource!.projectId),
    );
    const sources = new Map(externalDocs.current);
    try {
      for (const projectId of projectIds) {
        if (sources.has(projectId)) continue;
        const doc = await loadProject(projectId);
        externalDocs.current.set(projectId, doc);
        sources.set(projectId, doc);
      }
      const count = editor.updateAllComponentsFromSources(sources);
      setLibraryNotice(count > 0 ? `已更新 ${count} 个来源组件` : '没有可更新的来源组件');
    } catch (err) {
      setLibraryNotice(err instanceof Error ? err.message : '更新来源组件失败');
    }
  }

  function importExternalStyle(item: ExternalStyle) {
    try {
      editor.importStyle(item.style);
      setLibraryNotice(`已导入「${item.style.name}」· ${item.projectName}`);
    } catch (err) {
      setLibraryNotice(err instanceof Error ? err.message : '导入样式失败');
    }
  }

  function importAllExternalStyles() {
    try {
      const count = editor.importStyles(styleFiltered.map((item) => item.style)).length;
      setLibraryNotice(count > 0 ? `已导入 ${count} 个本机样式` : '没有可导入的样式');
    } catch (err) {
      setLibraryNotice(err instanceof Error ? err.message : '批量导入样式失败');
    }
  }

  function closeLibrary(restoreFocus = true) {
    setLibraryOpen(false);
    setLibraryQuery('');
    setLibraryNotice('');
    if (restoreFocus) requestAnimationFrame(() => libraryButtonRef.current?.focus());
  }

  function openLibrary() {
    setSearchOpen(false);
    setLibraryOpen(true);
  }

  function goToLibraryComponent(id: string) {
    closeLibrary(false);
    editor.openNode(id);
  }

  function focusPage(pageId: string) {
    requestAnimationFrame(() => pageRows.current.get(pageId)?.focus());
  }

  function openSearch() {
    setMenu(null);
    setLibraryOpen(false);
    setSearchOpen(true);
  }

  function closeSearch(restoreFocus = true) {
    setSearchOpen(false);
    setSearchQuery('');
    if (restoreFocus) requestAnimationFrame(() => searchButtonRef.current?.focus());
  }

  function goToSearchHit(hit: NodeSearchHit) {
    setSearchOpen(false);
    setSearchQuery('');
    if (hit.pageId !== s.pageId) editor.setPage(hit.pageId);
    editor.select(hit.nodeId);
    focusPage(hit.pageId);
  }

  function beginRename(target: Page) {
    cancelRenameRef.current = false;
    setRenameId(target.id);
    setRenameDraft(target.name);
    setMenu(null);
  }

  function finishRename(restoreFocus = false) {
    if (cancelRenameRef.current) {
      cancelRenameRef.current = false;
      return;
    }
    if (!renameId) return;
    editor.renamePage(renameId, renameDraft);
    const id = renameId;
    setRenameId(null);
    setRenameDraft('');
    if (restoreFocus) focusPage(id);
  }

  function cancelRename() {
    cancelRenameRef.current = true;
    const id = renameId;
    setRenameId(null);
    setRenameDraft('');
    if (id) focusPage(id);
  }

  function openMenu(pageId: string, x: number, y: number) {
    setSearchOpen(false);
    const width = 156;
    const height = 160;
    setMenu({
      pageId,
      x: Math.max(8, Math.min(x, window.innerWidth - width - 8)),
      y: Math.max(8, Math.min(y, window.innerHeight - height - 8)),
    });
  }

  function openMenuFromButton(e: React.MouseEvent<HTMLButtonElement>, pageId: string) {
    e.stopPropagation();
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    openMenu(pageId, rect.right - 4, rect.bottom + 4);
  }

  function beginPageDrag(item: Page, e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || renameId || s.doc.pages.length < 2) return;
    if (e.target instanceof Element && e.target.closest('button, input')) return;
    dragCleanupRef.current?.();

    const list = pageListRef.current;
    if (!list) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const order = s.doc.pages.map((page) => page.id);
    let active = false;
    let target: number | null = null;

    const detach = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      if (dragCleanupRef.current === detach) dragCleanupRef.current = null;
    };

    const cleanup = () => {
      detach();
      setDraggingId(null);
      setDropLine(null);
    };

    const onMove = (event: PointerEvent) => {
      if (!active) {
        if (Math.hypot(event.clientX - startX, event.clientY - startY) < 5) return;
        active = true;
        setDraggingId(item.id);
      }
      const rect = list.getBoundingClientRect();
      if (event.clientY < rect.top + 18) list.scrollTop -= 8;
      else if (event.clientY > rect.bottom - 18) list.scrollTop += 8;

      const others = order.filter((id) => id !== item.id);
      let nextTarget = others.length;
      let lineY = rect.top;
      for (let i = 0; i < others.length; i += 1) {
        const row = pageRows.current.get(others[i]);
        if (!row) continue;
        const rowRect = row.getBoundingClientRect();
        if (event.clientY < rowRect.top + rowRect.height / 2) {
          nextTarget = i;
          lineY = rowRect.top;
          break;
        }
        lineY = rowRect.bottom;
      }
      target = nextTarget;
      setDropLine({
        y: lineY,
        left: rect.left + 8,
        width: Math.max(48, rect.width - 16),
      });
    };

    const onUp = () => {
      const from = order.indexOf(item.id);
      const to = target;
      cleanup();
      if (!active || to === null || from < 0 || to === from) return;
      if (!editor.movePage(item.id, to)) return;
      suppressClickRef.current = item.id;
      window.setTimeout(() => {
        if (suppressClickRef.current === item.id) suppressClickRef.current = null;
      }, 0);
    };

    const onCancel = () => cleanup();
    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  }

  // 选中画布里的深层节点时，展开所有选中节点到当前页面的祖先路径。
  useEffect(() => {
    if (s.selectedIds.length === 0) return;
    const ids: string[] = [];
    for (const selectedId of s.selectedIds) {
      let cursor = s.doc.nodes[selectedId]?.parentId;
      while (cursor) {
        const node = s.doc.nodes[cursor];
        if (!node || node.type === 'page') break;
        ids.push(cursor);
        cursor = node.parentId;
      }
    }
    if (ids.length === 0) return;
    setExpanded((prev) => {
      let changed = false;
      const next = new Set(prev);
      for (const id of ids) {
        if (!next.has(id)) {
          next.add(id);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [s.selectedIds]);

  useEffect(() => {
    if (!renameId) return;
    renameInput.current?.focus();
    renameInput.current?.select();
  }, [renameId]);

  useEffect(() => {
    const row = pageRows.current.get(s.pageId);
    row?.scrollIntoView({ block: 'nearest' });
  }, [s.pageId]);

  useEffect(() => {
    if (!searchOpen) return;
    const input = searchInput.current;
    input?.focus();
    input?.select();
  }, [searchOpen]);

  useEffect(() => {
    if (!s.leftOpen && searchOpen) setSearchOpen(false);
  }, [s.leftOpen, searchOpen]);

  useEffect(() => {
    if (!s.leftOpen && libraryOpen) setLibraryOpen(false);
  }, [s.leftOpen, libraryOpen]);

  useEffect(() => {
    if (!libraryOpen) return;
    libraryInput.current?.focus();
    libraryInput.current?.select();
  }, [libraryOpen]);

  useEffect(() => {
    if (!libraryOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!(e.target instanceof Node)) return;
      if (libraryPopRef.current?.contains(e.target) || libraryButtonRef.current?.contains(e.target)) return;
      closeLibrary(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      closeLibrary(true);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [libraryOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!(e.target instanceof Node)) return;
      if (searchPopRef.current?.contains(e.target) || searchButtonRef.current?.contains(e.target)) return;
      closeSearch(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      closeSearch(true);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [searchOpen]);

  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'f') return;
      e.preventDefault();
      if (!s.leftOpen) editor.toggleLeft();
      setMenu(null);
      setSearchOpen(true);
      requestAnimationFrame(() => {
        searchInput.current?.focus();
        searchInput.current?.select();
      });
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [s.leftOpen]);

  useEffect(() => () => dragCleanupRef.current?.(), []);

  useEffect(() => {
    if (!menu) return;
    const menuEl = menuRef.current;
    menuEl?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) return;
      setMenu(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      const pageId = menu.pageId;
      setMenu(null);
      focusPage(pageId);
    };
    const onResize = () => setMenu(null);
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [menu]);

  useEffect(() => {
    if (!layerMenu) return;
    const menuEl = layerMenuRef.current;
    menuEl?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    const onPointerDown = (e: PointerEvent) => {
      if (layerMenuRef.current && e.target instanceof Node && layerMenuRef.current.contains(e.target)) return;
      setLayerMenu(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      setLayerMenu(null);
    };
    const onResize = () => setLayerMenu(null);
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [layerMenu]);

  const toggleLayer = useCallback((id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const openLayerMenu = useCallback((e: ReactMouseEvent<HTMLDivElement>, node: SceneNode) => {
    e.preventDefault();
    e.stopPropagation();
    if (!selectedIds.has(node.id)) editor.select(node.id);
    setMenu(null);
    setSearchOpen(false);
    setLayerMenu({
      nodeId: node.id,
      x: Math.max(8, Math.min(e.clientX, window.innerWidth - 208)),
      y: Math.max(8, Math.min(e.clientY, window.innerHeight - 380)),
    });
  }, [selectedIds]);

  function clearLayerDrop() {
    const row = layerDropRowRef.current;
    if (row) row.classList.remove('is-drop-before', 'is-drop-after', 'is-drop-inside');
    layerDropRowRef.current = null;
    layerDragRef.current = null;
    layerScrollRef.current?.querySelectorAll('.layer-row.is-dragging').forEach((el) => el.classList.remove('is-dragging'));
  }

  function canDropInto(target: SceneNode, draggedId: string): boolean {
    let walker: SceneNode | undefined = target;
    while (walker) {
      if (walker.id === draggedId) return false;
      walker = walker.parentId ? s.doc.nodes[walker.parentId] : undefined;
    }
    return true;
  }

  function layerDropIndex(target: SceneNode, draggedId: string, mode: 'before' | 'after' | 'inside'): { parentId: string; index: number } | null {
    if (mode === 'inside') {
      return { parentId: target.id, index: target.children.length };
    }
    if (!target.parentId) return null;
    const parent = s.doc.nodes[target.parentId];
    if (!parent || !parent.children.includes(target.id)) return null;
    const visual = [...parent.children].reverse();
    const filtered = visual.filter((id) => id !== draggedId);
    const targetVisual = filtered.indexOf(target.id);
    if (targetVisual < 0) return null;
    filtered.splice(targetVisual + (mode === 'after' ? 1 : 0), 0, draggedId);
    const actual = [...filtered].reverse();
    return { parentId: parent.id, index: actual.indexOf(draggedId) };
  }

  function onLayerDragStart(e: ReactDragEvent<HTMLDivElement>) {
    const row = (e.target as HTMLElement).closest<HTMLDivElement>('.layer-row');
    const id = row?.dataset.nodeId;
    if (!id || !row) return;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('application/x-groma-node', id);
    e.dataTransfer.setData('text/plain', id);
    layerDragIdRef.current = id;
    row.classList.add('is-dragging');
    setLayerMenu(null);
    setMenu(null);
  }

  function onLayerDragOver(e: ReactDragEvent<HTMLDivElement>) {
    const draggedId = layerDragIdRef.current;
    if (!draggedId) return;
    const row = (e.target as HTMLElement).closest<HTMLDivElement>('.layer-row');
    if (!row || !layerScrollRef.current?.contains(row)) return;
    const targetId = row.dataset.nodeId;
    if (!targetId || targetId === draggedId) return;
    const target = s.doc.nodes[targetId];
    if (!target) return;
    const canInside = ['frame', 'group', 'section'].includes(target.type) && !target.locked && canDropInto(target, draggedId);
    const rect = row.getBoundingClientRect();
    const ratio = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.5;
    let mode: 'before' | 'after' | 'inside';
    if (canInside && ratio > 0.25 && ratio < 0.75) mode = 'inside';
    else mode = ratio < 0.5 ? 'before' : 'after';
    if (!canDropInto(target, draggedId)) return;
    const targetInfo = layerDropIndex(target, draggedId, mode);
    if (!targetInfo) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (layerDropRowRef.current !== row) {
      layerDropRowRef.current?.classList.remove('is-drop-before', 'is-drop-after', 'is-drop-inside');
      layerDropRowRef.current = row;
    }
    row.classList.remove('is-drop-before', 'is-drop-after', 'is-drop-inside');
    row.classList.add(`is-drop-${mode}`);
    layerDragRef.current = { id: draggedId, targetId, mode, ...targetInfo };
  }

  function onLayerDrop(e: ReactDragEvent<HTMLDivElement>) {
    e.preventDefault();
    const drag = layerDragRef.current;
    if (drag) editor.reparentNode(drag.id, drag.parentId, drag.index);
    clearLayerDrop();
  }

  function onLayerDragEnd() {
    layerDragIdRef.current = null;
    setPageDropId(null);
    clearLayerDrop();
  }

  /** 图层拖到页面行：整棵子树搬到目标页根层，并保持屏幕绝对位置。 */
  function onPageDragOver(e: ReactDragEvent<HTMLDivElement>, pageId: string) {
    const id = layerDragIdRef.current;
    if (!id) return;
    const node = s.doc.nodes[id];
    const page = s.doc.pages.find((item) => item.id === pageId);
    if (!node || node.type === 'page' || !page || node.parentId === page.rootId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (pageDropId !== pageId) setPageDropId(pageId);
  }

  function onPageDrop(e: ReactDragEvent<HTMLDivElement>, pageId: string) {
    e.preventDefault();
    const id = layerDragIdRef.current;
    if (id) editor.moveNodeToPage(id, pageId);
    layerDragIdRef.current = null;
    setPageDropId(null);
    clearLayerDrop();
  }

  const menuPage = menu ? s.doc.pages.find((p) => p.id === menu.pageId) : null;
  const coverCandidate = s.selectedId ? s.doc.nodes[s.selectedId] : undefined;
  const canSetCover = Boolean(
    menuPage &&
      menuPage.id === s.pageId &&
      coverCandidate?.type === 'frame' &&
      coverCandidate.parentId === menuPage.rootId,
  );

  if (!s.leftOpen) {
    return (
      <aside className="panel-rail panel-rail-left">
        <button className="rail-btn" title="展开页面与图层面板" aria-label="展开页面与图层面板" onClick={() => editor.toggleLeft()}>
          <IconChevronRight size={14} />
        </button>
        <span className="rail-label">页面</span>
        <IconFrame size={14} />
      </aside>
    );
  }

  return (
    <aside className="left-panel">
      <div className="panel-head">
        <span className="panel-title">页面</span>
        <span className="page-total">{s.doc.pages.length}</span>
        <div className="panel-head-actions">
          <button
            ref={searchButtonRef}
            className={`icon-btn${searchOpen ? ' is-active' : ''}`}
            title="搜索图层或标注（Ctrl+F）"
            aria-label="搜索图层或标注"
            aria-expanded={searchOpen}
            onClick={() => (searchOpen ? closeSearch(true) : openSearch())}
          >
            <IconSearch size={14} />
          </button>
          <button
            ref={libraryButtonRef}
            className={`icon-btn${libraryOpen ? ' is-active' : ''}`}
            title="资源库：组件与样式"
            aria-label="资源库：组件与样式"
            aria-expanded={libraryOpen}
            onClick={() => (libraryOpen ? closeLibrary(true) : openLibrary())}
          >
            <IconComponent size={14} />
          </button>
          <button
            className="icon-btn"
            title="新建页面"
            aria-label="新建页面"
            onClick={() => {
              const id = editor.addPage();
              focusPage(id);
            }}
          >
            <IconPlus size={14} />
          </button>
          <button className="icon-btn" title="收起图层面板" aria-label="收起图层面板" onClick={() => editor.toggleLeft()}>
            <IconChevronLeft size={14} />
          </button>
        </div>
      </div>

      {libraryOpen && (
        <div
          ref={libraryPopRef}
          className="page-search component-library"
          role="dialog"
          aria-label="本地资源库"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              closeLibrary(true);
            }
          }}
        >
          <div className="component-library-tabs" role="tablist" aria-label="组件库范围">
            <button
              className={`component-library-tab${libraryTab === 'local' ? ' is-active' : ''}`}
              role="tab"
              aria-selected={libraryTab === 'local'}
              onClick={() => {
                setLibraryTab('local');
                setLibraryQuery('');
                setLibraryNotice('');
              }}
            >
              本工程 <em>{libraryItems.length}</em>
            </button>
            <button
              className={`component-library-tab${libraryTab === 'external' ? ' is-active' : ''}`}
              role="tab"
              aria-selected={libraryTab === 'external'}
              onClick={() => {
                setLibraryTab('external');
                setLibraryQuery('');
                setLibraryNotice('');
              }}
            >
              本机库 <em>{externalStatus === 'ready' ? importableCount : ''}</em>
            </button>
            <button
              className={`component-library-tab${libraryTab === 'styles' ? ' is-active' : ''}`}
              role="tab"
              aria-selected={libraryTab === 'styles'}
              onClick={() => {
                setLibraryTab('styles');
                setLibraryQuery('');
                setLibraryNotice('');
              }}
            >
              本机样式 <em>{styleStatus === 'ready' ? styleItems.length : ''}</em>
            </button>
          </div>
          <div className="page-search-head">
            <IconComponent size={13} />
            <input
              ref={libraryInput}
              className="page-search-input"
              value={libraryQuery}
              placeholder={
                libraryTab === 'local'
                  ? '搜索组件名、页面或描述'
                  : libraryTab === 'external'
                    ? '搜索工程、组件或页面'
                    : '搜索工程、样式或类目'
              }
              aria-label="搜索组件"
              spellCheck={false}
              onChange={(e) => setLibraryQuery(e.target.value)}
            />
          </div>
          <div className="page-search-results" role="listbox" aria-label="组件列表">
            {libraryTab === 'local' ? (
              libraryItems.length === 0 ? (
                <div className="page-search-hint">
                  {libraryQuery.trim() ? '没有匹配的组件' : '还没有主组件，选中画板创建一个'}
                </div>
              ) : (
                libraryItems.map((item) => (
                  <button
                    key={item.id}
                    className="page-search-row component-library-row"
                    role="option"
                    aria-selected={item.id === s.selectedId}
                    title={`${item.pageName} / ${item.name}${item.description ? `\n${item.description}` : ''}`}
                    onClick={() => goToLibraryComponent(item.id)}
                  >
                    <IconComponent size={14} />
                    <span className="page-search-main">
                      <span className="page-search-name">
                        {item.name}
                        {item.variantLabel ? <em className="component-library-variant">{item.variantLabel}</em> : null}
                      </span>
                      <span className="page-search-path">
                        {item.pageName} · {Math.round(item.w)}×{Math.round(item.h)}
                        {s.doc.nodes[item.id]?.libraryPublication
                          ? ` · v${s.doc.nodes[item.id].libraryPublication?.version}`
                          : ' · 未发布'}
                      </span>
                      {item.description ? <span className="component-library-desc">{item.description}</span> : null}
                    </span>
                    <span className="page-search-page">{item.instanceCount} 实例</span>
                  </button>
                ))
              )
            ) : libraryTab === 'styles' ? (
              styleStatus === 'loading' ? (
                <div className="page-search-hint">正在读取本机样式…</div>
              ) : styleStatus === 'error' ? (
                <div className="page-search-hint">{libraryNotice || '读取本机样式失败'}</div>
              ) : styleFiltered.length === 0 ? (
                <div className="page-search-hint">
                  {libraryQuery.trim() ? '没有匹配的样式' : '其他工程里还没有命名样式'}
                </div>
              ) : (
                styleFiltered.map((item) => (
                  <button
                    key={`${item.projectId}:${item.style.id}`}
                    className="page-search-row component-library-row"
                    role="option"
                    aria-selected={false}
                    title={`${item.projectName} / ${STYLE_KIND_LABEL[item.style.kind]} / ${item.style.name}`}
                    onClick={() => importExternalStyle(item)}
                  >
                    <IconComponent size={14} />
                    <span className="page-search-main">
                      <span className="page-search-name">{item.style.name}</span>
                      <span className="page-search-path">
                        {item.projectName} · {STYLE_KIND_LABEL[item.style.kind]}
                      </span>
                    </span>
                    <span className="component-library-badge is-ready">导入</span>
                  </button>
                ))
              )
            ) : externalStatus === 'loading' ? (
              <div className="page-search-hint">正在读取本机工程…</div>
            ) : externalStatus === 'error' ? (
              <div className="page-search-hint">{libraryNotice || '读取本机工程失败'}</div>
            ) : externalFiltered.length === 0 ? (
              <div className="page-search-hint">
                {libraryQuery.trim() ? '没有匹配的组件' : '其他工程里还没有可导入的主组件'}
              </div>
            ) : (
              externalFiltered.map((item) => (
                <button
                  key={`${item.projectId}:${item.id}`}
                  className={`page-search-row component-library-row${item.transferable ? '' : ' is-blocked'}`}
                  role="option"
                  aria-selected={false}
                  aria-disabled={!item.transferable}
                  title={
                    item.transferable
                      ? `${item.projectName} / ${item.pageName} / ${item.name}`
                      : `不可导入：含${item.issues.join('、')}`
                  }
                  onClick={() => void importExternalComponent(item)}
                >
                  <IconComponent size={14} />
                  <span className="page-search-main">
                    <span className="page-search-name">
                      {item.name}
                      {item.variantLabel ? <em className="component-library-variant">{item.variantLabel}</em> : null}
                    </span>
                    <span className="page-search-path">
                      {item.projectName} · {item.pageName} · {Math.round(item.w)}×{Math.round(item.h)}
                      {item.publishedVersion > 0 ? ` · v${item.publishedVersion}` : ''}
                    </span>
                  </span>
                  <span className={`component-library-badge${item.transferable ? ' is-ready' : ''}`}>
                    {item.transferable ? '可导入' : item.issues[0]}
                  </span>
                </button>
              ))
            )}
          </div>
          {libraryTab === 'local' && publishQueue.length > 0 ? (
            <div className="component-library-note-bar">
              <input
                className="component-library-note-input"
                value={publishNote}
                maxLength={200}
                placeholder="发布说明（可选），随本次批量发布写入版本历史"
                onChange={(event) => setPublishNote(event.target.value)}
              />
            </div>
          ) : null}
          <div className="page-search-foot">
            {libraryNotice ? (
              <span className="component-library-notice" title={libraryNotice}>
                {libraryNotice}
              </span>
            ) : (
              <span>
                {libraryTab === 'local'
                  ? `${libraryItems.length} 个主组件 · 本工程`
                  : libraryTab === 'external'
                    ? `${importableCount} 个可导入 · 最近 12 个工程`
                    : `${styleItems.length} 个命名样式 · 最近 12 个工程`}
              </span>
            )}
            {libraryTab === 'local' && publishQueue.length > 0 ? (
              <button
                type="button"
                className="mini-action component-library-publish"
                title={`发布 ${publishQueue.map((item) => item.name).join('、')}`}
                onClick={() => {
                  const count = editor.publishAllComponents(publishNote);
                  setLibraryNotice(count > 0 ? `已发布 ${count} 个组件到本机库` : '所有组件都已是最新');
                  if (count > 0) setPublishNote('');
                }}
              >
                发布全部 {publishQueue.length}
              </button>
            ) : null}
            {libraryTab === 'local' && publishedList.length > 0 ? (
              <button
                type="button"
                className="mini-action component-library-publish is-quiet"
                title={`从本机库取消发布 ${publishedList.map((item) => item.name).join('、')}`}
                onClick={() => {
                  const count = editor.unpublishAllComponents();
                  setLibraryNotice(count > 0 ? `已取消发布 ${count} 个组件` : '本机库没有已发布组件');
                }}
              >
                取消发布 {publishedList.length}
              </button>
            ) : null}
            {libraryTab === 'external' && sourceUpdates.length > 0 ? (
              <button
                type="button"
                className="mini-action component-library-publish"
                title={`更新 ${sourceUpdates.map((item) => item.name).join('、')}`}
                onClick={() => void updateAllExternalComponents()}
              >
                更新全部 {sourceUpdates.length}
              </button>
            ) : null}
            {libraryTab === 'styles' && styleFiltered.length > 1 ? (
              <button
                type="button"
                className="mini-action component-library-publish"
                title={`导入当前筛选里的 ${styleFiltered.length} 个样式`}
                onClick={importAllExternalStyles}
              >
                导入全部 {styleFiltered.length}
              </button>
            ) : null}
            <span className="page-search-kbd">
              <kbd>Esc</kbd> 关闭
            </span>
          </div>
        </div>
      )}

      {searchOpen && (
        <div
          ref={searchPopRef}
          className="page-search"
          role="dialog"
          aria-label="跨页面图层搜索"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              closeSearch(true);
            }
          }}
        >
          <div className="page-search-head">
            <IconSearch size={13} />
            <input
              ref={searchInput}
              className="page-search-input"
              value={searchQuery}
              placeholder="搜索图层名或标注"
              aria-label="搜索图层名或标注"
              aria-activedescendant={queryActive && searchResults.length > 0 ? `search-hit-${searchActive}` : undefined}
              spellCheck={false}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  if (searchResults.length === 0) return;
                  e.preventDefault();
                  setSearchActive((prev) => {
                    const next = e.key === 'ArrowDown' ? prev + 1 : prev - 1;
                    return (next + searchResults.length) % searchResults.length;
                  });
                  return;
                }
                if (e.key !== 'Enter' || searchResults.length === 0) return;
                e.preventDefault();
                goToSearchHit(searchResults[Math.min(searchActive, searchResults.length - 1)]);
              }}
            />
          </div>
          <div className="page-search-replace">
            <input
              className="page-search-input"
              value={replaceDraft}
              placeholder="替换为（留空则删除）"
              aria-label="替换文本内容"
              spellCheck={false}
              onChange={(e) => setReplaceDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && pageTextHits.length > 0) {
                  e.preventDefault();
                  editor.replaceTextContent(replaceQuery, replaceDraft, 'page');
                }
              }}
            />
            <button
              type="button"
              className="mini-action"
              disabled={pageTextHits.length === 0}
              title="替换当前页所有文本图层里的匹配内容"
              onClick={() => editor.replaceTextContent(replaceQuery, replaceDraft, 'page')}
            >
              {replaceDraft ? `本页 ${pageTextHits.length}` : `删本页 ${pageTextHits.length}`}
            </button>
            <button
              type="button"
              className="mini-action"
              disabled={allTextHits.length === 0}
              title="替换整个工程所有页面里的匹配内容"
              onClick={() => editor.replaceTextContent(replaceQuery, replaceDraft, 'doc')}
            >
              {replaceDraft ? `全文 ${allTextHits.length}` : `删全文 ${allTextHits.length}`}
            </button>
          </div>
          <div className="page-search-results" role="listbox" aria-label="搜索结果">
            {queryActive && allTextHits.length > 0 && (
              <div className="page-search-hint page-search-text-hint">
                文本命中 {allTextHits.length} 处
              </div>
            )}
            {!queryActive ? (
              <div className="page-search-hint">输入名称或标注</div>
            ) : searchResults.length === 0 ? (
              <div className="page-search-hint">没有匹配的图层或标注</div>
            ) : (
              <>
                {searchResults.map((hit, index) => (
                <button
                  key={`${hit.pageId}:${hit.nodeId}`}
                  id={`search-hit-${index}`}
                  className={`page-search-row${index === searchActive ? ' is-active' : ''}`}
                  role="option"
                  aria-selected={hit.pageId === s.pageId && hit.nodeId === s.selectedId}
                  title={`${hit.pageName} / ${hit.path} / ${hit.nodeName}`}
                  onMouseEnter={() => setSearchActive(index)}
                  onClick={() => goToSearchHit(hit)}
                >
                  <NodeIcon type={hit.nodeType} />
                  <span className="page-search-main">
                    <span className="page-search-name">{hit.nodeName}</span>
                    <span className="page-search-path">
                      {hit.matchedOn === 'annotation' ? `标注 · ${hit.annotationSnippet ?? ''}` : hit.path}
                    </span>
                  </span>
                  <span className="page-search-page">{hit.pageName}</span>
                </button>
              ))}
              </>
            )}
          </div>
          <div className="page-search-foot">
            {queryActive ? (
              <span>{searchResults.length} 命中 · <kbd>↑</kbd><kbd>↓</kbd></span>
            ) : (
              <span>跨页面</span>
            )}
            {queryActive && searchResults.length > 0 && (
              <button
                type="button"
                className="mini-action"
                title="把本页命中的图层一次全选中"
                onClick={() => selectSearchHits()}
              >
                全选本页 {pageHitCount}
              </button>
            )}
            <span className="page-search-kbd">
              <kbd>Esc</kbd> 关闭
            </span>
          </div>
        </div>
      )}

      <div
        ref={pageListRef}
        className={`page-list${draggingId ? ' is-dragging' : ''}`}
        aria-label="页面列表"
      >
        {s.doc.pages.map((item, pageIndex) => {
          const current = item.id === s.pageId;
          const count = countArtboards(s.doc, item.rootId);
          const editing = renameId === item.id;
          return (
            <div
              key={item.id}
              className={`page-row${current ? ' is-current' : ''}${draggingId === item.id ? ' is-dragging' : ''}${pageDropId === item.id ? ' is-drop-target' : ''}`}
              role="button"
              tabIndex={editing ? -1 : 0}
              aria-current={current ? 'page' : undefined}
              aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
              data-page-id={item.id}
              ref={(node) => {
                if (node) pageRows.current.set(item.id, node);
                else pageRows.current.delete(item.id);
              }}
              onPointerDown={(e) => beginPageDrag(item, e)}
              onDragOver={(e) => onPageDragOver(e, item.id)}
              onDragLeave={(e) => {
                if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                setPageDropId((value) => (value === item.id ? null : value));
              }}
              onDrop={(e) => onPageDrop(e, item.id)}
              onClick={() => {
                if (suppressClickRef.current === item.id) {
                  suppressClickRef.current = null;
                  return;
                }
                if (!editing) editor.setPage(item.id);
              }}
              onDoubleClick={() => {
                if (!editing) beginRename(item);
              }}
              onContextMenu={(e) => {
                if (editing) return;
                e.preventDefault();
                openMenu(item.id, e.clientX, e.clientY);
              }}
              onKeyDown={(e) => {
                if (editing) return;
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  editor.setPage(item.id);
                } else if (e.key === 'F2') {
                  e.preventDefault();
                  beginRename(item);
                } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
                  e.preventDefault();
                  e.stopPropagation();
                  const id = editor.duplicatePage(item.id);
                  if (id) focusPage(id);
                } else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
                  e.preventDefault();
                  const index = s.doc.pages.findIndex((page) => page.id === item.id);
                  const to = e.key === 'ArrowUp' ? index - 1 : index + 1;
                  if (to < 0 || to >= s.doc.pages.length) return;
                  if (editor.movePage(item.id, to)) focusPage(item.id);
                } else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
                  e.preventDefault();
                  const rect = e.currentTarget.getBoundingClientRect();
                  openMenu(item.id, rect.left + 12, rect.bottom + 4);
                }
              }}
            >
              <PageThumbnail doc={s.doc} page={item} active={current} index={pageIndex} />
              {editing ? (
                <input
                  ref={renameInput}
                  className="page-rename"
                  value={renameDraft}
                  maxLength={80}
                  aria-label="页面名称"
                  onClick={(e) => e.stopPropagation()}
                  onDoubleClick={(e) => e.stopPropagation()}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onBlur={() => finishRename(false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      finishRename(true);
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      cancelRename();
                    }
                  }}
                />
              ) : (
                <span className="page-name" title={item.name}>
                  {item.name}
                </span>
              )}
              <span className="page-count">{count}</span>
              {!editing && (
                <button
                  className="page-menu-btn"
                  title="页面操作"
                  aria-label={`${item.name} 页面操作`}
                  aria-haspopup="menu"
                  onPointerDown={(e) => e.stopPropagation()}
                  onDoubleClick={(e) => e.stopPropagation()}
                  onClick={(e) => openMenuFromButton(e, item.id)}
                >
                  <IconMore size={13} />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {dropLine && (
        <div
          className="page-drop-line"
          style={{ top: dropLine.y, left: dropLine.left, width: dropLine.width }}
          aria-hidden="true"
        />
      )}

      <div className="layer-head">
        <span>图层</span>
        <span className="layer-head-count">{top.length} 个顶层</span>
      </div>

      <div
        ref={layerScrollRef}
        className="layer-scroll"
        onScroll={(e) => {
          if (virtualLayers) setLayerScrollTop(e.currentTarget.scrollTop);
        }}
        onDragStart={onLayerDragStart}
        onDragOver={onLayerDragOver}
        onDrop={onLayerDrop}
        onDragEnd={onLayerDragEnd}
      >
        {virtualLayers ? (
          <>
            <div style={{ height: layerStart * LAYER_ROW_H }} aria-hidden="true" />
            {flatRows.slice(layerStart, layerEnd).map(({ id, depth }) => {
              const node = s.doc.nodes[id];
              if (!node) return null;
              return (
                <LayerNode
                  key={node.id}
                  node={node}
                  depth={depth}
                  doc={s.doc}
                  selectedIds={selectedIds}
                  dimmed={false}
                  expanded={expanded}
                  clickAdditive={s.clickAdditive}
                  onToggle={toggleLayer}
                  onMenu={openLayerMenu}
                  onSelect={onRowSelect}
                  rowOnly
                />
              );
            })}
            <div
              style={{ height: Math.max(0, flatRows.length - layerEnd) * LAYER_ROW_H }}
              aria-hidden="true"
            />
          </>
        ) : (
          top.map((node) => (
            <LayerNode
              key={node.id}
              node={node}
              depth={0}
              doc={s.doc}
              selectedIds={selectedIds}
              dimmed={false}
              expanded={expanded}
              clickAdditive={s.clickAdditive}
              onToggle={toggleLayer}
              onMenu={openLayerMenu}
              onSelect={onRowSelect}
            />
          ))
        )}

        {top.length === 0 && <div className="layer-empty">这一页还没有图层</div>}
      </div>

      <div className="panel-foot">
        <span>
          {frameCount} 个画板{sectionCount > 0 ? ` · ${sectionCount} 个区块` : ''}
        </span>
        <span className="panel-foot-dim">{total} 个图层</span>
      </div>

      {layerMenu && s.doc.nodes[layerMenu.nodeId] && (
        <div
          ref={layerMenuRef}
          className="page-menu layer-menu"
          style={{ left: layerMenu.x, top: layerMenu.y }}
          role="menu"
          aria-label={`${s.doc.nodes[layerMenu.nodeId].name} 图层操作`}
        >
          <button
            role="menuitem"
            onClick={() => {
              setLayerMenu(null);
              editor.duplicateSelected();
            }}
          >
            复制图层<span className="page-menu-key">Ctrl+D</span>
          </button>
          <button role="menuitem" onClick={() => { setLayerMenu(null); editor.pasteClipboard(true); }}>
            粘贴到原位<span className="page-menu-key">Ctrl+Shift+V</span>
          </button>
          <button role="menuitem" onClick={() => { setLayerMenu(null); editor.pasteToReplace(); }}>
            粘贴并替换<span className="page-menu-key">Ctrl+Shift+R</span>
          </button>
          <div className="page-menu-sep" />
          <button role="menuitem" onClick={() => { setLayerMenu(null); editor.rotateSelected(-90); }}>
            顺时针旋转 90°<span className="page-menu-key">Shift+R</span>
          </button>
          <button role="menuitem" onClick={() => { setLayerMenu(null); editor.rotateSelected(90); }}>
            逆时针旋转 90°<span className="page-menu-key">Alt+Shift+R</span>
          </button>
          <div className="page-menu-sep" />
          <div className="layer-color-menu" role="group" aria-label="图层颜色标签">
            <span className="layer-color-menu-label">颜色标签</span>
            <div className="layer-color-menu-swatches">
              {['#F24822', '#FF8A00', '#F2B705', '#16A34A', '#2563EB', '#7C3AED', '#6B7280'].map((color) => (
                <button
                  key={color}
                  type="button"
                  className={`layer-color-swatch${s.doc.nodes[layerMenu.nodeId].labelColor === color ? ' is-on' : ''}`}
                  style={{ '--swatch': color } as React.CSSProperties}
                  title={`设为 ${color}`}
                  aria-label={`图层颜色 ${color}`}
                  onClick={() => {
                    setLayerMenu(null);
                    editor.applyPatch(layerMenu.nodeId, { labelColor: color });
                  }}
                />
              ))}
              <button
                type="button"
                className="layer-color-swatch is-clear"
                title="清除颜色标签"
                aria-label="清除颜色标签"
                onClick={() => {
                  setLayerMenu(null);
                  editor.applyPatch(layerMenu.nodeId, { labelColor: undefined });
                }}
              />
            </div>
          </div>
          {s.doc.nodes[layerMenu.nodeId].type === 'frame' && (
            <div className="layer-status-menu" role="group" aria-label="画板交接状态">
              <span className="layer-color-menu-label">交接状态</span>
              <div className="layer-status-menu-options">
                {(Object.keys(FRAME_STATUS_LABEL) as NonNullable<SceneNode['frameStatus']>[]).map((status) => (
                  <button
                    key={status}
                    type="button"
                    className={`layer-status-option is-${status}${s.doc.nodes[layerMenu.nodeId].frameStatus === status ? ' is-on' : ''}`}
                    onClick={() => {
                      setLayerMenu(null);
                      editor.applyPatch(layerMenu.nodeId, { frameStatus: status });
                    }}
                  >
                    {FRAME_STATUS_LABEL[status]}
                  </button>
                ))}
                <button
                  type="button"
                  className="layer-status-option is-clear"
                  onClick={() => {
                    setLayerMenu(null);
                    editor.applyPatch(layerMenu.nodeId, { frameStatus: undefined });
                  }}
                >
                  无
                </button>
              </div>
            </div>
          )}
          <div className="page-menu-sep" />
          <button role="menuitem" onClick={() => { setLayerMenu(null); editor.selectAllWithSameFill(); }}>
            选择所有相同填充
          </button>
          <button role="menuitem" onClick={() => { setLayerMenu(null); editor.selectAllWithSameStroke(); }}>
            选择所有相同描边
          </button>
          <button role="menuitem" onClick={() => { setLayerMenu(null); editor.selectAllWithSameFont(); }}>
            选择所有相同字体
          </button>
          <button
            role="menuitem"
            disabled={!s.doc.nodes[layerMenu.nodeId].labelColor}
            onClick={() => { setLayerMenu(null); editor.selectAllWithSameLabelColor(); }}
          >
            选择所有相同颜色标签
          </button>
          <button
            role="menuitem"
            disabled={s.doc.nodes[layerMenu.nodeId].type !== 'text'}
            onClick={() => { setLayerMenu(null); editor.selectAllWithSameText(); }}
          >
            选择所有相同文本
          </button>
          <button
            role="menuitem"
            disabled={!(s.doc.nodes[layerMenu.nodeId].isComponent || s.doc.nodes[layerMenu.nodeId].componentOf)}
            onClick={() => { setLayerMenu(null); editor.selectAllInstances(); }}
          >
            选择所有实例
          </button>
          <button
            role="menuitem"
            disabled={Object.keys(s.doc.nodes[layerMenu.nodeId].instanceOverrides ?? {}).length === 0}
            onClick={() => { setLayerMenu(null); editor.resetAllOverrides(); }}
          >
            重置全部实例覆盖
          </button>
          <div className="page-menu-sep" />
          <button role="menuitem" onClick={() => { setLayerMenu(null); void copySelectionSvg(); }}>
            复制为 SVG
          </button>
          <button role="menuitem" onClick={() => { setLayerMenu(null); void copySelectionPng(); }}>
            复制为 PNG 2x
          </button>
          <button role="menuitem" onClick={() => { setLayerMenu(null); void copySelectionCss(); }}>
            复制为 CSS
          </button>
          <button
            role="menuitem"
            disabled={!layerMenu || s.doc.nodes[layerMenu.nodeId]?.children.length === 0}
            onClick={() => { setLayerMenu(null); void copySelectionCssTree(); }}
          >
            复制子树 CSS
          </button>
          <button
            role="menuitem"
            disabled={!layerMenu}
            onClick={() => { setLayerMenu(null); void copySelectionReact(); }}
          >
            复制为 React
          </button>
          <button
            role="menuitem"
            disabled={!layerMenu}
            onClick={() => { setLayerMenu(null); void copySelectionSwiftUi(); }}
          >
            复制为 SwiftUI
          </button>
          <button
            role="menuitem"
            disabled={!layerMenu}
            onClick={() => { setLayerMenu(null); void copySelectionCompose(); }}
          >
            复制为 Compose
          </button>
          <button role="menuitem" onClick={() => { setLayerMenu(null); window.dispatchEvent(new CustomEvent('groma:batch-rename')); }}>
            批量重命名…
          </button>
          {layerMenu && editor.canGoToMain(layerMenu.nodeId) ? (
            <button role="menuitem" onClick={() => { setLayerMenu(null); editor.goToMainComponent(); }}>
              跳到主组件
            </button>
          ) : null}
          <button role="menuitem" onClick={() => { setLayerMenu(null); window.dispatchEvent(new CustomEvent('groma:find-replace')); }}>
            查找与替换文本…<span className="page-menu-key">Ctrl+Shift+F</span>
          </button>
          <button
            role="menuitem"
            disabled={s.doc.nodes[layerMenu.nodeId].children.length === 0}
            onClick={() => { setLayerMenu(null); editor.selectChildrenOfSelection(); }}
          >
            选择容器内所有子层
          </button>
          <button role="menuitem" onClick={() => { setLayerMenu(null); editor.alignSelectionToPixelGrid(); }}>
            对齐到像素网格
          </button>
          <button
            role="menuitem"
            disabled={s.selectedIds.length < 2}
            onClick={() => { setLayerMenu(null); editor.tidySelected(); }}
          >
            整理所选图层
          </button>
          <button
            role="menuitem"
            disabled={s.selectedIds.length < 2}
            onClick={() => { setLayerMenu(null); editor.reverseSelectedOrder(); }}
          >
            反转图层顺序
          </button>
          <div className="page-menu-sep" />
          <button role="menuitem" onClick={() => { setLayerMenu(null); editor.moveSelectedToEdge('front'); }}>
            置于顶层<span className="page-menu-key">Ctrl+Shift+]</span>
          </button>
          <button role="menuitem" onClick={() => { setLayerMenu(null); editor.moveSelectedLayer(1); }}>
            上移一层<span className="page-menu-key">Ctrl+]</span>
          </button>
          <button role="menuitem" onClick={() => { setLayerMenu(null); editor.moveSelectedLayer(-1); }}>
            下移一层<span className="page-menu-key">Ctrl+[</span>
          </button>
          <button role="menuitem" onClick={() => { setLayerMenu(null); editor.moveSelectedToEdge('back'); }}>
            置于底层<span className="page-menu-key">Ctrl+Shift+[</span>
          </button>
          {(s.selectedIds.length > 1 || s.doc.nodes[layerMenu.nodeId].type === 'group' || s.doc.nodes[layerMenu.nodeId].type === 'boolean') && <div className="page-menu-sep" />}
          {s.selectedIds.length > 1 && (
            <button role="menuitem" onClick={() => { setLayerMenu(null); editor.groupSelected(); }}>
              成组<span className="page-menu-key">Ctrl+G</span>
            </button>
          )}
          {(s.doc.nodes[layerMenu.nodeId].type === 'group' || s.doc.nodes[layerMenu.nodeId].type === 'boolean') && (
            <button role="menuitem" onClick={() => { setLayerMenu(null); editor.ungroupSelected(); }}>
              {s.doc.nodes[layerMenu.nodeId].type === 'boolean' ? '解散布尔组' : '解散分组'}
            </button>
          )}
          {s.doc.nodes[layerMenu.nodeId].type === 'boolean' && (
            <button role="menuitem" onClick={() => { setLayerMenu(null); editor.vectorSelected('flatten'); }}>
              拍平为路径
            </button>
          )}
          <div className="page-menu-sep" />
          <button
            role="menuitem"
            onClick={() => {
              const node = s.doc.nodes[layerMenu.nodeId];
              setLayerMenu(null);
              if (node) editor.applyPatch(node.id, { visible: !node.visible });
            }}
          >
            {s.doc.nodes[layerMenu.nodeId].visible ? '隐藏图层' : '显示图层'}
          </button>
          <button
            role="menuitem"
            onClick={() => {
              const node = s.doc.nodes[layerMenu.nodeId];
              setLayerMenu(null);
              if (node) editor.applyPatch(node.id, { locked: !node.locked });
            }}
          >
            {s.doc.nodes[layerMenu.nodeId].locked ? '解锁图层' : '锁定图层'}
          </button>
          <button
            role="menuitem"
            className="is-danger"
            onClick={() => {
              setLayerMenu(null);
              editor.deleteSelected();
            }}
          >
            删除<span className="page-menu-key">Del</span>
          </button>
        </div>
      )}

      {menu && menuPage && (
        <div
          ref={menuRef}
          className="page-menu"
          style={{ left: menu.x, top: menu.y }}
          role="menu"
          aria-label={`${menuPage.name} 页面操作`}
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return;
            e.preventDefault();
            e.stopPropagation();
            const pageId = menuPage.id;
            setMenu(null);
            focusPage(pageId);
          }}
        >
          <button
            role="menuitem"
            onClick={() => {
              setMenu(null);
              beginRename(menuPage);
            }}
          >
            重命名<span className="page-menu-key">F2</span>
          </button>
          <button
            role="menuitem"
            onClick={() => {
              setMenu(null);
              const id = editor.duplicatePage(menuPage.id);
              if (id) focusPage(id);
            }}
          >
            复制页面<span className="page-menu-key">Ctrl+D</span>
          </button>
          <button
            role="menuitem"
            disabled={!canSetCover}
            title={canSetCover ? '用选中的顶层画板作为页面缩略图封面' : '先选中当前页的顶层画板'}
            onClick={() => {
              if (!canSetCover || !coverCandidate) return;
              setMenu(null);
              editor.setPageCover(menuPage.id, coverCandidate.id);
            }}
          >
            设为封面
          </button>
          {menuPage.coverNodeId && (
            <button
              role="menuitem"
              onClick={() => {
                setMenu(null);
                editor.setPageCover(menuPage.id, null);
              }}
            >
              清除封面
            </button>
          )}
          <button
            role="menuitem"
            onClick={() => {
              const template = savePageTemplate(s.doc, menuPage.id);
              if (template) {
                setTemplates(listPageTemplates());
                window.dispatchEvent(new CustomEvent('groma:toast', { detail: `已存为模板：${template.name}` }));
              }
              setMenu(null);
            }}
          >
            存为模板
          </button>
          <div className="page-menu-note">从模板新建</div>
          {templates.length === 0 ? (
            <div className="page-menu-note">还没有模板</div>
          ) : (
            templates.slice(0, 8).map((template) => (
              <div className="page-template-row" key={template.id}>
                <button
                  role="menuitem"
                  title={template.name}
                  onClick={() => {
                    const id = editor.addPageFromTemplate(template);
                    setMenu(null);
                    if (id) focusPage(id);
                  }}
                >
                  {template.name}
                </button>
                <button
                  type="button"
                  className="page-template-remove"
                  aria-label={`删除模板 ${template.name}`}
                  title="删除模板"
                  onClick={(event) => {
                    event.stopPropagation();
                    removePageTemplate(template.id);
                    setTemplates(listPageTemplates());
                  }}
                >
                  ×
                </button>
              </div>
            ))
          )}
          <button
            role="menuitem"
            className="is-danger"
            disabled={s.doc.pages.length <= 1}
            title={s.doc.pages.length <= 1 ? '至少保留一个页面' : '删除这个页面'}
            onClick={() => {
              if (s.doc.pages.length <= 1) return;
              setMenu(null);
              const pageIndex = s.doc.pages.findIndex((page) => page.id === menuPage.id);
              const focusId =
                menuPage.id === s.pageId
                  ? s.doc.pages[pageIndex + 1]?.id ?? s.doc.pages[pageIndex - 1]?.id ?? null
                  : s.pageId;
              editor.deletePage(menuPage.id);
              if (focusId) focusPage(focusId);
            }}
          >
            删除页面
          </button>
          {s.doc.pages.length <= 1 && <div className="page-menu-note">至少保留一个页面</div>}
        </div>
      )}
    </aside>
  );
}

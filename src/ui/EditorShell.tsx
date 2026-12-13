import { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { editor, getState, useEditor } from '../state/editor';
import { saveProject } from '../io/project';
import { saveProjectUi } from '../state/project-ui';
import { parseSvgDrawing } from '../io/importSvg';
import { applySvgImport } from '../io/applySvgImport';
import { strokeOutlineSupport } from '../core/strokeOutline';
import { TopBar } from './TopBar';
import { LeftPanel } from './LeftPanel';
import { RightPanel } from './RightPanel';
import { CanvasView } from './CanvasView';
import { StatusBar } from './StatusBar';
import { PrototypePlayer } from './PrototypePlayer';
import { RenameDialog } from './RenameDialog';
import { FindReplaceDialog } from './FindReplaceDialog';
import { NudgeDialog } from './NudgeDialog';
import { FontsDialog } from './FontsDialog';
import { BatchRenameDialog } from './BatchRenameDialog';
import { QuickActions } from './QuickActions';
import { PanelResizer, maxWidthFor, panelDefaults, usePanelWidths } from './PanelResizer';
import { ShortcutsDialog } from './ShortcutsDialog';
import { RULER } from '../render/draw';
import { screenToWorld } from '../core/viewport';
import { dropImagePaths, dropImagesToCanvas } from '../io/dropImages';
import { dropSvgPaths, dropTextPaths, isGromaProjectPath } from '../core/dropFiles';

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
}

export function EditorShell() {
  const s = useEditor();
  const { doc, projectId } = s;
  const [renameOpen, setRenameOpen] = useState(false);
  const [nudgeOpen, setNudgeOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [fontsOpen, setFontsOpen] = useState(false);
  const [batchRenameOpen, setBatchRenameOpen] = useState(false);
  const [dropActive, setDropActive] = useState(false);
  const [dropBusy, setDropBusy] = useState(false);
  const [dropGhost, setDropGhost] = useState<{ x: number; y: number } | null>(null);
  const dropSupported = useRef(false);
  const { widths: panelWidths, enable: enablePanelWidths, apply: setPanelWidth, reset: resetPanelWidth } = usePanelWidths();
  const [panelsHidden, setPanelsHidden] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => {
    enablePanelWidths(panelDefaults());
  }, [enablePanelWidths]);
  const opacityBuffer = useRef('');
  const opacityAt = useRef(0);
  const savedDocRef = useRef(doc);
  const savedProjectRef = useRef(projectId);

  // 右键菜单的「重命名图层」通过事件转进来，弹窗状态留在外壳。
  useEffect(() => {
    const onRename = () => {
      if (getState().selectedIds.length > 0) setRenameOpen(true);
    };
    const onNudge = () => setNudgeOpen(true);
    const onQuick = () => setQuickOpen(true);
    const onFind = () => setFindOpen(true);
    const onFonts = () => setFontsOpen(true);
    const onBatchRename = () => setBatchRenameOpen(true);
    window.addEventListener('groma:rename', onRename);
    window.addEventListener('groma:nudge', onNudge);
    window.addEventListener('groma:quick-actions', onQuick);
    window.addEventListener('groma:find-replace', onFind);
    window.addEventListener('groma:fonts', onFonts);
    window.addEventListener('groma:batch-rename', onBatchRename);
    return () => {
      window.removeEventListener('groma:rename', onRename);
      window.removeEventListener('groma:nudge', onNudge);
      window.removeEventListener('groma:quick-actions', onQuick);
      window.removeEventListener('groma:find-replace', onFind);
      window.removeEventListener('groma:fonts', onFonts);
      window.removeEventListener('groma:batch-rename', onBatchRename);
    };
  }, []);

  // 从系统拖入图片：Tauri 原生 drop 事件，落到画布时按落点居中插入图片图层。
  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;

    const placeTextDrops = (paths: string[], clientX: number, clientY: number) => {
      const svgPaths = dropSvgPaths(paths);
      const textPaths = dropTextPaths(paths);
      if (svgPaths.length === 0 && textPaths.length === 0) return;
      const state = getState();
      const rect = document.querySelector('.canvas-area canvas')?.getBoundingClientRect();
      const inside = rect && clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
      const point = inside
        ? screenToWorld(state.viewport, clientX - rect.left - RULER, clientY - rect.top - RULER)
        : screenToWorld(state.viewport, 0, 0);
      setDropBusy(true);
      void (async () => {
        try {
          let svgCount = 0;
          let textCount = 0;
          const total = svgPaths.length + textPaths.length;
          let index = 0;
          const slot = () => ({ x: point.x + (index % 4) * 24, y: point.y + (index % 4) * 24 });
          for (const svgPath of svgPaths) {
            const at = slot();
            index += 1;
            try {
              const source = await invoke<string>('groma_read_text_file', { path: svgPath });
              const parsed = parseSvgDrawing(source, svgPath.split(/[\\/]/).pop()?.replace(/\.svg$/i, '') || '拖入图形');
              if (parsed.frames.every((frame) => frame.children.length === 0)) throw new Error('SVG 里没有可导入的图形');
              const result = await applySvgImport(parsed, state.projectId, at);
              svgCount += result.count;
            } catch (error) {
              const message = error instanceof Error ? error.message : String(error);
              window.dispatchEvent(new CustomEvent('groma:toast', { detail: `拖入 SVG 失败：${message}` }));
            }
          }
          for (const textPath of textPaths) {
            const at = slot();
            index += 1;
            try {
              const source = await invoke<string>('groma_read_text_file', { path: textPath });
              if (editor.pasteText(source, at)) textCount += 1;
            } catch (error) {
              const message = error instanceof Error ? error.message : String(error);
              window.dispatchEvent(new CustomEvent('groma:toast', { detail: `拖入文本失败：${message}` }));
            }
          }
          if (svgCount > 0 || textCount > 0) {
            const parts = [svgCount > 0 ? `${svgCount} 个 SVG 图层` : '', textCount > 0 ? `${textCount} 个文本` : ''].filter(Boolean);
            window.dispatchEvent(new CustomEvent('groma:toast', { detail: `已拖入 ${parts.join(' · ')}（共 ${total} 个文件）` }));
          }
        } finally {
          if (!disposed) setDropBusy(false);
        }
      })();
    };

    const placeImages = (paths: string[], clientX: number, clientY: number) => {
      const images = dropImagePaths(paths);
      if (images.length === 0) {
        if (dropSvgPaths(paths).length > 0 || dropTextPaths(paths).length > 0) {
          placeTextDrops(paths, clientX, clientY);
          return;
        }
        if (paths.some((path) => isGromaProjectPath(path))) {
          window.dispatchEvent(new CustomEvent('groma:toast', { detail: '工程包请回欢迎页打开' }));
        } else if (paths.length > 0) {
          window.dispatchEvent(new CustomEvent('groma:toast', { detail: '支持拖入图片 / SVG / TXT / Markdown' }));
        }
        return;
      }
      const state = getState();
      if (!state.projectId) {
        window.dispatchEvent(new CustomEvent('groma:toast', { detail: '工程还没落盘，无法写入图片' }));
        return;
      }
      const rect = document.querySelector('.canvas-area canvas')?.getBoundingClientRect();
      const inside = rect && clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
      const point = inside
        ? screenToWorld(state.viewport, clientX - rect.left - RULER, clientY - rect.top - RULER)
        : screenToWorld(state.viewport, 0, 0);
      setDropBusy(true);
      void dropImagesToCanvas(state.projectId, images, point)
        .then((count) => {
          if (count > 0) {
            window.dispatchEvent(new CustomEvent('groma:toast', { detail: `已导入 ${count} 张图片` }));
          }
        })
        .catch((error: unknown) => {
          const message = error instanceof Error ? error.message : String(error);
          window.dispatchEvent(new CustomEvent('groma:toast', { detail: `导入图片失败：${message}` }));
        })
        .finally(() => {
          if (!disposed) setDropBusy(false);
        });
    };

    // 非原生入口（MCP / 自动化 / 测试）复用同一条落图链路。
    const onDropFiles = (event: Event) => {
      const detail = (event as CustomEvent<{ paths?: string[]; x?: number; y?: number }>).detail;
      if (!detail || !Array.isArray(detail.paths)) return;
      setDropActive(false);
      setDropGhost(null);
      placeImages(detail.paths, Number(detail.x ?? 0), Number(detail.y ?? 0));
    };
    window.addEventListener('groma:drop-files', onDropFiles);

    void (async () => {
      try {
        const { getCurrentWebview } = await import('@tauri-apps/api/webview');
        const stop = await getCurrentWebview().onDragDropEvent((event) => {
          const payload = event.payload;
          if (payload.type === 'enter' || payload.type === 'over') {
            const supported =
              payload.type === 'enter' &&
              (dropImagePaths(payload.paths).length > 0 ||
                dropSvgPaths(payload.paths).length > 0 ||
                dropTextPaths(payload.paths).length > 0);
            if (payload.type === 'enter') {
              dropSupported.current = supported;
              setDropActive(supported);
            } else {
              setDropActive(dropSupported.current);
            }
            const at = {
              x: payload.position.x / (window.devicePixelRatio || 1),
              y: payload.position.y / (window.devicePixelRatio || 1),
            };
            setDropGhost(dropSupported.current ? at : null);
            return;
          }
          dropSupported.current = false;
          setDropGhost(null);
          if (payload.type === 'leave') {
            setDropActive(false);
            return;
          }
          setDropActive(false);
          const dpr = window.devicePixelRatio || 1;
          placeImages(payload.paths ?? [], payload.position.x / dpr, payload.position.y / dpr);
        });
        if (disposed) stop();
        else unlisten = stop;
      } catch (error) {
        /* 非 Tauri 环境（测试/浏览器预览）没有拖放事件 */
        console.warn('拖放监听未注册', error);
      }
    })();
    return () => {
      disposed = true;
      window.removeEventListener('groma:drop-files', onDropFiles);
      unlisten?.();
    };
  }, []);

  // 自动保存：改动停下 600ms 后落盘，写前由 Rust 侧做快照。
  // 打开工程时 doc 与工程 id 都是初始值，直接跳过，避免“只打开一下就多一个版本”。
  // 失败不直接判死：按 0.5s→1s→2s→4s→8s 退避重试 5 次，仍失败才标红等用户点重试。
  useEffect(() => {
    if (!projectId) return;
    if (savedDocRef.current === doc && savedProjectRef.current === projectId) return;
    let alive = true;
    let attempt = 0;
    let timer = 0;
    editor.setSaveState('saving');
    const run = () => {
      saveProject(projectId, doc)
        .then(() => {
          if (!alive) return;
          savedDocRef.current = doc;
          savedProjectRef.current = projectId;
          editor.setSaveState('saved');
        })
        .catch((err) => {
          console.error('Groma 自动保存失败', err);
          if (!alive) return;
          attempt += 1;
          if (attempt > 5) {
            editor.setSaveState('error');
            window.dispatchEvent(
              new CustomEvent('groma:toast', { detail: '自动保存失败，点右下角“保存失败”可重试' }),
            );
            return;
          }
          timer = window.setTimeout(run, Math.min(8000, 500 * 2 ** (attempt - 1)));
        });
    };
    timer = window.setTimeout(run, 600);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [doc, projectId, s.saveNonce]);

  // 当前页与各页视口是界面状态，不写进设计文件；按工程记在本地，重开接着用。
  useEffect(() => {
    if (!projectId) return;
    const timer = window.setTimeout(() => {
      saveProjectUi(projectId, { pageId: s.pageId, viewports: s.viewports, clickAdditive: s.clickAdditive });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [projectId, s.pageId, s.viewports, s.clickAdditive]);

  useEffect(() => {
    const flush = () => {
      const current = getState();
      if (current.projectId) {
        saveProjectUi(current.projectId, {
          pageId: current.pageId,
          viewports: current.viewports,
          clickAdditive: current.clickAdditive,
        });
      }
    };
    window.addEventListener('beforeunload', flush);
    return () => window.removeEventListener('beforeunload', flush);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (getState().prototypeStartId) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === 's') {
        e.preventDefault();
        if (projectId) {
          // 先让正在编辑的字段失焦提交，再读取最新文档，避免边输入边 Ctrl+S 丢掉最后一次编辑。
          (document.activeElement as HTMLElement | null)?.blur?.();
          window.setTimeout(() => {
            const latest = getState().doc;
            editor.setSaveState('saving');
            saveProject(projectId, latest)
              .then(() => editor.setSaveState('saved'))
              .catch((err) => {
                console.error('Groma 保存失败', err);
                editor.setSaveState('error');
              });
          }, 0);
        }
        return;
      }

      if (isTyping(e.target)) return;

      if (e.key === '?' || (e.shiftKey && e.code === 'Slash')) {
        e.preventDefault();
        setShortcutsOpen((open) => !open);
        return;
      }

      if (e.shiftKey && e.key === 'Enter') {
        e.preventDefault();
        editor.selectParentLayer();
        return;
      }

      if (!mod && !e.altKey && !e.shiftKey && e.key === 'Enter' && getState().selectedIds.length === 1) {
        if (editor.selectChildLayer()) {
          e.preventDefault();
          return;
        }
        const only = getState().doc.nodes[getState().selectedIds[0]];
        if (only?.type === 'text' && !only.locked) {
          window.dispatchEvent(new CustomEvent('groma:edit-text', { detail: { id: only.id } }));
          e.preventDefault();
          return;
        }
      }

      if (!mod && !e.altKey && e.key === 'Tab' && getState().selectedIds.length === 1) {
        e.preventDefault();
        editor.selectSibling(e.shiftKey ? 'previous' : 'next');
        return;
      }

      if (!mod && e.key.startsWith('Arrow')) {
        e.preventDefault();
        const nudges = editor.getNudges();
        const step = e.shiftKey ? nudges.big : nudges.small;
        if (e.key === 'ArrowLeft') editor.nudgeSelected(-step, 0);
        else if (e.key === 'ArrowRight') editor.nudgeSelected(step, 0);
        else if (e.key === 'ArrowUp') editor.nudgeSelected(0, -step);
        else if (e.key === 'ArrowDown') editor.nudgeSelected(0, step);
        return;
      }

      if (mod) {
        if (e.code === 'Backslash' && !e.shiftKey) {
          e.preventDefault();
          setPanelsHidden((hidden) => !hidden);
        } else if (e.shiftKey && e.code === 'Backslash') {
          e.preventDefault();
          editor.toggleOutlineMode();
        } else if (e.shiftKey && key === 'r') {
          e.preventDefault();
          editor.pasteToReplace();
        } else if (e.shiftKey && e.code === 'BracketRight') {
          e.preventDefault();
          editor.moveSelectedToEdge('front');
        } else if (e.shiftKey && e.code === 'BracketLeft') {
          e.preventDefault();
          editor.moveSelectedToEdge('back');
        } else if (!e.shiftKey && e.code === 'BracketRight') {
          e.preventDefault();
          editor.moveSelectedLayer(1);
        } else if (!e.shiftKey && e.code === 'BracketLeft') {
          e.preventDefault();
          editor.moveSelectedLayer(-1);
        } else if (key === 'z') {
          e.preventDefault();
          if (e.shiftKey) editor.redo();
          else editor.undo();
        } else if (key === 'y') {
          e.preventDefault();
          editor.redo();
        } else if (key === 'a') {
          e.preventDefault();
          if (e.shiftKey) editor.selectInverse();
          else if (e.altKey) editor.selectSameType();
          else editor.selectAll();
        } else if (key === 'c' && e.altKey) {
          e.preventDefault();
          editor.copyStyle();
        } else if (key === 'v' && e.altKey) {
          e.preventDefault();
          editor.pasteStyle();
        } else if (key === 'c') {
          if (editor.copySelected()) e.preventDefault();
        } else if (key === 'x') {
          if (editor.copySelected()) {
            e.preventDefault();
            editor.deleteSelected();
          }
        } else if (key === 'v' && e.shiftKey) {
          if (editor.pasteClipboard(true)) e.preventDefault();
        } else if (key === 'v') {
          if (editor.pasteClipboard()) e.preventDefault();
        } else if (key === 'f' && e.shiftKey) {
          e.preventDefault();
          setFindOpen(true);
        } else if (key === '/') {
          e.preventDefault();
          setQuickOpen((open) => !open);
        } else if (key === 'd') {
          e.preventDefault();
          editor.duplicateSelected();
        } else if (key === 'r') {
          e.preventDefault();
          if (getState().selectedIds.length > 0) setRenameOpen(true);
        } else if (key === 'k' && e.altKey) {
          e.preventDefault();
          editor.createComponent();
        } else if (key === 'g') {
          e.preventDefault();
          if (e.shiftKey) editor.ungroupSelected();
          else editor.groupSelected();
        } else if (key === '=' || key === '+') {
          e.preventDefault();
          editor.setZoomPercent(Math.round(getState().viewport.scale * 125));
        } else if (key === '-') {
          e.preventDefault();
          editor.setZoomPercent(Math.round(getState().viewport.scale * 80));
        } else if (key === '0') {
          e.preventDefault();
          editor.setZoomPercent(100);
        }
        return;
      }

      // Figma 数字键不透明度：1–9 为 10%–90%，0 为 100%；快速连按两位得到 34% 这类精确值。
      if (!e.shiftKey && !e.altKey && /^[0-9]$/.test(key) && getState().selectedIds.length > 0) {
        e.preventDefault();
        const now = Date.now();
        const buffered = opacityBuffer.current;
        let percent: number;
        if (buffered && now - opacityAt.current < 700 && buffered.length === 1) {
          percent = Number(buffered + key);
          opacityBuffer.current = '';
        } else {
          percent = key === '0' ? 100 : Number(key) * 10;
          opacityBuffer.current = key;
        }
        opacityAt.current = now;
        editor.setSelectedOpacity(percent);
        return;
      }

      if (e.shiftKey) {
        if (e.code === 'Digit0') {
          e.preventDefault();
          editor.setZoomPercent(100);
        } else if (e.code === 'Digit1' || e.code === 'Digit2') {
          e.preventDefault();
          if (e.code === 'Digit2') editor.fitSelection();
          else editor.fitAll();
        } else if (key === 'r') {
          e.preventDefault();
          editor.rotateSelected(e.altKey ? 90 : -90);
        } else if (key === 'g') {
          e.preventDefault();
          editor.toggleLayoutGrids();
        } else if (key === 'a' && e.altKey) {
          e.preventDefault();
          editor.removeAutoLayoutSelected();
        } else if (key === 'a') {
          e.preventDefault();
          editor.addAutoLayoutSelected();
        } else if (key === 'h') {
          e.preventDefault();
          editor.flipSelected('x');
        } else if (key === 'v') {
          e.preventDefault();
          editor.flipSelected('y');
        } else if (key === 'k') {
          e.preventDefault();
          editor.setTool('slice');
        } else if (key === 'o') {
          e.preventDefault();
          if (editor.outlineStroke() === 0) {
            const node = getState().doc.nodes[getState().selectedIds[0] ?? ''];
            const reason = node ? strokeOutlineSupport(node).reason : '先选中一个图层';
            window.dispatchEvent(new CustomEvent('groma:toast', { detail: reason ?? '没有可转轮廓的描边' }));
          }
        }
        return;
      }

      if (key === 'm') editor.toggleClickAdditive();
      else if (key === 'v') editor.setTool('move');
      else if (key === 'f') editor.setTool('frame');
      else if (key === 's') editor.setTool('section');
      else if (key === 'r') editor.setTool('rect');
      else if (key === 'o') editor.setTool('ellipse');
      else if (key === 'l') editor.setTool('line');
      else if (key === 'a') editor.setTool('arrow');
      else if (key === 'g') editor.setTool('polygon');
      else if (key === 'y') editor.setTool('star');
      else if (key === 'p') editor.setTool(e.shiftKey ? 'pencil' : 'pen');
      else if (key === 'k') editor.setTool('scale');
      else if (key === 't') editor.setTool('text');
      else if (key === 'h') editor.setTool('hand');
      else if (key === 'i') editor.setTool(getState().tool === 'eyedropper' ? 'move' : 'eyedropper');
      else if (e.key === 'Escape') {
        if (getState().tool === 'eyedropper') editor.setTool('move');
        else editor.clearSelection();
      }
      else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        editor.deleteSelected();
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doc, projectId]);

  return (
    <div className="editor">
      <TopBar />
      <div
        className={`editor-body${panelsHidden ? ' is-panels-hidden' : ''}`}
        style={
          panelWidths
            ? ({ '--left-w': `${panelWidths.left}px`, '--right-w': `${panelWidths.right}px` } as React.CSSProperties)
            : undefined
        }
      >
        <LeftPanel />
        <PanelResizer
          side="left"
          width={panelWidths?.left ?? 216}
          max={panelWidths ? maxWidthFor('left', panelWidths) : 420}
          onChange={(value) => setPanelWidth('left', value)}
          onReset={() => resetPanelWidth('left')}
        />
        <main className="canvas-area">
          <CanvasView />
          {dropGhost ? (
            <div
              className="canvas-drop-ghost"
              style={{ left: dropGhost.x + 16, top: dropGhost.y + 14 }}
              aria-hidden="true"
            >
              <span className="canvas-drop-ghost-dot" />
              {dropBusy ? '正在导入…' : '松开导入'}
            </div>
          ) : null}
          {dropActive ? (
            <div className="canvas-drop-hint" aria-live="polite">
              <span className="canvas-drop-card">{dropBusy ? '正在导入…' : '松开导入图片 / SVG / 文本'}</span>
            </div>
          ) : null}
        </main>
        <PanelResizer
          side="right"
          width={panelWidths?.right ?? 260}
          max={panelWidths ? maxWidthFor('right', panelWidths) : 560}
          onChange={(value) => setPanelWidth('right', value)}
          onReset={() => resetPanelWidth('right')}
        />
        <RightPanel />
      </div>
      <StatusBar />
      {s.prototypeStartId && <PrototypePlayer />}
      {renameOpen && <RenameDialog onClose={() => setRenameOpen(false)} />}
  {findOpen && <FindReplaceDialog onClose={() => setFindOpen(false)} />}
      {nudgeOpen && <NudgeDialog onClose={() => setNudgeOpen(false)} />}
      {fontsOpen && <FontsDialog onClose={() => setFontsOpen(false)} />}
      {batchRenameOpen && <BatchRenameDialog onClose={() => setBatchRenameOpen(false)} />}
      {quickOpen && <QuickActions selectedIds={s.selectedIds} onClose={() => setQuickOpen(false)} />}
      {shortcutsOpen && <ShortcutsDialog onClose={() => setShortcutsOpen(false)} />}
    </div>
  );
}

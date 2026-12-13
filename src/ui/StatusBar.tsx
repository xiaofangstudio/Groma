import { editor, useEditor } from '../state/editor';
import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useCursor } from '../state/cursor';
import { countArtboards } from '../core/doc';
import { IconCursor, IconEye, IconEyeOff, IconGridLayout, IconLock, IconTrash, IconUnlock } from './icons';

export function StatusBar() {
  const s = useEditor();
  const cursor = useCursor();
  const page = s.doc.pages.find((p) => p.id === s.pageId) ?? s.doc.pages[0];
  const root = s.doc.nodes[page.rootId];
  const frames = root ? countArtboards(s.doc, root.id) : 0;
  const guideCount = page.guides?.length ?? 0;
  const selected = s.selectedId ? s.doc.nodes[s.selectedId] : null;
  // 真实进程常驻内存（RSS）。读不到就整项不渲染，绝不显示假数字。
  const [memMb, setMemMb] = useState(0);
  const [perfOn, setPerfOn] = useState(() => {
    try {
      return localStorage.getItem('groma.perfHud.v1') === '1';
    } catch {
      return false;
    }
  });
  const [perf, setPerf] = useState<{ fps: number; p95: number; max: number } | null>(null);
  useEffect(() => {
    if (!perfOn) {
      setPerf(null);
      return;
    }
    let raf = 0;
    let last = performance.now();
    let windowStart = last;
    let frames: number[] = [];
    const loop = (now: number) => {
      const delta = now - last;
      last = now;
      if (delta > 0 && delta < 250) frames.push(delta);
      if (now - windowStart >= 500) {
        if (frames.length > 0) {
          const sorted = [...frames].sort((a, b) => a - b);
          const avg = frames.reduce((sum, value) => sum + value, 0) / frames.length;
          const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 0;
          setPerf({
            fps: Math.round(1000 / Math.max(1, avg)),
            p95: Math.round(p95 * 10) / 10,
            max: Math.round((sorted[sorted.length - 1] ?? 0) * 10) / 10,
          });
        }
        frames = [];
        windowStart = now;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [perfOn]);
  const togglePerf = () => {
    setPerfOn((value) => {
      const next = !value;
      try {
        localStorage.setItem('groma.perfHud.v1', next ? '1' : '0');
      } catch {
        // 存储不可用时只保留本次会话
      }
      return next;
    });
  };
  useEffect(() => {
    let alive = true;
    const tick = () => {
      invoke<number>('process_memory_mb')
        .then((mb) => {
          if (alive && typeof mb === 'number' && mb > 0) setMemMb(mb);
        })
        .catch(() => {
          if (alive) setMemMb(0);
        });
    };
    tick();
    const timer = window.setInterval(tick, 3000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);
  const saveLabel = !s.projectId
    ? '未落盘'
    : s.saveState === 'saving'
      ? '保存中…'
      : s.saveState === 'error'
        ? '保存失败'
        : s.saveState === 'saved'
          ? '已保存'
          : '本地';

  return (
    <footer className="statusbar">
      <div className="status-left">
        <span className="status-page">{page.name}</span>
        <span className="status-sep" />
        <span>{frames} 个画板</span>
        {s.selectedIds.length > 1 ? (
          <>
            <span className="status-sep" />
            <span className="status-page">已选 {s.selectedIds.length} 个图层</span>
          </>
        ) : selected && (selected.type === 'frame' || selected.type === 'section' || selected.type === 'group' || selected.type === 'boolean') ? (
          <>
            <span className="status-sep" />
            <span className="status-page">{selected.name}</span>
          </>
        ) : null}
      </div>

      <div className="status-center">
        <span>X {cursor ? cursor.x : '—'}</span>
        <span>Y {cursor ? cursor.y : '—'}</span>
      </div>

      <div className="status-right">
        <button
          type="button"
          className={`status-pixel-btn${s.clickAdditive ? ' is-on' : ''}`}
          title={s.clickAdditive ? '关闭连选：恢复单击替换选区' : '开启连选：逐个单击图层累加选区（M）'}
          aria-label={s.clickAdditive ? '关闭连选模式' : '开启连选模式'}
          aria-pressed={s.clickAdditive}
          onClick={() => editor.toggleClickAdditive()}
        >
          <IconCursor size={12} />
          <span>连选</span>
        </button>
        <button
          type="button"
          className={`status-pixel-btn${s.pixelGrid ? ' is-on' : ''}`}
          title={s.pixelGrid ? '关闭像素网格' : '显示像素网格（放大到 600% 后可见）'}
          aria-label={s.pixelGrid ? '关闭像素网格' : '显示像素网格'}
          onClick={() => editor.togglePixelGrid()}
        >
          <IconGridLayout size={12} />
          <span>像素</span>
        </button>
        <button
          type="button"
          className={`status-pixel-btn${s.outlineMode ? ' is-on' : ''}`}
          title={s.outlineMode ? '关闭轮廓视图（Ctrl+Shift+\\）' : '轮廓视图：只显示轮廓，不铺填充与效果（Ctrl+Shift+\\）'}
          aria-label={s.outlineMode ? '关闭轮廓视图' : '开启轮廓视图'}
          aria-pressed={s.outlineMode}
          onClick={() => editor.toggleOutlineMode()}
        >
          <IconEye size={12} />
          <span>轮廓</span>
        </button>
        {guideCount > 0 ? (
          <span className="status-guides">
            <span className="status-guide-count">{guideCount} 条参考线</span>
            <span className="status-guide-colors" role="group" aria-label="参考线颜色">
              {['#F2B705', '#2563EB', '#DC2626', '#16A34A'].map((color) => (
                <button
                  key={color}
                  type="button"
                  className={`status-guide-color${(s.doc.guideColor ?? '#F2B705') === color ? ' is-on' : ''}`}
                  style={{ '--swatch': color } as CSSProperties}
                  title={`参考线颜色 ${color}`}
                  aria-label={`参考线颜色 ${color}`}
                  aria-pressed={(s.doc.guideColor ?? '#F2B705') === color}
                  onClick={() => editor.setGuideColor(color)}
                />
              ))}
            </span>
            <button
              type="button"
              className={`status-guide-btn${s.guidesVisible ? '' : ' is-off'}`}
              title={s.guidesVisible ? '隐藏参考线' : '显示参考线'}
              aria-label={s.guidesVisible ? '隐藏参考线' : '显示参考线'}
              onClick={() => editor.toggleGuidesVisible()}
            >
              {s.guidesVisible ? <IconEye size={12} /> : <IconEyeOff size={12} />}
            </button>
            <button
              type="button"
              className={`status-guide-btn${s.guidesLocked ? ' is-on' : ''}`}
              title={s.guidesLocked ? '解锁参考线' : '锁定参考线'}
              aria-label={s.guidesLocked ? '解锁参考线' : '锁定参考线'}
              onClick={() => editor.toggleGuidesLocked()}
            >
              {s.guidesLocked ? <IconLock size={12} /> : <IconUnlock size={12} />}
            </button>
            <button
              type="button"
              className="status-guide-btn"
              title="清空本页参考线"
              aria-label="清空本页参考线"
              onClick={() => editor.clearGuides()}
            >
              <IconTrash size={12} />
            </button>
          </span>
        ) : null}
        <button
          type="button"
          className={`status-pixel-btn status-fps${perfOn ? ' is-on' : ''}`}
          title={
            perfOn && perf
              ? `界面帧率 ${perf.fps} FPS · p95 ${perf.p95}ms · 最慢 ${perf.max}ms（每 0.5 秒刷新）`
              : '显示界面帧率与 p95 帧时间'
          }
          aria-label={perfOn ? '关闭性能面板' : '打开性能面板'}
          aria-pressed={perfOn}
          onClick={togglePerf}
        >
          <span>{perfOn && perf ? `${perf.fps} FPS · ${perf.p95}ms` : '性能'}</span>
        </button>
        {s.saveState === 'error' ? (
          <button
            type="button"
            className="status-save is-error"
            title="自动保存失败，点击重试"
            onClick={() => editor.retrySave()}
          >
            {saveLabel} · 重试
          </button>
        ) : (
          <span className="status-save">{saveLabel}</span>
        )}
        {memMb > 0 ? (
          <span className="status-mem" title="整个应用进程树的常驻内存（RSS，含 WebView2 子进程），每 3 秒刷新">
            内存 {memMb} MB
          </span>
        ) : null}
        <span className="status-zoom">{Math.round(s.viewport.scale * 100)}%</span>
      </div>
    </footer>
  );
}

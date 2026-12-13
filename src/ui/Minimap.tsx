import { useEffect, useMemo, useRef, useState } from 'react';
import { editor, useEditor } from '../state/editor';
import { drawMinimapBase, drawMinimapViewport, pageContentBounds } from '../render/draw';
import {
  centerViewportAt,
  minimapFit,
  minimapToWorld,
  minimapViewportRect,
  visibleWorldRect,
} from '../render/minimap';
import { subscribeImages } from '../io/images';
import { PageThumbnail } from './PageThumbnail';

const MAP_W = 152;
const MAP_H = 100;
const STORAGE_KEY = 'groma:minimap';

/**
 * 画布右下角小地图：整页缩排 + 视口框。
 * 底图按 doc 身份缓存，平移/缩放只重贴底图 + 画视口框，不重画整页。
 */
export function Minimap({ viewW, viewH }: { viewW: number; viewH: number }) {
  const s = useEditor();
  const mapRef = useRef<HTMLCanvasElement>(null);
  const baseRef = useRef<HTMLCanvasElement | null>(null);
  const dirtyRef = useRef(true);
  const dragging = useRef(false);
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const [assetTick, setAssetTick] = useState(0);
  const page = s.doc.pages.find((p) => p.id === s.pageId) ?? s.doc.pages[0];

  useEffect(() => subscribeImages(() => setAssetTick((tick) => tick + 1)), []);

  const content = useMemo(() => pageContentBounds(s.doc, page), [s.doc, page]);
  const fit = useMemo(
    () => (content ? minimapFit(content, MAP_W, MAP_H, 8, 10) : null),
    [content],
  );

  useEffect(() => {
    dirtyRef.current = true;
  }, [s.doc, page, assetTick]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !on || !fit) return;
    const dpr = window.devicePixelRatio || 1;
    let base = baseRef.current;
    if (!base) {
      base = document.createElement('canvas');
      baseRef.current = base;
    }
    if (dirtyRef.current) {
      drawMinimapBase(base, s.doc, page, MAP_W, MAP_H, dpr);
      dirtyRef.current = false;
    }
    if (map.width !== base.width) map.width = base.width;
    if (map.height !== base.height) map.height = base.height;
    const ctx = map.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, map.width, map.height);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawMinimapViewport(
      ctx,
      MAP_W,
      MAP_H,
      minimapViewportRect(fit, visibleWorldRect(s.viewport, viewW, viewH)),
    );
  }, [s.doc, page, s.viewport, viewW, viewH, on, fit, assetTick]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.key.toLowerCase() !== 'm') return;
      if ((event.target as HTMLElement | null)?.closest?.('input, textarea, [contenteditable="true"]')) return;
      event.preventDefault();
      setOn((value) => {
        const next = !value;
        try {
          localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
        } catch {
          // 存不了也不影响本次会话。
        }
        return next;
      });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // 内容比视口大不到 2.2 倍时没有导航价值，自动收起（也避免盖住右下角画布）；
  // Shift+M 只管用户自己的开关心愿。
  const autoHide = Boolean(
    content && content.w < Math.max(1, viewW) * 2.2 && content.h < Math.max(1, viewH) * 2.2,
  );
  if (!on || autoHide) return null;

  const navigate = (clientX: number, clientY: number) => {
    const map = mapRef.current;
    if (!map || !fit) return;
    const rect = map.getBoundingClientRect();
    const point = minimapToWorld(fit, clientX - rect.left, clientY - rect.top);
    editor.setViewport(centerViewportAt(s.viewport, point.x, point.y, viewW, viewH));
  };

  // 画布太窄时小地图会盖住内容，先让位；窗口拉宽后自动回来。
  if (viewW < 420) return null;

  return (
    <div className="minimap" role="group" aria-label="小地图">
      {content ? (
        <canvas
          ref={mapRef}
          className="minimap-canvas"
          width={MAP_W * 2}
          height={MAP_H * 2}
          style={{ width: MAP_W, height: MAP_H }}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            dragging.current = true;
            event.currentTarget.setPointerCapture(event.pointerId);
            navigate(event.clientX, event.clientY);
          }}
          onPointerMove={(event) => {
            if (dragging.current) navigate(event.clientX, event.clientY);
          }}
          onPointerUp={() => {
            dragging.current = false;
          }}
          onPointerCancel={() => {
            dragging.current = false;
          }}
        />
      ) : (
        <div className="minimap-empty">本页还没有画板</div>
      )}
      {s.doc.pages.length > 1 && (
        <div className="minimap-pages" role="tablist" aria-label="切换页面">
          {s.doc.pages.map((item, index) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={item.id === page.id}
              className={`minimap-page${item.id === page.id ? ' is-on' : ''}`}
              title={item.name}
              onClick={() => editor.setPage(item.id)}
            >
              <PageThumbnail
                doc={s.doc}
                page={item}
                active={item.id === page.id}
                index={index}
                width={38}
                height={24}
                className="minimap-thumb"
              />
              <span>{index + 1}</span>
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        className="minimap-close"
        title="隐藏小地图 · Shift+M"
        aria-label="隐藏小地图"
        onClick={() => {
          setOn(false);
          try {
            localStorage.setItem(STORAGE_KEY, '0');
          } catch {
            // 同上。
          }
        }}
      >
        ×
      </button>
    </div>
  );
}

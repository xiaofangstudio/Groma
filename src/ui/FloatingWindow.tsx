import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useFocusTrap } from './useFocusTrap';
import type { ReactNode } from 'react';

export interface FloatSize {
  w: number;
  h: number;
}

interface FloatingWindowProps {
  /** 记住位置与尺寸的键，同一面板下次打开回到上次的地方 */
  storageKey: string;
  title: string;
  subtitle?: string;
  /** 标题栏右侧、关闭按钮左侧的操作 */
  actions?: ReactNode;
  onClose?: () => void;
  defaultSize: FloatSize;
  minSize?: FloatSize;
  /** 逐个打开时向右下错开，避免完全重叠 */
  cascade?: number;
  className?: string;
  children: ReactNode;
}

interface Geometry {
  x: number;
  y: number;
  w: number;
  h: number;
}

const EDGE = 6;
const INSET = 8;
let zCounter = 140;

function readGeometry(key: string, size: FloatSize, cascade: number): Geometry {
  const fit = {
    w: Math.min(size.w, window.innerWidth - INSET * 2),
    h: Math.min(size.h, window.innerHeight - INSET * 2),
  };
  const fallback: Geometry = {
    x: Math.max(INSET, Math.round((window.innerWidth - fit.w) / 2) + cascade * 26),
    y: Math.max(INSET, Math.round((window.innerHeight - fit.h) / 2) + cascade * 26),
    ...fit,
  };
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<Geometry>;
    if (![parsed.x, parsed.y, parsed.w, parsed.h].every((value) => typeof value === 'number' && Number.isFinite(value))) {
      return fallback;
    }
    return {
      x: parsed.x!,
      y: parsed.y!,
      w: parsed.w!,
      h: parsed.h!,
    };
  } catch {
    return fallback;
  }
}

function clampGeometry(geo: Geometry, min: FloatSize): Geometry {
  const maxW = Math.max(280, window.innerWidth - INSET * 2);
  const maxH = Math.max(200, window.innerHeight - INSET * 2);
  const w = Math.min(Math.max(geo.w, Math.min(min.w, maxW)), maxW);
  const h = Math.min(Math.max(geo.h, Math.min(min.h, maxH)), maxH);
  const x = Math.min(Math.max(INSET, geo.x), Math.max(INSET, window.innerWidth - w - INSET));
  const y = Math.min(Math.max(INSET, geo.y), Math.max(INSET, window.innerHeight - h - INSET));
  return { x, y, w, h };
}

function isInteractive(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest('button, input, select, textarea, a, label, [role="slider"], [contenteditable="true"]'));
}

/**
 * 生产力软件里的浮动窗口：不铺遮罩、不挡画布，标题区域可拖动，四边与四角可拉伸，
 * 位置尺寸按 storageKey 记住。内容里的弹窗卡片照旧渲染，只把外层壳换掉。
 */
export function FloatingWindow({
  storageKey,
  title,
  subtitle,
  actions,
  onClose,
  defaultSize,
  minSize,
  cascade = 0,
  className,
  children,
}: FloatingWindowProps) {
  const min = minSize ?? { w: 320, h: 180 };
  const [geo, setGeo] = useState<Geometry>(() => clampGeometry(readGeometry(storageKey, defaultSize, cascade), min));
  const [z, setZ] = useState(() => (zCounter += 1));
  const [restore, setRestore] = useState<Geometry | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(rootRef);
  const dragRef = useRef<{ mode: string; startX: number; startY: number; base: Geometry } | null>(null);
  const geoRef = useRef(geo);
  geoRef.current = geo;
  const maximized = restore !== null;

  useLayoutEffect(() => {
    // 第一次布局后按真实视口再钳一次，防止上次在小窗口存的尺寸撑出屏幕
    setGeo((current) => clampGeometry(current, min));
  }, [min.w, min.h]);

  useEffect(() => {
    const onResize = () => setGeo((current) => clampGeometry(current, min));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [min.w, min.h]);

  useEffect(() => {
    const persist = () => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(geoRef.current));
      } catch {
        /* 隐私模式写不进去就只保留本次会话 */
      }
    };
    const timer = window.setTimeout(persist, 400);
    return () => window.clearTimeout(timer);
  }, [geo, storageKey]);

  function begin(mode: string, event: React.PointerEvent<HTMLElement>) {
    event.preventDefault();
    const base = geoRef.current;
    dragRef.current = { mode, startX: event.clientX, startY: event.clientY, base };
    const target = event.currentTarget;
    try {
      target.setPointerCapture(event.pointerId);
    } catch {
      /* 合成事件忽略 */
    }
    const move = (native: PointerEvent) => {
      const current = dragRef.current;
      if (!current) return;
      const dx = native.clientX - current.startX;
      const dy = native.clientY - current.startY;
      const baseGeo = current.base;
      let next: Geometry = { ...baseGeo };
      if (current.mode === 'move') {
        next.x = baseGeo.x + dx;
        next.y = baseGeo.y + dy;
      } else {
        if (current.mode.includes('e')) next.w = baseGeo.w + dx;
        if (current.mode.includes('s')) next.h = baseGeo.h + dy;
        if (current.mode.includes('w')) {
          next.w = baseGeo.w - dx;
          next.x = baseGeo.x + dx;
        }
        if (current.mode.includes('n')) {
          next.h = baseGeo.h - dy;
          next.y = baseGeo.y + dy;
        }
        if (next.w < min.w) {
          if (current.mode.includes('w')) next.x -= min.w - next.w;
          next.w = min.w;
        }
        if (next.h < min.h) {
          if (current.mode.includes('n')) next.y -= min.h - next.h;
          next.h = min.h;
        }
      }
      setGeo(clampGeometry(next, min));
    };
    const end = () => {
      dragRef.current = null;
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', end);
      target.removeEventListener('pointercancel', end);
      try {
        localStorage.setItem(storageKey, JSON.stringify(geoRef.current));
      } catch {
        /* 忽略 */
      }
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', end);
    target.addEventListener('pointercancel', end);
  }

  function toggleMaximize() {
    if (restore) {
      setGeo(clampGeometry(restore, min));
      setRestore(null);
      return;
    }
    setRestore(geoRef.current);
    setGeo({ x: INSET, y: INSET, w: window.innerWidth - INSET * 2, h: window.innerHeight - INSET * 2 });
  }

  const handles: Array<{ mode: string; style: React.CSSProperties }> = [
    { mode: 'n', style: { top: 0, left: EDGE, right: EDGE, height: EDGE, cursor: 'ns-resize' } },
    { mode: 's', style: { bottom: 0, left: EDGE, right: EDGE, height: EDGE, cursor: 'ns-resize' } },
    { mode: 'w', style: { left: 0, top: EDGE, bottom: EDGE, width: EDGE, cursor: 'ew-resize' } },
    { mode: 'e', style: { right: 0, top: EDGE, bottom: EDGE, width: EDGE, cursor: 'ew-resize' } },
    { mode: 'nw', style: { left: 0, top: 0, width: 12, height: 12, cursor: 'nwse-resize' } },
    { mode: 'ne', style: { right: 0, top: 0, width: 12, height: 12, cursor: 'nesw-resize' } },
    { mode: 'sw', style: { left: 0, bottom: 0, width: 12, height: 12, cursor: 'nesw-resize' } },
    { mode: 'se', style: { right: 0, bottom: 0, width: 14, height: 14, cursor: 'nwse-resize' } },
  ];

  return createPortal(
    <div
      ref={rootRef}
      className={`float-window${className ? ` ${className}` : ''}`}
      style={{ left: geo.x, top: geo.y, width: geo.w, height: geo.h, zIndex: z }}
      role="dialog"
      aria-label={title}
      onPointerDownCapture={() => {
        if (zCounter === z) return;
        zCounter += 1;
        setZ(zCounter);
      }}
      onPointerDown={(event) => {
        if (dragRef.current || maximized) return;
        if (!(event.target instanceof Element) || !event.target.closest('.float-head')) return;
        if (isInteractive(event.target)) return;
        begin('move', event);
      }}
    >
      <div
        className="float-head"
        onDoubleClick={(event) => {
          if (event.target instanceof Element && event.target.closest('button')) return;
          toggleMaximize();
        }}
      >
        <div className="float-head-text">
          <div className="float-title">{title}</div>
          {subtitle ? <div className="float-sub">{subtitle}</div> : null}
        </div>
        <div className="float-head-actions">
          {actions}
          <button
            type="button"
            className="float-win-btn"
            title={maximized ? '还原窗口' : '最大化'}
            aria-label={maximized ? '还原窗口' : '最大化'}
            onClick={toggleMaximize}
          >
            {maximized ? (
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                <rect x="1" y="3" width="7" height="7" rx="1" fill="none" stroke="currentColor" strokeWidth="1.2" />
                <path d="M4 3V2.2A1.2 1.2 0 0 1 5.2 1H10a1 1 0 0 1 1 1v4.8A1.2 1.2 0 0 1 9.8 8H9" fill="none" stroke="currentColor" strokeWidth="1.2" />
              </svg>
            ) : (
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                <rect x="1.6" y="1.6" width="8.8" height="8.8" rx="1.2" fill="none" stroke="currentColor" strokeWidth="1.2" />
              </svg>
            )}
          </button>
          {onClose ? (
            <button type="button" className="float-win-btn float-close" title="关闭" aria-label={`关闭${title}`} onClick={onClose}>
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                <path d="M2 2l8 8M10 2l-8 8" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            </button>
          ) : null}
        </div>
      </div>
      <div className="float-window-body">{children}</div>
      {handles.map((handle) => (
        <span
          key={handle.mode}
          className={`float-resize float-resize-${handle.mode}`}
          style={handle.style}
          onPointerDown={(event) => {
            event.stopPropagation();
            begin(handle.mode, event);
          }}
        />
      ))}
      <span className="float-resize-grip" aria-hidden="true" />
    </div>,
    document.body,
  );
}

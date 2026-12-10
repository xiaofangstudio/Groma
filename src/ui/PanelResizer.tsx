import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

const STORAGE_KEY = 'groma.panel-widths.v1';

export interface PanelWidths {
  left: number;
  right: number;
}

interface Limits {
  min: number;
  max: number;
}

const LIMITS: Record<keyof PanelWidths, Limits> = {
  left: { min: 180, max: 420 },
  right: { min: 220, max: 560 },
};

/** 画布保底宽度，面板再宽也不许把画布压到看不见。 */
const MIN_CANVAS = 240;
/** 两条分隔条与面板边线的宽度预留。 */
const CHROME = 14;

function readWidths(): PanelWidths | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PanelWidths>;
    if (!Number.isFinite(parsed.left) || !Number.isFinite(parsed.right)) return null;
    return fitWidths({
      left: Number(parsed.left),
      right: Number(parsed.right),
    });
  } catch {
    return null;
  }
}

function clamp(value: number, limits: Limits): number {
  return Math.round(Math.min(limits.max, Math.max(limits.min, value)));
}

/** 按当前视口把两侧宽度收进合法区间：先压右栏，再压左栏，保证画布 ≥ MIN_CANVAS。 */
export function fitWidths(widths: PanelWidths, viewport = window.innerWidth): PanelWidths {
  let left = clamp(widths.left, LIMITS.left);
  let right = clamp(widths.right, LIMITS.right);
  const overflow = left + right + MIN_CANVAS + CHROME - viewport;
  if (overflow > 0) {
    const takeRight = Math.min(overflow, Math.max(0, right - LIMITS.right.min));
    right -= takeRight;
    const rest = overflow - takeRight;
    if (rest > 0) left = Math.max(LIMITS.left.min, left - rest);
  }
  return { left: Math.round(left), right: Math.round(right) };
}

/** 某一侧在当前视口和对侧宽度下允许的最大值。 */
export function maxWidthFor(side: keyof PanelWidths, widths: PanelWidths, viewport = window.innerWidth): number {
  const other = side === 'left' ? widths.right : widths.left;
  const room = viewport - other - MIN_CANVAS - CHROME;
  return Math.max(LIMITS[side].min, Math.min(LIMITS[side].max, Math.floor(room)));
}

/** 左右面板宽度：拖拽调宽、双击复位、方向键微调；写入 localStorage，下次打开保持。 */
export function usePanelWidths() {
  const [widths, setWidths] = useState<PanelWidths | null>(() => readWidths());

  const apply = useCallback((side: keyof PanelWidths, value: number) => {
    setWidths((current) => {
      if (!current) return current;
      const next = fitWidths({ ...current, [side]: value });
      if (next[side] === current[side]) return current;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* 存不下就只在本次会话生效 */
      }
      return next;
    });
  }, []);

  // 窗口变窄时把两侧一起收回来，避免画布被挤成一条缝。
  const ready = widths !== null;
  useEffect(() => {
    if (!ready) return;
    const onResize = () => {
      setWidths((current) => {
        if (!current) return current;
        const next = fitWidths(current);
        if (next.left === current.left && next.right === current.right) return current;
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          /* 忽略 */
        }
        return next;
      });
    };
    window.addEventListener('resize', onResize);
    onResize();
    return () => window.removeEventListener('resize', onResize);
  }, [ready]);

  const reset = useCallback((side: keyof PanelWidths) => {
    setWidths((current) => {
      if (!current) return current;
      const next = { ...current, [side]: panelDefaults()[side] };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* 忽略 */
      }
      return next;
    });
  }, []);

  const enable = useCallback((initial: PanelWidths) => {
    setWidths((current) => current ?? initial);
  }, []);

  return { widths, enable, apply, reset };
}

export function panelDefaults(): PanelWidths {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: number) => {
    const raw = style.getPropertyValue(name).trim();
    const parsed = Number.parseFloat(raw);
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : fallback;
  };
  return { left: read('--left-w', 216), right: read('--right-w', 260) };
}

interface PanelResizerProps {
  side: keyof PanelWidths;
  width: number;
  max: number;
  onChange: (value: number) => void;
  onReset: () => void;
}

/**
 * 面板分隔条：6px 热区，悬停高亮一条 1px 线；拖动时全屏列宽光标。
 * 支持键盘：左右方向键 ±8px，Shift ±32px，Home/Enter 复位。
 */
export function PanelResizer({ side, width, max, onChange, onReset }: PanelResizerProps) {
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ startX: number; startWidth: number; pointerId: number } | null>(null);
  const limits = { min: LIMITS[side].min, max: Math.max(LIMITS[side].min, max) };

  useEffect(() => {
    if (!dragging) return;
    document.body.classList.add('is-resizing-panel');
    return () => document.body.classList.remove('is-resizing-panel');
  }, [dragging]);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    drag.current = { startX: e.clientX, startWidth: width, pointerId: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    onChange(d.startWidth + (side === 'left' ? dx : -dx));
  };

  const finish = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointerId !== e.pointerId) return;
    drag.current = null;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };

  return (
    <div
      className={`panel-resizer panel-resizer-${side}${dragging ? ' is-dragging' : ''}`}
      role="separator"
      aria-orientation="vertical"
      aria-label={side === 'left' ? '调整左侧面板宽度' : '调整右侧面板宽度'}
      aria-valuenow={width}
      aria-valuemin={limits.min}
      aria-valuemax={limits.max}
      tabIndex={0}
      title="拖动调整宽度，双击复位"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
      onDoubleClick={onReset}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 32 : 8;
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          onChange(width + (side === 'left' ? -step : step));
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          onChange(width + (side === 'left' ? step : -step));
        } else if (e.key === 'Enter' || e.key === 'Home') {
          e.preventDefault();
          onReset();
        }
      }}
    />
  );
}

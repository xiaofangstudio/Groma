import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { hexToHsv, hslToRgb, hsvToHex, hsvToRgb, normalizeHex, rgbToHsl, rgbToHsv } from '../core/color';
import type { Hsv } from '../core/color';

const POPOVER_WIDTH = 232;
const RECENT_KEY = 'groma.recentColors';
const MAX_RECENT = 10;

function loadRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string').slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

let recentCache: string[] | null = null;

function getRecent(): string[] {
  if (!recentCache) recentCache = loadRecent();
  return recentCache;
}

export function pushRecentColor(hex: string): string[] {
  const value = normalizeHex(hex);
  if (!value) return getRecent();
  const next = [value, ...getRecent().filter((item) => item !== value)].slice(0, MAX_RECENT);
  recentCache = next;
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* 本地存储不可用时只保留内存态 */
  }
  return next;
}

export function recentColors(): string[] {
  return getRecent();
}

interface ColorPopoverProps {
  anchor: DOMRect;
  color: string;
  opacity?: number;
  onPreview?: (hex: string) => void;
  onCommit: (hex: string) => void;
  onOpacity?: (value: number) => void;
  onClose: () => void;
}

function ratioOf(element: HTMLElement, clientX: number, clientY: number): { x: number; y: number } {
  const rect = element.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width))),
    y: Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height))),
  };
}

/** 纸感取色浮层：饱和度/明度面板 + 色相条 + 透明度 + HEX + 最近使用。 */
export function ColorPopover({ anchor, color, opacity, onPreview, onCommit, onOpacity, onClose }: ColorPopoverProps) {
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(color));
  const [hexDraft, setHexDraft] = useState(color.toUpperCase());
  const [mode, setMode] = useState<'hex' | 'rgb' | 'hsl'>('hex');
  const [alpha, setAlpha] = useState(opacity ?? 1);
  const [recent, setRecent] = useState<string[]>(() => getRecent());
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const hsvRef = useRef<Hsv>(hsv);
  const alphaRef = useRef<number>(opacity ?? 1);

  const currentHex = hsvToHex(hsv);

  useEffect(() => {
    const next = hexToHsv(color);
    hsvRef.current = next;
    setHsv(next);
    setHexDraft(color.toUpperCase());
  }, [color]);

  useEffect(() => {
    alphaRef.current = opacity ?? 1;
    setAlpha(opacity ?? 1);
  }, [opacity]);

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const height = box.offsetHeight;
    let left = anchor.left;
    let top = anchor.bottom + 6;
    if (top + height > window.innerHeight - 8) top = Math.max(8, anchor.top - height - 6);
    left = Math.min(Math.max(8, left), Math.max(8, window.innerWidth - box.offsetWidth - 8));
    setPos({ left, top });
  }, [anchor, mode]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (boxRef.current?.contains(target)) return;
      if (target instanceof Element && target.closest('.color-swatch')) return;
      onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    const onScroll = () => onClose();
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [onClose]);

  /** 预览只改本地面板与色块，提交才落到工程，避免拖一次写一堆撤销。 */
  function setColor(next: Hsv, commit: boolean) {
    hsvRef.current = next;
    setHsv(next);
    const hex = hsvToHex(next);
    setHexDraft(hex);
    if (!commit) {
      onPreview?.(hex);
      return;
    }
    onCommit(hex);
    setRecent(pushRecentColor(hex));
  }

  function startDrag(
    element: HTMLElement | null,
    event: React.PointerEvent<HTMLDivElement>,
    onMove: (ratio: { x: number; y: number }) => void,
    onEnd: () => void,
  ) {
    if (!element) return;
    event.preventDefault();
    try {
      element.setPointerCapture(event.pointerId);
    } catch {
      /* 合成事件或指针已释放时忽略 */
    }
    const handle = (native: PointerEvent) => onMove(ratioOf(element, native.clientX, native.clientY));
    const finish = () => {
      element.removeEventListener('pointermove', handle);
      element.removeEventListener('pointerup', finish);
      element.removeEventListener('pointercancel', finish);
      onEnd();
    };
    onMove(ratioOf(element, event.clientX, event.clientY));
    element.addEventListener('pointermove', handle);
    element.addEventListener('pointerup', finish);
    element.addEventListener('pointercancel', finish);
  }

  const style = {
    left: pos?.left ?? anchor.left,
    top: pos?.top ?? anchor.bottom + 6,
    width: POPOVER_WIDTH,
    visibility: pos ? ('visible' as const) : ('hidden' as const),
  };

  const rgbValue = hsvToRgb(hsv);
  const hslValue = rgbToHsl(rgbValue);

  /** 数字通道失焦才提交；非法输入回填当前值，不写历史。 */
  function commitChannel(axis: 'r' | 'g' | 'b' | 'h' | 's' | 'l', raw: string, input: HTMLInputElement) {
    const fallback =
      axis === 'r' ? rgbValue.r : axis === 'g' ? rgbValue.g : axis === 'b' ? rgbValue.b : axis === 'h' ? hslValue.h : axis === 's' ? hslValue.s * 100 : hslValue.l * 100;
    const parsed = Number(raw.trim());
    if (!Number.isFinite(parsed)) {
      input.value = String(Math.round(fallback));
      return;
    }
    if (axis === 'r' || axis === 'g' || axis === 'b') {
      const value = Math.max(0, Math.min(255, Math.round(parsed)));
      input.value = String(value);
      setColor(rgbToHsv({ ...rgbValue, [axis]: value }), true);
      return;
    }
    const max = axis === 'h' ? 360 : 100;
    const value = Math.max(0, Math.min(max, Math.round(parsed)));
    input.value = String(value);
    const next = { ...hslValue, [axis]: axis === 'h' ? value : value / 100 };
    setColor(rgbToHsv(hslToRgb(next)), true);
  }

  function channelInput(axis: 'r' | 'g' | 'b' | 'h' | 's' | 'l', label: string, max: number, value: number) {
    return (
      <label className="color-pop-channel" key={`${mode}-${axis}-${currentHex}`}>
        <input
          defaultValue={String(Math.round(value))}
          inputMode="numeric"
          aria-label={`${label} 通道`}
          maxLength={max}
          onFocus={(event) => event.currentTarget.select()}
          onBlur={(event) => commitChannel(axis, event.currentTarget.value, event.currentTarget)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
            if (event.key === 'Escape') {
              event.currentTarget.value = String(Math.round(value));
              event.currentTarget.blur();
            }
          }}
        />
        <span aria-hidden="true">{label}</span>
      </label>
    );
  }

  return createPortal(
    <div className="color-popover" ref={boxRef} style={style} role="dialog" aria-label="取色器">
      <div
        className="color-sv"
        style={{ background: `hsl(${hsv.h}, 100%, 50%)` }}
        onPointerDown={(event) =>
          startDrag(
            event.currentTarget,
            event,
            ({ x, y }) => {
              const base = hsvRef.current;
              setColor({ h: base.h, s: x, v: 1 - y }, false);
            },
            () => setColor(hsvRef.current, true),
          )
        }
      >
        <span className="color-sv-white" />
        <span className="color-sv-black" />
        <span
          className="color-sv-cursor"
          style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: currentHex }}
        />
      </div>
      <div
        className="color-hue"
        role="slider"
        tabIndex={0}
        aria-label="色相"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(hsv.h)}
        onPointerDown={(event) =>
          startDrag(
            event.currentTarget,
            event,
            ({ x }) => {
              const base = hsvRef.current;
              setColor({ h: x * 360, s: base.s, v: Math.max(base.v, 0.001) }, false);
            },
            () => setColor(hsvRef.current, true),
          )
        }
        onKeyDown={(event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          const step = event.shiftKey ? 10 : 1;
          const h = (hsvRef.current.h + (event.key === 'ArrowRight' ? step : -step) + 360) % 360;
          setColor({ h, s: hsvRef.current.s, v: Math.max(hsvRef.current.v, 0.001) }, true);
        }}
      >
        <span className="color-hue-thumb" style={{ left: `${(hsv.h / 360) * 100}%` }} />
      </div>
      {onOpacity ? (
        <div className="color-pop-row">
          <div
            className="color-alpha-track"
            role="slider"
            tabIndex={0}
            aria-label="不透明度"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(alpha * 100)}
            onPointerDown={(event) =>
              startDrag(
                event.currentTarget,
                event,
                ({ x }) => {
                  const next = Math.round(x * 100) / 100;
                  alphaRef.current = next;
                  setAlpha(next);
                  onOpacity(next);
                },
                () => {
                  onCommit(hsvToHex(hsvRef.current));
                  setRecent(pushRecentColor(hsvToHex(hsvRef.current)));
                },
              )
            }
            onKeyDown={(event) => {
              if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
              event.preventDefault();
              const next = Math.max(0, Math.min(1, alphaRef.current + (event.key === 'ArrowRight' ? 0.01 : -0.01)));
              alphaRef.current = next;
              setAlpha(next);
              onOpacity(next);
            }}
          >
            <span className="color-alpha-checker" />
            <span className="color-alpha-fill" style={{ background: `linear-gradient(to right, rgba(0,0,0,0), ${currentHex})` }} />
            <span className="color-alpha-thumb" style={{ left: `${alpha * 100}%` }} />
          </div>
          <input
            className="color-pop-alpha"
            value={String(Math.round(alpha * 100))}
            inputMode="numeric"
            aria-label="不透明度百分比"
            onChange={(event) => {
              const next = Math.max(0, Math.min(100, Number(event.target.value.replace(/[^\d.]/g, '')) || 0)) / 100;
              alphaRef.current = next;
              setAlpha(next);
              onOpacity(next);
            }}
            onBlur={() => {
              onCommit(hsvToHex(hsvRef.current));
              setRecent(pushRecentColor(hsvToHex(hsvRef.current)));
            }}
          />
          <span className="color-pop-unit">%</span>
        </div>
      ) : null}
      <div className="color-pop-modes" role="tablist" aria-label="颜色数值格式">
        {(['hex', 'rgb', 'hsl'] as const).map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={mode === item}
            className={`color-pop-mode ${mode === item ? 'is-on' : ''}`}
            onClick={() => setMode(item)}
          >
            {item.toUpperCase()}
          </button>
        ))}
      </div>
      {mode === 'hex' ? (
        <div className="color-pop-row">
          <input
            className="color-pop-hex"
            value={hexDraft}
            spellCheck={false}
            aria-label="十六进制色值"
            onChange={(event) => setHexDraft(event.target.value.toUpperCase())}
            onFocus={(event) => event.currentTarget.select()}
            onBlur={() => {
              const next = normalizeHex(hexDraft);
              if (!next) {
                setHexDraft(currentHex);
                return;
              }
              setColor(hexToHsv(next), true);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
              if (event.key === 'Escape') {
                setHexDraft(currentHex);
                event.currentTarget.blur();
              }
            }}
          />
          <span className="color-pop-hint">HEX</span>
        </div>
      ) : (
        <div className="color-pop-channels">
          {mode === 'rgb'
            ? [
                channelInput('r', 'R', 3, rgbValue.r),
                channelInput('g', 'G', 3, rgbValue.g),
                channelInput('b', 'B', 3, rgbValue.b),
              ]
            : [
                channelInput('h', 'H', 3, hslValue.h),
                channelInput('s', 'S', 3, hslValue.s * 100),
                channelInput('l', 'L', 3, hslValue.l * 100),
              ]}
        </div>
      )}
      <div className="color-recent" aria-label="最近使用颜色">
        {recent.length === 0 ? (
          <span className="color-recent-empty">用过的颜色会存这里</span>
        ) : (
          recent.map((item) => (
            <button
              key={item}
              type="button"
              className="color-recent-item"
              title={item}
              style={{ background: item }}
              onClick={() => setColor(hexToHsv(item), true)}
            />
          ))
        )}
      </div>
    </div>,
    document.body,
  );
}

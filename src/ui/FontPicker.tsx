import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { availableFonts, filterFonts, localFontFamilies, mergeLocalFonts, orderByRecent, primaryFamily, rememberRecentFont, readRecentFonts } from '../core/fontCatalog';

interface FontPickerProps {
  /** 当前字体族（可能带回退链）。 */
  value?: string;
  disabled?: boolean;
  onPick: (family: string | undefined) => void;
}

/** 字体挑选：可搜索、可键盘选、每行用真实字体预览，和 Figma 的字体菜单对齐。 */
export function FontPicker({ value, disabled, onPick }: FontPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [anchor, setAnchor] = useState({ top: 0, left: 0, width: 292 });
  const rootRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const [fonts, setFonts] = useState(() => availableFonts());
  useEffect(() => {
    let alive = true;
    void localFontFamilies().then((local) => {
      if (alive && local.length > 0) setFonts(mergeLocalFonts(local));
    });
    return () => {
      alive = false;
    };
  }, []);
  const [recent, setRecent] = useState<string[]>(() => readRecentFonts());
  const filtered = useMemo(() => filterFonts(fonts, query), [fonts, query]);
  const rows = useMemo(
    () => (query.trim() ? filtered : orderByRecent(filtered, recent)),
    [filtered, query, recent],
  );
  const current = primaryFamily(value);

  // 面板会裁剪子元素，弹层必须挂到 body 上按视口定位。
  useLayoutEffect(() => {
    if (!open) return;
    const trigger = rootRef.current?.getBoundingClientRect();
    if (!trigger) return;
    const width = Math.min(292, window.innerWidth - 16);
    const left = Math.max(8, Math.min(trigger.right - width, window.innerWidth - width - 8));
    // 弹层最高 360，靠近窗口底部时要往上翻，别让列表底部和「检查缺失字体」被切掉。
    const top = Math.max(8, Math.min(trigger.bottom + 4, window.innerHeight - 368));
    setAnchor({ top, left, width });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || popRef.current?.contains(target)) return;
      setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [open]);

  useEffect(() => {
    if (active < 0) return;
    const node = listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    node?.scrollIntoView({ block: 'nearest' });
  }, [active, rows.length]);

  const commit = (family: string | undefined) => {
    onPick(family);
    if (family) setRecent(rememberRecentFont(family));
    setOpen(false);
  };

  const custom = query.trim() && !rows.some((item) => item.family.toLowerCase() === query.trim().toLowerCase())
    ? query.trim()
    : '';

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      setOpen(false);
      return;
    }
    const total = rows.length + (custom ? 1 : 0);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((index) => (total === 0 ? 0 : (index + 1) % total));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((index) => (total === 0 ? 0 : (index - 1 + total) % total));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (active < rows.length) commit(rows[active]?.family);
      else if (custom) commit(custom);
    }
  };

  return (
    <div className="font-picker" ref={rootRef}>
      <button
        type="button"
        className={`font-trigger${open ? ' is-open' : ''}`}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={current ? `当前字体：${current}` : '使用系统默认字体'}
        onClick={() => setOpen((state) => !state)}
      >
        <span className="font-trigger-name" style={{ fontFamily: current || undefined }}>
          {current || '系统默认'}
        </span>
        <span className="font-trigger-caret" aria-hidden>▾</span>
      </button>
      {open
        ? createPortal(
            <div
              className="font-popover"
              role="dialog"
              aria-label="选择字体"
              ref={popRef}
              style={{ top: anchor.top, left: anchor.left, width: anchor.width }}
            >
          <input
            ref={inputRef}
            className="font-search"
            value={query}
            placeholder="搜索字体，中英文都行"
            aria-label="搜索字体"
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
          />
          <div className="font-list" role="listbox" ref={listRef}>
            <button
              type="button"
              className={`font-row${current ? '' : ' is-active'}`}
              role="option"
              aria-selected={!current}
              onClick={() => commit(undefined)}
            >
              <span className="font-row-name">系统默认</span>
              <span className="font-row-note">Segoe UI / 微软雅黑 回退</span>
            </button>
            {rows.map((item, index) => (
              <button
                key={item.family}
                type="button"
                data-index={index}
                className={`font-row${index === active ? ' is-active' : ''}${item.family === current ? ' is-current' : ''}`}
                role="option"
                aria-selected={item.family === current}
                onMouseEnter={() => setActive(index)}
                onClick={() => commit(item.family)}
              >
                <span className="font-row-name" style={{ fontFamily: `"${item.family}"` }}>
                  {item.family}
                </span>
                <span className="font-row-sample" style={{ fontFamily: `"${item.family}"` }} aria-hidden>
                  Aa 永字
                </span>
                <span className="font-row-note">{item.note ?? ''}</span>
              </button>
            ))}
            {custom ? (
              <button
                type="button"
                data-index={rows.length}
                className={`font-row font-row-custom${active === rows.length ? ' is-active' : ''}`}
                onClick={() => commit(custom)}
              >
                <span className="font-row-name">使用「{custom}」</span>
                <span className="font-row-note">缺失回退系统字体</span>
              </button>
            ) : null}
            {rows.length === 0 && !custom ? <div className="font-empty">没有匹配的字体</div> : null}
          </div>
          <button
            type="button"
            className="font-footer"
            onClick={() => {
              setOpen(false);
              window.dispatchEvent(new CustomEvent('groma:fonts'));
            }}
          >
            检查缺失字体，整篇替换…
          </button>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

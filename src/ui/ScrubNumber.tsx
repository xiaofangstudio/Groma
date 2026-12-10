import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { evalEquation } from '../core/numeric';

interface ScrubNumberProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  decimals?: number;
  unit?: string;
  label?: string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  onChange: (value: number) => void;
  onReset?: () => void;
  onBeginScrub?: () => void;
  onEndScrub?: () => void;
}

function clampStep(value: number, min: number, max: number, step: number, decimals: number): number {
  const stepped = Math.round(value / step) * step;
  const clamped = Math.min(max, Math.max(min, stepped));
  return Number(clamped.toFixed(decimals));
}

function stepDecimals(step: number): number {
  const text = String(step);
  return text.includes('.') ? text.split('.')[1].length : 0;
}

/**
 * 输入框里的算式与右栏几何字段同一套规则（core/numeric.ts）：
 * `120+40`、`300/2`、`+10`、`*2`、`x/2+6` 都能算，`x` 代表当前值。
 * 不是算式时按普通数字解析。
 */
export function parseNumberInput(raw: string, base = 0): number | null {
  const text = raw.replace(/[×✕]/g, '*').replace(/[÷]/g, '/').trim();
  if (!text) return null;
  const equation = evalEquation(text, base);
  if (equation !== null) return equation;
  if (!/^[+\-]?[\d.,\s]+$/.test(text)) return null;
  const plain = Number(text.replace(/,/g, '.'));
  return Number.isFinite(plain) ? plain : null;
}

/**
 * 无滑条数值输入：单击输入，按住左右拖动改值，鼠标悬停为 ew-resize。
 * 拖动期间只触发一次 beginScrub/endScrub，整段拖动合成一步撤销。
 */
export function ScrubNumber({
  value,
  min = -1e6,
  max = 1e6,
  step = 1,
  decimals,
  unit,
  label,
  ariaLabel,
  disabled,
  className,
  onChange,
  onReset,
  onBeginScrub,
  onEndScrub,
}: ScrubNumberProps) {
  const precision = decimals ?? stepDecimals(step);
  const format = (n: number) => n.toFixed(precision).replace(/\.0+$/, '');
  const [draft, setDraft] = useState(format(value));
  const [scrubbing, setScrubbing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLLabelElement>(null);
  const wheelEnd = useRef(0);
  const drag = useRef<{ startX: number; startValue: number; pointerId: number; started: boolean } | null>(null);
  const txn = useRef(false);

  useEffect(() => {
    setDraft(format(value));
  }, [value, precision]);

  // 滚轮微调：指针停在数值框上滚一格走一个 step（Shift ×10，Alt ×0.1）。
  // 只在数值框上拦截，别的地方滚轮仍然滚面板。
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onWheel = (event: WheelEvent) => {
      if (disabled) return;
      if (event.target !== inputRef.current) return;
      event.preventDefault();
      const direction = event.deltaY > 0 ? -1 : 1;
      const unit = step * (event.shiftKey ? 10 : event.altKey ? 0.1 : 1);
      const next = clampStep(value + direction * unit, min, max, step, precision);
      if (next === value) return;
      beginTxn();
      onChange(next);
      if (wheelEnd.current) window.clearTimeout(wheelEnd.current);
      wheelEnd.current = window.setTimeout(() => {
        wheelEnd.current = 0;
        endTxn();
      }, 400);
    };
    root.addEventListener('wheel', onWheel, { passive: false });
    return () => root.removeEventListener('wheel', onWheel);
  }, [value, min, max, step, precision, disabled]);

  useEffect(
    () => () => {
      if (wheelEnd.current) window.clearTimeout(wheelEnd.current);
    },
    [],
  );

  const beginTxn = () => {
    if (txn.current) return;
    txn.current = true;
    onBeginScrub?.();
  };
  const endTxn = () => {
    if (!txn.current) return;
    txn.current = false;
    onEndScrub?.();
  };

  function commit(raw: string) {
    const n = parseNumberInput(raw, value);
    if (n === null) {
      setDraft(format(value));
      return;
    }
    const next = clampStep(n, min, max, step, precision);
    setDraft(format(next));
    if (next !== value) onChange(next);
  }

  function startScrub(e: ReactPointerEvent<HTMLLabelElement>) {
    if (disabled || e.button !== 0) return;
    drag.current = { startX: e.clientX, startValue: value, pointerId: e.pointerId, started: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function moveScrub(e: ReactPointerEvent<HTMLLabelElement>) {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    if (!d.started) {
      if (Math.abs(dx) < 4) return;
      d.started = true;
      setScrubbing(true);
      inputRef.current?.blur();
      window.getSelection()?.removeAllRanges();
      beginTxn();
      document.body.classList.add('is-scrubbing-number');
    }
    e.preventDefault();
    const speed = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
    const next = clampStep(d.startValue + (dx / 2) * speed, min, max, step, precision);
    setDraft(format(next));
    if (next !== value) onChange(next);
  }

  function endScrub(e: ReactPointerEvent<HTMLLabelElement>) {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    drag.current = null;
    if (d.started) {
      endTxn();
      setScrubbing(false);
      document.body.classList.remove('is-scrubbing-number');
      inputRef.current?.blur();
    } else {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  }

  const rootClass = `scrub-number${scrubbing ? ' is-scrubbing' : ''}${className ? ` ${className}` : ''}`;

  return (
    <label
      ref={rootRef}
      className={rootClass}
      title={disabled ? undefined : '单击输入数值（支持 120+40、300/2 这类算式）；按住左右拖动调整；滚轮微调；Shift ×10，Alt ×0.1'}
      onPointerDown={startScrub}
      onPointerMove={moveScrub}
      onPointerUp={endScrub}
      onPointerCancel={endScrub}
    >
      {label ? <span className="scrub-number-label">{label}</span> : null}
      <input
        ref={inputRef}
        className="scrub-number-input"
        type="text"
        inputMode="decimal"
        value={draft}
        disabled={disabled}
        aria-label={ariaLabel ?? label ?? '数值'}
        spellCheck={false}
        onDoubleClick={() => {
          if (onReset) onReset();
          inputRef.current?.blur();
        }}
        onFocus={() => {
          inputRef.current?.select();
        }}
        onBlur={(e) => {
          commit(e.currentTarget.value);
          endTxn();
        }}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft(raw);
          const n = Number(raw.replace(',', '.'));
          if (!raw.trim() || raw === '-' || raw === '.' || raw === '-.' || !Number.isFinite(n)) return;
          const next = clampStep(n, min, max, step, precision);
          if (next !== value) {
            beginTxn();
            onChange(next);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            setDraft(format(value));
            e.currentTarget.blur();
          }
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const delta = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : e.altKey ? 0.1 : 1);
            const next = clampStep(value + delta, min, max, step, precision);
            setDraft(format(next));
            if (next !== value) {
              beginTxn();
              onChange(next);
            }
          }
        }}
      />
      {unit ? <span className="scrub-number-unit">{unit}</span> : null}
    </label>
  );
}

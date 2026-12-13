import { Fragment, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { editor, useEditor } from '../state/editor';
import { assetTotalBytes, formatBytes, getAssetDataUrl, getImageProjectId, importImageAsset } from '../io/images';
import { exportTextFile, loadProject, openUrl } from '../io/project';
import { styleTokensCss, styleTokensJson } from '../io/tokens';
import type { AutoLayout, BlendMode, CodeConnect, ComponentProperty, Constraints, Effect, GromaDoc, OverlaySettings, LayoutAlign, LayoutGrid, LayoutJustify, Paint, PaintStop, SceneNode, StrokeAlign, StrokeCap, StrokeJoin, StrokeWidthStop, StyleKind } from '../core/types';
import { defaultAutoLayout, supportsAutoLayout } from '../core/autoLayout';
import { nextLayoutGrid } from '../core/layoutGrid';
import { exportGridTokens, importGridTokens } from '../core/gridTokens';
import { defaultOverlaySettings, overlayBackgrounds, overlayDestinationIds, overlayPositions, prototypeActionLabels } from '../core/overlay';
import { IMAGE_ADJUST_PRESETS, hasImageAdjust, imageAdjustOf, type ImageAdjust, type ImageAdjustKey } from '../core/imageAdjust';
import { STYLE_KIND_LABEL, canCreateStyle, orderedStyles, splitStyleName, styleMatchesNode } from '../core/styles';
import type { StyleKey } from '../core/style';
import { nodeCss } from '../core/css';
import { nodeCompose, nodeSwiftUI } from '../core/codegen';
import { ResponsivePreview } from './ResponsivePreview';
import { InspectorTabProvider, InspectorTabs, TabPane, InspectorEmpty, inspectorTabMeta, INSPECTOR_TABS, type InspectorTab } from './inspector/InspectorTabs';
import { evalEquation } from '../core/numeric';
import { collectSelectionColors } from '../core/selectionColors';
import { copyText } from './clipboard';
import { ColorPopover } from './ColorPicker';
import { ScrubNumber } from './ScrubNumber';
import { FontPicker } from './FontPicker';
import { FONT_WEIGHTS, isFamilyMissing, nearestWeight, primaryFamily } from '../core/fontCatalog';
import { DEFAULT_BACKGROUND_BLUR, DEFAULT_DROP_SHADOW, DEFAULT_INNER_SHADOW, DEFAULT_LAYER_BLUR, DEFAULT_NOISE, activeEffects } from '../core/effects';
import {
  GLASS_FEATHER_PRESETS,
  MATERIAL_BLENDS,
  MATERIAL_PRESET_DEFINITIONS,
  MAX_MATERIAL_LAYERS,
  createMaterialLayer,
  glassFeather,
  materialDefinition,
  type MaterialKind,
  type MaterialLayer,
} from '../core/materials';
import { codeConnectForNode, unknownCodeConnectTokens } from '../core/codeConnect';
import { parseCodeConnectSource, parseCodeConnectStorybook } from '../core/codeConnectSource';
import {
  addGradientStop,
  isGradientPaint,
  linearAngle,
  paintPreview,
  removeGradientStop,
  rotateLinearGradient,
  toGradientPaint,
  toSolidPaint,
  updateGradientStops,
} from '../core/paint';
import { isPatternPaint, PATTERN_KINDS, toPatternPaint } from '../core/pattern';
import { dashForKind, dashKind, formatDash, parseDashInput, type DashKind } from '../core/stroke';
import { WIDTH_PROFILE_PRESETS, widthProfilePreset } from '../core/strokeProfile';
import { strokeOutlineSupport } from '../core/strokeOutline';
import { strokeSideWidth, strokeSideWidthsOf, strokeSidesOf, STROKE_SIDES } from '../core/strokeSides';
import { countSharedPenVertices, reversePenContour } from '../core/pen';
import { maskEligibility, maskNeedsPixels, maskRenderType } from '../core/mask';
import { cropPercent, imageCropOf, isFullImageCrop } from '../core/image';
import { usePenAnchorSelection } from '../state/pen-selection';
import { absolutePosition, absoluteRect, selectionBounds, topLevelSelection } from '../core/geometry';
import { countArtboards } from '../core/doc';
import { lintDoc, lintFixFor, lintSummary, LINT_KIND_LABEL } from '../core/lint';
import { unusedStyles, unusedVariables } from '../core/designHygiene';
import { framesInPage, nearestFrame } from '../core/prototype';
import { libraryComponents, variantFacets, variantLabel, variantMatchesFacet, variantOptions, variantPropertyNames, variantSetOf } from '../core/variants';
import { componentSourceState, componentTransferIssues, type ComponentSourceState } from '../core/library';
import { ancestorInstance, instancePath, instancesOfMain, overrideLabels } from '../core/instance';
import { componentPropertyOwner, instancePropertyValue, propertiesForInstance } from '../core/componentProperties';
import { activeModeId, canBindVariable, effectiveVariableModes, VARIABLE_PROP_LABEL, variableBindingProps, variableById, variableCollections, variableTypeLabel, variableValue, type VariableProp } from '../core/variables';
import { cornerRadiiOf, cornerSmoothingOf, type CornerRadii } from '../core/corners';
import { addFill, fillLabel, moveFill, removeFill, toggleFillVisible, updateFill } from '../core/fills';
import {
  IconAlignBottom,
  IconAlignHCenter,
  IconAlignJustify,
  IconAlignLeft,
  IconAlignRight,
  IconAlignTop,
  IconAlignVCenter,
  IconBoolean,
  IconStrikethrough,
  IconUnderline,
  IconChevronLeft,
  IconChevronRight,
  IconChevronUp,
  IconChevronDown,
  IconClose,
  IconComponent,
  IconDistributeH,  IconDistributeV,
  IconFlowHorizontal,
  IconFlowVertical,
  IconGridLayout,
  IconRefresh,
  IconEllipse,
  IconEye,
  IconEyeOff,
  IconPath,
  IconFrame,
  IconGroup,
  IconImage,
  IconPage,
  IconPlay,
  IconPlus,
  IconRect,
  IconSection,
  IconSlice,
  IconText,
  IconTrash,
  IconUngroup,
} from './icons';

function fmt(n: number): string {
  return String(Math.round(n * 100) / 100);
}

const BOOLEAN_OP_OPTIONS: Array<{ op: 'union' | 'subtract' | 'intersect' | 'exclude'; label: string }> = [
  { op: 'union', label: '并集' },
  { op: 'subtract', label: '差集' },
  { op: 'intersect', label: '交集' },
  { op: 'exclude', label: '排除' },
];

interface NumFieldProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  mixed?: boolean;
  onCommit: (n: number) => void;
}

function NumField({ label, value, min = -1e6, max = 1e6, disabled, mixed, onCommit }: NumFieldProps) {
  const [draft, setDraft] = useState(mixed ? '混合' : fmt(value));
  const [scrubbing, setScrubbing] = useState(false);
  const skip = useRef(false);
  const editing = useRef(false);
  const focusValue = useRef(value);
  const inputRef = useRef<HTMLInputElement>(null);
  const drag = useRef<{ startX: number; startValue: number; pointerId: number; started: boolean; ownsScrub: boolean } | null>(null);

  useEffect(() => {
    setDraft(mixed ? '混合' : fmt(value));
  }, [value, mixed]);

  function commit(raw: string) {
    if (skip.current) {
      skip.current = false;
      setDraft(mixed ? '混合' : fmt(value));
      return;
    }
    if (!raw.trim() || raw.trim() === '混合') {
      setDraft(mixed ? '混合' : fmt(value));
      return;
    }
    if (mixed && /[+\-*/^()xX]|mixed/i.test(raw)) {
      setDraft('混合');
      return;
    }
    const equation = evalEquation(raw, value);
    const n = equation ?? Number(raw.replace(',', '.'));
    if (!Number.isFinite(n)) {
      setDraft(mixed ? '混合' : fmt(value));
      return;
    }
    const clamped = Math.min(max, Math.max(min, n));
    setDraft(fmt(clamped));
    if (clamped !== value || mixed) onCommit(clamped);
  }

  function startScrub(e: ReactPointerEvent<HTMLLabelElement>) {
    if (disabled || mixed || e.button !== 0) return;
    drag.current = { startX: e.clientX, startValue: value, pointerId: e.pointerId, started: false, ownsScrub: false };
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
      editor.beginScrub();
      d.ownsScrub = true;
      document.body.classList.add('is-scrubbing-number');
    }
    e.preventDefault();
    const speed = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
    const next = Math.round(Math.min(max, Math.max(min, d.startValue + (dx / 2) * speed)) * 100) / 100;
    setDraft(fmt(next));
    if (next !== value) onCommit(next);
  }

  function endScrub(e: ReactPointerEvent<HTMLLabelElement>) {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    drag.current = null;
    if (d.started) {
      if (d.ownsScrub) {
        editor.endScrub();
        d.ownsScrub = false;
      }
      setScrubbing(false);
      document.body.classList.remove('is-scrubbing-number');
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  }

  return (
    <label
      className={`field scrub-field${scrubbing ? ' is-scrubbing' : ''}${mixed ? ' is-mixed' : ''}`}
      title={disabled ? undefined : mixed ? '多个图层值不同；输入数值统一设置' : '左右拖动调整；↑↓ 微调；Shift ×10，Alt ×0.1；可输算式 +10 / *2 / ^2 / (x/2)+6；右键复制当前值'}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const text = fmt(value);
        copyText(text).then((ok) =>
          window.dispatchEvent(new CustomEvent('groma:toast', { detail: ok ? `已复制 ${label} ${text}` : '复制失败' })),
        );
      }}
      onPointerDown={startScrub}
      onPointerMove={moveScrub}
      onPointerUp={endScrub}
      onPointerCancel={endScrub}
    >
      <span className="field-label">{label}</span>
      <input
        ref={inputRef}
        className="field-input"
        type="text"
        inputMode="decimal"
        value={draft}
        disabled={disabled}
        spellCheck={false}
        placeholder={mixed ? '混合' : undefined}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft(raw);
          if (!editing.current) return;
          const n = Number(raw.replace(',', '.'));
          if (!raw.trim() || raw === '-' || raw === '.' || raw === '-.') return;
          // 算式（+10 / *2 / (x/2)+6 / Mixed+100）只在失焦或回车时结算，避免边输边把当前值改小。
          if (/[+\-*/^()xX]|mixed/i.test(raw.trim())) return;
          if (Number.isFinite(n) && n >= min && n <= max && (mixed || n !== value)) onCommit(n);
        }}
        onFocus={(e) => {
          if (disabled) return;
          editing.current = true;
          focusValue.current = value;
          editor.beginScrub();
          e.currentTarget.select();
        }}
        onBlur={(e) => {
          commit(e.currentTarget.value);
          if (editing.current) {
            editing.current = false;
            editor.endScrub();
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            if (editing.current && !mixed) onCommit(focusValue.current);
            skip.current = true;
            setDraft(mixed ? '混合' : fmt(focusValue.current));
            e.currentTarget.blur();
          }
          if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !mixed) {
            e.preventDefault();
            const step = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
            const direction = e.key === 'ArrowUp' ? 1 : -1;
            const next = Math.round(Math.min(max, Math.max(min, value + step * direction)) * 100) / 100;
            setDraft(fmt(next));
            if (next !== value) onCommit(next);
          }
        }}
      />
    </label>
  );
}

function normalizeHex(raw: string): string | null {
  let h = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(h)) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  return `#${h.toUpperCase()}`;
}

function ColorField({
  color,
  opacity,
  disabled,
  onCommit,
  onOpacity,
}: {
  color: string;
  opacity?: number;
  disabled?: boolean;
  onCommit: (hex: string) => void;
  onOpacity?: (value: number) => void;
}) {
  const [draft, setDraft] = useState(color.toUpperCase());
  const [alpha, setAlpha] = useState(String(Math.round((opacity ?? 1) * 100)));
  const [picker, setPicker] = useState<DOMRect | null>(null);
  useEffect(() => setDraft(color.toUpperCase()), [color]);
  useEffect(() => setAlpha(String(Math.round((opacity ?? 1) * 100))), [opacity]);

  function commitAlpha(raw: string) {
    const value = Math.max(0, Math.min(100, Math.round(Number(raw))));
    if (!Number.isFinite(value)) {
      setAlpha(String(Math.round((opacity ?? 1) * 100)));
      return;
    }
    setAlpha(String(value));
    if (value !== Math.round((opacity ?? 1) * 100)) onOpacity?.(value / 100);
  }

  function commit(raw: string) {
    const hex = normalizeHex(raw);
    if (!hex) {
      setDraft(color.toUpperCase());
      return;
    }
    setDraft(hex);
    if (hex !== color.toUpperCase()) onCommit(hex);
  }

  return (
    <div
      className="color-field"
      title="右键复制色值"
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const text = normalizeHex(draft) ?? color.toUpperCase();
        copyText(text).then((ok) =>
          window.dispatchEvent(new CustomEvent('groma:toast', { detail: ok ? `已复制色值 ${text}` : '复制失败' })),
        );
      }}
    >
      <button
        type="button"
        className="color-swatch"
        disabled={disabled}
        aria-label="打开取色器"
        title="打开取色器"
        onClick={(event) => setPicker(event.currentTarget.getBoundingClientRect())}
      >
        <span className="color-swatch-fill" style={{ background: normalizeHex(draft) ?? '#FFFFFF' }} />
      </button>
      <input
        className="field-input hex-input"
        value={draft}
        disabled={disabled}
        spellCheck={false}
        aria-label="填充色值"
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={(e) => commit(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            setDraft(color.toUpperCase());
            e.currentTarget.blur();
          }
        }}
      />
      <input
        className="field-input alpha-input"
        value={alpha}
        disabled={disabled || !onOpacity}
        inputMode="numeric"
        aria-label="透明度"
        onChange={(e) => setAlpha(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={(e) => commitAlpha(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            setAlpha(String(Math.round((opacity ?? 1) * 100)));
            e.currentTarget.blur();
          }
        }}
      />
      <span className="color-alpha-unit">%</span>
      {picker ? (
        <ColorPopover
          anchor={picker}
          color={normalizeHex(draft) ?? color}
          opacity={opacity}
          onPreview={(hex) => setDraft(hex)}
          onCommit={(hex) => {
            setDraft(hex);
            if (hex !== color.toUpperCase()) onCommit(hex);
          }}
          onOpacity={onOpacity}
          onClose={() => setPicker(null)}
        />
      ) : null}
    </div>
  );
}

function TextField({
  value,
  disabled,
  onCommit,
  onLive,
  onLiveStart,
  onLiveEnd,
}: {
  value: string;
  disabled?: boolean;
  onCommit: (text: string) => void;
  onLive?: (text: string) => void;
  onLiveStart?: () => void;
  onLiveEnd?: () => void;
}) {
  const [draft, setDraft] = useState(value);
  const skip = useRef(false);
  useEffect(() => setDraft(value), [value]);

  return (
    <textarea
      className="text-field"
      id="text-editor"
      value={draft}
      disabled={disabled}
      spellCheck={false}
      rows={3}
      onFocus={() => onLiveStart?.()}
      onChange={(e) => {
        const next = e.target.value;
        setDraft(next);
        if (onLive) onLive(next);
      }}
      onBlur={() => {
        if (skip.current) {
          skip.current = false;
          setDraft(value);
          onLiveEnd?.();
          return;
        }
        if (onLive) {
          onLiveEnd?.();
          return;
        }
        if (draft !== value) onCommit(draft);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          skip.current = true;
          if (onLive) onLive(value);
          setDraft(value);
          e.currentTarget.blur();
        }
      }}
    />
  );
}

function LineField({
  label,
  value,
  placeholder,
  ariaLabel,
  disabled,
  listId,
  onCommit,
}: {
  label: string;
  value: string;
  placeholder?: string;
  ariaLabel: string;
  disabled?: boolean;
  listId?: string;
  onCommit: (text: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const skip = useRef(false);

  useEffect(() => setDraft(value), [value]);

  function commit(raw: string) {
    if (skip.current) {
      skip.current = false;
      setDraft(value);
      return;
    }
    const next = raw.trim().slice(0, 120);
    setDraft(next);
    if (next !== value) onCommit(next);
  }

  return (
    <label className="field line-field">
      <span className="field-label">{label}</span>
      <input
        className="field-input"
        value={draft}
        placeholder={placeholder}
        disabled={disabled}
        spellCheck={false}
        aria-label={ariaLabel}
        list={listId}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={(e) => commit(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            skip.current = true;
            setDraft(value);
            e.currentTarget.blur();
          }
        }}
      />
    </label>
  );
}

function SelectField({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <label className="field select-field">
      <span className="field-label">{label}</span>
      <select
        className="field-select"
        value={value}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(e.currentTarget.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

const BLEND_OPTIONS: { value: BlendMode; label: string }[] = [
  { value: 'normal', label: '正常' },
  { value: 'multiply', label: '正片叠底' },
  { value: 'screen', label: '滤色' },
  { value: 'overlay', label: '叠加' },
  { value: 'darken', label: '变暗' },
  { value: 'lighten', label: '变亮' },
  { value: 'color-dodge', label: '颜色减淡' },
  { value: 'color-burn', label: '颜色加深' },
  { value: 'hard-light', label: '强光' },
  { value: 'soft-light', label: '柔光' },
  { value: 'difference', label: '差值' },
  { value: 'exclusion', label: '排除' },
  { value: 'hue', label: '色相' },
  { value: 'saturation', label: '饱和度' },
  { value: 'color', label: '颜色' },
  { value: 'luminosity', label: '明度' },
  { value: 'pass-through', label: '穿透' },
];

function BlendField({ node }: { node: SceneNode }) {
  return (
    <SelectField
      label="混合"
      value={node.blendMode ?? 'normal'}
      disabled={node.locked}
      options={BLEND_OPTIONS}
      onChange={(value) => editor.applyPatch(node.id, { blendMode: value === 'normal' ? undefined : (value as BlendMode) })}
    />
  );
}

function typeLabel(type: SceneNode['type']): string {
  if (type === 'frame') return '画板';
  if (type === 'section') return '区块';
  if (type === 'rect') return '矩形';
  if (type === 'ellipse') return '椭圆';
  if (type === 'text') return '文本';
  if (type === 'path') return '矢量';
  if (type === 'image') return '图片';
  if (type === 'group') return '分组';
  if (type === 'boolean') return '布尔组';
  if (type === 'slice') return '切片';
  return '节点';
}

function TypeIcon({ type, size = 14 }: { type: SceneNode['type']; size?: number }) {
  if (type === 'frame') return <IconFrame size={size} />;
  if (type === 'section') return <IconSection size={size} />;
  if (type === 'rect') return <IconRect size={size} />;
  if (type === 'ellipse') return <IconEllipse size={size} />;
  if (type === 'text') return <IconText size={size} />;
  if (type === 'path') return <IconPath size={size} />;
  if (type === 'image') return <IconImage size={size} />;
  if (type === 'group') return <IconGroup size={size} />;
  if (type === 'boolean') return <IconBoolean size={size} />;
  if (type === 'slice') return <IconSlice size={size} />;
  return <IconPage size={size} />;
}

function NameField({ node }: { node: SceneNode }) {
  const [draft, setDraft] = useState(node.name);
  const skip = useRef(false);

  useEffect(() => setDraft(node.name), [node.name]);

  function commit() {
    if (skip.current) {
      skip.current = false;
      setDraft(node.name);
      return;
    }
    const next = draft.trim().slice(0, 40);
    if (!next) {
      setDraft(node.name);
      return;
    }
    if (next !== node.name) editor.applyPatch(node.id, { name: next });
  }

  return (
    <input
      className="inspector-name-input"
      value={draft}
      spellCheck={false}
      aria-label="图层名称"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          skip.current = true;
          setDraft(node.name);
          e.currentTarget.blur();
        }
      }}
    />
  );
}

function LinkField({
  node,
  disabled,
  label = '链接',
  placeholder = 'https://example.com',
}: {
  node: SceneNode;
  disabled?: boolean;
  label?: string;
  placeholder?: string;
}) {
  const [draft, setDraft] = useState(node.link ?? '');
  const [invalid, setInvalid] = useState(false);
  const skip = useRef(false);

  useEffect(() => {
    setDraft(node.link ?? '');
    setInvalid(false);
  }, [node.link]);

  function commit() {
    if (disabled) return;
    if (skip.current) {
      skip.current = false;
      setDraft(node.link ?? '');
      return;
    }
    let next = draft.trim();
    if (!next) {
      setInvalid(false);
      if (node.link) editor.applyPatch(node.id, { link: undefined });
      return;
    }
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next)) next = `mailto:${next}`;
    if (!/^(https?:\/\/|mailto:)/i.test(next)) next = `https://${next}`;
    if (/\s/.test(next)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    if (next !== node.link) editor.applyPatch(node.id, { link: next });
  }

  return (
    <div className={`link-field${invalid ? ' is-invalid' : ''}`}>
      <span className="link-field-label">{label}</span>
      <input
        className="field-input link-input"
        value={draft}
        placeholder={placeholder}
        spellCheck={false}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => {
          setDraft(e.target.value);
          setInvalid(false);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            skip.current = true;
            setDraft(node.link ?? '');
            setInvalid(false);
            e.currentTarget.blur();
          }
        }}
      />
      {node.link ? (
        <button
          type="button"
          className="link-clear"
          title="用系统浏览器打开"
          disabled={disabled}
          onClick={() => {
            openUrl(node.link!).catch((error: unknown) =>
              window.dispatchEvent(new CustomEvent('groma:toast', {
                detail: `打开链接失败：${error instanceof Error ? error.message : String(error)}`,
              })),
            );
          }}
        >
          打开
        </button>
      ) : null}
      {node.link ? (
        <button
          type="button"
          className="link-clear"
          title="清除链接"
          disabled={disabled}
          onClick={() => editor.applyPatch(node.id, { link: undefined })}
        >
          清除
        </button>
      ) : null}
      {invalid ? <span className="link-field-error">链接不能包含空格</span> : null}
    </div>
  );
}

function GradientStopRow({
  stop,
  index,
  count,
  disabled,
  boundVariable,
  colorVariables,
  onChange,
  onBind,
  onRemove,
}: {
  stop: PaintStop;
  index: number;
  count: number;
  disabled?: boolean;
  boundVariable?: string;
  colorVariables: Array<{ id: string; label: string }>;
  onChange: (next: PaintStop) => void;
  onBind: (variableId: string) => void;
  onRemove: () => void;
}) {
  const [hex, setHex] = useState(stop.color.toUpperCase());
  const [offset, setOffset] = useState(fmt(stop.offset * 100));
  const [alpha, setAlpha] = useState(String(Math.round(stop.opacity * 100)));

  useEffect(() => setHex(stop.color.toUpperCase()), [stop.color]);
  useEffect(() => setOffset(fmt(stop.offset * 100)), [stop.offset]);
  useEffect(() => setAlpha(String(Math.round(stop.opacity * 100))), [stop.opacity]);

  function commitHex(raw: string) {
    const value = normalizeHex(raw);
    if (!value) {
      setHex(stop.color.toUpperCase());
      return;
    }
    setHex(value);
    if (value !== stop.color.toUpperCase()) onChange({ ...stop, color: value });
  }

  function commitOffset(raw: string) {
    const value = Number(raw.replace(',', '.'));
    if (!Number.isFinite(value)) {
      setOffset(fmt(stop.offset * 100));
      return;
    }
    const percent = Math.max(0, Math.min(100, Math.round(value * 10) / 10));
    setOffset(String(percent));
    if (percent / 100 !== stop.offset) onChange({ ...stop, offset: percent / 100 });
  }

  function commitAlpha(raw: string) {
    const value = Number(raw);
    if (!Number.isFinite(value)) {
      setAlpha(String(Math.round(stop.opacity * 100)));
      return;
    }
    const percent = Math.max(0, Math.min(100, Math.round(value)));
    setAlpha(String(percent));
    if (percent / 100 !== stop.opacity) onChange({ ...stop, opacity: percent / 100 });
  }

  return (
    <div className="gradient-stop-item">
      <div className="gradient-stop-row">
      <div className="gradient-stop-color">
        <input
          type="color"
          className="color-swatch stop-swatch"
          value={normalizeHex(hex) ?? '#FFFFFF'}
          disabled={disabled}
          aria-label={`色标 ${index + 1} 颜色`}
          onChange={(e) => setHex(e.currentTarget.value.toUpperCase())}
          onBlur={(e) => commitHex(e.currentTarget.value)}
        />
        <input
          className="field-input hex-input stop-hex"
          value={hex}
          disabled={disabled}
          spellCheck={false}
          aria-label={`色标 ${index + 1} 色值`}
          onChange={(e) => setHex(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={(e) => commitHex(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') {
              setHex(stop.color.toUpperCase());
              e.currentTarget.blur();
            }
          }}
        />
      </div>
      <input
        className="field-input stop-num"
        value={offset}
        disabled={disabled}
        inputMode="decimal"
        aria-label={`色标 ${index + 1} 位置百分比`}
        onChange={(e) => setOffset(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={(e) => commitOffset(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            setOffset(fmt(stop.offset * 100));
            e.currentTarget.blur();
          }
        }}
      />
      <input
        className="field-input stop-num"
        value={alpha}
        disabled={disabled}
        inputMode="numeric"
        aria-label={`色标 ${index + 1} 透明度`}
        onChange={(e) => setAlpha(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={(e) => commitAlpha(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            setAlpha(String(Math.round(stop.opacity * 100)));
            e.currentTarget.blur();
          }
        }}
      />
      <button
        type="button"
        className="stop-remove"
        title={count <= 2 ? '至少保留两个色标' : '删除色标'}
        aria-label={`删除色标 ${index + 1}`}
        disabled={disabled || count <= 2}
        onClick={onRemove}
      >
        ×
      </button>
      </div>
      {colorVariables.length > 0 ? (
        <label className="stop-bind-row">
          <span>变量</span>
          <select
            className="field-select stop-bind-select"
            value={boundVariable ?? ''}
            disabled={disabled}
            aria-label={`色标 ${index + 1} 颜色变量`}
            onChange={(e) => onBind(e.currentTarget.value)}
          >
            <option value="">未绑定</option>
            {colorVariables.map((variable) => (
              <option key={variable.id} value={variable.id}>
                {variable.label}
              </option>
            ))}
          </select>
          {boundVariable ? <span className="stop-bind-mark">已绑定</span> : null}
        </label>
      ) : null}
    </div>
  );
}

const FILL_TYPES = [
  { type: 'solid', label: '纯色' },
  { type: 'linear', label: '线性' },
  { type: 'radial', label: '径向' },
  { type: 'pattern', label: '图案' },
] as const;

function FillEditor({
  node,
  fallbackColor,
  note,
}: {
  node: SceneNode;
  fallbackColor: string;
  note?: string;
}) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const s = useEditor();
  const activeIndex = node.fills.length === 0 ? 0 : Math.min(selectedIndex, node.fills.length - 1);
  const colorVariables = variableCollections(s.doc).flatMap((collection) =>
    Object.values(collection.variables)
      .filter((variable) => variable.type === 'color')
      .map((variable) => ({ id: variable.id, label: `${collection.name} / ${variable.name}` })),
  );
  const fill = node.fills[activeIndex];
  const gradient = isGradientPaint(fill) ? fill : null;
  const currentType = fill?.type ?? 'solid';

  useEffect(() => {
    setSelectedIndex(0);
  }, [node.id]);

  function patchFills(next: Paint[]) {
    editor.applyPatch(node.id, { fills: next });
  }

  function patchFill(next: Paint) {
    patchFills(node.fills.length === 0 ? [next] : updateFill(node.fills, activeIndex, next));
  }

  function changeType(type: (typeof FILL_TYPES)[number]['type']) {
    if (type === currentType) return;
    if (type === 'solid') patchFill(toSolidPaint(fill, fallbackColor));
    else if (type === 'pattern') patchFill(toPatternPaint(fill, fallbackColor));
    else patchFill(toGradientPaint(fill, type, fallbackColor, node.w, node.h));
  }

  function updateStops(stops: PaintStop[]) {
    if (!gradient) return;
    patchFill(updateGradientStops(gradient, stops));
  }

  function addNewFill() {
    patchFills(addFill(node.fills, { type: 'solid', color: '#FFFFFF', opacity: 1 }));
    setSelectedIndex(0);
  }

  function removeAt(index: number) {
    const next = removeFill(node.fills, index);
    patchFills(next);
    setSelectedIndex(Math.max(0, Math.min(index, next.length - 1)));
  }

  function moveAt(delta: number) {
    const target = activeIndex + delta;
    if (target < 0 || target >= node.fills.length) return;
    patchFills(moveFill(node.fills, activeIndex, delta));
    setSelectedIndex(target);
  }

  const fillName = (paint: Paint) =>
    paint.type === 'solid'
      ? '纯色'
      : paint.type === 'linear'
        ? '线性'
        : paint.type === 'radial'
          ? '径向'
          : '图案';
  const pattern = isPatternPaint(fill) ? fill : null;

  return (
    <>
      {note ? <p className="ins-note">{note}</p> : null}
      <div className="fill-stack-head">
        <span className="fill-stack-count">{fillLabel(node.fills)}</span>
        <button type="button" className="mini-action" disabled={node.locked || node.fills.length >= 16} onClick={addNewFill}>
          添加填充
        </button>
      </div>
      {node.fills.length > 0 && (
        <div className="fill-stack-list">
          {node.fills.map((paint, index) => (
            <div className={`fill-row ${index === activeIndex ? 'is-on' : ''} ${paint.visible === false ? 'is-hidden' : ''}`} key={`${index}-${paint.type}`}>
              <button
                type="button"
                className="fill-row-main"
                aria-label={`编辑第 ${index + 1} 层填充`}
                aria-pressed={index === activeIndex}
                onClick={() => setSelectedIndex(index)}
              >
                <span className="fill-row-swatch" style={{ background: paintPreview(paint, node.w, node.h) }} />
                <span className="fill-row-name">{fillName(paint)}</span>
                <span className="fill-row-value">
                  {paint.type === 'solid'
                    ? paint.color.toUpperCase()
                    : paint.type === 'pattern'
                      ? `${PATTERN_KINDS.find((item) => item.kind === paint.patternKind)?.label ?? '图案'} ${paint.patternSize}px`
                      : `${paint.stops.length} 色标`}
                </span>
              </button>
              <button
                type="button"
                className="fill-row-icon"
                title={paint.visible === false ? '显示这一层' : '隐藏这一层'}
                aria-label={paint.visible === false ? '显示填充' : '隐藏填充'}
                aria-pressed={paint.visible !== false}
                disabled={node.locked}
                onClick={() => patchFills(toggleFillVisible(node.fills, index))}
              >
                {paint.visible === false ? <IconEyeOff size={14} /> : <IconEye size={14} />}
              </button>
              <button
                type="button"
                className="fill-row-icon"
                title="删除这一层"
                aria-label={`删除第 ${index + 1} 层填充`}
                disabled={node.locked}
                onClick={() => removeAt(index)}
              >
                <IconTrash size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
      {node.fills.length > 1 && (
        <div className="fill-order-row">
          <button type="button" className="mini-action" disabled={node.locked || activeIndex === 0} onClick={() => moveAt(-1)}>
            上移一层
          </button>
          <button type="button" className="mini-action" disabled={node.locked || activeIndex === node.fills.length - 1} onClick={() => moveAt(1)}>
            下移一层
          </button>
        </div>
      )}
      <div className="fill-type-switch" role="group" aria-label="填充类型">
        {FILL_TYPES.map((item) => (
          <button
            key={item.type}
            type="button"
            className={`fill-type-btn ${currentType === item.type ? 'is-on' : ''}`}
            aria-pressed={currentType === item.type}
            disabled={node.locked}
            onClick={() => changeType(item.type)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {gradient ? (
        <>
          <div
            className="gradient-preview"
            style={{ background: paintPreview(gradient, node.w, node.h) }}
            aria-hidden="true"
          />
          <p className="ins-note gradient-canvas-hint">
            {gradient.type === 'linear'
              ? '拖两端改角度，拖圆环移动，拖色标改位置。'
              : '画布上拖圆心移动位置，拖外圈改半径。'}
          </p>
          <div className="gradient-stop-head" aria-hidden="true">
            <span>颜色</span>
            <span>位置%</span>
            <span>透明%</span>
            <span />
          </div>
          <div className="gradient-stop-list">
            {gradient.stops.map((stop, index) => (
              <GradientStopRow
                key={`${index}-${stop.offset}`}
                stop={stop}
                index={index}
                count={gradient.stops.length}
                disabled={node.locked}
                boundVariable={stop.id ? node.gradientStopBindings?.[stop.id] : undefined}
                colorVariables={colorVariables}
                onChange={(next) => updateStops(gradient.stops.map((item, i) => (i === index ? next : item)))}
                onBind={(variableId) => {
                  if (variableId) editor.bindGradientStop(activeIndex, index, variableId);
                  else if (stop.id) editor.clearGradientStopBinding(stop.id);
                }}
                onRemove={() => patchFill(removeGradientStop(gradient, index))}
              />
            ))}
          </div>
          <button
            type="button"
            className="wide-action gradient-add"
            disabled={node.locked || gradient.stops.length >= 32}
            onClick={() => patchFill(addGradientStop(gradient))}
          >
            <span>添加色标</span>
          </button>

          {gradient.type === 'linear' ? (
            <div className="field-grid gradient-geometry">
              <NumField
                label="角度"
                value={Math.round(linearAngle(gradient) * 10) / 10}
                min={-360}
                max={360}
                disabled={node.locked}
                onCommit={(n) => patchFill(rotateLinearGradient(gradient, n))}
              />
              <button
                type="button"
                className="text-toggle gradient-reverse"
                disabled={node.locked}
                onClick={() => patchFill(rotateLinearGradient(gradient, linearAngle(gradient) + 180))}
              >
                反向
              </button>
            </div>
          ) : (
            <>
              <div className="gradient-geometry gradient-geometry-radial">
                <NumField
                  label="X"
                  value={gradient.cx}
                  disabled={node.locked}
                  onCommit={(n) => patchFill({ ...gradient, cx: n })}
                />
                <NumField
                  label="Y"
                  value={gradient.cy}
                  disabled={node.locked}
                  onCommit={(n) => patchFill({ ...gradient, cy: n })}
                />
                <NumField
                  label="R"
                  value={gradient.r}
                  min={0.1}
                  max={100000}
                  disabled={node.locked}
                  onCommit={(n) => patchFill({ ...gradient, r: n })}
                />
              </div>
              <p className="ins-note">圆心 / 半径，局部坐标。</p>
            </>
          )}
          <p className="ins-note">
            {gradient.type === 'linear'
              ? 'Shift 按 15° 吸附。'
              : '按半径比例。'}
          </p>
        </>
      ) : pattern ? (
        <>
          <div className="fill-type-switch pattern-kind-switch" role="group" aria-label="图案种类">
            {PATTERN_KINDS.map((item) => (
              <button
                key={item.kind}
                type="button"
                className={`fill-type-btn${pattern.patternKind === item.kind ? ' is-on' : ''}`}
                disabled={node.locked}
                onClick={() => patchFill({ ...pattern, patternKind: item.kind })}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="field-grid auto-layout-numbers">
            <NumField
              label="单元"
              value={pattern.patternSize}
              min={4}
              max={512}
              disabled={node.locked}
              onCommit={(n) => patchFill({ ...pattern, patternSize: n })}
            />
            <NumField
              label="粗细"
              value={pattern.patternGap}
              min={0.5}
              max={512}
              disabled={node.locked}
              onCommit={(n) => patchFill({ ...pattern, patternGap: n })}
            />
            <NumField
              label="角度"
              value={pattern.patternAngle}
              min={-360}
              max={360}
              disabled={node.locked}
              onCommit={(n) => patchFill({ ...pattern, patternAngle: n })}
            />
          </div>
          <p className="ins-note">前景色</p>
          <ColorField
            color={pattern.color}
            opacity={pattern.opacity}
            disabled={node.locked}
            onCommit={(hex) => patchFill({ ...pattern, color: hex })}
            onOpacity={(value) => patchFill({ ...pattern, opacity: value })}
          />
          <p className="ins-note">底色</p>
          <ColorField
            color={pattern.background}
            opacity={1}
            disabled={node.locked}
            onCommit={(hex) => patchFill({ ...pattern, background: hex })}
          />
        </>
      ) : (
        <ColorField
          color={fill?.color ?? fallbackColor}
          opacity={fill?.opacity ?? 1}
          disabled={node.locked}
          onCommit={(hex) =>
            patchFill(fill ? { ...fill, type: 'solid', color: hex } : { type: 'solid', color: hex, opacity: 1 })
          }
          onOpacity={(value) =>
            patchFill(
              fill
                ? { ...fill, opacity: value }
                : { type: 'solid', color: fallbackColor, opacity: value },
            )
          }
        />
      )}
    </>
  );
}

function ImageFillEditor({ node }: { node: SceneNode }) {
  const s = useEditor();
  const fill = node.imageFill;
  const asset = fill ? s.doc.assets?.[fill.assetId] : undefined;
  const assets = Object.values(s.doc.assets ?? {});
  const assetBytes = assetTotalBytes(s.doc);
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function apply(assetId: string) {
    editor.applyPatch(node.id, {
      imageFill: {
        assetId,
        mode: fill?.mode ?? 'fill',
        focusX: fill?.focusX ?? 0.5,
        focusY: fill?.focusY ?? 0.5,
        opacity: fill?.opacity ?? 1,
        tileScale: fill?.tileScale ?? 100,
      },
    });
    setOpen(false);
    setError(null);
  }

  async function importFill(file: File | undefined) {
    if (!file) return;
    const projectId = getImageProjectId();
    if (!projectId) {
      setError('工程尚未保存，无法写入图片资产');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const imported = await importImageAsset(projectId, file);
      apply(imported.asset.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : '图片填充导入失败');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="image-fill-block">
      <div className="image-fill-head">
        <span className="image-fill-label">图片填充</span>
        <button
          type="button"
          className="mini-action"
          disabled={node.locked || busy}
          onClick={() => setOpen((value) => !value)}
        >
          {fill ? '换图' : busy ? '导入中…' : '选择图片'}
        </button>
        {fill && (
          <button
            type="button"
            className="mini-action"
            disabled={node.locked}
            onClick={() => editor.applyPatch(node.id, { imageFill: undefined })}
          >
            移除
          </button>
        )}
      </div>
      {fill && asset ? (
        <>
          <div className="image-fill-current">
            {getAssetDataUrl(asset.id) ? (
              <img src={getAssetDataUrl(asset.id) ?? ''} alt="" draggable={false} />
            ) : (
              <span className="image-fill-empty" />
            )}
            <span title={asset.name}>{asset.name}</span>
          </div>
          
          <div className="fill-type-switch" role="group" aria-label="图片填充方式">
            {[
              { value: 'fill' as const, label: '铺满' },
              { value: 'fit' as const, label: '适应' },
              { value: 'tile' as const, label: '平铺' },
            ].map((item) => (
              <button
                key={item.value}
                type="button"
                className={`fill-type-btn ${(fill.mode ?? 'fill') === item.value ? 'is-on' : ''}`}
                disabled={node.locked}
                onClick={() => editor.applyPatch(node.id, { imageFill: { ...fill, mode: item.value } })}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="field-grid text-meta">
            {fill.mode === 'tile' ? (
              <>
                <NumField
                  label="单元 %"
                  value={Math.round(fill.tileScale ?? 100)}
                  min={5}
                  max={800}
                  disabled={node.locked}
                  onCommit={(value) => editor.applyPatch(node.id, { imageFill: { ...fill, tileScale: value } })}
                />
                <NumField
                  label="偏移X"
                  value={Math.round(fill.focusX * 100)}
                  min={0}
                  max={100}
                  disabled={node.locked}
                  onCommit={(value) => editor.applyPatch(node.id, { imageFill: { ...fill, focusX: value / 100 } })}
                />
                <NumField
                  label="偏移Y"
                  value={Math.round(fill.focusY * 100)}
                  min={0}
                  max={100}
                  disabled={node.locked}
                  onCommit={(value) => editor.applyPatch(node.id, { imageFill: { ...fill, focusY: value / 100 } })}
                />
              </>
            ) : (
              <>
                <NumField
                  label="焦点X"
                  value={Math.round(fill.focusX * 100)}
                  min={0}
                  max={100}
                  disabled={node.locked}
                  onCommit={(value) => editor.applyPatch(node.id, { imageFill: { ...fill, focusX: value / 100 } })}
                />
                <NumField
                  label="焦点Y"
                  value={Math.round(fill.focusY * 100)}
                  min={0}
                  max={100}
                  disabled={node.locked}
                  onCommit={(value) => editor.applyPatch(node.id, { imageFill: { ...fill, focusY: value / 100 } })}
                />
              </>
            )}
          </div>
        </>
      ) : fill ? (
        <p className="ins-note">图片资产缺失，换一张图或移除填充。</p>
      ) : null}
      {fill && asset && <ImageAdjustEditor node={node} />}
      {open && (
        <div className="image-fill-picker">
          <div className="image-fill-grid">
            {assets.map((item) => {
              const url = getAssetDataUrl(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`image-fill-thumb ${item.id === fill?.assetId ? 'is-on' : ''}`}
                  title={`${item.name} · ${item.w} × ${item.h} · ${formatBytes(item.bytes)}`}
                  disabled={node.locked}
                  onClick={() => apply(item.id)}
                >
                  {url ? <img src={url} alt="" draggable={false} /> : <span>{item.name}</span>}
                </button>
              );
            })}
            {assets.length === 0 && <p className="ins-note">工程里还没有图片资产。</p>}
          </div>
          {assets.length > 0 && (
            <p className={`ins-note asset-total${assetBytes > 64 * 1024 * 1024 ? ' is-heavy' : ''}`}>
              共 {assets.length} 张 · {formatBytes(assetBytes)}
              {assetBytes > 64 * 1024 * 1024 ? ' · 超过 64 MB' : ''}
            </p>
          )}
          <button type="button" className="wide-action" disabled={node.locked || busy} onClick={() => fileRef.current?.click()}>
            {busy ? '导入中…' : '导入图片'}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              void importFill(file);
            }}
          />
        </div>
      )}
      {error && <p className="ins-error">{error}</p>}
    </div>
  );
}

const IMAGE_ADJUST_ROWS: { key: ImageAdjustKey; label: string }[] = [
  { key: 'exposure', label: '曝光' },
  { key: 'contrast', label: '对比' },
  { key: 'saturation', label: '饱和' },
  { key: 'temperature', label: '色温' },
  { key: 'tint', label: '色调' },
  { key: 'highlights', label: '高光' },
  { key: 'shadows', label: '阴影' },
];

function ImageAdjustEditor({ node }: { node: SceneNode }) {
  const s = useEditor();
  const adjust = imageAdjustOf(node.imageAdjust);
  const active = hasImageAdjust(adjust);
  const disabled = node.locked;
  const presets = s.doc.imagePresets ?? [];
  const activeCustomName =
    presets.find((preset) => JSON.stringify(adjust) === JSON.stringify(imageAdjustOf(preset.adjust)))?.name ?? '';
  const [naming, setNaming] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameName, setRenameName] = useState('');

  function patch(key: ImageAdjustKey, value: number) {
    editor.applyPatch(node.id, { imageAdjust: { ...adjust, [key]: Math.max(-100, Math.min(100, value)) } as ImageAdjust });
  }

  function commitPreset() {
    if (editor.saveImagePreset(presetName, adjust)) {
      setNaming(false);
      setPresetName('');
    }
  }

  function commitRename() {
    if (!renamingId) return;
    if (editor.renameImagePreset(renamingId, renameName)) {
      setRenamingId(null);
      setRenameName('');
    }
  }

  return (
    <div className="image-adjust">
      <div className="image-adjust-head">
        <span>{activeCustomName ? `预设 · ${activeCustomName}` : active ? `已调整 ${IMAGE_ADJUST_ROWS.filter((row) => adjust[row.key] !== 0).length} 项` : '原图'}</span>
        <button
          type="button"
          className="mini-action"
          disabled={disabled || !active}
          onClick={() => editor.applyPatch(node.id, { imageAdjust: undefined })}
        >
          重置
        </button>
      </div>
      <div className="image-adjust-presets" role="group" aria-label="图片调整预设">
        {IMAGE_ADJUST_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={`image-adjust-preset${JSON.stringify(adjust) === JSON.stringify(preset.adjust) ? ' is-on' : ''}`}
            disabled={disabled}
            onClick={() => editor.applyPatch(node.id, { imageAdjust: preset.id === 'original' ? undefined : preset.adjust })}
          >
            {preset.label}
          </button>
        ))}
      </div>
      {presets.length > 0 ? (
        <div className="image-adjust-custom" role="group" aria-label="自定义图片预设">
          {presets.map((preset) => (
            <span className="custom-preset-chip" key={preset.id}>
              <button
                type="button"
                className={`image-adjust-preset custom${JSON.stringify(adjust) === JSON.stringify(imageAdjustOf(preset.adjust)) ? ' is-on' : ''}`}
                disabled={disabled}
                title={`应用自定义预设「${preset.name}」，双击重命名`}
                onClick={(event) => {
                  if (event.detail > 1) return;
                  editor.applyPatch(node.id, { imageAdjust: preset.adjust });
                }}
                onDoubleClick={() => {
                  if (disabled) return;
                  setRenamingId(preset.id);
                  setRenameName(preset.name);
                }}
              >
                {preset.name}
              </button>
              {presets.length > 1 ? (
                <>
                  <button
                    type="button"
                    className="custom-preset-move"
                    disabled={disabled || presets[0]?.id === preset.id}
                    title={`前移预设「${preset.name}」`}
                    aria-label={`前移预设 ${preset.name}`}
                    onClick={() => editor.moveImagePreset(preset.id, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="custom-preset-move"
                    disabled={disabled || presets[presets.length - 1]?.id === preset.id}
                    title={`后移预设「${preset.name}」`}
                    aria-label={`后移预设 ${preset.name}`}
                    onClick={() => editor.moveImagePreset(preset.id, 1)}
                  >
                    ↓
                  </button>
                </>
              ) : null}
              <button
                type="button"
                className="custom-preset-delete"
                disabled={disabled}
                title={`删除预设「${preset.name}」`}
                aria-label={`删除预设 ${preset.name}`}
                onClick={() => editor.deleteImagePreset(preset.id)}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      ) : null}
      {renamingId ? (
        <div className="image-adjust-save-row">
          <input
            className="image-adjust-name"
            autoFocus
            value={renameName}
            maxLength={40}
            placeholder="预设名称"
            aria-label="重命名图片预设"
            onChange={(event) => setRenameName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commitRename();
              if (event.key === 'Escape') {
                setRenamingId(null);
                setRenameName('');
              }
            }}
          />
          <button type="button" className="mini-action" onClick={commitRename}>
            重命名
          </button>
          <button
            type="button"
            className="mini-action"
            onClick={() => {
              setRenamingId(null);
              setRenameName('');
            }}
          >
            取消
          </button>
        </div>
      ) : null}
      {naming ? (
        <div className="image-adjust-save-row">
          <input
            className="image-adjust-name"
            autoFocus
            value={presetName}
            maxLength={40}
            placeholder={`我的预设 ${presets.length + 1}`}
            aria-label="自定义图片预设名称"
            onChange={(event) => setPresetName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commitPreset();
              if (event.key === 'Escape') {
                setNaming(false);
                setPresetName('');
              }
            }}
          />
          <button type="button" className="mini-action" onClick={commitPreset}>
            保存
          </button>
          <button
            type="button"
            className="mini-action"
            onClick={() => {
              setNaming(false);
              setPresetName('');
            }}
          >
            取消
          </button>
        </div>
      ) : (
        <div className="image-adjust-save-row">
          <button
            type="button"
            className="mini-action"
            disabled={disabled || !active || presets.length >= 50}
            onClick={() => {
              setPresetName(`我的预设 ${presets.length + 1}`);
              setNaming(true);
            }}
          >
            存为预设
          </button>
          <span className="image-adjust-save-note">{presets.length}/50 · 只存调整值，不绑图片</span>
        </div>
      )}
      {IMAGE_ADJUST_ROWS.map((row) => (
        <div className="image-adjust-row" key={row.key}>
          <span className="image-adjust-label">{row.label}</span>
          <ScrubNumber
            className={`image-adjust-value${adjust[row.key] !== 0 ? ' is-set' : ''}`}
            ariaLabel={`图片${row.label}`}
            value={adjust[row.key]}
            min={-100}
            max={100}
            step={1}
            disabled={disabled}
            onChange={(value) => patch(row.key, value)}
            onReset={() => patch(row.key, 0)}
            onBeginScrub={() => editor.beginScrub()}
            onEndScrub={() => editor.endScrub()}
          />
        </div>
      ))}
      <p className="ins-note">双击滑杆归零；预设随工程保存。</p>
    </div>
  );
}

function MaterialSlider({
  label,
  value,
  min,
  max,
  step = 1,
  decimals,
  unit,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  decimals?: number;
  unit?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <ScrubNumber
      className="material-slider"
      label={label}
      ariaLabel={label}
      value={value}
      min={min}
      max={max}
      step={step}
      decimals={decimals}
      unit={unit}
      disabled={disabled}
      onChange={onChange}
      onBeginScrub={() => editor.beginScrub()}
      onEndScrub={() => editor.endScrub()}
    />
  );
}

const MATERIAL_BLEND_LABEL: Record<string, string> = {
  normal: '正常',
  screen: '滤色',
  overlay: '叠加',
  multiply: '正片叠底',
  'soft-light': '柔光',
  'color-dodge': '颜色减淡',
};

function MaterialStackSection({ node }: { node: SceneNode }) {
  const s = useEditor();
  const stack = node.appearanceStack ?? [];
  const disabled = node.locked;
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(stack[stack.length - 1]?.id ?? null);
  const [saving, setSaving] = useState(false);
  const [presetName, setPresetName] = useState('我的材质');
  const presets = s.doc.materialPresets ?? [];

  function patch(index: number, next: MaterialLayer) {
    const value = stack.map((layer, i) => (i === index ? next : layer));
    editor.applyPatch(node.id, { appearanceStack: value.length > 0 ? value : undefined });
  }

  function addLayer(kind: MaterialKind, layers?: MaterialLayer[]) {
    if (stack.length >= MAX_MATERIAL_LAYERS) return;
    const nextLayers = layers?.length ? layers : [createMaterialLayer(kind)];
    const remaining = MAX_MATERIAL_LAYERS - stack.length;
    const added = nextLayers.slice(0, remaining);
    const value = [...stack, ...added];
    editor.applyPatch(node.id, { appearanceStack: value });
    setOpenId(added[added.length - 1]?.id ?? null);
    setAdding(false);
  }

  function removeLayer(index: number) {
    const value = stack.filter((_, i) => i !== index);
    editor.applyPatch(node.id, { appearanceStack: value.length > 0 ? value : undefined });
    setOpenId((current) => (current === stack[index]?.id ? value[value.length - 1]?.id ?? null : current));
  }

  function moveLayer(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= stack.length) return;
    const value = [...stack];
    const [item] = value.splice(index, 1);
    value.splice(target, 0, item);
    editor.applyPatch(node.id, { appearanceStack: value });
  }

  const display = [...stack].reverse();

  return (
    <section className="ins-section material-section">
      <div className="ins-title-row">
        <h3 className="ins-title">空间材质</h3>
        <span className="style-count">{stack.length}/{MAX_MATERIAL_LAYERS} 层</span>
        <button
          type="button"
          className="icon-btn material-add-btn"
          title="添加材质层"
          aria-label="添加材质层"
          disabled={disabled || stack.length >= MAX_MATERIAL_LAYERS}
          onClick={() => setAdding((value) => !value)}
        >
          <IconPlus size={14} />
        </button>
      </div>
      {stack.length === 0 && (
        <p className="ins-note">最多 {MAX_MATERIAL_LAYERS} 层。</p>
      )}
      {adding && (
        <div className="material-preset-grid">
          {MATERIAL_PRESET_DEFINITIONS.map((preset) => (
            <button
              key={preset.kind}
              type="button"
              className="material-preset-tile"
              title={preset.hint}
              disabled={disabled || stack.length >= MAX_MATERIAL_LAYERS}
              onClick={() => addLayer(preset.kind)}
            >
              <span className="material-swatch" style={{ background: preset.swatch }} />
              <span>{preset.label}</span>
            </button>
          ))}
        </div>
      )}
      {stack.length > 0 && (
        <div className="material-stack-list">
          {display.map((layer, displayIndex) => {
            const index = stack.length - 1 - displayIndex;
            const definition = materialDefinition(layer.kind);
            const open = openId === layer.id;
            return (
              <div className={`material-card${layer.visible ? '' : ' is-off'}${open ? ' is-open' : ''}`} key={layer.id}>
                <div className="material-card-head">
                  <button
                    type="button"
                    className="material-card-title"
                    onClick={() => setOpenId(open ? null : layer.id)}
                    title={open ? '收起参数' : '展开参数'}
                  >
                    <span className="material-swatch" style={{ background: definition.swatch }} />
                    <span>{layer.name || definition.label}</span>
                  </button>
                  <button
                    type="button"
                    className="icon-btn material-card-action"
                    title={layer.visible ? '隐藏这层材质' : '显示这层材质'}
                    disabled={disabled}
                    onClick={() => patch(index, { ...layer, visible: !layer.visible })}
                  >
                    {layer.visible ? <IconEye size={13} /> : <IconEyeOff size={13} />}
                  </button>
                  <button
                    type="button"
                    className="icon-btn material-card-action"
                    title="上移一层"
                    disabled={disabled || index >= stack.length - 1}
                    onClick={() => moveLayer(index, 1)}
                  >
                    <IconChevronUp size={13} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn material-card-action"
                    title="下移一层"
                    disabled={disabled || index <= 0}
                    onClick={() => moveLayer(index, -1)}
                  >
                    <IconChevronDown size={13} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn material-card-action material-remove"
                    title="删除这层材质"
                    disabled={disabled}
                    onClick={() => removeLayer(index)}
                  >
                    <IconTrash size={13} />
                  </button>
                </div>
                {open && (
                  <div className="material-card-body">
                    <ColorField
                      color={layer.tint}
                      opacity={layer.tintStrength}
                      disabled={disabled}
                      onCommit={(hex) => patch(index, { ...layer, tint: hex })}
                      onOpacity={(value) => patch(index, { ...layer, tintStrength: value })}
                    />
                    <SelectField
                      label="混合"
                      value={layer.blend}
                      disabled={disabled}
                      options={MATERIAL_BLENDS.map((blend) => ({ value: blend, label: MATERIAL_BLEND_LABEL[blend] ?? blend }))}
                      onChange={(value) => patch(index, { ...layer, blend: value as MaterialLayer['blend'] })}
                    />
                    <div className="material-controls">
                      <MaterialSlider label="不透明" value={Math.round(layer.opacity * 100)} min={0} max={100} disabled={disabled} unit="%" onChange={(value) => patch(index, { ...layer, opacity: value / 100 })} />
                      <MaterialSlider label="厚度" value={layer.depth} min={0} max={80} disabled={disabled} onChange={(value) => patch(index, { ...layer, depth: value })} />
                      <MaterialSlider label="粗糙" value={Math.round(layer.roughness * 100)} min={0} max={100} disabled={disabled} unit="%" onChange={(value) => patch(index, { ...layer, roughness: value / 100 })} />
                      <MaterialSlider label="颗粒" value={Math.round(layer.grain * 100)} min={0} max={100} disabled={disabled} unit="%" onChange={(value) => patch(index, { ...layer, grain: value / 100 })} />
                      <MaterialSlider label="色散" value={Math.round(layer.dispersion * 100)} min={0} max={100} disabled={disabled} unit="%" onChange={(value) => patch(index, { ...layer, dispersion: value / 100 })} />
                      <MaterialSlider label="高光" value={Math.round(layer.highlight * 100)} min={0} max={300} disabled={disabled} unit="%" onChange={(value) => patch(index, { ...layer, highlight: value / 100 })} />
                      <MaterialSlider label="角度" value={layer.angle} min={0} max={360} disabled={disabled} unit="°" onChange={(value) => patch(index, { ...layer, angle: value })} />
                      <MaterialSlider label="尺度" value={layer.scale} min={0.2} max={8} step={0.1} decimals={1} disabled={disabled} unit="×" onChange={(value) => patch(index, { ...layer, scale: value })} />
                    </div>
                    {layer.kind === 'liquid-glass' && (() => {
                      const feather = glassFeather(layer);
                      const activePreset = GLASS_FEATHER_PRESETS.find(
                        (preset) =>
                          Math.abs(preset.start - feather.start) < 0.005 &&
                          Math.abs(preset.floor - feather.floor) < 0.005 &&
                          Math.abs(preset.anchor - feather.anchor) < 0.005 &&
                          Math.abs(preset.spread - feather.spread) < 0.005 &&
                          Math.abs(preset.gamma - feather.gamma) < 0.01,
                      );
                      return (
                        <div className="material-glass">
                          <div className="material-glass-head">
                            <span className="material-glass-title">深色羽化</span>
                            <div className="material-glass-presets">
                              {GLASS_FEATHER_PRESETS.map((preset) => (
                                <button
                                  key={preset.id}
                                  type="button"
                                  className={`material-glass-chip${activePreset?.id === preset.id ? ' is-active' : ''}`}
                                  title={preset.hint}
                                  disabled={disabled}
                                  onClick={() =>
                                    patch(index, {
                                      ...layer,
                                      featherStart: preset.start,
                                      featherFloor: preset.floor,
                                      featherAnchor: preset.anchor,
                                      featherSpread: preset.spread,
                                      featherGamma: preset.gamma,
                                    })
                                  }
                                >
                                  {preset.label}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="material-controls">
                            <MaterialSlider label="折射" value={Math.round((layer.refract ?? 1) * 100)} min={0} max={300} disabled={disabled} unit="%" onChange={(value) => patch(index, { ...layer, refract: value / 100 })} />
                            <MaterialSlider label="边宽" value={layer.edgeWidth ?? 18} min={4} max={64} disabled={disabled} unit="px" onChange={(value) => patch(index, { ...layer, edgeWidth: value })} />
                            <MaterialSlider label="饱和" value={Math.round((layer.saturate ?? 1.6) * 100)} min={100} max={250} disabled={disabled} unit="%" onChange={(value) => patch(index, { ...layer, saturate: value / 100 })} />
                            <MaterialSlider label="起始" value={Math.round(feather.start * 100)} min={0} max={100} disabled={disabled} unit="%" onChange={(value) => patch(index, { ...layer, featherStart: value / 100 })} />
                            <MaterialSlider label="底染" value={Math.round(feather.floor * 100)} min={0} max={55} disabled={disabled} unit="%" onChange={(value) => patch(index, { ...layer, featherFloor: value / 100 })} />
                            <MaterialSlider label="锚定" value={Math.round(feather.anchor * 100)} min={0} max={100} disabled={disabled} unit="%" onChange={(value) => patch(index, { ...layer, featherAnchor: value / 100, featherSpread: Math.min(feather.spread, Math.max(0, 1 - value / 100)) })} />
                            <MaterialSlider label="羽化" value={Math.round(feather.spread * 100)} min={0} max={Math.max(1, Math.round((1 - feather.anchor) * 100))} disabled={disabled} unit="%" onChange={(value) => patch(index, { ...layer, featherSpread: value / 100 })} />
                            <MaterialSlider label="曲线" value={feather.gamma} min={0.6} max={3} step={0.05} decimals={2} disabled={disabled} unit="×" onChange={(value) => patch(index, { ...layer, featherGamma: value })} />
                          </div>
                          <label className="material-glass-solid">
                            <input
                              type="checkbox"
                              checked={layer.solid === true}
                              disabled={disabled}
                              onChange={(event) => patch(index, { ...layer, solid: event.currentTarget.checked })}
                            />
                            实心回退：不折射背景，直接用染色铺（弱机 / 降透明模式）
                          </label>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {stack.length > 0 && (
        <div className="material-preset-save">
          {saving ? (
            <div className="material-preset-name-row">
              <input
                className="field-input"
                value={presetName}
                maxLength={40}
                autoFocus
                onChange={(event) => setPresetName(event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return;
                  event.preventDefault();
                  if (editor.saveMaterialPreset(presetName, stack)) {
                    setSaving(false);
                    setPresetName('我的材质');
                  }
                }}
              />
              <button
                type="button"
                className="mini-action"
                onClick={() => {
                  if (editor.saveMaterialPreset(presetName, stack)) {
                    setSaving(false);
                    setPresetName('我的材质');
                  }
                }}
              >
                保存
              </button>
              <button type="button" className="mini-action" onClick={() => setSaving(false)}>
                取消
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="mini-action"
              disabled={disabled || presets.length >= 80}
              onClick={() => {
                setPresetName(`我的材质 ${presets.length + 1}`);
                setSaving(true);
              }}
            >
              存为预设
            </button>
          )}
          <span className="material-save-note">{presets.length}/80 · 只存外观栈</span>
        </div>
      )}
      {presets.length > 0 && (
        <div className="material-user-presets">
          <span className="material-user-presets-label">我的预设</span>
          <div className="material-preset-grid">
            {presets.map((preset) => (
              <div className="material-user-preset" key={preset.id}>
                <button
                  type="button"
                  className="material-preset-tile"
                  title={`${preset.name} · ${preset.layers.length} 层`}
                  disabled={disabled || stack.length >= MAX_MATERIAL_LAYERS}
                  onClick={() => addLayer(preset.layers[0]?.kind ?? 'liquid-glass', preset.layers.map((layer) => ({ ...layer, id: `mat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}` })))}
                >
                  <span className="material-swatch" style={{ background: materialDefinition(preset.layers[0]?.kind ?? 'liquid-glass').swatch }} />
                  <span>{preset.name}</span>
                </button>
                <button
                  type="button"
                  className="icon-btn material-user-remove"
                  title="删除预设"
                  onClick={() => editor.removeMaterialPreset(preset.id)}
                >
                  <IconTrash size={11} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
      <p className="ins-note material-export-note">材质只进 PNG / JPG / PDF，SVG 不导出材质。</p>
    </section>
  );
}

function MaterialLibrarySection() {
  const s = useEditor();
  const presets = s.doc.materialPresets ?? [];
  return (
    <section className="ins-section material-section">
      <div className="ins-title-row">
        <h3 className="ins-title">材质库</h3>
        <span className="style-count">{MATERIAL_PRESET_DEFINITIONS.length + presets.length} 个</span>
      </div>
      
      <div className="material-lib-grid">
        {MATERIAL_PRESET_DEFINITIONS.map((preset) => (
          <div className="material-lib-tile" key={preset.kind} title={preset.hint}>
            <span className="material-swatch" style={{ background: preset.swatch }} />
            <span>{preset.label}</span>
          </div>
        ))}
        {presets.map((preset) => (
          <div className="material-lib-tile is-user" key={preset.id} title={`${preset.name} · ${preset.layers.length} 层`}>
            <span className="material-swatch" style={{ background: materialDefinition(preset.layers[0]?.kind ?? 'liquid-glass').swatch }} />
            <span>{preset.name}</span>
          </div>
        ))}
      </div>
      <p className="ins-note material-export-note">材质只进 PNG / JPG / PDF，SVG 不导出材质。</p>
    </section>
  );
}

function EffectsEditor({ node }: { node: SceneNode }) {
  const effects = node.effects ?? [];
  const disabled = node.locked;

  function patchEffect(index: number, next: Effect) {
    editor.applyPatch(node.id, { effects: effects.map((effect, i) => (i === index ? next : effect)) });
  }

  function removeEffect(index: number) {
    const next = effects.filter((_, i) => i !== index);
    editor.applyPatch(node.id, { effects: next.length > 0 ? next : undefined });
  }

  function addEffect(effect: Effect) {
    editor.applyPatch(node.id, { effects: [...effects, effect] });
  }

  return (
    <section className="ins-section">
      <h3 className="ins-title">效果</h3>
      <div className="effects-block">
        {effects.map((effect, index) => (
          <div className={`effect-card${effect.visible ? '' : ' is-off'}`} key={`${effect.type}-${index}`}>
            <div className="effect-head">
              <span className="effect-type">
                {effect.type === 'drop-shadow'
                  ? '投影'
                  : effect.type === 'inner-shadow'
                    ? '内阴影'
                    : effect.type === 'layer-blur'
                      ? '整层模糊'
                      : effect.type === 'noise'
                        ? '噪点'
                        : '背景模糊'}
              </span>
              <button
                className="mini-action"
                disabled={disabled}
                onClick={() => patchEffect(index, { ...effect, visible: !effect.visible })}
              >
                {effect.visible ? '隐藏' : '显示'}
              </button>
              <button className="mini-action effect-remove" disabled={disabled} onClick={() => removeEffect(index)}>
                移除
              </button>
            </div>
            {effect.type === 'drop-shadow' || effect.type === 'inner-shadow' ? (
              <>
                <ColorField
                  color={effect.color}
                  opacity={effect.opacity}
                  disabled={disabled}
                  onCommit={(hex) => patchEffect(index, { ...effect, color: hex })}
                  onOpacity={(value) => patchEffect(index, { ...effect, opacity: value })}
                />
                <div className="field-grid">
                  <NumField
                    label="X"
                    value={effect.x}
                    disabled={disabled}
                    onCommit={(n) => patchEffect(index, { ...effect, x: n })}
                  />
                  <NumField
                    label="Y"
                    value={effect.y}
                    disabled={disabled}
                    onCommit={(n) => patchEffect(index, { ...effect, y: n })}
                  />
                  <NumField
                    label="模糊"
                    value={effect.blur}
                    min={0}
                    max={1000}
                    disabled={disabled}
                    onCommit={(n) => patchEffect(index, { ...effect, blur: n })}
                  />
                  <NumField
                    label="扩散"
                    value={effect.spread ?? 0}
                    min={-256}
                    max={256}
                    disabled={disabled}
                    onCommit={(n) =>
                      patchEffect(index, {
                        ...effect,
                        spread: Math.max(-256, Math.min(256, n)) || undefined,
                      })
                    }
                  />
                </div>
              </>
            ) : effect.type === 'noise' ? (
              <>
                <ColorField
                  color={effect.color}
                  opacity={effect.opacity}
                  disabled={disabled}
                  onCommit={(hex) => patchEffect(index, { ...effect, color: hex })}
                  onOpacity={(value) => patchEffect(index, { ...effect, opacity: value })}
                />
                <div className="field-grid">
                  <NumField
                    label="颗粒"
                    value={effect.size}
                    min={1}
                    max={64}
                    disabled={disabled}
                    onCommit={(n) => patchEffect(index, { ...effect, size: Math.max(1, Math.min(64, n)) })}
                  />
                  <NumField
                    label="密度%"
                    value={Math.round(effect.density * 100)}
                    min={0}
                    max={100}
                    disabled={disabled}
                    onCommit={(n) =>
                      patchEffect(index, { ...effect, density: Math.max(0, Math.min(100, n)) / 100 })
                    }
                  />
                </div>
              </>
            ) : (
              <div className="field-grid">
                <NumField
                  label="半径"
                  value={effect.blur}
                  min={0}
                  max={1000}
                  disabled={disabled}
                  onCommit={(n) => patchEffect(index, { ...effect, blur: n })}
                />
              </div>
            )}
          </div>
        ))}
        <div className="effect-add-row">
          <button
            className="mini-action"
            disabled={disabled}
            onClick={() => addEffect({ ...DEFAULT_DROP_SHADOW })}
          >
            ＋ 投影
          </button>
          <button
            className="mini-action"
            disabled={disabled}
            onClick={() => addEffect({ ...DEFAULT_INNER_SHADOW })}
          >
            ＋ 内阴影
          </button>
          <button
            className="mini-action"
            disabled={disabled}
            onClick={() => addEffect({ ...DEFAULT_LAYER_BLUR })}
          >
            ＋ 模糊
          </button>
          <button
            className="mini-action"
            disabled={disabled}
            onClick={() => addEffect({ ...DEFAULT_BACKGROUND_BLUR })}
          >
            ＋ 背景模糊
          </button>
          <button
            className="mini-action"
            disabled={disabled}
            onClick={() => addEffect({ ...DEFAULT_NOISE })}
          >
            ＋ 噪点
          </button>
        </div>
      </div>
    </section>
  );
}

function CornerRadiusEditor({ node, radius = true, title }: { node: SceneNode; radius?: boolean; title: string }) {
  const radii = cornerRadiiOf(node);
  const smoothing = cornerSmoothingOf(node);
  const smoothingSupported = ['rect', 'frame', 'section', 'image', 'slice', 'text'].includes(node.type);
  const independent = node.cornerRadii !== undefined;
  const patchCorner = (index: number, value: number) => {
    const next = [...radii] as CornerRadii;
    next[index] = value;
    editor.applyPatch(node.id, { cornerRadii: next, cornerRadius: Math.max(...next) });
  };
  return (
    <>
      <div className="ins-title-row">
        <h3 className="ins-title">{title}</h3>
        {radius && (
          <button
            className="link-btn corner-toggle"
            disabled={node.locked}
            title={independent ? '回到四角统一圆角' : '分别设置左上、右上、右下、左下'}
            onClick={() =>
              independent
                ? editor.applyPatch(node.id, { cornerRadius: radii[0], cornerRadii: undefined })
                : editor.applyPatch(node.id, { cornerRadii: [node.cornerRadius, node.cornerRadius, node.cornerRadius, node.cornerRadius] })
            }
          >
            {independent ? '统一圆角' : '四角独立'}
          </button>
        )}
      </div>
      <div className="field-grid">
        {radius && independent ? (
          (['左上', '右上', '右下', '左下'] as const).map((label, index) => (
            <NumField
              key={label}
              label={label}
              value={radii[index]}
              min={0}
              max={100000}
              disabled={node.locked}
              onCommit={(value) => patchCorner(index, value)}
            />
          ))
        ) : (
          <NumField
            label="圆角"
            value={node.cornerRadius}
            min={0}
            max={100000}
            disabled={node.locked}
            onCommit={(value) => editor.applyPatch(node.id, { cornerRadius: value, cornerRadii: undefined })}
          />
        )}
        {radius && smoothingSupported && (
          <>
            <NumField
              label="平滑"
              value={Math.round(smoothing)}
              min={0}
              max={100}
              disabled={node.locked}
              onCommit={(value) => editor.applyPatch(node.id, { cornerSmoothing: value })}
            />
            <div className="corner-smoothing-presets" role="group" aria-label="圆角平滑预设">
              {[
                { label: '圆形', value: 0, hint: '标准圆弧圆角' },
                { label: 'iOS 60', value: 60, hint: 'Figma 的 iOS 图标超椭圆' },
                { label: '连续 100', value: 100, hint: '全平滑连续曲面' },
              ].map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  className={`mini-action corner-smoothing-chip${Math.round(smoothing) === preset.value ? ' is-on' : ''}`}
                  disabled={node.locked}
                  title={preset.hint}
                  onClick={() => editor.applyPatch(node.id, { cornerSmoothing: preset.value })}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <p className="ins-note corner-smoothing-note">60 超椭圆 · 100 连续曲面。</p>
          </>
        )}
        <NumField
          label="透明"
          value={Math.round(node.opacity * 100)}
          min={0}
          max={100}
          disabled={node.locked}
          onCommit={(value) => editor.applyPatch(node.id, { opacity: value / 100 })}
        />
      </div>
    </>
  );
}

function StylesSection({ node }: { node: SceneNode }) {
  const s = useEditor();
  const [copied, setCopied] = useState('');
  const [exporting, setExporting] = useState(false);
  const [renaming, setRenaming] = useState('');
  const [renameDraft, setRenameDraft] = useState('');
  const [managing, setManaging] = useState(false);
  const styles = orderedStyles(s.doc);
  const kinds: StyleKind[] = [];
  if (node.type === 'rect' || node.type === 'ellipse' || node.type === 'text' || node.type === 'path' || node.type === 'boolean' || node.type === 'frame' || node.type === 'section') {
    kinds.push('fill');
  }
  if (node.type === 'rect' || node.type === 'ellipse' || node.type === 'text' || node.type === 'path' || node.type === 'boolean') kinds.push('stroke');
  if (node.type !== 'slice') kinds.push('effect');
  if (node.type === 'text') kinds.push('text');
  if (node.type === 'frame' || node.type === 'section') kinds.push('grid');
  if (kinds.length === 0) return null;

  return (
    <section className="ins-section">
      <div className="ins-title-row">
        <h3 className="ins-title">样式</h3>
        <span className="style-count">{styles.length} 个</span>
        {styles.length > 1 ? (
          <button type="button" className="link-btn" onClick={() => setManaging((value) => !value)}>
            {managing ? '收起排序' : '排序'}
          </button>
        ) : null}
      </div>
      {managing ? (
        <div className="style-manager">
          {styles.map((style) => {
            const kindStyles = styles.filter((item) => item.kind === style.kind);
            const index = kindStyles.findIndex((item) => item.id === style.id);
            return (
              <div className="style-manager-row" key={style.id}>
                <span className="style-manager-kind">{STYLE_KIND_LABEL[style.kind]}</span>
                <span className="style-manager-name" title={style.name}>{style.name}</span>
                <button
                  type="button"
                  className="mini-icon-btn"
                  title="上移"
                  aria-label={`上移 ${style.name}`}
                  disabled={node.locked || index <= 0}
                  onClick={() => editor.moveStyle(style.id, -1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="mini-icon-btn"
                  title="下移"
                  aria-label={`下移 ${style.name}`}
                  disabled={node.locked || index >= kindStyles.length - 1}
                  onClick={() => editor.moveStyle(style.id, 1)}
                >
                  ↓
                </button>
              </div>
            );
          })}
          <p className="ins-note">只改展示顺序。</p>
        </div>
      ) : null}
      {kinds.map((kind) => {
        const kindStyles = styles.filter((style) => style.kind === kind);
        const currentId = node.styleRefs?.[kind] ?? '';
        const current = currentId ? styles.find((style) => style.id === currentId) : undefined;
        const dirty = Boolean(current && canCreateStyle(kind, node) && !styleMatchesNode(current, node));
        const linked = current
          ? Object.values(s.doc.nodes).filter((item) => item.styleRefs?.[kind] === current.id).length
          : 0;
        const grouped = new Map<string, typeof kindStyles>();
        for (const style of kindStyles) {
          const group = splitStyleName(style.name).group;
          const bucket = grouped.get(group);
          if (bucket) bucket.push(style);
          else grouped.set(group, [style]);
        }
        const groupList = [...grouped.entries()].sort(([a], [b]) => {
          if (!a && b) return -1;
          if (a && !b) return 1;
          return a.localeCompare(b, 'zh');
        });
        return (
          <div className="style-block" key={kind}>
            <div className="style-row">
              <span className="style-label">{STYLE_KIND_LABEL[kind]}</span>
              <select
                className="style-select"
                aria-label={`${STYLE_KIND_LABEL[kind]}样式`}
                value={currentId}
                disabled={node.locked}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  if (!value) editor.detachStyle(kind, node.id);
                  else editor.applyStyle(value, node.id);
                }}
              >
                <option value="">未绑定</option>
                {groupList.map(([group, items]) =>
                  group ? (
                    <optgroup key={group} label={group}>
                      {items.map((style) => (
                        <option key={style.id} value={style.id}>
                          {splitStyleName(style.name).label}
                        </option>
                      ))}
                    </optgroup>
                  ) : (
                    items.map((style) => (
                      <option key={style.id} value={style.id}>
                        {splitStyleName(style.name).label}
                      </option>
                    ))
                  ),
                )}
              </select>
              <button
                type="button"
                className="mini-action"
                disabled={node.locked || !canCreateStyle(kind, node)}
                title={canCreateStyle(kind, node) ? '把当前属性存成命名样式' : '当前没有可保存的样式属性'}
                onClick={() => editor.createStyle(kind, node.id)}
              >
                存为样式
              </button>
            </div>
            {current && (
              <div className="style-status-row">
                {splitStyleName(current.name).group ? (
                  <span className="style-group" title={`命名空间：${splitStyleName(current.name).group}`}>
                    {splitStyleName(current.name).group}
                  </span>
                ) : null}
                {renaming === current.id ? (
                  <input
                    className="style-rename-input"
                    autoFocus
                    value={renameDraft}
                    aria-label="样式名称"
                    onChange={(event) => setRenameDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        editor.renameStyle(current.id, renameDraft);
                        setRenaming('');
                      }
                    }}
                    onBlur={() => {
                      editor.renameStyle(current.id, renameDraft);
                      setRenaming('');
                    }}
                  />
                ) : (
                  <span className={`style-status ${dirty ? 'is-dirty' : ''}`}>
                    {dirty ? '已偏离样式' : '已绑定'} · {linked} 个图层
                  </span>
                )}
                {dirty && (
                  <button type="button" className="link-btn" disabled={node.locked} onClick={() => editor.updateStyle(current.id, node.id)}>
                    同步到样式
                  </button>
                )}
                {renaming !== current.id && (
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => {
                      setRenaming(current.id);
                      setRenameDraft(current.name);
                    }}
                  >
                    重命名
                  </button>
                )}
                <button type="button" className="link-btn" disabled={node.locked} onClick={() => editor.detachStyle(kind, node.id)}>
                  解除
                </button>
                <button type="button" className="link-btn" disabled={node.locked} onClick={() => editor.deleteStyle(current.id)}>
                  删除
                </button>
              </div>
            )}
          </div>
        );
      })}
      {styles.length > 0 && (
        <div className="style-token-actions">
          <button
            type="button"
            className="mini-action"
            title="把命名样式复制为 CSS 变量，可直接粘进项目"
            onClick={() => {
              copyText(styleTokensCss(s.doc)).then(
                (ok) => {
                  setCopied(ok ? '已复制' : '复制失败');
                  if (ok) window.setTimeout(() => setCopied(''), 1800);
                },
                () => setCopied('复制失败'),
              );
            }}
          >
            {copied === '已复制' || copied === '复制失败' ? copied : '复制变量'}
          </button>
          <button
            type="button"
            className="mini-action"
            title="把令牌写成 .css 与 .json 文件，放到工程 exports 目录"
            disabled={exporting || !s.projectId}
            onClick={() => {
              if (!s.projectId || exporting) return;
              setExporting(true);
              setCopied('');
              const base = `${s.doc.name} 设计令牌`;
              Promise.all([
                exportTextFile(s.projectId, base, 'css', styleTokensCss(s.doc)),
                exportTextFile(s.projectId, base, 'json', styleTokensJson(s.doc)),
              ]).then(
                () => {
                  setExporting(false);
                  setCopied('已导出 CSS + JSON');
                  window.setTimeout(() => setCopied(''), 2200);
                },
                (e: unknown) => {
                  setExporting(false);
                  setCopied(`导出失败：${e instanceof Error ? e.message : String(e)}`);
                },
              );
            }}
          >
            {exporting ? '导出中…' : '导出令牌'}
          </button>
        </div>
      )}
      {copied && copied !== '已复制' && (
        <div className={`style-token-status${copied.startsWith('导出失败') ? ' is-error' : ''}`}>{copied}</div>
      )}
      <p className="ins-note">修改图层后可同步到样式。</p>
    </section>
  );
}

function CssSection({ node }: { node: SceneNode }) {
  const s = useEditor();
  const [language, setLanguage] = useState<'css' | 'swiftui' | 'compose'>('css');
  const [copied, setCopied] = useState(false);
  const code =
    language === 'css'
      ? nodeCss(s.doc, node.id)
      : language === 'swiftui'
        ? nodeSwiftUI(s.doc, node.id)
        : nodeCompose(s.doc, node.id);
  if (!code) return null;
  const label = language === 'css' ? 'CSS' : language === 'swiftui' ? 'SwiftUI' : 'Compose';
  return (
    <section className="ins-section">
      <div className="ins-title-row">
        <h3 className="ins-title">代码</h3>
        <button
          type="button"
          className="mini-action"
          title={`复制这个图层的 ${label}，定位相对父画板`}
          onClick={() => {
            copyText(code).then(
              (ok) => {
                setCopied(ok);
                if (ok) window.setTimeout(() => setCopied(false), 1800);
              },
              () => setCopied(false),
            );
          }}
        >
          {copied ? '已复制' : `复制 ${label}`}
        </button>
      </div>
      <div className="code-tabs" role="tablist" aria-label="代码语言">
        {(['css', 'swiftui', 'compose'] as const).map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={language === item}
            className={`code-tab${language === item ? ' is-on' : ''}`}
            onClick={() => {
              setLanguage(item);
              setCopied(false);
            }}
          >
            {item === 'css' ? 'CSS' : item === 'swiftui' ? 'SwiftUI' : 'Compose'}
          </button>
        ))}
      </div>
      <pre className="css-preview">{code}</pre>
    </section>
  );
}

function LayoutChildSection({ node }: { node: SceneNode }) {
  const s = useEditor();
  const parent = node.parentId ? s.doc.nodes[node.parentId] : undefined;
  if (!parent?.layout) return null;
  const horizontal = parent.layout.mode === 'horizontal';
  const absolute = node.layoutPositioning === 'absolute';
  const mainFill = Boolean(node.layoutGrow);
  const crossFill = node.layoutAlignSelf === 'stretch' || (!node.layoutAlignSelf && parent.layout.align === 'stretch');
  return (
    <section className="ins-section">
      <div className="ins-title-row">
        <h3 className="ins-title">布局尺寸</h3>
        <span className="type-chip">自动布局子层</span>
      </div>
      <div className="auto-layout-checks">
        <label className="auto-layout-check">
          <input
            type="checkbox"
            checked={absolute}
            disabled={node.locked}
            onChange={(event) => {
              const on = event.target.checked;
              editor.applyPatch(node.id, {
                layoutPositioning: on ? 'absolute' : undefined,
                x: node.x,
                y: node.y,
                ...(on ? {} : { layoutGrow: undefined, layoutAlignSelf: undefined }),
              });
            }}
          />
          <span>忽略自动布局（绝对定位）</span>
        </label>
      </div>
      {absolute ? (
        <p className="ins-note">不参与流式排版。</p>
      ) : null}
      {parent.layout.mode === 'grid' ? (
        <>
          <div className="field-grid">
            <NumField
              label="跨列"
              value={node.layoutColumnSpan ?? 1}
              min={1}
              max={Math.max(1, Math.min(32, Math.floor(parent.layout.gridColumns ?? 3)))}
              disabled={node.locked}
              onCommit={(n) => {
                const span = Math.max(1, Math.min(32, Math.floor(n)));
                editor.applyPatch(node.id, { layoutColumnSpan: span > 1 ? span : undefined });
              }}
            />
          </div>
          
        </>
      ) : (
        <>
      <div className="auto-layout-checks">
        <label className="auto-layout-check">
          <input
            type="checkbox"
            checked={mainFill}
            disabled={node.locked}
            onChange={(e) => {
              const on = e.target.checked;
              const nextBase = horizontal
                ? { layoutBaseW: node.layoutBaseW ?? node.w }
                : { layoutBaseH: node.layoutBaseH ?? node.h };
              const restore = horizontal
                ? node.layoutBaseW
                  ? { w: node.layoutBaseW }
                  : {}
                : node.layoutBaseH
                  ? { h: node.layoutBaseH }
                  : {};
              editor.applyPatch(node.id, on
                ? { layoutGrow: true, ...nextBase }
                : {
                    layoutGrow: undefined,
                    ...restore,
                    ...(horizontal ? { layoutBaseW: undefined } : { layoutBaseH: undefined }),
                  });
            }}
          />
          <span>{horizontal ? '横向' : '纵向'}填满剩余</span>
        </label>
        <label className="auto-layout-check">
          <input
            type="checkbox"
            checked={crossFill}
            disabled={node.locked}
            onChange={(e) => {
              const on = e.target.checked;
              const nextBase = horizontal
                ? { layoutBaseH: node.layoutBaseH ?? node.h }
                : { layoutBaseW: node.layoutBaseW ?? node.w };
              const restore = horizontal
                ? node.layoutBaseH
                  ? { h: node.layoutBaseH, layoutBaseH: undefined }
                  : {}
                : node.layoutBaseW
                  ? { w: node.layoutBaseW, layoutBaseW: undefined }
                  : {};
              editor.applyPatch(node.id, {
                layoutAlignSelf: on
                  ? 'stretch'
                  : parent.layout?.align === 'stretch'
                    ? 'start'
                    : undefined,
                ...(on ? nextBase : restore),
              });
            }}
          />
          <span>{horizontal ? '纵向' : '横向'}填满</span>
        </label>
      </div>
      <p className="ins-note">Fill 占父级剩余空间。</p>
        </>
      )}
    </section>
  );
}

function ComponentTextInput({ value, disabled, onCommit }: { value: string; disabled?: boolean; onCommit: (text: string) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () => {
    if (draft !== value) onCommit(draft);
  };
  return (
    <input
      className="component-prop-input"
      value={draft}
      disabled={disabled}
      spellCheck={false}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          event.currentTarget.blur();
        }
        if (event.key === 'Escape') {
          setDraft(value);
          event.currentTarget.blur();
        }
      }}
    />
  );
}

function ComponentNumberInput({
  value,
  disabled,
  min,
  max,
  onCommit,
}: {
  value: number;
  disabled?: boolean;
  min?: number;
  max?: number;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const parsed = Number(draft);
    if (!Number.isFinite(parsed) || parsed === value) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.max(min ?? -100000, Math.min(max ?? 100000, parsed));
    setDraft(String(clamped));
    onCommit(clamped);
  };
  return (
    <input
      className="component-prop-input component-prop-number"
      type="number"
      value={draft}
      disabled={disabled}
      min={min}
      max={max}
      step={1}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          event.currentTarget.blur();
        }
        if (event.key === 'Escape') {
          setDraft(String(value));
          event.currentTarget.blur();
        }
      }}
    />
  );
}

function ComponentSwapInput({
  value,
  instanceId,
  propertyId,
}: {
  value: string;
  instanceId: string;
  propertyId: string;
}) {
  const s = useEditor();
  const components = Object.values(s.doc.nodes).filter(
    (candidate) => candidate.type === 'frame' && candidate.isComponent && !candidate.isVariantSet && !candidate.variantSetId,
  );
  return (
    <select
      className="component-prop-input component-prop-select"
      value={value}
      onChange={(event) => editor.setInstanceProperty(instanceId, propertyId, event.target.value)}
    >
      <option value="">选择主组件</option>
      {components.map((candidate) => (
        <option key={candidate.id} value={candidate.id}>
          {candidate.name}
        </option>
      ))}
    </select>
  );
}

function CodeConnectSection({ node }: { node: SceneNode }) {
  const s = useEditor();
  const context = codeConnectForNode(s.doc, node.id);
  const master = context?.master ?? (node.isComponent ? node : null);
  const configured = master?.codeConnect;
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sourceNote, setSourceNote] = useState('');
  const sourceInput = useRef<HTMLInputElement>(null);
  const storyInput = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<CodeConnect>({
    framework: 'react',
    componentName: master?.name ?? 'Button',
    filePath: 'src/components/Button.tsx',
    template: `<${(master?.name ?? 'Button').replace(/\s+/g, '')} />`,
  });

  useEffect(() => {
    const current = master?.codeConnect;
    setEditing(false);
    setCopied(false);
    setSourceNote('');
    setDraft(
      current
        ? { ...current }
        : {
            framework: 'react',
            componentName: master?.name ?? 'Button',
            filePath: 'src/components/Button.tsx',
            template: `<${(master?.name ?? 'Button').replace(/\s+/g, '')} />`,
          },
    );
  }, [master?.id]);

  if (!master) return null;
  const unknown = configured
    ? unknownCodeConnectTokens(configured.template, master.componentProperties ?? [])
    : [];
  const preview = context?.code ?? configured?.template ?? '';
  const isMaster = master.id === node.id || Boolean(node.isComponent);

  const copy = () => {
    if (!preview) return;
    void copyText(preview).then((ok) => {
      if (!ok) return;
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    });
  };

  const readSourceFile = async (file: File) => {
    if (file.size > 2_000_000) {
      setSourceNote('文件超过 2 MB，先精简后再读取');
      return;
    }
    try {
      const text = await file.text();
      const parsed = parseCodeConnectSource(file.name, text, master?.componentProperties ?? []);
      setDraft({
        framework: parsed.framework,
        componentName: parsed.componentName,
        filePath: file.name,
        template: parsed.template,
      });
      setSourceNote(
        `已解析 ${file.name} · 源属性 ${parsed.props.length} · 匹配 ${parsed.matched.length}${parsed.warning ? ` · ${parsed.warning}` : ''}`,
      );
    } catch (err) {
      setSourceNote(err instanceof Error ? err.message : '读取源文件失败');
    }
  };

  const readStorybookFile = async (file: File) => {
    if (file.size > 2_000_000) {
      setSourceNote('Storybook 文件超过 2 MB，先精简后再读取');
      return;
    }
    try {
      const text = await file.text();
      const parsed = parseCodeConnectStorybook(file.name, text, master?.componentProperties ?? []);
      setDraft({
        framework: parsed.framework,
        componentName: parsed.componentName,
        filePath: file.name,
        template: parsed.template,
      });
      setSourceNote(
        `已读取 Storybook ${file.name} · 源属性 ${parsed.props.length} · 匹配 ${parsed.matched.length}${parsed.warning ? ` · ${parsed.warning}` : ''}`,
      );
    } catch (err) {
      setSourceNote(err instanceof Error ? err.message : '读取 Storybook 文件失败');
    }
  };

  return (
    <section className="ins-section code-connect-section">
      <div className="ins-title-row">
        <h3 className="ins-title">Code Connect</h3>
        <span className={`code-connect-badge${configured ? ' is-on' : ''}`}>
          {configured ? configured.framework.toUpperCase() : '未连接'}
        </span>
      </div>
      {!configured && !editing ? (
        <>
          <p className="ins-note">实例按当前属性替换模板里的 {'{{属性名}}'}。</p>
          <button type="button" className="wide-action" onClick={() => setEditing(true)}>
            <span className="component-prop-t">{'</>'}</span>
            <span>连接代码组件</span>
          </button>
        </>
      ) : null}
      {configured && !editing ? (
        <>
          <div className="code-connect-meta">
            <span className="code-connect-name">{configured.componentName}</span>
            <code className="code-connect-path">{configured.filePath || '未填文件路径'}</code>
          </div>
          <pre className="code-connect-preview"><code>{preview}</code></pre>
          {unknown.length ? (
            <p className="code-connect-warn">模板里有未识别的占位符：{unknown.map((token) => `{{${token}}}`).join('、')}</p>
          ) : (
            <p className="ins-note">
              {context?.instance ? '已按当前实例属性填充。' : '主组件使用默认属性。'}
            </p>
          )}
          <div className="code-connect-actions">
            <button type="button" className="wide-action" onClick={copy}>
              <span>{copied ? '已复制' : '复制代码'}</span>
            </button>
            {isMaster ? (
              <>
                <button type="button" className="auto-layout-icon-btn" title="编辑 Code Connect" aria-label="编辑 Code Connect" onClick={() => { setDraft({ ...configured }); setEditing(true); }}>
                  <span className="component-prop-t">✎</span>
                </button>
                <button type="button" className="auto-layout-icon-btn" title="断开 Code Connect" aria-label="断开 Code Connect" onClick={() => editor.setCodeConnect(master.id, null)}>
                  <IconClose size={13} />
                </button>
              </>
            ) : null}
          </div>
        </>
      ) : null}
      {editing ? (
        <div className="code-connect-form">
          <div className="code-connect-source">
            <div className="code-connect-source-actions">
              <button type="button" className="wide-action" onClick={() => sourceInput.current?.click()}>
                从源文件读取
              </button>
              <button type="button" className="wide-action" onClick={() => storyInput.current?.click()}>
                从 Storybook 读取
              </button>
            </div>
            <input
              ref={sourceInput}
              type="file"
              accept=".tsx,.jsx,.ts,.js,.vue,.swift,.html,.htm,.txt"
              aria-label="选择 Code Connect 源文件"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void readSourceFile(file);
              }}
            />
            <input
              ref={storyInput}
              type="file"
              accept=".tsx,.jsx,.ts,.js,.json"
              aria-label="选择 Storybook 文件"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void readStorybookFile(file);
              }}
            />
            <span className="code-connect-source-note">
              {sourceNote || '选组件源文件或 Storybook，自动填框架、组件名与属性占位符'}
            </span>
          </div>
          <label className="code-connect-field">
            <span>框架</span>
            <select
              value={draft.framework}
              onChange={(event) => setDraft((current) => ({ ...current, framework: event.target.value as CodeConnect['framework'] }))}
            >
              <option value="react">React</option>
              <option value="vue">Vue</option>
              <option value="swiftui">SwiftUI</option>
              <option value="html">HTML</option>
            </select>
          </label>
          <label className="code-connect-field">
            <span>组件名</span>
            <input
              value={draft.componentName}
              onChange={(event) => setDraft((current) => ({ ...current, componentName: event.target.value }))}
              placeholder="Button"
            />
          </label>
          <label className="code-connect-field">
            <span>文件路径</span>
            <input
              value={draft.filePath}
              onChange={(event) => setDraft((current) => ({ ...current, filePath: event.target.value }))}
              placeholder="src/components/Button.tsx"
            />
          </label>
          <label className="code-connect-field is-block">
            <span>代码模板</span>
            <textarea
              value={draft.template}
              onChange={(event) => setDraft((current) => ({ ...current, template: event.target.value }))}
              rows={4}
              spellCheck={false}
              placeholder={`<${(draft.componentName || 'Button').replace(/\s+/g, '')} label="{{文本}}" />`}
            />
          </label>
          {(master.componentProperties ?? []).length ? (
            <div className="code-connect-tokens">
              <span>插入属性</span>
              {(master.componentProperties ?? []).map((property) => (
                <button
                  key={property.id}
                  type="button"
                  onClick={() => setDraft((current) => ({ ...current, template: `${current.template}{{${property.name}}}` }))}
                >
                  {property.name}
                </button>
              ))}
            </div>
          ) : null}
          <div className="code-connect-actions">
            <button
              type="button"
              className="wide-action is-primary"
              disabled={!draft.componentName.trim() || !draft.template.trim()}
              onClick={() => {
                if (!draft.componentName.trim() || !draft.template.trim()) return;
                editor.setCodeConnect(master.id, draft);
                setEditing(false);
              }}
            >
              保存映射
            </button>
            <button type="button" className="wide-action" onClick={() => setEditing(false)}>取消</button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function ComponentPropertySection({ node }: { node: SceneNode }) {
  const s = useEditor();
  const owner = componentPropertyOwner(s.doc, node.id);
  const instanceProperties = node.componentOf ? propertiesForInstance(s.doc, node) : [];
  const path = owner && owner.id !== node.id ? instancePath(s.doc, owner.id, node.id) : null;
  const localProperties = path
    ? (owner?.componentProperties ?? []).filter((property) => property.path === path)
    : [];

  if (node.componentOf) {
    if (instanceProperties.length === 0) {
      const main = s.doc.nodes[node.componentOf];
      return (
        <>
          <section className="ins-section main-component-section">
            <div className="ins-title-row">
              <h3 className="ins-title">主组件</h3>
              <span className="style-count main-component-name">{main?.name ?? '已丢失'}</span>
            </div>
            <button className="wide-action go-main-component" onClick={() => { editor.goToMainComponent(); }}>
              跳到主组件
            </button>
            
          </section>
          <CodeConnectSection node={node} />
        </>
      );
    }
    return (
      <>
      <section className="ins-section component-property-section">
        <div className="ins-title-row">
          <h3 className="ins-title">组件属性</h3>
          <button
            className="mini-action go-main-component"
            title="选中并跳到这个实例的主组件"
            onClick={() => { editor.goToMainComponent(); }}
          >
            跳到主组件
          </button>
          <span className="style-count">{instanceProperties.length} 项</span>
        </div>
        {instanceProperties.map((property) => {
          const value = instancePropertyValue(node, property);
          if (property.type === 'boolean') {
            return (
              <label key={property.id} className="component-prop-row">
                <span>{property.name}</span>
                <input
                  type="checkbox"
                  checked={Boolean(value)}
                  onChange={(event) => editor.setInstanceProperty(node.id, property.id, event.target.checked)}
                />
              </label>
            );
          }
          if (property.type === 'swap') {
            return (
              <div key={property.id} className="component-prop-text">
                <span>{property.name}</span>
                <ComponentSwapInput value={String(value)} instanceId={node.id} propertyId={property.id} />
              </div>
            );
          }
          if (property.type === 'numeric') {
            return (
              <div key={property.id} className="component-prop-text">
                <span>{property.name}</span>
                <ComponentNumberInput
                  value={Number(value)}
                  min={property.numericField === 'opacity' ? 0 : undefined}
                  max={property.numericField === 'opacity' ? 1 : undefined}
                  onCommit={(next) => editor.setInstanceProperty(node.id, property.id, next)}
                />
              </div>
            );
          }
          return (
            <div key={property.id} className="component-prop-text">
              <span>{property.name}</span>
              <ComponentTextInput
                value={String(value)}
                onCommit={(text) => editor.setInstanceProperty(node.id, property.id, text)}
              />
            </div>
          );
        })}
        <p className="ins-note">只改当前实例；换组件保留位置。</p>
      </section>
      <CodeConnectSection node={node} />
      </>
    );
  }

  if (!owner || owner.id === node.id || !path) {
    return node.isComponent ? <CodeConnectSection node={node} /> : null;
  }
  const hasBoolean = localProperties.some((property) => property.type === 'boolean');
  const hasText = localProperties.some((property) => property.type === 'text');
  const hasSwap = localProperties.some((property) => property.type === 'swap');
  const hasNumeric = localProperties.some((property) => property.type === 'numeric');
  const typeLabel: Record<ComponentProperty['type'], string> = {
    boolean: '显示 / 隐藏',
    text: '文本',
    swap: 'Instance swap',
    numeric: '数值',
  };

  return (
    <>
    <section className="ins-section component-property-section">
      <div className="ins-title-row">
        <h3 className="ins-title">组件属性</h3>
        <span className="style-count">{localProperties.length ? `${localProperties.length} 项` : '未暴露'}</span>
      </div>
      {localProperties.map((property: ComponentProperty) => (
        <div key={property.id} className="component-prop-existing">
          <span>{typeLabel[property.type]} · {property.name}</span>
          {property.type === 'numeric' ? (
            <select
              className="component-prop-field"
              value={property.numericField ?? 'opacity'}
              onChange={(event) =>
                editor.setComponentPropertyNumericField(
                  owner.id,
                  property.id,
                  event.target.value as 'opacity' | 'cornerRadius' | 'fontSize' | 'rotation',
                )
              }
            >
              <option value="opacity">不透明度</option>
              <option value="cornerRadius">圆角</option>
              <option value="fontSize">字号</option>
              <option value="rotation">旋转</option>
            </select>
          ) : null}
          <button
            type="button"
            className="auto-layout-icon-btn"
            title="移除组件属性"
            aria-label="移除组件属性"
            onClick={() => editor.removeComponentProperty(owner.id, property.id)}
          >
            <IconClose size={13} />
          </button>
        </div>
      ))}
      <div className="component-prop-add">
        {!hasBoolean ? (
          <button type="button" className="wide-action" onClick={() => editor.addComponentProperty(node.id, 'boolean')}>
            <IconEye size={14} />
            <span>设为显隐属性</span>
          </button>
        ) : null}
        {node.type === 'text' && !hasText ? (
          <button type="button" className="wide-action" onClick={() => editor.addComponentProperty(node.id, 'text')}>
            <span className="component-prop-t">T</span>
            <span>设为文本属性</span>
          </button>
        ) : null}
        {node.componentOf && !hasSwap ? (
          <button type="button" className="wide-action" onClick={() => editor.addComponentProperty(node.id, 'swap')}>
            <IconComponent size={14} />
            <span>设为 Instance swap</span>
          </button>
        ) : null}
        {!hasNumeric ? (
          <button type="button" className="wide-action" onClick={() => editor.addComponentProperty(node.id, 'numeric')}>
            <span className="component-prop-t">#</span>
            <span>设为数值属性</span>
          </button>
        ) : null}
      </div>
      
    </section>
    <CodeConnectSection node={node} />
    </>
  );
}

function AutoLayoutSection({ node }: { node: SceneNode }) {
  if (!supportsAutoLayout(node)) return null;
  const layout = node.layout;
  const disabled = node.locked;
  const update = (next: Partial<AutoLayout>) => {
    if (!layout) return;
    editor.applyPatch(node.id, { layout: { ...layout, ...next } });
  };
  const updatePadding = (side: 'top' | 'right' | 'bottom' | 'left', value: number) => {
    if (!layout) return;
    update({ padding: { ...layout.padding, [side]: value } });
  };
  const hugWidth = layout ? layout.hugWidth ?? (layout.mode === 'horizontal' && layout.hug) : false;
  const hugHeight = layout ? layout.hugHeight ?? (layout.mode === 'vertical' && layout.hug) : false;
  const updateHug = (axis: 'width' | 'height', value: boolean) => {
    if (!layout) return;
    update({
      hug: false,
      hugWidth: axis === 'width' ? value : hugWidth,
      hugHeight: axis === 'height' ? value : hugHeight,
    });
  };

  return (
    <section className="ins-section">
      <div className="ins-title-row">
        <h3 className="ins-title">自动布局</h3>
        {layout ? (
          <div className="auto-layout-head-actions">
            <button
              type="button"
              className="auto-layout-icon-btn"
              title="重排"
              aria-label="重排"
              disabled={disabled}
              onClick={() => editor.applyPatch(node.id, { layout: { ...layout } })}
            >
              <IconRefresh size={14} />
            </button>
            <button
              type="button"
              className="auto-layout-icon-btn"
              title="关闭自动布局"
              aria-label="关闭自动布局"
              disabled={disabled}
              onClick={() => editor.applyPatch(node.id, { layout: undefined })}
            >
              <IconClose size={14} />
            </button>
          </div>
        ) : null}
      </div>
      {!layout ? (
        <>
          <button type="button" className="wide-action" disabled={disabled} onClick={() => editor.applyPatch(node.id, { layout: defaultAutoLayout() })}>
            <IconFlowHorizontal size={15} />
            <span>开启自动布局</span>
          </button>
          
        </>
      ) : (
        <>
          <div className="auto-layout-mode" role="group" aria-label="自动布局方向">
            {([
              ['horizontal', '横向'],
              ['vertical', '纵向'],
              ['grid', '网格'],
            ] as const).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                className={`auto-layout-mode-btn${layout.mode === mode ? ' is-on' : ''}`}
                disabled={disabled}
                onClick={() => update({ mode })}
              >
                {mode === 'horizontal' ? (
                  <IconFlowHorizontal size={14} />
                ) : mode === 'vertical' ? (
                  <IconFlowVertical size={14} />
                ) : (
                  <IconGridLayout size={14} />
                )}
                <span>{label}</span>
              </button>
            ))}
          </div>
          <div className="field-grid auto-layout-numbers">
            <NumField label="间距" value={layout.gap} min={0} max={10000} disabled={disabled} onCommit={(n) => update({ gap: n })} />
            {(layout.mode === 'grid' || (layout.mode === 'horizontal' && layout.wrap)) && (
              <NumField
                label="行距"
                value={layout.rowGap ?? layout.gap}
                min={0}
                max={10000}
                disabled={disabled}
                onCommit={(n) => update({ rowGap: n })}
              />
            )}
            {layout.mode === 'grid' ? (
              <NumField
                label="列数"
                value={layout.gridColumns ?? 3}
                min={1}
                max={32}
                disabled={disabled}
                onCommit={(n) => {
                  const cols = Math.max(1, Math.min(32, Math.floor(n)));
                  update({
                    gridColumns: cols,
                    ...(layout.gridColumnWidths
                      ? { gridColumnWidths: layout.gridColumnWidths.slice(0, cols) }
                      : {}),
                  });
                }}
              />
            ) : null}
          </div>
          {layout.mode === 'grid' ? (
            <div className="auto-layout-grid-widths">
              <div className="auto-layout-limit-head">逐列宽 <span>0 = 弹性</span></div>
              <div className="field-grid auto-layout-grid-width-grid">
                {Array.from({ length: Math.max(1, Math.min(32, Math.floor(layout.gridColumns ?? 3))) }, (_, index) => (
                  <NumField
                    key={index}
                    label={`列${index + 1}`}
                    value={layout.gridColumnWidths?.[index] ?? 0}
                    min={0}
                    max={100000}
                    disabled={disabled}
                    onCommit={(n) => {
                      const cols = Math.max(1, Math.min(32, Math.floor(layout.gridColumns ?? 3)));
                      const widths = Array.from({ length: cols }, (_, at) => layout.gridColumnWidths?.[at] ?? 0);
                      widths[index] = n > 0 ? n : 0;
                      update({ gridColumnWidths: widths });
                    }}
                  />
                ))}
              </div>
            </div>
          ) : null}
          <div className="auto-layout-padding">
            <span className="auto-layout-padding-label">内边距</span>
            <div className="field-grid">
              <NumField label="上" value={layout.padding.top} min={0} max={100000} disabled={disabled} onCommit={(n) => updatePadding('top', n)} />
              <NumField label="右" value={layout.padding.right} min={0} max={100000} disabled={disabled} onCommit={(n) => updatePadding('right', n)} />
              <NumField label="下" value={layout.padding.bottom} min={0} max={100000} disabled={disabled} onCommit={(n) => updatePadding('bottom', n)} />
              <NumField label="左" value={layout.padding.left} min={0} max={100000} disabled={disabled} onCommit={(n) => updatePadding('left', n)} />
            </div>
          </div>
          <div className="field-grid">
            <SelectField
              label="交叉轴"
              value={layout.align}
              disabled={disabled}
              options={[
                { value: 'start', label: '起始' },
                { value: 'center', label: '居中' },
                { value: 'end', label: '末尾' },
                { value: 'stretch', label: '拉伸' },
              ]}
              onChange={(value) => update({ align: value as LayoutAlign })}
            />
            <SelectField
              label="主轴"
              value={layout.justify}
              disabled={disabled}
              options={[
                { value: 'start', label: '起始' },
                { value: 'center', label: '居中' },
                { value: 'end', label: '末尾' },
                { value: 'space-between', label: '两端' },
              ]}
              onChange={(value) => update({ justify: value as LayoutJustify })}
            />
          </div>
          <div className="auto-layout-checks">
            <label className="auto-layout-check">
              <input type="checkbox" checked={hugWidth} disabled={disabled} onChange={(e) => updateHug('width', e.target.checked)} />
              <span>适应宽度</span>
            </label>
            <label className="auto-layout-check">
              <input type="checkbox" checked={hugHeight} disabled={disabled} onChange={(e) => updateHug('height', e.target.checked)} />
              <span>适应高度</span>
            </label>
            <label className="auto-layout-check">
              <input
                type="checkbox"
                checked={Boolean(layout.wrap)}
                disabled={disabled || layout.mode !== 'horizontal'}
                onChange={(e) => update({ wrap: e.target.checked })}
              />
              <span>换行</span>
            </label>
          </div>
          <SelectField
            label="堆叠"
            value={layout.stackOrder ?? 'last'}
            disabled={disabled}
            options={[
              { value: 'last', label: '最后在上' },
              { value: 'first', label: '最先在上' },
            ]}
            onChange={(value) => update({ stackOrder: value as 'last' | 'first' })}
          />
          <div className="auto-layout-limit-head">尺寸约束 <span>0 = 不限制</span></div>
          <div className="field-grid auto-layout-numbers">
            <NumField label="最小宽" value={layout.minWidth ?? 0} min={0} max={100000} disabled={disabled} onCommit={(n) => update({ minWidth: n > 0 ? n : undefined })} />
            <NumField label="最大宽" value={layout.maxWidth ?? 0} min={0} max={100000} disabled={disabled} onCommit={(n) => update({ maxWidth: n > 0 ? n : undefined })} />
            <NumField label="最小高" value={layout.minHeight ?? 0} min={0} max={100000} disabled={disabled} onCommit={(n) => update({ minHeight: n > 0 ? n : undefined })} />
            <NumField label="最大高" value={layout.maxHeight ?? 0} min={0} max={100000} disabled={disabled} onCommit={(n) => update({ maxHeight: n > 0 ? n : undefined })} />
          </div>
          <p className="ins-note">横向固定宽度才换行。</p>
        </>
      )}
    </section>
  );
}

/** Figma Section 的八色标签板；第一个是默认灰。 */
const SECTION_TINTS = [
  { hex: '#8A857C', name: '灰' },
  { hex: '#D64545', name: '红' },
  { hex: '#DE8A2B', name: '橙' },
  { hex: '#C9A227', name: '黄' },
  { hex: '#2F855A', name: '绿' },
  { hex: '#2E6BE6', name: '蓝' },
  { hex: '#7B5BD6', name: '紫' },
  { hex: '#C94C8B', name: '粉' },
];

function SectionLabelSection({ node }: { node: SceneNode }) {
  const disabled = node.locked;
  const assets = Object.values(useEditor().doc.assets ?? {});
  const current = (node.sectionLabelColor ?? SECTION_TINTS[0].hex).toLowerCase();
  return (
    <section className="ins-section">
      <div className="ins-title-row">
        <h3 className="ins-title">区块色板</h3>
        <span className="ins-title-hint">标题底色</span>
      </div>
      <div className="section-tint-row">
        {SECTION_TINTS.map((tint) => (
          <button
            key={tint.hex}
            className={`section-tint${current === tint.hex.toLowerCase() ? ' is-on' : ''}`}
            style={{ background: tint.hex }}
            title={tint.name}
            aria-label={tint.name}
            aria-pressed={current === tint.hex.toLowerCase()}
            disabled={disabled}
            onClick={() =>
              editor.applyPatch(node.id, {
                sectionLabelColor: tint.hex === SECTION_TINTS[0].hex ? undefined : tint.hex,
              })
            }
          />
        ))}
        <input
          key={`${node.id}-${current}`}
          className="section-tint-hex"
          defaultValue={node.sectionLabelColor ?? ''}
          placeholder="#RRGGBB"
          aria-label="自定义区块标题色"
          spellCheck={false}
          disabled={disabled}
          onBlur={(event) => {
            const raw = event.currentTarget.value.trim();
            const hex = raw.startsWith('#') ? raw : `#${raw}`;
            if (!/^#[0-9a-f]{6}$/i.test(hex)) {
              event.currentTarget.value = node.sectionLabelColor ?? '';
              return;
            }
            if (hex.toLowerCase() !== current) editor.applyPatch(node.id, { sectionLabelColor: hex.toUpperCase() });
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
            if (event.key === 'Escape') {
              event.currentTarget.value = node.sectionLabelColor ?? '';
              event.currentTarget.blur();
            }
          }}
        />
      </div>
      <label className="proto-target-row">
        <span className="field-label">标题</span>
        <input
          className="flow-desc-input"
          defaultValue={node.sectionTitle ?? ''}
          placeholder={node.name}
          maxLength={200}
          disabled={disabled}
          onBlur={(event) => {
            const value = event.currentTarget.value.trim();
            editor.applyPatch(node.id, { sectionTitle: value || undefined });
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
            if (event.key === 'Escape') {
              event.currentTarget.value = node.sectionTitle ?? '';
              event.currentTarget.blur();
            }
          }}
        />
      </label>
      <div className="field-grid">
        <NumField
          label="字号"
          value={node.sectionLabelSize ?? 12}
          min={8}
          max={32}
          disabled={disabled}
          onCommit={(n) => editor.applyPatch(node.id, { sectionLabelSize: n === 12 ? undefined : n })}
        />
        <label className="auto-layout-check section-label-check">
          <input
            type="checkbox"
            checked={node.sectionLabelBold !== false}
            disabled={disabled}
            onChange={(event) => editor.applyPatch(node.id, { sectionLabelBold: event.target.checked ? undefined : false })}
          />
          <span>粗体</span>
        </label>
        <label className="auto-layout-check section-label-check">
          <input
            type="checkbox"
            checked={node.sectionLabelHidden === true}
            disabled={disabled}
            onChange={(event) => editor.applyPatch(node.id, { sectionLabelHidden: event.target.checked || undefined })}
          />
          <span>隐藏标题</span>
        </label>
      </div>
      <label className="proto-target-row">
        <span className="field-label">文字色</span>
        <input
          key={`${node.id}-label-${node.sectionLabelTextColor ?? 'auto'}`}
          className="section-tint-hex section-label-text"
          defaultValue={node.sectionLabelTextColor ?? ''}
          placeholder="自动"
          aria-label="区块标题文字色"
          spellCheck={false}
          disabled={disabled || node.sectionLabelHidden === true}
          onBlur={(event) => {
            const raw = event.currentTarget.value.trim();
            if (!raw) {
              editor.applyPatch(node.id, { sectionLabelTextColor: undefined });
              return;
            }
            const hex = raw.startsWith('#') ? raw : `#${raw}`;
            if (!/^#[0-9a-f]{6}$/i.test(hex)) {
              event.currentTarget.value = node.sectionLabelTextColor ?? '';
              return;
            }
            editor.applyPatch(node.id, { sectionLabelTextColor: hex.toUpperCase() });
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
            if (event.key === 'Escape') {
              event.currentTarget.value = node.sectionLabelTextColor ?? '';
              event.currentTarget.blur();
            }
          }}
        />
      </label>
      <label className="proto-target-row">
        <span className="field-label">封面</span>
        <select
          className="proto-select"
          value={node.sectionCoverAssetId ?? ''}
          disabled={disabled || assets.length === 0 || node.sectionLabelHidden === true}
          aria-label="区块封面缩略图"
          onChange={(event) =>
            editor.applyPatch(node.id, { sectionCoverAssetId: event.currentTarget.value || undefined })
          }
        >
          <option value="">无</option>
          {assets.map((asset) => (
            <option key={asset.id} value={asset.id}>
              {asset.name}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}

function LayoutGridSection({ node }: { node: SceneNode }) {
  if (node.type !== 'frame' && node.type !== 'section') return null;
  const grids = node.layoutGrids ?? [];
  const disabled = node.locked;
  const patch = (id: string, next: Partial<LayoutGrid>) => {
    editor.applyPatch(node.id, {
      layoutGrids: grids.map((grid) => (grid.id === id ? { ...grid, ...next } : grid)),
    });
  };
  const add = (type: LayoutGrid['type']) => {
    editor.applyPatch(node.id, { layoutGrids: [...grids, nextLayoutGrid(node, type)] });
  };
  const remove = (id: string) => {
    editor.applyPatch(node.id, { layoutGrids: grids.filter((grid) => grid.id !== id) });
  };
  const labels: Record<LayoutGrid['type'], string> = { columns: '列', rows: '行', grid: '网格' };
  const toast = (detail: string) => window.dispatchEvent(new CustomEvent('groma:toast', { detail }));
  const copyTokens = async () => {
    if (grids.length === 0) return;
    try {
      await navigator.clipboard.writeText(exportGridTokens(grids));
      toast('已复制网格令牌');
    } catch {
      toast('复制网格令牌失败');
    }
  };
  const pasteTokens = async () => {
    try {
      const imported = importGridTokens(await navigator.clipboard.readText());
      if (!imported) {
        toast('剪贴板里不是网格令牌');
        return;
      }
      const next = [...grids, ...imported].slice(0, 8);
      editor.applyPatch(node.id, { layoutGrids: next });
      toast(`已粘贴 ${next.length - grids.length} 条网格`);
    } catch {
      toast('粘贴网格令牌失败');
    }
  };

  return (
    <section className="ins-section">
      <div className="ins-title-row">
        <h3 className="ins-title">布局网格</h3>
        <div className="layout-grid-token-row">
          <span className="style-count">{grids.length ? `${grids.length} 条` : '无'}</span>
          <button type="button" className="layout-grid-token" disabled={disabled || grids.length === 0} onClick={() => void copyTokens()}>
            复制
          </button>
          <button type="button" className="layout-grid-token" disabled={disabled || grids.length >= 8} onClick={() => void pasteTokens()}>
            粘贴
          </button>
        </div>
      </div>
      <div className="layout-grid-add">
        {(['columns', 'rows', 'grid'] as const).map((type) => (
          <button
            key={type}
            type="button"
            className="layout-grid-add-btn"
            disabled={disabled || grids.length >= 8}
            onClick={() => add(type)}
          >
            + {labels[type]}
          </button>
        ))}
      </div>
      {grids.map((grid) => (
        <div key={grid.id} className="layout-grid-card">
          <div className="layout-grid-head">
            <label className="auto-layout-check">
              <input
                type="checkbox"
                checked={grid.visible}
                disabled={disabled}
                onChange={(event) => patch(grid.id, { visible: event.target.checked })}
              />
              <span>{labels[grid.type]}</span>
            </label>
            <select
              className="proto-select layout-grid-type"
              value={grid.type}
              disabled={disabled}
              aria-label="布局网格类型"
              onChange={(event) => patch(grid.id, { type: event.currentTarget.value as LayoutGrid['type'] })}
            >
              <option value="columns">列</option>
              <option value="rows">行</option>
              <option value="grid">网格</option>
            </select>
            <button
              type="button"
              className="layout-grid-remove"
              title="删除这条网格"
              aria-label="删除这条网格"
              disabled={disabled}
              onClick={() => remove(grid.id)}
            >
              ×
            </button>
          </div>
          <ColorField
            color={grid.color}
            opacity={grid.opacity}
            disabled={disabled}
            onCommit={(hex) => patch(grid.id, { color: hex })}
            onOpacity={(value) => patch(grid.id, { opacity: value })}
          />
          {grid.type === 'grid' ? (
            <div className="field-grid">
              <NumField label="格" value={grid.sectionSize} min={1} max={10000} disabled={disabled} onCommit={(n) => patch(grid.id, { sectionSize: n })} />
              <NumField label="留白" value={grid.margin} min={0} max={100000} disabled={disabled} onCommit={(n) => patch(grid.id, { margin: n })} />
            </div>
          ) : (
            <div className="field-grid layout-grid-numbers">
              <NumField label={grid.type === 'columns' ? '列数' : '行数'} value={grid.count} min={1} max={128} disabled={disabled} onCommit={(n) => patch(grid.id, { count: n })} />
              <NumField label="间距" value={grid.gutter} min={0} max={10000} disabled={disabled} onCommit={(n) => patch(grid.id, { gutter: n })} />
              <NumField label="留白" value={grid.margin} min={0} max={100000} disabled={disabled} onCommit={(n) => patch(grid.id, { margin: n })} />
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

const TRIGGER_LABEL: Record<NonNullable<SceneNode['prototype']>['trigger'] & string, string> = {
  click: '点击',
  hover: '悬停',
  press: '按下',
  'mouse-enter': '鼠标进入',
  'mouse-leave': '鼠标离开',
  'mouse-down': '鼠标按下',
  'mouse-up': '鼠标松开',
  'after-delay': '延迟之后',
  'page-load': '页面加载',
  'drag-left': '向左拖拽',
  'drag-right': '向右拖拽',
  'drag-up': '向上拖拽',
  'drag-down': '向下拖拽',
  key: '按键',
};
const TRANSITION_LABEL: Record<'instant' | 'dissolve' | 'slide' | 'smart', string> = {
  instant: '瞬时',
  dissolve: '溶解',
  slide: '滑动',
  smart: '智能动画',
};

function PrototypeSection({ node }: { node: SceneNode }) {
  const s = useEditor();
  const page = s.doc.pages.find((item) => item.id === s.pageId) ?? s.doc.pages[0];
  const frames = framesInPage(s.doc, page).filter(
    (frame) => frame.id !== node.id && !frame.isVariantSet && !frame.variantSetId,
  );
  const easing = node.prototype?.easing ?? [0.2, 0.8, 0.2, 1];
  const linked = node.prototype?.targetId ?? '';
  const protoVariables = Object.values(s.doc.variables ?? {}).flatMap((collection) =>
    Object.values(collection.variables)
      .filter((variable) => !variable.alias)
      .map((variable) => ({ ...variable, collectionName: collection.name })),
  );
  const protoCollections = Object.values(s.doc.variables ?? {});
  const selectedProtoCollection =
    protoCollections.find((collection) => collection.id === node.prototype?.variableCollectionId) ?? null;
  const selectedProtoMode =
    selectedProtoCollection?.modes.find((mode) => mode.id === node.prototype?.variableModeId) ?? null;
  const selectedVariable = node.prototype?.variableId ? variableById(s.doc, node.prototype.variableId) : null;
  const conditionVariable = node.prototype?.conditionVariableId
    ? variableById(s.doc, node.prototype.conditionVariableId)
    : null;
  const conditionBranches = node.prototype?.conditionBranches ?? [];
  const hasConditionBranches = conditionBranches.length > 0;
  const selectedVariableValue = selectedVariable ? variableValue(s.doc, selectedVariable.id) : null;
  const variableValueText =
    node.prototype?.variableValue !== undefined
      ? String(node.prototype.variableValue)
      : selectedVariableValue === null
        ? ''
        : String(selectedVariableValue);
  const scrollFrame = nearestFrame(s.doc, node.id);
  const protoSummary = node.prototype
    ? `${TRIGGER_LABEL[node.prototype.trigger ?? 'click']} · ${prototypeActionLabels.find((item) => item.value === (node.prototype?.action ?? 'navigate'))?.label ?? '导航到'}`
    : '无交互';
  const scrollTargets = useMemo(() => {
    if (!scrollFrame) return [] as { id: string; name: string; depth: number }[];
    const list: { id: string; name: string; depth: number }[] = [];
    const walk = (id: string, depth: number) => {
      const child = s.doc.nodes[id];
      if (!child || !child.visible) return;
      list.push({ id: child.id, name: child.name, depth });
      for (const grandchild of child.children) walk(grandchild, depth + 1);
    };
    for (const childId of scrollFrame.children) walk(childId, 0);
    return list;
  }, [s.doc, scrollFrame?.id]);
  const missing = Boolean(linked && !s.doc.nodes[linked]);
  const parent = node.parentId ? s.doc.nodes[node.parentId] : undefined;
  const scrollingParent =
    parent?.type === 'frame' && (parent.scrollOverflow ?? 'none') !== 'none' ? parent : null;
  const fixedBlocked = Boolean(scrollingParent?.layout && node.layoutPositioning !== 'absolute');
  const stickyBlocked = Boolean(scrollingParent && scrollingParent.scrollOverflow === 'horizontal');
  const overlayDest = node.type === 'frame' && overlayDestinationIds(s.doc.nodes).has(node.id);
  // 互动组件：从选中层往上找最近的实例，取它主组件所属变体集里的其它变体作为“切换变体”的目标。
  const variantTargets: { id: string; name: string }[] = (() => {
    let cursor: SceneNode | undefined = node;
    while (cursor) {
      const master = cursor.componentOf ? s.doc.nodes[cursor.componentOf] : undefined;
      const setId = master?.variantSetId;
      const set = setId ? s.doc.nodes[setId] : undefined;
      if (set && set.isVariantSet) {
        return set.children
          .map((id) => s.doc.nodes[id])
          .filter((child): child is SceneNode => Boolean(child) && child.id !== master?.id)
          .map((child) => ({ id: child.id, name: child.name }));
      }
      cursor = cursor.parentId ? s.doc.nodes[cursor.parentId] : undefined;
    }
    return [];
  })();

  return (
    <section className="ins-section">
      <div className="ins-title-row">
        <h3 className="ins-title">原型</h3>
        <span className="style-count">{protoSummary}</span>
      </div>
      {node.type === 'frame' ? (
        <>
          {parent?.type === 'page' ? (
            <>
              <label className="auto-layout-check">
                <input
                  type="checkbox"
                  checked={node.flowStart === true}
                  disabled={node.locked}
                  onChange={(event) => editor.setFlowStart(node.id, event.target.checked, node.flowDescription)}
                />
                流程起点
              </label>
              {node.flowStart ? (
                <input
                  className="flow-desc-input"
                  placeholder="流程描述（可选）"
                  defaultValue={node.flowDescription ?? ''}
                  disabled={node.locked}
                  onBlur={(event) => editor.setFlowStart(node.id, true, event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.currentTarget.blur();
                  }}
                />
              ) : null}
            </>
          ) : null}
          <SelectField
            label="滚动"
            value={node.scrollOverflow ?? 'none'}
            disabled={node.locked}
            options={[
              { value: 'none', label: '不滚动' },
              { value: 'vertical', label: '垂直' },
              { value: 'horizontal', label: '水平' },
              { value: 'both', label: '双向' },
            ]}
            onChange={(value) =>
              editor.applyPatch(node.id, {
                scrollOverflow: value === 'none' ? undefined : (value as 'vertical' | 'horizontal' | 'both'),
              })
            }
          />
          <label className="auto-layout-check">
            <input
              type="checkbox"
              checked={node.clipContent}
              disabled={node.locked}
              onChange={(event) => editor.applyPatch(node.id, { clipContent: event.target.checked })}
            />
            <span>裁剪超出画板的内容</span>
          </label>
        </>
      ) : null}
      {scrollingParent ? (
        <>
          <label className="proto-target-row">
            <span className="field-label">滚动位置</span>
            <select
              className="proto-select"
              value={node.scrollPosition ?? 'scroll'}
              disabled={node.locked}
              aria-label="滚动位置"
              onChange={(event) => {
                const value = event.currentTarget.value as 'scroll' | 'fixed' | 'sticky';
                editor.applyPatch(node.id, { scrollPosition: value === 'scroll' ? undefined : value });
              }}
            >
              <option value="scroll">随父层滚动</option>
              <option value="fixed" disabled={fixedBlocked}>
                Fixed（固定）
              </option>
              <option value="sticky" disabled={stickyBlocked}>
                Sticky（吸顶）
              </option>
            </select>
          </label>
          {fixedBlocked ? (
            <p className="ins-note">父级是自动布局：先勾选“忽略自动布局”，才能设为 Fixed。</p>
          ) : stickyBlocked ? (
            <p className="ins-note">Sticky 需要父画板至少能垂直滚动。</p>
          ) : (
            <p className="ins-note">固定层始终停在原位；吸顶层滚到顶边后停住，父层滚出时一起离开。</p>
          )}
        </>
      ) : null}
      <SelectField
        label="动作"
        value={node.prototype?.action ?? 'navigate'}
        disabled={node.locked}
        options={prototypeActionLabels.map(({ value, label }) => ({ value, label }))}
        onChange={(value) => editor.setPrototypeAction(node.id, value as 'navigate' | 'back' | 'open-overlay' | 'swap-overlay' | 'close-overlay' | 'change-variant' | 'scroll-to' | 'set-variable' | 'set-variable-mode')}
      />
      {node.prototype?.action === 'change-variant' ? (
        <p className="ins-note">
          {variantTargets.length > 0
            ? '演示时切换实例变体。'
            : '需在变体实例内设置。'}
        </p>
      ) : null}
      {node.prototype?.action === 'set-variable' ? (
        <div className="proto-variable-row">
          <label className="proto-target-row">
            <span className="field-label">变量</span>
            <select
              className="proto-select"
              value={node.prototype?.variableId ?? ''}
              disabled={node.locked || protoVariables.length === 0}
              aria-label="原型变量"
              onChange={(event) => editor.setPrototypeVariable(node.id, event.currentTarget.value, undefined)}
            >
              <option value="">{protoVariables.length === 0 ? '当前工程还没有变量' : '无'}</option>
              {protoVariables.map((variable) => (
                <option key={variable.id} value={variable.id}>
                  {variable.collectionName} / {variable.name}（{variableTypeLabel(variable.type)}）
                </option>
              ))}
            </select>
          </label>
          <LineField
            label="值"
            value={variableValueText}
            ariaLabel="原型变量值"
            placeholder={
              selectedVariable?.type === 'color'
                ? '#2563EB'
                : selectedVariable?.type === 'number'
                  ? '12'
                  : selectedVariable?.type === 'boolean'
                    ? 'true / false'
                    : '文本'
            }
            disabled={node.locked || !selectedVariable}
            onCommit={(text) => editor.setPrototypeVariable(node.id, node.prototype?.variableId ?? '', text)}
          />
          <p className="ins-note">
            {selectedVariable
              ? `只影响本次演示，不改工程。`
              : '先建变量。'}
          </p>
        </div>
      ) : node.prototype?.action === 'set-variable-mode' ? (
        <div className="proto-variable-row">
          <label className="proto-target-row">
            <span className="field-label">变量集合</span>
            <select
              className="proto-select"
              value={node.prototype?.variableCollectionId ?? ''}
              disabled={node.locked || protoCollections.length === 0}
              aria-label="原型变量集合"
              onChange={(event) => {
                const collection = protoCollections.find((item) => item.id === event.currentTarget.value);
                editor.setPrototypeVariableMode(node.id, event.currentTarget.value, collection?.modes[0]?.id ?? '');
              }}
            >
              <option value="">{protoCollections.length === 0 ? '当前工程还没有变量集合' : '无'}</option>
              {protoCollections.map((collection) => (
                <option key={collection.id} value={collection.id}>
                  {collection.name}
                </option>
              ))}
            </select>
          </label>
          <label className="proto-target-row">
            <span className="field-label">Mode</span>
            <select
              className="proto-select"
              value={node.prototype?.variableModeId ?? ''}
              disabled={node.locked || !selectedProtoCollection}
              aria-label="原型变量模式"
              onChange={(event) => editor.setPrototypeVariableMode(node.id, node.prototype?.variableCollectionId ?? '', event.currentTarget.value)}
            >
              <option value="">{selectedProtoCollection ? '无' : '先选变量集合'}</option>
              {(selectedProtoCollection?.modes ?? []).map((mode) => (
                <option key={mode.id} value={mode.id}>
                  {mode.name}
                </option>
              ))}
            </select>
          </label>
          <p className="ins-note">
            {selectedProtoMode
              ? '只影响本次演示，不改工程。'
              : '先建集合与 Mode。'}
          </p>
        </div>
      ) : node.prototype?.action === 'close-overlay' || node.prototype?.action === 'back' ? null : (
      <label className="proto-target-row">
        <span className="field-label">{node.prototype?.action === 'change-variant' ? '目标变体' : node.prototype?.action === 'scroll-to' ? '滚动到' : '点击跳转'}</span>
        {node.prototype?.action === 'change-variant' ? (
          <select
            className="proto-select"
            value={linked}
            disabled={node.locked || variantTargets.length === 0}
            aria-label="变体切换目标"
            onChange={(event) => editor.setPrototypeTarget(node.id, event.currentTarget.value)}
          >
            <option value="">{variantTargets.length === 0 ? '当前实例没有其它变体' : '无'}</option>
            {missing && <option value={linked}>目标已失效</option>}
            {variantTargets.map((variant) => (
              <option key={variant.id} value={variant.id}>
                {variant.name}
              </option>
            ))}
          </select>
        ) : node.prototype?.action === 'scroll-to' ? (
          <select
            className="proto-select"
            value={linked}
            disabled={node.locked || scrollTargets.length === 0}
            aria-label="滚动目标"
            onChange={(event) => editor.setPrototypeTarget(node.id, event.currentTarget.value)}
          >
            <option value="">{scrollTargets.length === 0 ? '画板内没有可滚动到的图层' : '无'}</option>
            {missing && <option value={linked}>目标已失效</option>}
            {scrollTargets.map((item) => (
              <option key={item.id} value={item.id}>
                {'　'.repeat(item.depth)}
                {item.name}
              </option>
            ))}
          </select>
        ) : (
        <select
          className="proto-select"
          value={linked}
          disabled={node.locked || frames.length === 0}
          aria-label="原型跳转目标"
          onChange={(event) => editor.setPrototypeTarget(node.id, event.currentTarget.value)}
        >
          <option value="">{frames.length === 0 ? '当前页没有其他画板' : '无'}</option>
          {missing && <option value={linked}>目标已失效</option>}
          {frames.map((frame) => (
            <option key={frame.id} value={frame.id}>
              {frame.name}
            </option>
          ))}
        </select>
        )}
      </label>
      )}
      {linked || node.prototype?.action === 'set-variable' || node.prototype?.action === 'set-variable-mode' || node.prototype?.action === 'close-overlay' || node.prototype?.action === 'back' ? (
        <>
          <div className="field-grid">
            <SelectField
              label="触发"
              value={node.prototype?.trigger ?? 'click'}
              disabled={node.locked}
              options={[
                { value: 'click', label: '点击' },
                { value: 'hover', label: '悬停' },
                { value: 'press', label: '按下' },
                { value: 'mouse-enter', label: '鼠标进入' },
                { value: 'mouse-leave', label: '鼠标离开' },
                { value: 'mouse-down', label: '鼠标按下' },
                { value: 'mouse-up', label: '鼠标松开' },
                { value: 'after-delay', label: '延迟之后' },
                { value: 'page-load', label: '页面加载' },
                { value: 'drag-left', label: '向左拖拽' },
                { value: 'drag-right', label: '向右拖拽' },
                { value: 'drag-up', label: '向上拖拽' },
                { value: 'drag-down', label: '向下拖拽' },
                { value: 'key', label: '按键' },
              ]}
              onChange={(value) => editor.setPrototypeOption(node.id, { trigger: value as NonNullable<SceneNode['prototype']>['trigger'] })}
            />
            {node.prototype?.action !== 'change-variant' ? (
              <SelectField
              label="转场"
              value={node.prototype?.transition ?? 'instant'}
              disabled={node.locked}
              options={[
                { value: 'instant', label: '瞬时' },
                { value: 'dissolve', label: '溶解' },
                { value: 'slide', label: '滑动' },
                { value: 'smart', label: '智能动画' },
              ]}
              onChange={(value) => editor.setPrototypeOption(node.id, { transition: value as 'instant' | 'dissolve' | 'slide' | 'smart' })}
              />
            ) : null}
          </div>
          {node.prototype?.trigger === 'after-delay' ? (
            <NumField
              label="延迟"
              value={node.prototype.delayMs ?? 1000}
              min={0}
              max={60000}
              disabled={node.locked}
              onCommit={(value) => editor.setPrototypeOption(node.id, { delayMs: value })}
            />
          ) : null}
          {node.prototype?.trigger === 'key' ? (
            <label className="proto-target-row">
              <span className="field-label">按键</span>
              <input
                className="flow-desc-input"
                defaultValue={node.prototype.keyName ?? 'Space'}
                placeholder="空格 / Enter / A"
                disabled={node.locked}
                onBlur={(event) => editor.setPrototypeOption(node.id, { keyName: event.target.value.trim() || 'Space' })}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.currentTarget.blur();
                }}
              />
            </label>
          ) : null}
          {node.prototype?.action !== 'change-variant' && node.prototype?.transition === 'slide' ? (
            <SelectField
              label="方向"
              value={node.prototype.direction ?? 'left'}
              disabled={node.locked}
              options={[
                { value: 'left', label: '向左' },
                { value: 'right', label: '向右' },
                { value: 'up', label: '向上' },
                { value: 'down', label: '向下' },
              ]}
              onChange={(value) => editor.setPrototypeOption(node.id, { direction: value as 'left' | 'right' | 'up' | 'down' })}
            />
          ) : null}
          {node.prototype?.action !== 'change-variant' && node.prototype?.transition && node.prototype.transition !== 'instant' ? (
            <div className="field-grid">
              <NumField
                label="时长ms"
                value={node.prototype.duration ?? 220}
                min={0}
                max={10000}
                disabled={node.locked}
                onCommit={(n) => editor.setPrototypeOption(node.id, { duration: n })}
              />
              <Row label="效果" value={TRANSITION_LABEL[node.prototype.transition]} />
            </div>
          ) : null}
          {node.prototype?.action !== 'change-variant' && node.prototype?.transition && node.prototype.transition !== 'instant' ? (
            <>
              <div className="ins-subtitle">缓动</div>
              <div className="field-grid">
                <NumField
                  label="x1"
                  value={easing[0]}
                  min={0}
                  max={1}
                  disabled={node.locked}
                  onCommit={(n) => editor.setPrototypeOption(node.id, { easing: [n, easing[1], easing[2], easing[3]] })}
                />
                <NumField
                  label="y1"
                  value={easing[1]}
                  min={-5}
                  max={5}
                  disabled={node.locked}
                  onCommit={(n) => editor.setPrototypeOption(node.id, { easing: [easing[0], n, easing[2], easing[3]] })}
                />
                <NumField
                  label="x2"
                  value={easing[2]}
                  min={0}
                  max={1}
                  disabled={node.locked}
                  onCommit={(n) => editor.setPrototypeOption(node.id, { easing: [easing[0], easing[1], n, easing[3]] })}
                />
                <NumField
                  label="y2"
                  value={easing[3]}
                  min={-5}
                  max={5}
                  disabled={node.locked}
                  onCommit={(n) => editor.setPrototypeOption(node.id, { easing: [easing[0], easing[1], easing[2], n] })}
                />
              </div>
            </>
          ) : null}
          <label className="auto-layout-check">
            <input
              type="checkbox"
              checked={node.prototype?.preserveScroll === true}
              disabled={node.locked}
              onChange={(event) =>
                editor.setPrototypeOption(node.id, { preserveScroll: event.currentTarget.checked ? true : undefined })
              }
            />
            <span>保持滚动位置</span>
          </label>
          {node.prototype?.trigger === 'after-delay' && (node.prototype.action ?? 'navigate') === 'navigate' ? (
            <label className="auto-layout-check">
              <input
                type="checkbox"
                checked={node.prototype.loop === true}
                disabled={node.locked}
                onChange={(event) => editor.setPrototypeOption(node.id, { loop: event.currentTarget.checked ? true : undefined })}
              />
              <span>循环返回</span>
            </label>
          ) : null}
          <div className="ins-subtitle">条件</div>
          {hasConditionBranches ? (
            <>
              <div className="proto-branch-list">
                {conditionBranches.map((branch, index) => {
                  const branchVariable = protoVariables.find((variable) => variable.id === branch.variableId) ?? null;
                  const branchValueText = String(branch.value ?? '');
                  return (
                    <div className="proto-branch" key={index}>
                      <div className="proto-branch-head">
                        <span>分支 {index + 1}</span>
                        <span className="proto-branch-tools">
                        <button
                          type="button"
                          className="proto-branch-move"
                          aria-label={`上移分支 ${index + 1}`}
                          title="上移，优先匹配"
                          disabled={node.locked || index === 0}
                          onClick={() => {
                            const next = [...conditionBranches];
                            [next[index - 1], next[index]] = [next[index], next[index - 1]];
                            editor.setPrototypeOption(node.id, { conditionBranches: next });
                          }}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="proto-branch-move"
                          aria-label={`下移分支 ${index + 1}`}
                          title="下移，降低优先级"
                          disabled={node.locked || index === conditionBranches.length - 1}
                          onClick={() => {
                            const next = [...conditionBranches];
                            [next[index], next[index + 1]] = [next[index + 1], next[index]];
                            editor.setPrototypeOption(node.id, { conditionBranches: next });
                          }}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className="proto-branch-remove"
                          aria-label={`删除分支 ${index + 1}`}
                          disabled={node.locked}
                          onClick={() =>
                            editor.setPrototypeOption(node.id, {
                              conditionBranches: conditionBranches.filter((_, itemIndex) => itemIndex !== index),
                            })
                          }
                        >
                          ×
                        </button>
                        </span>
                      </div>
                      <label className="proto-target-row">
                        <span className="field-label">如果</span>
                        <select
                          className="proto-select"
                          value={branch.variableId}
                          disabled={node.locked || protoVariables.length === 0}
                          aria-label={`分支 ${index + 1} 变量`}
                          onChange={(event) => {
                            const id = event.currentTarget.value;
                            const nextVariable = protoVariables.find((variable) => variable.id === id) ?? null;
                            const current = id ? variableValue(s.doc, id) : '';
                            editor.setPrototypeOption(node.id, {
                              conditionBranches: conditionBranches.map((item, itemIndex) =>
                                itemIndex === index
                                  ? { ...item, variableId: id, operator: 'equals', value: current ?? (nextVariable?.type === 'boolean' ? true : '') }
                                  : item,
                              ),
                            });
                          }}
                        >
                          <option value="">选择变量</option>
                          {protoVariables.map((variable) => (
                            <option key={variable.id} value={variable.id}>
                              {variable.collectionName} / {variable.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="field-grid">
                        <SelectField
                          label="判断"
                          value={branch.operator ?? 'equals'}
                          disabled={node.locked}
                          options={[
                            { value: 'equals', label: '等于' },
                            { value: 'not-equals', label: '不等于' },
                            { value: 'greater', label: '大于' },
                            { value: 'less', label: '小于' },
                            { value: 'is-set', label: '已有值' },
                            { value: 'is-not-set', label: '没有值' },
                          ]}
                          onChange={(value) =>
                            editor.setPrototypeOption(node.id, {
                              conditionBranches: conditionBranches.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, operator: value as NonNullable<SceneNode['prototype']>['conditionOperator'] } : item,
                              ),
                            })
                          }
                        />
                        {branchVariable?.type === 'boolean' ? (
                          <SelectField
                            label="值"
                            value={String(branch.value ?? 'true')}
                            disabled={node.locked || branch.operator === 'is-set' || branch.operator === 'is-not-set'}
                            options={[
                              { value: 'true', label: 'true' },
                              { value: 'false', label: 'false' },
                            ]}
                            onChange={(value) =>
                              editor.setPrototypeOption(node.id, {
                                conditionBranches: conditionBranches.map((item, itemIndex) =>
                                  itemIndex === index ? { ...item, value: value === 'true' } : item,
                                ),
                              })
                            }
                          />
                        ) : branch.operator !== 'is-set' && branch.operator !== 'is-not-set' ? (
                          <LineField
                            label="值"
                            value={branchValueText}
                            ariaLabel={`分支 ${index + 1} 条件值`}
                            placeholder={branchVariable?.type === 'number' ? '12' : branchVariable?.type === 'color' ? '#2563EB' : '文本'}
                            disabled={node.locked}
                            onCommit={(text) =>
                              editor.setPrototypeOption(node.id, {
                                conditionBranches: conditionBranches.map((item, itemIndex) =>
                                  itemIndex === index
                                    ? {
                                        ...item,
                                        value:
                                          branchVariable?.type === 'number' && text.trim() !== '' && Number.isFinite(Number(text))
                                            ? Number(text)
                                            : text,
                                      }
                                    : item,
                                ),
                              })
                            }
                          />
                        ) : null}
                      </div>
                      <label className="proto-target-row">
                        <span className="field-label">跳转到</span>
                        <select
                          className="proto-select"
                          value={branch.targetId ?? ''}
                          disabled={node.locked || frames.length === 0}
                          aria-label={`分支 ${index + 1} 跳转目标`}
                          onChange={(event) =>
                            editor.setPrototypeOption(node.id, {
                              conditionBranches: conditionBranches.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, targetId: event.currentTarget.value || undefined } : item,
                              ),
                            })
                          }
                        >
                          <option value="">执行原动作</option>
                          {frames.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                className="proto-add-branch"
                disabled={node.locked || protoVariables.length === 0 || conditionBranches.length >= 8}
                onClick={() => {
                  const first = protoVariables[0];
                  if (!first) return;
                  editor.setPrototypeOption(node.id, {
                    conditionBranches: [
                      ...conditionBranches,
                      { variableId: first.id, operator: 'equals', value: variableValue(s.doc, first.id) ?? '', targetId: '' },
                    ],
                  });
                }}
              >
                + 再加一条分支
              </button>
              <label className="proto-target-row">
                <span className="field-label">否则</span>
                <select
                  className="proto-select"
                  value={node.prototype?.elseTargetId ?? ''}
                  disabled={node.locked || frames.length === 0}
                  aria-label="多分支否则跳转目标"
                  onChange={(event) => editor.setPrototypeOption(node.id, { elseTargetId: event.currentTarget.value || undefined })}
                >
                  <option value="">不执行</option>
                  {frames.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <p className="ins-note">首个满足的分支生效。</p>
            </>
          ) : (
            <>
              <label className="proto-target-row">
                <span className="field-label">仅当</span>
                <select
                  className="proto-select"
                  value={node.prototype?.conditionVariableId ?? ''}
                  disabled={node.locked || protoVariables.length === 0}
                  aria-label="原型条件变量"
                  onChange={(event) => {
                    const id = event.currentTarget.value;
                    if (!id) {
                      editor.setPrototypeOption(node.id, {
                        conditionVariableId: undefined,
                        conditionOperator: undefined,
                        conditionValue: undefined,
                        elseTargetId: undefined,
                      });
                      return;
                    }
                    const current = variableValue(s.doc, id);
                    editor.setPrototypeOption(node.id, {
                      conditionVariableId: id,
                      conditionOperator: 'equals',
                      conditionValue: current ?? '',
                    });
                  }}
                >
                  <option value="">{protoVariables.length === 0 ? '当前工程还没有变量' : '总是执行'}</option>
                  {protoVariables.map((variable) => (
                    <option key={variable.id} value={variable.id}>
                      {variable.collectionName} / {variable.name}（{variableTypeLabel(variable.type)}）
                    </option>
                  ))}
                </select>
              </label>
              {node.prototype?.conditionVariableId ? (
                <>
                  <div className="field-grid">
                    <SelectField
                      label="判断"
                      value={node.prototype.conditionOperator ?? 'equals'}
                      disabled={node.locked}
                      options={[
                        { value: 'equals', label: '等于' },
                        { value: 'not-equals', label: '不等于' },
                        { value: 'greater', label: '大于' },
                        { value: 'less', label: '小于' },
                        { value: 'is-set', label: '已有值' },
                        { value: 'is-not-set', label: '没有值' },
                      ]}
                      onChange={(value) =>
                        editor.setPrototypeOption(node.id, {
                          conditionOperator: value as NonNullable<SceneNode['prototype']>['conditionOperator'],
                        })
                      }
                    />
                    {conditionVariable?.type === 'boolean' ? (
                      <SelectField
                        label="值"
                        value={String(node.prototype.conditionValue ?? 'true')}
                        disabled={node.locked || node.prototype.conditionOperator === 'is-set' || node.prototype.conditionOperator === 'is-not-set'}
                        options={[
                          { value: 'true', label: 'true' },
                          { value: 'false', label: 'false' },
                        ]}
                        onChange={(value) => editor.setPrototypeOption(node.id, { conditionValue: value === 'true' })}
                      />
                    ) : node.prototype.conditionOperator !== 'is-set' && node.prototype.conditionOperator !== 'is-not-set' ? (
                      <LineField
                        label="值"
                        value={String(node.prototype.conditionValue ?? '')}
                        ariaLabel="原型条件值"
                        placeholder={conditionVariable?.type === 'number' ? '12' : conditionVariable?.type === 'color' ? '#2563EB' : '文本'}
                        disabled={node.locked}
                        onCommit={(text) =>
                          editor.setPrototypeOption(node.id, {
                            conditionValue:
                              conditionVariable?.type === 'number' && text.trim() !== '' && Number.isFinite(Number(text))
                                ? Number(text)
                                : text,
                          })
                        }
                      />
                    ) : null}
                  </div>
                  <p className="ins-note">
                    {node.prototype.elseTargetId
                      ? `演示时先判断「${conditionVariable?.name ?? '变量'}」；不满足就跳到「${frames.find((item) => item.id === node.prototype?.elseTargetId)?.name ?? '已失效画板'}」。`
                      : `演示时先判断「${conditionVariable?.name ?? '变量'}」；不满足就忽略这次 ${TRIGGER_LABEL[node.prototype.trigger ?? 'click']}，不弹提示。`}
                  </p>
                  <label className="proto-target-row">
                    <span className="field-label">否则</span>
                    <select
                      className="proto-select"
                      value={node.prototype.elseTargetId ?? ''}
                      disabled={node.locked || frames.length === 0}
                      aria-label="原型否则跳转目标"
                      onChange={(event) => editor.setPrototypeOption(node.id, { elseTargetId: event.currentTarget.value || undefined })}
                    >
                      <option value="">不执行</option>
                      {frames.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="ins-note">条件不满足可跳其他画板。</p>
                </>
              ) : (
                <p className="ins-note">选变量可做 if 判断。</p>
              )}
              <button
                type="button"
                className="proto-add-branch"
                disabled={node.locked || protoVariables.length === 0}
                onClick={() => {
                  const seedVariable = node.prototype?.conditionVariableId || protoVariables[0]?.id;
                  if (!seedVariable) return;
                  editor.setPrototypeOption(node.id, {
                    conditionBranches: [
                      {
                        variableId: seedVariable,
                        operator: node.prototype?.conditionOperator ?? 'equals',
                        value: node.prototype?.conditionValue ?? variableValue(s.doc, seedVariable) ?? '',
                        targetId: node.prototype?.targetId ?? '',
                      },
                    ],
                  });
                }}
              >
                + 多分支条件
              </button>
            </>
          )}
        </>
      ) : null}
      {node.type === 'frame' && overlayDest ? (
        <>
          <div className="ins-subtitle">浮层</div>
          <SelectField
            label="位置"
            value={(node.overlay ?? defaultOverlaySettings()).position}
            disabled={node.locked}
            options={overlayPositions.map(({ position, label }) => ({ value: position, label }))}
            onChange={(value) => editor.setOverlaySettings(node.id, { position: value as OverlaySettings['position'] })}
          />
          {node.overlay?.position === 'manual' ? (
            <div className="field-grid">
              <NumField
                label="X"
                value={node.overlay?.offsetX ?? 0}
                min={-4000}
                max={4000}
                disabled={node.locked}
                onCommit={(n) => editor.setOverlaySettings(node.id, { offsetX: n })}
              />
              <NumField
                label="Y"
                value={node.overlay?.offsetY ?? 0}
                min={-4000}
                max={4000}
                disabled={node.locked}
                onCommit={(n) => editor.setOverlaySettings(node.id, { offsetY: n })}
              />
            </div>
          ) : null}
          <SelectField
            label="背后遮罩"
            value={(node.overlay ?? defaultOverlaySettings()).background ?? 'none'}
            disabled={node.locked}
            options={overlayBackgrounds.map(({ value, label }) => ({ value, label }))}
            onChange={(value) => editor.setOverlaySettings(node.id, { background: value as 'none' | 'dim' | 'blur' })}
          />
          {(node.overlay ?? defaultOverlaySettings()).background !== 'none' ? (
            <NumField
              label="遮罩强度%"
              value={Math.round(((node.overlay ?? defaultOverlaySettings()).backgroundOpacity ?? 0.4) * 100)}
              min={0}
              max={100}
              disabled={node.locked}
              onCommit={(n) => editor.setOverlaySettings(node.id, { backgroundOpacity: Math.max(0, Math.min(1, n / 100)) })}
            />
          ) : null}
          <label className="auto-layout-check">
            <input
              type="checkbox"
              checked={(node.overlay ?? defaultOverlaySettings()).closeOnClickOutside === true}
              disabled={node.locked}
              onChange={(event) => editor.setOverlaySettings(node.id, { closeOnClickOutside: event.target.checked })}
            />
            <span>点击浮层外部关闭</span>
          </label>
          
        </>
      ) : null}
      <div className="ins-action-row component-actions">
        <button type="button" className="wide-action" disabled={!framesInPage(s.doc, page).length} onClick={() => editor.openPrototype()}>
          <IconPlay size={15} />
          <span>演示</span>
        </button>
      </div>
      <p className="ins-note">选中画板或图层后演示，Esc 退出。</p>
    </section>
  );
}

function ResponsiveSection({ node }: { node: SceneNode }) {
  const [open, setOpen] = useState(false);
  if (node.type !== 'frame' && node.type !== 'section') return null;
  return (
    <>
      <section className="ins-section">
        <div className="ins-title-row">
          <h3 className="ins-title">响应式</h3>
          <button
            type="button"
            className="mini-action"
            title="按 390 × 844 / 768 × 1024 / 1024 × 768 宽高重排并预览，不改原画板"
            onClick={() => setOpen(true)}
          >
            预览宽高
          </button>
        </div>
        <p className="ins-note">
          复制文档并重排，不改原稿。
        </p>
      </section>
      {open && <ResponsivePreview frameId={node.id} onClose={() => setOpen(false)} />}
    </>
  );
}

function AnnotationSection({ node }: { node: SceneNode }) {
  const [draft, setDraft] = useState(node.annotation ?? '');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    setDraft(node.annotation ?? '');
    setCopied(false);
  }, [node.id, node.annotation]);
  return (
    <section className="ins-section">
      <div className="ins-title-row">
        <h3 className="ins-title">标注</h3>
        <span className="style-count">{node.annotation ? `${node.annotation.length} 字` : '可选'}</span>
        <button
          type="button"
          className="variables-mini-btn"
          disabled={!draft.trim()}
          title={draft.trim() ? '复制这段标注，粘给同事或写进交付说明' : '先写标注，再复制'}
          onClick={() => {
            copyText(draft).then((ok) => {
              if (!ok) return;
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1500);
            });
          }}
        >
          {copied ? '已复制' : '复制'}
        </button>
      </div>
      <textarea
        className="annotation-field"
        value={draft}
        maxLength={2000}
        placeholder="写给设计/开发的备注：交互、状态、数据来源…"
        disabled={node.locked}
        onChange={(event) => setDraft(event.currentTarget.value)}
        onBlur={() => editor.setAnnotation(node.id, draft)}
      />
    </section>
  );
}

function VariablesSection({ node }: { node: SceneNode }) {
  const s = useEditor();
  const collections = variableCollections(s.doc);
  if (collections.length === 0) return null;
  const all = collections.flatMap((collection) =>
    Object.values(collection.variables).map((variable) => ({ collection, variable })),
  );
  const colors = all.filter((item) => canBindVariable(item.variable, 'fill'));
  const numbers = all.filter((item) => canBindVariable(item.variable, 'cornerRadius'));
  const strings = all.filter((item) => canBindVariable(item.variable, 'text'));
  const booleans = all.filter((item) => canBindVariable(item.variable, 'visible'));
  const supported = variableBindingProps(node);
  const poolFor = (prop: VariableProp) => {
    if (prop === 'fill' || prop === 'stroke') return colors;
    if (prop === 'text') return strings;
    if (prop === 'visible') return booleans;
    return numbers;
  };
  const visibleProps = supported.filter((prop) => poolFor(prop).length > 0);
  if (visibleProps.length === 0) return null;
  const optionsFor = (prop: VariableProp) =>
    poolFor(prop).map(({ collection, variable }) => ({
      value: variable.id,
      label: `${collection.name} / ${variable.name}`,
    }));

  return (
    <section className="ins-section">
      <div className="ins-title-row">
        <h3 className="ins-title">变量</h3>
        <span className="style-count">{collections.length} 集合</span>
      </div>
      {visibleProps.map((prop) => (
        <SelectField
          key={prop}
          label={VARIABLE_PROP_LABEL[prop]}
          value={(node.variableBindings?.[prop] ?? '') || 'none'}
          disabled={node.locked}
          options={[
            { value: 'none', label: '未绑定' },
            ...optionsFor(prop),
          ]}
          onChange={(value) => (value === 'none' ? editor.clearVariableBinding(prop) : editor.bindVariable(prop, value))}
        />
      ))}
      {node.variableBindings && Object.keys(node.variableBindings).length > 0 && (
        <button
          type="button"
          className="wide-action"
          disabled={node.locked}
          onClick={() => {
            const count = editor.copyVariableBindingsToSiblings();
            window.dispatchEvent(
              new CustomEvent('groma:toast', {
                detail: count > 0 ? `已把变量绑定复制到 ${count} 个同级层` : '同级层里没有可覆盖的目标',
              }),
            );
          }}
        >
          复制绑定到同级层
        </button>
      )}
      {collections.map((collection) => (
        <Row
          key={collection.id}
          label={collection.name}
          value={collection.modes.find((mode) => mode.id === activeModeId(s.doc, collection))?.name ?? '默认'}
        />
      ))}
      <p className="ins-note">改 Mode 刷新绑定值；导出不依赖网络。</p>
    </section>
  );
}

function VariantSetSection({ node }: { node: SceneNode }) {
  const s = useEditor();
  const [propDraft, setPropDraft] = useState('');
  const [facetIndex, setFacetIndex] = useState(0);
  const options = variantOptions(s.doc, node.id);
  const names = variantPropertyNames(s.doc, node.id);
  const first = names[0];
  const second = names[1];
  const extraNames = names.slice(2);
  const values = (name: string) => [...new Set(options.map((option) => option.props[name]).filter((value): value is string => Boolean(value)))];
  const rows = first ? values(first) : [];
  const cols = second ? values(second) : [];
  const combos = first && second ? rows.flatMap((row) => cols.map((col) => ({ row, col }))) : [];
  const facets = variantFacets(options, extraNames);
  const facetCursor = Math.min(facetIndex, Math.max(0, facets.length - 1));
  const facetValues = facets[facetCursor]?.values ?? {};
  const inFacet = (option: (typeof options)[number]) => variantMatchesFacet(option, extraNames, facetValues);
  const filledInFacet = options.filter((option) => option.props[first] && option.props[second] && inFacet(option)).length;
  return (
    <section className="ins-section">
      <div className="ins-title-row">
        <h3 className="ins-title">组件</h3>
        <span className="style-count">变体集</span>
      </div>
      <Row label="变体" value={`${options.length} 个`} />
      {names.length > 0 ? (
        <div className="variant-property-chips">
          {names.map((name) => (
            <span className="variant-property-chip" key={name}>
              {name}
              <em>{values(name).length}</em>
            </span>
          ))}
        </div>
      ) : null}
      <div className="variant-prop-add">
        <input
          className="field-input"
          value={propDraft}
          placeholder="新属性名，如 尺寸"
          disabled={node.locked}
          onChange={(e) => setPropDraft(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            if (editor.addVariantProperty(propDraft)) setPropDraft('');
          }}
        />
        <button
          type="button"
          className="mini-action"
          disabled={node.locked || !propDraft.trim()}
          onClick={() => {
            if (editor.addVariantProperty(propDraft)) setPropDraft('');
          }}
        >
          添加属性
        </button>
      </div>
      {first && second ? (
        <>
          {extraNames.length > 0 && facets.length > 0 ? (
            <SelectField
              label={extraNames.length === 1 ? extraNames[0] : '其余属性'}
              value={String(facetCursor)}
              disabled={node.locked}
              options={facets.map((facet, index) => ({
                value: String(index),
                label: extraNames.length === 1 ? facet.values[extraNames[0]] || '空' : facet.label,
              }))}
              onChange={(value) => setFacetIndex(Number(value))}
            />
          ) : null}
          <div className="ins-title-row variant-matrix-head">
            <span>组合</span>
            <span className="style-count">
              {filledInFacet} / {combos.length}
            </span>
          </div>
          <div className="variant-matrix" style={{ gridTemplateColumns: `68px repeat(${cols.length}, minmax(0, 1fr))` }}>
            <div className="variant-matrix-corner">
              {first} / {second}
            </div>
            {cols.map((col) => (
              <div className="variant-matrix-axis" key={`col-${col}`} title={`${second}：${col}`}>
                {col}
              </div>
            ))}
            {rows.map((row) => (
              <Fragment key={`row-${row}`}>
                <div className="variant-matrix-axis" title={`${first}：${row}`}>
                  {row}
                </div>
                {cols.map((col) => {
                  const option = options.find((item) => item.props[first] === row && item.props[second] === col && inFacet(item));
                  return option ? (
                    <button
                      type="button"
                      key={`${row}-${col}`}
                      className={`variant-matrix-cell is-filled${s.selectedId === option.id ? ' is-selected' : ''}`}
                      title={`${first}：${row} · ${second}：${col}`}
                      onClick={() => editor.select(option.id)}
                    >
                      ✓
                    </button>
                  ) : (
                    <button
                      type="button"
                      key={`${row}-${col}`}
                      className="variant-matrix-cell"
                      title={`新增组合：${first} ${row} / ${second} ${col}`}
                      onClick={() =>
                        editor.addVariantCombo(
                          { ...(options[0]?.props ?? {}), [first]: row, [second]: col, ...facetValues },
                          options[0]?.id,
                        )
                      }
                    >
                      +
                    </button>
                  );
                })}
              </Fragment>
            ))}
          </div>
        </>
      ) : null}
      <p className="ins-note">点空格复制当前变体并生成新组合。</p>
    </section>
  );
}

function InstanceOverrideSection({ node }: { node: SceneNode }) {
  const s = useEditor();
  const instance = ancestorInstance(s.doc, node.id);
  if (!instance) return null;
  const path = instancePath(s.doc, instance.id, node.id);
  if (!path) return null;
  const override = instance.instanceOverrides?.[path];
  const labels = overrideLabels(override);
  return (
    <section className="ins-section instance-override">
      <div className="instance-override-head">
        <h3 className="ins-title">实例覆盖</h3>
        <span className={`instance-override-state${labels.length ? ' is-on' : ''}`}>{labels.length ? '已覆盖' : '随主组件'}</span>
      </div>
      <div className="instance-override-path">
        <span className="instance-override-name">{instance.name}</span>
        <span className="instance-override-route">路径 {path}</span>
      </div>
      {labels.length > 0 && (
        <div className="instance-override-chips">
          {labels.map((label) => (
            <span className="instance-override-chip" key={label}>
              {label}
            </span>
          ))}
        </div>
      )}
      <div className="ins-action-row instance-override-actions">
        <button className="wide-action" onClick={() => editor.select(instance.id)}>
          <IconComponent size={15} />
          <span>选中实例</span>
        </button>
        {labels.length > 0 && (
          <button className="wide-action" onClick={() => editor.resetInstanceOverride()} title="从主组件恢复这一层并保留其他覆盖">
            <span>重置此层</span>
          </button>
        )}
      </div>
      <div className="instance-override-hint">只改当前实例，重置回主组件。</div>
    </section>
  );
}

/** ISO 时间按本地时区压成 “12-04 17:07”，本机库历史行用。 */
function shortIso(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function ComponentSection({ node }: { node: SceneNode }) {
  const s = useEditor();
  const [sourceBusy, setSourceBusy] = useState(false);
  const [sourceNotice, setSourceNotice] = useState('');
  const [sourceState, setSourceState] = useState<ComponentSourceState | 'checking'>('checking');
  const [sourceDoc, setSourceDoc] = useState<GromaDoc | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [publishNote, setPublishNote] = useState('');
  const [descriptionDraft, setDescriptionDraft] = useState(node.componentDescription ?? '');
  useEffect(() => {
    setDescriptionDraft(node.componentDescription ?? '');
  }, [node.id, node.componentDescription]);
  const source = node.librarySource;
  useEffect(() => {
    if (!source) {
      setSourceDoc(null);
      return;
    }
    let live = true;
    setSourceState('checking');
    setSourceNotice('');
    loadProject(source.projectId)
      .then((doc) => {
        if (!live) return;
        setSourceDoc(doc);
        setSourceState(componentSourceState(s.doc, node.id, doc, source.nodeId));
      })
      .catch(() => {
        if (live) setSourceState('missing');
      });
    return () => {
      live = false;
    };
  }, [node.id, source?.projectId, source?.nodeId]);
  useEffect(() => {
    if (!source || !sourceDoc) return;
    setSourceState(componentSourceState(s.doc, node.id, sourceDoc, source.nodeId));
  }, [s.doc, sourceDoc, node.id, source?.nodeId]);
  if (node.type !== 'frame') return null;
  const instanceCount = Object.values(s.doc.nodes).filter((item) => item.componentOf === node.id).length;
  const master = node.componentOf ? s.doc.nodes[node.componentOf] : null;
  const masterMissing = Boolean(node.componentOf && (!master || !master.isComponent));
  const variantSet = variantSetOf(s.doc, node);
  const sourceStateText: Record<ComponentSourceState | 'checking', string> = {
    checking: '正在检查来源…',
    same: '已是最新',
    changed: '内容有差异',
    'source-updated': `来源已发布新版本（本地 v${source?.version ?? 0}）`,
    missing: '来源工程不可用',
    blocked: '来源含外部依赖',
  };

  async function refreshFromSource() {
    if (!source) return;
    setSourceBusy(true);
    setSourceNotice('');
    let doc: GromaDoc;
    try {
      doc = await loadProject(source.projectId);
    } catch {
      setSourceState('missing');
      setSourceNotice('来源工程不可用');
      setSourceBusy(false);
      return;
    }
    try {
      const issues = componentTransferIssues(doc, source.nodeId);
      if (issues.length > 0) {
        setSourceState('blocked');
        throw new Error(`来源含${issues.join('、')}，不能直接更新`);
      }
      setSourceDoc(doc);
      const ok = editor.refreshExternalComponent(doc, source.nodeId, node.id);
      if (!ok) {
        setSourceState('missing');
        throw new Error('来源主组件已删除或更新失败');
      }
      setSourceState('same');
      setSourceNotice('已从来源更新，实例同步完成');
    } catch (err) {
      setSourceNotice(err instanceof Error ? err.message : '更新失败');
    } finally {
      setSourceBusy(false);
    }
  }

  function detachSource() {
    if (!source) return;
    editor.applyPatch(node.id, { librarySource: undefined });
    setSourceNotice('已断开本地库来源，主组件保留');
  }

  if (node.isVariantSet) {
    return <VariantSetSection key={node.id} node={node} />;
  }

  if (node.variantSetId && node.isComponent) {
    const options = variantSet ? variantOptions(s.doc, node.variantSetId) : [];
    return (
      <section className="ins-section">
        <div className="ins-title-row">
          <h3 className="ins-title">组件</h3>
          <span className="style-count">变体</span>
        </div>
        <Row label="变体集" value={variantSet?.name ?? '已失效'} />
        {Object.entries(node.variantProps ?? {}).map(([prop, value]) => (
          <label className="field" key={prop}>
            <span className="field-label">{prop}</span>
            <input
              key={`${node.id}-${prop}-${value}`}
              className="field-input"
              defaultValue={value}
              disabled={node.locked}
              onBlur={(e) => {
                const next = e.currentTarget.value.trim();
                if (next && next !== value) editor.renameVariantProperty(prop, next);
              }}
            />
          </label>
        ))}
        <Row label="集内变体" value={`${options.length} 个`} />
        <div className="ins-action-row component-actions">
          <button type="button" className="wide-action" disabled={node.locked} onClick={() => editor.createComponentInstance()}>
            <IconGroup size={15} />
            <span>创建实例</span>
          </button>
          <button type="button" className="wide-action" disabled={node.locked} onClick={() => editor.addVariant()}>
            <IconPlus size={15} />
            <span>新增变体</span>
          </button>
        </div>
        
      </section>
    );
  }

  if (!node.isComponent && !node.componentOf) {
    return (
      <section className="ins-section">
        <h3 className="ins-title">组件</h3>
        <button type="button" className="wide-action" disabled={node.locked} onClick={() => editor.createComponent()}>
          <IconComponent size={15} />
          <span>创建组件</span>
        </button>
        
      </section>
    );
  }

  if (node.componentOf) {
    const variantSource = variantSetOf(s.doc, node);
    const options = variantSource ? variantOptions(s.doc, variantSource.id) : [];
    const swapOptions = libraryComponents(s.doc)
      .filter((item) => item.id !== node.id)
      .map((item) => ({
        value: item.id,
        label: item.variantSetId ? `${item.name} · ${item.variantLabel}` : item.name,
      }));
    return (
      <section className="ins-section">
        <div className="ins-title-row">
          <h3 className="ins-title">组件</h3>
          <span className="style-count">实例</span>
        </div>
        <Row label="主组件" value={master ? variantLabel(master) : '已失效'} />
        {master?.componentDescription ? (
          <p className="ins-note component-description-read">{master.componentDescription}</p>
        ) : null}
        {swapOptions.length > 0 ? (
          <SelectField
            label="替换组件"
            value={master?.id ?? ''}
            disabled={node.locked || masterMissing}
            options={swapOptions}
            onChange={(value) => editor.swapComponentInstance(value)}
          />
        ) : null}
        {variantSource ? (
          <SelectField
            label="变体"
            value={node.componentOf ?? ''}
            disabled={node.locked || masterMissing}
            options={options.map((option) => ({ value: option.id, label: option.props ? Object.values(option.props).join(' / ') : option.name }))}
            onChange={(value) => editor.switchVariant(value)}
          />
        ) : null}
        <div className="ins-action-row component-actions">
          <button type="button" className="wide-action" disabled={node.locked || masterMissing} onClick={() => editor.syncComponentInstance()}>
            <IconRefresh size={15} />
            <span>同步主组件</span>
          </button>
          <button type="button" className="wide-action" disabled={node.locked} onClick={() => editor.detachComponentInstance()}>
            <IconUngroup size={15} />
            <span>脱离组件</span>
          </button>
        </div>
        <button type="button" className="link-btn component-master-link" disabled={!master} onClick={() => editor.selectComponentMaster()}>
          选中主组件
        </button>
        <p className="ins-note">切换变体或替换组件保留位置与同名覆盖。</p>
      </section>
    );
  }

  return (
    <section className="ins-section">
      <div className="ins-title-row">
        <h3 className="ins-title">组件</h3>
        <span className="style-count">主组件</span>
      </div>
      <details className="component-instances">
        <summary>
          <span>实例 {instanceCount} 个</span>
          {instanceCount > 0 && <em>查看使用位置</em>}
        </summary>
        {instanceCount > 0 && (
          <ul>
            {instancesOfMain(s.doc, node.id).slice(0, 40).map((item) => (
              <li key={item.id}>
                <button type="button" onClick={() => editor.revealNode(item.id)} title="切到该实例所在页面并选中">
                  <span>{item.name}</span>
                  <em>{s.doc.pages.find((page) => page.id === item.pageId)?.name ?? '页面'}</em>
                </button>
              </li>
            ))}
            {instanceCount > 40 && <li className="component-instance-more">还有 {instanceCount - 40} 个实例未列出</li>}
          </ul>
        )}
      </details>
      <label className="component-description-field">
        <span className="component-description-label">
          <span>组件描述</span>
          <em>{descriptionDraft.length}/1000</em>
        </span>
        <textarea
          value={descriptionDraft}
          maxLength={1000}
          rows={2}
          placeholder="说明用途、用法与限制，实例会只读展示"
          onChange={(event) => setDescriptionDraft(event.target.value)}
          onBlur={() => {
            const next = descriptionDraft.trim();
            if (next === (node.componentDescription ?? '')) return;
            editor.applyPatch(node.id, { componentDescription: next || undefined });
          }}
        />
      </label>
      {source ? (
        <>
          <Row label="本地库" value={`${source.projectName} / ${source.nodeName}`} />
          <Row label="来源状态" value={sourceStateText[sourceState]} />
          <button
            type="button"
            className="wide-action component-source-refresh"
            disabled={node.locked || sourceBusy}
            onClick={() => void refreshFromSource()}
          >
            <IconRefresh size={15} />
            <span>{sourceBusy ? '正在读取来源…' : '从来源更新'}</span>
          </button>
          {sourceNotice ? <p className="ins-note component-source-note">{sourceNotice}</p> : null}
          <div className="component-source-footer">
            <button type="button" className="link-btn component-source-detach" onClick={detachSource}>
              断开来源
            </button>
          </div>
        </>
      ) : null}
      {!source ? (
        <>
          <div className="component-publish-note-row">
            <span className="component-description-label">
              <span>发布说明</span>
              <em>{publishNote.length}/200</em>
            </span>
            <input
              value={publishNote}
              maxLength={200}
              placeholder="可选，随本次发布写入版本历史"
              onChange={(event) => setPublishNote(event.target.value)}
            />
          </div>
          <div className="component-publish-row">
            <span className="component-publish-state">
              本机库 {node.libraryPublication ? `v${node.libraryPublication.version}` : '未发布'}
            </span>
            <div className="component-publish-actions">
              {node.libraryVersions && node.libraryVersions.length > 0 ? (
                <button
                  type="button"
                  className="link-btn component-history-toggle"
                  aria-expanded={historyOpen}
                  onClick={() => setHistoryOpen((open) => !open)}
                >
                  历史 {node.libraryVersions.length}
                </button>
              ) : null}
              <button
                type="button"
                className="link-btn component-publish"
                disabled={node.locked}
                onClick={() => {
                  const ok = editor.publishComponent(publishNote);
                  if (ok) setPublishNote('');
                }}
              >
                {node.libraryPublication ? '发布新版本' : '发布到本机库'}
              </button>
            </div>
          </div>
          {historyOpen && node.libraryVersions && node.libraryVersions.length > 0 ? (
            <div className="component-history" role="list" aria-label="本机库发布历史">
              {node.libraryVersions.map((entry) => (
                <div className="component-history-row" key={entry.version} role="listitem">
                  <span className="component-history-version">v{entry.version}</span>
                  <div className="component-history-meta">
                    <span className="component-history-summary" title={entry.summary}>
                      {entry.summary}
                    </span>
                    {entry.note ? (
                      <span className="component-history-note" title={entry.note}>
                        {entry.note}
                      </span>
                    ) : null}
                    <span className="component-history-time">{shortIso(entry.publishedAt)}</span>
                  </div>
                  {entry.version === node.libraryPublication?.version ? (
                    <span className="component-history-current">当前</span>
                  ) : (
                    <button
                      type="button"
                      className="link-btn component-history-rollback"
                      disabled={node.locked}
                      onClick={() => editor.rollbackComponentVersion(entry.version)}
                    >
                      回滚
                    </button>
                  )}
                </div>
              ))}
              <p className="ins-note">回滚记为新版本，最多保留 8 条。</p>
            </div>
          ) : null}
        </>
      ) : null}
      <div className="ins-action-row component-actions">
        <button type="button" className="wide-action" disabled={node.locked} onClick={() => editor.createComponentInstance()}>
          <IconGroup size={15} />
          <span>创建实例</span>
        </button>
        <button type="button" className="wide-action" disabled={node.locked || instanceCount === 0} onClick={() => editor.syncComponentInstances()}>
          <IconRefresh size={15} />
          <span>同步全部</span>
        </button>
      </div>
      <p className="ins-note">改主组件后同步实例。</p>
    </section>
  );
}

function LayoutChildOrder({ node }: { node: SceneNode }) {
  const s = useEditor();
  const parent = node.parentId ? s.doc.nodes[node.parentId] : null;
  if (!parent?.layout) return null;
  const index = parent.children.indexOf(node.id);
  if (index < 0) return null;
  const total = parent.children.length;
  return (
    <section className="ins-section">
      <div className="ins-title-row">
        <h3 className="ins-title">布局顺序</h3>
        <span className="style-count">{index + 1} / {total}</span>
      </div>
      <div className="layout-order-row">
        <button
          type="button"
          className="layout-order-btn"
          title="在布局中上移一层"
          aria-label="在布局中上移一层"
          disabled={node.locked || index === 0}
          onClick={() => editor.moveLayoutOrder(-1)}
        >
          <IconChevronRight size={14} className="layout-order-up" />
        </button>
        <button
          type="button"
          className="layout-order-btn"
          title="在布局中下移一层"
          aria-label="在布局中下移一层"
          disabled={node.locked || index >= total - 1}
          onClick={() => editor.moveLayoutOrder(1)}
        >
          <IconChevronRight size={14} className="layout-order-down" />
        </button>
        <span className="layout-order-hint">按图层顺序排列</span>
      </div>
    </section>
  );
}

function ConstraintsSection({ node }: { node: SceneNode }) {
  const s = useEditor();
  const parent = node.parentId ? s.doc.nodes[node.parentId] : null;
  if (!parent || parent.type !== 'frame' || node.type === 'page') return null;
  const constraints: Constraints = node.constraints ?? { horizontal: 'left', vertical: 'top' };
  const patch = (next: Partial<Constraints>) => editor.applyPatch(node.id, { constraints: { ...constraints, ...next } });

  return (
    <section className="ins-section">
      <h3 className="ins-title">约束</h3>
      <div className="field-grid">
        <SelectField
          label="水平"
          value={constraints.horizontal}
          disabled={node.locked}
          options={[
            { value: 'left', label: '左固定' },
            { value: 'right', label: '右固定' },
            { value: 'center', label: '居中' },
            { value: 'leftRight', label: '左右拉伸' },
            { value: 'scale', label: '按比例缩放' },
          ]}
          onChange={(value) => patch({ horizontal: value as Constraints['horizontal'] })}
        />
        <SelectField
          label="垂直"
          value={constraints.vertical}
          disabled={node.locked}
          options={[
            { value: 'top', label: '上固定' },
            { value: 'bottom', label: '下固定' },
            { value: 'center', label: '居中' },
            { value: 'topBottom', label: '上下拉伸' },
            { value: 'scale', label: '按比例缩放' },
          ]}
          onChange={(value) => patch({ vertical: value as Constraints['vertical'] })}
        />
      </div>
      <p className="ins-note">父画板缩放时按约束重排；X / Y 相对父画板左上角。缺省为左上固定。</p>
    </section>
  );
}

function VariableModeOverrides({ node }: { node: SceneNode }) {
  const s = useEditor();
  const collections = variableCollections(s.doc).filter((collection) => collection.modes.length > 1);
  if (collections.length === 0) return null;
  const parent = node.parentId ? s.doc.nodes[node.parentId] : undefined;
  const inherited = parent ? effectiveVariableModes(s.doc, parent) : {};
  const scope = node.componentOf ? '只影响本实例' : node.type === 'frame' ? '只影响本画板' : node.type === 'group' ? '只影响本组' : '只影响本层';
  return (
    <section className="ins-section">
      <div className="ins-title-row">
        <h3 className="ins-title">变量模式</h3>
        <span className="type-chip">{scope}</span>
      </div>
      {collections.map((collection) => {
        const local = node.variableModes?.[collection.id] ?? '';
        const inheritedMode = inherited[collection.id] ?? activeModeId(s.doc, collection);
        const inheritedName = collection.modes.find((mode) => mode.id === inheritedMode)?.name ?? '默认';
        return (
          <SelectField
            key={collection.id}
            label={collection.name}
            value={local}
            disabled={node.locked}
            options={[
              { value: '', label: `跟随上级 · ${inheritedName}` },
              ...collection.modes.map((mode) => ({ value: mode.id, label: mode.name })),
            ]}
            onChange={(value) => editor.setNodeVariableMode(node.id, collection.id, value || null)}
          />
        );
      })}
      <p className="ins-note">子层继承最近容器；已覆盖层不被全局模式改动。</p>
    </section>
  );
}

function FrameInspector({ node }: { node: SceneNode }) {
  return (
    <>
      <div className="inspector-sel">
        <IconFrame size={14} />
        <NameField node={node} />
        <span className="type-chip">{node.isComponent ? '主组件' : node.componentOf ? '实例' : '画板'}</span>
      </div>

      <TabPane tab="design">
        <section className="ins-section">
          <h3 className="ins-title">对齐与变换</h3>
          <AlignRow disabled={node.locked} />
          <div className="field-grid">
            <NumField label="X" value={node.x} disabled={node.locked} onCommit={(n) => editor.applyPatch(node.id, { x: n })} />
            <NumField label="Y" value={node.y} disabled={node.locked} onCommit={(n) => editor.applyPatch(node.id, { y: n })} />
            <NumField label="W" value={node.w} min={1} max={100000} disabled={node.locked} onCommit={(n) => editor.applyPatch(node.id, { w: n })} />
            <NumField label="H" value={node.h} min={1} max={100000} disabled={node.locked} onCommit={(n) => editor.applyPatch(node.id, { h: n })} />
            <NumField label="旋转" value={node.rotation} min={-360} max={360} disabled={node.locked} onCommit={(n) => editor.applyPatch(node.id, { rotation: n })} />
          </div>
        </section>

        <section className="ins-section">
          <h3 className="ins-title">交接状态</h3>
          <SelectField
            label="画板状态"
            value={node.frameStatus ?? 'none'}
            disabled={node.locked}
            options={[
              { value: 'none', label: '无' },
              { value: 'ready', label: '待开发' },
              { value: 'progress', label: '进行中' },
              { value: 'review', label: '待评审' },
              { value: 'blocked', label: '已阻塞' },
            ]}
            onChange={(value) =>
              editor.applyPatch(node.id, {
                frameStatus: value === 'none' ? undefined : (value as 'ready' | 'progress' | 'review' | 'blocked'),
              })
            }
          />
          <LinkField node={node} disabled={node.locked} label="Issue 链接" placeholder="https://github.com/…/issues/1" />
        </section>
      </TabPane>

      <TabPane tab="component">
        <ComponentPropertySection node={node} />
        <ComponentSection key={node.id} node={node} />
      </TabPane>

      <TabPane tab="prototype">
        <PrototypeSection node={node} />
      </TabPane>

      <TabPane tab="design">
        <section className="ins-section corner-radius-section">
          <CornerRadiusEditor node={node} title="圆角与透明度" />
        </section>

        <section className="ins-section">
          <PropTitle title="填充" propKey="fills" />
          <FillEditor node={node} fallbackColor="#FFFFFF" />
        </section>

        <section className="ins-section">
          <PropTitle title="图层混合" propKey="blendMode" />
          <BlendField node={node} />
        </section>

        <AutoLayoutSection node={node} />
        <LayoutGridSection node={node} />
        <LayoutChildSection node={node} />
        <LayoutChildOrder node={node} />
      </TabPane>

      <TabPane tab="styles">
        <EffectsEditor node={node} />
        <StylesSection node={node} />
      </TabPane>

      <TabPane tab="variables">
        <VariableModeOverrides node={node} />
        <VariablesSection node={node} />
      </TabPane>

      <TabPane tab="deliver">
        <AnnotationSection node={node} />
        <CssSection node={node} />
        <ResponsiveSection node={node} />
        <ConstraintsSection node={node} />
      </TabPane>

      <TabPane tab="design">
        <div className="ins-hint">{node.locked ? '画板已锁定，属性编辑已停用' : 'Ctrl+Z 撤销 · Shift+1 适应画板'}</div>
      </TabPane>
    </>
  );
}

function SliceInspector({ node }: { node: SceneNode }) {
  return (
    <>
      <div className="inspector-sel">
        <TypeIcon type={node.type} />
        <NameField node={node} />
        <span className="type-chip">切片</span>
      </div>

      <TabPane tab="design">
        <section className="ins-section">
          <h3 className="ins-title">对齐与变换</h3>
          <AlignRow disabled={node.locked} />
          <div className="field-grid">
            <NumField label="X" value={node.x} disabled={node.locked} onCommit={(n) => editor.applyPatch(node.id, { x: n })} />
            <NumField label="Y" value={node.y} disabled={node.locked} onCommit={(n) => editor.applyPatch(node.id, { y: n })} />
            <NumField label="W" value={node.w} min={1} max={100000} disabled={node.locked} onCommit={(n) => editor.applyPatch(node.id, { w: n })} />
            <NumField label="H" value={node.h} min={1} max={100000} disabled={node.locked} onCommit={(n) => editor.applyPatch(node.id, { h: n })} />
          </div>
        </section>

        <section className="ins-section">
          <h3 className="ins-title">导出区域</h3>
          <Row label="尺寸" value={`${Math.round(node.w)} × ${Math.round(node.h)}`} />
          <Row label="格式" value="PNG · JPG · SVG" />
        </section>

        <div className="ins-hint">{node.locked ? '切片已锁定，属性编辑已停用' : 'K 切片工具 · 选中后从导出弹窗输出'}</div>
      </TabPane>

      <TabPane tab="styles">
        <StylesSection node={node} />
      </TabPane>

      <TabPane tab="variables">
        <VariablesSection node={node} />
      </TabPane>

      <TabPane tab="deliver">
        <AnnotationSection node={node} />
        <CssSection node={node} />
        <ResponsiveSection node={node} />
        <ConstraintsSection node={node} />
      </TabPane>
    </>
  );
}

function MaskEditor({ node }: { node: SceneNode }) {
  const s = useEditor();
  const candidate =
    node.type === 'rect' ||
    node.type === 'ellipse' ||
    node.type === 'image' ||
    node.type === 'text' ||
    node.type === 'group' ||
    (node.type === 'path' && node.shapeKind !== 'arrow');
  if (!candidate && !node.isMask) return null;
  const state = maskEligibility(s.doc, node.id);
  const pixelOnly = maskNeedsPixels(node);
  return (
    <section className="ins-section">
      <h3 className="ins-title">蒙版</h3>
      <button
        className={`wide-action${node.isMask ? ' is-mask-on' : ''}`}
        disabled={node.locked || (!node.isMask && !state.ok)}
        title={!node.isMask && !state.ok ? state.reason : undefined}
        onClick={() =>
          editor.applyPatch(node.id, {
            isMask: !node.isMask,
            ...(node.isMask ? {} : { maskType: node.maskType ?? (pixelOnly ? 'alpha' : 'geometry') }),
          })
        }
      >
        <span>{node.isMask ? '取消蒙版' : '用作蒙版'}</span>
      </button>
      {node.isMask && (
        <>
          <div className="field-grid auto-layout-numbers">
            <NumField
              label="羽化"
              value={node.maskFeather ?? 0}
              min={0}
              max={512}
              disabled={node.locked}
              onCommit={(n) => editor.applyPatch(node.id, { maskFeather: n > 0 ? n : undefined })}
            />
            <NumField
              label="扩展"
              value={node.maskExpand ?? 0}
              min={-512}
              max={512}
              disabled={node.locked}
              onCommit={(n) => editor.applyPatch(node.id, { maskExpand: n !== 0 ? n : undefined })}
            />
          </div>
          <div className="ins-hint">羽化柔化蒙版边缘；扩展为正向外扩、为负向内收，单位像素。</div>
        </>
      )}
      {node.isMask && (
        <div className="fill-type-switch mask-type-switch" role="group" aria-label="蒙版类型">
          {([
            ['geometry', '轮廓'],
            ['alpha', 'Alpha'],
            ['luminance', '亮度'],
          ] as const).map(([type, label]) => (
            <button
              key={type}
              className={`fill-type-btn${maskRenderType(node) === type ? ' is-on' : ''}`}
              disabled={node.locked || (type === 'geometry' && pixelOnly)}
              title={
                type === 'geometry'
                  ? pixelOnly
                    ? '图片、文本和蒙版组没有矢量轮廓，按 Alpha 裁切'
                    : '按轮廓硬裁切，最快'
                  : type === 'alpha'
                    ? '按蒙版图层的透明度裁切'
                    : '按蒙版图层的亮度裁切'
              }
              onClick={() => editor.applyPatch(node.id, { maskType: type })}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div className={`ins-hint mask-hint${!node.isMask && !state.ok ? ' is-blocked' : ''}`}>
        {node.isMask
          ? `已作为蒙版，裁切上方 ${state.aboveIds?.length ?? 0} 个图层${
              (node.maskFeather ?? 0) > 0 ? ` · 羽化 ${Math.round(node.maskFeather ?? 0)}` : ''
            }${(node.maskExpand ?? 0) !== 0 ? ` · 扩展 ${Math.round(node.maskExpand ?? 0)}` : ''}${
              pixelOnly ? ' · 按 Alpha 像素裁切' : ''
            }`
          : state.ok
            ? '将裁切同容器中位于其上方的图层'
            : state.reason}
      </div>
    </section>
  );
}

function ShapeInspector({ node }: { node: SceneNode }) {
  const penSelection = usePenAnchorSelection();
  const strokes = node.strokes ?? [];
  const [strokeIndex, setStrokeIndex] = useState(0);
  useEffect(() => setStrokeIndex(0), [node.id]);
  const activeStrokeIndex = Math.min(strokeIndex, Math.max(0, strokes.length - 1));
  const stroke = strokes[activeStrokeIndex];
  const [sideWidthsOpen, setSideWidthsOpen] = useState(false);
  useEffect(() => setSideWidthsOpen(false), [node.id, activeStrokeIndex]);
  const sideWidthsCustom = Boolean(stroke?.sideWidths);
  const showSideWidths = sideWidthsOpen || sideWidthsCustom;
  const isText = node.type === 'text';
  const missingFamily = isText && isFamilyMissing(node.fontFamily);
  const isRect = node.type === 'rect';
  const isPen =
    node.type === 'path' &&
    ((node.pathContours?.length ?? 0) > 0 ||
      (node.pathAnchors?.length ?? 0) > 0 ||
      (Boolean(node.pathData) && !node.shapeKind));
  const penContours = node.pathContours?.length
    ? node.pathContours
    : node.pathAnchors?.length
      ? [{ anchors: node.pathAnchors, closed: Boolean(node.pathClosed) }]
      : [];
  const penClosed = penContours.filter((contour) => contour.closed).length;
  const penPathState =
    penContours.length > 1
      ? `${penClosed} 闭合 / ${penContours.length - penClosed} 开放`
      : penClosed === 1
        ? '闭合'
        : '开放';
  const penAnchorTotal = penContours.reduce((sum, contour) => sum + contour.anchors.length, 0);
  const penSharedTotal = countSharedPenVertices(penContours);
  const strokeDash = stroke ? dashKind(stroke.dash) : 'solid';

  const patchStroke = (patch: Partial<NonNullable<SceneNode['strokes']>[number]>) => {
    if (!stroke) return;
    editor.applyPatch(node.id, {
      strokes: strokes.map((item, index) => (index === activeStrokeIndex ? { ...item, ...patch } : item)),
    });
  };

  const addStroke = () => {
    if (strokes.length >= 12) return;
    const next: NonNullable<SceneNode['strokes']>[number] = {
      color: stroke?.color ?? '#221C00',
      opacity: 1,
      width: Math.max(1, Math.round((stroke?.width ?? 1) + 1)),
      dash: [],
      cap: 'butt',
      join: 'miter',
    };
    editor.applyPatch(node.id, { strokes: [next, ...strokes] });
    setStrokeIndex(0);
  };

  const outlineSupport = strokeOutlineSupport(node);

  const outlineStroke = () => {
    const made = editor.outlineStroke();
    if (made === 0) {
      window.dispatchEvent(new CustomEvent('groma:toast', { detail: outlineSupport.reason ?? '这张图层没有可转轮廓的描边' }));
    }
  };

  const removeStroke = (index: number) => {
    const next = strokes.filter((_, itemIndex) => itemIndex !== index);
    editor.applyPatch(node.id, { strokes: next });
    setStrokeIndex(Math.min(index, Math.max(0, next.length - 1)));
  };

  const toggleStrokeVisible = (index: number) => {
    editor.applyPatch(node.id, {
      strokes: strokes.map((item, itemIndex) =>
        itemIndex === index ? { ...item, visible: item.visible === false } : item,
      ),
    });
  };

  const moveStroke = (delta: number) => {
    const target = activeStrokeIndex + delta;
    if (target < 0 || target >= strokes.length) return;
    const next = strokes.slice();
    const [item] = next.splice(activeStrokeIndex, 1);
    next.splice(target, 0, item);
    editor.applyPatch(node.id, { strokes: next });
    setStrokeIndex(target);
  };

  const patchSideWidth = (side: 'top' | 'right' | 'bottom' | 'left', value: number) => {
    if (!stroke) return;
    patchStroke({ sideWidths: { ...strokeSideWidthsOf(stroke), [side]: value } });
  };

  return (
    <>
      <div className="inspector-sel">
        <TypeIcon type={node.type} />
        <NameField node={node} />
        <span className="type-chip">{isPen ? '钢笔' : typeLabel(node.type)}</span>
      </div>

      <TabPane tab="component">
        <ComponentPropertySection node={node} />
      </TabPane>

      <TabPane tab="design">
      {node.type === 'boolean' && (
        <section className="ins-section boolean-group-section">
          <h3 className="ins-title">布尔类型</h3>
          <div className="boolean-op-grid">
            {BOOLEAN_OP_OPTIONS.map((item) => (
              <button
                key={item.op}
                type="button"
                className={`boolean-op-btn${node.booleanOp === item.op ? ' is-active' : ''}`}
                onClick={() => editor.setBooleanOp(item.op)}
              >
                <IconBoolean op={item.op} size={15} />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
          <p className="boolean-group-hint">展开图层编辑子形状；拍平后变单条路径。</p>
        </section>
      )}

      <section className="ins-section">
        <h3 className="ins-title">对齐与变换</h3>
        <AlignRow disabled={node.locked} />
        <div className="field-grid">
          <NumField label="X" value={node.x} disabled={node.locked} onCommit={(n) => editor.applyPatch(node.id, { x: n })} />
          <NumField label="Y" value={node.y} disabled={node.locked} onCommit={(n) => editor.applyPatch(node.id, { y: n })} />
          <NumField label="W" value={node.w} min={1} max={100000} disabled={node.locked} onCommit={(n) => editor.applyPatch(node.id, { w: n })} />
          <NumField label="H" value={node.h} min={1} max={100000} disabled={node.locked} onCommit={(n) => editor.applyPatch(node.id, { h: n })} />
          <NumField label="旋转" value={node.rotation} min={-360} max={360} disabled={node.locked} onCommit={(n) => editor.applyPatch(node.id, { rotation: n })} />
        </div>
      </section>

      {(isRect || node.type === 'boolean') && (
        <section className="ins-section corner-radius-section">
          <CornerRadiusEditor node={node} radius={node.type !== 'boolean'} title="圆角与透明度" />
        </section>
      )}

      {node.type === 'ellipse' && (
        <section className="ins-section">
          <div className="ins-title-row">
            <h3 className="ins-title">弧</h3>
            {(node.arcSweep ?? 360) < 360 || (node.arcRatio ?? 0) > 0 ? (
              <button
                type="button"
                className="link-btn"
                disabled={node.locked}
                onClick={() => editor.applyPatch(node.id, { arcStart: 0, arcSweep: 360, arcRatio: 0 })}
              >
                重置
              </button>
            ) : null}
          </div>
          <div className="field-grid">
            <NumField
              label="起始"
              value={node.arcStart ?? 0}
              min={-360}
              max={360}
              disabled={node.locked}
              onCommit={(value) => editor.applyPatch(node.id, { arcStart: value })}
            />
            <NumField
              label="扫过"
              value={node.arcSweep ?? 360}
              min={0}
              max={360}
              disabled={node.locked}
              onCommit={(value) => editor.applyPatch(node.id, { arcSweep: value })}
            />
            <NumField
              label="内径%"
              value={Math.round((node.arcRatio ?? 0) * 100)}
              min={0}
              max={99}
              disabled={node.locked}
              onCommit={(value) => editor.applyPatch(node.id, { arcRatio: value / 100 })}
            />
          </div>
          <p className="ins-note">0° 在三点钟方向，顺时针为正。</p>
        </section>
      )}

      </TabPane>

      <TabPane tab="prototype">
        <PrototypeSection node={node} />
      </TabPane>

      <TabPane tab="design">
      {node.type === 'section' && <SectionLabelSection node={node} />}
      {node.type === 'section' && <AutoLayoutSection node={node} />}
      {node.type === 'section' && <LayoutGridSection node={node} />}
      <LayoutChildSection node={node} />
      <LayoutChildOrder node={node} />

      {node.type === 'path' && (node.shapeKind === 'polygon' || node.shapeKind === 'star') && (
        <section className="ins-section">
          <h3 className="ins-title">形状</h3>
          <div className="field-grid">
            <NumField
              label={node.shapeKind === 'polygon' ? '边数' : '角数'}
              value={node.shapeSides ?? 5}
              min={3}
              max={12}
              disabled={node.locked}
              onCommit={(n) => editor.setShapeParams(node.id, { sides: n })}
            />
            {node.shapeKind === 'star' && (
              <NumField
                label="内径%"
                value={Math.round((node.shapeInnerRatio ?? 0.38) * 100)}
                min={10}
                max={90}
                disabled={node.locked}
                onCommit={(n) => editor.setShapeParams(node.id, { innerRatio: n / 100 })}
              />
            )}
          </div>
        </section>
      )}

      {isPen && (
        <section className="ins-section">
          <h3 className="ins-title">{node.name.startsWith('铅笔') ? '铅笔路径' : '钢笔路径'}</h3>
          {penContours.length === 0 ? (
            <>
              <p className="ins-note">导入路径没有可拖锚点，转换后可编辑。</p>
              <button
                type="button"
                className="wide-action is-add"
                disabled={node.locked}
                onClick={() => {
                  const result = editor.makePathEditable(node.id);
                  window.dispatchEvent(new CustomEvent('groma:toast', { detail: result.message }));
                }}
              >
                转为可编辑锚点
              </button>
            </>
          ) : (
            <>
              <Row label="轮廓" value={`${penContours.length} 条`} />
              <Row label="锚点" value={`${penAnchorTotal} 个`} />
              <Row label="路径" value={penPathState} />
              {penContours.length > 1 && (
                <Row
                  label="当前轮廓"
                  value={
                    penSelection?.nodeId === node.id
                      ? `第 ${penSelection.contour + 1} / ${penContours.length} 条`
                      : '未选锚点'
                  }
                />
              )}
              {penSharedTotal > 0 && <Row label="共享顶点" value={`${penSharedTotal} 个`} />}
              <div className="pen-contour-list">
                {penContours.map((contour, index) => (
                  <div className="pen-contour-row" key={`${index}-${contour.anchors.length}-${contour.closed}`}>
                    <span className="pen-contour-index">轮廓 {index + 1}</span>
                    <span className="pen-contour-meta">
                      {contour.closed ? '闭合' : '开放'} · {contour.anchors.length} 点
                    </span>
                    <button
                      type="button"
                      className="pen-contour-action"
                      disabled={node.locked || contour.anchors.length < 2}
                      title="反转这条轮廓的走向，并交换入/出手柄"
                      onClick={() =>
                        editor.setPathContours(node.id, penContours.map((item, i) => (i === index ? reversePenContour(item) : item)))
                      }
                    >
                      反转
                    </button>
                    <button
                      type="button"
                      className="pen-contour-action"
                      disabled={node.locked || contour.anchors.length < 3}
                      title={contour.closed ? '打开这条轮廓' : '闭合这条轮廓'}
                      onClick={() =>
                        editor.setPathContours(node.id, penContours.map((item, i) => (i === index ? { ...item, closed: !item.closed } : item)))
                      }
                    >
                      {contour.closed ? '打开' : '闭合'}
                    </button>
                    <button
                      type="button"
                      className="pen-contour-action is-danger"
                      disabled={node.locked || penContours.length <= 1}
                      title="删除这条轮廓"
                      onClick={() => editor.setPathContours(node.id, penContours.filter((_, i) => i !== index))}
                    >
                      删除
                    </button>
                  </div>
                ))}
              </div>
              <p className="ins-note">拖锚点或手柄改形；双击锚点切角；Alt 点锚点起分支。</p>
              <h3 className="ins-title">路径文字</h3>
              <LineField
                label="文字"
                value={node.pathText ?? ''}
                placeholder="沿路径排字"
                ariaLabel="路径文字"
                disabled={node.locked}
                onCommit={(text) => editor.applyPatch(node.id, { pathText: text || undefined })}
              />
              <div className="field-grid">
                <NumField
                  label="字号"
                  value={node.pathTextFontSize ?? 32}
                  min={1}
                  max={2048}
                  disabled={node.locked}
                  onCommit={(n) => editor.applyPatch(node.id, { pathTextFontSize: n })}
                />
                <NumField
                  label="偏移"
                  value={node.pathTextOffset ?? 0}
                  min={-10000}
                  max={10000}
                  disabled={node.locked}
                  onCommit={(n) => editor.applyPatch(node.id, { pathTextOffset: n })}
                />
                <SelectField
                  label="对齐"
                  value={node.pathTextAlign ?? 'start'}
                  disabled={node.locked}
                  options={[
                    { value: 'start', label: '起点' },
                    { value: 'center', label: '居中' },
                    { value: 'end', label: '终点' },
                  ]}
                  onChange={(value) => editor.applyPatch(node.id, { pathTextAlign: value as 'start' | 'center' | 'end' })}
                />
                <SelectField
                  label="侧"
                  value={node.pathTextSide ?? 'left'}
                  disabled={node.locked}
                  options={[
                    { value: 'left', label: '左侧' },
                    { value: 'right', label: '右侧' },
                  ]}
                  onChange={(value) => editor.applyPatch(node.id, { pathTextSide: value as 'left' | 'right' })}
                />
                <NumField
                  label="字距"
                  value={node.pathTextSpacing ?? 0}
                  min={-2048}
                  max={2048}
                  disabled={node.locked}
                  onCommit={(n) => editor.applyPatch(node.id, { pathTextSpacing: n })}
                />
              </div>
            </>
          )}
        </section>
      )}

      {isText && (
        <section className="ins-section">
          <h3 className="ins-title">文本</h3>
          <TextField
            value={node.text ?? '文本'}
            disabled={node.locked}
            onCommit={(text) => editor.applyPatch(node.id, { text })}
            onLiveStart={() => editor.beginTransaction(node.id)}
            onLive={(text) => editor.updateSilent(node.id, { text })}
            onLiveEnd={() => editor.endTransaction()}
          />
          <div className="text-fit-row">
            <span>尺寸</span>
            <button type="button" disabled={node.locked} onClick={() => editor.fitText(node.id, 'width')}>
              适应宽
            </button>
            <button type="button" disabled={node.locked} onClick={() => editor.fitText(node.id, 'height')}>
              适应高
            </button>
            <button type="button" disabled={node.locked} onClick={() => editor.fitText(node.id, 'both')}>
              整体
            </button>
          </div>
          <div className="field-grid">
            <SelectField
              label="换行"
              value={node.wrapStyle ?? 'auto'}
              disabled={node.locked}
              options={[
                { value: 'auto', label: '自动' },
                { value: 'balance', label: '均衡' },
                { value: 'pretty', label: '末行避孤' },
              ]}
              onChange={(value) =>
                editor.applyPatch(node.id, {
                  wrapStyle: value === 'auto' ? undefined : (value as 'balance' | 'pretty'),
                })
              }
            />
            <button
              type="button"
              className={`text-toggle ${node.truncateText ? 'is-on' : ''}`}
              aria-pressed={Boolean(node.truncateText)}
              disabled={node.locked}
              onClick={() =>
                editor.applyPatch(node.id, {
                  truncateText: node.truncateText ? undefined : true,
                  maxLines: node.maxLines ?? 1,
                  textAutoResize: node.truncateText ? node.textAutoResize : 'fixed',
                })
              }
            >
              截断文本
            </button>
          </div>
          {node.truncateText ? (
            <NumField
              label="最多行"
              value={node.maxLines ?? 1}
              min={1}
              max={100}
              disabled={node.locked}
              onCommit={(n) => editor.applyPatch(node.id, { maxLines: Math.max(1, Math.min(100, Math.floor(n))) })}
            />
          ) : null}
          <div className="text-meta">
            <div className="text-font-field">
              <FontPicker
                value={node.fontFamily}
                disabled={node.locked}
                onPick={(fontFamily) => editor.applyPatch(node.id, { fontFamily })}
              />
            </div>
            <label className="field select-field text-weight-field">
              <span className="field-label">字重</span>
              <select
                className="field-select"
                value={nearestWeight(node.fontWeight)}
                disabled={node.locked}
                aria-label="字重"
                onChange={(event) => editor.applyPatch(node.id, { fontWeight: Number(event.currentTarget.value) })}
              >
                {FONT_WEIGHTS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {missingFamily ? (
            <p className="font-missing" role="status">
              缺少「{primaryFamily(node.fontFamily)}」，已回退系统字体。
            </p>
          ) : null}
          <div className="field-grid text-meta is-triple">
            <NumField
              label="字号"
              value={node.fontSize ?? 24}
              min={4}
              max={512}
              disabled={node.locked}
              onCommit={(n) => editor.applyPatch(node.id, { fontSize: n })}
            />
            <NumField
              label="字距"
              value={node.letterSpacing ?? 0}
              min={-50}
              max={200}
              disabled={node.locked}
              onCommit={(n) => editor.applyPatch(node.id, { letterSpacing: n === 0 ? undefined : n })}
            />
          </div>
          <div className="text-align-row" role="group" aria-label="文本对齐">
            <button
              type="button"
              className={`text-align-btn ${(node.align ?? 'left') === 'left' ? 'is-on' : ''}`}
              title="左对齐"
              aria-label="左对齐"
              aria-pressed={(node.align ?? 'left') === 'left'}
              disabled={node.locked}
              onClick={() => editor.applyPatch(node.id, { align: 'left' })}
            >
              <IconAlignLeft size={15} />
            </button>
            <button
              type="button"
              className={`text-align-btn ${node.align === 'center' ? 'is-on' : ''}`}
              title="居中对齐"
              aria-label="居中对齐"
              aria-pressed={node.align === 'center'}
              disabled={node.locked}
              onClick={() => editor.applyPatch(node.id, { align: 'center' })}
            >
              <IconAlignHCenter size={15} />
            </button>
            <button
              type="button"
              className={`text-align-btn ${node.align === 'right' ? 'is-on' : ''}`}
              title="右对齐"
              aria-label="右对齐"
              aria-pressed={node.align === 'right'}
              disabled={node.locked}
              onClick={() => editor.applyPatch(node.id, { align: 'right' })}
            >
              <IconAlignRight size={15} />
            </button>
            <button
              type="button"
              className={`text-align-btn ${node.align === 'justify' ? 'is-on' : ''}`}
              title="两端对齐"
              aria-label="两端对齐"
              aria-pressed={node.align === 'justify'}
              disabled={node.locked}
              onClick={() => editor.applyPatch(node.id, { align: 'justify' })}
            >
              <IconAlignJustify size={15} />
            </button>
          </div>
          <div className="text-align-row" role="group" aria-label="文本垂直对齐">
            <button
              type="button"
              className={`text-align-btn ${(node.verticalAlign ?? 'top') === 'top' ? 'is-on' : ''}`}
              title="顶部对齐"
              aria-label="顶部对齐"
              aria-pressed={(node.verticalAlign ?? 'top') === 'top'}
              disabled={node.locked}
              onClick={() => editor.applyPatch(node.id, { verticalAlign: undefined })}
            >
              <IconAlignTop size={15} />
            </button>
            <button
              type="button"
              className={`text-align-btn ${node.verticalAlign === 'middle' ? 'is-on' : ''}`}
              title="垂直居中"
              aria-label="垂直居中"
              aria-pressed={node.verticalAlign === 'middle'}
              disabled={node.locked}
              onClick={() => editor.applyPatch(node.id, { verticalAlign: 'middle' })}
            >
              <IconAlignVCenter size={15} />
            </button>
            <button
              type="button"
              className={`text-align-btn ${node.verticalAlign === 'bottom' ? 'is-on' : ''}`}
              title="底部对齐"
              aria-label="底部对齐"
              aria-pressed={node.verticalAlign === 'bottom'}
              disabled={node.locked}
              onClick={() => editor.applyPatch(node.id, { verticalAlign: 'bottom' })}
            >
              <IconAlignBottom size={15} />
            </button>
            <button
              type="button"
              className={`text-align-btn ${node.textDecoration === 'underline' ? 'is-on' : ''}`}
              title="下划线"
              aria-label="下划线"
              aria-pressed={node.textDecoration === 'underline'}
              disabled={node.locked}
              onClick={() =>
                editor.applyPatch(node.id, {
                  textDecoration: node.textDecoration === 'underline' ? undefined : 'underline',
                })
              }
            >
              <IconUnderline size={15} />
            </button>
            <button
              type="button"
              className={`text-align-btn ${node.textDecoration === 'strikethrough' ? 'is-on' : ''}`}
              title="删除线"
              aria-label="删除线"
              aria-pressed={node.textDecoration === 'strikethrough'}
              disabled={node.locked}
              onClick={() =>
                editor.applyPatch(node.id, {
                  textDecoration: node.textDecoration === 'strikethrough' ? undefined : 'strikethrough',
                })
              }
            >
              <IconStrikethrough size={15} />
            </button>
          </div>
          <LinkField node={node} disabled={node.locked} />
          <div className="field-grid text-meta">
            <NumField
              label="行高 %"
              value={Math.round((node.lineHeight ?? 1.3) * 100)}
              min={80}
              max={300}
              disabled={node.locked}
              onCommit={(n) => editor.applyPatch(node.id, { lineHeight: n / 100 })}
            />
            <button
              type="button"
              className={`text-toggle ${node.italic ? 'is-on' : ''}`}
              aria-pressed={Boolean(node.italic)}
              disabled={node.locked}
              onClick={() => editor.applyPatch(node.id, { italic: !node.italic })}
            >
              斜体
            </button>
          </div>
          <div className="text-meta">
            <SelectField
              label="大小写"
              value={node.letterCase ?? 'none'}
              disabled={node.locked}
              options={[
                { value: 'none', label: '原始' },
                { value: 'upper', label: '全部大写' },
                { value: 'lower', label: '全部小写' },
                { value: 'capitalize', label: '首字母大写' },
                { value: 'smallCaps', label: '小型大写' },
              ]}
              onChange={(value) =>
                editor.applyPatch(node.id, { letterCase: value === 'none' ? undefined : (value as 'upper' | 'lower' | 'capitalize' | 'smallCaps') })
              }
            />
          </div>
          <div className="field-grid text-meta is-triple">
            {([
              { value: 'normal', label: '正常' },
              { value: 'super', label: '上标' },
              { value: 'sub', label: '下标' },
            ] as const).map((item) => (
              <button
                key={item.value}
                type="button"
                className={`text-toggle ${(node.textScript ?? 'normal') === item.value ? 'is-on' : ''}`}
                aria-pressed={(node.textScript ?? 'normal') === item.value}
                disabled={node.locked}
                onClick={() => editor.applyPatch(node.id, { textScript: item.value === 'normal' ? undefined : item.value })}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="field-grid text-meta is-triple">
            <button
              type="button"
              className={`text-toggle ${node.hangingPunctuation ? 'is-on' : ''}`}
              aria-pressed={Boolean(node.hangingPunctuation)}
              disabled={node.locked}
              title="行首标点悬挂到文本框外"
              onClick={() => editor.applyPatch(node.id, { hangingPunctuation: node.hangingPunctuation ? undefined : true })}
            >
              悬挂标点
            </button>
            <button
              type="button"
              className={`text-toggle ${node.hangingLists ? 'is-on' : ''}`}
              aria-pressed={Boolean(node.hangingLists)}
              disabled={node.locked}
              title="项目符号/序号悬挂到文本框外"
              onClick={() => editor.applyPatch(node.id, { hangingLists: node.hangingLists ? undefined : true })}
            >
              悬挂列表
            </button>
            <button
              type="button"
              className={`text-toggle ${node.verticalTrim ? 'is-on' : ''}`}
              aria-pressed={Boolean(node.verticalTrim)}
              disabled={node.locked}
              title="垂直裁剪：去掉字体上下留白"
              onClick={() => editor.applyPatch(node.id, { verticalTrim: node.verticalTrim ? undefined : true })}
            >
              垂直裁剪
            </button>
          </div>
          <div className="field-grid text-meta is-triple">
            <button
              type="button"
              className={`text-toggle ${node.listStyle === 'bullet' ? 'is-on' : ''}`}
              aria-pressed={node.listStyle === 'bullet'}
              disabled={node.locked}
              title="每行前加项目符号"
              onClick={() => editor.applyPatch(node.id, { listStyle: node.listStyle === 'bullet' ? 'none' : 'bullet' })}
            >
              • 列表
            </button>
            <button
              type="button"
              className={`text-toggle ${node.listStyle === 'number' ? 'is-on' : ''}`}
              aria-pressed={node.listStyle === 'number'}
              disabled={node.locked}
              title="每行前加序号"
              onClick={() => editor.applyPatch(node.id, { listStyle: node.listStyle === 'number' ? 'none' : 'number' })}
            >
              1. 列表
            </button>
            <NumField
              label="段距"
              value={node.paragraphSpacing ?? 0}
              min={0}
              max={200}
              disabled={node.locked}
              onCommit={(n) => editor.applyPatch(node.id, { paragraphSpacing: n === 0 ? undefined : n })}
            />
          </div>
          <div className="field-grid text-meta">
            <NumField
              label="首行缩进"
              value={node.paragraphIndent ?? 0}
              min={0}
              max={500}
              disabled={node.locked}
              onCommit={(n) => editor.applyPatch(node.id, { paragraphIndent: n === 0 ? undefined : n })}
            />
            <NumField
              label="列表间距"
              value={node.listSpacing ?? 0}
              min={0}
              max={500}
              disabled={node.locked}
              onCommit={(n) => editor.applyPatch(node.id, { listSpacing: n === 0 ? undefined : n })}
            />
          </div>
        </section>
      )}

      <section className="ins-section">
        <PropTitle title="填充" propKey="fills" />
        <FillEditor
          node={node}
          fallbackColor={isText ? '#221C00' : node.type === 'section' ? '#FFFFFF' : '#D9D9D9'}
        />
        {(node.type === 'rect' || node.type === 'ellipse' || node.type === 'path' || node.type === 'boolean') && <ImageFillEditor node={node} />}
      </section>

      <section className="ins-section">
        <PropTitle title="图层混合" propKey="blendMode" />
        <BlendField node={node} />
      </section>

      <section className="ins-section">
        <PropTitle title="描边" propKey="strokes" />
        {stroke ? (
          <>
            <div className="fill-stack-head">
              <span className="fill-stack-count">{strokes.length === 1 ? '1 层描边' : `${strokes.length} 层描边`}</span>
              <button type="button" className="mini-action" disabled={node.locked || strokes.length >= 12} onClick={addStroke}>
                添加描边
              </button>
              <button
                type="button"
                className="mini-action"
                disabled={!outlineSupport.ok}
                title={outlineSupport.ok ? '把这条描边变成可编辑的填充路径' : outlineSupport.reason}
                onClick={outlineStroke}
              >
                转轮廓
              </button>
            </div>
            <div className="fill-stack-list">
              {strokes.map((item, index) => (
                <div className={`fill-row${index === activeStrokeIndex ? ' is-on' : ''}${item.visible === false ? ' is-hidden' : ''}`} key={`stroke-${index}`}>
                  <button
                    type="button"
                    className="fill-row-main"
                    aria-label={`编辑第 ${index + 1} 层描边`}
                    aria-pressed={index === activeStrokeIndex}
                    disabled={node.locked}
                    onClick={() => setStrokeIndex(index)}
                  >
                    <span
                      className="fill-row-swatch"
                      style={{ background: item.color, opacity: Math.max(0.12, item.opacity) }}
                    />
                    <span className="fill-row-name">描边 {index + 1}</span>
                    <span className="fill-row-value">
                      {item.width}px · {item.align === 'inside' ? '内' : item.align === 'outside' ? '外' : '中'}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="fill-row-icon"
                    title={item.visible === false ? '显示这一层描边' : '隐藏这一层描边'}
                    aria-label={item.visible === false ? '显示描边' : '隐藏描边'}
                    aria-pressed={item.visible !== false}
                    disabled={node.locked}
                    onClick={() => toggleStrokeVisible(index)}
                  >
                    {item.visible === false ? <IconEyeOff size={14} /> : <IconEye size={14} />}
                  </button>
                  <button
                    type="button"
                    className="fill-row-icon"
                    title="删除这一层描边"
                    aria-label={`删除第 ${index + 1} 层描边`}
                    disabled={node.locked}
                    onClick={() => removeStroke(index)}
                  >
                    <IconTrash size={14} />
                  </button>
                </div>
              ))}
            </div>
            {strokes.length > 1 && (
              <div className="fill-order-row">
                <button
                  type="button"
                  className="mini-action"
                  disabled={node.locked || activeStrokeIndex === 0}
                  onClick={() => moveStroke(-1)}
                >
                  上移一层
                </button>
                <button
                  type="button"
                  className="mini-action"
                  disabled={node.locked || activeStrokeIndex === strokes.length - 1}
                  onClick={() => moveStroke(1)}
                >
                  下移一层
                </button>
              </div>
            )}
            <ColorField
              color={stroke.color}
              opacity={stroke.opacity}
              disabled={node.locked}
              onCommit={(hex) => patchStroke({ color: hex })}
              onOpacity={(value) => patchStroke({ opacity: value })}
            />
            <div className="field-grid">
              <NumField
                label="宽度"
                value={stroke.width}
                min={0.1}
                max={1000}
                disabled={node.locked}
                onCommit={(n) => patchStroke({ width: n })}
              />
              <SelectField
                label="对齐"
                value={stroke.align ?? 'center'}
                disabled={node.locked}
                options={[
                  { value: 'inside', label: '内' },
                  { value: 'center', label: '中' },
                  { value: 'outside', label: '外' },
                ]}
                onChange={(value) => patchStroke({ align: value as StrokeAlign })}
              />
              <SelectField
                label="线型"
                value={strokeDash}
                disabled={node.locked}
                options={[
                  { value: 'solid', label: '实线' },
                  { value: 'dashed', label: '虚线' },
                  { value: 'dotted', label: '点线' },
                  { value: 'custom', label: '自定义' },
                ]}
                onChange={(value) => {
                  const kind = value as DashKind;
                  patchStroke({
                    dash: kind === 'custom' && stroke.dash.length > 0 ? stroke.dash : dashForKind(kind),
                  });
                }}
              />
            </div>
            {(node.type === 'path' || node.type === 'boolean') && node.pathContours?.length ? (
              <div className="text-fit-row" title="沿路径弧长改变描边宽度的倍率；虚线或内外对齐时回退等宽描边">
                <span>宽度轮廓</span>
                {WIDTH_PROFILE_PRESETS.map((preset) => {
                  const active = widthProfilePreset(stroke.widthProfile) === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={active ? 'is-on' : ''}
                      aria-pressed={active}
                      disabled={node.locked}
                      title={preset.stops ? `${preset.label}：沿路径收放描边宽度` : '恢复等宽描边'}
                      onClick={() =>
                        patchStroke({
                          widthProfile: preset.stops
                            ? preset.stops.map((stop): StrokeWidthStop => ({ at: stop.at, ratio: stop.ratio }))
                            : undefined,
                        })
                      }
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            ) : null}
            <div className="stroke-controls">
              {strokeDash === 'custom' && (
                <div className="stroke-dash-custom">
                  <LineField
                    label="间距"
                    value={formatDash(stroke.dash)}
                    placeholder="例如 8 6"
                    ariaLabel="自定义虚线间距"
                    disabled={node.locked}
                    onCommit={(text) => {
                      const parsed = parseDashInput(text);
                      if (parsed) patchStroke({ dash: parsed });
                    }}
                  />
                </div>
              )}
              {stroke.dash.length > 0 && (
                <div className="stroke-dash-custom">
                  <NumField
                    label="偏移"
                    value={stroke.dashOffset ?? 0}
                    min={-1000}
                    max={1000}
                    disabled={node.locked}
                    onCommit={(value) =>
                      patchStroke({ dashOffset: value === 0 ? undefined : value })
                    }
                  />
                </div>
              )}
              <div className="stroke-select-grid">
                <SelectField
                  label="端点"
                  value={stroke.cap ?? 'butt'}
                  disabled={node.locked}
                  options={[
                    { value: 'butt', label: '平头' },
                    { value: 'round', label: '圆头' },
                    { value: 'square', label: '方头' },
                  ]}
                  onChange={(value) => patchStroke({ cap: value as StrokeCap })}
                />
                <SelectField
                  label="转角"
                  value={stroke.join ?? 'miter'}
                  disabled={node.locked}
                  options={[
                    { value: 'miter', label: '尖角' },
                    { value: 'round', label: '圆角' },
                    { value: 'bevel', label: '斜角' },
                  ]}
                  onChange={(value) => patchStroke({ join: value as StrokeJoin })}
                />
              </div>
              {node.type === 'path' && penContours.some((contour) => !contour.closed) && (
                <div className="stroke-arrow-row">
                  <button
                    type="button"
                    className={`text-toggle${stroke.startArrow ? ' is-on' : ''}`}
                    aria-pressed={Boolean(stroke.startArrow)}
                    disabled={node.locked}
                    onClick={() => patchStroke({ startArrow: stroke.startArrow ? undefined : true })}
                  >
                    起点箭头
                  </button>
                  <button
                    type="button"
                    className={`text-toggle${stroke.endArrow ? ' is-on' : ''}`}
                    aria-pressed={Boolean(stroke.endArrow)}
                    disabled={node.locked}
                    onClick={() => patchStroke({ endArrow: stroke.endArrow ? undefined : true })}
                  >
                    终点箭头
                  </button>
                </div>
              )}
            </div>
            {(node.type === 'rect' || node.type === 'frame' || node.type === 'image') && (
              <>
              <div className="stroke-sides">
                <span className="stroke-sides-label">边</span>
                {(['top', 'right', 'bottom', 'left'] as const).map((side) => {
                  const sides = strokeSidesOf(stroke);
                  const label = side === 'top' ? '上' : side === 'right' ? '右' : side === 'bottom' ? '下' : '左';
                  return (
                    <button
                      key={side}
                      type="button"
                      className={`stroke-side${sides[side] ? ' is-on' : ''}`}
                      disabled={node.locked}
                      title={`${sides[side] ? '关闭' : '开启'}${label}边描边`}
                      aria-pressed={sides[side]}
                      onClick={() => patchStroke({ sides: { ...sides, [side]: !sides[side] } })}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              <div className="stroke-side-width-head">
                <button
                  className="link-btn"
                  type="button"
                  disabled={node.locked}
                  title={showSideWidths ? '四边共用统一线宽' : '分别设置上/右/下/左线宽'}
                  onClick={() => {
                    if (showSideWidths) {
                      patchStroke({ sideWidths: undefined });
                      setSideWidthsOpen(false);
                    } else {
                      patchStroke({ sideWidths: strokeSideWidthsOf(stroke) });
                      setSideWidthsOpen(true);
                    }
                  }}
                >
                  {showSideWidths ? '统一宽度' : '逐边宽度'}
                </button>
              </div>
              {showSideWidths && (
                <div className="field-grid stroke-side-widths">
                  {STROKE_SIDES.map((side) => (
                    <NumField
                      key={side}
                      label={side === 'top' ? '上宽' : side === 'right' ? '右宽' : side === 'bottom' ? '下宽' : '左宽'}
                      value={strokeSideWidth(stroke, side)}
                      min={0}
                      max={1000}
                      disabled={node.locked}
                      onCommit={(value) => patchSideWidth(side, value)}
                    />
                  ))}
                </div>
              )}
              </>
            )}
            <button
              className="wide-action stroke-remove"
              disabled={node.locked}
              onClick={() => removeStroke(activeStrokeIndex)}
            >
              <span>{strokes.length > 1 ? '移除这条描边' : '移除描边'}</span>
            </button>
          </>
        ) : (
          <button
            className="wide-action is-add"
            disabled={node.locked}
            onClick={() =>
              editor.applyPatch(node.id, {
                strokes: [{ color: '#221C00', opacity: 1, width: 1, dash: [], cap: 'butt', join: 'miter' }],
              })
            }
          >
            <span>添加描边</span>
          </button>
        )}
      </section>
      </TabPane>

      <TabPane tab="styles">
        <EffectsEditor node={node} />
        <StylesSection node={node} />
      </TabPane>

      <TabPane tab="variables">
        <VariableModeOverrides node={node} />
        <VariablesSection node={node} />
      </TabPane>

      <TabPane tab="deliver">
        <AnnotationSection node={node} />
        <CssSection node={node} />
        <ResponsiveSection node={node} />
        <ConstraintsSection node={node} />
      </TabPane>

      <TabPane tab="design">
        <section className="ins-section">
          <CornerRadiusEditor node={node} radius={isRect} title="外观" />
        </section>

        <MaskEditor node={node} />

        {node.locked ? <div className="ins-hint">节点已锁定，属性编辑已停用</div> : null}
      </TabPane>
    </>
  );
}

function ImageInspector({ node }: { node: SceneNode }) {
  const s = useEditor();
  const asset = node.assetId ? s.doc.assets?.[node.assetId] : undefined;
  const kb = asset ? Math.max(1, Math.round(asset.bytes / 1024)) : 0;
  const crop = imageCropOf(node);
  const percent = cropPercent(crop);
  const cropped = !isFullImageCrop(crop);
  const cropping = s.cropId === node.id;
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function replace(file: File | undefined) {
    if (!file) return;
    const projectId = getImageProjectId();
    if (!projectId) {
      setError('工程尚未保存，无法写入图片资产');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const imported = await importImageAsset(projectId, file);
      if (!editor.replaceImageAsset(node.id, imported.asset)) setError('图片已锁定，未替换');
    } catch (err) {
      setError(err instanceof Error ? err.message : '图片替换失败');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="inspector-sel">
        <IconImage size={14} />
        <NameField node={node} />
        <span className="type-chip">图片</span>
      </div>

      <TabPane tab="component">
        <ComponentPropertySection node={node} />
      </TabPane>

      <TabPane tab="design">
      <section className="ins-section">
        <h3 className="ins-title">对齐与变换</h3>
        <AlignRow disabled={node.locked} />
        <div className="field-grid">
          <NumField label="X" value={node.x} disabled={node.locked} onCommit={(n) => editor.applyPatch(node.id, { x: n })} />
          <NumField label="Y" value={node.y} disabled={node.locked} onCommit={(n) => editor.applyPatch(node.id, { y: n })} />
          <NumField label="W" value={node.w} min={1} max={100000} disabled={node.locked} onCommit={(n) => editor.applyPatch(node.id, { w: n })} />
          <NumField label="H" value={node.h} min={1} max={100000} disabled={node.locked} onCommit={(n) => editor.applyPatch(node.id, { h: n })} />
          <NumField label="旋转" value={node.rotation} min={-360} max={360} disabled={node.locked} onCommit={(n) => editor.applyPatch(node.id, { rotation: n })} />
        </div>
      </section>

      <section className="ins-section corner-radius-section">
        <CornerRadiusEditor node={node} title="圆角与透明度" />
      </section>

      <MaskEditor node={node} />
      </TabPane>

      <TabPane tab="prototype">
        <PrototypeSection node={node} />
      </TabPane>

      <TabPane tab="design">

      <section className="ins-section">
        <PropTitle title="图层混合" propKey="blendMode" />
        <BlendField node={node} />
      </section>

      <section className="ins-section">
        <h3 className="ins-title">图片</h3>
        {asset ? (
          <>
            <Row label="文件" value={asset.name} />
            <Row label="原始" value={`${asset.w} × ${asset.h}`} />
            <Row label="大小" value={`${kb} KB`} />
            <Row label="可见" value={cropped ? `${percent.w}% × ${percent.h}%` : '整张图'} />
          </>
        ) : (
          <p className="ins-note">图片资产缺失：工程 assets 目录里找不到这个文件。</p>
        )}
        <div className="ins-action-row">
          <button
            className={`wide-action${cropping ? ' is-on' : ''}`}
            disabled={node.locked || !asset}
            aria-pressed={cropping}
            title={node.locked ? '图片已锁定' : '进入裁剪模式，调整图片可见区域'}
            onClick={() => (cropping ? editor.exitImageCrop() : editor.enterImageCrop(node.id))}
          >
            <span>{cropping ? '退出裁剪' : '裁剪图片'}</span>
          </button>
          <button
            className="wide-action"
            disabled={node.locked || !asset}
            title={node.locked ? '图片已锁定' : '按原图比例修正高度'}
            onClick={() => editor.fitImageRatio(node.id)}
          >
            <span>恢复原比例</span>
          </button>
          <button
            className="wide-action"
            disabled={node.locked || busy}
            title={node.locked ? '图片已锁定' : '用新图片替换当前图片，保留位置与尺寸'}
            onClick={() => fileRef.current?.click()}
          >
            <span>{busy ? '替换中…' : '替换图片'}</span>
          </button>
          <button
            className="wide-action"
            disabled={node.locked || !cropped}
            title={cropped ? '恢复整张源图' : '当前已经是整张图'}
            onClick={() => editor.resetImageCrop(node.id)}
          >
            <span>重置裁剪</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = '';
              void replace(file);
            }}
          />
        </div>
        {cropping ? <p className="ins-note">拖四角收放，Esc 退出。</p> : null}
        {error ? <p className="ins-note">{error}</p> : null}
      </section>

      {asset ? (
        <section className="ins-section">
          <h3 className="ins-title">图片调整</h3>
          <ImageAdjustEditor node={node} />
        </section>
      ) : null}
      </TabPane>

      <TabPane tab="styles">
        <EffectsEditor node={node} />
        <StylesSection node={node} />
      </TabPane>

      <TabPane tab="variables">
        <VariableModeOverrides node={node} />
        <VariablesSection node={node} />
      </TabPane>

      <TabPane tab="deliver">
        <AnnotationSection node={node} />
        <CssSection node={node} />
        <ResponsiveSection node={node} />
        <ConstraintsSection node={node} />
      </TabPane>

      <TabPane tab="design">
      <section className="ins-section">
        <CornerRadiusEditor node={node} title="外观" />
      </section>

      {node.locked || cropping ? (
        <div className="ins-hint">
          {node.locked ? '图片已锁定，属性编辑已停用' : '拖四角收放 · Esc 退出'}
        </div>
      ) : null}
      </TabPane>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const copy = () => {
    void navigator.clipboard?.writeText(value).then(
      () => window.dispatchEvent(new CustomEvent('groma:toast', { detail: `已复制${label}` })),
      () => undefined,
    );
  };
  return (
    <div className="ins-row">
      <span className="ins-row-label">{label}</span>
      <span
        className="ins-row-value"
        role="button"
        tabIndex={0}
        title="点击复制"
        onClick={copy}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            copy();
          }
        }}
      >
        {value}
      </span>
    </div>
  );
}

const ALIGN_ACTIONS = [
  { mode: 'left', label: '左对齐', icon: <IconAlignLeft size={15} /> },
  { mode: 'hcenter', label: '水平居中', icon: <IconAlignHCenter size={15} /> },
  { mode: 'right', label: '右对齐', icon: <IconAlignRight size={15} /> },
  { mode: 'top', label: '顶部对齐', icon: <IconAlignTop size={15} /> },
  { mode: 'vcenter', label: '垂直居中', icon: <IconAlignVCenter size={15} /> },
  { mode: 'bottom', label: '底部对齐', icon: <IconAlignBottom size={15} /> },
] as const;

function AlignRow({ disabled }: { disabled?: boolean }) {
  const s = useEditor();
  const node = s.selectedId ? s.doc.nodes[s.selectedId] : null;
  const parent = node?.parentId ? s.doc.nodes[node.parentId] : null;
  const noArea = !node || !parent || parent.type === 'page';
  return (
    <div className="align-grid align-grid-single" role="group" aria-label="相对父级对齐">
      {ALIGN_ACTIONS.map((action) => (
        <button
          key={action.mode}
          type="button"
          className="align-btn"
          title={action.label}
          aria-label={action.label}
          disabled={disabled || noArea}
          onClick={() => editor.alignSelection(action.mode)}
        >
          {action.icon}
        </button>
      ))}
    </div>
  );
}

function SelectionColorsSection({ ids }: { ids: string[] }) {
  const s = useEditor();
  const colors = useMemo(() => collectSelectionColors(s.doc, ids), [s.doc, ids]);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [notice, setNotice] = useState('');

  const startEdit = (color: string) => {
    setEditing(color);
    setDraft(color);
    setNotice('');
  };

  const commit = (color: string) => {
    const next = normalizeHex(draft);
    if (!next) {
      setNotice('需要 #RRGGBB 格式');
      return;
    }
    if (next === color) {
      setEditing(null);
      return;
    }
    const changed = editor.replaceSelectionColor(color, next);
    setEditing(null);
    setNotice(changed > 0 ? `已替换 ${changed} 个图层` : '没有匹配的图层');
  };

  if (colors.length === 0) {
    return (
      <section className="ins-section">
        <h3 className="ins-title">选区颜色</h3>
        <p className="ins-note">选中的图层里还没有纯色填充或描边。</p>
      </section>
    );
  }

  return (
    <section className="ins-section">
      <div className="ins-title-row">
        <h3 className="ins-title">选区颜色</h3>
        <span className="style-count">{colors.length} 种</span>
      </div>
      <div className="sel-color-list" role="list">
        {colors.map((item) => (
          <div
            key={item.color}
            className={`sel-color-row${editing === item.color ? ' is-editing' : ''}`}
            role="listitem"
            data-color={item.color}
          >
            <button
              type="button"
              className="sel-color-chip"
              style={{ background: item.color }}
              title={`点击替换 ${item.color}`}
              aria-label={`替换颜色 ${item.color}`}
              onClick={() => startEdit(item.color)}
            />
            {editing === item.color ? (
              <>
                <input
                  className="sel-color-input"
                  value={draft}
                  spellCheck={false}
                  aria-label="新颜色"
                  autoFocus
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commit(item.color);
                    if (e.key === 'Escape') setEditing(null);
                  }}
                  onBlur={(e) => {
                    if (e.relatedTarget && (e.relatedTarget as HTMLElement).closest('.sel-color-row')) return;
                    setEditing(null);
                  }}
                />
                <button type="button" className="sel-color-apply" onClick={() => commit(item.color)}>
                  应用
                </button>
              </>
            ) : (
              <>
                <span className="sel-color-hex">{item.color}</span>
                <span className="sel-color-count">
                  ×{item.count}
                </span>
              </>
            )}
          </div>
        ))}
      </div>
      <p className="ins-note">
        {notice || `填充 ${colors.reduce((sum, item) => sum + item.fills, 0)} · 渐变 ${colors.reduce((sum, item) => sum + item.stops, 0)} · 描边 ${colors.reduce((sum, item) => sum + item.strokes, 0)}`}
      </p>
    </section>
  );
}

function MultiInspector({ ids }: { ids: string[] }) {
  const s = useEditor();
  const [gap, setGap] = useState(16);
  const [alignFrame, setAlignFrame] = useState(false);
  const top = topLevelSelection(s.doc, ids);
  useEffect(() => setAlignFrame(false), [ids.join('|')]);
  const bounds = selectionBounds(s.doc, ids);
  const parentId = top.length > 0 ? s.doc.nodes[top[0]]?.parentId : null;
  const canGroup =
    top.length >= 2 &&
    Boolean(parentId) &&
    top.every((id) => {
      const node = s.doc.nodes[id];
      return Boolean(node && node.type !== 'page' && !node.locked && node.parentId === parentId);
    });
  const parentNode = parentId ? s.doc.nodes[parentId] : null;
  const canAlignFrame = canGroup && Boolean(parentNode && parentNode.type !== 'page');
  const canVariant =
    top.length >= 2 &&
    Boolean(parentId) &&
    top.every((id) => {
      const node = s.doc.nodes[id];
      return Boolean(
        node &&
          node.type === 'frame' &&
          node.isComponent &&
          !node.isVariantSet &&
          !node.variantSetId &&
          !node.componentOf &&
          node.parentId === parentId &&
          !node.locked,
      );
    });
  const editable = top
    .map((id) => s.doc.nodes[id])
    .filter((node): node is SceneNode => Boolean(node && node.type !== 'page' && !node.locked));
  const uniqueOf = (pick: (node: SceneNode) => number | undefined, fallback = 0) => {
    const values = editable.map((node) => Math.round((pick(node) ?? fallback) * 100) / 100);
    if (values.length === 0) return { value: fallback, mixed: true };
    return { value: values[0], mixed: values.some((value) => value !== values[0]) };
  };
  const widths = uniqueOf((node) => node.w);
  const heights = uniqueOf((node) => node.h);
  const rotations = uniqueOf((node) => node.rotation ?? 0);
  const opacities = uniqueOf((node) => Math.round((node.opacity ?? 1) * 100), 100);
  const corners = uniqueOf((node) => node.cornerRadius ?? 0);
  const cornerTargets = editable.filter((node) => ['frame', 'section', 'rect', 'image', 'boolean', 'slice'].includes(node.type));
  const translate = (axis: 'x' | 'y', value: number) => {
    if (!bounds) return;
    const delta = value - bounds[axis];
    if (Math.abs(delta) < 0.001) return;
    const count = editor.patchSelection(top, (node) => (axis === 'x' ? { x: node.x + delta } : { y: node.y + delta }));
    if (count > 0) window.dispatchEvent(new CustomEvent('groma:toast', { detail: `已平移 ${count} 个图层` }));
  };
  const applyCommon = (label: string, patch: Parameters<typeof editor.patchSelection>[1], target = top) => {
    const count = editor.patchSelection(target, patch);
    if (count > 0) window.dispatchEvent(new CustomEvent('groma:toast', { detail: `已更新 ${count} 个图层的${label}` }));
  };

  return (
    <>
      <div className="inspector-sel">
        <IconGroup size={14} />
        <span className="inspector-name">已选择 {ids.length} 个图层</span>
        <span className="type-chip">多选</span>
      </div>

      <TabPane tab="design">
      <section className="ins-section">
        <h3 className="ins-title">选区</h3>
        <div className="selection-metrics">
          <div>
            <span>W</span>
            <b>{bounds ? fmt(bounds.w) : '—'}</b>
          </div>
          <div>
            <span>H</span>
            <b>{bounds ? fmt(bounds.h) : '—'}</b>
          </div>
          <div>
            <span>X</span>
            <b>{bounds ? fmt(bounds.x) : '—'}</b>
          </div>
          <div>
            <span>Y</span>
            <b>{bounds ? fmt(bounds.y) : '—'}</b>
          </div>
        </div>
      </section>

      <section className="ins-section">
        <h3 className="ins-title">共同属性</h3>
        <div className="field-grid">
          <NumField
            label="X"
            value={bounds ? Math.round(bounds.x * 100) / 100 : 0}
            disabled={!bounds || editable.length === 0}
            onCommit={(value) => translate('x', value)}
          />
          <NumField
            label="Y"
            value={bounds ? Math.round(bounds.y * 100) / 100 : 0}
            disabled={!bounds || editable.length === 0}
            onCommit={(value) => translate('y', value)}
          />
          <NumField
            label="W"
            value={widths.value}
            min={1}
            mixed={widths.mixed}
            disabled={editable.length === 0}
            onCommit={(value) => applyCommon('宽度', { w: value })}
          />
          <NumField
            label="H"
            value={heights.value}
            min={1}
            mixed={heights.mixed}
            disabled={editable.length === 0}
            onCommit={(value) => applyCommon('高度', { h: value })}
          />
          <NumField
            label="旋转"
            value={rotations.value}
            mixed={rotations.mixed}
            disabled={editable.length === 0}
            onCommit={(value) => applyCommon('旋转', { rotation: value })}
          />
          <NumField
            label="透明"
            value={opacities.value}
            min={0}
            max={100}
            mixed={opacities.mixed}
            disabled={editable.length === 0}
            onCommit={(value) => applyCommon('透明度', { opacity: value / 100 })}
          />
          <NumField
            label="圆角"
            value={corners.value}
            min={0}
            max={100000}
            mixed={corners.mixed}
            disabled={cornerTargets.length === 0}
            onCommit={(value) => applyCommon('圆角', { cornerRadius: value, cornerRadii: undefined }, cornerTargets.map((node) => node.id))}
          />
        </div>
        <p className="ins-note">整批一步撤销。</p>
      </section>

      <section className="ins-section">
        <div className="ins-title-row">
          <h3 className="ins-title">对齐</h3>
          {top.length > 1 && (
            <button
              type="button"
              className={`align-scope-toggle${alignFrame && canAlignFrame ? ' is-on' : ''}`}
              title={
                canAlignFrame
                  ? alignFrame
                    ? '当前相对共同画板对齐，点击改为相对选区'
                    : '当前相对选区对齐，点击改为相对共同画板'
                  : '所选图层不在同一画板内'
              }
              disabled={!canAlignFrame}
              onClick={() => setAlignFrame((value) => !value)}
            >
              {alignFrame && canAlignFrame ? '相对画板' : '相对选区'}
            </button>
          )}
        </div>
        <div className="align-grid">
          {ALIGN_ACTIONS.map((action) => (
            <button
              key={action.mode}
              className="align-btn"
              title={action.label}
              aria-label={action.label}
              disabled={top.length < 2}
              onClick={() =>
                alignFrame && canAlignFrame
                  ? editor.alignSelectionToFrame(action.mode)
                  : editor.alignSelection(action.mode)
              }
            >
              {action.icon}
            </button>
          ))}
        </div>
        <div className="align-grid align-grid-distribute">
          <button
            className="align-btn"
            title={top.length < 3 ? '至少选择 3 个图层才能等间距' : '水平等间距'}
            aria-label="水平等间距"
            disabled={top.length < 3}
            onClick={() => editor.distributeSelection('horizontal')}
          >
            <IconDistributeH size={15} />
          </button>
          <button
            className="align-btn"
            title={top.length < 3 ? '至少选择 3 个图层才能等间距' : '垂直等间距'}
            aria-label="垂直等间距"
            disabled={top.length < 3}
            onClick={() => editor.distributeSelection('vertical')}
          >
            <IconDistributeV size={15} />
          </button>
        </div>
        <div className="align-gap-row">
          <NumField label="间距" value={gap} min={0} max={10000} disabled={top.length < 2} onCommit={setGap} />
          <button
            type="button"
            className="align-gap-btn"
            title={top.length < 2 ? '至少选择 2 个图层才能按间距分布' : `水平按 ${gap}px 间距分布`}
            disabled={top.length < 2}
            onClick={() => editor.distributeSelectionGap('horizontal', gap)}
          >
            水平
          </button>
          <button
            type="button"
            className="align-gap-btn"
            title={top.length < 2 ? '至少选择 2 个图层才能按间距分布' : `垂直按 ${gap}px 间距分布`}
            disabled={top.length < 2}
            onClick={() => editor.distributeSelectionGap('vertical', gap)}
          >
            垂直
          </button>
        </div>
        <p className="ins-note">等间距至少 3 个图层。</p>
      </section>

      <section className="ins-section">
        <h3 className="ins-title">整理</h3>
        <button
          className="wide-action"
          disabled={!canGroup}
          title={canGroup ? '成组（Ctrl+G）' : '需选择同一父级的至少 2 个未锁定图层'}
          onClick={() => editor.groupSelected()}
        >
          <IconGroup size={15} />
          <span>成组</span>
          <kbd>Ctrl+G</kbd>
        </button>
      </section>
      </TabPane>

      <TabPane tab="component">
        {canVariant ? (
          <section className="ins-section">
            <div className="ins-title-row">
              <h3 className="ins-title">组件变体</h3>
              <span className="style-count">可合并</span>
            </div>
            <button type="button" className="wide-action" onClick={() => editor.createVariantSetFromSelection()}>
              <IconComponent size={15} />
              <span>合并为变体集</span>
            </button>
            <p className="ins-note"></p>
          </section>
        ) : (
          <p className="ins-note"></p>
        )}
      </TabPane>

      <TabPane tab="styles">
        <SelectionColorsSection ids={ids} />
      </TabPane>

      <TabPane tab="design">{null}</TabPane>
    </>
  );
}

function GroupInspector({ node }: { node: SceneNode }) {
  const s = useEditor();
  const childCount = node.children.length;
  const abs = absoluteRect(s.doc, node.id);
  const parentAbs = node.parentId ? absolutePosition(s.doc, node.parentId) : { x: 0, y: 0 };
  const displayX = abs.x - parentAbs.x;
  const displayY = abs.y - parentAbs.y;

  return (
    <>
      <div className="inspector-sel">
        <IconGroup size={14} />
        <NameField node={node} />
        <span className="type-chip">分组</span>
      </div>

      <TabPane tab="component">
        <ComponentPropertySection node={node} />
      </TabPane>

      <TabPane tab="design">
        <section className="ins-section">
          <h3 className="ins-title">对齐与变换</h3>
          <AlignRow disabled={node.locked} />
          <div className="field-grid">
            <NumField
              label="X"
              value={displayX}
              disabled={node.locked}
              onCommit={(n) => editor.applyPatch(node.id, { x: node.x + (n - displayX) })}
            />
            <NumField
              label="Y"
              value={displayY}
              disabled={node.locked}
              onCommit={(n) => editor.applyPatch(node.id, { y: node.y + (n - displayY) })}
            />
          </div>
          <Row label="宽高" value={`${fmt(abs.w)} × ${fmt(abs.h)}`} />
          <Row label="子图层" value={`${childCount} 个`} />
        </section>

        <AutoLayoutSection node={node} />
        <LayoutGridSection node={node} />
        <LayoutChildSection node={node} />
        <LayoutChildOrder node={node} />
        <MaskEditor node={node} />

        <section className="ins-section">
          <PropTitle title="图层混合" propKey="blendMode" />
          <BlendField node={node} />
        </section>

        <section className="ins-section">
          <h3 className="ins-title">整理</h3>
          <button className="wide-action" onClick={() => editor.ungroupSelected()}>
            <IconUngroup size={15} />
            <span>解散分组</span>
            <kbd>Ctrl+Shift+G</kbd>
          </button>
        </section>

        {node.locked ? <div className="ins-hint">分组已锁定，属性编辑已停用</div> : null}
      </TabPane>

      <TabPane tab="prototype">
        <PrototypeSection node={node} />
      </TabPane>

      <TabPane tab="styles">
        <EffectsEditor node={node} />
        <StylesSection node={node} />
      </TabPane>

      <TabPane tab="variables">
        <VariableModeOverrides node={node} />
        <VariablesSection node={node} />
      </TabPane>

      <TabPane tab="deliver">
        <AnnotationSection node={node} />
        <CssSection node={node} />
        <ResponsiveSection node={node} />
        <ConstraintsSection node={node} />
      </TabPane>
    </>
  );
}


function PageInspector() {
  const s = useEditor();
  const page = s.doc.pages.find((p) => p.id === s.pageId) ?? s.doc.pages[0];
  const root = s.doc.nodes[page.rootId];
  const frames = root ? countArtboards(s.doc, root.id) : 0;

  return (
    <>
      <div className="inspector-sel">
        <IconPage size={14} />
        <span className="inspector-name">{page.name}</span>
        <span className="type-chip">页面</span>
      </div>

      <TabPane tab="design">
      <section className="ins-section">
        <h3 className="ins-title">页面</h3>
        <Row label="名称" value={page.name} />
        <Row label="画板" value={`${frames} 个`} />
        <div className="page-bg-row">
          <span className="ins-row-label">背景</span>
          <span className="page-bg-swatch" style={{ background: page.background }} />
          <span className="ins-row-value">{page.background}</span>
        </div>
      </section>
      </TabPane>

      <TabPane tab="styles">
        <MaterialLibrarySection />
      </TabPane>
    </>
  );
}

function LayerOrderBar() {
  const s = useEditor();
  const ids = topLevelSelection(s.doc, s.selectedIds).filter((id) => {
    const node = s.doc.nodes[id];
    return Boolean(node && !node.locked && node.parentId && s.doc.nodes[node.parentId]);
  });
  let canBack = false;
  let canFront = false;
  for (const id of ids) {
    const node = s.doc.nodes[id];
    const parent = node?.parentId ? s.doc.nodes[node.parentId] : null;
    if (!node || !parent) continue;
    const index = parent.children.indexOf(id);
    if (index > 0) canBack = true;
    if (index >= 0 && index < parent.children.length - 1) canFront = true;
  }
  if (ids.length === 0) return null;
  return (
    <div className="layer-order-bar" aria-label="图层排列">
      <span className="layer-order-label">层级</span>
      <button type="button" className="layer-order-btn" disabled={!canBack} title="置于底层 Ctrl+Shift+[" onClick={() => editor.moveSelectedToEdge('back')}>置底</button>
      <button type="button" className="layer-order-btn" disabled={!canBack} title="下移一层 Ctrl+[" onClick={() => editor.moveSelectedLayer(-1)}>下移</button>
      <button type="button" className="layer-order-btn" disabled={!canFront} title="上移一层 Ctrl+]" onClick={() => editor.moveSelectedLayer(1)}>上移</button>
      <button type="button" className="layer-order-btn" disabled={!canFront} title="置于顶层 Ctrl+Shift+]" onClick={() => editor.moveSelectedToEdge('front')}>置顶</button>
    </div>
  );
}

/** 可聚焦的属性标题：点一下聚焦，Ctrl+C 复制这一条属性、Ctrl+V 贴到选中图层（Figma 同款）。 */
function PropTitle({ title, propKey }: { title: string; propKey: StyleKey }) {
  const [focused, setFocused] = useState(false);
  return (
    <h3
      tabIndex={0}
      className={`ins-title prop-focus${focused ? ' is-focused' : ''}`}
      title="点击聚焦后 Ctrl+C 复制该属性，Ctrl+V 贴到选中图层"
      onClick={(e) => {
        e.currentTarget.focus();
        setFocused(true);
      }}
      onBlur={() => setFocused(false)}
      onKeyDown={(e) => {
        if (!(e.ctrlKey || e.metaKey)) return;
        const k = e.key.toLowerCase();
        if (k !== 'c' && k !== 'v') return;
        e.preventDefault();
        e.stopPropagation();
        if (k === 'c') {
          editor.copyProperty(propKey);
          setFocused(true);
        } else {
          editor.pasteProperty();
        }
      }}
    >
      {title}
    </h3>
  );
}

function ScaleInspector({ ids }: { ids: string[] }) {
  const s = useEditor();
  const bounds = selectionBounds(s.doc, ids);
  const [draft, setDraft] = useState('');
  const [anchorKey, setAnchorKey] = useState('tl');
  if (!bounds) return null;
  const anchorCol = anchorKey[1] === 'l' ? 0 : anchorKey[1] === 'c' ? 0.5 : 1;
  const anchorRow = anchorKey[0] === 't' ? 0 : anchorKey[0] === 'm' ? 0.5 : 1;
  const anchorLabel: Record<string, string> = {
    tl: '左上', tc: '上中', tr: '右上',
    ml: '左中', mc: '中心', mr: '右中',
    bl: '左下', bc: '下中', br: '右下',
  };
  const apply = (factor: number) => {
    if (!Number.isFinite(factor) || factor <= 0) return;
    editor.scaleSelection(factor, { x: bounds.x + bounds.w * anchorCol, y: bounds.y + bounds.h * anchorRow });
  };
  const applyField = () => {
    const raw = draft.trim().replace(/[x×]/gi, '');
    if (!raw) return;
    apply(Number(raw));
    setDraft('');
  };
  return (
    <section className="ins-section scale-panel">
      <div className="ins-title-row">
        <h3 className="ins-title">缩放</h3>
        <span className="style-count">Scale · K</span>
      </div>
      <div className="scale-anchor">
        <span className="scale-factor-label">方向</span>
        <div className="scale-anchor-grid" role="group" aria-label="缩放方向">
          {['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br'].map((key) => (
            <button
              key={key}
              type="button"
              className={`scale-anchor-dot${anchorKey === key ? ' is-on' : ''}`}
              title={anchorLabel[key]}
              aria-label={anchorLabel[key]}
              aria-pressed={anchorKey === key}
              onClick={() => setAnchorKey(key)}
            />
          ))}
        </div>
      </div>
      <div className="scale-presets">
        {[0.5, 1, 2].map((factor) => (
          <button key={factor} type="button" className="scale-preset" onClick={() => apply(factor)}>
            {factor}×
          </button>
        ))}
      </div>
      <div className="scale-factor-row">
        <span className="scale-factor-label">倍数</span>
        <input
          className="scale-factor-input"
          placeholder="输入后回车"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') applyField();
          }}
          onBlur={applyField}
        />
      </div>
      <div className="field-grid">
        <NumField
          label="W"
          value={Math.round(bounds.w)}
          min={1}
          onCommit={(value) => apply(value / Math.max(1, bounds.w))}
        />
        <NumField
          label="H"
          value={Math.round(bounds.h)}
          min={1}
          onCommit={(value) => apply(value / Math.max(1, bounds.h))}
        />
      </div>
      <p className="ins-hint">拖画布四角等比缩放；文字、描边、圆角、效果与自动布局一起缩。</p>
    </section>
  );
}

function InspectPanel({ node }: { node: SceneNode }) {
  const s = useEditor();
  const [copied, setCopied] = useState('');
  const css = nodeCss(s.doc, node.id) ?? '';
  const fill = node.fills?.[0];
  const stroke = node.strokes?.[0];
  const radii = cornerRadiiOf(node);
  const effects = activeEffects(node);
  const alignName: Record<string, string> = { left: '左对齐', center: '居中', right: '右对齐', justify: '两端对齐' };
  const caseName: Record<string, string> = { upper: '全大写', lower: '全小写', capitalize: '首字母大写', smallCaps: '小型大写' };
  const listName: Record<string, string> = { bullet: '项目符号', number: '数字列表' };
  const rows: Array<{ label: string; value: string }> = [
    { label: '尺寸', value: `${fmt(node.w)} × ${fmt(node.h)}` },
    { label: '位置', value: `X ${fmt(node.x)} · Y ${fmt(node.y)}` },
    ...(node.rotation ? [{ label: '旋转', value: `${fmt(node.rotation)}°` }] : []),
    { label: '透明度', value: `${fmt(node.opacity * 100)}%` },
    { label: '圆角', value: radii.map((radius) => fmt(radius)).join(' / ') },
    ...(fill
      ? [{ label: '填充', value: fill.type === 'solid' ? fill.color.toUpperCase() : `${fill.type} 渐变` }]
      : []),
    ...(stroke
      ? [{ label: '描边', value: `${fmt(stroke.width)}px · ${stroke.color?.toUpperCase() ?? '无颜色'}` }]
      : []),
    ...(effects.length > 0
      ? [{
          label: '效果',
          value: effects.map((effect) => effect.type === 'drop-shadow' ? '投影' : effect.type === 'inner-shadow' ? '内阴影' : effect.type === 'layer-blur' ? '整层模糊' : '背景模糊').join(' / '),
        }]
      : []),
    ...(node.type === 'text'
      ? [{ label: '文字', value: `${node.fontFamily ?? 'Inter'} · ${fmt(node.fontSize ?? 16)}px · ${node.fontWeight ?? 400}` }]
      : []),
    ...(node.type === 'text' && node.text
      ? [{ label: '文本内容', value: node.text.length > 34 ? `${node.text.slice(0, 34)}…` : node.text }]
      : []),
    ...(node.layout
      ? [{
          label: '自动布局',
          value: `${node.layout.mode === 'grid' ? '网格' : node.layout.mode === 'vertical' ? '纵向' : '横向'} · 间距 ${fmt(node.layout.gap)} · 内边距 ${fmt(node.layout.padding.top)}/${fmt(node.layout.padding.right)}/${fmt(node.layout.padding.bottom)}/${fmt(node.layout.padding.left)}${node.layout.wrap ? ' · 换行' : ''}`,
        }]
      : []),
    ...(node.layout
      ? [{ label: '主轴/交叉轴', value: `${node.layout.justify} / ${node.layout.align}` }]
      : []),
    ...(node.constraints
      ? [{ label: '约束', value: `${node.constraints.horizontal} / ${node.constraints.vertical}` }]
      : []),
    ...(node.blendMode && node.blendMode !== 'normal'
      ? [{ label: '混合模式', value: node.blendMode }]
      : []),
    ...(stroke
      ? [{ label: '描边对齐', value: `${stroke.align ?? 'center'}${stroke.dash && stroke.dash.length > 0 ? ` · 虚线 ${stroke.dash.join(' ') }` : ''}` }]
      : []),
    ...(node.imageFill
      ? [{ label: '图片填充', value: `${node.imageFill.mode} · 焦点 ${Math.round(node.imageFill.focusX * 100)}% / ${Math.round(node.imageFill.focusY * 100)}%${node.imageFill.mode === 'tile' ? ` · 平铺 ${node.imageFill.tileScale ?? 100}%` : ''}` }]
      : []),
    ...(node.type === 'text'
      ? [
          { label: '字体', value: node.fontFamily ?? 'Inter' },
          { label: '字号', value: `${fmt(node.fontSize ?? 16)}px` },
          { label: '字重', value: String(node.fontWeight ?? 400) },
          { label: '行高', value: `${Math.round((node.lineHeight ?? 1.3) * 100)}%` },
          { label: '字距', value: `${fmt(node.letterSpacing ?? 0)}px` },
          { label: '段落对齐', value: alignName[node.align ?? 'left'] ?? '左对齐' },
          { label: '大小写', value: caseName[node.letterCase ?? ''] ?? '默认' },
          { label: '列表', value: listName[node.listStyle ?? ''] ?? '无' },
          ...(node.link ? [{ label: '链接', value: node.link }] : []),
        ]
      : []),
  ];
  const copy = (label: string, value: string) => {
    copyText(value).then((ok) => {
      setCopied(ok ? label : '复制失败');
      window.setTimeout(() => setCopied(''), 1600);
    });
  };
  return (
    <section className="ins-section inspect-readonly">
      <div className="ins-title-row">
        <h3 className="ins-title">只读检查</h3>
        <button type="button" className="mini-action" disabled={!css} onClick={() => copy('全部 CSS', css)}>
          {copied === '全部 CSS' ? '已复制' : '复制 CSS'}
        </button>
      </div>
      <div className="inspect-spec">
        {rows.map((row) => (
          <button type="button" className="inspect-spec-row" key={row.label} title={`复制${row.label}`} onClick={() => copy(row.label, row.value)}>
            <span>{row.label}</span>
            <code>{copied === row.label ? '已复制' : row.value}</code>
          </button>
        ))}
      </div>
      {css && <pre className="inspect-css-code">{css}</pre>}
      <p className="ins-note">只读，点行复制。</p>
    </section>
  );
}

/** 设计自查：把默认图层名、漏挂样式/变量的填充描边字号挑出来，点一下能跳到对应图层。 */
function DesignLintSection() {
  const s = useEditor();
  const [expanded, setExpanded] = useState(false);
  const findings = useMemo(() => lintDoc(s.doc), [s.doc]);
  const counts = lintSummary(findings);
  const visible = findings.slice(0, 8);
  const idleStyles = useMemo(() => unusedStyles(s.doc), [s.doc]);
  const idleVariables = useMemo(() => unusedVariables(s.doc), [s.doc]);

  const idleNote = (idleStyles.length > 0 || idleVariables.length > 0) ? (
    <div className="lint-idle">
      <span>
        未使用：样式 {idleStyles.length} · 变量 {idleVariables.length}
      </span>
      {idleStyles.length > 0 && (
        <button
          type="button"
          className="mini-action"
          title="删掉没有任何图层在用的样式（可撤销）"
          onClick={() => {
            for (const style of idleStyles) editor.deleteStyle(style.id);
            window.dispatchEvent(
              new CustomEvent('groma:toast', { detail: `已删除 ${idleStyles.length} 个未用样式 · 可撤销` }),
            );
          }}
        >
          删未用样式
        </button>
      )}
    </div>
  ) : null;

  if (findings.length === 0) {
    return (
      <section className="ins-section lint-section">
        <div className="ins-title-row">
          <h3 className="ins-title">设计自查</h3>
          <span className="lint-badge is-ok">干净</span>
        </div>
        {idleNote}
        <p className="ins-note">没有默认图层名，也没有漏挂样式或变量的填充、描边和字号。</p>
      </section>
    );
  }

  return (
    <section className="ins-section lint-section">
      <div className="ins-title-row">
        <h3 className="ins-title">设计自查</h3>
        <button type="button" className="mini-action" onClick={() => setExpanded((value) => !value)}>
          {expanded ? '收起' : `查看 ${findings.length}`}
        </button>
      </div>
      <div className="lint-chips">
        {(Object.keys(LINT_KIND_LABEL) as Array<keyof typeof LINT_KIND_LABEL>)
          .filter((kind) => counts[kind] > 0)
          .map((kind) => (
            <span key={kind} className="lint-chip">
              {LINT_KIND_LABEL[kind]} {counts[kind]}
            </span>
          ))}
      </div>
      {expanded && (
        <ul className="lint-list">
          {visible.map((finding) => {
            const fix = lintFixFor(s.doc, finding);
            return (
              <li key={`${finding.nodeId}:${finding.kind}`}>
                <div className="lint-row">
                  <button type="button" className="lint-main" title={`跳到 ${finding.nodeName}`} onClick={() => editor.revealNode(finding.nodeId)}>
                    <span className="lint-kind">{LINT_KIND_LABEL[finding.kind]}</span>
                    <span className="lint-text">
                      <span className="lint-name">{finding.nodeName}</span>
                      <span className="lint-msg">{finding.message}</span>
                    </span>
                    <span className="lint-page">{fix ? '' : finding.pageName}</span>
                  </button>
                  {fix && (
                    <button
                      type="button"
                      className="lint-fix"
                      title={`给 ${finding.nodeName} 挂上样式「${fix.styleName}」`}
                      onClick={() => editor.applyPatch(finding.nodeId, fix.patch)}
                    >
                      挂 {fix.styleName}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
          {findings.length > visible.length && (
            <li className="lint-more">还有 {findings.length - visible.length} 条未列出</li>
          )}
        </ul>
      )}
      {idleNote}
    </section>
  );
}

export function RightPanel() {
  const s = useEditor();
  const [inspectOnly, setInspectOnly] = useState(false);
  const [tab, setTab] = useState<InspectorTab>(() => {
    try {
      const saved = localStorage.getItem('groma.inspector-tab');
      return INSPECTOR_TABS.some((item) => item.id === saved) ? (saved as InspectorTab) : 'design';
    } catch {
      return 'design';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('groma.inspector-tab', tab);
    } catch {
      /* 存不下就只在本次会话生效 */
    }
  }, [tab]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
        const match = /^Digit([1-6])$/.exec(event.code);
        if (!match) return;
        event.preventDefault();
        event.stopPropagation();
        setTab(INSPECTOR_TABS[Number(match[1]) - 1].id);
        return;
      }
      if (event.ctrlKey && !event.altKey && !event.metaKey && event.code === 'Tab') {
        event.preventDefault();
        event.stopPropagation();
        const index = INSPECTOR_TABS.findIndex((item) => item.id === tab);
        const delta = event.shiftKey ? -1 : 1;
        setTab(INSPECTOR_TABS[(index + delta + INSPECTOR_TABS.length) % INSPECTOR_TABS.length].id);
        return;
      }
      if (event.key === 'Escape' && (event.target as Element | null)?.closest?.('.inspector-tabs')) {
        event.preventDefault();
        document.querySelector<HTMLCanvasElement>('.canvas')?.focus({ preventScroll: true });
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [tab]);
  const node = s.selectedId ? (s.doc.nodes[s.selectedId] ?? null) : null;
  const multiple = s.selectedIds.length > 1;
  const tabMeta = inspectorTabMeta(tab);
  const [tabEmpty, setTabEmpty] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const sections = document.querySelectorAll('.inspector-scroll .ins-section').length;
      setTabEmpty(sections === 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [tab, s.doc, s.selectedId, s.selectedIds.length, inspectOnly]);
  const toggleInspect = () => {
    const next = !inspectOnly;
    setInspectOnly(next);
    if (next) setTab('deliver');
  };
  if (!s.rightOpen) {
    return (
      <aside className="panel-rail panel-rail-right">
        <button className="rail-btn" title={`展开${tabMeta.label}面板`} aria-label={`展开${tabMeta.label}面板`} onClick={() => editor.toggleRight()}>
          <IconChevronLeft size={14} />
        </button>
        <span className="rail-label">{tabMeta.label}</span>
        <tabMeta.icon size={14} />
      </aside>
    );
  }

  return (
    <aside className="right-panel">
      <div className="panel-head">
        <InspectorTabs active={tab} onChange={setTab} />
        <span className="panel-tab-label">{tabMeta.label}</span>
        <div className="panel-head-actions">
          <button
            type="button"
            className={`icon-btn inspect-toggle${inspectOnly ? ' is-on' : ''}`}
            title={inspectOnly ? '退出只读检查' : '只读检查：隐藏编辑控件，逐条复制尺寸、颜色、字体与 CSS'}
            aria-label={inspectOnly ? '退出只读检查' : '只读检查'}
            aria-pressed={inspectOnly}
            onClick={toggleInspect}
          >
            <IconEye size={14} />
          </button>
          <button className="icon-btn" title="收起设计面板" aria-label="收起设计面板" onClick={() => editor.toggleRight()}>
            <IconChevronRight size={14} />
          </button>
        </div>
      </div>
      <LayerOrderBar />
      <div className="inspector-scroll">
        <InspectorTabProvider tab={tab}>
          <TabPane tab="styles">
            {!inspectOnly && !multiple && node && ['frame', 'rect', 'ellipse', 'image', 'path', 'boolean'].includes(node.type) ? (
              <MaterialStackSection node={node} />
            ) : null}
          </TabPane>
          {s.tool === 'scale' && s.selectedIds.length > 0 ? <ScaleInspector ids={s.selectedIds} /> : null}
          {inspectOnly && !multiple && node && node.type !== 'page' ? (
            <InspectPanel node={node} />
          ) : (
            <>
              <TabPane tab="component">
                {!multiple && node && node.type !== 'page' && <InstanceOverrideSection node={node} />}
              </TabPane>
              {multiple ? (
                <MultiInspector ids={s.selectedIds} />
              ) : !node || node.type === 'page' ? (
                <PageInspector />
              ) : node.type === 'frame' ? (
                <FrameInspector node={node} />
              ) : node.type === 'group' ? (
                <GroupInspector node={node} />
              ) : node.type === 'image' ? (
                <ImageInspector node={node} />
              ) : node.type === 'slice' ? (
                <SliceInspector node={node} />
              ) : (
                <ShapeInspector node={node} />
              )}
              {!inspectOnly && (
                <TabPane tab="styles">
                  <DesignLintSection />
                </TabPane>
              )}
              {!inspectOnly && tabEmpty ? <InspectorEmpty tab={tab} /> : null}
            </>
          )}
        </InspectorTabProvider>
      </div>
    </aside>
  );
}



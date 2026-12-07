import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useEditor } from '../state/editor';
import { preloadDocImages } from '../io/images';
import { renderFramePng } from '../render/draw';
import { RESPONSIVE_SIZES, responsiveDoc } from '../core/responsive';
import { copyPng } from './clipboard';
import { IconClose } from './icons';

interface Preview {
  width: number;
  height: number;
  dataUrl: string;
  original: boolean;
  label: string;
}

interface Props {
  frameId: string;
  onClose: () => void;
}

function customSizeKey(frameId: string) {
  return `groma.responsive.custom.${frameId}`;
}

function loadCustomSize(frameId: string): { width: number; height: number } | null {
  try {
    const raw = window.localStorage.getItem(customSizeKey(frameId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { width?: unknown; height?: number };
    const width = Math.round(Number(parsed?.width));
    const height = Math.round(Number(parsed?.height));
    if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
    if (width < 240 || width > 4096 || height < 240 || height > 4096) return null;
    return { width, height };
  } catch {
    return null;
  }
}

export function ResponsivePreview({ frameId, onClose }: Props) {
  const s = useEditor();
  const [items, setItems] = useState<Preview[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [storedCustom] = useState(() => loadCustomSize(frameId));
  const [draftWidth, setDraftWidth] = useState(() => (storedCustom ? String(storedCustom.width) : ''));
  const [draftHeight, setDraftHeight] = useState(() => (storedCustom ? String(storedCustom.height) : ''));
  const [custom, setCustom] = useState<{ width: number; height: number } | null>(storedCustom);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const customWidth = Math.round(Number(draftWidth));
  const customHeight = Math.round(Number(draftHeight));
  const customValid =
    Number.isFinite(customWidth) &&
    Number.isFinite(customHeight) &&
    customWidth >= 240 &&
    customWidth <= 4096 &&
    customHeight >= 240 &&
    customHeight <= 4096;

  useEffect(() => {
    let alive = true;
    setBusy(true);
    setError(null);
    const frame = s.doc.nodes[frameId];
    const originalWidth = Math.round(frame?.w ?? 390);
    const originalHeight = Math.round(frame?.h ?? 844);
    const seen = new Set<string>();
    const sizes = [
      ...RESPONSIVE_SIZES,
      { width: originalWidth, height: originalHeight, label: '原稿' },
      ...(custom ? [{ width: custom.width, height: custom.height, label: '自定义' }] : []),
    ]
      .filter((size) => {
        const key = `${size.width}x${size.height}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => a.width - b.width || a.height - b.height);
    (async () => {
      try {
        await preloadDocImages(s.doc);
        const next: Preview[] = [];
        for (const size of sizes) {
          const doc = responsiveDoc(s.doc, frameId, size.width, size.height);
          if (!doc) continue;
          const node = doc.nodes[frameId];
          const scale = Math.max(0.18, Math.min(1, 360 / size.width, 460 / size.height));
          const rendered = renderFramePng(doc, frameId, scale, false);
          if (!rendered) continue;
          next.push({
            width: size.width,
            height: Math.round(node.h),
            dataUrl: rendered.dataUrl,
            original: size.width === originalWidth && size.height === originalHeight,
            label: size.label,
          });
        }
        if (alive) setItems(next);
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (alive) setBusy(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [frameId, s.doc, custom]);

  useEffect(() => {
    try {
      if (custom) window.localStorage.setItem(customSizeKey(frameId), JSON.stringify(custom));
      else window.localStorage.removeItem(customSizeKey(frameId));
    } catch {
      // 本地存储被禁用时只保留当前会话，不影响预览本身。
    }
  }, [frameId, custom]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function copyCard(item: Preview) {
    const key = `${item.width}x${item.height}`;
    setCopiedKey(null);
    const doc = responsiveDoc(s.doc, frameId, item.width, item.height);
    if (!doc) return;
    const rendered = renderFramePng(doc, frameId, 1, false);
    if (!rendered) {
      setCopiedKey(`${key}:error`);
      return;
    }
    const ok = await copyPng(rendered.dataUrl);
    setCopiedKey(`${key}:${ok ? 'ok' : 'error'}`);
    window.setTimeout(() => setCopiedKey(null), 4000);
  }

  return createPortal(
    <div
      className="responsive-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="响应式预览"
      onMouseDown={onClose}
    >
      <div className="responsive-panel" onMouseDown={(e) => e.stopPropagation()}>
        <header className="responsive-head">
          <div>
            <h2>响应式预览</h2>
            <p>同一画板按 390 × 844、768 × 1024、1024 × 768、当前宽高和自定义尺寸重排；宽度和高度上的约束、自动布局都会生效，只读，不改原稿。</p>
          </div>
          <button type="button" className="responsive-close" onClick={onClose} aria-label="关闭响应式预览">
            <IconClose size={15} />
          </button>
        </header>
        <div className="responsive-custom">
          <span>自定义尺寸</span>
          <input
            aria-label="自定义预览宽度"
            inputMode="numeric"
            placeholder="宽 240–4096"
            value={draftWidth}
            onChange={(event) => setDraftWidth(event.target.value.replace(/[^\d]/g, '').slice(0, 4))}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && customValid) setCustom({ width: customWidth, height: customHeight });
            }}
          />
          <span className="responsive-times">×</span>
          <input
            aria-label="自定义预览高度"
            inputMode="numeric"
            placeholder="高 240–4096"
            value={draftHeight}
            onChange={(event) => setDraftHeight(event.target.value.replace(/[^\d]/g, '').slice(0, 4))}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && customValid) setCustom({ width: customWidth, height: customHeight });
            }}
          />
          <button
            type="button"
            disabled={!customValid}
            onClick={() => setCustom({ width: customWidth, height: customHeight })}
          >
            加一档
          </button>
          {custom ? (
            <button type="button" className="responsive-clear" onClick={() => setCustom(null)}>
              移除自定义
            </button>
          ) : null}
        </div>
        {error ? (
          <div className="responsive-error">{error}</div>
        ) : busy ? (
          <div className="responsive-loading">正在按约束重排并渲染…</div>
        ) : (
          <div className="responsive-grid">
            {items.map((item) => (
              <article className="responsive-card" key={`${item.width}x${item.height}`}>
                <div className="responsive-card-head">
                  <strong>{item.width} × {item.height}</strong>
                  {item.original ? <span className="responsive-origin">原稿</span> : <span>{item.label}</span>}
                </div>
                <div className="responsive-stage">
                  <img src={item.dataUrl} alt={`${item.width} × ${item.height} 预览`} />
                </div>
                <div className="responsive-meta">
                  <span>{item.width} × {item.height}</span>
                  <span>{item.original ? '当前工程尺寸' : '约束重排'}</span>
                  <button
                    type="button"
                    className={`responsive-copy${copiedKey?.startsWith(`${item.width}x${item.height}:`) ? ' is-done' : ''}`}
                    title={`复制 ${item.width} × ${item.height} 的 1× PNG 到剪贴板`}
                    onClick={() => void copyCard(item)}
                  >
                    {copiedKey === `${item.width}x${item.height}:ok`
                      ? '已复制'
                      : copiedKey === `${item.width}x${item.height}:error`
                        ? '复制失败'
                        : '复制 PNG'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
        <footer className="responsive-foot">
          <span>预览图只在内存里生成，关闭即丢弃；自定义尺寸会按画板记住 · 复制 PNG 按 1× 原尺寸</span>
          <span>Esc 关闭</span>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

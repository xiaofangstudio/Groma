import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useEditor } from '../state/editor';
import { preloadDocImages } from '../io/images';
import { renderFramePng } from '../render/draw';
import { RESPONSIVE_WIDTHS, responsiveDoc } from '../core/responsive';
import { IconClose } from './icons';

interface Preview {
  width: number;
  height: number;
  dataUrl: string;
  original: boolean;
}

interface Props {
  frameId: string;
  onClose: () => void;
}

export function ResponsivePreview({ frameId, onClose }: Props) {
  const s = useEditor();
  const [items, setItems] = useState<Preview[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setBusy(true);
    setError(null);
    const frame = s.doc.nodes[frameId];
    const originalWidth = Math.round(frame?.w ?? 390);
    const widths = Array.from(new Set([...RESPONSIVE_WIDTHS, originalWidth])).sort((a, b) => a - b);
    (async () => {
      try {
        await preloadDocImages(s.doc);
        const next: Preview[] = [];
        for (const width of widths) {
          const doc = responsiveDoc(s.doc, frameId, width);
          if (!doc) continue;
          const node = doc.nodes[frameId];
          const scale = Math.max(0.18, Math.min(1, 360 / width));
          const rendered = renderFramePng(doc, frameId, scale, false);
          if (!rendered) continue;
          next.push({
            width,
            height: Math.round(node.h),
            dataUrl: rendered.dataUrl,
            original: width === originalWidth,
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
  }, [frameId, s.doc]);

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
            <p>同一画板按 390 / 768 / 1024 与当前宽度重排；约束和自动布局生效，只读，不改原稿。</p>
          </div>
          <button type="button" className="responsive-close" onClick={onClose} aria-label="关闭响应式预览">
            <IconClose size={15} />
          </button>
        </header>
        {error ? (
          <div className="responsive-error">{error}</div>
        ) : busy ? (
          <div className="responsive-loading">正在按约束重排并渲染…</div>
        ) : (
          <div className="responsive-grid">
            {items.map((item) => (
              <article className="responsive-card" key={item.width}>
                <div className="responsive-card-head">
                  <strong>{item.width} px</strong>
                  {item.original ? <span className="responsive-origin">原稿</span> : <span>{item.width < 600 ? '手机' : item.width < 900 ? '平板' : '桌面'}</span>}
                </div>
                <div className="responsive-stage">
                  <img src={item.dataUrl} alt={`${item.width} 像素宽度预览`} />
                </div>
                <div className="responsive-meta">
                  <span>{item.width} × {item.height}</span>
                  <span>{item.original ? '当前工程尺寸' : '约束重排'}</span>
                </div>
              </article>
            ))}
          </div>
        )}
        <footer className="responsive-foot">
          <span>预览只在内存里生成，关闭即丢弃</span>
          <span>Esc 关闭</span>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

import { useEffect, useMemo, useState } from 'react';
import { editor, useEditor } from '../state/editor';
import { FloatingWindow } from './FloatingWindow';
import { collectFonts, DEFAULT_FONT_FAMILY, isFontAvailable, FONT_LIBRARY } from '../core/fonts';

function toast(text: string) {
  window.dispatchEvent(new CustomEvent('groma:toast', { detail: text }));
}

/** 字体浏览器：列出文档用到的字体、标记系统缺失项，并支持一键换成本机已有字体。 */
export function FontsDialog({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const s = useEditor();
  const [targets, setTargets] = useState<Record<string, string>>({});

  const rows = useMemo(() => {
    return collectFonts(s.doc).map((usage) => ({
      ...usage,
      available: isFontAvailable(usage.family),
      label: usage.family === DEFAULT_FONT_FAMILY ? '默认字体（未指定）' : usage.family,
    }));
  }, [s.doc]);

  const missing = rows.filter((row) => !row.available).length;

  const replace = (family: string) => {
    const next = (targets[family] ?? '').trim();
    if (!next) {
      toast('先填一个目标字体');
      return;
    }
    if (family === DEFAULT_FONT_FAMILY) {
      toast('默认字体不需要替换，直接给文本指定字体即可');
      return;
    }
    editor.replaceFontFamily(family, next);
    toast(next === '__reset__' ? `已把 ${family} 回退到默认字体` : `已把 ${family} 换成 ${next}`);
  };

  return (
    <FloatingWindow
      storageKey="groma.fonts.geom.v1"
      title="字体"
      subtitle={missing > 0 ? `${rows.length} 种字体 · ${missing} 个本机缺失` : `${rows.length} 种字体 · 全部可用`}
      onClose={onClose}
      defaultSize={{ w: 440, h: 520 }}
      minSize={{ w: 380, h: 380 }}
      cascade={2}
    >
      <div className="fonts-body">
        <p className="fonts-hint">
          画布用系统字体渲染。字体缺失时下列行会标红，可填一个本机字体名（如 Segoe UI / Microsoft YaHei）后替换。
        </p>
        <div className="fonts-list">
          {rows.map((row) => (
            <div key={row.family} className={`fonts-row${row.available ? '' : ' is-missing'}`}>
              <div className="fonts-summary">
                <span className="fonts-name" title={row.family}>
                  {row.label}
                </span>
                <span className="fonts-count">
                  {row.nodes} 层{row.available ? '' : ' · 缺失'}
                </span>
              </div>
              {row.family === DEFAULT_FONT_FAMILY ? (
                <span className="fonts-default">画布回退字体</span>
              ) : (
                <div className="fonts-controls">
                  <input
                    className="fonts-input"
                    list="groma-font-options-dialog"
                    placeholder="替换为…"
                    value={targets[row.family] ?? ''}
                    onChange={(e) => setTargets((prev) => ({ ...prev, [row.family]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') replace(row.family);
                    }}
                    spellCheck={false}
                  />
                  <button type="button" className="mini-action fonts-apply" onClick={() => replace(row.family)}>
                    替换
                  </button>
                </div>
              )}
            </div>
          ))}
          {rows.length === 0 ? <p className="fonts-empty">当前文档还没有文本图层。</p> : null}
        </div>
        <datalist id="groma-font-options-dialog">
          {FONT_LIBRARY.map((font) => (
            <option key={font} value={font} />
          ))}
        </datalist>
      </div>
    </FloatingWindow>
  );
}

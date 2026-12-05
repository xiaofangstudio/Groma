import { useEffect, useMemo, useState } from 'react';
import { editor, useEditor } from '../state/editor';
import { buildLayerNames, matchLayerName } from '../core/rename';
import { topLevelSelection } from '../core/geometry';
import { FloatingWindow } from './FloatingWindow';

export function RenameDialog({ onClose }: { onClose: () => void }) {
  const s = useEditor();
  const ids = useMemo(
    () => topLevelSelection(s.doc, s.selectedIds).filter((id) => s.doc.nodes[id]?.type !== 'page'),
    [s.doc, s.selectedIds],
  );
  const [match, setMatch] = useState('');
  const matchedIds = useMemo(
    () => ids.filter((id) => matchLayerName(s.doc.nodes[id]?.name ?? '', match)),
    [ids, match, s.doc],
  );
  const names = useMemo(() => matchedIds.map((id) => s.doc.nodes[id]?.name ?? ''), [matchedIds, s.doc]);
  const [template, setTemplate] = useState('');
  const [start, setStart] = useState(1);
  const preview = buildLayerNames(names, template, start) ?? names;
  const ready = template.trim().length > 0 && matchedIds.length > 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  function apply() {
    if (!ready) return;
    if (editor.renameSelectedLayers(template, start, match)) onClose();
  }

  return (
    <FloatingWindow
      storageKey="groma.window.rename"
      defaultSize={{ w: 488, h: 456 }}
      minSize={{ w: 400, h: 360 }}
      cascade={4}
    >
      <div className="modal-card rename-card" aria-label="重命名图层">
        <div className="rename-head">
          <div>
            <div className="dialog-title">重命名 {matchedIds.length} 个图层</div>
            <div className="dialog-sub">用 {'{name}'} 带原名，{'{n}'} 升序、{'{N}'} 降序编号；留空不会改名。</div>
          </div>
          <button className="dialog-close" type="button" aria-label="关闭重命名面板" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="rename-body">
          <div className="rename-preview" aria-label="改名预览">
            {preview.slice(0, 7).map((name, index) => (
              <div className="rename-preview-row" key={`${ids[index] ?? index}`}>
                <span className="rename-preview-old">{names[index]}</span>
                <span className="rename-preview-arrow">→</span>
                <span className="rename-preview-new">{name || '—'}</span>
              </div>
            ))}
            {preview.length > 7 && <div className="rename-preview-more">…还有 {preview.length - 7} 个</div>}
            {preview.length === 0 && <div className="rename-preview-more">先选中要改名的图层。</div>}
          </div>

          <label className="rename-input">
            <span>匹配（可选）</span>
            <input
              type="text"
              value={match}
              spellCheck={false}
              placeholder="正则筛选，例如 ^图标"
              onChange={(e) => setMatch(e.target.value)}
            />
          </label>

          <label className="rename-input">
            <span>重命名为</span>
            <input
              autoFocus
              type="text"
              value={template}
              spellCheck={false}
              placeholder="例如：按钮 / {name} / {n}"
              onChange={(e) => setTemplate(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') apply();
              }}
            />
          </label>

          <div className="rename-tokens">
            <button type="button" className="rename-token" onClick={() => setTemplate((v) => `${v}{name}`)}>
              当前名称
            </button>
            <button type="button" className="rename-token" onClick={() => setTemplate((v) => `${v}{n}`)}>
              数字 ↑
            </button>
            <button type="button" className="rename-token" onClick={() => setTemplate((v) => `${v}{N}`)}>
              数字 ↓
            </button>
            <label className="rename-start">
              <span>起始</span>
              <input
                type="number"
                min={0}
                max={9999}
                value={start}
                onChange={(e) => setStart(Math.max(0, Math.min(9999, Math.round(Number(e.target.value) || 0))))}
              />
            </label>
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            取消
          </button>
          <button type="button" className="btn btn-primary" disabled={!ready} onClick={apply}>
            重命名
          </button>
        </div>
      </div>
    </FloatingWindow>
  );
}

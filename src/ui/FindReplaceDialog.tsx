import { useEffect, useMemo, useState } from 'react';
import { editor, useEditor } from '../state/editor';
import { countOccurrences } from '../core/findReplace';
import { FloatingWindow } from './FloatingWindow';

export function FindReplaceDialog({ onClose }: { onClose: () => void }) {
  const s = useEditor();
  const [find, setFind] = useState('');
  const [replacement, setReplacement] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [inSelection, setInSelection] = useState(false);
  const [notice, setNotice] = useState('');

  const hasSelection = s.selectedIds.length > 0;
  const result = useMemo(() => {
    const scope = inSelection && hasSelection
      ? s.selectedIds
      : [s.doc.pages.find((page) => page.id === s.pageId)?.rootId ?? s.doc.pages[0]?.rootId ?? ''].filter(Boolean);
    const hits: { id: string; name: string; count: number }[] = [];
    let total = 0;
    if (!find.trim()) return { hits, total };
    const walk = (id: string) => {
      const node = s.doc.nodes[id];
      if (!node) return;
      if (node.type === 'page') {
        for (const childId of node.children) walk(childId);
        return;
      }
      if (node.type === 'text' && typeof node.text === 'string') {
        const count = countOccurrences(node.text, find, caseSensitive);
        if (count > 0) {
          hits.push({ id, name: node.name, count });
          total += count;
        }
      }
      for (const childId of node.children) walk(childId);
    };
    for (const id of scope) walk(id);
    return { hits, total };
  }, [s.doc, s.pageId, s.selectedIds, inSelection, hasSelection, find, caseSensitive]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const apply = (onlyOne: boolean) => {
    if (!find.trim()) return;
    const done = editor.replaceText(find, replacement, caseSensitive, inSelection, onlyOne ? 1 : 0);
    setNotice(done > 0 ? `已替换 ${done} 处` : '没有可替换的内容');
  };

  return (
    <FloatingWindow
      storageKey="groma.window.find"
      defaultSize={{ w: 464, h: 244 }}
      minSize={{ w: 380, h: 224 }}
      cascade={3}
    >
      <div className="modal-card find-card" aria-label="查找替换文本">
        <div className="rename-head">
          <div>
            <div className="dialog-title">查找替换文本</div>
            <div className="dialog-sub">
              {find.trim() ? `命中 ${result.total} 处 · ${result.hits.length} 个文本图层` : '在当前页或选中子树里替换文本内容'}
            </div>
          </div>
          <button className="dialog-close" type="button" aria-label="关闭查找替换" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="rename-body">
          <label className="rename-input">
            <span>查找</span>
            <input
              autoFocus
              type="text"
              value={find}
              spellCheck={false}
              placeholder="要查找的文字"
              aria-label="查找文字"
              onChange={(e) => {
                setFind(e.target.value);
                setNotice('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') apply(false);
              }}
            />
          </label>

          <label className="rename-input">
            <span>替换为</span>
            <input
              type="text"
              value={replacement}
              spellCheck={false}
              placeholder="留空即删除匹配文字"
              aria-label="替换文字"
              onChange={(e) => {
                setReplacement(e.target.value);
                setNotice('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') apply(false);
              }}
            />
          </label>

          <div className="find-options">
            <label className="find-check">
              <input
                type="checkbox"
                checked={caseSensitive}
                onChange={(e) => setCaseSensitive(e.target.checked)}
              />
              <span>区分大小写</span>
            </label>
            <label className={`find-check${hasSelection ? '' : ' is-disabled'}`}>
              <input
                type="checkbox"
                disabled={!hasSelection}
                checked={inSelection && hasSelection}
                onChange={(e) => setInSelection(e.target.checked)}
              />
              <span>只替换所选图层</span>
            </label>
          </div>

          <div className="find-hits" aria-label="命中预览">
            {result.hits.slice(0, 6).map((hit) => (
              <div className="find-hit-row" key={hit.id}>
                <span className="find-hit-name">{hit.name}</span>
                <span className="find-hit-count">×{hit.count}</span>
              </div>
            ))}
            {result.hits.length > 6 && <div className="find-hit-more">…还有 {result.hits.length - 6} 个图层</div>}
            {find.trim() && result.hits.length === 0 && <div className="find-hit-more">没有匹配的文字。</div>}
          </div>

          {notice && <p className="ins-note">{notice}</p>}
        </div>

        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            关闭
          </button>
          <button type="button" className="btn" disabled={!find.trim() || result.total === 0} onClick={() => apply(true)}>
            替换一处
          </button>
          <button type="button" className="btn btn-primary" disabled={!find.trim() || result.total === 0} onClick={() => apply(false)}>
            全部替换
          </button>
        </div>
      </div>
    </FloatingWindow>
  );
}

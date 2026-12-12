import { useEffect, useMemo, useState } from 'react';
import { editor, useEditor } from '../state/editor';
import { FloatingWindow } from './FloatingWindow';
import { DEFAULT_RENAME_OPTIONS, planBatchRename, renameWarning, type RenameMode, type RenameOptions } from '../core/batchRename';

function toast(text: string) {
  window.dispatchEvent(new CustomEvent('groma:toast', { detail: text }));
}

/** 批量重命名：模板（`#` 递增 / `{name}` 原名）与查找替换两种模式，先预览再应用。 */
export function BatchRenameDialog({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const s = useEditor();
  const [options, setOptions] = useState<RenameOptions>(DEFAULT_RENAME_OPTIONS);

  const names = useMemo(
    () => s.selectedIds.map((id) => s.doc.nodes[id]).filter((node) => node && node.type !== 'page').map((node) => node.name),
    [s.doc, s.selectedIds],
  );

  const plan = useMemo(() => planBatchRename(names, options), [names, options]);
  const warning = renameWarning(plan);
  const changed = plan.filter((item) => item.to !== item.from).length;

  const update = (patch: Partial<RenameOptions>) => setOptions((current) => ({ ...current, ...patch }));

  const apply = () => {
    const result = editor.renameSelectedBatch(options);
    if (result.count === 0) {
      toast(result.warning ?? '没有可重命的图层');
      return;
    }
    toast(`已重命名 ${result.count} 个图层${result.warning ? ` · ${result.warning}` : ''}`);
    onClose();
  };

  return (
    <FloatingWindow
      storageKey="groma.rename.batch.v1"
      title="批量重命名"
      subtitle={`${names.length} 个选中图层 · ${changed} 个会改名`}
      onClose={onClose}
      defaultSize={{ w: 460, h: 420 }}
      minSize={{ w: 400, h: 360 }}
      cascade={3}
    >
      <div className="batch-rename-body">
        <div className="batch-rename-modes">
          {(['template', 'replace'] as RenameMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              className={`batch-rename-mode${options.mode === mode ? ' is-on' : ''}`}
              onClick={() => update({ mode })}
            >
              {mode === 'template' ? '模板命名' : '查找替换'}
            </button>
          ))}
        </div>

        {options.mode === 'template' ? (
          <>
            <label className="batch-rename-field">
              <span>名字模板</span>
              <input
                className="batch-rename-input"
                value={options.template}
                spellCheck={false}
                placeholder="例如：按钮 #  或  {name} #"
                onChange={(event) => update({ template: event.target.value })}
              />
            </label>
            <p className="batch-rename-hint">{'`#` 换成递增序号（`##` 会自动补零到两位），`{n}` 是裸序号，`{name}` 保留原名。'}</p>
            <div className="batch-rename-row">
              <label className="batch-rename-field">
                <span>起始序号</span>
                <input
                  className="batch-rename-input"
                  type="number"
                  value={options.start}
                  onChange={(event) => update({ start: Number(event.target.value) || 0 })}
                />
              </label>
              <label className="batch-rename-field">
                <span>步进</span>
                <input
                  className="batch-rename-input"
                  type="number"
                  value={options.step}
                  onChange={(event) => update({ step: Number(event.target.value) || 1 })}
                />
              </label>
            </div>
          </>
        ) : (
          <>
            <label className="batch-rename-field">
              <span>查找</span>
              <input
                className="batch-rename-input"
                value={options.find}
                spellCheck={false}
                placeholder="要替换掉的内容"
                onChange={(event) => update({ find: event.target.value })}
              />
            </label>
            <label className="batch-rename-field">
              <span>替换成</span>
              <input
                className="batch-rename-input"
                value={options.replace}
                spellCheck={false}
                placeholder="留空就是删掉"
                onChange={(event) => update({ replace: event.target.value })}
              />
            </label>
            <label className="batch-rename-check">
              <input
                type="checkbox"
                checked={options.useRegex}
                onChange={(event) => update({ useRegex: event.target.checked })}
              />
              <span>按正则匹配（例如 item-(\d+) → row-$1）</span>
            </label>
          </>
        )}

        <div className="batch-rename-preview">
          <div className="batch-rename-preview-head">预览</div>
          {plan.length === 0 ? (
            <div className="batch-rename-empty">先选中要重命的图层</div>
          ) : (
            plan.slice(0, 6).map((item, index) => (
              <div key={`${item.from}-${index}`} className="batch-rename-line">
                <span className="batch-rename-from">{item.from}</span>
                <span className="batch-rename-arrow">→</span>
                <span className={`batch-rename-to${item.to === item.from ? ' is-same' : ''}`}>{item.to}</span>
              </div>
            ))
          )}
          {plan.length > 6 && <div className="batch-rename-more">还有 {plan.length - 6} 个…</div>}
        </div>

        <div className="batch-rename-actions">
          <span className={`batch-rename-warning${warning ? ' is-warn' : ''}`}>{warning ?? '可以应用'}</span>
          <button type="button" className="batch-rename-apply" disabled={changed === 0} onClick={apply}>
            重命名 {changed} 个
          </button>
        </div>
      </div>
    </FloatingWindow>
  );
}

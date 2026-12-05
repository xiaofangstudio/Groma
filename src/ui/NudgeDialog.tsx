import { useState } from 'react';
import { editor } from '../state/editor';
import { FloatingWindow } from './FloatingWindow';

export function NudgeDialog({ onClose }: { onClose: () => void }) {
  const initial = editor.getNudges();
  const [small, setSmall] = useState(initial.small);
  const [big, setBig] = useState(initial.big);

  function apply() {
    editor.setNudges(small, big);
    onClose();
  }

  return (
    <FloatingWindow
      storageKey="groma.window.nudge"
      title="微调步长"
      subtitle="方向键按小步移动，Shift + 方向键按大步移动。"
      onClose={onClose}
      defaultSize={{ w: 436, h: 186 }}
      minSize={{ w: 360, h: 168 }}
      cascade={5}
    >
      <div className="modal-card nudge-card" aria-label="微调步长">
        <div className="field-grid nudge-grid">
          <label className="rename-input">
            <span>小步（px）</span>
            <input
              autoFocus
              type="number"
              min={1}
              max={9999}
              value={small}
              onChange={(e) => setSmall(Math.max(1, Math.min(9999, Math.round(Number(e.target.value) || 1))))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') apply();
                if (e.key === 'Escape') onClose();
              }}
            />
          </label>
          <label className="rename-input">
            <span>大步（px）</span>
            <input
              type="number"
              min={1}
              max={9999}
              value={big}
              onChange={(e) => setBig(Math.max(1, Math.min(9999, Math.round(Number(e.target.value) || 1))))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') apply();
                if (e.key === 'Escape') onClose();
              }}
            />
          </label>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-primary" onClick={apply}>
            保存
          </button>
        </div>
      </div>
    </FloatingWindow>
  );
}

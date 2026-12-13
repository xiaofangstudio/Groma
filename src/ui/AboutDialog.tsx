import { useEffect, useState } from 'react';
import changelog from '../../docs/更新日志.md?raw';
import { FloatingWindow } from './FloatingWindow';

interface Props {
  onClose: () => void;
}

export function AboutDialog({ onClose }: Props) {
  const [showLog, setShowLog] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <FloatingWindow
      storageKey="groma.window.about.v2"
      title="关于 Groma"
      subtitle="版本 0.1.0 · 小方工作室"
      onClose={onClose}
      defaultSize={{ w: 460, h: 480 }}
      minSize={{ w: 360, h: 320 }}
      cascade={6}
    >
      <div className="modal-card about-card" aria-label="关于 Groma">
        <div className="about-brand">
          <img src="/groma-icon.png" alt="" draggable={false} />
          <span>Groma</span>
        </div>
        <p className="about-desc">本地优先的矢量界面设计工具。没有账号，没有云端，没有「稍后开放」。</p>
        <dl className="about-facts">
          <div><dt>技术底座</dt><dd>Tauri 2 · React 19 · TypeScript</dd></div>
          <div><dt>工程格式</dt><dd>.groma 目录工程</dd></div>
          <div><dt>开源许可</dt><dd>MIT</dd></div>
        </dl>
        <button type="button" className="about-log-btn" aria-expanded={showLog} onClick={() => setShowLog((value) => !value)}>
          {showLog ? '收起更新日志' : '查看更新日志'}
        </button>
        {showLog ? (
          <pre className="about-log" aria-label="更新日志">
            {changelog}
          </pre>
        ) : null}
      </div>
    </FloatingWindow>
  );
}

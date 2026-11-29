import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { prototypeHotspots, smartAnimatePairs } from '../core/prototype';
import type { PrototypeLink, SceneNode } from '../core/types';
import { preloadDocImages } from '../io/images';
import { renderFramePng } from '../render/draw';
import { editor, useEditor } from '../state/editor';

type Motion = {
  kind: 'instant' | 'dissolve' | 'slide' | 'smart';
  direction: 'left' | 'right' | 'up' | 'down';
  duration: number;
  key: number;
  fromImage?: string;
  pairs?: ReturnType<typeof smartAnimatePairs>;
};

function frameScale(frame: SceneNode): number {
  return Math.min(2, Math.max(0.5, 1600 / Math.max(frame.w, frame.h)));
}

function percent(value: number, total: number): string {
  return total > 0 ? `${(value / total) * 100}%` : '0%';
}

function backgroundPosition(offset: number, free: number): string {
  return free > 0 ? `${(offset / free) * 100}%` : '0%';
}

export function PrototypePlayer() {
  const s = useEditor();
  const startId = s.prototypeStartId;
  const [currentId, setCurrentId] = useState(startId);
  const [history, setHistory] = useState<string[]>([]);
  const [tick, setTick] = useState(0);
  const [motion, setMotion] = useState<Motion | null>(null);

  useEffect(() => setCurrentId(startId), [startId]);
  useEffect(() => {
    let alive = true;
    void preloadDocImages(s.doc).then(() => {
      if (alive) setTick((value) => value + 1);
    });
    return () => {
      alive = false;
    };
  }, [s.doc]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        editor.closePrototype();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [s]);

  const frame = currentId ? s.doc.nodes[currentId] : null;
  const image = useMemo(() => {
    if (!frame || frame.type !== 'frame') return null;
    return renderFramePng(s.doc, frame.id, frameScale(frame), false);
  }, [frame, s.doc, tick]);
  const hotspots = useMemo(() => (frame ? prototypeHotspots(s.doc, frame.id) : []), [frame, s.doc]);

  if (!frame || frame.type !== 'frame') return null;

  const navigate = (link: PrototypeLink) => {
    const target = s.doc.nodes[link.targetId];
    if (!target || target.type !== 'frame' || target.id === frame.id) return;
    const kind = link.transition ?? 'instant';
    const fromRaster = kind === 'smart' ? renderFramePng(s.doc, frame.id, frameScale(frame), false) : null;
    setMotion({
      kind,
      direction: link.direction ?? 'left',
      duration: Math.max(0, Math.min(10000, link.duration ?? 240)),
      key: Date.now(),
      fromImage: fromRaster?.dataUrl,
      pairs: kind === 'smart' ? smartAnimatePairs(s.doc, frame.id, target.id) : undefined,
    });
    setHistory((items) => [...items, frame.id]);
    setCurrentId(target.id);
  };

  const motionClass =
    motion && motion.kind !== 'instant' && motion.kind !== 'smart'
      ? ` is-${motion.kind}${motion.kind === 'slide' ? ` is-${motion.direction}` : ''}`
      : '';
  const smart = motion?.kind === 'smart' ? motion : null;

  return (
    <div className="proto-backdrop" role="dialog" aria-modal="true" aria-label="原型演示">
      <div className="proto-card" onMouseDown={(event) => event.stopPropagation()}>
        <div className="proto-bar">
          <button
            type="button"
            className="proto-icon-btn"
            title="返回上一屏"
            aria-label="返回上一屏"
            disabled={history.length === 0}
            onClick={() => {
              const previous = history[history.length - 1];
              if (!previous) return;
              setHistory((items) => items.slice(0, -1));
              setCurrentId(previous);
            }}
          >
            ←
          </button>
          <span className="proto-name">{frame.name}</span>
          <span className="proto-count">{hotspots.length} 个热区</span>
          <button type="button" className="proto-close" title="关闭演示" aria-label="关闭演示" onClick={() => editor.closePrototype()}>
            ×
          </button>
        </div>
        <div className="proto-stage">
          <div
            key={`${frame.id}-${motion?.key ?? 0}`}
            className={`proto-frame${frame.h > frame.w ? ' is-device' : ''}${motionClass}`}
            style={{
              aspectRatio: `${frame.w} / ${frame.h}`,
              width: `min(92vw, 1400px, ${(84 * frame.w) / frame.h}vh)`,
              animationDuration: motion && motion.kind !== 'instant' ? `${motion.duration}ms` : undefined,
            }}
          >
            {image ? (
              <img className="proto-base-frame" src={image.dataUrl} alt={frame.name} draggable={false} />
            ) : (
              <div className="proto-error">画板渲染失败</div>
            )}
            {smart?.fromImage ? (
              <img
                className="proto-base-frame proto-smart-source"
                src={smart.fromImage}
                alt=""
                draggable={false}
                style={{ animationDuration: `${smart.duration}ms` }}
              />
            ) : null}
            {smart && image
              ? (smart.pairs ?? []).map((pair) => {
                  const dx = pair.from.x - pair.to.x;
                  const dy = pair.from.y - pair.to.y;
                  const sx = pair.from.w / Math.max(1, pair.to.w);
                  const sy = pair.from.h / Math.max(1, pair.to.h);
                  return (
                    <div
                      key={pair.key}
                      className="proto-smart-layer"
                      title={pair.name}
                      style={
                        {
                          left: percent(pair.to.x, frame.w),
                          top: percent(pair.to.y, frame.h),
                          width: percent(pair.to.w, frame.w),
                          height: percent(pair.to.h, frame.h),
                          backgroundImage: `url(${image.dataUrl})`,
                          backgroundSize: `${(frame.w / Math.max(1, pair.to.w)) * 100}% ${(frame.h / Math.max(1, pair.to.h)) * 100}%`,
                          backgroundPosition: `${backgroundPosition(pair.to.x, frame.w - pair.to.w)} ${backgroundPosition(pair.to.y, frame.h - pair.to.h)}`,
                          animationDuration: `${smart.duration}ms`,
                          '--smart-dx': `${(dx / Math.max(1, pair.to.w)) * 100}%`,
                          '--smart-dy': `${(dy / Math.max(1, pair.to.h)) * 100}%`,
                          '--smart-sx': String(sx),
                          '--smart-sy': String(sy),
                          '--smart-opacity': String(pair.fromOpacity),
                        } as CSSProperties & Record<string, string>
                      }
                    />
                  );
                })
              : null}
            {hotspots.map(({ node, targetId, rect }) => {
              const target = s.doc.nodes[targetId];
              const ok = Boolean(target?.type === 'frame');
              const link = node.prototype;
              const trigger = link?.trigger ?? 'click';
              const fire = () => {
                if (link && ok) navigate(link);
              };
              return (
                <button
                  key={node.id}
                  type="button"
                  className="proto-hotspot"
                  title={ok ? `跳转到 ${target.name}` : '目标画板已失效'}
                  aria-label={ok ? `跳转到 ${target.name}` : '目标画板已失效'}
                  disabled={!ok}
                  onClick={() => {
                    if (trigger === 'click') fire();
                  }}
                  onPointerEnter={() => {
                    if (trigger === 'hover') fire();
                  }}
                  onPointerDown={() => {
                    if (trigger === 'press') fire();
                  }}
                  style={{
                    left: `${(rect.x / frame.w) * 100}%`,
                    top: `${(rect.y / frame.h) * 100}%`,
                    width: `${(rect.w / frame.w) * 100}%`,
                    height: `${(rect.h / frame.h) * 100}%`,
                  }}
                />
              );
            })}
          </div>
        </div>
        <div className="proto-hint">点击 / 悬停 / 按下热区触发 · 支持溶解、滑动与智能动画 · Esc 退出</div>
      </div>
    </div>
  );
}

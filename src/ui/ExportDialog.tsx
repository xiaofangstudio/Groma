import { useEffect, useMemo, useRef, useState } from 'react';
import { useEditor } from '../state/editor';
import { exportFile, exportZip, type ExportFormat } from '../io/project';
import { preloadDocImages } from '../io/images';
import { renderFrameJpg, renderFramePng, renderFrameWebp, renderNodeJpg, renderNodePng, renderNodeWebp, renderSliceJpg, renderSlicePng, renderSliceWebp } from '../render/draw';
import { renderFrameSvg, renderNodeSvg, renderSliceSvg } from '../render/svg';
import { renderFrameHtml, renderNodeHtml } from '../render/html';
import { renderNodePdf } from '../render/pdf';
import { applyNameTemplate, uniqueName } from '../io/exportName';
import {
  deviceFrames,
  framePreviewSvg,
  pickRecommendedFrame,
  type DeviceFrameId,
} from '../io/deviceFrame';
import { renderFramedImage } from '../io/deviceFrameRaster';
import type { GromaDoc, Page, SceneNode } from '../core/types';
import { FloatingWindow } from './FloatingWindow';
import { ScrubNumber } from './ScrubNumber';

function pickTarget(doc: GromaDoc, page: Page, selectedId: string | null): SceneNode | null {
  if (selectedId) {
    const node = doc.nodes[selectedId];
    if (node && node.type !== 'page') return node;
  }
  const root = doc.nodes[page.rootId];
  if (!root) return null;
  for (const id of root.children) {
    const node = doc.nodes[id];
    if (node && (node.type === 'frame' || node.type === 'section')) return node;
  }
  return null;
}

function nestedSlices(doc: GromaDoc, parentId: string, out: SceneNode[]): void {
  const parent = doc.nodes[parentId];
  if (!parent) return;
  for (const childId of parent.children) {
    const child = doc.nodes[childId];
    if (!child) continue;
    if (child.type === 'slice') out.push(child);
    else if (child.children.length > 0) nestedSlices(doc, child.id, out);
  }
}

function topLevelTargets(doc: GromaDoc, page: Page): SceneNode[] {
  const root = doc.nodes[page.rootId];
  if (!root) return [];
  const list = root.children
    .map((id) => doc.nodes[id])
    .filter((node): node is SceneNode =>
      Boolean(node && (node.type === 'frame' || node.type === 'section' || node.type === 'slice')),
    );
  const seen = new Set(list.map((node) => node.id));
  const slices: SceneNode[] = [];
  for (const node of list) {
    if (node.type === 'slice') continue;
    const found: SceneNode[] = [];
    nestedSlices(doc, node.id, found);
    for (const slice of found) {
      if (!seen.has(slice.id)) {
        seen.add(slice.id);
        slices.push(slice);
      }
    }
  }
  return [...list, ...slices];
}

function documentTargets(doc: GromaDoc): Array<{ node: SceneNode; pageName: string }> {
  return doc.pages.flatMap((page) =>
    topLevelTargets(doc, page).map((node) => ({ node, pageName: page.name })),
  );
}

function parentDir(path: string): string {
  const index = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  return index >= 0 ? path.slice(0, index) : path;
}

function esc(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function deviceLabel(id: DeviceFrameId): string {
  return deviceFrames().find((spec) => spec.id === id)?.label ?? '';
}

/** 打包 ZIP 时附带的预览页：图片按原始比例铺开，其余格式只列文件名。 */
function buildPreviewHtml(
  files: { name: string; extension: string }[],
  title: string,
): string {
  const cards = files
    .map((file) => {
      const label = `${esc(file.name)}.${esc(file.extension)}`;
      if (['png', 'jpg', 'svg'].includes(file.extension)) {
        return `<figure class="card"><img src="${encodeURIComponent(`${file.name}.${file.extension}`)}" alt="${label}" /><figcaption>${label}</figcaption></figure>`;
      }
      return `<figure class="card is-file"><div class="glyph">${esc(file.extension.toUpperCase())}</div><figcaption>${label}</figcaption></figure>`;
    })
    .join('\n');
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>${esc(title)} · 导出预览</title>
<style>
  :root { color-scheme: light; }
  body { margin: 0; padding: 32px; background: #F7F5EE; color: #221C00; font: 14px/1.5 "Segoe UI", "Noto Sans SC", sans-serif; }
  h1 { margin: 0 0 4px; font-size: 20px; }
  p.meta { margin: 0 0 24px; color: #6E6655; }
  main { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 18px; }
  .card { margin: 0; background: #fff; border: 1px solid #E6E1D3; border-radius: 10px; overflow: hidden; box-shadow: 0 2px 8px rgba(34,28,0,.06); }
  .card img { display: block; width: 100%; height: 180px; object-fit: contain; background: #FBF9F4; }
  .card.is-file .glyph { height: 180px; display: grid; place-items: center; font-weight: 600; color: #F2B705; letter-spacing: 2px; }
  figcaption { padding: 8px 10px; font-size: 12px; color: #6E6655; border-top: 1px solid #F1EDE2; word-break: break-all; }
</style>
</head>
<body>
<h1>${esc(title)}</h1>
<p class="meta">Groma 导出 · ${files.length} 个文件</p>
<main>
${cards}
</main>
</body>
</html>`;
}

interface Props {
  onClose: () => void;
  onDone: (title: string, detail: string) => void;
}

const EXPORT_PREFS_KEY = 'groma.export.prefs.v1';

interface ExportPrefs {
  format?: ExportFormat;
  scope?: 'single' | 'page' | 'document';
  scale?: number;
  transparent?: boolean;
  quality?: number;
  device?: DeviceFrameId;
  naming?: string;
}

function readExportPrefs(): ExportPrefs {
  try {
    const raw = localStorage.getItem(EXPORT_PREFS_KEY);
    if (!raw) return {};
    const value = JSON.parse(raw) as ExportPrefs;
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

export function ExportDialog({ onClose, onDone }: Props) {
  const s = useEditor();
  const page = s.doc.pages.find((p) => p.id === s.pageId) ?? s.doc.pages[0];
  const frame = useMemo(() => pickTarget(s.doc, page, s.selectedId), [s.doc, page, s.selectedId]);
  const allTargets = useMemo(() => topLevelTargets(s.doc, page), [s.doc, page]);
  const everyTarget = useMemo(() => documentTargets(s.doc), [s.doc]);
  const prefs = useMemo(readExportPrefs, []);
  const [format, setFormat] = useState<ExportFormat>(prefs.format ?? 'png');
  const [scope, setScope] = useState<'single' | 'page' | 'document'>(prefs.scope ?? 'single');
  const [scale, setScale] = useState(prefs.scale ?? 2);
  const [transparent, setTransparent] = useState(prefs.transparent ?? false);
  const [quality, setQuality] = useState(prefs.quality ?? 82);
  const [zip, setZip] = useState(false);
  const [device, setDevice] = useState<DeviceFrameId>(prefs.device ?? 'none');
  const [naming, setNaming] = useState(prefs.naming ?? '');
  const [busy, setBusy] = useState(false);
  const cancelRef = useRef(false);
  const [progress, setProgress] = useState<{ done: number; total: number; name: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [estimate, setEstimate] = useState('');
  const [queue, setQueue] = useState<Array<{ name: string; ok: boolean; path?: string; error?: string }> | null>(null);
  const failedEntries = useRef<Array<{ name: string; extension: ExportFormat; payload: string }>>([]);
  const running = useRef(false);

  useEffect(() => {
    try {
      localStorage.setItem(EXPORT_PREFS_KEY, JSON.stringify({ format, scope, scale, transparent, quality, device, naming }));
    } catch {
      /* 存不下就按默认值走 */
    }
  }, [format, scope, scale, transparent, quality, device, naming]);

  useEffect(() => {
    if (format === 'jpg' || format === 'pdf') setTransparent(false);
    if (format === 'svg' || format === 'pdf') setDevice('none');
  }, [format]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const selectedTargets: Array<{ node: SceneNode; pageName: string }> =
    scope === 'document'
      ? everyTarget
      : scope === 'page'
        ? allTargets.map((node) => ({ node, pageName: page.name }))
        : frame
          ? [{ node: frame, pageName: page.name }]
          : [];
  const targets = selectedTargets.filter(({ node }) => format !== 'html' || node.type !== 'slice');
  const canZip = targets.length > 1;
  useEffect(() => {
    if (!canZip) setZip(false);
  }, [canZip]);
  const single = targets.length === 1 ? targets[0].node : null;
  const targetLabel = scope === 'document'
    ? `全部页面 ${targets.length} 个画板/区块/切片`
    : scope === 'page'
      ? `本页 ${targets.length} 个画板/区块/切片`
      : '当前画板/区块/切片';
  const formatNote =
    format === 'png'
      ? '无损位图，支持透明背景'
      : format === 'jpg'
        ? '体积更小，自动填白底'
        : format === 'webp'
          ? '有损但保留透明，体积通常比 PNG 小一半以上'
        : format === 'pdf'
          ? '单页 PDF，按设计尺寸嵌入高清页面'
          : format === 'html'
            ? '可独立打开的网页，文字可选、可套设备边框'
            : '矢量输出，固定 1×';
  const outputScale = format === 'svg' || format === 'html' || format === 'pdf' ? 1 : scale;
  const frameCapable =
    (format === 'html' || format === 'png' || format === 'jpg' || format === 'webp') &&
    (single === null || single.type === 'frame' || single.type === 'section');
  const recommended = single ? pickRecommendedFrame(single.w, single.h) : 'none';
  const frameLabel = device === 'none' ? '' : deviceFrames().find((spec) => spec.id === device)?.label ?? '';
  const frameSuffix = frameLabel ? ` · ${frameLabel}边框` : '';
  const qualitySuffix = format === 'jpg' || format === 'webp' ? ` · 质量 ${quality}%` : '';
  const outputSummary =
    targets.length > 1
      ? `${format.toUpperCase()} · ${outputScale}× · ${targets.length} 个文件${frameSuffix}${qualitySuffix}`
      : single
        ? `${format.toUpperCase()} · ${outputScale}× · ${Math.round(single.w * outputScale)} × ${Math.round(single.h * outputScale)}${frameSuffix}${qualitySuffix}`
        : '当前没有可导出的画板、区块或切片';

  // 导出体积预估：只对单个位图目标离屏渲一次，换算成文件大小，避免用户导出后才发现太大。
  useEffect(() => {
    if (!single || format === 'svg' || format === 'html' || format === 'pdf') {
      setEstimate('');
      return;
    }
    let alive = true;
    setEstimate('估算中…');
    const timer = setTimeout(async () => {
      try {
        await preloadDocImages(s.doc);
        const frameLike = single.type === 'frame' || single.type === 'section';
        const q = quality / 100;
        const rendered = format === 'jpg'
          ? frameLike
            ? renderFrameJpg(s.doc, single.id, scale, false, q)
            : renderNodeJpg(s.doc, single.id, scale, q)
          : format === 'webp'
            ? frameLike
              ? renderFrameWebp(s.doc, single.id, scale, transparent, q)
              : renderNodeWebp(s.doc, single.id, scale, transparent, q)
            : frameLike
              ? renderFramePng(s.doc, single.id, scale, transparent)
              : renderNodePng(s.doc, single.id, scale, transparent);
        if (!alive) return;
        if (!rendered) {
          setEstimate('');
          return;
        }
        const base64 = rendered.dataUrl.split(',')[1] ?? '';
        const bytes = Math.round((base64.length * 3) / 4);
        setEstimate(bytes >= 1048576 ? `≈ ${(bytes / 1048576).toFixed(1)} MB` : `≈ ${Math.max(1, Math.round(bytes / 1024))} KB`);
      } catch {
        if (alive) setEstimate('');
      }
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [single?.id, single?.type, format, scale, quality, transparent, s.doc]);

  async function run() {
    if (running.current) return;
    if (targets.length === 0) {
      setError(scope === 'document' ? '全部页面里还没有可导出的画板、区块或切片。' : '当前页面没有画板、区块或切片，先画一个画板再导出。');
      return;
    }
    if (!s.projectId) {
      setError('工程尚未落盘，无法导出。');
      return;
    }
    running.current = true;
    cancelRef.current = false;
    setBusy(true);
    setProgress({ done: 0, total: targets.length, name: '' });
    setError(null);
    setQueue(null);
    failedEntries.current = [];
    try {
      await preloadDocImages(s.doc);
      const entries: { name: string; extension: ExportFormat; payload: string }[] = [];
      for (let index = 0; index < targets.length; index += 1) {
        if (cancelRef.current) throw new Error('已取消导出');
        const targetItem = targets[index];
        setProgress({ done: index, total: targets.length, name: targetItem.node.name });
        const target = targetItem.node;
        const prefix = scope === 'document' ? `${targetItem.pageName}-` : '';
        const sliced = target.type === 'slice';
        const frameLike = target.type === 'frame' || target.type === 'section';
        const rasterFormat = format === 'jpg' ? 'jpg' : format === 'webp' ? 'webp' : 'png';
        if (format === 'html') {
          const rendered = frameLike
            ? renderFrameHtml(s.doc, target.id, transparent, device)
            : renderNodeHtml(s.doc, target.id, transparent);
          if (!rendered) throw new Error(`${target.name} 渲染失败`);
          const framed = device !== 'none' && frameLike ? `-${deviceLabel(device)}边框` : '';
          entries.push({ name: `${prefix}${target.name}${framed}`, extension: 'html', payload: rendered.html });
        } else if (format === 'pdf') {
          const rendered = await renderNodePdf(s.doc, target.id, 2);
          if (!rendered) throw new Error(`${target.name} 渲染失败`);
          entries.push({ name: `${prefix}${target.name}`, extension: 'pdf', payload: rendered.dataUrl });
        } else if (format === 'svg') {
          const rendered = sliced
            ? renderSliceSvg(s.doc, target.id, transparent, 1)
            : frameLike
              ? renderFrameSvg(s.doc, target.id, transparent, 1)
              : renderNodeSvg(s.doc, target.id, transparent, 1);
          if (!rendered) throw new Error(`${target.name} 渲染失败`);
          entries.push({ name: `${prefix}${target.name}`, extension: 'svg', payload: rendered.svg });
        } else if (device !== 'none' && frameLike) {
          const framed = await renderFramedImage(s.doc, target.id, device, scale, rasterFormat, quality / 100);
          if (!framed) throw new Error(`${target.name} 渲染失败`);
          entries.push({
            name: `${prefix}${target.name}-${deviceLabel(device)}边框@${scale}x`,
            extension: rasterFormat,
            payload: framed.dataUrl,
          });
        } else {
          const rendered = sliced
            ? format === 'jpg'
              ? renderSliceJpg(s.doc, target.id, scale, false, quality / 100)
              : format === 'webp'
                ? renderSliceWebp(s.doc, target.id, scale, transparent, quality / 100)
                : renderSlicePng(s.doc, target.id, scale, transparent)
            : frameLike
              ? format === 'jpg'
                ? renderFrameJpg(s.doc, target.id, scale, false, quality / 100)
                : format === 'webp'
                  ? renderFrameWebp(s.doc, target.id, scale, transparent, quality / 100)
                  : renderFramePng(s.doc, target.id, scale, transparent)
              : format === 'jpg'
                ? renderNodeJpg(s.doc, target.id, scale, quality / 100)
                : format === 'webp'
                  ? renderNodeWebp(s.doc, target.id, scale, transparent, quality / 100)
                  : renderNodePng(s.doc, target.id, scale, transparent);
          if (!rendered) throw new Error(`${target.name} 渲染失败`);
          const suffix = format === 'jpg' ? '' : format === 'webp' ? (transparent ? '-透明' : '') : transparent ? '-透明' : '';
          entries.push({
            name: `${prefix}${target.name}@${scale}x${suffix}`,
            extension: rasterFormat,
            payload: rendered.dataUrl,
          });
        }
      }
      const usedNames = new Set<string>();
      for (let index = 0; index < entries.length; index += 1) {
        if (naming.trim()) {
          const target = targets[index];
          if (target) {
            entries[index].name = applyNameTemplate(naming, {
              name: target.node.name,
              page: target.pageName,
              scale: outputScale,
              format: entries[index].extension,
              index: index + 1,
            });
          }
        }
        entries[index].name = uniqueName(entries[index].name, usedNames);
      }
      if (zip && entries.length > 1) {
        const title = scope === 'document' ? '全部页面' : page.name;
        const preview = buildPreviewHtml(entries, title);
        entries.push({ name: '预览', extension: 'html', payload: preview });
        const path = await exportZip(
          s.projectId,
          `${title}-${format}-${outputScale}x-${entries.length - 1}个`,
          entries,
        );
        onDone(`已打包 ${entries.length - 1} 个文件`, path);
        return;
      }
      const paths: string[] = [];
      const failed: typeof entries = [];
      const results: Array<{ name: string; ok: boolean; path?: string; error?: string }> = [];
      for (const entry of entries) {
        try {
          const path = await exportFile(s.projectId, entry.name, entry.extension, entry.payload);
          paths.push(path);
          results.push({ name: `${entry.name}.${entry.extension}`, ok: true, path });
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          failed.push(entry);
          results.push({ name: `${entry.name}.${entry.extension}`, ok: false, error: message });
        }
      }
      setQueue(results);
      if (failed.length > 0) {
        failedEntries.current = failed;
        setError(`${failed.length} 个文件写入失败，可在下方队列里重试。`);
        setProgress(null);
        setBusy(false);
        running.current = false;
        return;
      }
      if (paths.length === 1) {
        onDone(`${format.toUpperCase()} 已导出`, paths[0]);
      } else {
        onDone(`已导出 ${paths.length} 个文件`, parentDir(paths[paths.length - 1]));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setProgress(null);
      setBusy(false);
      running.current = false;
    }
  }

  /** 只重写失败项，成功文件不重复导出。 */
  const retryFailed = async () => {
    if (running.current || failedEntries.current.length === 0 || !s.projectId) return;
    running.current = true;
    setBusy(true);
    setError(null);
    const pending = [...failedEntries.current];
    const remaining: typeof pending = [];
    const successes = new Map<string, string>();
    for (const entry of pending) {
      try {
        const path = await exportFile(s.projectId, entry.name, entry.extension, entry.payload);
        successes.set(`${entry.name}.${entry.extension}`, path);
      } catch (e) {
        remaining.push(entry);
        successes.set(`${entry.name}.${entry.extension}`, '');
      }
    }
    failedEntries.current = remaining;
    setQueue((prev) =>
      (prev ?? []).map((item) => {
        if (!successes.has(item.name)) return item;
        const path = successes.get(item.name) ?? '';
        return path ? { ...item, ok: true, path, error: undefined } : item;
      }),
    );
    if (remaining.length === 0) {
      const last = [...successes.values()].filter(Boolean).pop();
      onDone(`已重试并导出 ${pending.length} 个文件`, last ? parentDir(last) : '');
    } else {
      setError(`仍有 ${remaining.length} 个文件写入失败，检查磁盘空间或同名文件占用后再试。`);
    }
    setBusy(false);
    running.current = false;
  };

  const resetPrefs = () => {
    if (busy) return;
    setFormat('png');
    setScope('single');
    setScale(2);
    setTransparent(false);
    setQuality(82);
    setZip(false);
    setDevice('none');
    setNaming('');
  };

  return (
    <FloatingWindow
      storageKey="groma.window.export"
      title="导出"
      subtitle={
        single
          ? `${single.type === 'section' ? '区块' : single.type === 'slice' ? '切片' : single.type === 'frame' ? '画板' : '图层'} · ${single.name}`
          : targetLabel
      }
      onClose={() => {
        if (!busy) onClose();
      }}
      defaultSize={{ w: 460, h: 700 }}
      minSize={{ w: 400, h: 660 }}
      cascade={0}
    >
      <div className="modal-card export-card" aria-label="导出画板">

        <div className="export-body">
          <div className="export-section">
            <div className="export-label">格式</div>
            <div className="export-seg" role="group" aria-label="导出格式">
              {(['png', 'jpg', 'webp', 'svg', 'html', 'pdf'] as const).map((f) => (
                <button
                  key={f}
                  className={`export-seg-btn${format === f ? ' is-on' : ''}`}
                  aria-pressed={format === f}
                  onClick={() => setFormat(f)}
                  disabled={busy}
                >
                  {f.toUpperCase()}
                </button>
              ))}
            </div>
            <div className="export-note">{formatNote}</div>
          </div>

          {frameCapable && (
            <div className="export-section">
              <div className="export-label export-label-row">
                <span>设备边框</span>
                {recommended !== 'none' && device !== recommended && (
                  <button
                    className="export-label-action"
                    onClick={() => setDevice(recommended)}
                    disabled={busy}
                    type="button"
                  >
                    用推荐的{deviceLabel(recommended)}
                  </button>
                )}
              </div>
              <div className="export-frames" role="group" aria-label="设备边框">
                <button
                  type="button"
                  className={`export-frame${device === 'none' ? ' is-on' : ''}`}
                  aria-pressed={device === 'none'}
                  onClick={() => setDevice('none')}
                  disabled={busy}
                >
                  <span className="export-frame-blank" aria-hidden="true" />
                  <span className="export-frame-name">无边框</span>
                </button>
                {deviceFrames().map((spec) => (
                  <button
                    key={spec.id}
                    type="button"
                    className={`export-frame${device === spec.id ? ' is-on' : ''}`}
                    aria-pressed={device === spec.id}
                    title={spec.hint}
                    onClick={() => setDevice(spec.id)}
                    disabled={busy}
                  >
                    <span
                      className="export-frame-art-wrap"
                      dangerouslySetInnerHTML={{
                        __html: framePreviewSvg(
                          spec.id,
                          Math.max(12, Math.round((46 * spec.viewBox.w) / spec.viewBox.h)),
                        ),
                      }}
                    />
                    <span className="export-frame-name">{spec.label}</span>
                    {recommended === spec.id && <span className="export-frame-badge">推荐</span>}
                  </button>
                ))}
              </div>
              <div className="export-note">
                矢量边框，屏幕透明；{format === 'html' ? '可切全屏' : '按屏幕洞裁切'}
              </div>
            </div>
          )}

          {(allTargets.length > 1 || everyTarget.length > allTargets.length) && (
            <div className="export-section">
              <div className="export-label">范围</div>
              <div className="export-seg export-seg-scope" role="group" aria-label="导出范围">
                <button
                  className={`export-seg-btn${scope === 'single' ? ' is-on' : ''}`}
                  aria-pressed={scope === 'single'}
                  onClick={() => setScope('single')}
                  disabled={busy}
                >
                  当前选中
                </button>
                <button
                  className={`export-seg-btn${scope === 'page' ? ' is-on' : ''}`}
                  aria-pressed={scope === 'page'}
                  onClick={() => setScope('page')}
                  disabled={busy}
                >
                  本页全部 · {allTargets.length}
                </button>
                <button
                  className={`export-seg-btn${scope === 'document' ? ' is-on' : ''}`}
                  aria-pressed={scope === 'document'}
                  onClick={() => setScope('document')}
                  disabled={busy}
                  title="导出所有页面的画板、区块与切片"
                >
                  全部页面 · {everyTarget.length}
                </button>
              </div>
            </div>
          )}

          <div className="export-section">
            <div className="export-label export-label-row">
              <span>文件名</span>
              {naming && (
                <button className="export-label-action" type="button" onClick={() => setNaming('')} disabled={busy}>
                  恢复自动
                </button>
              )}
            </div>
            <input
              className="export-name-input"
              aria-label="导出文件名模板"
              value={naming}
              placeholder={single ? `${single.name}@${outputScale}x` : '默认按图层名命名'}
              onChange={(e) => setNaming(e.target.value)}
              disabled={busy}
              spellCheck={false}
            />
            <div className="export-note">可用 {'{name} {page} {scale} {format} {index}'}；留空按图层名自动命名，重名自动加 -2。</div>
          </div>

          {format !== 'svg' && format !== 'html' && format !== 'pdf' && (
            <div className="export-section">
              <div className="export-label">倍数</div>
              <div className="export-scale-row">
                <div className="export-seg export-seg-scale" role="group" aria-label="导出倍数">
                  {[0.5, 1, 1.5, 2, 3, 4].map((n) => (
                    <button
                      key={n}
                      className={`export-seg-btn${scale === n ? ' is-on' : ''}`}
                      aria-pressed={scale === n}
                      onClick={() => setScale(n)}
                      disabled={busy}
                    >
                      {n}×
                    </button>
                  ))}
                </div>
                <span className="export-output-size">
                  {single ? `${Math.round(single.w * scale)} × ${Math.round(single.h * scale)}` : '逐块输出'}
                  {estimate && <em className="export-estimate"> · {estimate}</em>}
                </span>
              </div>
            </div>
          )}

          {(format === 'jpg' || format === 'webp') && (
            <div className="export-section">
              <div className="export-label export-label-row">
                <span>{format === 'webp' ? 'WebP' : 'JPG'} 质量</span>
                <ScrubNumber
                  className="export-quality-scrub"
                  ariaLabel={`${format === 'webp' ? 'WebP' : 'JPG'} 导出质量`}
                  value={quality}
                  min={40}
                  max={100}
                  step={1}
                  unit="%"
                  disabled={busy}
                  onChange={setQuality}
                />
              </div>
              <div className="export-note">
                {format === 'webp'
                  ? '40% 体积最小，82% 适合网页；WebP 保留透明通道'
                  : '40% 体积最小，82% 适合网页，100% 压缩痕迹最少'}
              </div>
            </div>
          )}

          <label className={`export-toggle${format === 'jpg' || format === 'pdf' ? ' is-disabled' : ''}`}>
            <span className="export-toggle-copy">
              <strong>透明背景</strong>
              <em>{format === 'jpg' ? 'JPG 不支持透明，自动填白' : format === 'pdf' ? 'PDF 页面固定白底' : '保留画板上的透明区域'}</em>
            </span>
            <span className="export-toggle-control">
              <input
                type="checkbox"
                checked={transparent}
                onChange={(e) => setTransparent(e.target.checked)}
                disabled={busy || format === 'jpg' || format === 'pdf'}
              />
              <span className="export-switch" aria-hidden="true" />
            </span>
          </label>

          {canZip && (
            <label className="export-toggle">
              <span className="export-toggle-copy">
                <strong>打包为 ZIP</strong>
                <em>含 预览.html</em>
              </span>
              <span className="export-toggle-control">
                <input
                  type="checkbox"
                  checked={zip}
                  onChange={(e) => setZip(e.target.checked)}
                  disabled={busy}
                />
                <span className="export-switch" aria-hidden="true" />
              </span>
            </label>
          )}

          <div className="export-summary">
            <span>
              {outputSummary}
            </span>
            <button type="button" className="export-reset" onClick={resetPrefs} disabled={busy}>
              恢复默认
            </button>
          </div>
          {busy && progress && (
            <div className="export-progress" role="status" aria-live="polite">
              <div className="export-progress-track">
                <div
                  className="export-progress-fill"
                  style={{ width: `${progress.total ? Math.round((progress.done / progress.total) * 100) : 0}%` }}
                />
              </div>
              <span className="export-progress-label">
                {progress.done}/{progress.total}
                {progress.name ? ` · ${progress.name}` : ' · 准备中'}
              </span>
              <button type="button" className="export-reset" onClick={() => (cancelRef.current = true)}>
                取消
              </button>
            </div>
          )}
          {queue && queue.length > 0 && !busy && (
            <div className="export-queue" aria-label="导出队列">
              <div className="export-queue-head">
                <strong>导出队列</strong>
                <span>
                  {queue.filter((item) => item.ok).length} 成功 · {queue.filter((item) => !item.ok).length} 失败
                </span>
              </div>
              <div className="export-queue-list">
                {queue.map((item) => (
                  <div key={item.name} className={`export-queue-row${item.ok ? '' : ' is-failed'}`}>
                    <span className="export-queue-name" title={item.path ?? item.error}>
                      {item.name}
                    </span>
                    <span className="export-queue-state">{item.ok ? '已写入' : '写入失败'}</span>
                  </div>
                ))}
              </div>
              {failedEntries.current.length > 0 && (
                <button type="button" className="wide-action" onClick={() => void retryFailed()}>
                  重试 {failedEntries.current.length} 个失败项
                </button>
              )}
            </div>
          )}
          {error && <div className="export-error">{error}</div>}
        </div>

        <div className="modal-actions export-actions">
          <button className="btn btn-primary" onClick={() => void run()} disabled={busy || targets.length === 0} autoFocus>
            {busy ? '导出中…' : zip && canZip ? `打包 ${targets.length} 个` : targets.length > 1 ? `导出 ${targets.length} 个` : '导出'}
          </button>
        </div>
      </div>
    </FloatingWindow>
  );
}

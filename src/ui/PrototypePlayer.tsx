import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { absoluteRect } from '../core/geometry';
import { prototypeHotspots, prototypeScrollExtent, prototypeScrollLayers, smartAnimatePairs, stickyTopInParent } from '../core/prototype';
import { overlayBackdrop, overlayRect } from '../core/overlay';
import { applyVariableMode, applyVariableValue } from '../core/variables';
import { prototypeBranch } from '../core/prototypeCondition';
import {
  deviceScaleBox,
  findPresentationDevice,
  nextScaleMode,
  presentationDevices,
  presentationFlows,
  presentationOrder,
  scaleBox,
  scaleModeLabels,
} from '../core/presentation';
import type { DeviceScaleMode, PresentationScaleMode } from '../core/presentation';
import type { PrototypeLink, SceneNode } from '../core/types';
import type { GromaDoc } from '../core/types';
import { applyCommand } from '../core/commands';
import { preloadDocImages } from '../io/images';
import { renderFramePng, renderOverlayPng, renderScrollFramePng } from '../render/draw';
import { editor, useEditor } from '../state/editor';
import {
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconDeviceFrame,
  IconExpand,
  IconExternal,
  IconPlay,
  IconRefresh,
  IconSidebar,
  IconSliders,
} from './icons';

type Motion = {
  kind: 'instant' | 'dissolve' | 'slide' | 'smart';
  direction: 'left' | 'right' | 'up' | 'down';
  duration: number;
  easing?: [number, number, number, number];
  key: number;
  fromImage?: string;
  pairs?: ReturnType<typeof smartAnimatePairs>;
};

type Overlay = {
  node: SceneNode;
  rect: { x: number; y: number; w: number; h: number };
  parentTop: number;
  parentBottom: number;
  image: string;
};

type Menu = 'none' | 'options' | 'advanced' | 'device' | 'more';

function frameScale(frame: SceneNode): number {
  return Math.min(2, Math.max(0.5, 1600 / Math.max(frame.w, frame.h)));
}

function percent(value: number, total: number): string {
  return total > 0 ? `${(value / total) * 100}%` : '0%';
}

function backgroundPosition(offset: number, free: number): string {
  return free > 0 ? `${(offset / free) * 100}%` : '0%';
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** 默认缩放：16:9 填满，宽于 1024 用实际尺寸，其余整幅装下（与 Figma 推荐规则一致）。 */
function defaultScaleMode(frame: SceneNode): PresentationScaleMode {
  // 演示第一眼必须完整看到画板：16:9 铺满屏幕，其余一律按窗口等比适配
  if (Math.abs(frame.w / Math.max(1, frame.h) - 16 / 9) < 0.02) return 'fill-screen';
  return 'fit-width-height';
}

/** 最近的、声明了 Fixed/Sticky 的祖先（含自身），用于把热区放到底图之外。 */
function scrollAnchor(doc: Record<string, SceneNode>, node: SceneNode, frameId: string): SceneNode | null {
  let current: SceneNode | undefined = node;
  while (current && current.id !== frameId) {
    if (current.scrollPosition === 'fixed' || current.scrollPosition === 'sticky') return current;
    current = current.parentId ? doc[current.parentId] : undefined;
  }
  return null;
}

export function PrototypePlayer() {
  const s = useEditor();
  /** 互动组件在演示里切过的变体：实例 id → 当前变体 id，离开演示即丢弃。 */
  const [variantDoc, setVariantDoc] = useState<GromaDoc | null>(null);
  const [lastSwap, setLastSwap] = useState<string>('');
  const variantSeq = useRef(0);
  const doc = variantDoc ?? s.doc;
  const inline = s.prototypeMode === 'inline';
  const page = doc.pages.find((item) => item.id === s.pageId) ?? doc.pages[0];
  const startId = s.prototypeStartId;
  const startNode = startId ? doc.nodes[startId] : null;
  const [currentId, setCurrentId] = useState(startId);
  const [history, setHistory] = useState<string[]>([]);
  /** 浮层栈：元素是浮层画板 id，后者盖在前者之上。 */
  const [overlayStack, setOverlayStack] = useState<string[]>([]);
  const [tick, setTick] = useState(0);
  const [motion, setMotion] = useState<Motion | null>(null);
  const [scroll, setScroll] = useState({ x: 0, y: 0 });
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const scrollMemory = useRef(new Map<string, { x: number; y: number }>());
  const pendingScroll = useRef<{ x: number; y: number } | null>(null);
  const dragStart = useRef(new Map<string, { x: number; y: number }>());
  const loopTimer = useRef(0);

  // 演示视图的可见选项，逐项对应 Figma 演示视图与内联预览。
  const [scaleMode, setScaleMode] = useState<PresentationScaleMode>(() =>
    startNode && startNode.type === 'frame' ? defaultScaleMode(startNode) : 'fit-width-height',
  );
  const [deviceId, setDeviceId] = useState('none');
  const [deviceScale, setDeviceScale] = useState<DeviceScaleMode>('fit');
  const [showDeviceFrame, setShowDeviceFrame] = useState(true);
  const [shortcuts, setShortcuts] = useState(true);
  const [showHints, setShowHints] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [hideUI, setHideUI] = useState(false);
  const [sidebar, setSidebar] = useState(!inline);
  const [menu, setMenu] = useState<Menu>('none');
  const [hintTick, setHintTick] = useState(0);
  const [fullscreen, setFullscreen] = useState(Boolean(document.fullscreenElement));
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordStreamRef = useRef<MediaStream | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const [follow, setFollow] = useState(false);
  const [view, setView] = useState({ w: 1280, h: 800 });
  const [inlineSize, setInlineSize] = useState({ w: 460, h: 520 });
  const viewRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    pendingScroll.current = null;
    setCurrentId(startId);
    setHistory([]);
    setOverlayStack([]);
  }, [startId]);

  // 工程被编辑或换了工程就丢掉演示期间的变体状态，避免旧变体串到新画面。
  useEffect(() => {
    setVariantDoc(null);
    setLastSwap('');
  }, [s.doc]);

  useEffect(() => {
    let alive = true;
    void preloadDocImages(doc).then(() => {
      if (alive) setTick((value) => value + 1);
    });
    return () => {
      alive = false;
    };
  }, [doc]);

  useEffect(() => {
    const element = viewRef.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) setView({ w: rect.width, h: rect.height });
    });
    observer.observe(element);
    setView({ w: element.clientWidth, h: element.clientHeight });
    return () => observer.disconnect();
  }, [inline, hideUI]);

  useEffect(() => {
    const onFullscreen = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFullscreen);
    return () => document.removeEventListener('fullscreenchange', onFullscreen);
  }, []);

  useEffect(() => {
    if (!hintTick) return;
    const timer = window.setTimeout(() => setHintTick(0), 900);
    return () => window.clearTimeout(timer);
  }, [hintTick]);

  const frame = currentId ? doc.nodes[currentId] : null;
  const frameId = frame?.id ?? '';
  const overflow = frame?.type === 'frame' ? frame.scrollOverflow ?? 'none' : 'none';
  const extent = useMemo(() => {
    if (!frame || frame.type !== 'frame') return { w: 0, h: 0 };
    return prototypeScrollExtent(doc, frame.id);
  }, [frame, doc, tick]);
  const scrollLayers = useMemo(
    () => (frame && frame.type === 'frame' ? prototypeScrollLayers(doc, frame.id) : []),
    [frame, doc],
  );
  const hiddenIds = useMemo(() => new Set(scrollLayers.map((item) => item.node.id)), [scrollLayers]);
  const image = useMemo(() => {
    if (!frame || frame.type !== 'frame') return null;
    if (overflow === 'none') return renderFramePng(doc, frame.id, frameScale(frame), false, hiddenIds);
    return renderScrollFramePng(doc, frame.id, frameScale(frame), extent.w, extent.h, hiddenIds);
  }, [frame, doc, tick, overflow, extent.w, extent.h, hiddenIds]);
  const plainImage = useMemo(() => {
    if (!frame || frame.type !== 'frame') return null;
    return renderFramePng(doc, frame.id, frameScale(frame), false);
  }, [frame, doc, tick]);
  const overlays = useMemo<Overlay[]>(() => {
    if (!frame || frame.type !== 'frame') return [];
    const frameRect = absoluteRect(doc, frame.id);
    const list = scrollLayers
      .map(({ node, parentId }) => {
        const abs = absoluteRect(doc, node.id);
        const parentAbs = absoluteRect(doc, parentId);
        const rendered = renderOverlayPng(doc, node.id, frameScale(frame));
        return {
          node,
          rect: { x: abs.x - frameRect.x, y: abs.y - frameRect.y, w: abs.w, h: abs.h },
          parentTop: parentAbs.y - frameRect.y,
          parentBottom: parentAbs.y - frameRect.y + parentAbs.h,
          image: rendered?.dataUrl ?? '',
        };
      })
      .filter((overlay) => overlay.image);
    return [
      ...list.filter((item) => item.node.scrollPosition === 'sticky'),
      ...list.filter((item) => item.node.scrollPosition === 'fixed'),
    ];
  }, [frame, doc, tick, scrollLayers]);
  const hotspots = useMemo(() => (frame ? prototypeHotspots(doc, frame.id) : []), [frame, doc]);
  const flows = useMemo(() => (page ? presentationFlows(doc, page) : []), [doc, page]);
  const order = useMemo(() => (page ? presentationOrder(doc, page) : []), [doc, page]);

  useEffect(() => {
    const next = pendingScroll.current ?? { x: 0, y: 0 };
    pendingScroll.current = null;
    setScroll({ x: clamp(next.x, 0, maxX), y: clamp(next.y, 0, maxY) });
  }, [frameId]);

  const maxX = frame && frame.type === 'frame' && (overflow === 'horizontal' || overflow === 'both') ? Math.max(0, extent.w - frame.w) : 0;
  const maxY = frame && frame.type === 'frame' && (overflow === 'vertical' || overflow === 'both') ? Math.max(0, extent.h - frame.h) : 0;

  useEffect(() => {
    const element = scrollRef.current;
    if (!element || overflow === 'none') return;
    const onWheel = (event: WheelEvent) => {
      const dx = maxX > 0 ? event.deltaX : 0;
      const dy = maxY > 0 ? event.deltaY : 0;
      if (dx === 0 && dy === 0) return;
      event.preventDefault();
      event.stopPropagation();
      setScroll((value) => ({
        x: clamp(value.x + dx, 0, maxX),
        y: clamp(value.y + dy, 0, maxY),
      }));
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [overflow, maxX, maxY]);

  const jumpTo = (targetId: string, link?: PrototypeLink, allowSame = false) => {
    if (!frame) return;
    const target = doc.nodes[targetId];
    if (!target || target.type !== 'frame' || (target.id === frame.id && !allowSame)) return;
    scrollMemory.current.set(frame.id, scroll);
    pendingScroll.current = link?.preserveScroll ? scrollMemory.current.get(target.id) ?? scroll : { x: 0, y: 0 };
    const kind = link?.transition ?? 'instant';
    const fromRaster = kind === 'smart' ? plainImage : null;
    setMotion({
      kind,
      direction: link?.direction ?? 'left',
      duration: Math.max(0, Math.min(10000, link?.duration ?? 240)),
      easing: link?.easing,
      key: Date.now(),
      fromImage: fromRaster?.dataUrl,
      pairs: kind === 'smart' ? smartAnimatePairs(doc, frame.id, target.id) : undefined,
    });
    setHistory((items) => [...items, frame.id]);
    setOverlayStack([]);
    setCurrentId(target.id);
    if (inline && follow) editor.select(target.id);
  };

  /** 按连接上的动作执行：导航 / 打开浮层 / 交换浮层 / 关闭浮层 / 返回 / 切换变体。 */
  const runAction = (link: PrototypeLink, source?: SceneNode) => {
    const branch = prototypeBranch(doc, link);
    if (!branch.run) {
      const alternate = branch.elseTargetId ? doc.nodes[branch.elseTargetId] : null;
      if (alternate?.type === 'frame' && alternate.id !== frame?.id) jumpTo(alternate.id, link);
      return;
    }
    const target = doc.nodes[link.targetId];
    const action = link.action ?? 'navigate';
    if (action === 'change-variant') {
      if (!source) return;
      const targetVariant = target;
      const targetSet = targetVariant?.variantSetId;
      if (!targetSet) return;
      // 从触发它的图层往上找同一个变体集的实例；嵌套实例也能改到外层组件的变体。
      let cursor: SceneNode | null = source;
      let instance: SceneNode | null = null;
      while (cursor) {
        if (cursor.componentOf) {
          const master = doc.nodes[cursor.componentOf];
          if (master && master.variantSetId === targetSet) {
            instance = cursor;
            break;
          }
        }
        cursor = cursor.parentId ? doc.nodes[cursor.parentId] ?? null : null;
      }
      if (!instance) return;
      try {
        if (instance.componentOf === targetVariant.id) return;
        const next = applyCommand(doc, {
          type: 'switch-variant',
          id: instance.id,
          targetId: targetVariant.id,
          makeId: (type) => `pv-${type}-${++variantSeq.current}`,
        }).doc;
        setVariantDoc(next);
        setLastSwap(`${instance.id}:${targetVariant.id}`);
      } catch {
        // 变体切换失败保持当前画面，不打断演示
      }
      return;
    }
    if (action === 'set-variable') {
      const variableId = link.variableId;
      if (!variableId || link.variableValue === undefined) return;
      const next = applyVariableValue(doc, variableId, link.variableValue);
      if (!next) return;
      setVariantDoc(next);
      setTick((value) => value + 1);
      return;
    }
    if (action === 'set-variable-mode') {
      const collectionId = link.variableCollectionId;
      const modeId = link.variableModeId;
      if (!collectionId || !modeId) return;
      const next = applyVariableMode(doc, collectionId, modeId);
      if (!next) return;
      setVariantDoc(next);
      setTick((value) => value + 1);
      return;
    }
    if (action === 'close-overlay') {
      setOverlayStack([]);
      return;
    }
    if (action === 'open-overlay') {
      if (target?.type !== 'frame') return;
      setOverlayStack((items) => [...items, target.id]);
      return;
    }
    if (action === 'swap-overlay') {
      if (target?.type !== 'frame') return;
      setOverlayStack((items) => (items.length ? [...items.slice(0, -1), target.id] : [target.id]));
      return;
    }
    if (action === 'back') {
      setOverlayStack([]);
      const previous = history[history.length - 1];
      if (previous) jumpTo(previous);
      return;
    }
    if (action === 'scroll-to') {
      const stage = scrollRef.current;
      const targetNode = doc.nodes[link.targetId];
      if (!stage || !targetNode || !frame || frame.type !== 'frame') return;
      const targetRect = absoluteRect(doc, targetNode.id);
      const frameRect = absoluteRect(doc, frame.id);
      const scale = stage.clientWidth / Math.max(1, extent.w);
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      stage.scrollTo({
        left: Math.max(0, (targetRect.x - frameRect.x) * scale),
        top: Math.max(0, (targetRect.y - frameRect.y) * scale),
        behavior: reduce ? 'auto' : 'smooth',
      });
      return;
    }
    jumpTo(link.targetId, link);
  };

  // Page load 在画板首次进入后触发一次；切屏或关闭后卸载，不会重复排队。
  useEffect(() => {
    if (!frame) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      for (const { node } of hotspots) {
        const link = node.prototype;
        if (link?.trigger === 'page-load') runAction(link, node);
      }
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [frame?.id]);

  // After delay 是“进入画板/热点出现后等 N 毫秒”，卸载或切屏时清掉计时器。
  useEffect(() => {
    if (!frame) return;
    const timers: number[] = [];
    for (const { node } of hotspots) {
      const link = node.prototype;
      if (link?.trigger !== 'after-delay') continue;
      timers.push(window.setTimeout(() => runAction(link, node), Math.max(0, link.delayMs ?? 1000)));
    }
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [frame?.id, hotspots]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!frame) return;
      const pressed = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      for (const { node } of hotspots) {
        const link = node.prototype;
        if (link?.trigger !== 'key') continue;
        const raw = (link.keyName || 'Space').trim();
        const wanted = raw === '空格' || raw.toLowerCase() === 'space' ? ' ' : raw.length === 1 ? raw.toLowerCase() : raw;
        if (pressed !== wanted) continue;
        event.preventDefault();
        runAction(link, node);
        break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [frame?.id, hotspots]);

  const step = (direction: -1 | 1) => {
    if (!frame) return;
    if (direction < 0) {
      const previous = history[history.length - 1];
      if (previous) {
        jumpTo(previous);
        return;
      }
    }
    const index = order.indexOf(frame.id);
    const neighbour = order[(index + direction + order.length) % Math.max(1, order.length)];
    if (neighbour) jumpTo(neighbour);
  };

  const restart = () => {
    const target = startId && doc.nodes[startId]?.type === 'frame' ? startId : order[0];
    if (!target) return;
    setHistory([]);
    setOverlayStack([]);
    setMotion(null);
    pendingScroll.current = { x: 0, y: 0 };
    setCurrentId(target);
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.();
  };

  const recordSupported =
    typeof MediaRecorder !== 'undefined' && typeof navigator.mediaDevices?.getDisplayMedia === 'function';

  const stopRecording = () => {
    recorderRef.current?.stop();
  };

  const startRecording = async () => {
    if (!recordSupported || recorderRef.current) return;
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 60 },
        audio: false,
      });
      const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
      const mimeType = candidates.find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recordChunksRef.current = [];
      recordStreamRef.current = stream;
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) recordChunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordChunksRef.current, { type: mimeType ?? 'video/webm' });
        recordChunksRef.current = [];
        const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `Groma 演示 ${stamp}.webm`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 4000);
        stream.getTracks().forEach((track) => track.stop());
        recordStreamRef.current = null;
        recorderRef.current = null;
        setRecording(false);
        setRecordSeconds(0);
      };
      stream.getVideoTracks()[0]?.addEventListener('ended', () => recorder.stop());
      recorder.start(1000);
      setRecording(true);
      setRecordSeconds(0);
    } catch {
      recordStreamRef.current?.getTracks().forEach((track) => track.stop());
      recordStreamRef.current = null;
      recorderRef.current = null;
      setRecording(false);
    }
  };

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => setRecordSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [recording]);

  useEffect(
    () => () => {
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      recordStreamRef.current?.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (overlayStack.length > 0) {
          setOverlayStack((items) => items.slice(0, -1));
          return;
        }
        if (menu !== 'none') {
          setMenu('none');
          return;
        }
        if (hideUI) {
          setHideUI(false);
          return;
        }
        editor.closePrototype();
        return;
      }
      if (event.ctrlKey || event.metaKey) {
        if (event.key === '\\') {
          event.preventDefault();
          setHideUI((value) => !value);
        }
        return;
      }
      if (!shortcuts) return;
      if (event.key === 'ArrowRight' || event.key === ' ' || event.key === 'n' || event.key === 'N') {
        event.preventDefault();
        step(1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        step(-1);
      } else if (event.key === 'r' || event.key === 'R') {
        event.preventDefault();
        restart();
      } else if (event.key === 'z' || event.key === 'Z') {
        event.preventDefault();
        if (findPresentationDevice(deviceId).id !== 'none' && showDeviceFrame) {
          setDeviceScale((mode) => (mode === 'fill' ? 'fit' : 'fill'));
        } else {
          setScaleMode((mode) => nextScaleMode(mode));
        }
      } else if (event.key === 'f' || event.key === 'F') {
        event.preventDefault();
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shortcuts, hideUI, menu, order, frameId, history, deviceId, showDeviceFrame, overlayStack.length]);

  if (!frame || frame.type !== 'frame') return null;

  const staggerTop = (overlay: Overlay) => {
    if (overlay.node.scrollPosition !== 'sticky') return overlay.rect.y;
    return stickyTopInParent(overlay.rect.y, overlay.parentTop, overlay.parentBottom, overlay.rect.h, scroll.y, frame.h);
  };
  const anchorTop = (anchor: SceneNode) => {
    if (anchor.scrollPosition !== 'sticky') return 0;
    const abs = absoluteRect(doc, anchor.id);
    const frameRect = absoluteRect(doc, frame.id);
    const parentAbs = absoluteRect(doc, anchor.parentId ?? frame.id);
    return (
      stickyTopInParent(abs.y - frameRect.y, parentAbs.y - frameRect.y, parentAbs.y - frameRect.y + parentAbs.h, abs.h, scroll.y, frame.h) -
      (abs.y - frameRect.y)
    );
  };

  const device = findPresentationDevice(deviceId);
  const withDevice = device.id !== 'none' && showDeviceFrame;
  const screenBox = withDevice ? { w: device.w, h: device.h } : { w: frame.w, h: frame.h };
  const bezel = withDevice ? 14 : 0;
  const box = { w: screenBox.w + bezel * 2, h: screenBox.h + bezel * 2 };
  const stageSize = inline
    ? scaleBox('fit-width-height', box, { w: Math.max(120, view.w - 32), h: Math.max(120, view.h - 32) })
    : withDevice
      ? deviceScaleBox(deviceScale, box, view)
      : scaleBox(scaleMode, box, view);
  const stageScale = stageSize.w / Math.max(1, box.w);
  const screenW = Math.max(1, screenBox.w * stageScale);
  const screenH = Math.max(1, screenBox.h * stageScale);
  // 设备屏比设计大时，设计等比缩进屏里并居中（Figma 的设备框行为）。
  const designScale = withDevice ? Math.min(screenW / Math.max(1, frame.w), screenH / Math.max(1, frame.h)) : stageScale;
  const designW = Math.max(1, frame.w * designScale);
  const designH = Math.max(1, frame.h * designScale);
  const motionClass =
    motion && motion.kind !== 'instant' && motion.kind !== 'smart'
      ? ` is-${motion.kind}${motion.kind === 'slide' ? ` is-${motion.direction}` : ''}`
      : '';
  const smart = motion?.kind === 'smart' ? motion : null;
  const frameIndex = Math.max(0, order.indexOf(frame.id));
  // 当前所处流程取当前画板所在的流程，而不是打开演示时选中的起点，点侧栏切流程后标题与描述才会跟着变。
  const activeFlow =
    flows.find((flow) => flow.id === currentId) ??
    flows.find((flow) => flow.frameIds.includes(currentId ?? '')) ??
    flows[Math.max(0, flows.findIndex((flow) => flow.id === startId))];

  const renderHotspot = (node: SceneNode, targetId: string, keyPrefix: string, style: CSSProperties) => {
    const target = doc.nodes[targetId];
    const link = node.prototype;
    const action = link?.action ?? 'navigate';
    const ok =
      action === 'set-variable'
        ? Boolean(link?.variableId && link.variableValue !== undefined)
        : action === 'set-variable-mode'
          ? Boolean(link?.variableCollectionId && link?.variableModeId)
          : action === 'change-variant'
          ? Boolean(target?.variantSetId)
          : action === 'scroll-to'
            ? Boolean(target)
            : Boolean(target?.type === 'frame');
    const trigger = link?.trigger ?? 'click';
    const fire = () => {
      if (!link) return;
      if (!ok && link.action !== 'close-overlay' && link.action !== 'back') return;
      runAction(link, node);
    };
    const verb =
      link?.action === 'open-overlay'
        ? '打开浮层'
        : link?.action === 'swap-overlay'
          ? '交换浮层'
          : link?.action === 'close-overlay'
            ? '关闭浮层'
            : link?.action === 'back'
              ? '返回'
              : link?.action === 'change-variant'
                ? '切换到'
                : link?.action === 'scroll-to'
                  ? '滚动到'
                : link?.action === 'set-variable'
                  ? '设置变量'
                  : link?.action === 'set-variable-mode'
                    ? '切换变量模式'
                    : '跳转到';
    const label =
      ok || link?.action === 'close-overlay' || link?.action === 'back'
        ? `${verb} ${target?.name ?? ''}`.trim()
        : link?.action === 'set-variable'
          ? '变量或值未设置'
          : link?.action === 'set-variable-mode'
            ? '变量集合或 Mode 未设置'
            : '目标画板已失效';
    return (
      <button
        key={`${keyPrefix}${node.id}`}
        type="button"
        className={`proto-hotspot${hintTick ? ' is-hint' : ''}`}
        title={label}
        aria-label={label}
        disabled={!ok && link?.action !== 'close-overlay' && link?.action !== 'back'}
        onClick={() => {
          if (trigger === 'click') fire();
        }}
        onPointerEnter={() => {
          if (trigger === 'hover' || trigger === 'mouse-enter') fire();
        }}
        onPointerLeave={() => {
          if (trigger === 'mouse-leave') fire();
        }}
        onPointerDown={(event) => {
          if (trigger === 'press' || trigger === 'mouse-down') fire();
          if (trigger.startsWith('drag-')) {
            dragStart.current.set(node.id, { x: event.clientX, y: event.clientY });
          }
        }}
        onPointerUp={(event) => {
          if (trigger === 'mouse-up') fire();
          if (!trigger.startsWith('drag-')) return;
          const start = dragStart.current.get(node.id);
          dragStart.current.delete(node.id);
          if (!start) return;
          const dx = event.clientX - start.x;
          const dy = event.clientY - start.y;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
          const direction =
            Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
          if (trigger === `drag-${direction}`) fire();
        }}
        style={style}
      />
    );
  };

  const stage = (
    <div
      key={`${frame.id}-${motion?.key ?? 0}`}
      ref={scrollRef}
      className={`proto-frame${frame.h > frame.w ? ' is-device' : ''}${motionClass}${overflow !== 'none' ? ' is-scrollable' : ''}`}
      data-variant-swap={lastSwap || undefined}
      style={{
        width: '100%',
        height: '100%',
        animationDuration: motion && motion.kind !== 'instant' ? `${motion.duration}ms` : undefined,
        animationTimingFunction: motion?.easing ? `cubic-bezier(${motion.easing.join(',')})` : undefined,
      }}
      onMouseDown={(event) => {
        if (!showHints) return;
        if ((event.target as HTMLElement).closest('.proto-hotspot')) return;
        setHintTick((value) => value + 1);
      }}
    >
      <div
        className="proto-scroll-content"
        style={{
          width: percent(extent.w, frame.w),
          height: percent(extent.h, frame.h),
          left: `${-(scroll.x / Math.max(1, frame.w)) * 100}%`,
          top: `${-(scroll.y / Math.max(1, frame.h)) * 100}%`,
        }}
      >
        {image ? (
          <img className="proto-base-frame" src={image.dataUrl} alt={frame.name} draggable={false} />
        ) : (
          <div className="proto-error">画板渲染失败</div>
        )}
        {hotspots
          .filter(({ node }) => !scrollAnchor(doc.nodes, node, frame.id))
          .map(({ node, targetId, rect }) =>
            renderHotspot(node, targetId, '', {
              left: `${(rect.x / Math.max(1, extent.w)) * 100}%`,
              top: `${(rect.y / Math.max(1, extent.h)) * 100}%`,
              width: `${(rect.w / Math.max(1, extent.w)) * 100}%`,
              height: `${(rect.h / Math.max(1, extent.h)) * 100}%`,
            }),
          )}
      </div>
      {overlays.map((overlay) => (
        <img
          key={`overlay-${overlay.node.id}`}
          className="proto-fixed-layer"
          src={overlay.image}
          alt=""
          draggable={false}
          style={{
            left: percent(overlay.rect.x, frame.w),
            top: percent(staggerTop(overlay), frame.h),
            width: percent(overlay.rect.w, frame.w),
            height: percent(overlay.rect.h, frame.h),
            transform: overlay.node.rotation ? `rotate(${overlay.node.rotation}deg)` : undefined,
          }}
        />
      ))}
      {smart?.fromImage ? (
        <img
          className="proto-base-frame proto-smart-source"
          src={smart.fromImage}
          alt=""
          draggable={false}
          style={{
            animationDuration: `${smart.duration}ms`,
            animationTimingFunction: smart.easing ? `cubic-bezier(${smart.easing.join(',')})` : undefined,
          }}
        />
      ) : null}
      {smart && plainImage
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
                    backgroundImage: `url(${plainImage.dataUrl})`,
                    backgroundSize: `${(frame.w / Math.max(1, pair.to.w)) * 100}% ${(frame.h / Math.max(1, pair.to.h)) * 100}%`,
                    backgroundPosition: `${backgroundPosition(pair.to.x, frame.w - pair.to.w)} ${backgroundPosition(pair.to.y, frame.h - pair.to.h)}`,
                    animationDuration: `${smart.duration}ms`,
                    animationTimingFunction: smart.easing ? `cubic-bezier(${smart.easing.join(',')})` : undefined,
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
      {hotspots
        .filter(({ node }) => scrollAnchor(doc.nodes, node, frame.id))
        .map(({ node, targetId, rect }) => {
          const anchor = scrollAnchor(doc.nodes, node, frame.id);
          const offset = anchor ? anchorTop(anchor) : 0;
          return renderHotspot(node, targetId, 'fixed-', {
            left: percent(rect.x, frame.w),
            top: percent(rect.y + offset, frame.h),
            width: percent(rect.w, frame.w),
            height: percent(rect.h, frame.h),
          });
        })}
      {overflow !== 'none' && maxY > 0 ? (
        <span className="proto-scroll-rail" aria-hidden="true">
          <span
            className="proto-scroll-thumb"
            style={{
              height: `${Math.max(18, (frame.h / extent.h) * 100)}%`,
              transform: `translateY(${(scroll.y / Math.max(1, maxY)) * (100 / Math.max(0.18, frame.h / extent.h) - 100)}%)`,
            }}
          />
        </span>
      ) : null}
    </div>
  );

  const overlayImages = useMemo(() => {
    const map = new Map<string, ReturnType<typeof renderFramePng>>();
    for (const id of overlayStack) {
      const node = doc.nodes[id];
      if (node?.type === 'frame') map.set(id, renderFramePng(doc, id, frameScale(node), false));
    }
    return map;
  }, [overlayStack, doc, tick]);

  const overlayLayers = overlayStack.map((overlayId, index) => {
    const node = doc.nodes[overlayId];
    if (!node || node.type !== 'frame') return null;
    const settings = node.overlay ?? { position: 'center' as const };
    const box = overlayRect(frame, node, settings);
    const shot = overlayImages.get(node.id) ?? null;
    const spots = prototypeHotspots(doc, node.id);
    const backdrop = overlayBackdrop(settings);
    const outsideClose = Boolean(settings.closeOnClickOutside);
    return (
      <div key={`ov-${overlayId}-${index}`} className="pv-overlay" style={{ zIndex: 10 + index }}>
        <div
          className={`pv-overlay-scrim${backdrop.blur ? ' is-blur' : ''}`}
          style={{
            background: backdrop.color,
            opacity: backdrop.opacity,
            backdropFilter: backdrop.blur ? `blur(${backdrop.blur}px)` : undefined,
            pointerEvents: outsideClose ? 'auto' : backdrop.opacity > 0 ? 'auto' : 'none',
          }}
          onMouseDown={() => {
            if (outsideClose) setOverlayStack((items) => items.slice(0, -1));
          }}
        />
        <div
          className="pv-overlay-frame"
          style={{
            left: percent(box.x, frame.w),
            top: percent(box.y, frame.h),
            width: percent(box.w, frame.w),
            height: percent(box.h, frame.h),
          }}
        >
          {shot ? <img className="proto-base-frame" src={shot.dataUrl} alt={node.name} draggable={false} /> : null}
          {spots.map(({ node: hotspot, targetId, rect }) =>
            renderHotspot(hotspot, targetId, `ov${index}-`, {
              left: percent(rect.x, Math.max(1, node.w)),
              top: percent(rect.y, Math.max(1, node.h)),
              width: percent(rect.w, Math.max(1, node.w)),
              height: percent(rect.h, Math.max(1, node.h)),
            }),
          )}
        </div>
      </div>
    );
  });

  const designStage = (
    <>
      {stage}
      {overlayLayers}
    </>
  );

  const closeMenus = () => setMenu('none');
  const optionsMenu = (
    <div className="pv-menu" role="menu" aria-label="演示选项">
      {withDevice ? (
        <>
          <button type="button" className="pv-menu-item" onClick={() => { setDeviceScale('fit'); closeMenus(); }}>
            <span className="pv-menu-check">{deviceScale === 'fit' ? '✓' : ''}</span>
            <IconDeviceFrame size={14} />
            <span className="pv-menu-label">固定尺寸</span>
          </button>
          <button type="button" className="pv-menu-item" onClick={() => { setDeviceScale('fill'); closeMenus(); }}>
            <span className="pv-menu-check">{deviceScale === 'fill' ? '✓' : ''}</span>
            <IconFitIcon />
            <span className="pv-menu-label">响应式</span>
          </button>
        </>
      ) : (
        <>
          <div className="pv-menu-title">推荐</div>
          {scaleModeLabels.slice(0, 2).map(({ mode, label }) => (
            <button key={mode} type="button" className="pv-menu-item" onClick={() => { setScaleMode(mode); closeMenus(); }}>
              <span className="pv-menu-check">{scaleMode === mode ? '✓' : ''}</span>
              <IconFitIcon />
              <span className="pv-menu-label">{label}</span>
              {mode === 'responsive' ? <span className="pv-menu-key">Z</span> : null}
            </button>
          ))}
          <div className="pv-menu-title">其他缩放选项</div>
          {scaleModeLabels.slice(2).map(({ mode, label }) => (
            <button key={mode} type="button" className="pv-menu-item" onClick={() => { setScaleMode(mode); closeMenus(); }}>
              <span className="pv-menu-check">{scaleMode === mode ? '✓' : ''}</span>
              <IconFitIcon />
              <span className="pv-menu-label">{label}</span>
            </button>
          ))}
        </>
      )}
      <div className="pv-menu-sep" />
      <button type="button" className="pv-menu-item" onClick={() => setMenu('advanced')}>
        <span className="pv-menu-check" />
        高级设置
        <IconChevronRight size={13} />
      </button>
      <button type="button" className="pv-menu-item" onClick={() => { setHideUI(true); closeMenus(); }}>
        <span className="pv-menu-check" />
        隐藏界面
        <span className="pv-menu-key">Ctrl \</span>
      </button>
    </div>
  );

  const advancedMenu = (
    <div className="pv-menu is-sub" role="menu" aria-label="高级设置">
      <button
        type="button"
        className="pv-menu-item"
        onClick={() => setShortcuts((value) => !value)}
        aria-checked={shortcuts}
        role="menuitemcheckbox"
      >
        <span className="pv-menu-check">{shortcuts ? '✓' : ''}</span>
        启用快捷键
      </button>
      <button type="button" className="pv-menu-item" onClick={() => setShowHints((value) => !value)}>
        <span className="pv-menu-check">{showHints ? '✓' : ''}</span>
        点击时显示提示
      </button>
      <button
        type="button"
        className="pv-menu-item"
        onClick={() => setReducedMotion((value) => !value)}
        aria-checked={reducedMotion}
        role="menuitemcheckbox"
        title="关闭转场与滚动动画，方便看清跳转结果"
      >
        <span className="pv-menu-check">{reducedMotion ? '✓' : ''}</span>
        减少动效
      </button>
    </div>
  );

  const deviceMenu = (
    <div className="pv-menu is-up" role="menu" aria-label="设备">
      <div className="pv-menu-title">设备</div>
      {presentationDevices.map((item) => (
        <button
          key={item.id}
          type="button"
          className="pv-menu-item"
          onClick={() => {
            setDeviceId(item.id);
            closeMenus();
          }}
        >
          <span className="pv-menu-check">{deviceId === item.id ? '✓' : ''}</span>
          <IconDeviceFrame size={14} />
          <span className="pv-menu-label">{item.name}</span>
          {item.w ? <span className="pv-menu-key">{item.w}×{item.h}</span> : null}
        </button>
      ))}
      <div className="pv-menu-sep" />
      <button type="button" className="pv-menu-item" onClick={() => { setDeviceScale('fit'); closeMenus(); }}>
        <span className="pv-menu-check">{deviceScale === 'fit' ? '✓' : ''}</span>
        适应屏幕
      </button>
      <button type="button" className="pv-menu-item" onClick={() => { setDeviceScale('fill'); closeMenus(); }}>
        <span className="pv-menu-check">{deviceScale === 'fill' ? '✓' : ''}</span>
        放大到填满屏幕
        <span className="pv-menu-key">Z</span>
      </button>
      <button type="button" className="pv-menu-item" onClick={() => { setDeviceScale('actual'); closeMenus(); }}>
        <span className="pv-menu-check">{deviceScale === 'actual' ? '✓' : ''}</span>
        设备 100%
      </button>
      <div className="pv-menu-sep" />
      <button type="button" className="pv-menu-item" onClick={() => setShowDeviceFrame((value) => !value)}>
        <span className="pv-menu-check">{showDeviceFrame ? '✓' : ''}</span>
        显示设备框
      </button>
    </div>
  );

  const moreMenu = (
    <div className="pv-menu is-up" role="menu" aria-label="预览缩放">
      <button type="button" className="pv-menu-item" onClick={() => { setScaleMode('fit-width'); closeMenus(); }}>
        <span className="pv-menu-check">{scaleMode === 'fit-width' ? '✓' : ''}</span>
        <IconFitIcon />
        适应宽度
      </button>
      <button type="button" className="pv-menu-item" onClick={() => { setScaleMode('responsive'); closeMenus(); }}>
        <span className="pv-menu-check">{scaleMode === 'responsive' ? '✓' : ''}</span>
        <IconFitIcon />
        <span className="pv-menu-label">响应式</span>
      </button>
      <div className="pv-menu-sep" />
      <button type="button" className="pv-menu-item" onClick={() => setFollow((value) => !value)}>
        <span className="pv-menu-check">{follow ? '✓' : ''}</span>
        跟随原型
      </button>
      <button
        type="button"
        className="pv-menu-item"
        onClick={() => {
          setInlineSize({ w: Math.round(frame.w), h: Math.round(frame.h) });
          closeMenus();
        }}
      >
        <span className="pv-menu-check" />
        窗口缩到 100%
      </button>
      <button
        type="button"
        className="pv-menu-item"
        onClick={() => {
          setInlineSize((size) => ({ w: size.w, h: Math.round((size.w * frame.h) / Math.max(1, frame.w)) }));
          closeMenus();
        }}
      >
        <span className="pv-menu-check" />
        重置宽高比
      </button>
    </div>
  );

  const menuOverlay =
    menu === 'none' ? null : (
      <>
        <div className="pv-veil" onMouseDown={closeMenus} />
        {menu === 'options' ? optionsMenu : null}
        {menu === 'advanced' ? advancedMenu : null}
        {menu === 'device' ? deviceMenu : null}
        {menu === 'more' ? moreMenu : null}
      </>
    );

  if (inline) {
    return (
      <div className="proto-backdrop is-inline">
        <div className="pv-inline" style={{ width: inlineSize.w, height: inlineSize.h }}>
          <div className="pv-inline-bar">
            <button type="button" className="pv-icon" title="上一屏（←）" aria-label="上一屏" onClick={() => step(-1)}>
              <IconChevronLeft size={14} />
            </button>
            <button type="button" className="pv-icon" title="下一屏（→）" aria-label="下一屏" onClick={() => step(1)}>
              <IconChevronRight size={14} />
            </button>
            <button type="button" className="pv-icon" title="重新开始（R）" aria-label="重新开始" onClick={restart}>
              <IconRefresh size={14} />
            </button>
            <span className="pv-inline-name">{frame.name}</span>
            <button
              type="button"
              className="pv-icon"
              title="缩放与预览选项"
              aria-label="缩放与预览选项"
              aria-expanded={menu === 'more'}
              onClick={() => setMenu(menu === 'more' ? 'none' : 'more')}
            >
              <IconSliders size={14} />
            </button>
            <button
              type="button"
              className="pv-icon"
              title="在演示视图打开（Ctrl+Alt+Enter）"
              aria-label="在演示视图打开"
              onClick={() => editor.openPrototype(frame.id, 'present')}
            >
              <IconExternal size={14} />
            </button>
            <button type="button" className="pv-icon" title="关闭预览（Esc）" aria-label="关闭预览" onClick={() => editor.closePrototype()}>
              <IconClose size={14} />
            </button>
          </div>
          <div className="pv-inline-stage" ref={viewRef}>
            <div className="pv-device" style={{ width: stageSize.w, height: stageSize.h, padding: bezel * stageScale }}>
              <div className="pv-screen" style={{ width: screenW, height: screenH }}><div className="pv-design" style={{ width: designW, height: designH }}>{designStage}</div></div>
            </div>
          </div>
          {menuOverlay}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`pv-backdrop${hideUI ? ' is-bare' : ''}${reducedMotion ? ' is-still' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="原型演示"
    >
      {!hideUI ? (
        <header className="pv-top">
          <button type="button" className="pv-brand" title="返回编辑器" aria-label="返回编辑器" onClick={() => editor.closePrototype()}>
            <img src="/groma-icon.png" alt="" draggable={false} />
          </button>
          <button
            type="button"
            className="pv-icon is-light"
            title="流程侧栏"
            aria-label="流程侧栏"
            aria-pressed={sidebar}
            onClick={() => setSidebar((value) => !value)}
          >
            <IconSidebar size={16} />
          </button>
          <span className="pv-top-spacer" />
          <span className="pv-flow-label">{activeFlow?.name ?? frame.name}</span>
          <button
            type="button"
            className="pv-icon is-light"
            title="演示选项"
            aria-label="演示选项"
            aria-expanded={menu === 'options'}
            onClick={() => setMenu(menu === 'options' ? 'none' : 'options')}
          >
            <IconSliders size={16} />
          </button>
          <button
            type="button"
            className="pv-icon is-light"
            title={fullscreen ? '退出全屏（F）' : '全屏（F）'}
            aria-label="全屏"
            aria-pressed={fullscreen}
            onClick={toggleFullscreen}
          >
            <IconExpand size={16} />
          </button>
          {recordSupported ? (
            <button
              type="button"
              className={`pv-record${recording ? ' is-live' : ''}`}
              title={recording ? '停止录屏并保存 WebM' : '录制演示为 WebM'}
              aria-label={recording ? '停止录屏' : '录制演示'}
              aria-pressed={recording}
              onClick={() => (recording ? stopRecording() : void startRecording())}
            >
              <span className="pv-record-dot" aria-hidden="true" />
              <span className="pv-record-time">
                {recording
                  ? `${Math.floor(recordSeconds / 60).toString().padStart(2, '0')}:${(recordSeconds % 60).toString().padStart(2, '0')}`
                  : '录制'}
              </span>
            </button>
          ) : null}
        </header>
      ) : null}
      <div className="pv-body">
        {sidebar && !hideUI ? (
          <aside className="pv-side">
            <div className="pv-side-head">
              流程
              <button type="button" className="pv-icon" title="收起侧栏" aria-label="收起侧栏" onClick={() => setSidebar(false)}>
                <IconClose size={13} />
              </button>
            </div>
            {flows.map((flow, index) => (
              <button
                key={flow.id}
                type="button"
                className="pv-flow"
                aria-pressed={activeFlow?.id === flow.id}
                onClick={() => {
                  setCurrentId(flow.id);
                  setHistory([]);
                  setMotion(null);
                }}
              >
                <span className="pv-flow-check">{activeFlow?.id === flow.id ? '✓' : ''}</span>
                <span className="pv-flow-name">{flow.name || `流程 ${index + 1}`}</span>
              </button>
            ))}
            <div className="pv-flow-desc">{activeFlow?.description ?? '无描述'}</div>
          </aside>
        ) : null}
        <div className="pv-viewport" ref={viewRef}>
          <div className={`pv-device${withDevice ? ' has-frame' : ''}`} style={{ width: stageSize.w, height: stageSize.h, padding: bezel * stageScale }}>
            <div className="pv-screen" style={{ width: screenW, height: screenH }}><div className="pv-design" style={{ width: designW, height: designH }}>{designStage}</div></div>
          </div>
        </div>
      </div>
      {!hideUI ? (
        <footer className="pv-bottom">
          <div className="pv-nav">
            <button type="button" className="pv-round" title="上一屏（←）" aria-label="上一屏" onClick={() => step(-1)}>
              <IconChevronLeft size={15} />
            </button>
            <span className="pv-counter" title={`第 ${frameIndex + 1} 屏，共 ${order.length} 屏`}>
              {frameIndex + 1} / {order.length}
            </span>
            <button type="button" className="pv-round" title="下一屏（→ / Space / N）" aria-label="下一屏" onClick={() => step(1)}>
              <IconChevronRight size={15} />
            </button>
          </div>
          <button
            type="button"
            className="pv-device-btn"
            aria-expanded={menu === 'device'}
            title="切换设备与缩放"
            onClick={() => setMenu(menu === 'device' ? 'none' : 'device')}
          >
            <IconDeviceFrame size={14} />
            {device.id === 'none' ? (frame.h > frame.w ? '自定义设备' : '无设备') : device.name}
            <span className="pv-caret">⌄</span>
          </button>
          <button type="button" className="pv-restart" onClick={restart} title="回到流程起点（R）">
            <IconRefresh size={14} />
            重新开始
            <kbd>R</kbd>
          </button>
        </footer>
      ) : (
        <button type="button" className="pv-restore" title="恢复工具栏（Ctrl+\）" onClick={() => setHideUI(false)}>
          <IconPlay size={13} />
          显示工具栏
        </button>
      )}
      {hideUI ? <span className="pv-bare-tip">Ctrl+\ 或 Esc 恢复工具栏</span> : null}
      {menuOverlay}
    </div>
  );
}

/** 小号“适应”图标，避免与工具栏其他图标混淆。 */
function IconFitIcon() {
  return (
    <svg width={14} height={14} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round">
      <rect x="2.4" y="3.4" width="11.2" height="9.2" rx="1.2" />
      <path d="M6 12.6v-6h4v6" />
    </svg>
  );
}





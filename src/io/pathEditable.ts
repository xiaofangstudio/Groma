import type { PathAnchor, PathContour } from '../core/types';
import { parsePathData, type PathCommand } from './importSvg';

interface DraftAnchor extends PathAnchor {}

function point(x: number, y: number): { x: number; y: number } {
  return { x, y };
}

function anchorAt(x: number, y: number): DraftAnchor {
  return { x, y, inX: x, inY: y, outX: x, outY: y };
}

function same(a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) < 0.01;
}

/**
 * 把 SVG path 的绝对/相对命令还原成可继续编辑的锚点轮廓。
 * 只处理导入器已经规范化的 M/L/C/Q/Z；A/S/T 在解析阶段已经转成 C。
 */
export function pathDataToContours(d: string): { contours: PathContour[]; warnings: string[] } {
  const warnings: string[] = [];
  const { commands } = parsePathData(d, warnings);
  const contours: PathContour[] = [];
  let anchors: DraftAnchor[] = [];
  let closed = false;

  const finish = () => {
    if (anchors.length >= 2) contours.push({ anchors: anchors.map((item) => ({ ...item })), closed: closed && anchors.length >= 3 });
    anchors = [];
    closed = false;
  };

  const addCubic = (p0: { x: number; y: number }, c1: { x: number; y: number }, c2: { x: number; y: number }, p3: { x: number; y: number }) => {
    if (anchors.length === 0 || !same(anchors[anchors.length - 1], p0)) anchors.push(anchorAt(p0.x, p0.y));
    const last = anchors[anchors.length - 1];
    last.outX = c1.x;
    last.outY = c1.y;
    anchors.push({ x: p3.x, y: p3.y, inX: c2.x, inY: c2.y, outX: p3.x, outY: p3.y });
  };

  for (const command of commands as PathCommand[]) {
    if (command.cmd === 'M') {
      if (anchors.length > 0) finish();
      const p = command.points[0];
      if (p) anchors.push(anchorAt(p.x, p.y));
      continue;
    }
    if (command.cmd === 'L') {
      const p = command.points[1];
      if (!p) continue;
      if (anchors.length === 0) anchors.push(anchorAt(command.points[0]?.x ?? p.x, command.points[0]?.y ?? p.y));
      if (!same(anchors[anchors.length - 1], p)) anchors.push(anchorAt(p.x, p.y));
      else anchors[anchors.length - 1] = anchorAt(p.x, p.y);
      continue;
    }
    if (command.cmd === 'C') {
      const [, c1, c2, p3] = command.points;
      if (!c1 || !c2 || !p3) continue;
      addCubic(command.points[0], c1, c2, p3);
      continue;
    }
    if (command.cmd === 'Q') {
      const p0 = command.points[0];
      const q = command.points[1];
      const p3 = command.points[2];
      if (!p0 || !q || !p3) continue;
      const c1 = point(p0.x + (2 / 3) * (q.x - p0.x), p0.y + (2 / 3) * (q.y - p0.y));
      const c2 = point(p3.x + (2 / 3) * (q.x - p3.x), p3.y + (2 / 3) * (q.y - p3.y));
      addCubic(p0, c1, c2, p3);
      continue;
    }
    if (command.cmd === 'Z') {
      closed = true;
      if (anchors.length >= 3 && same(anchors[0], anchors[anchors.length - 1])) {
        const last = anchors.pop() as DraftAnchor;
        anchors[0].inX = last.inX;
        anchors[0].inY = last.inY;
      }
      finish();
    }
  }
  if (anchors.length > 0) finish();

  // 单点轮廓不是可编辑路径；丢弃但给出提示，避免用户以为转换成功。
  for (let index = 0; index < contours.length; index += 1) {
    if (contours[index].anchors.length < 2) warnings.push(`第 ${index + 1} 条轮廓少于两个锚点，已跳过`);
  }
  return { contours: contours.filter((contour) => contour.anchors.length >= 2), warnings };
}

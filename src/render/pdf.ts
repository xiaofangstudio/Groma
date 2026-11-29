import type { GromaDoc } from '../core/types';
import { renderFramePng, renderNodePng, renderSlicePng } from './draw';

export interface PdfRasterInput {
  /** 已编码的单张 JPEG 扫描页；PDF 内用 DCTDecode 直接嵌入，避免再压缩。 */
  jpeg: Uint8Array;
  /** JPEG 的像素宽高。 */
  pixelWidth: number;
  pixelHeight: number;
  /** PDF 页面尺寸，单位 pt；通常等于画板设计尺寸。 */
  pageWidth: number;
  pageHeight: number;
}

function ascii(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function pdfNumber(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/**
 * 生成单页 PDF：页面坐标用设计尺寸，页面内容是一张 JPEG 扫描图。
 * 不依赖第三方库，xref 以字节偏移写入，保证 Acrobat / 浏览器可直接打开。
 */
export function buildPdfFromJpeg(input: PdfRasterInput): Uint8Array {
  const pageWidth = pdfNumber(Math.max(1, input.pageWidth));
  const pageHeight = pdfNumber(Math.max(1, input.pageHeight));
  const pixelWidth = Math.max(1, Math.round(input.pixelWidth));
  const pixelHeight = Math.max(1, Math.round(input.pixelHeight));
  const content = `q\n${pageWidth} 0 0 ${pageHeight} 0 0 cm\n/Im0 Do\nQ\n`;
  const contentBytes = ascii(content);
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let cursor = 0;
  const push = (part: Uint8Array | string) => {
    const bytes = typeof part === 'string' ? ascii(part) : part;
    chunks.push(bytes);
    cursor += bytes.length;
  };
  const beginObject = (index: number) => {
    offsets[index] = cursor;
    push(`${index} 0 obj\n`);
  };
  const endObject = () => push('endobj\n');

  push('%PDF-1.4\n');
  push('%Groma PDF\n');

  beginObject(1);
  push('<< /Type /Catalog /Pages 2 0 R >>\n');
  endObject();

  beginObject(2);
  push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\n');
  endObject();

  beginObject(3);
  push(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] ` +
      `/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\n`,
  );
  endObject();

  beginObject(4);
  push(
    `<< /Type /XObject /Subtype /Image /Width ${pixelWidth} /Height ${pixelHeight} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${input.jpeg.length} >>\nstream\n`,
  );
  push(input.jpeg);
  push('\nendstream\n');
  endObject();

  beginObject(5);
  push(`<< /Length ${contentBytes.length} >>\nstream\n`);
  push(contentBytes);
  push('endstream\n');
  endObject();

  const xrefOffset = cursor;
  push(`xref\n0 6\n0000000000 65535 f \n`);
  for (let index = 1; index <= 5; index += 1) {
    push(`${String(offsets[index] ?? 0).padStart(10, '0')} 00000 n \n`);
  }
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  return concatBytes(chunks);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('页面渲染图无法载入'));
    image.src = src;
  });
}

async function pngToJpeg(pngDataUrl: string): Promise<{ jpeg: Uint8Array; width: number; height: number }> {
  const image = await loadImage(pngDataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, image.naturalWidth);
  canvas.height = Math.max(1, image.naturalHeight);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('PDF 扫描页画布不可用');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0);
  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.94);
  const comma = jpegDataUrl.indexOf(',');
  if (comma < 0) throw new Error('JPEG 编码失败');
  return {
    jpeg: base64ToBytes(jpegDataUrl.slice(comma + 1)),
    width: canvas.width,
    height: canvas.height,
  };
}

export interface PdfExport {
  dataUrl: string;
  width: number;
  height: number;
}

/**
 * 把画板/区块/切片/普通图层导成单页 PDF。内部按 2× 扫描后嵌入，
 * 页面物理尺寸仍按设计稿坐标，打印或分享时保持原比例。
 */
export async function renderNodePdf(
  doc: GromaDoc,
  nodeId: string,
  scanScale = 2,
): Promise<PdfExport | null> {
  const node = doc.nodes[nodeId];
  if (!node || node.type === 'page') return null;
  const sliced = node.type === 'slice';
  const frameLike = node.type === 'frame' || node.type === 'section';
  const raster = sliced
    ? renderSlicePng(doc, nodeId, scanScale, false)
    : frameLike
      ? renderFramePng(doc, nodeId, scanScale, false)
      : renderNodePng(doc, nodeId, scanScale, false);
  if (!raster) return null;
  const converted = await pngToJpeg(raster.dataUrl);
  const bytes = buildPdfFromJpeg({
    jpeg: converted.jpeg,
    pixelWidth: converted.width,
    pixelHeight: converted.height,
    pageWidth: raster.width,
    pageHeight: raster.height,
  });
  return {
    dataUrl: `data:application/pdf;base64,${bytesToBase64(bytes)}`,
    width: raster.width,
    height: raster.height,
  };
}

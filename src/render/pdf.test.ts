import { describe, expect, it } from 'vitest';
import { buildPdfFromJpeg } from './pdf';

function latin1(bytes: Uint8Array): string {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return text;
}

describe('PDF 导出', () => {
  it('生成带单页图片 XObject 和完整 xref 的 PDF', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
    const pdf = buildPdfFromJpeg({
      jpeg,
      pixelWidth: 940,
      pixelHeight: 820,
      pageWidth: 470,
      pageHeight: 410,
    });
    const text = latin1(pdf);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('/Type /Catalog');
    expect(text).toContain('/MediaBox [0 0 470 410]');
    expect(text).toContain('/Filter /DCTDecode');
    expect(text).toContain('/Width 940 /Height 820');
    expect(text).toContain('xref\n0 6');
    expect(text.endsWith('%%EOF\n')).toBe(true);
    expect(text).toContain('startxref');
    const startxref = Number(text.slice(text.lastIndexOf('startxref') + 'startxref\n'.length).split('\n')[0]);
    expect(startxref).toBeGreaterThan(0);
    expect(text.slice(startxref, startxref + 4)).toBe('xref');
  });

  it('页面尺寸与图片像素解耦，2× 扫描不改变物理页面', () => {
    const pdf = buildPdfFromJpeg({
      jpeg: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
      pixelWidth: 2000,
      pixelHeight: 1200,
      pageWidth: 1000,
      pageHeight: 600,
    });
    const text = latin1(pdf);
    expect(text).toContain('/MediaBox [0 0 1000 600]');
    expect(text).toContain('/Width 2000 /Height 1200');
    expect(text).toContain('1000 0 0 600 0 0 cm');
  });
});

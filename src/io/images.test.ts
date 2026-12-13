import { describe, expect, it } from 'vitest';
import type { GromaDoc } from '../core/types';
import { assetTotalBytes, formatBytes } from './images';

describe('图片资产体积提示', () => {
  it('把字节格式化成可读体积', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(2 * 1024 * 1024)).toBe('2 MB');
    expect(formatBytes(3.25 * 1024 * 1024)).toBe('3.3 MB');
  });

  it('汇总工程内全部图片体积', () => {
    const doc = {
      assets: {
        a: { bytes: 1024 },
        b: { bytes: 2 * 1024 * 1024 },
        c: {},
      },
    } as unknown as GromaDoc;
    expect(assetTotalBytes(doc)).toBe(1024 + 2 * 1024 * 1024);
    expect(assetTotalBytes({ assets: {} } as unknown as GromaDoc)).toBe(0);
  });
});

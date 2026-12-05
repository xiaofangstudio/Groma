import { describe, expect, it } from 'vitest';
import { dropImagePaths, isGromaProjectPath } from './dropFiles';

describe('拖入文件识别', () => {
  it('只保留 PNG / JPG / WebP，大小写与反斜杠都能认', () => {
    const paths = [
      'C:\\Users\\x\\Desktop\\截图.PNG',
      'C:\\Users\\x\\Desktop\\photo.jpeg',
      'C:\\Users\\x\\Desktop\\a.webp',
      'C:\\Users\\x\\Desktop\\notes.txt',
      'C:\\Users\\x\\Desktop\\vector.svg',
      'C:\\Users\\x\\Desktop\\第七批验收.groma',
      'C:\\Users\\x\\Desktop\\noext',
    ];
    expect(dropImagePaths(paths)).toEqual([
      'C:\\Users\\x\\Desktop\\截图.PNG',
      'C:\\Users\\x\\Desktop\\photo.jpeg',
      'C:\\Users\\x\\Desktop\\a.webp',
    ]);
  });

  it('空的拖入列表返回空数组', () => {
    expect(dropImagePaths([])).toEqual([]);
  });

  it('工程目录与工程文件都能识别为 .groma', () => {
    expect(isGromaProjectPath('C:\\Users\\x\\Documents\\Groma\\第七批验收.groma')).toBe(true);
    expect(isGromaProjectPath('C:\\Users\\x\\Documents\\Groma\\第七批验收.groma\\')).toBe(true);
    expect(isGromaProjectPath('C:\\Users\\x\\Desktop\\图.png')).toBe(false);
  });
});

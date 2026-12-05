const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'webp']);

/** 系统拖入的路径里筛出可直接当图片导入的文件；目录、工程包、其它格式都跳过。 */
export function dropImagePaths(paths: string[]): string[] {
  return paths.filter((path) => {
    const name = path.split(/[\\/]/).pop() ?? '';
    if (!name.includes('.')) return false;
    const ext = name.split('.').pop()?.toLowerCase() ?? '';
    return IMAGE_EXT.has(ext);
  });
}

export function isGromaProjectPath(path: string): boolean {
  return /\.groma[\\/]?$/i.test(path.trim());
}

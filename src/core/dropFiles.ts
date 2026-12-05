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

/** 可拖入后解析成矢量图层的 SVG 文件。 */
export function dropSvgPaths(paths: string[]): string[] {
  return paths.filter((path) => /\.svg$/i.test(path.trim()));
}

/** 可拖入后变成文本图层的纯文本 / Markdown 文件。 */
export function dropTextPaths(paths: string[]): string[] {
  return paths.filter((path) => /\.(txt|md|markdown)$/i.test(path.trim()));
}

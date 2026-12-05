import { invoke } from '@tauri-apps/api/core';
import { editor } from '../state/editor';
import { importImageAsset } from './images';
import { dropImagePaths } from '../core/dropFiles';

interface HandoffImage {
  name: string;
  mime: string;
  base64: string;
  bytes: number;
}

export { dropImagePaths };

/**
 * 从系统拖进来的图片直接落到画布：读文件 → 写工程 assets → 建图片图层。
 * 落点即图层中心，多张时向右下错开，避免叠成一坨。
 */
export async function dropImagesToCanvas(projectId: string, paths: string[], at: { x: number; y: number }): Promise<number> {
  const images = dropImagePaths(paths);
  let inserted = 0;
  for (const path of images) {
    const raw = await invoke<HandoffImage>('groma_read_handoff_image', { path });
    const dataUrl = `data:${raw.mime};base64,${raw.base64}`;
    const blob = await (await fetch(dataUrl)).blob();
    const file = new File([blob], raw.name, { type: raw.mime });
    const { asset } = await importImageAsset(projectId, file);
    const offset = inserted * 28;
    const w = Math.max(1, asset.w);
    const h = Math.max(1, asset.h);
    editor.insertImage(asset, { x: at.x - w / 2 + offset, y: at.y - h / 2 + offset, w, h });
    inserted += 1;
  }
  return inserted;
}

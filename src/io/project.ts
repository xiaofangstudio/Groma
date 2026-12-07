import { invoke } from '@tauri-apps/api/core';
import type { GromaDoc } from '../core/types';
import { serializeDoc, deserializeDoc } from '../core/serialize';
import { reflowPageFrom } from '../core/autoLayout';

export interface ProjectEntry {
  id: string;
  name: string;
  updatedAt: number;
  bytes: number;
}

export interface SnapshotEntry {
  timestamp: number;
  bytes: number;
  /** 用户给版本起的名字；没命名时不下发。 */
  name?: string;
  /** 固定版本不参与自动清理，命名版本自动固定。 */
  pinned: boolean;
}

/** 给快照命名/固定；name 传空且 pinned=false 时清掉标记。 */
export async function labelSnapshot(
  id: string,
  timestamp: number,
  name: string,
  pinned: boolean,
): Promise<void> {
  if (!isDesktop()) throw new Error('当前不在桌面端，无法命名版本');
  await invoke('groma_label_snapshot', { id, timestamp, name, pinned });
}

export function isDesktop(): boolean {
  return typeof window !== 'undefined' && Boolean((window as unknown as Record<string, unknown>).__TAURI_INTERNALS__);
}

export async function listProjects(): Promise<ProjectEntry[]> {
  if (!isDesktop()) return [];
  return invoke<ProjectEntry[]>('groma_list_projects');
}

/** 只从欢迎页的最近列表移除，工程目录与文件保持原样。 */
export async function hideRecentProject(id: string): Promise<void> {
  if (!isDesktop()) return;
  await invoke('groma_hide_recent_project', { id });
}

/** 撤销「从最近移除」，把工程放回最近列表。 */
export async function restoreRecentProject(id: string): Promise<void> {
  if (!isDesktop()) return;
  await invoke('groma_restore_recent_project', { id });
}

/** 在系统文件管理器中定位工程目录；只打开，不改动文件。 */
export async function revealProject(id: string): Promise<void> {
  if (!isDesktop()) return;
  await invoke('groma_reveal_project', { id });
}

export async function createProject(name: string): Promise<string> {
  if (!isDesktop()) throw new Error('当前不在桌面端，无法落盘');
  return invoke<string>('groma_create_project', { name });
}

const saveChains = new Map<string, Promise<void>>();

export async function saveProject(id: string, doc: GromaDoc, snapshotBefore = true): Promise<void> {
  if (!isDesktop()) throw new Error('当前不在桌面端，无法落盘');
  const sceneJson = serializeDoc(doc);
  const previous = saveChains.get(id) ?? Promise.resolve();
  const task = previous
    .catch(() => undefined)
    .then(() => invoke('groma_save_project', { id, sceneJson, snapshotBefore }))
    .then(() => undefined);
  // 同一工程的写入串行化：旧保存即使晚返回，也不可能覆盖新保存。
  saveChains.set(id, task.catch(() => undefined));
  return task;
}

export async function loadProject(id: string): Promise<GromaDoc> {
  if (!isDesktop()) throw new Error('当前不在桌面端，无法读取工程');
  const text = await invoke<string>('groma_load_project', { id });
  let doc = deserializeDoc(text);
  // 打开即按自动布局收口：老工程里 Auto width / Auto height 文本也能立刻撑开 Hug 容器。
  for (const page of doc.pages) doc = reflowPageFrom(doc, page.rootId);
  invoke<boolean>('groma_consume_recovery', { id })
    .then((recovered) => {
      if (recovered) {
        window.dispatchEvent(
          new CustomEvent('groma:toast', { detail: '已从上次未完成保存恢复 · 数据没有丢' }),
        );
      }
    })
    .catch(() => undefined);
  return doc;
}

export interface AssetFileInfo {
  file: string;
  mime: string;
  bytes: number;
}

export async function writeAsset(
  id: string,
  fileName: string,
  mime: string,
  dataBase64: string,
): Promise<AssetFileInfo> {
  if (!isDesktop()) throw new Error('当前不在桌面端，无法写入图片资产');
  return invoke<AssetFileInfo>('groma_write_asset', { id, fileName, mime, dataBase64 });
}

export async function readAsset(id: string, file: string): Promise<string> {
  if (!isDesktop()) throw new Error('当前不在桌面端，无法读取图片资产');
  return invoke<string>('groma_read_asset', { id, file });
}

export type ExportFormat = 'png' | 'jpg' | 'webp' | 'svg' | 'html' | 'pdf';

export async function exportFile(
  id: string,
  suggestedName: string,
  format: ExportFormat,
  payload: string,
): Promise<string> {
  if (!isDesktop()) throw new Error('当前不在桌面端，无法导出');
  return invoke<string>('groma_export_file', { id, suggestedName, extension: format, payload });
}

export type TextExportFormat = 'svg' | 'html' | 'css' | 'json' | 'csv';

export interface ZipExportEntry {
  name: string;
  extension: ExportFormat;
  payload: string;
}

/** 一次把多个导出文件打成单个 ZIP，写入工程 exports 目录。 */
export async function exportZip(
  id: string,
  suggestedName: string,
  entries: ZipExportEntry[],
): Promise<string> {
  if (!isDesktop()) throw new Error('当前不在桌面端，无法导出 ZIP');
  return invoke<string>('groma_export_zip', { id, suggestedName, entries });
}

/** 导出 UTF-8 文本文件（HTML/CSS/JSON/SVG），与图片导出共用 Rust 落盘命令。 */
export async function exportTextFile(
  id: string,
  suggestedName: string,
  format: TextExportFormat,
  payload: string,
): Promise<string> {
  if (!isDesktop()) throw new Error('当前不在桌面端，无法导出');
  return invoke<string>('groma_export_file', { id, suggestedName, extension: format, payload });
}

/** 用系统浏览器打开 http(s)/mailto 链接；桌面端才可用。 */
export async function openUrl(url: string): Promise<void> {
  if (!isDesktop()) throw new Error('当前不在桌面端，无法打开链接');
  await invoke('groma_open_url', { url });
}

/** 把工程 assets 原图复制到 exports/assets，返回目录与文件数。 */
export async function exportAssets(id: string): Promise<{ dir: string; count: number }> {
  if (!isDesktop()) throw new Error('当前不在桌面端，无法导出资产');
  return invoke<{ dir: string; count: number }>('groma_export_assets', { id });
}

export async function exportPng(id: string, suggestedName: string, dataUrl: string): Promise<string> {
  return exportFile(id, suggestedName, 'png', dataUrl);
}

export async function renameProject(id: string, name: string): Promise<void> {
  if (!isDesktop()) return;
  await invoke('groma_rename_project', { id, name });
}

export async function duplicateProject(id: string): Promise<string> {
  if (!isDesktop()) throw new Error('当前不在桌面端，无法创建副本');
  return invoke<string>('groma_duplicate_project', { id });
}

export async function trashProject(id: string): Promise<string> {
  if (!isDesktop()) throw new Error('当前不在桌面端，无法移到回收站');
  return invoke<string>('groma_trash_project', { id });
}

export async function listTrashProjects(): Promise<ProjectEntry[]> {
  if (!isDesktop()) return [];
  return invoke<ProjectEntry[]>('groma_list_trash');
}

export async function restoreTrashProject(id: string): Promise<string> {
  if (!isDesktop()) throw new Error('当前不在桌面端，无法恢复工程');
  return invoke<string>('groma_restore_trash_project', { id });
}

export async function purgeTrashProject(id: string): Promise<void> {
  if (!isDesktop()) throw new Error('当前不在桌面端，无法彻底删除工程');
  await invoke('groma_purge_trash_project', { id });
}

export async function listSnapshots(id: string): Promise<SnapshotEntry[]> {
  if (!isDesktop()) return [];
  return invoke<SnapshotEntry[]>('groma_list_snapshots', { id });
}

export async function createSnapshot(id: string): Promise<SnapshotEntry> {
  if (!isDesktop()) throw new Error('当前不在桌面端，无法保存版本');
  return invoke<SnapshotEntry>('groma_create_snapshot', { id });
}

export async function loadSnapshot(id: string, timestamp: number): Promise<GromaDoc> {
  if (!isDesktop()) throw new Error('当前不在桌面端，无法读取版本');
  const text = await invoke<string>('groma_load_snapshot', { id, timestamp });
  return deserializeDoc(text);
}

export async function restoreSnapshot(id: string, timestamp: number): Promise<GromaDoc> {
  if (!isDesktop()) throw new Error('当前不在桌面端，无法恢复版本');
  const text = await invoke<string>('groma_restore_snapshot', { id, timestamp });
  return deserializeDoc(text);
}

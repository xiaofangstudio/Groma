#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};

mod zip;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ProjectEntry {
    id: String,
    name: String,
    updated_at: u64,
    bytes: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SnapshotEntry {
    timestamp: u64,
    bytes: u64,
    /// 用户给这个版本起的名字；没命名时不下发。
    #[serde(skip_serializing_if = "Option::is_none")]
    name: Option<String>,
    /// 固定版本不参与自动清理。
    pinned: bool,
}

#[derive(Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
struct SnapshotLabel {
    #[serde(skip_serializing_if = "Option::is_none")]
    name: Option<String>,
    #[serde(default)]
    pinned: bool,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct ProjectMeta {
    format: String,
    #[serde(alias = "format_version")]
    format_version: u32,
    name: String,
    #[serde(alias = "created_at")]
    created_at: u64,
    #[serde(alias = "updated_at")]
    updated_at: u64,
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

fn projects_root() -> Result<PathBuf, String> {
    let home = std::env::var("USERPROFILE").map_err(|_| "找不到 USERPROFILE".to_string())?;
    let dir = PathBuf::from(home).join("Documents").join("Groma");
    fs::create_dir_all(&dir).map_err(|e| format!("无法创建工程目录：{e}"))?;
    Ok(dir)
}

/// 启动时先永久删掉上次 WebView2 留下的 `.tmp` 与 lockfile。
/// WebView2 自己清理这些文件时会走 Windows 回收站，积少成多；先删干净就不会再进回收站。
#[cfg(windows)]
fn purge_webview_temp() {
    let Some(local) = std::env::var_os("LOCALAPPDATA") else {
        return;
    };
    let root = PathBuf::from(local)
        .join("studio.xiaofang.groma")
        .join("EBWebView");
    if !root.is_dir() {
        return;
    }
    let mut stack = vec![root];
    while let Some(dir) = stack.pop() {
        let Ok(entries) = fs::read_dir(&dir) else {
            continue;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                stack.push(path);
                continue;
            }
            let is_tmp = path
                .extension()
                .and_then(|value| value.to_str())
                .map(|value| value.eq_ignore_ascii_case("tmp"))
                .unwrap_or(false);
            if is_tmp {
                let _ = fs::remove_file(&path);
            }
        }
    }
}

fn project_dir(id: &str) -> Result<PathBuf, String> {
    if id.is_empty()
        || id.contains("..")
        || id.contains('/')
        || id.contains('\\')
        || id.contains(':')
        || id.contains('*')
        || id.contains('?')
        || id.contains('"')
        || id.contains('<')
        || id.contains('>')
        || id.contains('|')
    {
        return Err("非法的工程 id".to_string());
    }
    Ok(projects_root()?.join(format!("{id}.groma")))
}

fn recent_hidden_path() -> Result<PathBuf, String> {
    Ok(projects_root()?.join("recent-hidden.json"))
}

fn trash_root() -> Result<PathBuf, String> {
    let dir = projects_root()?.join(".trash");
    fs::create_dir_all(&dir).map_err(|e| format!("无法创建回收站：{e}"))?;
    Ok(dir)
}

fn valid_id(id: &str) -> bool {
    !id.is_empty()
        && !id.contains("..")
        && !id.contains('/')
        && !id.contains('\\')
        && !id.contains(':')
        && !id.contains('*')
        && !id.contains('?')
        && !id.contains('"')
        && !id.contains('<')
        && !id.contains('>')
        && !id.contains('|')
}

fn trash_dir(id: &str) -> Result<PathBuf, String> {
    if !valid_id(id) {
        return Err("非法的回收站 id".to_string());
    }
    Ok(trash_root()?.join(format!("{id}.groma")))
}

fn project_entry(path: &Path, id: &str) -> ProjectEntry {
    let meta_path = path.join("project.json");
    let meta: Option<ProjectMeta> = fs::read_to_string(meta_path)
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok());
    let name = meta.as_ref().map(|m| m.name.clone()).unwrap_or(id.to_string());
    let updated_at = meta
        .as_ref()
        .map(|m| m.updated_at)
        .unwrap_or_else(|| {
            fs::metadata(path)
                .and_then(|m| m.modified())
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_millis() as u64)
                .unwrap_or(0)
        });
    let bytes = fs::metadata(path.join("scene.json"))
        .map(|m| m.len())
        .unwrap_or(0);
    ProjectEntry {
        id: id.to_string(),
        name,
        updated_at,
        bytes,
    }
}

fn read_hidden_projects() -> Vec<String> {
    let Ok(path) = recent_hidden_path() else {
        return Vec::new();
    };
    fs::read_to_string(path)
        .ok()
        .and_then(|text| serde_json::from_str::<Vec<String>>(&text).ok())
        .unwrap_or_default()
}

fn write_hidden_projects(ids: &[String]) -> Result<(), String> {
    let path = recent_hidden_path()?;
    let body = serde_json::to_vec_pretty(ids).map_err(|e| format!("整理最近工程记录失败：{e}"))?;
    // Windows 上 fs::rename 不能稳定覆盖已存在的目标；直接写这份很小的索引文件，
    // 避免第二次移除时卡在“文件已存在”，表现为按钮变灰但工程没消失。
    fs::write(&path, body).map_err(|e| format!("保存最近工程记录失败：{e}"))
}

fn hide_recent_project(id: &str) -> Result<(), String> {
    let mut ids = read_hidden_projects();
    if ids.iter().any(|x| x == id) {
        return Ok(());
    }
    ids.push(id.to_string());
    write_hidden_projects(&ids)
}

fn show_recent_project(id: &str) -> Result<(), String> {
    let ids = read_hidden_projects();
    if !ids.iter().any(|x| x == id) {
        return Ok(());
    }
    let next: Vec<String> = ids.into_iter().filter(|x| x != id).collect();
    write_hidden_projects(&next)
}

/// 把前端崩溃写进 Documents/Groma/.logs/crash.log，返回日志路径。
#[tauri::command]
fn groma_log_crash(message: String) -> Result<String, String> {
    use std::io::Write;
    let dir = projects_root()?.join(".logs");
    fs::create_dir_all(&dir).map_err(|e| format!("无法创建日志目录：{e}"))?;
    let path = dir.join("crash.log");
    let stamp = now_ms();
    let text = message.replace(['\r', '\n'], " ");
    let mut file = fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
        .map_err(|e| format!("无法写入崩溃日志：{e}"))?;
    writeln!(file, "[{stamp}] {text}").map_err(|e| format!("无法写入崩溃日志：{e}"))?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
fn groma_open_logs() -> Result<(), String> {
    let dir = projects_root()?.join(".logs");
    fs::create_dir_all(&dir).map_err(|e| format!("无法创建日志目录：{e}"))?;
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(&dir)
            .spawn()
            .map_err(|e| format!("无法打开资源管理器：{e}"))?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&dir)
            .spawn()
            .map_err(|e| format!("无法打开 Finder：{e}"))?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(&dir)
            .spawn()
            .map_err(|e| format!("无法打开文件管理器：{e}"))?;
    }
    Ok(())
}

#[tauri::command]
fn groma_reveal_project(id: String) -> Result<(), String> {
    let path = project_dir(&id)?;
    if !path.exists() {
        return Err("工程目录不存在".to_string());
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(&path)
            .spawn()
            .map_err(|e| format!("无法打开资源管理器：{e}"))?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&path)
            .spawn()
            .map_err(|e| format!("无法打开 Finder：{e}"))?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(&path)
            .spawn()
            .map_err(|e| format!("无法打开文件管理器：{e}"))?;
    }
    Ok(())
}

fn sanitize_name(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .filter(|c| !matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|'))
        .take(40)
        .collect();
    let trimmed = cleaned.trim();
    if trimmed.is_empty() {
        "未命名设计".to_string()
    } else {
        trimmed.to_string()
    }
}

fn copy_dir_all(src: &Path, dst: &Path) -> Result<(), String> {
    fs::create_dir_all(dst).map_err(|e| format!("创建副本目录失败：{e}"))?;
    for entry in fs::read_dir(src).map_err(|e| format!("读取源工程失败：{e}"))? {
        let entry = entry.map_err(|e| format!("读取源工程条目失败：{e}"))?;
        let from = entry.path();
        let to = dst.join(entry.file_name());
        if from.is_dir() {
            copy_dir_all(&from, &to)?;
        } else {
            fs::copy(&from, &to).map_err(|e| format!("复制 {} 失败：{e}", from.display()))?;
        }
    }
    Ok(())
}

fn write_atomic(path: &Path, contents: &str) -> Result<(), String> {    let tmp = path.with_extension("json.tmp");
    let backup = path.with_extension("json.bak");
    fs::write(&tmp, contents).map_err(|e| format!("写入临时文件失败：{e}"))?;
    if path.exists() {
        // 先把旧文件留成 .bak，再删旧文件换新。Windows 上 rename 不能覆盖已存在目标，
        // 原来“删掉旧文件再改名”的窗口里只要断电/崩溃，scene.json 就会直接消失。
        fs::copy(path, &backup).map_err(|e| format!("备份旧文件失败：{e}"))?;
        fs::remove_file(path).map_err(|e| format!("替换旧文件失败：{e}"))?;
    }
    fs::rename(&tmp, path).map_err(|e| format!("落盘失败：{e}"))?;
    let _ = fs::remove_file(&backup);
    Ok(())
}

fn scene_recovery_marker(dir: &Path) -> PathBuf {
    dir.join("recovery.json")
}

fn usable_scene_file(path: &Path) -> bool {
    fs::read_to_string(path)
        .ok()
        .and_then(|text| serde_json::from_str::<serde_json::Value>(&text).ok())
        .map(|value| value.is_object())
        .unwrap_or(false)
}

/// 自动保存先写 scene.json.tmp，再把旧 scene.json 换成新文件。两个动作之间崩溃时，
/// scene.json 可能消失而 tmp 已经完整；旧版本则还在 .bak。打开工程先在这里补一刀，
/// 不让用户看到“工程损坏”而其实数据都还在磁盘上。
fn recover_scene_if_needed(dir: &Path) -> bool {
    let scene = dir.join("scene.json");
    let tmp = scene.with_extension("json.tmp");
    let backup = scene.with_extension("json.bak");

    if scene.exists() && usable_scene_file(&scene) {
        // 正常落盘：tmp 是上次没走完的残留，不应优先于正式文件。
        let _ = fs::remove_file(&tmp);
        return false;
    }

    let candidate = if usable_scene_file(&tmp) {
        Some((tmp.clone(), "tmp"))
    } else if usable_scene_file(&backup) {
        Some((backup.clone(), "bak"))
    } else {
        None
    };

    let Some((source, kind)) = candidate else {
        return false;
    };
    if scene.exists() {
        // scene 存在但 JSON 坏了：保留现场，换成可用的候选，便于事后排查。
        let _ = fs::rename(&scene, scene.with_extension("json.corrupt"));
    }
    if fs::rename(&source, &scene).is_err() {
        let _ = fs::copy(&source, &scene);
        let _ = fs::remove_file(&source);
    }
    let marker = format!("{{\"source\":\"{kind}\",\"at\":{}}}", now_ms());
    let _ = fs::write(scene_recovery_marker(dir), marker);
    true
}

fn labels_path(dir: &Path) -> PathBuf {
    dir.join("snapshots").join("labels.json")
}

fn read_snapshot_labels(dir: &Path) -> std::collections::HashMap<String, SnapshotLabel> {
    fs::read_to_string(labels_path(dir))
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default()
}

fn write_snapshot_labels(
    dir: &Path,
    labels: &std::collections::HashMap<String, SnapshotLabel>,
) -> Result<(), String> {
    let snap_dir = dir.join("snapshots");
    fs::create_dir_all(&snap_dir).map_err(|e| format!("无法创建快照目录：{e}"))?;
    let json = serde_json::to_string_pretty(labels).map_err(|e| format!("序列化版本名失败：{e}"))?;
    write_atomic(&labels_path(dir), &json)
}

fn snapshot_at(dir: &Path, timestamp: u64) -> Result<(), String> {
    let scene = dir.join("scene.json");
    if !scene.exists() {
        return Ok(());
    }
    let snap_dir = dir.join("snapshots");
    fs::create_dir_all(&snap_dir).map_err(|e| format!("无法创建快照目录：{e}"))?;
    let name = format!("{}.json", timestamp);
    fs::copy(&scene, snap_dir.join(&name)).map_err(|e| format!("写快照失败：{e}"))?;
    let mut files: Vec<PathBuf> = fs::read_dir(&snap_dir)
        .map_err(|e| format!("读取快照目录失败：{e}"))?
        .filter_map(|entry| entry.ok().map(|e| e.path()))
        .filter(|p| p.extension().map(|x| x == "json").unwrap_or(false))
        .collect();
    files.sort();
    let labels = read_snapshot_labels(dir);
    let is_pinned = |path: &PathBuf| {
        path.file_stem()
            .and_then(|x| x.to_str())
            .and_then(|stem| labels.get(stem))
            .map(|label| label.pinned)
            .unwrap_or(false)
    };
    // 固定（命名）版本先保住，只从最旧的非固定版本开始淘汰。
    while files.len() > 20 {
        match files.iter().find(|path| !is_pinned(path)).cloned() {
            Some(old) => {
                let _ = fs::remove_file(&old);
                files.retain(|path| path != &old);
            }
            None => break,
        }
    }
    Ok(())
}

fn snapshot(dir: &Path) -> Result<(), String> {
    snapshot_at(dir, now_ms())
}

#[tauri::command]
fn groma_create_project(name: String) -> Result<String, String> {
    let root = projects_root()?;
    let base_name = sanitize_name(&name);
    let mut id = base_name.clone();
    let mut n = 2;
    while root.join(format!("{id}.groma")).exists() {
        id = format!("{base_name}-{n}");
        n += 1;
    }

    let dir = root.join(format!("{id}.groma"));
    fs::create_dir_all(dir.join("assets")).map_err(|e| format!("创建工程失败：{e}"))?;
    fs::create_dir_all(dir.join("snapshots")).map_err(|e| format!("创建快照目录失败：{e}"))?;

    let now = now_ms();
    let meta = ProjectMeta {
        format: "groma".to_string(),
        format_version: 1,
        name: base_name,
        created_at: now,
        updated_at: now,
    };
    let meta_json = serde_json::to_string_pretty(&meta).map_err(|e| e.to_string())?;
    write_atomic(&dir.join("project.json"), &meta_json)?;
    Ok(id)
}

#[tauri::command]
fn groma_duplicate_project(id: String) -> Result<String, String> {
    let root = projects_root()?;
    let source = project_dir(&id)?;
    if !source.is_dir() {
        return Err("工程不存在".to_string());
    }
    let meta_text = fs::read_to_string(source.join("project.json"))
        .map_err(|e| format!("读取工程元数据失败：{e}"))?;
    let meta: ProjectMeta =
        serde_json::from_str(&meta_text).map_err(|e| format!("工程元数据损坏：{e}"))?;
    let base_name = sanitize_name(&format!("{} 副本", meta.name));
    let mut new_id = base_name.clone();
    let mut n = 2;
    while root.join(format!("{new_id}.groma")).exists() {
        new_id = format!("{base_name}-{n}");
        n += 1;
    }
    let destination = root.join(format!("{new_id}.groma"));
    copy_dir_all(&source, &destination)?;
    let now = now_ms();
    let copied = ProjectMeta {
        format: "groma".to_string(),
        format_version: meta.format_version,
        name: base_name,
        created_at: now,
        updated_at: now,
    };
    let copied_json = serde_json::to_string_pretty(&copied).map_err(|e| e.to_string())?;
    write_atomic(&destination.join("project.json"), &copied_json)?;
    // 场景标题也跟着副本名走，打开副本时顶栏不会还显示原工程名。
    let scene_path = destination.join("scene.json");
    if let Ok(scene_text) = fs::read_to_string(&scene_path) {
        if let Ok(mut scene) = serde_json::from_str::<serde_json::Value>(&scene_text) {
            if let Some(object) = scene.as_object_mut() {
                object.insert("name".to_string(), serde_json::Value::String(copied.name.clone()));
                if let Ok(scene_json) = serde_json::to_string(&scene) {
                    write_atomic(&scene_path, &scene_json)?;
                }
            }
        }
    }
    Ok(new_id)
}

#[tauri::command]
fn groma_save_project(id: String, scene_json: String, snapshot_before: Option<bool>) -> Result<(), String> {
    let dir = project_dir(&id)?;
    if !dir.exists() {
        return Err("工程不存在".to_string());
    }
    let value: serde_json::Value =
        serde_json::from_str(&scene_json).map_err(|e| format!("场景 JSON 无效：{e}"))?;
    if !value.is_object() {
        return Err("场景 JSON 必须是对象".to_string());
    }

    // 内容没变就不再留新快照：恢复版本后紧接着的一次自动保存、以及重复保存，
    // 不应该把同一份场景再记一遍版本。
    let unchanged = fs::read_to_string(dir.join("scene.json"))
        .map(|current| current == scene_json)
        .unwrap_or(false);
    if snapshot_before.unwrap_or(true) && !unchanged {
        snapshot(&dir)?;
    }
    write_atomic(&dir.join("scene.json"), &scene_json)?;

    let meta_path = dir.join("project.json");
    // 元数据损坏不应该连累场景落盘：能解析就沿用原名，解析不了就按目录名重建。
    let mut meta = fs::read_to_string(&meta_path)
        .ok()
        .and_then(|text| serde_json::from_str::<ProjectMeta>(&text).ok())
        .unwrap_or_else(|| ProjectMeta {
            format: "groma".to_string(),
            format_version: 1,
            name: id.clone(),
            created_at: now_ms(),
            updated_at: now_ms(),
        });
    meta.updated_at = now_ms();
    let meta_json = serde_json::to_string_pretty(&meta).map_err(|e| e.to_string())?;
    write_atomic(&meta_path, &meta_json)?;
    Ok(())
}

#[tauri::command]
fn groma_load_project(id: String) -> Result<String, String> {
    let dir = project_dir(&id)?;
    let scene = dir.join("scene.json");
    recover_scene_if_needed(&dir);
    if !scene.exists() {
        return Err("工程还没有场景文件".to_string());
    }
    // 真正打开过就重新回到最近列表，避免「移除」变成找不到的永久隐藏。
    let _ = show_recent_project(&id);
    fs::read_to_string(scene).map_err(|e| format!("读取工程失败：{e}"))
}

/// 读取并消费“这次打开是从崩溃残留里恢复的”标记；前端只提示一次。
#[tauri::command]
fn groma_consume_recovery(id: String) -> Result<bool, String> {
    let dir = project_dir(&id)?;
    let marker = scene_recovery_marker(&dir);
    if marker.exists() {
        let _ = fs::remove_file(&marker);
        Ok(true)
    } else {
        Ok(false)
    }
}

fn snapshot_path(dir: &Path, timestamp: u64) -> Result<PathBuf, String> {
    let path = dir.join("snapshots").join(format!("{timestamp}.json"));
    if !path.is_file() {
        return Err("这个版本不存在或已被清理".to_string());
    }
    Ok(path)
}

fn read_snapshot(dir: &Path, timestamp: u64) -> Result<String, String> {
    let path = snapshot_path(dir, timestamp)?;
    let text = fs::read_to_string(path).map_err(|e| format!("读取版本失败：{e}"))?;
    let value: serde_json::Value =
        serde_json::from_str(&text).map_err(|e| format!("版本 JSON 损坏：{e}"))?;
    if !value.is_object() {
        return Err("版本内容不是场景对象".to_string());
    }
    Ok(text)
}

#[tauri::command]
fn groma_list_snapshots(id: String) -> Result<Vec<SnapshotEntry>, String> {
    let dir = project_dir(&id)?;
    let snap_dir = dir.join("snapshots");
    if !snap_dir.exists() {
        return Ok(Vec::new());
    }
    let mut out = Vec::new();
    let labels = read_snapshot_labels(&dir);
    for entry in fs::read_dir(&snap_dir).map_err(|e| format!("读取版本目录失败：{e}"))? {
        let entry = match entry {
            Ok(e) => e,
            Err(_) => continue,
        };
        let path = entry.path();
        if !path.is_file() || path.extension().and_then(|x| x.to_str()) != Some("json") {
            continue;
        }
        let timestamp = match path.file_stem().and_then(|x| x.to_str()).and_then(|x| x.parse::<u64>().ok()) {
            Some(value) => value,
            None => continue,
        };
        let bytes = fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
        let label = labels.get(&timestamp.to_string());
        out.push(SnapshotEntry {
            timestamp,
            bytes,
            name: label.and_then(|item| item.name.clone()),
            pinned: label.map(|item| item.pinned).unwrap_or(false),
        });
    }
    out.sort_by(|a, b| b.timestamp.cmp(&a.timestamp));
    Ok(out)
}

#[tauri::command]
fn groma_label_snapshot(
    id: String,
    timestamp: u64,
    name: Option<String>,
    pinned: bool,
) -> Result<(), String> {
    let dir = project_dir(&id)?;
    snapshot_path(&dir, timestamp)?;
    let mut labels = read_snapshot_labels(&dir);
    let key = timestamp.to_string();
    let trimmed = name
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());
    if trimmed.is_none() && !pinned {
        labels.remove(&key);
    } else {
        labels.insert(key, SnapshotLabel { name: trimmed, pinned });
    }
    write_snapshot_labels(&dir, &labels)
}

#[tauri::command]
fn groma_create_snapshot(id: String) -> Result<SnapshotEntry, String> {
    let dir = project_dir(&id)?;
    if !dir.join("scene.json").exists() {
        return Err("工程还没有可保存的内容".to_string());
    }
    let timestamp = now_ms();
    snapshot_at(&dir, timestamp)?;
    let bytes = fs::metadata(dir.join("snapshots").join(format!("{timestamp}.json")))
        .map(|m| m.len())
        .unwrap_or(0);
    Ok(SnapshotEntry { timestamp, bytes, name: None, pinned: false })
}

#[tauri::command]
fn groma_load_snapshot(id: String, timestamp: u64) -> Result<String, String> {
    let dir = project_dir(&id)?;
    read_snapshot(&dir, timestamp)
}

#[tauri::command]
fn groma_restore_snapshot(id: String, timestamp: u64) -> Result<String, String> {
    let dir = project_dir(&id)?;
    let text = read_snapshot(&dir, timestamp)?;
    // 恢复前把当前场景也留一份，回滚本身可以再回滚。
    snapshot(&dir)?;
    write_atomic(&dir.join("scene.json"), &text)?;
    let meta_path = dir.join("project.json");
    if let Ok(meta_text) = fs::read_to_string(&meta_path) {
        if let Ok(mut meta) = serde_json::from_str::<ProjectMeta>(&meta_text) {
            meta.updated_at = now_ms();
            if let Ok(meta_json) = serde_json::to_string_pretty(&meta) {
                let _ = write_atomic(&meta_path, &meta_json);
            }
        }
    }
    Ok(text)
}

#[tauri::command]
fn groma_list_projects() -> Result<Vec<ProjectEntry>, String> {
    let root = projects_root()?;
    let hidden = read_hidden_projects();
    let mut out = Vec::new();
    for entry in fs::read_dir(root).map_err(|e| format!("读取工程目录失败：{e}"))? {
        let entry = match entry {
            Ok(e) => e,
            Err(_) => continue,
        };
        let path = entry.path();
        if !path.is_dir() {
            continue;
        }
        if path.extension().and_then(|x| x.to_str()) != Some("groma") {
            continue;
        }
        let id = match path.file_stem().and_then(|x| x.to_str()) {
            Some(s) => s.to_string(),
            None => continue,
        };
        if hidden.iter().any(|x| x == &id) {
            continue;
        }
        let meta_path = path.join("project.json");
        let meta: Option<ProjectMeta> = fs::read_to_string(meta_path)
            .ok()
            .and_then(|text| serde_json::from_str(&text).ok());
        let name = meta.as_ref().map(|m| m.name.clone()).unwrap_or(id.clone());
        let updated_at = meta
            .as_ref()
            .map(|m| m.updated_at)
            .unwrap_or_else(|| {
                fs::metadata(&path)
                    .and_then(|m| m.modified())
                    .ok()
                    .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                    .map(|d| d.as_millis() as u64)
                    .unwrap_or(0)
            });
        let bytes = fs::metadata(path.join("scene.json"))
            .map(|m| m.len())
            .unwrap_or(0);
        out.push(ProjectEntry {
            id,
            name,
            updated_at,
            bytes,
        });
    }
    out.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
    Ok(out)
}

#[tauri::command]
fn groma_hide_recent_project(id: String) -> Result<(), String> {
    let dir = project_dir(&id)?;
    if !dir.is_dir() {
        return Err("工程不存在".to_string());
    }
    // 只从最近列表移除，工程目录、场景和快照都原地保留。
    hide_recent_project(&id)
}

#[tauri::command]
fn groma_restore_recent_project(id: String) -> Result<(), String> {
    let dir = project_dir(&id)?;
    if !dir.is_dir() {
        return Err("工程不存在".to_string());
    }
    show_recent_project(&id)
}

#[tauri::command]
fn groma_trash_project(id: String) -> Result<String, String> {
    let source = project_dir(&id)?;
    if !source.is_dir() {
        return Err("工程不存在".to_string());
    }
    let root = trash_root()?;
    let mut trash_id = id.clone();
    let mut destination = root.join(format!("{trash_id}.groma"));
    if destination.exists() {
        trash_id = format!("{id}-{}", now_ms());
        destination = root.join(format!("{trash_id}.groma"));
    }
    fs::rename(&source, &destination).map_err(|e| format!("移到回收站失败：{e}"))?;
    let _ = show_recent_project(&id);
    Ok(trash_id)
}

#[tauri::command]
fn groma_list_trash() -> Result<Vec<ProjectEntry>, String> {
    let root = trash_root()?;
    let mut out = Vec::new();
    for entry in fs::read_dir(root).map_err(|e| format!("读取回收站失败：{e}"))? {
        let entry = match entry {
            Ok(e) => e,
            Err(_) => continue,
        };
        let path = entry.path();
        if !path.is_dir() || path.extension().and_then(|x| x.to_str()) != Some("groma") {
            continue;
        }
        let Some(id) = path.file_stem().and_then(|x| x.to_str()) else {
            continue;
        };
        out.push(project_entry(&path, id));
    }
    out.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
    Ok(out)
}

#[tauri::command]
fn groma_restore_trash_project(id: String) -> Result<String, String> {
    let source = trash_dir(&id)?;
    if !source.is_dir() {
        return Err("回收站里没有这个工程".to_string());
    }
    let root = projects_root()?;
    let mut restore_id = id.clone();
    let mut destination = root.join(format!("{restore_id}.groma"));
    let mut n = 2;
    while destination.exists() {
        restore_id = format!("{id}-{n}");
        destination = root.join(format!("{restore_id}.groma"));
        n += 1;
    }
    fs::rename(&source, &destination).map_err(|e| format!("恢复工程失败：{e}"))?;
    let _ = show_recent_project(&restore_id);
    Ok(restore_id)
}

#[tauri::command]
fn groma_purge_trash_project(id: String) -> Result<(), String> {
    let dir = trash_dir(&id)?;
    if !dir.is_dir() {
        return Err("回收站里没有这个工程".to_string());
    }
    fs::remove_dir_all(&dir).map_err(|e| format!("彻底删除失败：{e}"))
}

#[tauri::command]
fn groma_rename_project(id: String, name: String) -> Result<(), String> {
    let dir = project_dir(&id)?;
    let meta_path = dir.join("project.json");
    if !meta_path.exists() {
        return Err("工程不存在".to_string());
    }
    let mut meta: ProjectMeta =
        serde_json::from_str(&fs::read_to_string(&meta_path).map_err(|e| format!("读取工程元数据失败：{e}"))?)
            .map_err(|e| format!("工程元数据损坏：{e}"))?;
    meta.name = sanitize_name(&name);
    meta.updated_at = now_ms();
    let meta_json = serde_json::to_string_pretty(&meta).map_err(|e| e.to_string())?;
    write_atomic(&meta_path, &meta_json)
}

#[tauri::command]
fn groma_export_png(id: String, suggested_name: String, data_url: String) -> Result<String, String> {
    let dir = project_dir(&id)?;
    if !dir.exists() {
        return Err("工程不存在".to_string());
    }
    let payload = data_url
        .strip_prefix("data:image/png;base64,")
        .ok_or_else(|| "导出数据不是 PNG".to_string())?;
    if payload.len() > 64_000_000 {
        return Err("导出图片过大".to_string());
    }
    let bytes = STANDARD
        .decode(payload)
        .map_err(|e| format!("PNG 数据损坏：{e}"))?;
    if bytes.len() > 48_000_000 {
        return Err("导出图片超过 48MB".to_string());
    }

    let exports = dir.join("exports");
    fs::create_dir_all(&exports).map_err(|e| format!("无法创建导出目录：{e}"))?;
    let base = sanitize_name(&suggested_name);
    let mut file_name = format!("{base}.png");
    let mut n = 2;
    while exports.join(&file_name).exists() {
        file_name = format!("{base}-{n}.png");
        n += 1;
    }
    let path = exports.join(&file_name);
    fs::write(&path, &bytes).map_err(|e| format!("写入 PNG 失败：{e}"))?;
    Ok(path.to_string_lossy().to_string())
}

fn normalize_export_ext(extension: &str) -> Result<&'static str, String> {
    match extension {
        "png" => Ok("png"),
        "jpg" | "jpeg" => Ok("jpg"),
        "webp" => Ok("webp"),
        "svg" => Ok("svg"),
        "html" => Ok("html"),
        "pdf" => Ok("pdf"),
        "css" => Ok("css"),
        "json" => Ok("json"),
        "csv" => Ok("csv"),
        "zip" => Ok("zip"),
        _ => Err("不支持的导出格式".to_string()),
    }
}

fn decode_export_payload(ext: &str, payload: String) -> Result<Vec<u8>, String> {
    if matches!(ext, "svg" | "html" | "css" | "json" | "csv") {
        if payload.len() > 32_000_000 {
            return Err(format!("{ext} 内容过大"));
        }
        return Ok(payload.into_bytes());
    }
    let prefix = if ext == "png" {
        "data:image/png;base64,"
    } else if ext == "jpg" {
        "data:image/jpeg;base64,"
    } else if ext == "webp" {
        "data:image/webp;base64,"
    } else {
        "data:application/pdf;base64,"
    };
    let encoded = payload
        .strip_prefix(prefix)
        .ok_or_else(|| format!("导出数据不是 {ext}"))?;
    if encoded.len() > 64_000_000 {
        return Err("导出图片过大".to_string());
    }
    STANDARD
        .decode(encoded)
        .map_err(|e| format!("{ext} 数据损坏：{e}"))
}

#[tauri::command]
fn groma_export_file(
    id: String,
    suggested_name: String,
    extension: String,
    payload: String,
) -> Result<String, String> {
    let dir = project_dir(&id)?;
    if !dir.exists() {
        return Err("工程不存在".to_string());
    }
    let ext = normalize_export_ext(&extension)?;
    let bytes = decode_export_payload(ext, payload)?;
    if bytes.len() > 48_000_000 {
        return Err("导出文件超过 48MB".to_string());
    }

    let exports = dir.join("exports");
    fs::create_dir_all(&exports).map_err(|e| format!("无法创建导出目录：{e}"))?;
    let base = sanitize_name(&suggested_name);
    let mut file_name = format!("{base}.{ext}");
    let mut n = 2;
    while exports.join(&file_name).exists() {
        file_name = format!("{base}-{n}.{ext}");
        n += 1;
    }
    let path = exports.join(&file_name);
    fs::write(&path, &bytes).map_err(|e| format!("写入 {ext} 失败：{e}"))?;
    Ok(path.to_string_lossy().to_string())
}

/** 只允许 http(s)/mailto 链接交给系统浏览器，拒绝本地路径与命令行注入。 */
#[tauri::command]
fn groma_open_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if trimmed.len() > 2048 {
        return Err("链接过长".to_string());
    }
    let lower = trimmed.to_ascii_lowercase();
    if !(lower.starts_with("https://") || lower.starts_with("http://") || lower.starts_with("mailto:")) {
        return Err("只支持 http(s):// 或 mailto: 链接".to_string());
    }
    if trimmed.chars().any(|c| c.is_control()) {
        return Err("链接包含非法字符".to_string());
    }
    #[cfg(target_os = "windows")]
    Command::new("rundll32")
        .args(["url.dll,FileProtocolHandler", trimmed])
        .spawn()
        .map_err(|e| format!("打开链接失败：{e}"))?;
    #[cfg(target_os = "macos")]
    Command::new("open").arg(trimmed).spawn().map_err(|e| format!("打开链接失败：{e}"))?;
    #[cfg(all(unix, not(target_os = "macos")))]
    Command::new("xdg-open").arg(trimmed).spawn().map_err(|e| format!("打开链接失败：{e}"))?;
    Ok(())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ExportedAssets {
    dir: String,
    count: usize,
}

/** 把工程 assets 目录里的原图复制到 exports/assets，供交付/外部使用。 */
#[tauri::command]
fn groma_export_assets(id: String) -> Result<ExportedAssets, String> {
    let dir = project_dir(&id)?;
    if !dir.exists() {
        return Err("工程不存在".to_string());
    }
    let assets = dir.join("assets");
    let out = dir.join("exports").join("assets");
    fs::create_dir_all(&out).map_err(|e| format!("无法创建资产导出目录：{e}"))?;
    let mut count = 0usize;
    if assets.is_dir() {
        for entry in fs::read_dir(&assets).map_err(|e| format!("读取资产目录失败：{e}"))? {
            let entry = entry.map_err(|e| format!("读取资产失败：{e}"))?;
            let path = entry.path();
            if !path.is_file() {
                continue;
            }
            let Some(name) = path.file_name().and_then(|x| x.to_str()) else { continue };
            let stem = path.file_stem().and_then(|x| x.to_str()).unwrap_or("asset");
            let ext = path.extension().and_then(|x| x.to_str()).unwrap_or("");
            let base = sanitize_name(stem);
            let mut file_name = if ext.is_empty() { base.clone() } else { format!("{base}.{ext}") };
            let mut n = 2;
            while out.join(&file_name).exists() {
                file_name = if ext.is_empty() { format!("{base}-{n}") } else { format!("{base}-{n}.{ext}") };
                n += 1;
            }
            fs::copy(&path, out.join(&file_name)).map_err(|e| format!("复制 {name} 失败：{e}"))?;
            count += 1;
        }
    }
    Ok(ExportedAssets { dir: out.to_string_lossy().to_string(), count })
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ZipExportEntry {
    name: String,
    extension: String,
    payload: String,
}

#[tauri::command]
fn groma_export_zip(
    id: String,
    suggested_name: String,
    entries: Vec<ZipExportEntry>,
) -> Result<String, String> {
    let dir = project_dir(&id)?;
    if !dir.exists() {
        return Err("工程不存在".to_string());
    }
    if entries.is_empty() {
        return Err("ZIP 里没有文件".to_string());
    }
    if entries.len() > 1000 {
        return Err("ZIP 文件数超过 1000".to_string());
    }
    let mut decoded: Vec<(String, Vec<u8>)> = Vec::with_capacity(entries.len());
    let mut used: HashSet<String> = HashSet::new();
    for entry in entries {
        let ext = normalize_export_ext(&entry.extension)?;
        if ext == "zip" {
            return Err("ZIP 里不能再放 ZIP".to_string());
        }
        let bytes = decode_export_payload(ext, entry.payload)?;
        let base = sanitize_name(&entry.name);
        let mut file_name = format!("{base}.{ext}");
        let mut n = 2;
        while used.contains(&file_name) {
            file_name = format!("{base}-{n}.{ext}");
            n += 1;
        }
        used.insert(file_name.clone());
        decoded.push((file_name, bytes));
    }
    let refs: Vec<zip::ZipEntry<'_>> = decoded
        .iter()
        .map(|(name, bytes)| zip::ZipEntry { name, bytes })
        .collect();

    let exports = dir.join("exports");
    fs::create_dir_all(&exports).map_err(|e| format!("无法创建导出目录：{e}"))?;
    let base = sanitize_name(&suggested_name);
    let mut file_name = format!("{base}.zip");
    let mut n = 2;
    while exports.join(&file_name).exists() {
        file_name = format!("{base}-{n}.zip");
        n += 1;
    }
    let path = exports.join(&file_name);
    zip::write_zip(&path, &refs)?;
    Ok(path.to_string_lossy().to_string())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AssetFileInfo {
    file: String,
    mime: String,
    bytes: u64,
}

fn asset_extension(mime: &str) -> Result<&'static str, String> {
    match mime {
        "image/png" => Ok("png"),
        "image/jpeg" => Ok("jpg"),
        "image/webp" => Ok("webp"),
        _ => Err("只支持 PNG / JPG / WebP 图片".to_string()),
    }
}

fn asset_mime(ext: &str) -> Result<&'static str, String> {
    match ext {
        "png" => Ok("image/png"),
        "jpg" | "jpeg" => Ok("image/jpeg"),
        "webp" => Ok("image/webp"),
        _ => Err("不支持的图片扩展名".to_string()),
    }
}

fn asset_path(dir: &Path, file: &str) -> Result<PathBuf, String> {
    if file.contains("..") || file.contains('\\') || file.contains(':') {
        return Err("非法的资产路径".to_string());
    }
    let rel = Path::new(file);
    let mut parts = rel.components();
    let first = parts.next();
    let second = parts.next();
    let third = parts.next();
    if !matches!(first, Some(std::path::Component::Normal(value)) if value == std::ffi::OsStr::new("assets"))
        || !matches!(second, Some(std::path::Component::Normal(_)))
        || third.is_some()
    {
        return Err("资产路径必须是 assets/文件名".to_string());
    }
    Ok(dir.join(rel))
}

#[tauri::command]
fn groma_write_asset(
    id: String,
    file_name: String,
    mime: String,
    data_base64: String,
) -> Result<AssetFileInfo, String> {
    let dir = project_dir(&id)?;
    if !dir.exists() {
        return Err("工程不存在".to_string());
    }
    let ext = asset_extension(&mime)?;
    let encoded = data_base64
        .rsplit_once(',')
        .map(|(_, value)| value)
        .unwrap_or(&data_base64);
    if encoded.len() > 90_000_000 {
        return Err("图片超过 64MB".to_string());
    }
    let bytes = STANDARD
        .decode(encoded)
        .map_err(|error| format!("图片数据损坏：{error}"))?;
    if bytes.len() > 64_000_000 {
        return Err("图片超过 64MB".to_string());
    }
    let magic_ok = match mime.as_str() {
        "image/png" => bytes.starts_with(b"\x89PNG\r\n\x1a\n"),
        "image/jpeg" => bytes.starts_with(b"\xFF\xD8\xFF"),
        "image/webp" => bytes.len() >= 12 && &bytes[..4] == b"RIFF" && &bytes[8..12] == b"WEBP",
        _ => false,
    };
    if !magic_ok {
        return Err("图片内容与声明格式不一致".to_string());
    }

    let assets = dir.join("assets");
    fs::create_dir_all(&assets).map_err(|error| format!("无法创建图片目录：{error}"))?;
    // 内容相同的图片直接复用已有文件，避免同一张图反复拖入把工程撑胖。
    if let Ok(entries) = fs::read_dir(&assets) {
        for entry in entries.flatten() {
            let existing = entry.path();
            if !existing.is_file() {
                continue;
            }
            let same_ext = existing
                .extension()
                .and_then(|value| value.to_str())
                .map(|value| value.eq_ignore_ascii_case(ext))
                .unwrap_or(false);
            if !same_ext {
                continue;
            }
            let Ok(meta) = entry.metadata() else { continue };
            if meta.len() != bytes.len() as u64 {
                continue;
            }
            let Ok(content) = fs::read(&existing) else { continue };
            if content == bytes {
                let file_name = existing
                    .file_name()
                    .and_then(|value| value.to_str())
                    .unwrap_or_default()
                    .to_string();
                return Ok(AssetFileInfo {
                    file: format!("assets/{file_name}"),
                    mime,
                    bytes: bytes.len() as u64,
                });
            }
        }
    }
    let raw_name = Path::new(&file_name)
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("图片");
    let base = sanitize_name(raw_name);
    let mut name = format!("{base}.{ext}");
    let mut index = 2;
    while assets.join(&name).exists() {
        name = format!("{base}-{index}.{ext}");
        index += 1;
    }
    let path = assets.join(&name);
    fs::write(&path, &bytes).map_err(|error| format!("写入图片失败：{error}"))?;
    Ok(AssetFileInfo {
        file: format!("assets/{name}"),
        mime,
        bytes: bytes.len() as u64,
    })
}

#[tauri::command]
fn groma_read_text_file(path: String) -> Result<String, String> {
    let file = PathBuf::from(&path);
    if !file.is_file() {
        return Err("文件不存在".to_string());
    }
    let ext = file
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if !matches!(ext.as_str(), "svg" | "txt" | "md") {
        return Err("只支持拖入 SVG / TXT / Markdown 文本文件".to_string());
    }
    let meta = fs::metadata(&file).map_err(|error| format!("读取文件信息失败：{error}"))?;
    if meta.len() > 4_000_000 {
        return Err("文本文件超过 4MB".to_string());
    }
    fs::read_to_string(&file).map_err(|error| format!("读取文本失败：{error}"))
}

#[tauri::command]
fn groma_read_asset(id: String, file: String) -> Result<String, String> {
    let dir = project_dir(&id)?;
    if !dir.exists() {
        return Err("工程不存在".to_string());
    }
    let path = asset_path(&dir, &file)?;
    if !path.exists() {
        return Err(format!("图片资产不存在：{file}"));
    }
    let bytes = fs::read(&path).map_err(|error| format!("读取图片失败：{error}"))?;
    if bytes.len() > 64_000_000 {
        return Err("图片超过 64MB".to_string());
    }
    let ext = path
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    let mime = asset_mime(&ext)?;
    Ok(format!(
        "data:{mime};base64,{}",
        STANDARD.encode(bytes)
    ))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct HandoffInfo {
    target: String,
    exe: String,
    file: String,
}

struct HandoffSpec {
    label: &'static str,
    env_keys: &'static [&'static str],
    rel_paths: &'static [&'static str],
    bare_names: &'static [&'static str],
}

const STRATA_ENV: &[&str] = &["GROMA_STRATA_EXE", "STRATA_EXE"];
const VEXA_ENV: &[&str] = &["GROMA_VEXA_EXE", "VEXA_EXE"];
const STRATA_REL: &[&str] = &[
    "Strata/Strata.exe",
    "Strata/release/Strata.exe",
    "Strata/src-tauri/target/release/strata.exe",
    "Strata/src-tauri/target/release/Strata.exe",
];
const VEXA_REL: &[&str] = &[
    "Vexa/release/Vexa.exe",
    "Vexa/release/vexa.exe",
    "Vexa/src-tauri/target/release/vexa.exe",
    "Vexa/src-tauri/target/release/Vexa.exe",
];
const STRATA_NAMES: &[&str] = &["Strata.exe"];
const VEXA_NAMES: &[&str] = &["Vexa.exe", "vexa.exe"];

fn handoff_spec(target: &str) -> Result<HandoffSpec, String> {
    match target.trim().to_ascii_lowercase().as_str() {
        "strata" => Ok(HandoffSpec {
            label: "Strata",
            env_keys: STRATA_ENV,
            rel_paths: STRATA_REL,
            bare_names: STRATA_NAMES,
        }),
        "vexa" => Ok(HandoffSpec {
            label: "Vexa",
            env_keys: VEXA_ENV,
            rel_paths: VEXA_REL,
            bare_names: VEXA_NAMES,
        }),
        _ => Err("不支持的交接目标".to_string()),
    }
}

fn find_handoff_exe(spec: &HandoffSpec) -> Result<PathBuf, String> {
    for key in spec.env_keys {
        if let Ok(raw) = std::env::var(key) {
            let path = PathBuf::from(raw.trim().trim_matches('"'));
            if path.is_file() {
                return Ok(path);
            }
        }
    }

    let mut candidates = Vec::new();
    if let Ok(current) = std::env::current_exe() {
        let mut dir = current.parent();
        for _ in 0..8 {
            let Some(base) = dir else { break };
            for rel in spec.rel_paths {
                candidates.push(base.join(rel));
            }
            for name in spec.bare_names {
                candidates.push(base.join(name));
            }
            dir = base.parent();
        }
    }
    if let Ok(local) = std::env::var("LOCALAPPDATA") {
        let programs = PathBuf::from(local).join("Programs");
        for name in spec.bare_names {
            candidates.push(programs.join(spec.label).join(name));
        }
    }
    if let Ok(program_files) = std::env::var("PROGRAMFILES") {
        let base = PathBuf::from(program_files);
        for name in spec.bare_names {
            candidates.push(base.join(spec.label).join(name));
        }
    }
    if let Ok(path) = std::env::var("PATH") {
        for dir in std::env::split_paths(&path) {
            for name in spec.bare_names {
                candidates.push(dir.join(name));
            }
        }
    }

    for path in candidates {
        if path.is_file() {
            return Ok(path);
        }
    }
    Err(format!(
        "没找到 {}。请把 {} 指向发布版，或把 {} 放在 Groma 同级目录。",
        spec.label, spec.env_keys[0], spec.label
    ))
}

#[tauri::command]
fn groma_open_in_app(target: String, file: String) -> Result<HandoffInfo, String> {
    let spec = handoff_spec(&target)?;
    let target_key = target.trim().to_ascii_lowercase();
    let file_path = PathBuf::from(file.trim().trim_matches('"'));
    if !file_path.is_file() {
        return Err("导出文件不存在，无法交给外部应用".to_string());
    }
    let ext = file_path
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    let allowed = match target_key.as_str() {
        "strata" => matches!(ext.as_str(), "png" | "jpg" | "jpeg"),
        "vexa" => ext == "svg",
        _ => false,
    };
    if !allowed {
        return Err(format!(
            "{} 不能接收 .{}；PNG/JPG 交给 Strata，SVG 交给 Vexa。",
            spec.label, ext
        ));
    }

    let exe = find_handoff_exe(&spec)?;
    let mut command = Command::new(&exe);
    command.arg(&file_path);
    if let Some(parent) = exe.parent() {
        command.current_dir(parent);
    }
    #[cfg(windows)]
    command.creation_flags(0x0800_0000);
    command
        .spawn()
        .map_err(|e| format!("启动 {} 失败：{e}", spec.label))?;
    Ok(HandoffInfo {
        target: target_key,
        exe: exe.to_string_lossy().to_string(),
        file: file_path.to_string_lossy().to_string(),
    })
}

/// 交接进来的图片：路径 -> 字节，前端据此构造 File 走既有 importImageAsset。
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct HandoffImage {
    name: String,
    mime: String,
    base64: String,
    bytes: u64,
}

/// 读取外部软件（Strata）处理好后送来的图片。
///
/// 只认位图扩展名 + 48MB 上限，和前端 importImageAsset 的口径一致；
/// 路径必须是真实文件，不能拿目录或工程包混进来。
#[tauri::command]
fn groma_read_handoff_image(path: String) -> Result<HandoffImage, String> {
    let file = PathBuf::from(path.trim().trim_matches('"'));
    if !file.is_file() {
        return Err("交接图片不存在".to_string());
    }
    let ext = file
        .extension()
        .and_then(|v| v.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    let mime = match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        _ => return Err(format!("Groma 只接收 PNG / JPG / WebP，收到 .{ext}")),
    };
    let meta = fs::metadata(&file).map_err(|e| format!("读取图片属性失败：{e}"))?;
    if meta.len() > 48_000_000 {
        return Err("交接图片超过 48MB，请压缩后再送".to_string());
    }
    let bytes = fs::read(&file).map_err(|e| format!("读取交接图片失败：{e}"))?;
    let size = bytes.len() as u64;
    let name = file
        .file_name()
        .map(|v| v.to_string_lossy().into_owned())
        .unwrap_or_else(|| "交接图片.png".to_string());
    Ok(HandoffImage {
        name,
        mime: mime.to_string(),
        base64: STANDARD.encode(bytes),
        bytes: size,
    })
}

#[derive(Serialize, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
struct LaunchInfo {
    mode: String,
    project_id: Option<String>,
    /** Strata 送来的图片路径，带 --import-image 时非空。 */
    files: Vec<String>,
}

/// 纯解析：把命令行参数变成启动意图，便于单测钉死优先级与多图参数。
fn parse_launch_args(args: &[String]) -> LaunchInfo {
    let mut project_id = None;
    let mut wants_new = false;
    let mut files: Vec<String> = Vec::new();
    let mut i = 0;
    while i < args.len() {
        if args[i] == "--new" || args[i] == "-n" {
            wants_new = true;
        } else if args[i] == "--open" {
            project_id = args.get(i + 1).cloned();
            i += 1;
        } else if args[i] == "--import-image" || args[i] == "--import" {
            // 支持重复参数送多张；空路径直接忽略，不让坏参数把启动流程带歪。
            if let Some(path) = args.get(i + 1) {
                if !path.trim().is_empty() {
                    files.push(path.trim().trim_matches('"').to_string());
                }
                i += 1;
            }
        }
        i += 1;
    }
    let mode = if !files.is_empty() {
        "importImage"
    } else if wants_new {
        "new"
    } else if project_id.is_some() {
        "open"
    } else {
        "welcome"
    };
    LaunchInfo {
        mode: mode.to_string(),
        project_id,
        files,
    }
}

#[tauri::command]
fn launch_mode() -> LaunchInfo {
    let args: Vec<String> = std::env::args().skip(1).collect();
    parse_launch_args(&args)
}

/// 应用整棵进程树的常驻内存（RSS，含 WebView2 子进程），单位 MB；读不到返回 0，前端不显示。
#[tauri::command]
fn process_memory_mb() -> u64 {
    use sysinfo::ProcessesToUpdate;
    use sysinfo::System;
    let Ok(root) = sysinfo::get_current_pid() else {
        return 0;
    };
    let mut system = System::new();
    system.refresh_processes(ProcessesToUpdate::All, true);
    let mut members = vec![root];
    loop {
        let mut grew = false;
        for (pid, proc_) in system.processes() {
            if members.contains(pid) {
                continue;
            }
            if let Some(parent) = proc_.parent() {
                if members.contains(&parent) {
                    members.push(*pid);
                    grew = true;
                }
            }
        }
        if !grew {
            break;
        }
    }
    let bytes: u64 = members
        .iter()
        .filter_map(|pid| system.process(*pid))
        .map(|proc_| proc_.memory())
        .sum();
    bytes / (1024 * 1024)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn a(v: &[&str]) -> Vec<String> {
        v.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn project_meta_accepts_legacy_snake_case() {
        let meta: ProjectMeta =
            serde_json::from_str(r#"{"format":"groma","format_version":1,"name":"旧工程","created_at":1,"updated_at":2}"#)
                .expect("legacy meta should parse");
        assert_eq!(meta.format_version, 1);
        assert_eq!(meta.name, "旧工程");
        assert_eq!(meta.created_at, 1);
        assert_eq!(meta.updated_at, 2);
    }

    #[test]
    fn import_image_wins_over_open_and_new() {
        let info = parse_launch_args(&a(&[
            "--new",
            "--open",
            "some-project",
            "--import-image",
            "C:\\tmp\\strata.png",
        ]));
        assert_eq!(info.mode, "importImage");
        assert_eq!(info.files, vec!["C:\\tmp\\strata.png"]);
    }

    #[test]
    fn repeated_import_flags_keep_order() {
        let info = parse_launch_args(&a(&[
            "--import",
            "a.png",
            "--import-image",
            "b.webp",
        ]));
        assert_eq!(info.files, vec!["a.png", "b.webp"]);
    }

    #[test]
    fn legacy_modes_still_work() {
        assert_eq!(parse_launch_args(&a(&["--new"])).mode, "new");
        let open = parse_launch_args(&a(&["--open", "abc"]));
        assert_eq!(open.mode, "open");
        assert_eq!(open.project_id.as_deref(), Some("abc"));
        assert_eq!(parse_launch_args(&[]).mode, "welcome");
        assert!(parse_launch_args(&[]).files.is_empty());
    }

    fn recovery_fixture(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "groma-recovery-{name}-{}-{}",
            std::process::id(),
            now_ms()
        ));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn atomic_write_cleans_tmp_and_backup() {
        let dir = recovery_fixture("atomic");
        let path = dir.join("scene.json");
        write_atomic(&path, "{\"v\":1}").unwrap();
        write_atomic(&path, "{\"v\":2}").unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), "{\"v\":2}");
        assert!(!path.with_extension("json.tmp").exists());
        assert!(!path.with_extension("json.bak").exists());
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn missing_scene_recovers_newer_tmp_before_backup() {
        let dir = recovery_fixture("tmp");
        let scene = dir.join("scene.json");
        fs::write(scene.with_extension("json.tmp"), "{\"v\":\"tmp\"}").unwrap();
        fs::write(scene.with_extension("json.bak"), "{\"v\":\"bak\"}").unwrap();
        assert!(recover_scene_if_needed(&dir));
        assert_eq!(fs::read_to_string(&scene).unwrap(), "{\"v\":\"tmp\"}");
        assert!(scene_recovery_marker(&dir).exists());
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn webp_export_uses_webp_mime_and_extension() {
        assert_eq!(normalize_export_ext("webp").unwrap(), "webp");
        let bytes = decode_export_payload("webp", "data:image/webp;base64,AAAA".to_string()).expect("webp payload");
        assert_eq!(bytes.len(), 3);
        assert!(decode_export_payload("webp", "data:image/png;base64,AAAA".to_string()).is_err());
    }

    #[test]
    fn corrupt_scene_falls_back_to_backup() {
        let dir = recovery_fixture("bak");
        let scene = dir.join("scene.json");
        fs::write(&scene, "not json").unwrap();
        fs::write(scene.with_extension("json.bak"), "{\"v\":\"bak\"}").unwrap();
        assert!(recover_scene_if_needed(&dir));
        assert_eq!(fs::read_to_string(&scene).unwrap(), "{\"v\":\"bak\"}");
        assert!(scene.with_extension("json.corrupt").exists());
        let _ = fs::remove_dir_all(dir);
    }
}

fn main() {
    #[cfg(windows)]
    purge_webview_temp();
    tauri::Builder::default()
        .plugin(tauri_plugin_clipboard_manager::init())
        .invoke_handler(tauri::generate_handler![
            launch_mode,
            process_memory_mb,
            groma_create_project,
            groma_duplicate_project,
            groma_save_project,
            groma_load_project,
            groma_consume_recovery,
            groma_list_projects,
            groma_hide_recent_project,
            groma_restore_recent_project,
            groma_trash_project,
            groma_list_trash,
            groma_restore_trash_project,
            groma_purge_trash_project,
            groma_reveal_project,
            groma_log_crash,
            groma_open_logs,
            groma_rename_project,
            groma_export_png,
            groma_export_file,
            groma_export_assets,
            groma_export_zip,
            groma_write_asset,
            groma_read_asset,
            groma_read_text_file,
            groma_open_url,
            groma_open_in_app,
            groma_read_handoff_image,
            groma_list_snapshots,
            groma_create_snapshot,
            groma_load_snapshot,
            groma_restore_snapshot,
            groma_label_snapshot
        ])
        .run(tauri::generate_context!())
        .expect("Groma 启动失败");
}

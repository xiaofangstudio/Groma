//! 最小 ZIP 写入器：只做 store（不压缩），不引第三方依赖。
//! 导出的 PNG / PDF 本身已压缩，SVG / HTML / CSS 是小文本，store 足够且可被所有解压工具打开。

use std::fs;
use std::io::Write;
use std::path::Path;

pub struct ZipEntry<'a> {
    pub name: &'a str,
    pub bytes: &'a [u8],
}

fn crc32(data: &[u8]) -> u32 {
    let mut table = [0u32; 256];
    for i in 0..256u32 {
        let mut c = i;
        for _ in 0..8 {
            c = if c & 1 != 0 { 0xEDB8_8320 ^ (c >> 1) } else { c >> 1 };
        }
        table[i as usize] = c;
    }
    let mut crc = 0xFFFF_FFFFu32;
    for byte in data {
        crc = table[((crc ^ (*byte as u32)) & 0xFF) as usize] ^ (crc >> 8);
    }
    crc ^ 0xFFFF_FFFF
}

/// 固定时间戳（2026-12-04 12:00），让同一份导出逐字节可复现。
const DOS_TIME: u16 = (12 << 11) | (0 << 5) | 0;
const DOS_DATE: u16 = ((2026 - 1980) << 9) | (12 << 5) | 4;

pub fn write_zip(path: &Path, entries: &[ZipEntry<'_>]) -> Result<(), String> {
    if entries.is_empty() {
        return Err("ZIP 里没有文件".to_string());
    }
    if entries.len() > 1000 {
        return Err("ZIP 文件数超过 1000".to_string());
    }
    let mut out: Vec<u8> = Vec::new();
    let mut central: Vec<u8> = Vec::new();
    let mut total: u64 = 0;

    for entry in entries {
        if entry.name.is_empty() || entry.name.contains('/') || entry.name.contains('\\') {
            return Err(format!("非法的 ZIP 文件名：{}", entry.name));
        }
        let name = entry.name.as_bytes();
        let crc = crc32(entry.bytes);
        let size = entry.bytes.len() as u32;
        total += u64::from(size);
        if total > 512_000_000 {
            return Err("ZIP 总大小超过 512MB".to_string());
        }
        let offset = out.len() as u32;

        out.extend_from_slice(&0x0403_4b50u32.to_le_bytes());
        out.extend_from_slice(&20u16.to_le_bytes());
        out.extend_from_slice(&0x0800u16.to_le_bytes()); // UTF-8 文件名
        out.extend_from_slice(&0u16.to_le_bytes()); // store
        out.extend_from_slice(&DOS_TIME.to_le_bytes());
        out.extend_from_slice(&DOS_DATE.to_le_bytes());
        out.extend_from_slice(&crc.to_le_bytes());
        out.extend_from_slice(&size.to_le_bytes());
        out.extend_from_slice(&size.to_le_bytes());
        out.extend_from_slice(&(name.len() as u16).to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
        out.extend_from_slice(name);
        out.extend_from_slice(entry.bytes);

        central.extend_from_slice(&0x0201_4b50u32.to_le_bytes());
        central.extend_from_slice(&20u16.to_le_bytes());
        central.extend_from_slice(&20u16.to_le_bytes());
        central.extend_from_slice(&0x0800u16.to_le_bytes());
        central.extend_from_slice(&0u16.to_le_bytes());
        central.extend_from_slice(&DOS_TIME.to_le_bytes());
        central.extend_from_slice(&DOS_DATE.to_le_bytes());
        central.extend_from_slice(&crc.to_le_bytes());
        central.extend_from_slice(&size.to_le_bytes());
        central.extend_from_slice(&size.to_le_bytes());
        central.extend_from_slice(&(name.len() as u16).to_le_bytes());
        central.extend_from_slice(&0u16.to_le_bytes());
        central.extend_from_slice(&0u16.to_le_bytes());
        central.extend_from_slice(&0u16.to_le_bytes());
        central.extend_from_slice(&0u16.to_le_bytes());
        central.extend_from_slice(&0u32.to_le_bytes());
        central.extend_from_slice(&offset.to_le_bytes());
        central.extend_from_slice(name);
    }

    let cd_offset = out.len() as u32;
    let cd_size = central.len() as u32;
    out.extend_from_slice(&central);
    let count = entries.len() as u16;
    out.extend_from_slice(&0x0605_4b50u32.to_le_bytes());
    out.extend_from_slice(&0u16.to_le_bytes());
    out.extend_from_slice(&0u16.to_le_bytes());
    out.extend_from_slice(&count.to_le_bytes());
    out.extend_from_slice(&count.to_le_bytes());
    out.extend_from_slice(&cd_size.to_le_bytes());
    out.extend_from_slice(&cd_offset.to_le_bytes());
    out.extend_from_slice(&0u16.to_le_bytes());

    let mut file = fs::File::create(path).map_err(|e| format!("无法创建 ZIP：{e}"))?;
    file.write_all(&out).map_err(|e| format!("写入 ZIP 失败：{e}"))?;
    file.flush().map_err(|e| format!("写入 ZIP 失败：{e}"))?;
    Ok(())
}

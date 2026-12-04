//! 固件命令：只读查询官方缓存与 MD5 校验；刷写未启用（无已验证恢复路径）。
use md5::{Digest, Md5};
use serde::Serialize;
use std::path::PathBuf;

const FIRMWARE_ROOT: &str = r"C:\ProgramData\HECATE\firmwareupgrade\gx03";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FirmwarePackage {
    pub key: String,
    pub version: String,
    pub filename: String,
    pub md5: String,
    pub actual_md5: String,
    pub size: u64,
    pub exists: bool,
    pub md5_ok: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FirmwareInfo {
    pub root: String,
    pub packages: Vec<FirmwarePackage>,
    pub upgrade_allowed: bool,
}

#[tauri::command]
pub(crate) fn firmware_info() -> Result<FirmwareInfo, String> {
    let root = PathBuf::from(FIRMWARE_ROOT);
    let text = std::fs::read_to_string(root.join("files.json"))
        .map_err(|e| format!("读取 files.json 失败：{e}"))?;
    let data: serde_json::Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    let gx = &data["gx03"];
    let mut packages = Vec::new();
    for (key, label) in [("device_delta", "耳机"), ("dongle", "Dongle")] {
        let item = &gx[key];
        let filename = item["filename"].as_str().unwrap_or("").to_string();
        let md5 = item["md5"].as_str().unwrap_or("").to_string();
        let version = item["version"].as_str().unwrap_or("").to_string();
        let path = root.join(&filename);
        let bytes = std::fs::read(&path).ok();
        let size = bytes.as_ref().map(|b| b.len() as u64).unwrap_or(0);
        let actual_md5 = bytes
            .map(|b| format!("{:x}", Md5::digest(&b)))
            .unwrap_or_default();
        packages.push(FirmwarePackage {
            key: label.to_string(),
            version,
            filename,
            md5_ok: !md5.is_empty() && md5.eq_ignore_ascii_case(&actual_md5),
            md5,
            actual_md5,
            size,
            exists: path.is_file(),
        });
    }
    Ok(FirmwareInfo {
        root: root.display().to_string(),
        packages,
        upgrade_allowed: false,
    })
}

#[tauri::command]
pub(crate) fn open_firmware_dir() -> Result<(), String> {
    let dir = PathBuf::from(FIRMWARE_ROOT);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    std::process::Command::new("explorer")
        .arg(&dir)
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

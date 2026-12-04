//! 本地存储与系统集成：config/profiles/settings JSON、开机自启动、配置目录。
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use winreg::enums::{HKEY_CURRENT_USER, KEY_READ, KEY_SET_VALUE};
use winreg::RegKey;

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ProfileRecord {
    pub id: String,
    pub name: String,
    pub created_at: i64,
    pub updated_at: i64,
    pub data: String,
}

#[derive(Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    #[serde(default)]
    pub auto_start: bool,
    #[serde(default)]
    pub logging: bool,
}

fn config_path() -> Option<PathBuf> {
    let base = std::env::var_os("APPDATA")?;
    Some(PathBuf::from(base).join("GX03Control").join("config.json"))
}

#[tauri::command]
pub(crate) fn load_config() -> Option<String> {
    let path = config_path()?;
    std::fs::read_to_string(path).ok()
}

#[tauri::command]
pub(crate) fn save_config(json: String) -> Result<(), String> {
    let path = config_path().ok_or_else(|| "无法定位 APPDATA".to_string())?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    std::fs::write(path, json).map_err(|e| e.to_string())
}

fn app_dir() -> Option<PathBuf> {
    let base = std::env::var_os("APPDATA")?;
    Some(PathBuf::from(base).join("GX03Control"))
}

fn profiles_path() -> Option<PathBuf> {
    Some(app_dir()?.join("profiles.json"))
}

fn settings_path() -> Option<PathBuf> {
    Some(app_dir()?.join("settings.json"))
}

fn read_profiles() -> Vec<ProfileRecord> {
    let Some(path) = profiles_path() else {
        return Vec::new();
    };
    let Ok(text) = std::fs::read_to_string(path) else {
        return Vec::new();
    };
    let mut profiles: Vec<ProfileRecord> = serde_json::from_str(&text).unwrap_or_default();
    profiles.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
    profiles
}

fn write_profiles(profiles: &[ProfileRecord]) -> Result<(), String> {
    let path = profiles_path().ok_or_else(|| "无法定位 APPDATA".to_string())?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let json = serde_json::to_string_pretty(profiles).map_err(|e| e.to_string())?;
    std::fs::write(path, json).map_err(|e| e.to_string())
}

fn now_millis() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

#[tauri::command]
pub(crate) fn list_profiles() -> Vec<ProfileRecord> {
    read_profiles()
}

#[tauri::command]
pub(crate) fn save_profile(name: String, data: String) -> Result<ProfileRecord, String> {
    let name = name.trim().to_string();
    if name.is_empty() {
        return Err("配置名称不能为空".into());
    }
    if name.chars().count() > 40 {
        return Err("配置名称最多 40 个字符".into());
    }
    if data.is_empty() {
        return Err("配置内容为空".into());
    }
    let mut profiles = read_profiles();
    let now = now_millis();
    let record = ProfileRecord {
        id: format!("{now}-{}", profiles.len() + 1),
        name,
        created_at: now,
        updated_at: now,
        data,
    };
    profiles.push(record.clone());
    write_profiles(&profiles)?;
    Ok(record)
}

#[tauri::command]
pub(crate) fn update_profile(id: String, name: String, data: String) -> Result<ProfileRecord, String> {
    let name = name.trim().to_string();
    if name.is_empty() {
        return Err("配置名称不能为空".into());
    }
    if name.chars().count() > 40 {
        return Err("配置名称最多 40 个字符".into());
    }
    let mut profiles = read_profiles();
    let Some(record) = profiles.iter_mut().find(|p| p.id == id) else {
        return Err("配置不存在".into());
    };
    record.name = name;
    record.data = data;
    record.updated_at = now_millis();
    let updated = record.clone();
    write_profiles(&profiles)?;
    Ok(updated)
}

#[tauri::command]
pub(crate) fn delete_profile(id: String) -> Result<(), String> {
    let mut profiles = read_profiles();
    let before = profiles.len();
    profiles.retain(|p| p.id != id);
    if profiles.len() == before {
        return Err("配置不存在".into());
    }
    write_profiles(&profiles)
}

#[tauri::command]
pub(crate) fn load_settings() -> AppSettings {
    let Some(path) = settings_path() else {
        return AppSettings::default();
    };
    let Ok(text) = std::fs::read_to_string(path) else {
        return AppSettings::default();
    };
    serde_json::from_str(&text).unwrap_or_default()
}

#[tauri::command]
pub(crate) fn save_settings(settings: AppSettings) -> Result<(), String> {
    let path = settings_path().ok_or_else(|| "无法定位 APPDATA".to_string())?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let json = serde_json::to_string_pretty(&settings).map_err(|e| e.to_string())?;
    std::fs::write(path, json).map_err(|e| e.to_string())
}

#[tauri::command]
pub(crate) fn set_autostart(enabled: bool) -> Result<(), String> {
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let key = hkcu
        .open_subkey_with_flags(r"Software\Microsoft\Windows\CurrentVersion\Run", KEY_SET_VALUE)
        .map_err(|e| e.to_string())?;
    if enabled {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let value = format!("\"{}\" --background", exe.display());
        key.set_value("GX03Control", &value).map_err(|e| e.to_string())
    } else {
        match key.delete_value("GX03Control") {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(e) => Err(e.to_string()),
        }
    }
}

/// 既有自启条目若仍是旧命令（无 --background），启动时改写为静默托盘启动。
pub(crate) fn migrate_autostart_background() {
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let Ok(key) = hkcu.open_subkey_with_flags(
        r"Software\Microsoft\Windows\CurrentVersion\Run",
        KEY_READ | KEY_SET_VALUE,
    ) else {
        return;
    };
    let Ok(current) = key.get_value::<String, _>("GX03Control") else {
        return;
    };
    let Ok(exe) = std::env::current_exe() else {
        return;
    };
    let desired = format!("\"{}\" --background", exe.display());
    if current != desired {
        let _ = key.set_value("GX03Control", &desired);
    }
}

#[tauri::command]
pub(crate) fn open_config_dir() -> Result<(), String> {
    let dir = app_dir().ok_or_else(|| "无法定位 APPDATA".to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    std::process::Command::new("explorer")
        .arg(&dir)
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

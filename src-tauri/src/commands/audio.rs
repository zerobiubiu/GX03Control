//! 音频命令：Windows 端点音量与静音（不经 HID）。
use crate::AppState;
use std::sync::Arc;

#[tauri::command]
pub(crate) async fn set_volume(
    state: tauri::State<'_, Arc<AppState>>,
    flow: String,
    value: f64,
) -> Result<(), String> {
    let _ = &state;
    tauri::async_runtime::spawn_blocking(move || crate::audio::set_volume(flow == "render", value))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub(crate) async fn set_mute(
    state: tauri::State<'_, Arc<AppState>>,
    flow: String,
    muted: bool,
) -> Result<(), String> {
    let _ = &state;
    tauri::async_runtime::spawn_blocking(move || crate::audio::set_mute(flow == "render", muted))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub(crate) async fn switch_default_audio() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(crate::audio::switch_to_headset)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub(crate) async fn restore_default_audio() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(crate::audio::restore_previous_default)
        .await
        .map_err(|e| e.to_string())?
}



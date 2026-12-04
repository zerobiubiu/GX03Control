//! 设备命令：状态快照、EQ 下发、HID 设置与危险操作。
use crate::hid::DeviceSnapshot;
use crate::AppState;
use serde::{Deserialize, Serialize};
use std::sync::Arc;

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct StatusPayload {
    pub hid_present: bool,
    pub connected: bool,
    pub battery_left: u8,
    pub battery_right: u8,
    pub battery_case: u8,
    pub mac: String,
    pub raw_info: String,
    pub error: Option<String>,
    pub render: Option<crate::audio::VolumeState>,
    pub capture: Option<crate::audio::VolumeState>,
}

#[derive(Deserialize)]
pub struct BandDto {
    pub frequency: f64,
    pub gain: f64,
    pub q: f64,
}

pub(crate) fn build_status(state: &AppState) -> StatusPayload {
    let snapshot = state
        .hid
        .lock()
        .map(|mut service| service.poll())
        .unwrap_or_else(|_| DeviceSnapshot {
            hid_present: false,
            connected: false,
            battery_left: 0,
            battery_right: 0,
            battery_case: 0,
            mac: String::new(),
            raw_info: String::new(),
            error: Some("设备状态锁被占用".into()),
        });

    StatusPayload {
        hid_present: snapshot.hid_present,
        connected: snapshot.connected,
        battery_left: snapshot.battery_left,
        battery_right: snapshot.battery_right,
        battery_case: snapshot.battery_case,
        mac: snapshot.mac,
        raw_info: snapshot.raw_info,
        error: snapshot.error,
        render: crate::audio::read(true),
        capture: crate::audio::read(false),
    }
}

#[tauri::command]
pub(crate) fn get_status(state: tauri::State<'_, Arc<AppState>>) -> StatusPayload {
    build_status(state.inner())
}

#[tauri::command]
pub(crate) async fn apply_eq(
    state: tauri::State<'_, Arc<AppState>>,
    bands: Vec<BandDto>,
    global_gain: f64,
) -> Result<(), String> {
    let state = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let tuples: Vec<(f64, f64, f64)> = bands.iter().map(|b| (b.frequency, b.gain, b.q)).collect();
        let mut service = state.hid.lock().map_err(|e| e.to_string())?;
        service.apply_eq(&tuples, global_gain)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub(crate) async fn set_device_mode(
    state: tauri::State<'_, Arc<AppState>>,
    cmd: u8,
    value: u8,
) -> Result<(), String> {
    let state = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let mut service = state.hid.lock().map_err(|e| e.to_string())?;
        service.set_device_mode(cmd, value)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub(crate) async fn set_device_action(
    state: tauri::State<'_, Arc<AppState>>,
    cmd: u8,
    value: u8,
) -> Result<(), String> {
    let state = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let mut service = state.hid.lock().map_err(|e| e.to_string())?;
        service.set_device_action(cmd, value)
    })
    .await
    .map_err(|e| e.to_string())?
}

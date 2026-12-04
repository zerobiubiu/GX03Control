#![allow(non_snake_case)]
use serde::Serialize;
use std::ffi::c_void;
use std::sync::Mutex;
use windows::core::{GUID, HRESULT, IUnknown, PCWSTR};
use windows_core::{interface, IUnknown_Vtbl};
use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
use windows::Win32::Media::Audio::{
    eCapture, eConsole, eMultimedia, eRender, ERole, IMMDevice, IMMDeviceEnumerator,
    MMDeviceEnumerator, DEVICE_STATE_ACTIVE,
};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED};
use winreg::enums::HKEY_LOCAL_MACHINE;
use winreg::RegKey;

#[derive(Serialize, Clone, Debug, Default)]
pub struct VolumeState {
    pub volume: f64,
    pub muted: bool,
}

fn init_com() {
    let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
}

fn endpoint_guid(render: bool) -> Option<String> {
    let root = RegKey::predef(HKEY_LOCAL_MACHINE);
    let base = if render {
        r"SOFTWARE\Microsoft\Windows\CurrentVersion\MMDevices\Audio\Render"
    } else {
        r"SOFTWARE\Microsoft\Windows\CurrentVersion\MMDevices\Audio\Capture"
    };
    let key = root.open_subkey(base).ok()?;
    for guid in key.enum_keys().flatten() {
        let Ok(props) = key.open_subkey(format!(r"{guid}\Properties")) else {
            continue;
        };
        let name = props
            .get_value::<String, _>(r"{b3f8fa53-0004-438e-9003-51a46e139bfc},6")
            .or_else(|_| props.get_value::<String, _>(r"{a45c254e-df1c-4efd-8020-67d146a850e0},14"))
            .unwrap_or_default();
        if name.contains("HECATE GX03") {
            return Some(guid);
        }
    }
    None
}

fn find_device(render: bool) -> Option<IMMDevice> {
    let guid = endpoint_guid(render)?;
    let target = if render {
        format!("{{0.0.0.00000000}}.{{{guid}}}")
    } else {
        format!("{{0.0.1.00000000}}.{{{guid}}}")
    };
    init_com();
    let enumerator: IMMDeviceEnumerator =
        unsafe { CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL) }.ok()?;
    let flow = if render { eRender } else { eCapture };
    let collection = unsafe { enumerator.EnumAudioEndpoints(flow, DEVICE_STATE_ACTIVE) }.ok()?;
    let count = unsafe { collection.GetCount() }.ok()?;
    for index in 0..count {
        let Ok(device) = (unsafe { collection.Item(index) }) else {
            continue;
        };
        let Ok(device_id) = (unsafe { device.GetId() }) else {
            continue;
        };
        let id = unsafe { device_id.to_string() }.unwrap_or_default();
        if id.to_lowercase().contains(&guid.to_lowercase()) || id.eq_ignore_ascii_case(&target) {
            return Some(device);
        }
    }
    None
}

fn endpoint_volume(device: &IMMDevice) -> Option<IAudioEndpointVolume> {
    unsafe { device.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None) }.ok()
}

pub fn read(render: bool) -> Option<VolumeState> {
    init_com();
    let device = find_device(render)?;
    let volume = endpoint_volume(&device)?;
    let level = unsafe { volume.GetMasterVolumeLevelScalar() }.ok()?;
    let muted = unsafe { volume.GetMute() }.ok()?;
    Some(VolumeState {
        volume: (level as f64 * 100.0).clamp(0.0, 100.0),
        muted: muted.0 != 0,
    })
}

pub fn set_volume(render: bool, percent: f64) -> Result<(), String> {
    init_com();
    let device = find_device(render).ok_or_else(|| "未找到 HECATE 音频端点".to_string())?;
    let volume = endpoint_volume(&device).ok_or_else(|| "无法打开音频端点音量".to_string())?;
    let level = (percent / 100.0).clamp(0.0, 1.0) as f32;
    unsafe { volume.SetMasterVolumeLevelScalar(level, std::ptr::null()) }.map_err(|e| e.to_string())
}

pub fn set_mute(render: bool, muted: bool) -> Result<(), String> {
    init_com();
    let device = find_device(render).ok_or_else(|| "未找到 HECATE 音频端点".to_string())?;
    let volume = endpoint_volume(&device).ok_or_else(|| "无法打开音频端点音量".to_string())?;
    unsafe { volume.SetMute(muted, std::ptr::null()) }.map_err(|e| e.to_string())
}
/// `IPolicyConfig` 是未公开的 CoreAudio 策略接口；Windows 10/11 仍可用。
/// CLSID 与 vtable 顺序按 Windows SDK 的 PolicyConfig.h 固定。
const CLSID_POLICY_CONFIG: GUID = GUID::from_u128(0x870AF99C_171D_4F9E_AF0D_E63DF40C2BC9);
static PREVIOUS_DEFAULT: Mutex<Option<String>> = Mutex::new(None);

/// 未公开的 IPolicyConfig；槽位与 Windows 11 26300 的 AudioSes PDB 对齐。
/// 未调用的方法只用占位参数保持 vtable 布局，参数类型不影响槽位。
#[interface("f8679f50-850a-41cf-9c72-430f290290c8")]
unsafe trait IPolicyConfig: IUnknown {
    fn GetMixFormat(&self, id: PCWSTR, format: *mut *mut c_void) -> HRESULT;
    fn GetDeviceFormat(&self, id: PCWSTR, default: i32, format: *mut *mut c_void) -> HRESULT;
    fn ResetDeviceFormat(&self, id: PCWSTR) -> HRESULT;
    fn SetDeviceFormat(&self, id: PCWSTR, endpoint: *mut c_void, mix: *mut c_void) -> HRESULT;
    fn GetProcessingPeriod(&self, id: PCWSTR, default: i32, default_period: *mut i64, min_period: *mut i64) -> HRESULT;
    fn SetProcessingPeriod(&self, id: PCWSTR, period: *mut i64) -> HRESULT;
    fn GetShareMode(&self, id: PCWSTR, mode: *mut c_void) -> HRESULT;
    fn SetShareMode(&self, id: PCWSTR, mode: *mut c_void) -> HRESULT;
    fn GetPropertyValue(&self, id: PCWSTR, fx: i32, key: *const c_void, value: *mut c_void) -> HRESULT;
    fn SetPropertyValue(&self, id: PCWSTR, fx: i32, key: *const c_void, value: *const c_void) -> HRESULT;
    fn SetDefaultEndpoint(&self, id: PCWSTR, role: ERole) -> HRESULT;
    fn SetEndpointVisibility(&self, id: PCWSTR, visible: i32) -> HRESULT;
}

fn device_id(device: &IMMDevice) -> Option<String> {
    let id = unsafe { device.GetId() }.ok()?;
    unsafe { id.to_string() }.ok()
}

fn default_device(role: ERole) -> Option<IMMDevice> {
    init_com();
    let enumerator: IMMDeviceEnumerator =
        unsafe { CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL) }.ok()?;
    unsafe { enumerator.GetDefaultAudioEndpoint(eRender, role) }.ok()
}

fn find_device_by_id(target: &str) -> Option<IMMDevice> {
    init_com();
    let enumerator: IMMDeviceEnumerator =
        unsafe { CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL) }.ok()?;
    let collection = unsafe { enumerator.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE) }.ok()?;
    let count = unsafe { collection.GetCount() }.ok()?;
    for index in 0..count {
        let Ok(device) = (unsafe { collection.Item(index) }) else {
            continue;
        };
        if device_id(&device).is_some_and(|id| id.eq_ignore_ascii_case(target)) {
            return Some(device);
        }
    }
    None
}

fn set_default_endpoint(device_id: &str, roles: &[ERole]) -> Result<(), String> {
    init_com();
    let wide: Vec<u16> = device_id.encode_utf16().chain(std::iter::once(0)).collect();
    let policy: IPolicyConfig = unsafe { CoCreateInstance(&CLSID_POLICY_CONFIG, None, CLSCTX_ALL) }
        .map_err(|error| format!("无法创建系统音频策略接口：{error}"))?;

    for role in roles {
        let status = unsafe { policy.SetDefaultEndpoint(PCWSTR(wide.as_ptr()), *role) };
        status
            .ok()
            .map_err(|error| format!("设置默认播放设备失败：{error}"))?;
    }
    Ok(())
}

/// 把默认播放设备切到 GX03，并记住切换前的端点；已切换时返回提示。
pub fn switch_to_headset() -> Result<String, String> {
    init_com();
    let headset = find_device(true).ok_or_else(|| "未找到 HECATE GX03 音频端点".to_string())?;
    let headset_id = device_id(&headset).ok_or_else(|| "无法读取耳机音频端点标识".to_string())?;
    let current_id = default_device(eConsole).and_then(|device| device_id(&device));

    if current_id.as_deref() != Some(headset_id.as_str()) {
        if let Some(previous) = current_id {
            if let Ok(mut slot) = PREVIOUS_DEFAULT.lock() {
                *slot = Some(previous);
            }
        }
    }

    set_default_endpoint(&headset_id, &[eConsole, eMultimedia])?;
    Ok("已切换到 HECATE GX03 ULTRA".to_string())
}

/// 恢复到切换到耳机前的默认端点；仅在仍存在活动端点时执行。
pub fn restore_previous_default() -> Result<String, String> {
    init_com();
    let previous = PREVIOUS_DEFAULT
        .lock()
        .ok()
        .and_then(|mut slot| slot.take())
        .ok_or_else(|| "没有可恢复的播放设备".to_string())?;

    if find_device_by_id(&previous).is_none() {
        if let Ok(mut slot) = PREVIOUS_DEFAULT.lock() {
            *slot = Some(previous);
        }
        return Err("之前的播放设备已不可用".to_string());
    }

    if let Err(error) = set_default_endpoint(&previous, &[eConsole, eMultimedia]) {
        if let Ok(mut slot) = PREVIOUS_DEFAULT.lock() {
            *slot = Some(previous);
        }
        return Err(error);
    }
    Ok("已恢复之前的播放设备".to_string())
}

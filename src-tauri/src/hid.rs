#![allow(non_camel_case_types)]
use std::ffi::c_void;
use std::ptr;

type HANDLE = *mut c_void;
type BOOL = i32;
type DWORD = u32;
type ULONG_PTR = usize;

const INVALID_HANDLE_VALUE: HANDLE = -1isize as HANDLE;
const GENERIC_READ: DWORD = 0x8000_0000;
const GENERIC_WRITE: DWORD = 0x4000_0000;
const FILE_SHARE_READ: DWORD = 1;
const FILE_SHARE_WRITE: DWORD = 2;
const OPEN_EXISTING: DWORD = 3;
const FILE_FLAG_OVERLAPPED: DWORD = 0x4000_0000;
const ERROR_IO_PENDING: DWORD = 997;
const WAIT_OBJECT_0: DWORD = 0;
const DIGCF_PRESENT: DWORD = 2;
const DIGCF_DEVICEINTERFACE: DWORD = 0x10;
const REPORT_SIZE: usize = 64;

const INFO: [u8; 5] = [0xD0, 0x35, 0xBB, 0x01, 0x00];
const ID_QUERY: [u8; 5] = [0xD0, 0x35, 0xBB, 0x01, 0x02];
const ID_HANDSHAKE: [u8; 5] = [0xD0, 0x35, 0xBB, 0x01, 0xEF];
const PING: [u8; 6] = [0xD0, 0x35, 0xBB, 0x02, 0x06, 0x01];
const SESSION: [u8; 6] = [0xD0, 0x35, 0xBB, 0x02, 0x06, 0x00];

#[repr(C)]
#[derive(Clone, Copy)]
struct GUID {
    d1: u32,
    d2: u16,
    d3: u16,
    d4: [u8; 8],
}

#[repr(C)]
struct SP_DEVICE_INTERFACE_DATA {
    cb_size: DWORD,
    interface_class_guid: GUID,
    flags: DWORD,
    reserved: ULONG_PTR,
}

#[repr(C)]
struct HIDD_ATTRIBUTES {
    size: DWORD,
    vendor_id: u16,
    product_id: u16,
    version_number: u16,
}

#[repr(C)]
struct OVERLAPPED {
    internal: ULONG_PTR,
    internal_high: ULONG_PTR,
    offset: DWORD,
    offset_high: DWORD,
    h_event: HANDLE,
}

#[link(name = "setupapi")]
extern "system" {
    fn SetupDiGetClassDevsW(class: *const GUID, enumerator: *const u16, hwnd: HANDLE, flags: DWORD) -> HANDLE;
    fn SetupDiEnumDeviceInterfaces(set: HANDLE, devinfo: HANDLE, class: *const GUID, index: DWORD, data: *mut SP_DEVICE_INTERFACE_DATA) -> BOOL;
    fn SetupDiGetDeviceInterfaceDetailW(set: HANDLE, data: *mut SP_DEVICE_INTERFACE_DATA, detail: *mut c_void, size: DWORD, needed: *mut DWORD, info: HANDLE) -> BOOL;
    fn SetupDiDestroyDeviceInfoList(set: HANDLE) -> BOOL;
}

#[link(name = "hid")]
extern "system" {
    fn HidD_GetHidGuid(guid: *mut GUID);
    fn HidD_GetAttributes(h: HANDLE, attr: *mut HIDD_ATTRIBUTES) -> BOOL;
}

#[link(name = "kernel32")]
extern "system" {
    fn CreateFileW(path: *const u16, access: DWORD, share: DWORD, sec: *mut c_void, disposition: DWORD, flags: DWORD, tmpl: HANDLE) -> HANDLE;
    fn ReadFile(h: HANDLE, buf: *mut u8, len: DWORD, read: *mut DWORD, ov: *mut OVERLAPPED) -> BOOL;
    fn WriteFile(h: HANDLE, buf: *const u8, len: DWORD, written: *mut DWORD, ov: *mut OVERLAPPED) -> BOOL;
    fn WaitForSingleObject(h: HANDLE, ms: DWORD) -> DWORD;
    fn GetOverlappedResult(h: HANDLE, ov: *mut OVERLAPPED, transferred: *mut DWORD, wait: BOOL) -> BOOL;
    fn CreateEventW(sec: *mut c_void, manual: BOOL, initial: BOOL, name: *const u16) -> HANDLE;
    fn ResetEvent(h: HANDLE) -> BOOL;
    fn CancelIoEx(h: HANDLE, ov: *mut OVERLAPPED) -> BOOL;
    fn CloseHandle(h: HANDLE) -> BOOL;
    fn GetLastError() -> DWORD;
}

pub struct HidDevice {
    handle: HANDLE,
    event: HANDLE,
}

unsafe impl Send for HidDevice {}

impl HidDevice {
    fn open(path: &[u16]) -> Option<Self> {
        let handle = unsafe {
            CreateFileW(
                path.as_ptr(),
                GENERIC_READ | GENERIC_WRITE,
                FILE_SHARE_READ | FILE_SHARE_WRITE,
                ptr::null_mut(),
                OPEN_EXISTING,
                FILE_FLAG_OVERLAPPED,
                ptr::null_mut(),
            )
        };
        if handle == INVALID_HANDLE_VALUE {
            return None;
        }
        let event = unsafe { CreateEventW(ptr::null_mut(), 1, 0, ptr::null()) };
        if event.is_null() {
            unsafe { CloseHandle(handle) };
            return None;
        }
        Some(Self { handle, event })
    }

    fn send(&self, frame: &[u8]) -> Result<(), String> {
        let mut buffer = [0u8; REPORT_SIZE];
        let n = frame.len().min(REPORT_SIZE);
        buffer[..n].copy_from_slice(&frame[..n]);
        let mut ov: OVERLAPPED = unsafe { std::mem::zeroed() };
        ov.h_event = self.event;
        unsafe { ResetEvent(self.event) };
        let mut written = 0u32;
        let ok = unsafe { WriteFile(self.handle, buffer.as_ptr(), REPORT_SIZE as u32, &mut written, &mut ov) };
        if ok != 0 {
            return Ok(());
        }
        let err = unsafe { GetLastError() };
        if err != ERROR_IO_PENDING {
            return Err(format!("WriteFile 失败: {err}"));
        }
        if unsafe { WaitForSingleObject(self.event, 500) } != WAIT_OBJECT_0 {
            unsafe {
                CancelIoEx(self.handle, &mut ov);
                GetOverlappedResult(self.handle, &mut ov, &mut written, 1);
            }
            return Err("HID 写入超时".into());
        }
        let mut done = 0u32;
        if unsafe { GetOverlappedResult(self.handle, &mut ov, &mut done, 0) } == 0 {
            return Err(format!("HID 写入失败: {}", unsafe { GetLastError() }));
        }
        Ok(())
    }

    fn read(&self, timeout_ms: u32) -> Option<Vec<u8>> {
        let mut buffer = [0u8; REPORT_SIZE];
        let mut ov: OVERLAPPED = unsafe { std::mem::zeroed() };
        ov.h_event = self.event;
        unsafe { ResetEvent(self.event) };
        let mut read = 0u32;
        let ok = unsafe { ReadFile(self.handle, buffer.as_mut_ptr(), REPORT_SIZE as u32, &mut read, &mut ov) };
        if ok != 0 {
            return Some(buffer[..read as usize].to_vec());
        }
        let err = unsafe { GetLastError() };
        if err != ERROR_IO_PENDING {
            return None;
        }
        if unsafe { WaitForSingleObject(self.event, timeout_ms.max(1)) } != WAIT_OBJECT_0 {
            unsafe {
                CancelIoEx(self.handle, &mut ov);
                GetOverlappedResult(self.handle, &mut ov, &mut read, 1);
            }
            return None;
        }
        if unsafe { GetOverlappedResult(self.handle, &mut ov, &mut read, 0) } == 0 {
            return None;
        }
        Some(buffer[..read as usize].to_vec())
    }

    fn request(&self, frame: &[u8], response_type: u8, response_cmd: u8, timeout_ms: u32) -> Option<Vec<u8>> {
        self.send(frame).ok()?;
        let deadline = std::time::Instant::now() + std::time::Duration::from_millis(timeout_ms as u64);
        loop {
            let remain = deadline.saturating_duration_since(std::time::Instant::now());
            if remain.is_zero() {
                return None;
            }
            let response = self.read(remain.as_millis().max(1) as u32)?;
            if response.len() >= 6
                && response[0] == 0xD0
                && response[1] == 0x35
                && response[2] == 0xBB
                && response[3] == response_type
                && response[4] == response_cmd
            {
                return Some(response);
            }
        }
    }

    fn request_quiet(&self, frame: &[u8], response_type: u8, response_cmd: u8, timeout_ms: u32) -> Option<Vec<u8>> {
        self.request(frame, response_type, response_cmd, timeout_ms)
    }
}

impl Drop for HidDevice {
    fn drop(&mut self) {
        unsafe {
            CloseHandle(self.event);
            CloseHandle(self.handle);
        }
    }
}

fn find_control_path() -> Option<Vec<u16>> {
    unsafe {
        let mut guid = GUID { d1: 0, d2: 0, d3: 0, d4: [0; 8] };
        HidD_GetHidGuid(&mut guid);
        let set = SetupDiGetClassDevsW(&guid, ptr::null(), ptr::null_mut(), DIGCF_PRESENT | DIGCF_DEVICEINTERFACE);
        if set == INVALID_HANDLE_VALUE {
            return None;
        }
        let mut found = None;
        let mut data = SP_DEVICE_INTERFACE_DATA {
            cb_size: std::mem::size_of::<SP_DEVICE_INTERFACE_DATA>() as u32,
            interface_class_guid: GUID { d1: 0, d2: 0, d3: 0, d4: [0; 8] },
            flags: 0,
            reserved: 0,
        };
        let mut index = 0u32;
        while SetupDiEnumDeviceInterfaces(set, ptr::null_mut(), &guid, index, &mut data) != 0 {
            index += 1;
            let mut needed = 0u32;
            SetupDiGetDeviceInterfaceDetailW(set, &mut data, ptr::null_mut(), 0, &mut needed, ptr::null_mut());
            if needed == 0 {
                continue;
            }
            let mut buffer = vec![0u8; needed as usize];
            *(buffer.as_mut_ptr() as *mut u32) = 8;
            if SetupDiGetDeviceInterfaceDetailW(set, &mut data, buffer.as_mut_ptr() as *mut c_void, needed, &mut needed, ptr::null_mut()) == 0 {
                continue;
            }
            let path_ptr = buffer[4..].as_ptr() as *const u16;
            let mut len = 0usize;
            while *path_ptr.add(len) != 0 {
                len += 1;
            }
            let path: Vec<u16> = std::slice::from_raw_parts(path_ptr, len).to_vec();
            let lower = String::from_utf16_lossy(&path).to_lowercase();
            if !lower.contains("vid_35bb") || !lower.contains("pid_a217") {
                continue;
            }
            let mut full = path.clone();
            full.push(0);
            let probe = CreateFileW(full.as_ptr(), 0, FILE_SHARE_READ | FILE_SHARE_WRITE, ptr::null_mut(), OPEN_EXISTING, 0, ptr::null_mut());
            if probe == INVALID_HANDLE_VALUE {
                continue;
            }
            let mut attr = HIDD_ATTRIBUTES { size: std::mem::size_of::<HIDD_ATTRIBUTES>() as u32, vendor_id: 0, product_id: 0, version_number: 0 };
            let ok = HidD_GetAttributes(probe, &mut attr);
            CloseHandle(probe);
            if ok != 0
                && attr.vendor_id == 0x35BB
                && attr.product_id == 0xA217
                && lower.contains("mi_04")
                && lower.contains("col03")
            {
                found = Some(full);
                break;
            }
        }
        SetupDiDestroyDeviceInfoList(set);
        found
    }
}

fn parse_id(response: &[u8]) -> String {
    if response.len() < 11 {
        return String::new();
    }
    let payload = &response[5..11];
    if payload.iter().all(|b| *b == 0xFF) || payload.iter().all(|b| *b == 0x00) {
        return String::new();
    }
    payload.iter().map(|b| format!("{b:02X}")).collect::<Vec<_>>().join(":")
}

#[derive(Clone)]
pub struct DeviceSnapshot {
    pub hid_present: bool,
    pub connected: bool,
    pub battery_left: u8,
    pub battery_right: u8,
    pub battery_case: u8,
    pub mac: String,
    pub raw_info: String,
    pub error: Option<String>,
}

pub struct HidService {
    device: Option<HidDevice>,
    mac: String,
    last_ping: std::time::Instant,
}

impl HidService {
    pub fn new() -> Self {
        Self {
            device: None,
            mac: String::new(),
            last_ping: std::time::Instant::now(),
        }
    }

    fn ensure_device(&mut self) -> bool {
        if self.device.is_some() {
            return true;
        }
        let Some(path) = find_control_path() else {
            return false;
        };
        let Some(device) = HidDevice::open(&path) else {
            return false;
        };
        let _ = device.send(&ID_HANDSHAKE);
        if let Some(response) = device.request(&ID_QUERY, 0x07, 0x02, 500) {
            let mac = parse_id(&response);
            if !mac.is_empty() {
                self.mac = mac;
            }
        }
        self.device = Some(device);
        self.last_ping = std::time::Instant::now();
        true
    }

    pub fn poll(&mut self) -> DeviceSnapshot {
        if !self.ensure_device() {
            return self.disconnected(false, "未找到 HECATE GX03 Ultra 控制接口");
        }
        let device = self.device.as_ref().expect("device");
        let Some(info) = device.request(&INFO, 0x09, 0x00, 500) else {
            self.device = None;
            return self.disconnected(true, "设备无响应，已重新连接");
        };
        let raw = hex(&info);
        let left = if info[6] <= 100 { info[6] } else { 0 };
        let right = if info[7] <= 100 { info[7] } else { 0 };
        let case = if info[10] > 0 && info[10] <= 100 { info[10] } else { 0 };
        let connected = info[5] != 0 || left > 0 || right > 0;

        if connected && self.last_ping.elapsed() > std::time::Duration::from_secs(5) {
            self.last_ping = std::time::Instant::now();
            let _ = device.send(&PING);
            let _ = device.read(120);
        }
        if self.last_ping.elapsed() > std::time::Duration::from_secs(6) {
            self.last_ping = std::time::Instant::now();
        }

        DeviceSnapshot {
            hid_present: true,
            connected,
            battery_left: left,
            battery_right: right,
            battery_case: case,
            mac: self.mac.clone(),
            raw_info: raw,
            error: None,
        }
    }

    fn disconnected(&self, hid_present: bool, error: &str) -> DeviceSnapshot {
        DeviceSnapshot {
            hid_present,
            connected: false,
            battery_left: 0,
            battery_right: 0,
            battery_case: 0,
            mac: self.mac.clone(),
            raw_info: String::new(),
            error: Some(error.to_string()),
        }
    }

    pub fn set_device_mode(&mut self, cmd: u8, value: u8) -> Result<(), String> {
        if !self.ensure_device() {
            return Err("未找到设备".into());
        }
        let device = self.device.as_ref().expect("device");
        for _ in 0..2 {
            if device.request(&SESSION, 0x02, 0x06, 400).is_none() {
                return Err("耳机未连接或未响应（数据会话未建立）".into());
            }
        }
        let frame = [0xD0, 0x35, 0xBB, 0x02, cmd, value];
        let ack = device
            .request_quiet(&frame, 0x02, cmd, 500)
            .ok_or_else(|| "设备设置无应答".to_string())?;
        if ack.get(5).copied().unwrap_or(1) != 0 {
            return Err(format!("设备设置被拒绝（status={}）", ack[5]));
        }
        Ok(())
    }

    pub fn set_device_action(&mut self, cmd: u8, value: u8) -> Result<(), String> {
        if !self.ensure_device() {
            return Err("未找到设备".into());
        }
        let device = self.device.as_ref().expect("device");
        for _ in 0..2 {
            if device.request(&SESSION, 0x02, 0x06, 400).is_none() {
                return Err("耳机未连接或未响应（数据会话未建立）".into());
            }
        }
        let frame = [0xD0, 0x35, 0xBB, 0x02, cmd, value];
        device.send(&frame)
    }

    pub fn apply_eq(&mut self, bands: &[(f64, f64, f64)], global_gain: f64) -> Result<(), String> {
        if !self.ensure_device() {
            return Err("未找到设备".into());
        }
        let device = self.device.as_ref().expect("device");
        for _ in 0..2 {
            if device.request(&SESSION, 0x02, 0x06, 400).is_none() {
                return Err("耳机未连接或未响应（数据会话未建立）".into());
            }
        }
        let records = encode_bands(bands);
        for chunk in 0..2 {
            let mut frame = vec![0xD0, 0x35, 0xBB, 0x1B, 0x20, (chunk + 1) as u8];
            frame.extend_from_slice(&records[chunk * 25..(chunk + 1) * 25]);
            let ack = device
                .request_quiet(&frame, 0x02, 0x20, 500)
                .ok_or_else(|| "EQ 数据无应答".to_string())?;
            if ack[5] != 0 {
                return Err(format!("EQ 数据被拒绝（status={}）", ack[5]));
            }
        }
        let gain = encode_gain(global_gain);
        let frame = [0xD0, 0x35, 0xBB, 0x03, 0x21, gain.0, gain.1];
        let ack = device
            .request_quiet(&frame, 0x02, 0x21, 500)
            .ok_or_else(|| "全局增益无应答".to_string())?;
        if ack[5] != 0 {
            return Err(format!("全局增益被拒绝（status={}）", ack[5]));
        }
        Ok(())
    }
}

fn encode_bands(bands: &[(f64, f64, f64)]) -> Vec<u8> {
    let defaults = [32.0, 87.0, 158.0, 301.0, 541.0, 1001.0, 1851.0, 3431.0, 6351.0, 11761.0];
    let mut result = Vec::with_capacity(50);
    for i in 0..10 {
        let (frequency, gain, q) = bands.get(i).copied().unwrap_or((defaults[i], 0.0, 0.7));
        let frequency = frequency.round().clamp(20.0, 20000.0) as u16;
        let (whole, tenths) = encode_gain(gain);
        let q10 = (q * 10.0).round().clamp(1.0, 255.0) as u8;
        result.extend_from_slice(&[frequency.to_be_bytes()[0], frequency.to_be_bytes()[1], whole, tenths, q10]);
    }
    result
}

fn encode_gain(db: f64) -> (u8, u8) {
    let negative = db < 0.0;
    let abs = db.abs();
    let mut whole = abs.floor() as i32;
    let mut tenths = ((abs - abs.floor()) * 10.0).round() as i32;
    if tenths >= 10 {
        whole += 1;
        tenths = 0;
    }
    let mut encoded = (whole & 0x7F) as u8;
    if negative {
        encoded |= 0x80;
    }
    (encoded, tenths as u8)
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02X}")).collect()
}

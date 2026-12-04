// GX03 Ultra HID control driver (independent reimplementation)
// Protocol reverse-engineered from HECATE.exe <-> MI_04 Col03 traffic.
#![allow(non_snake_case, non_camel_case_types)]

use std::ffi::{c_void, OsStr};
use std::os::windows::ffi::OsStrExt;
use std::ptr;

type HANDLE = *mut c_void;
type BOOL = i32;
type DWORD = u32;
type ULONG = u32;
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
    cbSize: DWORD,
    InterfaceClassGuid: GUID,
    Flags: DWORD,
    Reserved: ULONG_PTR,
}

#[repr(C)]
struct HIDD_ATTRIBUTES {
    Size: DWORD,
    VendorID: u16,
    ProductID: u16,
    VersionNumber: u16,
}

#[repr(C)]
struct OVERLAPPED {
    Internal: ULONG_PTR,
    InternalHigh: ULONG_PTR,
    Offset: DWORD,
    OffsetHigh: DWORD,
    hEvent: HANDLE,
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
    fn Sleep(ms: DWORD);
}

fn wide(s: &str) -> Vec<u16> {
    OsStr::new(s).encode_wide().chain(std::iter::once(0)).collect()
}

struct Device {
    h: HANDLE,
    event: HANDLE,
}

impl Device {
    fn open_path(path: &[u16]) -> Option<Device> {
        let h = unsafe {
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
        if h == INVALID_HANDLE_VALUE {
            return None;
        }
        let event = unsafe { CreateEventW(ptr::null_mut(), 1, 0, ptr::null()) };
        Some(Device { h, event })
    }

    fn send(&self, frame: &[u8]) -> Result<DWORD, String> {
        let mut buf = [0u8; 64];
        let n = frame.len().min(64);
        buf[..n].copy_from_slice(&frame[..n]);
        let mut ov: OVERLAPPED = unsafe { std::mem::zeroed() };
        ov.hEvent = self.event;
        unsafe { ResetEvent(self.event) };
        let mut written = 0u32;
        let ok = unsafe { WriteFile(self.h, buf.as_ptr(), 64, &mut written, &mut ov) };
        if ok != 0 {
            return Ok(written);
        }
        let err = unsafe { GetLastError() };
        if err != ERROR_IO_PENDING {
            return Err(format!("WriteFile err={err}"));
        }
        let w = unsafe { WaitForSingleObject(self.event, 500) };
        if w != WAIT_OBJECT_0 {
            unsafe { CancelIoEx(self.h, &mut ov) };
            return Err("write timeout".into());
        }
        if unsafe { GetOverlappedResult(self.h, &mut ov, &mut written, 0) } == 0 {
            return Err(format!("write overlapped err={}", unsafe { GetLastError() }));
        }
        Ok(written)
    }

    fn recv(&self, timeout_ms: u32) -> Option<Vec<u8>> {
        let mut buf = [0u8; 64];
        let mut ov: OVERLAPPED = unsafe { std::mem::zeroed() };
        ov.hEvent = self.event;
        unsafe { ResetEvent(self.event) };
        let mut got = 0u32;
        let ok = unsafe { ReadFile(self.h, buf.as_mut_ptr(), 64, &mut got, &mut ov) };
        if ok == 0 {
            let err = unsafe { GetLastError() };
            if err != ERROR_IO_PENDING {
                return None;
            }
            let w = unsafe { WaitForSingleObject(self.event, timeout_ms) };
            if w != WAIT_OBJECT_0 {
                unsafe { CancelIoEx(self.h, &mut ov) };
                return None;
            }
            if unsafe { GetOverlappedResult(self.h, &mut ov, &mut got, 0) } == 0 {
                return None;
            }
        }
        Some(buf[..got as usize].to_vec())
    }
}

impl Drop for Device {
    fn drop(&mut self) {
        unsafe {
            CloseHandle(self.event);
            CloseHandle(self.h);
        }
    }
}

fn find_col(target: &str) -> Option<Vec<u16>> {
    unsafe {
        let mut guid = GUID { d1: 0, d2: 0, d3: 0, d4: [0; 8] };
        HidD_GetHidGuid(&mut guid);
        let set = SetupDiGetClassDevsW(&guid, ptr::null(), ptr::null_mut(), DIGCF_PRESENT | DIGCF_DEVICEINTERFACE);
        if set == INVALID_HANDLE_VALUE {
            return None;
        }
        let mut found: Option<Vec<u16>> = None;
        let mut di = SP_DEVICE_INTERFACE_DATA {
            cbSize: std::mem::size_of::<SP_DEVICE_INTERFACE_DATA>() as u32,
            InterfaceClassGuid: GUID { d1: 0, d2: 0, d3: 0, d4: [0; 8] },
            Flags: 0,
            Reserved: 0,
        };
        let mut i = 0u32;
        while SetupDiEnumDeviceInterfaces(set, ptr::null_mut(), &guid, i, &mut di) != 0 {
            i += 1;
            let mut needed = 0u32;
            SetupDiGetDeviceInterfaceDetailW(set, &mut di, ptr::null_mut(), 0, &mut needed, ptr::null_mut());
            if needed == 0 {
                continue;
            }
            let mut buf = vec![0u8; needed as usize];
            // SP_DEVICE_INTERFACE_DETAIL_DATA_W: cbSize at 0, path starts at offset 4
            *(buf.as_mut_ptr() as *mut u32) = if std::mem::size_of::<usize>() == 8 { 8 } else { 6 };
            if SetupDiGetDeviceInterfaceDetailW(set, &mut di, buf.as_mut_ptr() as *mut c_void, needed, &mut needed, ptr::null_mut()) == 0 {
                continue;
            }
            let path_u16 = buf[4..].as_ptr() as *const u16;
            let mut len = 0usize;
            while *path_u16.add(len) != 0 {
                len += 1;
            }
            let wide_path: Vec<u16> = std::slice::from_raw_parts(path_u16, len).to_vec();
            let lower = String::from_utf16_lossy(&wide_path).to_lowercase();
            if !lower.contains("vid_35bb") || !lower.contains("pid_a217") {
                continue;
            }
            let mut full = wide_path.clone();
            full.push(0);
            let h = CreateFileW(full.as_ptr(), 0, FILE_SHARE_READ | FILE_SHARE_WRITE, ptr::null_mut(), OPEN_EXISTING, 0, ptr::null_mut());
            if h == INVALID_HANDLE_VALUE {
                continue;
            }
            let mut attr = HIDD_ATTRIBUTES { Size: std::mem::size_of::<HIDD_ATTRIBUTES>() as u32, VendorID: 0, ProductID: 0, VersionNumber: 0 };
            let ok = HidD_GetAttributes(h, &mut attr);
            CloseHandle(h);
            if ok != 0 && attr.VendorID == 0x35BB && attr.ProductID == 0xA217 {
                println!("iface: {}", String::from_utf16_lossy(&wide_path));
                if lower.contains("mi_04") && lower.contains(target) {
                    found = Some(full);
                    break;
                }
            }
        }
        SetupDiDestroyDeviceInfoList(set);
        found
    }
}

fn hex(b: &[u8]) -> String {
    b.iter().map(|x| format!("{x:02X}")).collect::<Vec<_>>().join(" ")
}

fn transact(d: &Device, frame: &[u8]) -> Vec<Vec<u8>> {
    println!("TX {}", hex(frame));
    match d.send(frame) {
        Ok(n) => println!("  sent {n} bytes"),
        Err(e) => {
            println!("  send failed: {e}");
            return vec![];
        }
    }
    let mut out = vec![];
    for _ in 0..4 {
        match d.recv(200) {
            Some(r) => {
                println!("RX {}", hex(&r));
                out.push(r);
            }
            None => break,
        }
    }
    out
}

fn encode_eq(gains: &[f32], q10: u8) -> Vec<u8> {
    const FREQS: [u16; 10] = [32, 87, 158, 301, 541, 1001, 1851, 3431, 6351, 11761];
    let mut recs = Vec::new();
    for (i, g) in gains.iter().enumerate() {
        let neg = *g < 0.0;
        let abs = g.abs();
        let whole = abs.floor() as u8 & 0x7F;
        let tenths = ((abs - abs.floor()) * 10.0).round() as u8;
        let enc = if neg { 0x80 | whole } else { whole };
        recs.extend_from_slice(&[FREQS[i].to_be_bytes()[0], FREQS[i].to_be_bytes()[1], enc, tenths, q10]);
    }
    recs
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let col = if args.first().map(String::as_str) == Some("listen") {
        args.get(1).map(String::as_str).unwrap_or("col03")
    } else {
        "col03"
    };
    let path = match find_col(col) {
        Some(p) => p,
        None => {
            eprintln!("GX03 Ultra control interface (MI_04 Col03) not found");
            std::process::exit(1);
        }
    };
    let dev = match Device::open_path(&path) {
        Some(d) => d,
        None => {
            eprintln!("open failed err={}", unsafe { GetLastError() });
            std::process::exit(1);
        }
    };
    match args.first().map(String::as_str) {
        Some("info") => {
            transact(&dev, &[0xD0, 0x35, 0xBB, 0x01, 0x00]);
        }
        Some("version") => {
            transact(&dev, &[0xD0, 0x35, 0xBB, 0x01, 0x02]);
            transact(&dev, &[0xD0, 0x35, 0xBB, 0x01, 0xEF]);
        }
        Some("ping") => {
            transact(&dev, &[0xD0, 0x35, 0xBB, 0x02, 0x06, 0x01]);
        }
        Some("raw") => {
            let frame: Vec<u8> = args[1..]
                .iter()
                .filter_map(|s| u8::from_str_radix(s.trim_start_matches("0x"), 16).ok())
                .collect();
            transact(&dev, &frame);
        }
        Some("listen") => {
            let ms = args.get(2).and_then(|s| s.parse::<u64>().ok()).unwrap_or(15000);
            let deadline = std::time::Instant::now() + std::time::Duration::from_millis(ms);
            while std::time::Instant::now() < deadline {
                if let Some(r) = dev.recv(500) {
                    println!("RX {}", hex(&r));
                }
            }
        }
        Some("mode") => {
            if args.len() < 3 {
                eprintln!("usage: gx03ctl mode <cmd hex> <value hex>");
                std::process::exit(2);
            }
            let cmd = u8::from_str_radix(args[1].trim_start_matches("0x"), 16).unwrap_or(0);
            let value = u8::from_str_radix(args[2].trim_start_matches("0x"), 16).unwrap_or(0);
            transact(&dev, &[0xD0, 0x35, 0xBB, 0x02, 0x06, 0x00]);
            unsafe { Sleep(60) };
            transact(&dev, &[0xD0, 0x35, 0xBB, 0x02, 0x06, 0x00]);
            unsafe { Sleep(60) };
            transact(&dev, &[0xD0, 0x35, 0xBB, 0x02, cmd, value]);
        }
        Some("eq") => {
            let gains: Vec<f32> = args[1..].iter().filter_map(|s| s.parse().ok()).collect();
            if gains.len() != 10 {
                eprintln!("usage: gx03ctl eq <10 gains in dB>");
                std::process::exit(2);
            }
            let recs = encode_eq(&gains, 7);
            println!("encoded EQ: {}", hex(&recs));
            // Data session open: the official app always sends this twice before EQ chunks;
            // without it the device answers 02 20 01 (rejected) instead of 02 20 00 (ok).
            transact(&dev, &[0xD0, 0x35, 0xBB, 0x02, 0x06, 0x00]);
            unsafe { Sleep(60) };
            transact(&dev, &[0xD0, 0x35, 0xBB, 0x02, 0x06, 0x00]);
            unsafe { Sleep(60) };
            let mut f1 = vec![0xD0, 0x35, 0xBB, 0x1B, 0x20, 0x01];
            f1.extend_from_slice(&recs[..25]);
            transact(&dev, &f1);
            let mut f2 = vec![0xD0, 0x35, 0xBB, 0x1B, 0x20, 0x02];
            f2.extend_from_slice(&recs[25..]);
            transact(&dev, &f2);
            transact(&dev, &[0xD0, 0x35, 0xBB, 0x03, 0x21, 0x08, 0x05]);
            unsafe { Sleep(100) };
        }
        _ => {
            println!("usage: gx03ctl info | version | ping | eq <10 gains> | mode <cmd> <value> | listen <col01|col02|col03> [ms] | raw <hex bytes...>");
        }
    }
}
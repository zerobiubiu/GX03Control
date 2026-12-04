// HECATE hidapi.dll logger proxy (cdylib)
// Forwards every call to hidapi_real.dll and appends a hexdump line to a log file.
#![allow(non_snake_case)]

use std::ffi::{c_char, c_int, c_void};
use std::fs::OpenOptions;
use std::io::Write;
use std::sync::{LazyLock, Mutex};

type Handle = *mut c_void;
type SizeT = usize;

#[repr(C)]
pub struct HidDeviceInfoRaw {
    next: *mut HidDeviceInfoRaw,
    vendor_id: u16,
    product_id: u16,
    serial_number: *mut u16,
    manufacturer_string: *mut u16,
    product_string: *mut u16,
    release_number: u16,
    usage_page: u16,
    usage: u16,
    interface_number: c_int,
    path: *mut c_char,
}

#[link(name = "kernel32")]
extern "system" {
    fn GetModuleFileNameW(h: Handle, buf: *mut u16, len: u32) -> u32;
    fn LoadLibraryW(path: *const u16) -> Handle;
    fn GetProcAddress(h: Handle, name: *const c_char) -> *mut c_void;
    fn GetLastError() -> u32;
}

static REAL: LazyLock<usize> = LazyLock::new(load_real);
static LOG: LazyLock<Mutex<std::fs::File>> = LazyLock::new(open_log);

fn log_path() -> String {
    if let Ok(p) = std::env::var("HECATE_HID_LOG") {
        return p;
    }
    let dir = std::env::temp_dir();
    dir.join("hecate-cap").join("hid_log.txt").to_string_lossy().into_owned()
}

fn open_log() -> Mutex<std::fs::File> {
    let p = log_path();
    if let Some(parent) = std::path::Path::new(&p).parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let f = OpenOptions::new().create(true).append(true).open(&p).expect("open log");
    Mutex::new(f)
}

fn log_line(s: &str) {
    let m = &*LOG;
    if let Ok(mut f) = m.lock() {
        let ts = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);
        let _ = writeln!(f, "[{}] {}", ts, s);
        let _ = f.flush();
    }
}

fn hex(data: &[u8], cap: usize) -> String {
    let n = data.len().min(cap);
    let mut s = String::with_capacity(n * 3 + 16);
    for b in &data[..n] {
        s.push_str(&format!("{:02X} ", b));
    }
    if data.len() > cap {
        s.push_str(&format!("... (+{}B)", data.len() - cap));
    }
    s.trim_end().to_string()
}

fn exe_dir() -> std::path::PathBuf {
    let mut buf = [0u16; 1024];
    let n = unsafe { GetModuleFileNameW(std::ptr::null_mut(), buf.as_mut_ptr(), buf.len() as u32) } as usize;
    let p = String::from_utf16_lossy(&buf[..n]);
    std::path::Path::new(&p).parent().map(|x| x.to_path_buf()).unwrap_or_default()
}

fn load_real() -> usize {
    let dir = exe_dir();
    let cand = dir.join("hidapi_real.dll");
    let mut w: Vec<u16> = cand.to_string_lossy().encode_utf16().collect();
    w.push(0);
    let h = unsafe { LoadLibraryW(w.as_ptr()) };
    if h.is_null() {
        log_line(&format!("FATAL: LoadLibrary({}) failed err={}", cand.display(), unsafe { GetLastError() }));
    }
    h as usize
}

fn real() -> usize {
    *REAL
}

fn sym(name: &str) -> *mut c_void {
    let mut n: Vec<u8> = name.as_bytes().to_vec();
    n.push(0);
    unsafe { GetProcAddress(real() as Handle, n.as_ptr() as *const c_char) }
}

fn cstr_to_string(p: *const c_char) -> String {
    if p.is_null() { return String::new(); }
    let mut buf = Vec::new();
    unsafe {
        let mut i = 0isize;
        loop {
            let b = *p.offset(i) as u8;
            if b == 0 { break; }
            buf.push(b);
            i += 1;
            if i > 512 { break; }
        }
    }
    String::from_utf8_lossy(&buf).into_owned()
}

fn wstr_to_string(p: *const u16) -> String {
    if p.is_null() { return String::new(); }
    let mut buf = Vec::new();
    unsafe {
        let mut i = 0isize;
        loop {
            let w = *p.offset(i);
            if w == 0 { break; }
            buf.push(w);
            i += 1;
            if i > 512 { break; }
        }
    }
    String::from_utf16_lossy(&buf)
}

#[no_mangle]
pub extern "C" fn hid_init() -> c_int {
    let f: extern "C" fn() -> c_int = unsafe { std::mem::transmute(sym("hid_init")) };
    let r = f();
    log_line(&format!("hid_init -> {}", r));
    r
}

#[no_mangle]
pub extern "C" fn hid_exit() -> c_int {
    let f: extern "C" fn() -> c_int = unsafe { std::mem::transmute(sym("hid_exit")) };
    let r = f();
    log_line(&format!("hid_exit -> {}", r));
    r
}

#[no_mangle]
pub extern "C" fn hid_enumerate(vid: u16, pid: u16) -> *mut HidDeviceInfoRaw {
    let f: extern "C" fn(u16, u16) -> *mut HidDeviceInfoRaw =
        unsafe { std::mem::transmute(sym("hid_enumerate")) };
    let head = f(vid, pid);
    log_line(&format!("hid_enumerate(vid={:04X},pid={:04X}) -> {:?}", vid, pid, head));
    head
}

#[no_mangle]
pub extern "C" fn hid_free_enumeration(devs: *mut HidDeviceInfoRaw) {
    let f: extern "C" fn(*mut HidDeviceInfoRaw) =
        unsafe { std::mem::transmute(sym("hid_free_enumeration")) };
    f(devs)
}

#[no_mangle]
pub extern "C" fn hid_open_path(path: *const c_char) -> Handle {
    let f: extern "C" fn(*const c_char) -> Handle = unsafe { std::mem::transmute(sym("hid_open_path")) };
    let h = f(path);
    log_line(&format!("hid_open_path('{}') -> {:?}", cstr_to_string(path), h));
    h
}

#[no_mangle]
pub extern "C" fn hid_write(dev: Handle, data: *const u8, len: SizeT) -> c_int {
    let f: extern "C" fn(Handle, *const u8, SizeT) -> c_int =
        unsafe { std::mem::transmute(sym("hid_write")) };
    let r = f(dev, data, len);
    let slice = if data.is_null() { &[][..] } else { unsafe { std::slice::from_raw_parts(data, len) } };
    log_line(&format!("W hid_write h={:?} len={} -> {} err={} | {}", dev, len, r, unsafe { GetLastError() }, hex(slice, 96)));
    r
}

#[no_mangle]
pub extern "C" fn hid_read_timeout(dev: Handle, data: *mut u8, len: SizeT, ms: c_int) -> c_int {
    let f: extern "C" fn(Handle, *mut u8, SizeT, c_int) -> c_int =
        unsafe { std::mem::transmute(sym("hid_read_timeout")) };
    let r = f(dev, data, len, ms);
    if r > 0 && !data.is_null() {
        let slice = unsafe { std::slice::from_raw_parts(data, r as usize) };
        log_line(&format!("R hid_read_timeout h={:?} len={} ms={} -> {} | {}", dev, len, ms, r, hex(slice, 96)));
    } else if r < 0 {
        log_line(&format!("R hid_read_timeout h={:?} len={} ms={} -> {} err={}", dev, len, ms, r, unsafe { GetLastError() }));
    }
    r
}

#[no_mangle]
pub extern "C" fn hid_send_feature_report(dev: Handle, data: *const u8, len: SizeT) -> c_int {
    let f: extern "C" fn(Handle, *const u8, SizeT) -> c_int =
        unsafe { std::mem::transmute(sym("hid_send_feature_report")) };
    let r = f(dev, data, len);
    let slice = if data.is_null() { &[][..] } else { unsafe { std::slice::from_raw_parts(data, len) } };
    log_line(&format!("W send_feature h={:?} len={} -> {} err={} | {}", dev, len, r, unsafe { GetLastError() }, hex(slice, 96)));
    r
}

#[no_mangle]
pub extern "C" fn hid_get_feature_report(dev: Handle, data: *mut u8, len: SizeT) -> c_int {
    let f: extern "C" fn(Handle, *mut u8, SizeT) -> c_int =
        unsafe { std::mem::transmute(sym("hid_get_feature_report")) };
    let r = f(dev, data, len);
    if r > 0 && !data.is_null() {
        let slice = unsafe { std::slice::from_raw_parts(data, r as usize) };
        log_line(&format!("R get_feature h={:?} len={} -> {} | {}", dev, len, r, hex(slice, 96)));
    } else {
        log_line(&format!("R get_feature h={:?} len={} -> {} err={}", dev, len, r, unsafe { GetLastError() }));
    }
    r
}

#[no_mangle]
pub extern "C" fn hid_error(dev: Handle) -> *const u16 {
    let f: extern "C" fn(Handle) -> *const u16 = unsafe { std::mem::transmute(sym("hid_error")) };
    f(dev)
}

#[no_mangle]
pub extern "C" fn hid_close(dev: Handle) {
    let f: extern "C" fn(Handle) = unsafe { std::mem::transmute(sym("hid_close")) };
    log_line(&format!("hid_close h={:?}", dev));
    f(dev)
}

// Keep the compiler from complaining about unused helpers.
#[allow(dead_code)]
fn _unused() {
    let _ = cstr_to_string;
    let _ = wstr_to_string;
}
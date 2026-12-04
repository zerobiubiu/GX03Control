//! 装配层：应用状态、托盘与后台运行、命令注册与状态轮询线程；业务命令在 commands/，协议在 hid.rs，音频在 audio.rs。
mod audio;
mod commands;
mod hid;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager, Runtime, WindowEvent};
use tauri_winrt_notification::{Scenario, Toast};
use windows::core::w;
use windows::Win32::Foundation::{GetLastError, ERROR_ALREADY_EXISTS, HANDLE, WAIT_OBJECT_0};
use windows::Win32::System::Threading::{
    CreateEventW, CreateMutexW, SetEvent, WaitForSingleObject, INFINITE,
};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    RegisterHotKey, UnregisterHotKey, MOD_ALT, MOD_CONTROL, VK_H,
};
use windows::Win32::UI::Shell::SetCurrentProcessExplicitAppUserModelID;
use windows::Win32::UI::WindowsAndMessaging::{GetMessageW, MSG, WM_HOTKEY};
use winreg::enums::HKEY_CURRENT_USER;
use winreg::RegKey;

/// 托盘“退出”与普通关窗要区分，避免退出时再被 CloseRequested 拦回托盘。
static EXITING: AtomicBool = AtomicBool::new(false);

const SINGLE_INSTANCE_MUTEX: windows::core::PCWSTR = w!("Local\\GX03Control.SingleInstance");
const ACTIVATE_EVENT: windows::core::PCWSTR = w!("Local\\GX03Control.Activate");
const HOTKEY_ID: i32 = 0x4758;
const APP_ID: &str = "com.gx03.control";
const HEADSET_CONNECT_TITLE: &str = "耳机已连接";
const HEADSET_DISCONNECT_TITLE: &str = "耳机已断开";
const RECEIVER_CONNECT_TITLE: &str = "接收器已连接";
const RECEIVER_DISCONNECT_TITLE: &str = "接收器已断开";

fn register_app_user_model_id() {
    let Ok(exe) = std::env::current_exe() else {
        return;
    };
    let Ok((key, _)) = RegKey::predef(HKEY_CURRENT_USER)
        .create_subkey(format!(r"SOFTWARE\Classes\AppUserModelId\{APP_ID}"))
    else {
        return;
    };
    let _ = key.set_value("DisplayName", &"GX03 控制中心");
    let _ = key.set_value("IconBackgroundColor", &"0");
    let _ = key.set_value("IconUri", &exe.to_string_lossy().to_string());
}

fn notify_headset_connected() {
    let _ = Toast::new(APP_ID)
        .title(HEADSET_CONNECT_TITLE)
        .scenario(Scenario::Reminder)
        .text1("点击将默认播放设备切换到 HECATE GX03 ULTRA。")
        .add_button("切换到耳机", "switch")
        .on_activated(|action| {
            if matches!(action.as_deref(), None | Some("switch")) {
                if let Err(error) = audio::switch_to_headset() {
                    notify_audio_error(error);
                }
            }
            Ok(())
        })
        .show();
}

fn notify_headset_disconnected() {
    let _ = Toast::new(APP_ID)
        .title(HEADSET_DISCONNECT_TITLE)
        .scenario(Scenario::Reminder)
        .text1("点击恢复之前的播放设备。")
        .add_button("恢复原设备", "restore")
        .on_activated(|action| {
            if matches!(action.as_deref(), None | Some("restore")) {
                if let Err(error) = audio::restore_previous_default() {
                    notify_audio_error(error);
                }
            }
            Ok(())
        })
        .show();
}

fn notify_receiver_disconnected() {
    let _ = Toast::new(APP_ID)
        .title(RECEIVER_DISCONNECT_TITLE)
        .scenario(Scenario::Reminder)
        .text1("USB 接收器已移除；点击恢复之前的播放设备。")
        .add_button("恢复原设备", "restore")
        .on_activated(|action| {
            if matches!(action.as_deref(), None | Some("restore")) {
                if let Err(error) = audio::restore_previous_default() {
                    notify_audio_error(error);
                }
            }
            Ok(())
        })
        .show();
}

fn notify_receiver_connected() {
    let _ = Toast::new(APP_ID)
        .title(RECEIVER_CONNECT_TITLE)
        .text1("接收器已上线，等待耳机连接。")
        .show();
}

fn notify_audio_error(error: String) {
    let _ = Toast::new(APP_ID)
        .title("GX03 切换失败")
        .text1(&error)
        .show();
}

/// 原生 RegisterHotKey：Ctrl+Alt+H，消息只投递到本线程队列。
fn start_global_hotkey() {
    std::thread::spawn(move || unsafe {
        if RegisterHotKey(None, HOTKEY_ID, MOD_CONTROL | MOD_ALT, VK_H.0 as u32).is_err() {
            return;
        }
        let mut message = MSG::default();
        while GetMessageW(&mut message, None, 0, 0).as_bool() {
            if message.message == WM_HOTKEY {
                if let Err(error) = audio::switch_to_headset() {
                    notify_audio_error(error);
                }
            }
        }
        let _ = UnregisterHotKey(None, HOTKEY_ID);
    });
}

enum SingleInstance {
    /// 当前进程是首个实例；event 用于接收后续启动的恢复请求。
    Primary { mutex: HANDLE, event: HANDLE },
    /// 已有实例：已发出恢复信号，当前进程直接退出。
    Secondary,
    /// 命名对象创建失败，退化为不启用单实例，而不是阻止应用启动。
    Unavailable,
}

fn acquire_single_instance() -> SingleInstance {
    // 先创建/打开事件，再创建互斥量：当互斥量对其他进程可见时，事件对象一定已存在，
    // 第二个实例的 SetEvent 不会因首个实例尚未创建事件而丢失。
    let event = match unsafe { CreateEventW(None, false, false, ACTIVATE_EVENT) } {
        Ok(handle) => handle,
        Err(_) => return SingleInstance::Unavailable,
    };

    let mutex = match unsafe { CreateMutexW(None, false, SINGLE_INSTANCE_MUTEX) } {
        Ok(handle) => handle,
        Err(_) => return SingleInstance::Unavailable,
    };

    if unsafe { GetLastError() } == ERROR_ALREADY_EXISTS {
        let _ = unsafe { SetEvent(event) };
        return SingleInstance::Secondary;
    }

    SingleInstance::Primary { mutex, event }
}

/// 第二个实例启动时通过命名事件唤醒首个实例；窗口操作回到主线程执行。
fn start_activation_waiter<R: Runtime>(app: tauri::AppHandle<R>, event: usize) {
    std::thread::spawn(move || {
        let event = windows::Win32::Foundation::HANDLE(event as *mut std::ffi::c_void);
        loop {
            let result = unsafe { WaitForSingleObject(event, INFINITE) };
            if result != WAIT_OBJECT_0 {
                std::thread::sleep(Duration::from_millis(250));
                continue;
            }
            let app = app.clone();
            let show_app = app.clone();
            let _ = app.run_on_main_thread(move || show_main_window(&show_app));
        }
    });
}

pub struct AppState {
    pub(crate) hid: Mutex<hid::HidService>,
}

/// 从托盘恢复主窗口；隐藏或最小化后都走同一入口。
fn show_main_window<R: Runtime>(app: &tauri::AppHandle<R>) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

/// 托盘图标 + 菜单：左键恢复窗口，右键显示“显示主界面 / 切换到耳机 / 退出”。
fn create_tray<R: Runtime>(app: &tauri::App<R>) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "show", "显示主界面", true, None::<&str>)?;
    let switch = MenuItem::with_id(app, "switch-audio", "切换到耳机", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(app, &[&show, &switch, &separator, &quit])?;

    let mut builder = TrayIconBuilder::with_id("main")
        .tooltip("GX03 控制中心 · 后台运行")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => show_main_window(app),
            "switch-audio" => {
                std::thread::spawn(move || {
                    if let Err(error) = audio::switch_to_headset() {
                        notify_audio_error(error);
                    }
                });
            }
            "quit" => {
                EXITING.store(true, Ordering::SeqCst);
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    let tray = builder.build(app)?;
    app.manage(tray);
    Ok(())
}

pub fn run() {
    let instance = acquire_single_instance();
    let (instance_mutex, activation_event) = match instance {
        SingleInstance::Secondary => return,
        SingleInstance::Primary { mutex, event } => (Some(mutex), Some(event.0 as usize)),
        SingleInstance::Unavailable => (None, None),
    };
    // 保持命名互斥量句柄打开直到进程退出；第二个实例据此识别首个实例。
    let _instance_mutex = instance_mutex;

    let state = Arc::new(AppState {
        hid: Mutex::new(hid::HidService::new()),
    });

    tauri::Builder::default()
        .manage(state.clone())
        .invoke_handler(tauri::generate_handler![
            commands::device::get_status,
            commands::device::apply_eq,
            commands::device::set_device_mode,
            commands::device::set_device_action,
            commands::audio::set_volume,
            commands::audio::set_mute,
            commands::audio::switch_default_audio,
            commands::audio::restore_default_audio,
            commands::storage::load_config,
            commands::storage::save_config,
            commands::storage::list_profiles,
            commands::storage::save_profile,
            commands::storage::update_profile,
            commands::storage::delete_profile,
            commands::storage::load_settings,
            commands::storage::save_settings,
            commands::storage::set_autostart,
            commands::storage::open_config_dir,
            commands::firmware::firmware_info,
            commands::firmware::open_firmware_dir
        ])
        .setup(move |app| {
            register_app_user_model_id();
            let _ = unsafe { SetCurrentProcessExplicitAppUserModelID(w!("com.gx03.control")) };
            create_tray(app)?;
            start_global_hotkey();

            let window = app
                .get_webview_window("main")
                .ok_or_else(|| tauri::Error::WindowNotFound)?;
            let hide_window = window.clone();
            window.on_window_event(move |event| {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    if EXITING.load(Ordering::SeqCst) {
                        return;
                    }
                    api.prevent_close();
                    let _ = hide_window.hide();
                }
            });

            if let Some(event) = activation_event {
                start_activation_waiter(app.handle().clone(), event);
            }

            commands::storage::migrate_autostart_background();

            let start_hidden = std::env::args().any(|arg| arg == "--background" || arg == "--tray");
            if !start_hidden {
                show_main_window(app.handle());
            }

            let handle = app.handle().clone();
            let state = state.clone();
            std::thread::spawn(move || {
                let mut previous_hid: Option<bool> = None;
                let mut previous_connected: Option<bool> = None;
                loop {
                    let payload = commands::device::build_status(&state);
                    if let (Some(hid_before), Some(link_before)) = (previous_hid, previous_connected) {
                        if hid_before != payload.hid_present {
                            if payload.hid_present {
                                notify_receiver_connected();
                            } else {
                                notify_receiver_disconnected();
                            }
                        }
                        // 耳机链路断开只在接收器仍在线时算耳机断开；
                        // 接收器拔出单独报“接收器已断开”，不冒充耳机断开。
                        if payload.hid_present {
                            if !link_before && payload.connected {
                                notify_headset_connected();
                            } else if link_before && !payload.connected && hid_before {
                                notify_headset_disconnected();
                            }
                        }
                    }
                    previous_hid = Some(payload.hid_present);
                    previous_connected = Some(payload.connected);
                    let _ = handle.emit("status", payload);
                    std::thread::sleep(std::time::Duration::from_millis(1000));
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
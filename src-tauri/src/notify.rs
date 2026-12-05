//! 通知层：所有系统 Toast 的唯一出口。发送前先向 shell 查询系统是否接受通知：
//! 全屏/独占全屏、演示模式、锁屏/屏保、Windows OOBE 安静时间时静默跳过，不打扰用户。
//! 专注助手/勿扰与单应用通知开关由 Windows 通知平台自行拦截，这里不再重复判断。
use tauri_winrt_notification::{Scenario, Toast};
use windows::Win32::UI::Shell::{
    SHQueryUserNotificationState, QUERY_USER_NOTIFICATION_STATE, QUNS_ACCEPTS_NOTIFICATIONS,
    QUNS_APP,
};

pub(crate) const APP_ID: &str = "com.gx03.control";
const HEADSET_CONNECT_TITLE: &str = "耳机已连接";
const HEADSET_DISCONNECT_TITLE: &str = "耳机已断开";
const RECEIVER_CONNECT_TITLE: &str = "接收器已连接";
const RECEIVER_DISCONNECT_TITLE: &str = "接收器已断开";

/// 只有 Windows 明确报告“接受通知”或其前台为 Store 应用时才发送；
/// 其余状态（锁屏/屏保、全屏应用、独占全屏 D3D、演示模式、OOBE 安静时间）一律静默。
///
/// `QUNS_QUIET_TIME` 是 Windows 的 OOBE 安静期（新用户首次登录、系统升级或重装后的首小时），
/// 不是专注助手/勿扰；官方文档要求该状态下只显示关键通知，本程序的设备提醒不属于关键通知，
/// 因此同样静默。专注助手/勿扰由 Windows 通知平台负责拦截，不在此判断。
fn state_allows_notifications(state: QUERY_USER_NOTIFICATION_STATE) -> bool {
    state == QUNS_ACCEPTS_NOTIFICATIONS || state == QUNS_APP
}

/// 查询系统当前通知准入状态；查询失败时不擅自静默，沿用原有行为按允许处理。
fn notifications_allowed() -> bool {
    match unsafe { SHQueryUserNotificationState() } {
        Ok(state) => {
            let allowed = state_allows_notifications(state);
            if !allowed {
                #[cfg(debug_assertions)]
                eprintln!(
                    "[notify] 系统当前不接受通知（QUERY_USER_NOTIFICATION_STATE={}），跳过 Toast",
                    state.0
                );
            }
            allowed
        }
        Err(_error) => {
            #[cfg(debug_assertions)]
            eprintln!("[notify] 查询通知准入状态失败：{_error}，按允许处理");
            true
        }
    }
}

pub(crate) fn notify_headset_connected() {
    if !notifications_allowed() {
        return;
    }
    let _ = Toast::new(APP_ID)
        .title(HEADSET_CONNECT_TITLE)
        .scenario(Scenario::Reminder)
        .text1("点击将默认播放设备切换到 HECATE GX03 ULTRA。")
        .add_button("切换到耳机", "switch")
        .on_activated(|action| {
            if matches!(action.as_deref(), None | Some("switch")) {
                if let Err(error) = crate::audio::switch_to_headset() {
                    notify_audio_error(error);
                }
            }
            Ok(())
        })
        .show();
}

pub(crate) fn notify_headset_disconnected() {
    if !notifications_allowed() {
        return;
    }
    let _ = Toast::new(APP_ID)
        .title(HEADSET_DISCONNECT_TITLE)
        .scenario(Scenario::Reminder)
        .text1("点击恢复之前的播放设备。")
        .add_button("恢复原设备", "restore")
        .on_activated(|action| {
            if matches!(action.as_deref(), None | Some("restore")) {
                if let Err(error) = crate::audio::restore_previous_default() {
                    notify_audio_error(error);
                }
            }
            Ok(())
        })
        .show();
}

pub(crate) fn notify_receiver_disconnected() {
    if !notifications_allowed() {
        return;
    }
    let _ = Toast::new(APP_ID)
        .title(RECEIVER_DISCONNECT_TITLE)
        .scenario(Scenario::Reminder)
        .text1("USB 接收器已移除；点击恢复之前的播放设备。")
        .add_button("恢复原设备", "restore")
        .on_activated(|action| {
            if matches!(action.as_deref(), None | Some("restore")) {
                if let Err(error) = crate::audio::restore_previous_default() {
                    notify_audio_error(error);
                }
            }
            Ok(())
        })
        .show();
}

pub(crate) fn notify_receiver_connected() {
    if !notifications_allowed() {
        return;
    }
    let _ = Toast::new(APP_ID)
        .title(RECEIVER_CONNECT_TITLE)
        .text1("接收器已上线，等待耳机连接。")
        .show();
}

pub(crate) fn notify_audio_error(error: String) {
    if !notifications_allowed() {
        return;
    }
    let _ = Toast::new(APP_ID)
        .title("GX03 切换失败")
        .text1(&error)
        .show();
}

#[cfg(test)]
mod tests {
    use super::*;
    use windows::Win32::UI::Shell::{
        QUNS_BUSY, QUNS_NOT_PRESENT, QUNS_PRESENTATION_MODE, QUNS_QUIET_TIME,
        QUNS_RUNNING_D3D_FULL_SCREEN,
    };

    #[test]
    fn only_accepting_states_allow_toasts() {
        assert!(state_allows_notifications(QUNS_ACCEPTS_NOTIFICATIONS));
        assert!(state_allows_notifications(QUNS_APP));
        for suppressed in [
            QUNS_NOT_PRESENT,
            QUNS_BUSY,
            QUNS_RUNNING_D3D_FULL_SCREEN,
            QUNS_PRESENTATION_MODE,
            QUNS_QUIET_TIME,
        ] {
            assert!(
                !state_allows_notifications(suppressed),
                "状态 {} 不应允许通知",
                suppressed.0
            );
        }
    }
}

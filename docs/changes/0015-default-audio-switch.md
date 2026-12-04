# 0015 默认播放设备切换、托盘/快捷键与连接通知

- 状态：已执行
- 影响范围：`src-tauri/src/audio.rs`、`commands/audio.rs`、`lib.rs`、`Cargo.toml`、`capabilities/default.json`、`src/platform/commands.ts`
- 前置文档：[0014-sound-control-options.md](0014-sound-control-options.md)、[0011-tray-background.md](0011-tray-background.md)、[0013-tray-autostart-hidden.md](0013-tray-autostart-hidden.md)

## 背景

用户要求：

1. 托盘右键菜单一键把系统默认播放设备切到耳机；
2. 连接/断开耳机时弹通知，点击通知执行切换或恢复；
3. 注册全局快捷键切换默认播放设备；
4. 说明 Windows 是否自带同类快捷键。

这是一次系统级音频集成，不涉及 HID 设置。耳机佩戴状态已在 0014 验证不可读，所以本次不实现“佩戴自动切换”。

## 实现

### 默认播放设备

`src-tauri/src/audio.rs`：

- 定义未公开的 `IPolicyConfig` COM 接口（CLSID `{870AF99C-171D-4F9E-AF0D-E63DF40C2BC9}`，IID `{F8679F50-850A-41CF-9C72-430F290290C8}`），`SetDefaultEndpoint` 使用 PDB 验证的 vtable 槽位。
- `switch_to_headset()`：
  - 通过既有注册表定位 HECATE 音频端点；
  - 记录当前默认端点 ID（仅当当前不是耳机）；
  - 对 `eConsole`、`eMultimedia` 设置默认端点。
- `restore_previous_default()`：
  - 读取切换前保存的端点；
  - 仅在端点仍为 ACTIVE 时恢复；
  - 失败时保留记录，便于重试。
- 记录保存在进程内 `Mutex<Option<String>>`，应用退出后丢失。
- 注意：`CoCreateInstance::<IPolicyConfig>` 必须直接请求 IPolicyConfig；只拿 `IUnknown` 后按 vtable 调 `slot 13` 会返回成功但设备不变（实测无效，已修正）。

### 托盘菜单

`src-tauri/src/lib.rs`：

- 托盘菜单新增“切换到耳机”。
- 点击后在后台线程调用 `audio::switch_to_headset()`；失败时发“GX03 切换失败”Toast。

### 全局快捷键

- 使用原生 Win32 `RegisterHotKey`：**Ctrl+Alt+H**。
- 注册线程只处理 `WM_HOTKEY`，不依赖 WebView。
- 注册失败不会阻止应用启动，当前界面不显示失败原因（已知限制）。
- Windows **没有**内置的默认播放设备切换全局快捷键；只能由应用注册，或使用 SoundSwitch 等第三方工具。部分键盘有厂商音频切换键，但不是系统统一能力。

### 连接/断开通知

区分**接收器（USB dongle）**和**耳机链路**：

| 事件 | 标题 | 按钮 | 动作 |
|---|---|---|---|
| 接收器上线 | 接收器已连接 | 无 | 仅提示，等待耳机连接 |
| 接收器拔出 | 接收器已断开 | 恢复原设备 | 恢复切换前的默认播放设备 |
| 耳机链路连接 | 耳机已连接 | 切换到耳机 | 切到 HECATE |
| 耳机链路断开 | 耳机已断开 | 恢复原设备 | 恢复切换前的默认播放设备 |

- 不使用 `tauri-plugin-notification`：其 Windows 实现走 `notify-rust`，在未安装/无按钮场景下会显示 PowerShell 身份，且点击回调不可靠。
- 使用直接依赖 `tauri-winrt-notification`：
  - `Toast::new("com.gx03.control")`，`Scenario::Reminder` 让通知保持到用户操作/关闭，避免 5 秒内来不及点击。
  - 点击正文或按钮都通过 `on_activated` 处理；按钮 action 为 `switch` / `restore`，正文 action 为空，按通知类型执行对应动作。
- 启动时写 `HKCU\Software\Classes\AppUserModelId\com.gx03.control` 的 `DisplayName` / `IconUri`，并调用 `SetCurrentProcessExplicitAppUserModelID`。
- 状态线程同时跟踪 `hid_present`（接收器）和 `connected`（耳机链路）：
  - 接收器变化只发接收器通知；
  - 耳机链路变化只在接收器仍在线时发耳机通知；
  - 接收器拔出不会冒充“耳机已断开”。
- 通知显示**不依赖主窗口**，后台托盘状态也能触发。

### 前端 API

`src/platform/commands.ts` 新增：

```ts
switchDefault: () => invoke<string>("switch_default_audio")
restoreDefault: () => invoke<string>("restore_default_audio")
```

当前没有页面按钮；仅托盘、快捷键和通知使用。

## 验证

### 已执行

| 检查 | 方式 | 结果 |
|---|---|---|
| 默认设备切换 | CDP 调用 `switch_default_audio` | 从 `QSN-CBB (NVIDIA High Definition Audio)` 切到 `扬声器 (HECATE GX03 Ultra)` |
| 恢复上一设备 | CDP 调用 `restore_default_audio` | 从 HECATE 恢复到 NVIDIA |
| 托盘一键切换 | 右键托盘菜单，点击“切换到耳机” | 默认设备切到 HECATE |
| 全局快捷键 | 发送 Ctrl+Alt+H | 默认设备从 NVIDIA 切到 HECATE（最终构建实测） |
| AUMID 注册 | 读 `HKCU\Software\Classes\AppUserModelId\com.gx03.control` | `DisplayName=GX03 控制中心`，`IconUri` 指向当前 exe |
| 耳机连接 Toast | 双耳从盒中戴上（接收器在线） | 显示“GX03 控制中心 / 耳机已连接 / 切换到耳机” |
| 耳机连接按钮 | 默认设备 NVIDIA 时点击“切换到耳机” | 默认设备切到 HECATE |
| 耳机断开 Toast | 双耳放回充电盒（接收器仍在线） | 显示“耳机已断开 / 恢复原设备”，不是“接收器已断开” |
| 耳机断开按钮 | 默认设备 HECATE 时点击“恢复原设备” | 默认设备恢复到 NVIDIA |
| 接收器断开 Toast | 拔 USB 接收器（耳机在盒内） | 显示“接收器已断开 / 恢复原设备”，不是“耳机已断开” |
| 接收器上线 Toast | 关闭上一条 Reminder 后插回接收器 | 显示“接收器已连接 / 接收器已上线，等待耳机连接”，无按钮、不切换音频 |
| 构建 | `bun run build` | 通过；74 个 TS/TSX，0 违规 |
| 测试 | `bun test` | 25 pass / 0 fail |
| release | `bunx tauri build --no-bundle` | 通过 |

### 残余限制

- Windows 通知队列会串行显示 Reminder：上一条未关闭时，后一条不会叠加。四类通知均已单独验证；实际连续事件需先处理/关闭当前通知。
- 通知点击仅在 Toast 仍在屏幕时可靠；移入通知中心后 Windows 可能不再上报。
- 热键冲突/注册失败时没有 UI 提示。
- 应用退出后“切换前设备”记录丢失；下次启动不恢复。
- 仅设置 `eConsole`/`eMultimedia`，不改变通信设备。
- 未实现佩戴自动切换（无可靠佩戴信号，见 0014）。

## 版本

版本号保持 2.3.0；发布时按项目版本规则递增。
# 0018 托盘单击切换、Esc 收起与移除充电盒电量误报

- 状态：已执行
- 影响范围：`src-tauri/src/lib.rs`、`src-tauri/src/hid.rs`、`src-tauri/src/commands/device.rs`、`src/app/App.tsx`、`src/entities/device/types.ts`、`src/entities/device/connection.test.ts`、`src/pages/device/DevicePage.tsx`、`README.md`、`docs/PROTOCOL.md`、`docs/STATUS.md`、`tools/gx03ctl/PROTOCOL.md`、`tools/gx03ctl/README.md`
- 前置文档：[0011-tray-background.md](0011-tray-background.md)、[0017-notification-fullscreen-gate.md](0017-notification-fullscreen-gate.md)

## 背景

1. 托盘左键原来只“恢复窗口”，要求改为单击展开、再单击收起。
2. 主界面需要支持 Esc 收起（关闭即隐藏到托盘）。
3. 设备页“充电盒电量”显示不准确。

### 充电盒电量核查

用官方 HECATE 1.2.0 与原始帧做对照：

- `01 00` 帧（耳机连接）：`D0 35 BB 09 00 03 63 64 00 01 27 01 1D`。第 9/10 字节 `01 27` 与第 11/12 字节 `01 1D` 分别是耳机固件 1.3.9（0x27=39 → 3.9）与接收器固件 1.2.9（0x1D=29 → 2.9），与 STATUS 记录的设备固件版本一致；第 10 字节曾被当作充电盒电量。
- 耳机在盒内休眠时帧变为 `D0 35 BB 09 00 00 00 00 00 00 00 01 1D`：耳机固件字节（9/10）归零，接收器固件（11/12=`01 1D`）保持不变，进一步证明低字节是版本号而不是盒电量。
- 同一时刻官方软件（开启 `QT_ACCESSIBILITY=1`，UIA 读取设备页）只显示 `L 100%`、`R 94%`，**没有充电盒电量**；设备卡片与设备详情页均不显示。
- 结论：此前界面上的“充电盒 39%”是按耳机固件字节低字节显示的虚假值，属于误报。

## 方案

### 托盘左键切换

`lib.rs` 新增 `toggle_main_window`：

- 窗口可见且未最小化 → `hide()`；
- 其余情况 → `show()` + `unminimize()` + `set_focus()`。
- 托盘菜单“显示主界面”与第二实例唤醒仍走原 `show_main_window`（只显示，不切换）。

### Esc 收起

`App.tsx` 注册 `keydown`：`Escape` 时调用 `getCurrentWindow().close()`，复用既有 `CloseRequested → hide()` 路径收起窗口。

- 弹窗/下拉打开时让组件自行处理 Esc：存在 `[aria-modal="true"]`、`[role="menu"]`、`[role="listbox"]` 时不收起窗口。
- 事件已 `defaultPrevented` 时同样不处理。

### 移除充电盒电量

- 后端：`DeviceSnapshot` / `StatusPayload` 删除 `battery_case`；`poll()` 不再读取第 10 字节。
- 前端：`Status` 删除 `batteryCase`，设备页删除“充电盒”卡片，电量区改为两列；说明文案注明“设备与官方软件均不提供充电盒电量”。
- 协议文档同步：第 10 字节的充电盒推断标记为已证伪。

## 验证

### 已执行

| 检查 | 方式 | 结果 |
|---|---|---|
| Rust 编译 | `cargo check` | 通过 |
| 前端构建 | `bun run build` | 架构门禁 + tsc + vite 通过 |
| 单测 | `bun test` | 25 pass / 0 fail |
| 发布构建 | `bunx tauri build --no-bundle` | 通过 |
| 设备页电量卡 | CDP 读取 DOM `.stat-tile` | 仅“左耳 87%”“右耳 100%”，无充电盒卡片 |
| Esc 收起 | CDP `Input.dispatchKeyEvent` 发 Escape，Win32 `EnumWindows` 查 `Tauri Window` | `IsWindowVisible=False` |
| 托盘单击切换 | UIA Invoke `SystemTray.NormalButton`（GX03 托盘图标）两次 | `before=False → after1=True → after2=False` |
| 官方软件对照 | 官方 1.2.0 隐藏窗口 + UIA | 设备页仅 `L 100%`、`R 94%`，无充电盒电量 |

### 残余限制

- 托盘双击会等价触发两次切换，最终状态与单击一次相同；未额外做去抖。
- Esc 在弹窗/下拉打开时只关闭浮层，不收起窗口（有意行为）。
- 充电盒电量当前不可得；若后续能从固件/协议确认字段，可恢复显示，但需以官方显示或可信基准验证。
- 托盘切换依赖 Windows 左键 Click 事件；托盘图标位于 Win11 溢出区时需展开后才能点击（与系统行为一致）。

## 版本

版本号保持 2.3.0；发布时按项目版本规则递增。
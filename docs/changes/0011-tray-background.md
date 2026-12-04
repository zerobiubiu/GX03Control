# 0011 后台运行与系统托盘

- 状态：已执行
- 影响范围：`src-tauri` 托盘与窗口关闭行为、前端标题栏提示、通用设置说明；HID/音频/协议不变
- 前置文档：[0010-ui-redesign.md](0010-ui-redesign.md)

## 背景

此前点击标题栏关闭按钮会直接销毁主窗口并结束进程，程序无法在后台保持 HID 连接与状态轮询。用户需要关闭主窗口后继续后台运行，并保留一个可恢复窗口的托盘图标。

## 实现

### 后端

- `Cargo.toml` 为 `tauri` 启用 `tray-icon` feature。
- `lib.rs`：
  - 创建托盘图标（使用应用窗口图标），tooltip 为“GX03 控制中心 · 后台运行”。
  - 菜单项：`显示主界面`、分隔线、`退出`。
  - 左键点击托盘恢复主窗口；右键显示菜单（`show_menu_on_left_click(false)`）。
  - `CloseRequested` 拦截：普通关闭只 `hide()` 窗口，进程、HID、音频与 1s 状态轮询继续运行；托盘“退出”才真正退出。
  - `EXITING: AtomicBool` 区分“托盘退出”和“普通关窗”，避免退出时又被拦截。
  - `TrayIcon` 通过 `app.manage(tray)` 长期持有，避免 setup 结束后被释放。
  - 恢复窗口时依次 `show()` / `unminimize()` / `set_focus()`。
- 未新增 Tauri 前端权限：托盘由 Rust 侧创建。

### 前端

- 标题栏关闭按钮：`aria-label="关闭窗口并保留在托盘"`，title 提示“关闭窗口，程序仍在系统托盘运行”。
- 通用设置新增只读“后台运行”行：说明关闭主窗口后继续在托盘运行，右键托盘可显示或退出。

## 行为

- 点击标题栏关闭 / Alt+F4：窗口隐藏，任务栏按钮消失，托盘图标保留。
- 左键托盘图标：恢复窗口并聚焦。
- 右键托盘图标：显示“显示主界面 / 退出”。
- 托盘“退出”：设置退出标志并 `app.exit(0)`。
- 隐藏期间状态轮询线程继续运行，重新打开后状态数据保持连续。

## 验证

| 检查 | 方式 | 结果 |
|---|---|---|
| 编译 | `cargo check` | 通过（tray-icon 0.27.0） |
| 前端构建 | `bun run build` | 通过；门禁 0 违规、tsc 0 错误 |
| 纯规则测试 | `bun test` | 25 pass / 0 fail |
| 发布构建 | `bunx tauri build` | 通过；release 编译 1m 30s；exe `6,801,920 B`（16:01:42）；NSIS `1,905,621 B / 1.82 MiB` |
| 托盘图标存在 | UIAutomation 搜索托盘溢出区 | 找到 `GX03 控制中心 · 后台运行`（`SystemTray.NormalButton`） |
| 关闭到托盘 | 点击标题栏关闭按钮 + Win32 `EnumWindows` | `Tauri Window visible=False`；进程仍然存在 |
| 托盘恢复 | UIA Invoke 托盘按钮 | `Tauri Window visible=True` |
| 设置说明 | WebView2 快照 | 显示“后台运行 / 已启用”与托盘说明 |
| 托盘菜单 | 代码路径 + 启动成功 | 菜单构建成功（失败会阻止 setup）；右键“退出”未做自动化点击 |

### 已知限制

- 未实现单实例控制：关闭到托盘后再次从快捷方式启动，可能因 WebView2 用户数据目录占用而创建第二个实例失败；单实例插件/命名互斥量可后续补充。
- 托盘图标默认可能位于 Windows 11 的隐藏图标溢出区，需要在系统托盘设置中固定。
- 右键菜单“退出”由 Tauri 菜单回调实现；UIA 不暴露原生菜单项，未纳入自动化点击验证。
- 开机自启动仍沿用现有 HKCU Run 行为，登录后会显示主窗口；未实现“登录即隐藏到托盘”。
- 托盘创建使用 `?` 传播错误：托盘初始化失败会导致应用启动失败，而不是退化为普通关窗。
- 版本号保持 2.3.0；发布时按项目版本规则递增。

## 变更文件

- `src-tauri/Cargo.toml`：`tray-icon` feature。
- `src-tauri/src/lib.rs`：托盘、关闭拦截、退出标志、窗口恢复。
- `src/shared/ui/TitleBar/TitleBar.tsx`：关闭按钮提示。
- `src/features/app-settings/AppSettingsCard.tsx`：后台运行说明。
- `README.md`、`docs/README.md`、`docs/STATUS.md`：功能与验证记录。

## 后续

- [0012-single-instance.md](0012-single-instance.md)：补充单实例控制，解决本文“未实现单实例”的限制。
- [0013-tray-autostart-hidden.md](0013-tray-autostart-hidden.md)：开机自启改为静默到托盘，解决本文“开机自启仍会显示主窗口”的限制。
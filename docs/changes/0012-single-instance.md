# 0012 单实例控制

- 状态：已执行
- 影响范围：`src-tauri` 启动流程与 Windows 命名对象；前端与托盘行为不变
- 前置文档：[0011-tray-background.md](0011-tray-background.md)
- 方向说明：项目以 Windows 为唯一目标，不追求跨平台；单实例直接使用 Win32 命名互斥量/事件，不引入跨平台插件。

## 背景

0011 解决了关闭到托盘和托盘恢复，但明确保留了“未实现单实例控制”的限制：关闭到托盘后再次从快捷方式启动，可能尝试创建第二个 WebView2/托盘图标，并与首个实例的两套 1s HID 轮询互相干扰。

本轮按用户要求补齐单实例：第一个进程保持唯一实例；再次启动时唤醒已有窗口并让第二个进程退出。

## 实现

- `src-tauri/Cargo.toml`：
  - 保留 `tauri` 的 `tray-icon` feature。
  - `windows` crate 增加 `Win32_System_Threading`、`Win32_Security`，用于 `CreateMutexW` / `CreateEventW` / `WaitForSingleObject`。
- `src-tauri/src/lib.rs`：
  - **先创建/打开**自动重置事件 `Local\GX03Control.Activate`，**再创建**命名互斥量 `Local\GX03Control.SingleInstance`。互斥量对其他进程可见时，事件对象一定已存在，覆盖“首个实例刚拿到互斥量但尚未创建事件”的启动竞态。
  - 若 `GetLastError() == ERROR_ALREADY_EXISTS`：用激活事件通知首个实例，然后直接 `return`，不创建窗口、托盘、WebView 或 HID 轮询。
  - 首个实例已持有激活事件句柄，并启动等待线程；收到信号后通过 `AppHandle::run_on_main_thread` 调用 `show_main_window`，执行 `show()` / `unminimize()` / `set_focus()`。
  - 命名互斥量句柄在 `run()` 作用域内保持打开到进程退出；激活事件句柄由等待线程持有。
  - 命名对象创建失败时退化为 `Unavailable`，允许应用继续启动（不因单实例机制失败而阻止主程序）。
- 未新增 Tauri 前端权限或前端代码。

## 行为

- 首次启动：正常创建窗口、托盘、HID/音频与状态轮询。
- 窗口隐藏到托盘后再次启动 exe：第二个进程退出，首个实例窗口恢复并聚焦。
- 窗口已可见时再次启动：第二个进程退出，首个实例获得焦点。
- 第二个进程不会创建第二个托盘图标，不会启动第二套 HID 轮询。

## 验证

| 检查 | 方式 | 结果 |
|---|---|---|
| 编译 | `cargo check` | 通过（windows 0.61 命名互斥量/事件） |
| 前端构建 | `bun run build` | 通过；门禁 0 违规、tsc 0 错误 |
| 纯规则测试 | `bun test` | 25 pass / 0 fail |
| 发布构建 | `bunx tauri build` | 通过；release 编译 1m 20s；exe `6,807,040 B`（16:16:38）；NSIS `1,903,628 B / 1.82 MiB` |
| 冷启动竞态 | 同时 `Start-Process` 两个 exe | `count=1`；一个进程 `Exited=True`；仅 1 个 `Tauri Window visible=True` |
| 第二实例退出 | 隐藏首实例后 `Start-Process` 第二个 exe | `before=1 / after=1`；第二实例 `Exited=True` |
| 唤醒首实例 | 同上 + Win32 `EnumWindows` | 首实例 `Tauri Window visible=True` |
| 重复托盘 | 进程计数 | 仅 1 个 `gx03-control` 进程，无第二个托盘图标 |

测试包含两种路径：同时冷启动两个进程；以及首实例先通过标题栏关闭隐藏（`visible=False`）后再启动第二个 exe（第二进程退出后首实例恢复为 `visible=True`）。

## 已知限制

- 单实例范围为本 Windows 会话（`Local\`）；提权/非提权混跑、跨会话场景未验证。若命名互斥量或事件创建失败，会退化为允许多实例而不是阻止启动。
- 事件先于互斥量创建，已覆盖“首个实例启动中再次启动”的事件丢失窗口；同一进程退出与再次启动的极短交接窗口仍未做压力测试。
- 第二个实例不显示提示，只直接唤醒首实例；这是托盘应用的预期行为。
- 托盘图标可见性、右键菜单“退出”自动化限制沿用 0011。
- 版本号保持 2.3.0；发布时按项目版本规则递增。

## 变更文件

- `src-tauri/Cargo.toml`：`Win32_System_Threading`、`Win32_Security`。
- `src-tauri/src/lib.rs`：命名互斥量、激活事件、等待线程、第二实例早退。
- `README.md`、`docs/README.md`、`docs/STATUS.md`：单实例功能与验证记录。
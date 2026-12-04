# 0013 开机自启静默到托盘

- 状态：已执行
- 影响范围：`src-tauri` 窗口初始可见性、自启命令与旧条目迁移；前端仅更新说明
- 前置文档：[0011-tray-background.md](0011-tray-background.md)、[0012-single-instance.md](0012-single-instance.md)

## 背景

0011 完成了关闭到托盘，但其已知限制中写明“开机自启动仍会显示主窗口”。用户要求开机启动时直接进入托盘，不弹出主窗口；手动启动仍应显示主窗口。

## 实现

- `src-tauri/tauri.conf.json`：主窗口默认 `visible: false`，避免自启时闪出窗口。
- `src-tauri/src/lib.rs`：
  - setup 中检查启动参数：`--background` 或 `--tray` 时保持隐藏；否则调用 `show_main_window` 显示并聚焦。
  - 单实例激活事件仍会把隐藏窗口恢复；自启实例被手动启动时也能正常唤醒。
- `src-tauri/src/commands/storage.rs`：
  - `set_autostart(true)` 写入 `"<exe>" --background`，不再写裸 exe。
  - 新增 `migrate_autostart_background()`：启动时若发现已有 `GX03Control` Run 条目，改写为当前 exe + `--background`；不创建新条目，只迁移已存在的自启。
- `src/features/app-settings/AppSettingsCard.tsx`：
  - 开机自启说明改为“登录后在系统托盘静默启动，不弹出主窗口”。
  - 后台运行说明补充“开机自启时也静默进入托盘”。

## 行为

- 手动启动（无参数）：窗口正常显示。
- 开机自启 / `--background` / `--tray`：窗口保持隐藏，托盘图标创建，HID/音频/状态轮询正常启动。
- 托盘左键或再次手动启动：隐藏实例恢复窗口。
- 自启条目迁移：旧版 `"<exe>"` 在下一次启动时改写为 `"<exe>" --background`。

## 执行环境

- Windows 11 x64（10.0.26300），release 构建 x64，WebView2 158.0.4370.45。
- Bun 1.4.5、Rust stable、Tauri 2.13；托盘与命名对象为 Win32。
- 自启实验使用 `HKCU\Software\Microsoft\Windows\CurrentVersion\Run\GX03Control`；测试后已恢复为不存在（当前自启关闭）。

## 验证

| 检查 | 方式 | 结果 |
|---|---|---|
| 编译 | `cargo check` | 通过 |
| 前端构建 | `bun run build` | 通过；门禁 0 违规、tsc 0 错误 |
| 纯规则测试 | `bun test` | 25 pass / 0 fail |
| 发布构建 | `bunx tauri build` | 通过；release 编译 1m 18s；exe `6,808,576 B`（16:23:19）；NSIS `1,907,403 B / 1.82 MiB` |
| 手动启动 | 无参数启动 + Win32 `EnumWindows` | `Tauri Window visible=True` |
| 静默启动 | `--background` 启动 | 进程存活；`Tauri Window visible=False` |
| 托盘恢复 | UIA 找到 `GX03 控制中心 · 后台运行` 并 Invoke | `Tauri Window visible=True` |
| 自启命令 | 设置页开启自启后读 HKCU Run | `"…\gx03-control.exe" --background` |
| 关闭自启 | 设置页关闭 | Run 条目被删除 |
| 旧条目迁移 | 手动写入旧值 `"<exe>"` 后启动 | 启动后改写为 `"<exe>" --background` |
| 单实例兼容 | 后台实例运行中启动第二个 exe | `before=1 / after=1`；第二进程退出 |

## 已知限制

- 已存在的旧自启条目会在应用下一次启动时迁移；本次登录若已由旧命令拉起，仍可能显示一次主窗口。
- `--background` / `--tray` 为内部启动参数，未在界面暴露。
- 开机自启仍使用当前用户 HKCU Run，不涉及管理员权限。
- 单实例范围、托盘溢出区、右键退出未自动化等限制沿用 0011/0012。
- 版本号保持 2.3.0；发布时按项目版本规则递增。

## 验收清单（9.1–9.6 适用性）

| 条目 | 本变更结论 | 依据 |
|---|---|---|
| 9.1 信息架构 | 不适用 | 无页面结构变化；仅更新设置文案 |
| 9.2 视觉设计 | 不适用 | 无布局、样式或视觉层级变化 |
| 9.3 交互设计 | 通过 | 手动启动显示、自启隐藏、托盘恢复、单实例唤醒 |
| 9.4 Nielsen 十原则 | 通过 | 自启不打断用户；托盘图标提供可恢复状态；关闭到托盘行为一致 |
| 9.5 可访问性 | 不适用 | 无新增交互控件；设置页说明文字随现有结构 |
| 9.6 完整性 | 通过 | 正常/隐藏/旧条目迁移/自启开关/重复启动均有验证 |

## 后续验证建议

- 真实注销或重启一次，确认由 HKCU Run 拉起时无主窗口、托盘图标存在；手动启动仍显示窗口。
- 升级场景：保留旧 `"<exe>"` 条目并启动一次，再下次登录确认已静默；本次登录可能仍显示一次。
- 分别验证托盘图标位于固定区与 Windows 11 溢出区时的恢复行为。
- 托盘右键“退出”与单实例在提权/非提权、跨会话下的边界仍可继续验证。
- 当前自启已恢复为关闭；需要在设置页重新开启后，下一次登录才会按新命令静默启动。

## 变更文件

- `src-tauri/tauri.conf.json`：窗口 `visible: false`。
- `src-tauri/src/lib.rs`：启动参数判断、默认显示逻辑。
- `src-tauri/src/commands/storage.rs`：自启命令带 `--background`、旧条目迁移。
- `src/features/app-settings/AppSettingsCard.tsx`：说明文案。
- `README.md`、`docs/README.md`、`docs/STATUS.md`：功能与验证记录。
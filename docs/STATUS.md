# 项目现状

- 版本：2.3.0
- 状态：可用；设备设置与固件缓存管理已完成，固件刷写未启用
- 最后验证：2026-12-06

## 功能矩阵

| 模块 | 功能 | 状态 | 实现/协议 |
|---|---|---|---|
| 设备 | 连接状态、左右耳电量、设备标识 | 可用 | `01 00`、`01 02`、HID 轮询 |
| 音频 | 输出/输入音量、静音 | 可用 | Windows CoreAudio，非 HID |
| 系统音频 | 默认播放设备切换/恢复、托盘菜单、`Ctrl+Alt+H`、连接/断开通知（全屏/锁屏/OOBE 安静期时静默） | 可用（通知点击待复测） | `IPolicyConfig`、`RegisterHotKey`、WinRT Toast、`SHQueryUserNotificationState` |
| 均衡器 | 10 段 EQ、总增益、预设/配置文件 | 可用 | `1B 20`、`03 21`，需 SESSION |
| 设置 | 降噪（4 模式）、入耳检测（5 行为）、声音模式 | 可用 | `02 0F` 1/2/13/0、`02 11` 0/1/2/3/4、`02 06` |
| 设置 | 定时关机、提示音量 | 可用 | `02 04`、`02 07` |
| 设置 | 清除蓝牙配对、恢复出厂 | 可用（需确认） | `02 08`，无 ACK，`set_device_action` |
| 设置 | 配置档案、开机自启动（静默托盘）、日志开关、配置目录 | 可用 | 本地 JSON / HKCU Run |
| 固件 | 缓存包版本、文件大小、MD5 校验 | 可用 | `C:\ProgramData\HECATE\firmwareupgrade\gx03` |
| 固件 | 实际刷写 | 未启用 | 无已验证设备端恢复路径 |
| 关于 | 版本、设备信息、技术栈 | 可用 | — |
| 后台 | 系统托盘、关闭/Esc 隐藏、托盘左键切换显示、右键菜单退出、单实例 | 可用 | Tauri `tray-icon` + Win32 命名互斥量/事件 |

## 已验证

- `bun run build`：通过
- `bunx tauri build`：通过，NSIS 1.82 MiB
- 真机 HID：ANC、入耳、游戏/音乐、定时关机、提示音量、清配对、恢复出厂均返回成功或按无 ACK 路径发送
- 官方音效控制抓包（2026-12-04）：hidapi 代理 + 官方副本，确认入耳 5 项 `02 11` 值 00/01/02/03/04，以及降噪 `02 0F` 值 01/02/13/00；环境声不是 `0x03`。深度 `01` 未佩戴返回 `status=1` 并弹“请检查双耳是否佩戴成功!”；舒适 `02`、环境声 `13`、降噪关 `00` 均返回 `status=0`。
- 音效选项 UI（0014）：release 设置页 4 个降噪 + 5 个入耳单选项全部可见；选择“环境声”“关闭入耳检测与ANC联动”“深度降噪”均显示已下发。未佩戴时的 `status=1` 提示映射仅代码审查。
- 默认音频（0015）：`IPolicyConfig` 切换/恢复实测 NVIDIA ↔ HECATE；托盘菜单实测；`Ctrl+Alt+H` 最终构建实测。耳机连接 Toast/按钮实测切到 HECATE；耳机断开 Toast/按钮实测恢复到 NVIDIA；接收器拔出/插回实测分别显示“接收器已断开”“接收器已连接”，与耳机链路区分；四类 Toast 及两个按钮均已验证。
- 通知准入（0017）：`cargo test --lib` 状态映射 1/1 通过；`SHQueryUserNotificationState` 普通桌面实测 `state=5`、无边框全屏窗口占前台时实测 `state=2`，判定拒绝发送；release 构建通过。
- 托盘与 Esc（0018）：释放构建中 CDP 实测设备页仅“左耳/右耳”两块电量卡；Esc 后 `Tauri Window IsWindowVisible=False`；UIA 连点托盘图标：`before=False → after1=True → after2=False`；官方软件设备页仅 L/R，确认充电盒电量无可靠字段并移除。
- 固件缓存：
  - 耳机 1.3.9，MD5 `0ea06f250a69c188d0bae9aeabe10a88`，通过
  - Dongle 1.2.9，MD5 `6ddbe27a89bfe5695ec065416d9ed072`，通过
- UI：隐藏 release + CDP 验证设置页、固件页、确认弹窗
- UI 重做（0010）：六页 WebView2 截图；980×700 最小窗口；Lighthouse Accessibility / Best Practices 100；`bun test` 25/25；NSIS 1.77 MiB
- 连接态（2026-12-04）：已连接，左右耳 100%（当时按第 10 字节误报充电盒 39%，0018 已移除）；EQ 开关自动下发与显式“应用”均成功；关闭首次 `status=1`，重试成功，回滚构建后 10 轮 + 最终构建 1 轮关闭均成功；失败回退仅代码审查（未运行时触发）；反馈优先级已修
- 托盘（0011）：UIA 找到“GX03 控制中心 · 后台运行”；关窗后进程存活、`Tauri Window visible=False`；托盘左键恢复 `visible=True`；NSIS 1.82 MiB
- 单实例（0012）：同时冷启动两个 exe → `count=1`、仅 1 个可见窗口；隐藏首实例后启动第二个 exe → `before=1/after=1`、第二进程退出、首实例窗口恢复 `visible=True`；无第二个托盘图标
- 自启静默（0013）：`--background` 启动 `Tauri Window visible=False` 且进程存活；托盘 Invoke 后 `visible=True`；设置页开启写入 `--background`，关闭删除；旧 `"<exe>"` 条目启动后改写为 `"<exe>" --background`；无参数启动 `visible=True`
- FSD 迁移（0009）：check:arch 67 文件 0 违规；bun test 25/25；cargo check 0 警告；bunx tauri build 通过，NSIS 1.73 MiB

## 已知限制

- 固件刷写：JLSDK 升级卷未出现，MI_03 E2/E3 等同刷写且无恢复路径；“开始升级”按钮保持禁用。
- 设备固件版本：官方设备页有版本字段，但 HID 状态帧尚未可靠解码，本程序只展示接收器/固件包信息。
- 充电盒电量：设备与官方软件均不提供可验证字段（官方设备页仅显示 L/R），0018 已移除该显示，避免误报。
- 关闭 EQ 无法读回，仍以全 0 增益曲线复位；首次关闭曾偶发 `status=1`，重试成功，失败时 UI 回退开关，设备可能已部分写入。
- 同时运行官方 HECATE 时，两边都能写设备；建议只运行一个。
- 单实例范围为本 Windows 会话（`Local\`）；提权/非提权混跑与跨会话未验证；命名互斥量/事件创建失败时退化为允许多实例。托盘图标可能位于 Windows 11 隐藏图标溢出区。
- 开机自启已改为 `--background` 静默托盘；旧自启条目在下一次启动时迁移，本次登录若已由旧命令拉起仍可能显示一次。托盘右键“退出”菜单未自动化点击验证；托盘初始化失败会阻止应用启动。
- 默认音频：Windows 没有内置的默认播放设备切换全局快捷键；本程序注册 `Ctrl+Alt+H`，冲突/注册失败无 UI 提示。仅设置 `eConsole`/`eMultimedia`，不改变通信设备；切换前端点仅保存在进程内，退出后丢失。
- 通知点击仅在 Toast 仍在屏幕时可靠；移入通知中心后 Windows 可能不上报。Windows 通知队列串行显示 Reminder：上一条未关闭时后一条不会叠加，四类通知已各自验证。通知准入（0017）：全屏/独占全屏/演示/锁屏/OOBE 安静期时直接丢弃，不排队、不补发；单应用通知开关由系统通知平台拦截。
- 未实现“佩戴时自动切换”：`01 00` 状态帧/Col01–03 均无可靠佩戴信号（0014）。

## 文档地图

| 文档 | 内容 |
|---|---|
| [PROTOCOL.md](PROTOCOL.md) | HID 帧、EQ 编码、设备设置命令 |
| [architecture/0001-fsd-structure.md](architecture/0001-fsd-structure.md) | 7 层结构、规则所有权、门禁与变更模拟 |
| [changes/0009-fsd-migration.md](changes/0009-fsd-migration.md) | FSD 迁移落地与验证 |
| [changes/0010-ui-redesign.md](changes/0010-ui-redesign.md) | 界面重做：设计令牌、布局、状态与可访问性 |
| [changes/0011-tray-background.md](changes/0011-tray-background.md) | 后台运行与系统托盘：关闭到托盘、左键恢复、菜单退出 |
| [changes/0012-single-instance.md](changes/0012-single-instance.md) | 单实例控制：命名互斥量/激活事件、第二实例退出与唤醒首实例 |
| [changes/0013-tray-autostart-hidden.md](changes/0013-tray-autostart-hidden.md) | 开机自启静默到托盘：可见性、`--background`、旧条目迁移与验证 |
| [changes/0006-settings-profiles.md](changes/0006-settings-profiles.md) | 设置页与配置档案 |
| [changes/0007-firmware-center.md](changes/0007-firmware-center.md) | 固件缓存查询与校验、刷写边界 |
| [reversing/firmware-verification.md](reversing/firmware-verification.md) | JLSDK 固件校验模型 |
| [reversing/hid-ota-notes.md](reversing/hid-ota-notes.md) | MI_03 OTA 逆向、E1–E3 边界 |

## 关键工程经验

- HID 控制走 MI_04 Col03；音频走 Windows UAC，不需要重写内核驱动。
- 版本号单一来源 `src-tauri/tauri.conf.json`：vite 构建时注入前端（`__APP_VERSION__`），并校验 package.json / Cargo.toml 一致，不一致拒绝构建。
- 前端 7 层 FSD（shared ← entities ← platform ← services ← features ← pages ← app）：跨 slice 必经 index.ts 公开出口，features 同层零互引；`bun run check:arch` 门禁接入 build；纯规则同址 `bun test`。结构设计与规则所有权见 `architecture/0001-fsd-structure.md`。
- 后端命令按职责拆分 `src-tauri/src/commands/{device,audio,storage,firmware}.rs`，lib.rs 仅装配；hid.rs / audio.rs 为协议与音频唯一所有者。
- 所有设置先两次 SESSION；`02 08` 例外，无应答。
- 官方升级链路与设置链路不同；固件包校验通过不等于设备接受。
- 无头抓取用屏幕外窗口 + PostMessage/UIA，避免弹窗和抢占鼠标。
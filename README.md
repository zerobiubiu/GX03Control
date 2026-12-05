# GX03 控制中心（Tauri 2 + React + Mantine）

独立实现的 **HECATE GX03 Ultra** 桌面控制程序，不依赖官方 HECATE 软件。
前端 React 19 + Vite + Mantine 9（默认深色主题，NavLink / Table / SegmentedControl 等原生组件），后端 Rust（Tauri 2），直接通过厂商 HID 接口（MI_04 Col03）控制耳机，
音量走 Windows 音频端点。

## 功能

- **设备状态**：连接状态、左右耳电量、设备标识（MAC）、原始状态帧。
- **音效设置**：系统音量、麦克风音量、静音（Windows CoreAudio）。
- **默认播放设备**：托盘菜单“切换到耳机”、`Ctrl+Alt+H` 全局快捷键；连接/断开耳机与 USB 接收器时分别弹通知，点击通知切换或恢复默认播放设备。
- **设置页**：配置文件保存/载入/覆盖/删除/导入导出，开机启动，日志开关，打开配置目录。
- **设备设置**：入耳检测（5 种官方行为）、降噪模式（深度/舒适/环境声/关）、声音模式、定时关机、提示音量、清除蓝牙配对、恢复出厂（后两项需确认）。
- **固件**：官方固件缓存包的版本、大小与 MD5 校验；刷写未启用（无已验证的设备端恢复路径）。
- **均衡器**：
  - 官方预设（游戏 / 音乐 / 电影，含变体），数据来自官方 `preseteq.json`；
  - SVG 频率响应曲线，频点可拖动改增益；
  - 频点（对数滑块）、增益、Q 值、总增益；
  - EQ 开关、应用、重置；关闭 EQ 下发全 0 平直曲线；
  - 参数持久化到 `%AppData%\GX03Control\config.json`。
- 深色设计系统：侧栏分组导航、逐页标题与全局连接状态、空/加载/错误状态、键盘焦点与 AA 对比度；自绘标题栏、单窗口。
- 后台运行：关闭主窗口或按 Esc 后保留系统托盘图标，托盘左键切换显示/收起，右键菜单可显示主界面或退出。
- 开机自启：登录 Windows 后静默进入托盘，不弹出主窗口；手动启动仍显示窗口。
- 单实例：重复启动会唤醒已有窗口并退出第二个进程，不会产生第二个托盘图标。

## 目录

```text
GX03Control/
├── index.html / vite.config.ts / tsconfig.json
├── scripts\check-arch.mjs   # 架构门禁（7 层单向 + 公开出口 + 循环检测）
├── src\                     # React 前端（7 层 FSD，见 docs/architecture/0001）
│   ├── main.tsx
│   ├── app\                 # 装配：App 壳 / providers / Mantine 主题
│   ├── pages\               # 薄页面编排：设备 / 音效 / 均衡器 / 设置 / 固件 / 关于
│   ├── features\            # 交互域：eq-editor / sound-control / device-settings / profiles / app-settings / firmware-center
│   ├── services\            # 跨页面服务：device-status（状态订阅）/ eq-config（EQ 配置 + 自动保存）
│   ├── platform\            # Tauri IPC 唯一适配层（commands / events）
│   ├── entities\            # 领域契约与纯规则：device / eq / profile / firmware / settings（同址测试）
│   └── shared\              # styles / lib / ui（TitleBar）
├── src-tauri\               # Rust 后端
│   ├── src\hid.rs           # 纯 Win32 HID（SetupAPI + 重叠 I/O）
│   ├── src\audio.rs         # CoreAudio 端点音量（windows crate）
│   ├── src\commands\        # Tauri 命令：device / audio / storage / firmware
│   ├── src\lib.rs           # 装配：状态 + 命令注册 + 轮询线程
│   └── tauri.conf.json
├── docs\                    # 协议、架构与变更记录
└── tools\                   # gx03ctl（协议诊断）、audioctl（音频调试）
```

## 开发与构建

需要 .NET 之外的：Rust（MSVC）、Bun、WebView2 Runtime。

```powershell
cd GX03Control
bun install

# 开发（Vite + Tauri dev）
bunx tauri dev

# 发布（前端构建 + Rust release + NSIS 安装包）
bunx tauri build

# 架构门禁 / 纯规则测试（build 已串联门禁）
bun run check:arch
bun test
```

产物：

- 可执行：`src-tauri\target\release\gx03-control.exe`
- 安装包：`src-tauri\target\release\bundle\nsis\GX03 Control_2.3.0_x64-setup.exe`

## 使用

1. 插好 2.4G 接收器，启动程序。
2. 耳机在充电盒内/休眠时显示“耳机未连接”，EQ 开关与应用按钮禁用；取出耳机后自动变为“已连接”。
3. 选择预设或编辑曲线 → 点“应用”下发；打开 EQ 开关时也会下发当前参数。
4. 关闭 EQ 会下发全 0 增益的平直曲线（听感等价关闭）。

## 已知限制

- EQ 只能在耳机连接时下发；接收器在线但耳机休眠时会提示“耳机未连接”。
- 左右耳电量为逆向推断；设备与官方软件均不提供可验证的充电盒电量，界面不显示。固件版本未解码。
- 音量/静音走 Windows 音频端点，不经过 HID。
- 官方 HECATE 软件可同时运行；如状态不同步，关闭其中一个即可。

协议细节见 [docs/PROTOCOL.md](docs/PROTOCOL.md)；项目现状与验证记录见 [docs/STATUS.md](docs/STATUS.md)。

## 自动发布

推送形如 `v2.3.0` 的 tag 会触发 GitHub Actions：

- Windows runner 执行 `bun install --frozen-lockfile`、`bun run build`、`bunx tauri build`；
- 自动创建 GitHub Release，上传 NSIS 安装包与便携 exe；
- Release 说明由 GitHub 自动生成。

手动发布也可在本地执行 `bunx tauri build` 后上传安装包。

## License

[MIT](LICENSE) © 2026 zerobiubiu

第三方数据、商标与依赖边界见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。本项目为独立实现，与 HECATE 官方软件无隶属关系；HECATE、GX03 等名称归其权利人所有。
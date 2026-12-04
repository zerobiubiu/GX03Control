# 0001 初始 GUI 版本

- 状态：已执行
- 影响范围：新增 `GX03Control` 独立项目
- 前置文档：[../PROTOCOL.md](../PROTOCOL.md)

## 背景

官方 HECATE 软件只能在其 UI 内操作，且依赖厂商安装目录。此前已逆向出 GX03 Ultra 的 HID 协议
（MI_04 Col03，64 字节报告），需要一个可独立运行、带完整界面的控制程序。

## 方案

- **技术栈**：.NET 10 + WPF，无第三方 NuGet；P/Invoke 直接访问 SetupAPI/HID 与 CoreAudio。
- **架构**：
  - `Interop/HidNative.cs`：枚举 `VID_35BB/PID_A217` 的 `mi_04&col03` 接口，重叠 I/O 实现读超时；
  - `Interop/CoreAudio.cs`：按端点名匹配 “HECATE GX03”，读写音量/静音；
  - `Protocol/Gx03Protocol.cs`：帧构造与解析（信息、设备标识、会话、EQ、总增益）；
  - `Services/DeviceService.cs`：串行化轮询与下发；1s 轮询设备状态，5s 心跳；
  - `ViewModels/MainViewModel.cs`：状态、预设、曲线、音量、持久化；
  - `Controls/EqCanvas.cs`：10 段 RBJ peaking 响应曲线与可拖动频点；
  - `App.xaml` / `MainWindow.xaml`：深色主题（自绘 Slider/Switch/Chip/ListBox）。
- **行为对齐**：
  - 官方预设数据读取 `preseteq.json`（游戏/音乐/电影，含变体与 frequency/q 覆盖）；
  - EQ 下发顺序与官方一致：`02 06 00`×2 → `1B 20 01` → `1B 20 02` → `03 21 <增益>`；
  - 关闭 EQ 下发全 0 增益平直曲线（官方关闭时不下发，听感等价）；
  - 连接判定使用 `01 00` 响应中的电量字节，与官方“未连接到耳机”一致。

## 实施（文件清单）

```text
src/GX03Control/GX03Control.csproj
src/GX03Control/app.manifest
src/GX03Control/App.xaml(.cs)
src/GX03Control/MainWindow.xaml(.cs)
src/GX03Control/Interop/HidNative.cs
src/GX03Control/Interop/CoreAudio.cs
src/GX03Control/Protocol/Gx03Protocol.cs
src/GX03Control/Protocol/Presets.cs
src/GX03Control/Services/DeviceService.cs
src/GX03Control/ViewModels/MainViewModel.cs
src/GX03Control/ViewModels/BandItem.cs
src/GX03Control/Controls/EqCanvas.cs
src/GX03Control/Assets/preseteq.json
src/GX03Control/Assets/app.ico
tools/audioctl/                （端点音量调试工具）
tools/gx03ctl/                 （独立 HID 命令行与抓包证据）
docs/PROTOCOL.md
```

## 执行验证记录

执行环境：Windows 10.0.26300 x64，.NET SDK 10.0.402，200% DPI。

| 验证项 | 命令/方式 | 结果 |
|---|---|---|
| 构建 | `dotnet build -c Release` | 0 警告 0 错误 |
| 设备状态 | 启动后对照官方软件 | 均显示“耳机未连接”（耳机在盒内休眠），电量显示 — |
| 设备标识 | `01 02` 响应 | 休眠时返回 `FF×6`，界面显示 —（未误报） |
| 导航 | UIA SelectionItem | 设备/音效/均衡器/关于 四页切换正常 |
| 预设 | UIA 选择 三角洲 / 音乐分类 / HiFi现场 | 曲线、增益、总增益、变体同步更新（三角洲 8.5 dB；变体 2 为 -1 dB / 0 dB） |
| 频段编辑 | UIA 设置增益滑块 -3 → 3 | 界面显示 3.0 dB，状态提示“参数已修改” |
| 音量 | UIA 设置滑块 60 | `audioctl get render` = 60% |
| 麦克风 | UIA 设置滑块 80 | `audioctl get capture` = 80% |
| 静音 | UIA Invoke “静音” | 端点 mute=True；点“取消静音”恢复 |
| 持久化 | `%AppData%\GX03Control\config.json` | 记录分类/预设/变体/总增益/10 段参数 |
| 协议下发 | `tools/gx03ctl eq ...`（耳机连接时） | 会话 + 两段 EQ + 总增益均收到 `02 20 00` / `02 21 00` |

说明：本次验证时耳机处于休眠，GUI 的“应用”按钮按设计禁用；HID 下发序列由同协议的
`gx03ctl` 在耳机连接状态下验证通过。耳机取出后 GUI 会自动变为“已连接”并允许下发。

## 后续验证建议

- 取出耳机后，在 GUI 中切换若干预设并“应用”，对比官方软件听感与 `01 00` 电量回报。
- 确认充电盒电量字节（当前按响应第 10 字节显示）与官方 UI 一致。
- 如需固件版本显示，需要继续逆向 `01 EF` / 固件查询命令。
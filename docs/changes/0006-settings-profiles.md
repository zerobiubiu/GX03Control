# 0006 设置页与配置文件管理

- 状态：已执行
- 影响范围：新增设置页、配置档案（profiles）持久化、开机启动设置、文档
- 前置文档：[0005-mantine-native-style.md](0005-mantine-native-style.md)、
  [../reversing/hid-ota-notes.md](../reversing/hid-ota-notes.md)

## 背景

此前只完成设备状态、Windows 音量/静音与均衡器下发；没有设置页，也没有可保存/载入的
配置文件。竞品官方程序除了音效参数，还需要管理多套配置。

## 修改

### 后端 `src-tauri/src/lib.rs`

- 新增 `profiles.json`（`%AppData%\GX03Control\profiles.json`）：
  - `list_profiles`：读取并按更新时间倒序；
  - `save_profile`：保存当前参数为命名配置；
  - `update_profile`：用当前参数覆盖指定配置；
  - `delete_profile`：删除指定配置。
- 新增 `settings.json`（`%AppData%\GX03Control\settings.json`）：
  - `load_settings` / `save_settings`；
  - `set_autostart`：写/删 `HKCU\Software\Microsoft\Windows\CurrentVersion\Run\GX03Control`；
  - `open_config_dir`：打开 `%AppData%\GX03Control`。
- 配置数据保持为 JSON 字符串，后端只负责存储，不重复定义 EQ 模型；兼容旧 camelCase 配置。

### 前端

- 新增 `src/pages/SettingsPage.tsx`、`src/config.ts`。
- 侧栏新增“设置”；设置页包含：
  - 配置文件：命名保存当前均衡器、载入、覆盖、删除、导入/导出 JSON；
  - 应用设置：开机启动开关、打开配置目录；
  - 配置列表显示更新时间。
- `SavedConfig` 归一化从 `App.tsx` 抽到 `config.ts`，设置页与应用共用。

## 边界

- 官方“设置”页已实拍确认：只有通用设置（语言、开机自启动、日志、检查更新、关闭更新提示、问题反馈、用户协议），没有 LED/麦克风/THX。
- 官方设备页/音效控制页实拍：设置项包括固件版本、定时关机、提示音量、游戏/音乐模式、清除配对、恢复出厂；音效控制页包括入耳检测与降噪模式。
- 已接入已确认的 HID 设置：入耳检测 `02 11 <mode>`、降噪 `02 0F <mode>`、声音模式 `02 06 03/02`、定时关机 `02 04 <minutes>`、提示音量 `02 07 <0-10>`、清除蓝牙配对 `02 08 00`、恢复出厂 `02 08 01`。
- 定时关机选项实测：不关机 `00`、10 分钟 `0A`、20 分钟 `14`、30 分钟 `1E`、60 分钟 `3C`、90 分钟 `5A`；提示音量 3 实测 `07 03`。
- 清除蓝牙配对/恢复出厂实测无应答帧，前端使用不等待应答的 `set_device_action`；普通设置在 `set_device_mode` 中等待应答。
- 定时关机/提示音量已通过无鼠标 PostMessage 抓帧；不再使用会抢占光标的 `mouse_event`。
- 官方设置页本身只有通用设置，没有 LED/Mic/THX。
- 普通设置仍走等待应答的 `set_device_mode`；清配对/恢复出厂新增 `set_device_action`，不等待应答。音频路径与 EQ 编码未改。

## 验证记录

| 验证项 | 命令/方式 | 结果 |
|---|---|---|
| 前端类型与构建 | `bun run build` | 通过，tsc 0 错误 |
| Rust 后端 | `cargo check` | 通过 |
| 配置文件写入 | CDP 调用 `save_profile` → `list_profiles` → `delete_profile` | 通过；测试数据已删除 |
| 设置页 UI | 启动 release + WebView2 CDP 点击“设置” | 页面显示配置文件、应用设置 |
| 完整构建 | `bunx tauri build` | 2.2.1 exe + NSIS 1.73 MiB |
| 设备 HID 下发 | 重新插拔后 release + CDP `set_device_mode(15/17)` | 返回成功；深度/舒适降噪与入耳检测已下发 |
| 声音模式 HID | release + CDP `set_device_mode(6, 3/2)` | 均返回成功；游戏/音乐模式已下发 |
| 定时关机 HID | release + CDP `set_device_mode(4, 0)` | 返回成功；不关已下发 |
| 提示音量 HID | release + CDP `set_device_mode(7, 3)` | 返回成功；提示音量 3 已下发 |
| 清配对 HID | 官方副本无鼠标抓帧 `02 08 00` | 已抓帧；release `set_device_action(8,0)` 返回成功 |
| 恢复出厂 HID | 官方副本无鼠标抓帧 `02 08 01` | 已抓帧；与清配对同一无应答路径 |
| 破坏性 UI | 隐藏 release + CDP 打开设置页 | 五个设备设置项与确认弹窗均显示 |

## 后续

1. 运行 `tauri dev` 实测保存/载入/覆盖/删除、开机启动与配置目录。
2. 官方“设置”页无 LED/麦克风/THX；若官方设备页存在这些参数，需另行抓设备页 HID，不应塞进设置页。
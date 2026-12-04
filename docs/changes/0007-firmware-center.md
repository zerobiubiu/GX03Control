# 0007 固件中心与缓存校验

- 状态：已执行（刷写待授权）
- 影响范围：设置页之外的“固件”页、Tauri 固件查询命令、版本号
- 前置文档：`reversing/firmware-verification.md`、`reversing/hid-ota-notes.md`

## 背景

官方 HECATE 会在 `C:\ProgramData\HECATE\firmwareupgrade\gx03` 缓存固件包，并由官方升级器完成 JLSDK/OTA 刷写。

本项目的设置、EQ、电量等功能已复刻，但固件刷写缺少设备端恢复路径。为避免把未验证的固件流发给真机，先实现只读的固件缓存管理与校验，刷写按钮保持禁用。

## 方案

- 新增 Tauri 命令：
  - `firmware_info`：读取 `files.json`，检查 `gx03_device_delta_*.ufw` / `gx03_dongle_*.ufw` 是否存在，计算实际 MD5 并与清单比对。
  - `open_firmware_dir`：打开官方固件缓存目录。
- 新增“固件”页：
  - 展示耳机 / Dongle 固件版本、文件名、大小、MD5 状态。
  - “开始升级”按钮禁用，文案明确“等待刷写授权”。
- 不发送 E2/E3/E5 固件流，不调用 `JL_upgradeDevice`。

## 实施

| 文件 | 改动 |
|---|---|
| `src-tauri/Cargo.toml` | 增加 `md-5`；版本 2.3.0 |
| `src-tauri/src/lib.rs` | `FirmwarePackage` / `FirmwareInfo`、`firmware_info`、`open_firmware_dir`、命令注册 |
| `src/pages/FirmwarePage.tsx` | 固件页 UI、MD5 状态、禁用升级按钮 |
| `src/types.ts` | `PageKey` 增加 `firmware`；固件类型 |
| `src/App.tsx` | 导航“固件”、页面路由、版本显示 2.3 |
| `src/pages/AboutPage.tsx` | 版本 2.3.0 |
| `package.json`、`src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml` | 版本 2.3.0 |

## 验证记录

| 验证项 | 命令/方式 | 实际结果 | 结论 |
|---|---|---|---|
| 前端构建 | `bun run build` | tsc 0 错误，vite 构建成功 | 通过 |
| Rust/打包 | `bunx tauri build` | 2.3.0 exe + NSIS 1.73 MiB | 通过 |
| 固件查询 | 隐藏 release + CDP `firmware_info` | 耳机 1.3.9，MD5 `0ea06f...a88` 通过；Dongle 1.2.9，MD5 `6ddbe2...072` 通过 | 通过 |
| 固件页 | 隐藏 release + CDP 点击“固件” | 页面显示“固件与更新”“MD5 通过”“等待刷写授权” | 通过 |

执行环境：Windows 10.0.26300 x64；官方 HECATE 关闭后测试，测试后恢复隐藏。

## 已知限制

- 未实现刷写：没有已验证的设备端恢复路径，不能保证失败后可恢复。
- MI_03 E2/E3 是另一条 OTA 链路，发给真机等同刷写；本版本不发送。
- JLSDK 升级卷当前未出现，`JL_queryDevicePidVid` 无法成功；即使实现刷写也需要设备进入升级模式。
- 固件包校验只证明本地缓存与 `files.json` 一致，不证明设备端接受该固件。
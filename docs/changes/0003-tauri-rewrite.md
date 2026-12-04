# 0003 重写为 Tauri 2 + React

- 状态：已执行
- 影响范围：GUI 技术栈整体替换（WPF/.NET → Tauri 2 + React + Rust）
- 前置文档：[0001-initial-gui.md](0001-initial-gui.md)、[0002-review-fixes.md](0002-review-fixes.md)、[../PROTOCOL.md](../PROTOCOL.md)

## 背景

WPF 版本已完成并验证，但用户要求用 Tauri 2 + React 重写。设备协议不变，仅替换界面与宿主层：

- 前端：React 19 + Vite 7，纯 CSS 深色主题，SVG 绘制 EQ 曲线。
- 后端：Rust + Tauri 2，复用已验证的 HID 帧序列；CoreAudio 通过 `windows` crate 访问。

## 方案

| 层 | 实现 |
|---|---|
| 前端状态 | React hooks；`invoke` 调后端命令，`listen("status")` 接收 1s 推送 |
| 标题栏 | `decorations: false` + `data-tauri-drag-region`，最小化/最大化/关闭走 `@tauri-apps/api/window` |
| HID | `hid.rs`：SetupAPI 枚举 `mi_04&col03`，重叠 I/O 读超时；会话 → 两段 EQ → 总增益 |
| 音频 | `audio.rs`：注册表定位 HECATE 端点 GUID，CoreAudio `IAudioEndpointVolume` 读写音量/静音 |
| EQ 曲线 | 前端 RBJ peaking 响应采样为 SVG path；频点拖动改增益 |
| 持久化 | 同一 `%AppData%\GX03Control\config.json`；加载时归一化旧 WPF 的 PascalCase 字段 |

关键修正：Windows 11（build 26300）端点友好名在注册表的新属性
`{b3f8fa53-0004-438e-9003-51a46e139bfc},6`，旧的 `{a45c254e-…},14` 不再是完整名称；
`audio.rs` 两者都尝试。

## 实施（文件清单）

```text
index.html / vite.config.ts / tsconfig.json / package.json
src/main.tsx
src/App.tsx
src/components/TitleBar.tsx
src/components/EqChart.tsx
src/pages/DevicePage.tsx
src/pages/SoundPage.tsx
src/pages/EqPage.tsx
src/pages/AboutPage.tsx
src/presets.ts / src/preseteq.json / src/eq.ts / src/types.ts / src/ui.ts
src/styles.css
src-tauri/Cargo.toml / build.rs / tauri.conf.json
src-tauri/capabilities/default.json
src-tauri/icons/*
src-tauri/src/main.rs
src-tauri/src/lib.rs
src-tauri/src/hid.rs
src-tauri/src/audio.rs
```

## 执行验证记录

执行环境：Windows 10.0.26300 x64，Rust 1.99.1，Bun 1.4.5，WebView2 158，200% DPI。

| 验证项 | 方式 | 结果 |
|---|---|---|
| 前端构建 | `bun run build` | tsc 0 错误，Vite 产物 261 KB |
| Rust 检查 | `cargo check` | 0 错误 |
| 开发运行 | `bunx tauri dev` | 窗口正常，状态帧 `D035BB09…011D…` 显示 |
| 音频端点 | 注册表 + CoreAudio | render/capture 均匹配 HECATE，音量 100% |
| 音量控制 | UIA 设置滑块 60 | 端点实测 0.6；恢复 100 |
| 预设切换 | UIA 点“三角洲” | 增益 -6.0 dB、总增益 8.5 dB、两个变体 chip |
| 应用门禁 | EQ 关闭 + 耳机未连接 | “应用”按钮 disabled |
| 持久化 | 选择三角洲后读配置 | `preset=三角洲, globalGain=8.5` 写入 |
| 重启恢复 | 关闭并重启应用 | 三角洲选中、8.5 dB、变体恢复 |
| 发布构建 | `bunx tauri build` | exe 6.3 MB + NSIS 安装包 1.61 MiB |
| 发布运行 | 启动 release exe | 状态帧、音量 100、三角洲 8.5 dB 均正常 |

说明：耳机仍在充电盒内休眠，连接状态下的 EQ 下发未在 GUI 实测；后端沿用
`gx03ctl` 已验证的帧序列与会话前导。

旧 WPF 实现（`legacy/wpf`）在 Tauri release 验证通过后移除。

## 后续验证建议

- 取出耳机后在 GUI 中切换预设并“应用”，确认应答与听感。
- 检查无边框窗口在多显示器/不同缩放下的拖拽与缩放行为。
- 如需安装包分发，使用 `bunx tauri build` 产出的 NSIS 安装器并做签名。
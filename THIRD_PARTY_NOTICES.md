# 第三方声明

本仓库的原创代码与文档采用 MIT 许可（见 `LICENSE`）。以下内容不因本仓库的 MIT 许可而改变其原有权利归属。

## HECATE GX03 官方预设数据

- 文件：`src/entities/eq/preseteq.json`
- 来源：HECATE GX03 官方软件附带的预设数据，用于与官方 EQ 预设互操作。
- 权利：原始数据版权归其权利人所有；本仓库不声明对其拥有版权，也不将其重新许可为 MIT。
- 分发者应自行确认对官方预设数据的使用/再分发权利。

## 商标与产品名称

HECATE、GX03、GX03 Ultra 等名称与标识归其权利人所有。本项目为独立实现，与 HECATE 官方软件及厂商无隶属关系，也未获得其背书。

## 开源依赖

前端与 Rust 依赖（Tauri、React、Mantine、windows、serde、winreg 等）分别遵循其自身许可证。完整版本与来源见 `package.json`、`bun.lock`、`src-tauri/Cargo.toml` 与 `src-tauri/Cargo.lock`。

## 协议与逆向记录

`tools/gx03ctl/capture/`、`docs/reversing/` 与 `docs/PROTOCOL.md` 中的抓包/逆向记录是互操作性研究笔记，不包含厂商源代码；其中的事实性协议信息不受版权保护，文字与图表仍按本仓库 MIT 许可提供。
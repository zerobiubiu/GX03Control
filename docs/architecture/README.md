# 架构文档索引

| 文档 | 类型 | 状态 | 说明 |
|---|---|---|---|
| [0001-fsd-structure.md](0001-fsd-structure.md) | 架构设计 / 决策记录 | 已执行 | 前端 7 层 FSD 结构、规则所有权、门禁、迁移映射与变更模拟；后端 commands 拆分 |

## 阅读顺序

1. 先读 `docs/STATUS.md` 了解功能现状，再读 0001 的目标结构与规则映射（§4 规则所有权表即导航索引）。
2. 落地差异与验证记录见 `changes/0009-fsd-migration.md`。

## 相关代码

- 前端：`src/`（7 层）；后端：`src-tauri/src/`（commands/ + hid.rs + audio.rs）；门禁：`scripts/check-arch.mjs`（`bun run check:arch`）。
- 参照项目：`D:\deal\frontend`（AGENTS.md「源码目录与依赖边界」、scripts/check-arch.mjs）。

# 0004 前端迁移到 Mantine 9

- 状态：已执行
- 影响范围：前端 UI 组件与样式；后端与协议不变
- 前置文档：[0003-tauri-rewrite.md](0003-tauri-rewrite.md)

## 背景

Tauri 版最初使用自绘 CSS。用户选择 Mantine 作为组件库，要求替换页面与控件实现，
同时保留现有状态逻辑、Tauri 命令与 EQ 曲线。

## 方案

- 依赖：`@mantine/core@9.8.3`、`@mantine/hooks@9.8.3`（要求 React 19.2+，当前 19.3.1）。
- 主题：`src/theme.ts` 定义 `brand`（青色）与 `dark`（近黑背景）两套 10 阶色板，
  `primaryShade: 5`；`Card` 默认 `withBorder + radius lg`，背景取 `dark-6`。
- 入口：`MantineProvider` 强制 `dark` 配色，导入 `@mantine/core/styles.css`。
- 页面：`Card / Text / Group / Stack / SimpleGrid / Progress / Badge / Slider / Switch /
  SegmentedControl / ScrollArea / UnstyledButton / ActionIcon` 重写。
- 保留：SVG EQ 曲线（`EqChart`，颜色改取 `--mantine-color-brand-5` 与 `--mantine-color-dimmed`）。
- 样式：`styles.css` 仅保留标题栏、导航/预设 hover、滚动条与 SVG 样式。

布局修正：

- 页面容器改为 `Box` + `overflow`，EQ 页固定视口高度，预设列表在卡片内滚动；
- 设备页原始状态帧改为可换行文本，去掉 Code block 的横向滚动条；
- 禁用态“应用”按钮文字颜色单独覆盖，避免深色文字在禁用背景上不可读。

## 执行验证记录

| 验证项 | 方式 | 结果 |
|---|---|---|
| 前端构建 | `bun run build` | tsc 0 错误，CSS 258 KB / JS 385 KB |
| 发布构建 | `bunx tauri build` | exe + NSIS 安装包 1.67 MiB |
| 设备页 | 截图 | 卡片、电量、原始状态帧换行正常 |
| 音效页 | 截图 | Mantine Slider 显示 100%，静音按钮正常 |
| EQ 页 | 截图 | 左卡预设列表内部滚动，右卡曲线/滑块/底部操作完整可见 |
| 预设选择 | UIA 点击“三角洲 Delta Force” | 增益 -6.0 dB、总增益 8.5 dB、两个变体 radio |
| 可访问性 | UIA | 按钮/单选/滑块均暴露 Name 与控件类型 |

已知限制：Mantine Slider 是 `role=slider` 的 div，UIA `RangeValuePattern.SetValue` 不会触发
React `onChange`，因此本轮未用 UIA 重测音量；后端 `set_volume` 命令在 0003 已验证
（滑块 60 → 端点 0.6）。

## 后续验证建议

- 鼠标拖动音量/增益滑块，确认端点音量与 EQ 参数更新。
- 在窄窗口（980×700）下检查 EQ 三列滑块与页脚是否换行合理。
- 如需更贴近 Win11 风格，可替换 Fluent UI；Mantine 主题色已集中，迁移面有限。
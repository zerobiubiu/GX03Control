# 0005 采用 Mantine 原生风格与组件

- 状态：已执行
- 影响范围：前端视觉与组件用法；逻辑、Tauri 命令不变
- 前置文档：[0004-mantine-ui.md](0004-mantine-ui.md)

## 背景

0004 虽然引入了 Mantine，但仍保留自定义近黑色板、手写导航/预设行样式、Group 拼装信息行。
用户要求直接复用 Mantine 的风格与现有组件。

## 修改

| 区域 | 改动 |
|---|---|
| 主题 | 移除自定义 `dark` 十阶色板，改用 Mantine 默认深色；保留 `brand` 青色与 `primaryShade: 5`；Card 仍取 `dark-6` 作为面板色 |
| 侧边导航 | `UnstyledButton` + 自定义 CSS → Mantine `NavLink`（`variant="light"`、`active`、`color="brand"`） |
| 预设列表 | 自定义预设行 → Mantine `NavLink`（label + description + active） |
| 设备/关于信息 | Group 拼装 → Mantine `Table variant="vertical"` |
| 图标徽章 | `ThemeIcon variant="outline"`（自定义色时回落白色边框）→ `variant="light"` |
| 标题栏/窗口按钮 | 背景与边框改用 `dark.9` + `dark-6` token；仅保留 `winbtn` 悬停与关闭红色 |
| 自定义 CSS | 从 ~170 行缩到约 90 行：窗口按钮、滚动条、EQ SVG、禁用按钮文字 |

页面布局（Flex/Box、EQ 页 `h="100%"` + 内部滚动）沿用 0004 的修正。

## 执行验证记录

| 验证项 | 方式 | 结果 |
|---|---|---|
| 前端构建 | `bun run build` | tsc 0 错误 |
| 发布构建 | `bunx tauri build` | exe + NSIS 1.67 MiB |
| 设备页 | 截图 | Mantine 默认深色、Table 信息行、状态帧换行 |
| EQ 页 | 截图 | NavLink 预设列表（默认选中高亮）、SegmentedControl 分类/变体、Slider、页脚完整 |
| 预设切换 | UIA 点击“三角洲” | 曲线、-6.0 dB、8.5 dB、变体选项正常 |
| 导航 | UIA | NavLink 四个入口切换正常 |
| 可访问性 | UIA | NavLink 作为 Button、SegmentedControl 为 RadioButton、Slider 为 Slider |

已知限制同 0004：Mantine Slider 的 UIA `RangeValuePattern.SetValue` 不触发 React `onChange`，
音量未用 UIA 重测；后端命令未改动。

## 后续建议

- 若希望更接近 Windows 11，可再切换 Fluent UI v9；Mantine 定制点集中在 `theme.ts` 与页面组件。
- 窄窗口下检查 Table 与 EQ 三列滑块换行。
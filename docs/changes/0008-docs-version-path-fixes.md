# 0008 README 同步、固件路径笔误与版本号单一来源

- 状态：已执行
- 影响范围：README、`vite.config.ts`、前端版本显示、Tauri 固件路径常量
- 前置文档：`changes/0007-firmware-center.md`
- 版本：保持 2.3.0（均为行为等价修正与文档/构建配置改动，不递增）

## 背景

项目分析发现三处问题：

1. README 滞后：安装包示例仍写 2.0.0，功能清单与目录树缺 0006–0007 新增的固件页、定时关机、提示音量、清配对、恢复出厂等。
2. `lib.rs` 固件目录用 raw 字符串 `r"C:\\ProgramData\\..."`，双反斜杠是字面量；Windows 路径规范化恰好容忍，属潜在坑。
3. 版本号 5 处手工维护（package.json / Cargo.toml / tauri.conf.json / AboutPage / App 侧栏），无单一来源与校验，递增易漏。

## 方案

- README 按 STATUS.md 现状补齐功能与目录，安装包示例更新为 2.3.0，补 STATUS.md 链接。
- 固件路径提取为常量 `FIRMWARE_ROOT`（单反斜杠 raw 字符串），`firmware_info` 与 `open_firmware_dir` 共用，消除重复字面量。
- 版本号以 `src-tauri/tauri.conf.json` 为单一来源：
  - `vite.config.ts` 构建时读取并 `define` 注入 `__APP_VERSION__`；
  - 同时校验 `package.json` 与 `Cargo.toml`（行首 `version =` 正则提取）一致，不一致直接抛错拒绝构建；
  - AboutPage 显示注入值，App 侧栏由注入值派生 `v主.次`，去除两处硬编码。

## 实施

| 文件 | 改动 |
|---|---|
| `README.md` | 功能清单补设备设置/固件/日志开关；目录树补固件页；安装包示例 2.3.0；补 STATUS.md 链接 |
| `src-tauri/src/lib.rs` | 新增 `FIRMWARE_ROOT` 常量，替换两处双反斜杠路径字面量 |
| `vite.config.ts` | 读取 tauri.conf.json 版本，三处一致性门禁，`define __APP_VERSION__` |
| `src/vite-env.d.ts` | 新增，声明 `__APP_VERSION__` 全局类型 |
| `src/pages/AboutPage.tsx` | 版本显示改用 `__APP_VERSION__` |
| `src/App.tsx` | 侧栏版本改由 `VERSION_SHORT`（注入值派生）显示 |
| `docs/STATUS.md` | 关键工程经验补版本号单一来源条目 |

## 验证记录

执行环境：Windows 10.0.26300 x64，Bun + vite 7.3.8，Rust MSVC（cargo check）。

| 验证项 | 命令/方式 | 实际结果 | 结论 |
|---|---|---|---|
| 前端类型检查与构建 | `bun run build` | tsc 0 错误；vite 构建成功（1.19s）；版本门禁通过（三处均 2.3.0，Cargo.toml 正则提取成功） | 通过 |
| Rust 编译检查 | `cargo check`（src-tauri） | Finished dev profile in 2.22s，0 错误 | 通过 |
| 注入生效 | 检查 `dist/assets/*.js` | 含注入的 `2.3.0`；无硬编码 `v2.3` 字面量（侧栏版本运行时派生） | 通过 |

已知限制：

- 未跑 `bunx tauri build` 完整打包与真机回归；路径修正为行为等价（Windows 对两种写法规范化结果相同），编译检查已覆盖。
- 门禁的拒绝路径（版本不一致时抛错）未做破坏性实测，逻辑为直接比较，正向路径已验证。

## 后续验证建议

- 下次发版时跑一次 `bunx tauri build`，确认 NSIS 打包与关于页/侧栏版本显示。
- 真机运行时打开固件页，确认缓存查询与“打开目录”正常。
- 下次版本递增时故意制造一处不一致，确认门禁拒绝构建后再修正。

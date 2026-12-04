# 0009 FSD 分层结构迁移（前端重组 + 后端命令拆分）

- 状态：已执行
- 影响范围：`src/` 全部、`src-tauri/src/lib.rs` 拆分、构建脚本与门禁、tsconfig
- 前置文档：`architecture/0001-fsd-structure.md`（设计，经用户批准全量执行）
- 版本：暂保持 2.3.0（行为保持迁移；是否按可见文案微调递增 patch 待用户确认）

## 背景

按 0001 设计执行：前端扁平结构存在 App.tsx 上帝组件、SettingsPage 三职责混合、规则散落、IPC 无归属等问题；参照 `D:\deal\frontend` 的 7 层单向架构重组，后端 lib.rs 按同精神拆分。

## 方案

- 前端 7 层：shared ← entities ← platform ← services ← features ← pages ← app；跨 slice 必经 index.ts 公开出口；features/pages 同层零互引；深度 ≤ 5。
- 门禁 `scripts/check-arch.mjs`（移植参照实现）接入 build；纯规则同址 `*.test.ts` 用 bun test（零新增运行时依赖）。
- 后端 lib.rs 仅留装配，命令拆入 `commands/{device,audio,storage,firmware}.rs`；hid.rs/audio.rs 不动。

## 实施

| 组 | 文件 |
|---|---|
| 基础设施 | `scripts/check-arch.mjs`（新）；`package.json`（check:arch / test / build 串联门禁）；`tsconfig.json`（`@/` 别名、排除 *.test.ts）；`vite.config.ts`（resolve.alias） |
| shared | `styles/styles.css`；`lib/{clamp,format,index}.ts` + clamp/format 测试；`ui/TitleBar/` + index |
| entities | `device/{types,connection,settings,index}.ts` + connection 测试；`eq/{types,limits,presets,response,normalize,index}.ts` + preseteq.json + 4 份测试；`profile` / `firmware` / `settings` 各 types + index |
| platform | `commands.ts`（deviceApi/audioApi/storageApi/firmwareApi）、`events.ts`（onStatus）、`index.ts` |
| services | `device-status/useDeviceStatus.tsx`；`eq-config/useEqConfig.tsx`（EQ 状态 + 初始载入 + 600ms 自动保存 + 下发）；各 index |
| features | `eq-editor/{EqEditor,EqChart}`；`sound-control/{SoundControls,useVolumeControl}`；`device-settings/DeviceSettingsCard`（目录驱动）；`profiles/{ProfilesCard,useProfiles}`；`app-settings/AppSettingsCard`；`firmware-center/FirmwareCenter`；各 index |
| pages | device / sound / eq / settings / firmware / about 各 Page.tsx + index.ts（薄编排） |
| app | `App.tsx`（壳）、`providers.tsx`、`theme.ts`；`main.tsx` 重写 |
| 删除 | 旧 `src/{App,config,eq,presets,types,ui,theme}.ts`、`src/preseteq.json`、`src/styles.css`、`src/components/`、`src/pages/*.tsx`（扁平旧文件） |
| 后端 | 新增 `src-tauri/src/commands/{mod,device,audio,storage,firmware}.rs`；`lib.rs` 缩为装配（AppState + 注册 + 轮询）；hid.rs / audio.rs / main.rs 未动 |

### 有意的行为差异（其余全部保持）

1. 连接文案统一由 `entities/device/connection.ts` 输出：设备页标题「耳机已连接」→「已连接」；状态未就绪时设备页显示「检测中…」（原显示「未检测到设备」）。
2. 消息反馈局部化：设备设置 / 通用设置的操作反馈显示在各自卡片底部（原统一显示在配置文件卡片）。
3. 死代码移除（行为等价）：`ui.ts` 的 `rangeFill`（无使用方）；App 的 `draggingVolume` 守卫（从未赋值，恒为 null）。
4. `selectedBand` 由 App 状态改为 eq-editor 局部状态（仅该 feature 使用，行为相同）。

## 验证记录

执行环境：Windows 10.0.26300 x64，Bun + vite 7.3.8，Rust MSVC。

| 验证项 | 命令/方式 | 实际结果 | 结论 |
|---|---|---|---|
| 架构门禁 | `bun run check:arch` | 67 个 TS/TSX 文件，最大深度 4，0 循环依赖 / 0 越层 / 0 渗透 | 通过 |
| 类型检查 + 前端构建 | `bun run build` | tsc 0 错误，vite 构建成功 | 通过 |
| 纯规则测试 | `bun test` | 25 pass / 0 fail（7 文件，50 断言） | 通过 |
| Rust 编译检查 | `cargo check` | 0 错误 0 警告（修正 1 处 unused import 后） | 通过 |
| 完整打包 | `bunx tauri build` | 门禁 + vite 通过；release 1m15s；NSIS `GX03 Control_2.3.0_x64-setup.exe` 1.73 MiB（与迁移前一致） | 通过 |

已知限制：

- `*.test.ts` 暂排除在 tsc 之外：`bun:test` 类型声明需安装 `@types/bun`（dev 依赖），按规则先征求用户同意；bun test 运行不受影响。
- 未做运行时 UI 逐页回归与真机 HID 回归；本次为行为保持迁移，验证以门禁 + 类型 + 构建 + 单测覆盖。
- cargo 增量编译目录出现「拒绝访问」note（Windows 权限副产物），不影响编译结果。

## 后续验证建议

- 隐藏窗口 + CDP 或真机逐页核对：设备/音效/均衡器/设置/固件/关于文案与交互；重点验证 EQ 应用、配置档案载入、危险操作确认弹窗。
- 真机验证设备设置目录驱动渲染与消息反馈位置。
- 决定是否安装 `@types/bun` 让测试纳入类型检查；决定版本是否递增 patch。

## 补记

- 2026-12-04：`bunx tauri build` 完成，exit 0。产物 `src-tauri\target\release\gx03-control.exe` 与 NSIS 安装包 1.73 MiB，体积与迁移前持平，无新增运行时依赖。
- 静态完整性检查：src 共 70 个文件，旧模块引用残留 0；后端 `commands/{device,audio,storage,firmware}.rs` 就位，hid.rs / audio.rs / main.rs 未动。

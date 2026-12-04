# 0001 前端 FSD 分层结构与后端职责拆分设计

- 状态：已执行（落地差异与验证见 `changes/0009-fsd-migration.md`）
- 影响范围：`src/` 全部、`src-tauri/src/lib.rs` 拆分、构建脚本与门禁、tsconfig 路径别名
- 前置文档：`docs/PROTOCOL.md`、`docs/STATUS.md`、`changes/0008-docs-version-path-fixes.md`
- 参照：`D:\deal\frontend`（7 层单向架构 + `scripts/check-arch.mjs` 门禁 + 同址测试）

## 1. 背景与现状问题

当前前端为扁平结构（20 个文件），功能可用但职责边界缺失，实测痛点：

| 问题 | 证据 | 后果 |
|---|---|---|
| App.tsx 上帝组件（396 行） | 同时持有 EQ 状态、音量状态、状态订阅、配置自动保存、页面路由 | 改 EQ 要读音量/路由代码，附带修改面大 |
| SettingsPage 三职责混合（503 行） | 配置档案 CRUD + HID 设备设置 + 通用设置挤在一文件 | 三种变更原因互相牵连 |
| 连接状态文案重复定义 | `App.tsx:145` statusText 与 `DevicePage.tsx:11` headline 各写一套 | 规则无唯一权威，改一处漏一处 |
| EQ 限值散落 4 处 | App.tsx 内联 clamp、EqPage 滑块 min/max、EqChart 对数公式、presets.ts ±12 | 改一个限值要全局搜索 |
| invoke 散落 4 个文件 | App / SettingsPage / FirmwarePage 直接调 IPC | 协议契约无单一归属，替换传输层要全仓改 |
| HID 命令码内联魔法数 | SettingsPage `cmd: 15/17/6/4/7/8` | 协议知识与 UI 耦合 |
| 后端 lib.rs 五职责混合（438 行） | 设备命令 + 音频 + 本地存储 + 注册表自启动 + 固件 | 与前端同类问题 |

## 2. 参照项目约定（移植目标）

- **7 层单向依赖**：`shared ← entities ← platform ← services ← features ← pages ← app`，禁止逆向。
- **公开出口**：跨 slice 导入必须经目标 slice 根 `index.ts`；禁止渗透内部文件、禁止 `../../../` 回溯；目录深度 ≤ 5。
- **同层隔离**：features 之间、pages 之间零互引，编排只在 pages；entities/services 同层边需白名单显式登记。
- **shared 内部单向**：styles ← types ← lib ← hooks ← ui（按需建目录，不建空模板）。
- **platform 单切片**：对外只经 `platform/index.ts`。
- **门禁**：`scripts/check-arch.mjs` 静态检查上述规则 + 全仓循环依赖检测，接入 build。
- **同址测试**：纯逻辑 `*.test.ts` 与实现同目录。
- 路径别名 `@/` → `src/`。

不移植项：CSS Modules（本项目 Mantine 9 为设计系统，保留单一全局 stylesheet）；react-router（单窗口状态切页足够）；Vite+ 工具链（沿用 Vite + Bun）。

## 3. 目标结构

```text
src/
├── main.tsx                      # 入口：渲染 providers + App
├── app/                          # 全局装配（不含业务规则）
│   ├── App.tsx                   # 壳：TitleBar + 侧栏导航 + 顶栏状态徽标 + 页面切换
│   ├── providers.tsx             # MantineProvider > DeviceStatusProvider > EqConfigProvider
│   └── theme.ts                  # Mantine 主题（现 src/theme.ts）
├── pages/                        # 薄页面编排：只组合 features/展示 entities 数据
│   ├── device/                   # DevicePage：纯展示 status（无交互，不建 feature）
│   ├── sound/                    # SoundPage：渲染 <SoundControls/>
│   ├── eq/                       # EqPage：渲染 <EqEditor/>
│   ├── settings/                 # SettingsPage：组合 ProfilesCard + DeviceSettingsCard + AppSettingsCard
│   ├── firmware/                 # FirmwarePage：渲染 <FirmwareCenter/>
│   └── about/                    # AboutPage：静态内容 + __APP_VERSION__
├── features/                     # 独立交互业务域，同层零互引
│   ├── eq-editor/                # EqEditor.tsx（预设面板+曲线+参数滑块）、EqChart.tsx
│   ├── sound-control/            # SoundControls.tsx、useVolumeControl.ts（节流/拖动守卫/静音）
│   ├── device-settings/          # DeviceSettingsCard.tsx：按 entities/device 选项目录渲染 + 危险操作确认
│   ├── profiles/                 # ProfilesCard.tsx、useProfiles.ts（CRUD/导入导出）
│   ├── app-settings/             # AppSettingsCard.tsx（语言/自启动/日志/配置目录）
│   └── firmware-center/          # FirmwareCenter.tsx（缓存信息/MD5/禁用升级）
├── services/                     # ≥2 个上层消费方复用的应用服务
│   ├── device-status/            # DeviceStatusProvider + useDeviceStatus：get_status + status 事件订阅
│   └── eq-config/                # EqConfigProvider + useEqConfig：EQ 配置状态 + 初始载入 + 600ms 防抖自动保存 + apply + message
├── platform/                     # Tauri IPC 唯一适配层（单切片）
│   ├── commands.ts               # deviceApi / audioApi / storageApi / firmwareApi 类型化 invoke 封装
│   ├── events.ts                 # onStatus 事件订阅封装
│   └── index.ts                  # 唯一公开出口
├── entities/                     # 稳定领域契约与纯规则（零 UI、零 IPC）
│   ├── device/                   # types.ts（Status/VolumeState/AudioFlow）、connection.ts（连接状态推导+文案）、settings.ts（HID 命令码+选项目录+确认元数据）
│   ├── eq/                       # types.ts（Band/Preset*/SavedConfig）、limits.ts（增益/频率/Q 限值+clamp）、presets.ts + preseteq.json、response.ts（RBJ 响应/对数映射）、normalize.ts（兼容归一化）
│   ├── profile/                  # types.ts（ProfileRecord）
│   ├── firmware/                 # types.ts（FirmwareInfo/FirmwarePackage）
│   └── settings/                 # types.ts（AppSettings + 默认值）
└── shared/                       # 零业务依赖
    ├── styles/styles.css         # 全局样式（现 src/styles.css）
    ├── lib/                      # clamp.ts、format.ts（formatTime/sizeText/batteryText）、index.ts
    └── ui/TitleBar/              # 窗口框（直接依赖 @tauri-apps/api/window，外部包不受分层门禁约束）
```

每个 slice 根 `index.ts` 为公开出口；slice 内部自由相对导入。预计 ~50 个文件（现 20 个），平均粒度与参照项目相称，不为拆而拆：device/about 页纯展示无交互，留在 pages 不建空 feature；shared/hooks、shared/types 暂不需要，不建空目录。

### 3.1 后端职责拆分（同步实施，行为不变）

```text
src-tauri/src/
├── main.rs / hid.rs / audio.rs   # 不动（已是协议/CoreAudio 唯一所有者）
├── lib.rs                        # 仅装配：AppState + Builder + 命令注册 + 1s 轮询线程
└── commands/
    ├── mod.rs
    ├── device.rs                 # get_status/apply_eq/set_device_mode/set_device_action + StatusPayload/BandDto/build_status
    ├── audio.rs                  # set_volume/set_mute
    ├── storage.rs                # config/profiles/settings JSON CRUD + 路径 + open_config_dir + set_autostart（同属“通用设置”变更原因）
    └── firmware.rs               # firmware_info/open_firmware_dir + FIRMWARE_ROOT + 固件类型
```

命令函数 `pub(crate)`，跨模块只经 `commands::*` 公开函数；hid/audio 内部不渗透。

## 4. 规则所有权映射（唯一权威）

| 规则 | 权威定义 | 执行 | 展示 |
|---|---|---|---|
| EQ 限值（±12 dB / 20–20k Hz / Q 0.3–10） | `entities/eq/limits.ts` | eq-config 变更动作、EqChart 拖动取整 | EqEditor 滑块 min/max 引用常量 |
| 预设数据与变体规则 | `entities/eq/presets.ts` + preseteq.json | eq-config selectPreset/applyVariant | EqEditor 预设面板 |
| 频响曲线数学（RBJ、MAX_DB=14、对数映射） | `entities/eq/response.ts` | EqChart 采样绘制 | EqChart |
| 配置归一化（camelCase/PascalCase 兼容） | `entities/eq/normalize.ts` | eq-config 初始载入、profiles 载入/导入 | — |
| 连接状态推导与文案 | `entities/device/connection.ts` | — | App 顶栏徽标、DevicePage 标题/详情（消除现双份文案） |
| HID 设置命令码/选项/危险确认 | `entities/device/settings.ts` | features/device-settings 经 platform.deviceApi | DeviceSettingsCard 目录驱动渲染 |
| 音量节流 60ms/拖动守卫/静音 | `features/sound-control/useVolumeControl.ts` | 同处 | SoundControls |
| EQ 配置自动保存（600ms 防抖） | `services/eq-config` | 同处 | — |
| 状态轮询订阅（1s 事件） | `services/device-status` | 同处 | 各消费方 |
| IPC 命令名/参数契约 | `platform/commands.ts` | 同处 | — |
| 设备协议帧/SESSION/EQ 编码 | `src-tauri/src/hid.rs`（不动） | 同处 | — |
| 版本号 | `src-tauri/tauri.conf.json`（0008 已建门禁） | vite 注入 | About/侧栏 |

## 5. 依赖规则与工程门禁

- 层序：shared(0) ← entities(1) ← platform(2) ← services(3) ← features(4) ← pages(5) ← app(6)。
- 同层白名单：`ENTITY_EDGE_ALLOWLIST = ∅`（五个 entity 互相独立）；`SERVICE_EDGE_ALLOWLIST = ∅`（eq-config 不依赖 device-status：连接 gating 由 eq-editor 组合两个 service 完成，apply 失败由后端兜底报错）。
- features/pages 同层零互引；跨 slice 必经 index.ts；深度 ≤ 5；禁 `../../../`；全仓 DAG 无环。
- shared 内部：styles ← lib ← ui（hooks/types 未建，排名表预留）。
- 外部包（react/mantine/@tauri-apps/api）不受层序约束；TitleBar 直接用 window API 属外部依赖。
- 门禁脚本 `scripts/check-arch.mjs`（移植参照实现，调整白名单与 shared 排名），命令 `bun run check:arch`。
- build 接入：`"build": "bun run check:arch && tsc --noEmit && vite build"`（与 0008 版本门禁并列）。
- 测试：`bun test`（Bun 内置，**零新增依赖**），同址 `*.test.ts` 覆盖纯规则：eq/limits、eq/normalize、eq/presets、eq/response、device/connection、shared/lib。UI 与硬件交互不做单测，沿用真机验证。
- tsconfig `paths: {"@/*": ["src/*"]}` + vite `resolve.alias`。

## 6. 迁移映射（行为保持）

| 现文件 | 去向 |
|---|---|
| src/App.tsx | 拆：壳→app/App.tsx；EQ 状态/自动保存/初始载入→services/eq-config；音量状态/节流→features/sound-control/useVolumeControl；状态订阅→services/device-status；连接文案→entities/device/connection |
| src/main.tsx | main.tsx + app/providers.tsx |
| src/theme.ts | app/theme.ts |
| src/styles.css | shared/styles/styles.css |
| src/types.ts | 按域拆入 entities/device|eq|profile|firmware|settings 的 types.ts；PageKey 留 app/App.tsx |
| src/config.ts | entities/eq/normalize.ts |
| src/eq.ts | entities/eq/response.ts |
| src/presets.ts / preseteq.json | entities/eq/presets.ts / preseteq.json |
| src/ui.ts | clamp→shared/lib/clamp.ts；rangeFill→shared/lib（若仅 EqChart 用则留 feature 内） |
| src/components/TitleBar.tsx | shared/ui/TitleBar/ |
| src/components/EqChart.tsx | features/eq-editor/EqChart.tsx |
| src/pages/EqPage.tsx | features/eq-editor/EqEditor.tsx + pages/eq 薄壳 |
| src/pages/SoundPage.tsx | features/sound-control/SoundControls.tsx + pages/sound 薄壳 |
| src/pages/SettingsPage.tsx | 拆三 feature：profiles / device-settings / app-settings + pages/settings 组合 |
| src/pages/FirmwarePage.tsx | features/firmware-center + pages/firmware 薄壳 |
| src/pages/DevicePage.tsx / AboutPage.tsx | pages/device / pages/about（纯展示留页面层） |
| 各处 invoke | platform/commands.ts / events.ts |
| src-tauri/src/lib.rs | lib.rs（装配）+ commands/{device,audio,storage,firmware}.rs |

唯一有意的行为微调：DevicePage 标题与顶栏徽标文案统一由 connection.ts 输出（现两处措辞略异）。其余 UI 文案、交互、IPC 参数、协议帧全部保持。

## 7. 变更场景模拟（验收）

| 场景 | 目标职责 | 必要修改 | 附带修改 | 对比现状 |
|---|---|---|---|---|
| 改核心规则：增益限值 ±12→±15 | entities/eq | limits.ts + 其测试 | 无（滑块/拖动/归一化引用常量） | 现需改 App/EqPage/EqChart/presets 4 处 |
| 新增用例：新 HID 设置（如侧音） | entities/device | settings.ts 目录加一项 | 无（DeviceSettingsCard 目录驱动；后端命令已通用） | 现需改 SettingsPage 503 行文件 |
| 替换底层：Tauri IPC→其他 | platform | commands.ts/events.ts | 无 | 现需改 4 个散落文件 |
| 改数据结构：SavedConfig 加字段 | entities/eq | types.ts + normalize.ts + 测试 | services/eq-config 初始值（合理关联） | 现需 types/config/App/SettingsPage |
| 改 UI 交互：曲线拖动→滚轮 | features/eq-editor | EqChart.tsx | 无 | 现跨 components 与 App |
| 新增独立功能：按键自定义 | 新 feature + entities/device | 新 slice + 目录项 + pages/settings 加一行 | 不触其他 feature | 现只能继续膨胀 SettingsPage |

六类变更均落在必要职责内，无跨模块附带修改；验收五维（可发现性/高内聚/低耦合/变更局部性/可持续维护）由门禁脚本 + 本表保障。

## 8. 决策记录

- **决策**：移植参照项目 7 层 FSD + 门禁，后端按同精神拆 commands 模块。
- **备选与否决**：
  - 保持扁平仅拆 SettingsPage/App：否决——规则散落与 IPC 无归属问题仍在，变更局部性不达标。
  - 按页面建目录（pages 内聚一切）：否决——纯用例分目录是反模式，EQ 规则会被 settings/eq 两页共管。
  - 全套 CSS Modules + react-router：否决——与既有 Mantine 设计系统和单窗口切页现状冲突，收益不抵迁移成本。
- **重审条件**：feature 数 > 12 或出现跨 feature 共享状态需求时，重审 services 白名单与 slice 粒度；引入组件级测试需求时再评估 vitest（需装依赖，先征求同意）。

## 9. 实施与验证计划（待批准后执行）

1. 建目录骨架 + 别名 + 门禁脚本，先迁 entities/shared/platform（纯逻辑，bun test 覆盖）。
2. 迁 services → features → pages → app，逐层 `check:arch` + `tsc`。
3. 后端拆 commands 模块，`cargo check`。
4. 全量验证：`bun run build`（含门禁）+ `bun test` + `cargo check`；UI 回归用既有隐藏窗口 + CDP 方法逐页核对文案与交互。
5. 随行写变更文档（0009），更新 README 目录树、STATUS.md、docs 索引。

风险：迁移期间中间态不可构建——按层序一次性完成后再验证，不做半迁移提交；真机 HID 行为不变（后端仅移动代码，hid.rs/audio.rs 不动）。

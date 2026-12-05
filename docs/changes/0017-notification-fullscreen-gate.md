# 0017 通知准入：全屏/锁屏/OOBE 安静期时静默

- 状态：已执行
- 影响范围：`src-tauri/src/notify.rs`（新增）、`src-tauri/src/lib.rs`
- 前置文档：[0015-default-audio-switch.md](0015-default-audio-switch.md)

## 背景

用户要求：接入系统通知管理，全屏时不应该弹通知。

原实现（0015）直接调用 `tauri-winrt-notification` 发送 Toast，其中三类使用 `Scenario::Reminder`；Reminder 属于“提醒”语义，可能穿过系统对普通横幅的抑制，在全屏游戏/视频、演示或锁屏场景下仍然弹出，打断用户。

## 方案

### 准入判定

发送任何 Toast 前，先调用 shell 的 `SHQueryUserNotificationState`（`shell32.dll`），只有明确接受通知的状态才发送：

| 状态 | 含义 | 处理 |
|---|---|---|
| `QUNS_ACCEPTS_NOTIFICATIONS` (5) | 普通桌面 | 发送 |
| `QUNS_APP` (7) | 前台为 Store 应用 | 发送 |
| `QUNS_NOT_PRESENT` (1) | 锁屏 / 屏保 / 非交互会话 | 静默跳过 |
| `QUNS_BUSY` (2) | 全屏应用运行，或演示设置生效 | 静默跳过 |
| `QUNS_RUNNING_D3D_FULL_SCREEN` (3) | 独占全屏 Direct3D | 静默跳过 |
| `QUNS_PRESENTATION_MODE` (4) | 演示模式 | 静默跳过 |
| `QUNS_QUIET_TIME` (6) | OOBE 安静期（首次登录/系统升级后首小时，**不是专注助手**） | 静默跳过 |

- `QUNS_QUIET_TIME` 不是专注助手/勿扰：Microsoft 定义为 OOBE 安静期（新用户首次登录、系统升级或重装后的首小时），并建议该状态下只显示关键通知；本程序的设备提醒不属于关键通知，因此同样静默。专注助手/勿扰与系统通知总开关由 Windows 通知平台负责拦截。
- 判定在**每次发送时**实时执行，不缓存；全屏状态变化立即反映到下一次通知。
- 查询失败时不擅自静默，按允许处理，保持原有可用性；debug 构建打印原因。
- 单应用通知开关（系统设置中关闭“GX03 控制中心”的通知）不重复判断，由 Windows 通知平台在 `Show` 时自行拦截，属于系统通知管理的一部分。
- 被抑制的事件**不排队补发**：全屏结束后不会延迟弹出，避免连续事件在退出全屏时集中轰炸。

### 结构

- 通知职责从装配层 `lib.rs` 移到新模块 `src-tauri/src/notify.rs`：所有 Toast 的唯一出口，`APP_ID`、标题、按钮动作与点击处理同处一地。
- `lib.rs` 只保留调用（托盘、热键、状态轮询线程）；`register_app_user_model_id` 复用 `notify::APP_ID`，避免两处字面量漂移。
- 准入判定函数 `state_allows_notifications` 为纯函数，状态映射单独单测。

## 实施（改动文件）

| 文件 | 改动 |
|---|---|
| `src-tauri/src/notify.rs` | 新增：准入查询 + 5 类 Toast（耳机连接/断开、接收器连接/断开、切换失败）+ 状态映射单测 |
| `src-tauri/src/lib.rs` | 删除内联 Toast 与标题常量；`mod notify;`；调用改为 `notify::notify_*`；AUMID 注册使用 `notify::APP_ID` |
| `docs/README.md`、`docs/STATUS.md` | 索引与现状同步 |

## 验证

### 已执行

| 检查 | 方式 | 结果 |
|---|---|---|
| 编译 | `cargo check`（`src-tauri`） | 通过，0 警告 |
| 单测 | `cargo test --lib` | 1 passed：仅状态 5/7 允许通知，1/2/3/4/6 全部拒绝 |
| 基线状态 | PowerShell P/Invoke `SHQueryUserNotificationState`（普通桌面） | `hr=0x00000000 state=5`（允许） |
| 全屏状态 | 临时无边框最大化黑窗占前台后查询同一 API | `hr=0x00000000 state=2`（`QUNS_BUSY`，判定拒绝） |
| release | `bunx tauri build --no-bundle` | 通过；随后修正 release 下的一处未使用变量警告，`cargo build --release` 0 警告通过 |

全屏探针为临时窗口（约 2 秒自动关闭），验证后已删除脚本与标记文件。

### 残余限制

- 未通过真实游戏/视频全屏 + 真实耳机插拔做端到端 Toast 抑制验证；判定链路为“API 实测值 2 → 纯函数拒绝 → 发送前调用”，真实事件受硬件触发限制。
- 被抑制的通知直接丢弃，不进入通知中心，也不在退出全屏后补发。
- `QUNS_APP` (7) 按允许处理：该状态只表示 Store 应用在前台，不等于全屏。

## 版本

版本号保持 2.3.0；发布时按项目版本规则递增。
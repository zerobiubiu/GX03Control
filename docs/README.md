# 文档索引

| 文档 | 类型 | 状态 | 说明 |
|---|---|---|---|
| [STATUS.md](STATUS.md) | 现状说明 | 当前 | 功能矩阵、已验证项、已知限制、文档地图 |
| [PROTOCOL.md](PROTOCOL.md) | 接口契约 / 参考 | 参考 | GX03 Ultra HID 协议、EQ 编码、抓包方法 |
| [changes/0001-initial-gui.md](changes/0001-initial-gui.md) | 变更记录 | 已执行（被 0003 取代） | 初版 WPF GUI |
| [changes/0002-review-fixes.md](changes/0002-review-fixes.md) | 变更记录 | 已执行（被 0003 取代） | WPF 审查修正 |
| [changes/0003-tauri-rewrite.md](changes/0003-tauri-rewrite.md) | 变更记录 | 已执行 | Tauri 2 + React 重写、验证记录 |
| [changes/0004-mantine-ui.md](changes/0004-mantine-ui.md) | 变更记录 | 已执行 | 前端迁移到 Mantine 9 |
| [changes/0005-mantine-native-style.md](changes/0005-mantine-native-style.md) | 变更记录 | 已执行 | 改用 Mantine 默认深色与原生组件 |
| [reversing/firmware-verification.md](reversing/firmware-verification.md) | 逆向分析 | 参考（进行中） | JLSDK 固件校验模型、XOR 种子、CRC/哈希、key2024 |
| [changes/0006-settings-profiles.md](changes/0006-settings-profiles.md) | 变更记录 | 已执行 | 设置页、配置档案、开机启动 |
| [changes/0007-firmware-center.md](changes/0007-firmware-center.md) | 变更记录 | 已执行（刷写待授权） | 固件缓存查询、MD5 校验、禁用刷写入口 |
| [reversing/hid-ota-notes.md](reversing/hid-ota-notes.md) | 逆向分析 | 参考 | MI_03 发现/认证、E1/E2/E3 条件、client 与 dongle 的 E8 路径；固件未解析 |
| [changes/0008-docs-version-path-fixes.md](changes/0008-docs-version-path-fixes.md) | 变更记录 | 已执行 | README 同步、固件路径笔误、版本号单一来源与构建门禁 |
| [architecture/0001-fsd-structure.md](architecture/0001-fsd-structure.md) | 架构设计 / 决策记录 | 已执行 | 前端 7 层 FSD 结构、规则所有权、门禁、迁移映射与变更模拟；后端 commands 拆分 |
| [changes/0009-fsd-migration.md](changes/0009-fsd-migration.md) | 变更记录 | 已执行 | FSD 迁移落地：文件清单、有意行为差异、验证记录 |
| [changes/0010-ui-redesign.md](changes/0010-ui-redesign.md) | 变更记录 | 已执行 | 界面重做：设计令牌、应用壳、共享 UI、状态与可访问性、验证记录 |
| [changes/0011-tray-background.md](changes/0011-tray-background.md) | 变更记录 | 已执行 | 后台运行与系统托盘：关闭到托盘、左键恢复、菜单退出、验证记录 |
| [changes/0012-single-instance.md](changes/0012-single-instance.md) | 变更记录 | 已执行 | 单实例控制：命名互斥量/激活事件、第二实例退出与唤醒首实例 |
| [changes/0013-tray-autostart-hidden.md](changes/0013-tray-autostart-hidden.md) | 变更记录 | 已执行 | 开机自启静默到托盘：可见性、`--background`、旧条目迁移与验证 |
| [changes/0014-sound-control-options.md](changes/0014-sound-control-options.md) | 变更记录 | 已执行 | 官方音效控制 9 选项对齐：环境声 `0x13`、入耳 0/1/2/3/4、单选组与抓包验证 |
| [changes/0015-default-audio-switch.md](changes/0015-default-audio-switch.md) | 变更记录 | 已执行 | 默认播放设备切换/恢复、托盘菜单、Ctrl+Alt+H、连接/断开 Toast 与残余风险 |
| [changes/0016-github-release.md](changes/0016-github-release.md) | 变更记录 | 已执行 | GitHub 开源、MIT、第三方声明、tag 触发的 Windows Release workflow 与远程仓库/Release/资产验证 |
| [changes/0017-notification-fullscreen-gate.md](changes/0017-notification-fullscreen-gate.md) | 变更记录 | 已执行 | 通知准入：全屏/独占全屏/演示/锁屏/OOBE 安静期时静默跳过 Toast |
| [changes/0018-tray-toggle-escape-case-battery.md](changes/0018-tray-toggle-escape-case-battery.md) | 变更记录 | 已执行 | 托盘单击切换、Esc 收起、移除充电盒电量误报 |

## 规范

- 本目录只放文档；源码在 `src/`、`src-tauri/`，工具在 `tools/`。
- 现状文档（PROTOCOL）随协议认知更新；变更记录定稿后不重写，后续变化另建文档。
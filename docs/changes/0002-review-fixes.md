# 0002 审查修正与持久化补全

- 状态：已执行
- 影响范围：GUI 行为、HID I/O、协议文档
- 前置文档：[0001-initial-gui.md](0001-initial-gui.md)、[../PROTOCOL.md](../PROTOCOL.md)

## 背景

初始版本完成后做了一轮审查，发现以下有效问题：

1. `PROTOCOL.md` 把 `01 00` 响应中的 `64 64` 写成“左右音量”，但实测修改 Windows 端点音量时该字节不变、耳机休眠时归零——应为左右耳电量；`03 21 08 05` 实为总增益。
2. 切换全局增益相同的预设时（如 超重低音 → 纯净人声，均 12 dB），`LoadVariant` 不触发保存，重启后选区丢失。
3. 分类芯片硬编码“游戏”选中，重启后与恢复的分类不一致。
4. HID 重叠 I/O 超时后只 `CancelIoEx` 就返回，栈上的 `OVERLAPPED` 可能在返回后被内核写入。
5. 电量字节未校验范围，异常值会被当作 100% 显示。

## 修改

| 文件 | 改动 |
|---|---|
| `docs/PROTOCOL.md`、`tools/gx03ctl/PROTOCOL.md` | `64 64` 改为左右耳电量；`03 21` 改为总增益（推断）；注明休眠归零、音量走 WASAPI |
| `Interop/HidNative.cs` | `Read`/`Send` 超时 `CancelIoEx` 后调用 `GetOverlappedResult(..., true)` 等待 I/O 完成 |
| `Protocol/Gx03Protocol.cs` | 电量字节仅接受 1–100，其余置 0 |
| `ViewModels/MainViewModel.cs` | `LoadVariant` 末尾 `SaveDebounced()`；新增 `LastStatusHex` |
| `Services/DeviceService.cs` | 快照携带 `01 00` 原始响应 |
| `MainWindow.xaml(.cs)` | 启动时同步分类芯片；设备页显示“状态帧” |

## 执行验证记录

执行环境：Windows 10.0.26300 x64，.NET SDK 10.0.402，200% DPI。

| 验证项 | 方式 | 结果 |
|---|---|---|
| 构建 | `dotnet build -c Release` | 0 警告 0 错误 |
| 等增益切换持久化 | 超重低音(12) → 纯净人声(12)，等待保存 | `config.json` 中 `Preset` 更新为 纯净人声 |
| 重启恢复 | 电影 → 动作大片 后重启 | 芯片“电影”选中、预设“动作大片”选中 |
| 首启状态 | 删除配置后启动 | 游戏芯片 + 默认预设，`EqEnabled=false` |
| 原始状态帧 | 设备页 | 显示 `D035BB0900…011D…`（Consolas 换行） |
| HID 超时路径 | 耳机休眠时轮询/下发 | 无崩溃，界面持续刷新 |
| 电量范围 | 休眠响应全 0 | 显示“—”，进度条为空 |

## 已知限制

- 连接状态下 GUI 的 EQ 下发仍未在耳机唤醒后实测；同协议 CLI 已验证应答。
- 充电盒电量字节、固件版本仍待确认。
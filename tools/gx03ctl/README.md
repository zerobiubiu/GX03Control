# gx03ctl — HECATE GX03 Ultra 独立控制程序

不用 HECATE 官方软件，直接通过 HID 与 `VID_35BB / PID_A217` 的 `MI_04 Col03` 通信。
协议说明见 [PROTOCOL.md](PROTOCOL.md)。

## 构建

```bash
rustc -O -o gx03ctl.exe src/main.rs
```

纯 Win32（SetupAPI + HID + overlapped I/O），无第三方 crate。

## 用法

```text
gx03ctl.exe info            # 读设备信息
gx03ctl.exe version         # 读设备标识
gx03ctl.exe ping            # 心跳
gx03ctl.exe eq -6 -5 -4 2 3 4 5 4 1 0.5   # 写入 10 段 EQ（dB）
gx03ctl.exe mode 0F 13                   # 设备设置：降噪=环境声（cmd/value 为十六进制）
gx03ctl.exe listen col03 15000            # 监听 15 秒未请求的 HID 输入报文
gx03ctl.exe raw D0 35 BB 01 00            # 发送原始帧
```

会先枚举 HID 接口并打印匹配到的接口路径，再打印 TX/RX 十六进制。

## 已验证

- 独立枚举并打开设备（不依赖官方 `hidapi.dll`）。
- `info` / `version` / `ping` 响应与官方软件抓包一致。
- `eq` 会话 + 两段写入 + 应用命令均收到 `D0 35 BB 02 20 00` / `02 21 00` 应答（与官方软件一致）。

## 注意

- 音量（音量调节滑块）由 Windows 端点音量控制，不是 HID 命令。
- 固件升级、充电盒电量、LED 未实现（`01 00` 不含盒电量，且 OTA 风险高）；左右耳电量见 `01 00` 第 6/7 字节。
- 测试后已把设备 EQ 置为全 0 增益（平直），官方软件配置保持 `eq_open=false`。
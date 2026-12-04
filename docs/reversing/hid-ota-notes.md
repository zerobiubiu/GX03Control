# MI_03 OTA / E1–E3 逆向记录（补充）

- 状态：参考（逆向记录，固件未解析）
- 对象：`USB\VID_35BB&PID_A217` 的 MI_03（厂商 HID，JLSDK / libdongle 通道）
- 来源：`%TEMP%\gx03ctl`、`%TEMP%\hecate-proxy\hidapi_proxy.rs`、Ghidra 对
  `C:\Program Files\HECATE\libdongle.dll` 的静态分析
- 边界：只做虚拟 HID / 只读 setup；**从未向真机发送 E2 固件流、E3/E8/E5，未刷写**

## 设备与通道

- `MI_00`：USB Audio，Windows UAC 驱动；音量走 WASAPI `IAudioEndpointVolume`，不走 HID。
- `MI_03`：厂商 HID，`libdongle.dll` 做设备发现/OTA；本文件主要记录此通道。
- `MI_04 Col03`：HECATE 控制通道（EQ 等）；EQ 协议见 `docs/PROTOCOL.md`。

## MI_03 发现与认证

- 发现请求：`00 4A 4C 00 00 00 01 02 ED`。
- descriptor 响应是 **两条 65B 报告**（130B）；必须读满两条再做 a1，否则整个认证序列错位。
- 认证帧：

```text
a1  00 4A 4C 30 00 00 12 00 00 <16B challenge> ED
a2  00 4A 4C 30 00 00 06 00 02 70 61 73 73 ED
a3  00 4A 4C 30 00 00 12 00 01 <16B response> ED
```

- 认证 oracle：`libdongle!FUN_1800017d0(out, RX2_payload+1, 0, 0, out)`；固定 key 位于
  `0x180046aa0`。已验证 RX2 `22 8A 47 CD...` → a3 `DC 80 29 C3...`，与 libdongle 一致。
- AES-128-ECB 不匹配；精确 cipher 仍未定（SM4 候选未验证）。

## type6 / RCSP setup

- type6：`00 4A 4C 00 00 00 03 06 03 01 ED`，真机响应
  `00 4A 4C 10 00 00 02 06 00 ED`。
- `GET_TARGET_INFO`：
  `00 4A 4C 30 00 00 0F 00 FE DC BA C0 03 00 06 00 00 00 03 00 00 EF ED`
  → `... FE DC BA 00 03 00 0C 00 00 04 08 01 00 01 04 09 00 00 00 EF ED`。
- E1 请求/真机响应：

```text
E1   00 4A 4C 30 00 00 0A 00 FE DC BA C0 E1 00 01 01 EF ED
RXE1 00 4A 4C 30 00 00 11 00 FE DC BA 00 E1 00 08 00 01 00 00 00 00 00 00 EF ED
```

## E2：两种形态与完成条件

小 E2 三种变体：

```text
E2a 00 4A 4C 30 00 00 09 00 FE DC BA C0 E2 00 00 EF ED
E2b 00 4A 4C 30 00 00 0A 00 FE DC BA C0 E2 00 01 02 EF ED
E2c 00 4A 4C 30 00 00 0A 00 FE DC BA C0 E2 00 00 02 EF ED
```

真机对 E2a/E2b/E2c 均无响应；E2-only 工具只发到小 E2，不发 E3/E8/E5。

libdongle 在虚拟 HID 上发出的 E2 bulk：

```text
00 4A 4C 30 00 00 09 00 FE DC BA C0 E2 00 00 02 96 5A 07 ...
```

- 外层 `len=0x09` 只覆盖 E2 头，不是整帧长度；后续约 66,625 字节、约 1025 条 65B 报告，
  末尾 `EF ED` 加零填充。
- **不能**按 `4A4C + len` 切帧；应从首个 `4A4C` 累计到 `EF ED`，流中不逐报告 ACK。
- 该 bulk 是固件/加密数据，**绝不能发给真机**，否则等同刷写。

`FUN_180026370` 的完成条件（state 2 → 4 → 6）：

- state 2：`FUN_180005a10(..., 0xE2, ...)` 构造 `FE DC BA C0 E2 <len> <sn> ... EF`；
  `sn` 来自命令计数器并写入 `RcspCommand` 对象首字节。
- state 4：异步结果必须为 1。
- state 6：`FE DC BA` 头 / `EF` 尾、flag bit7=0、opcode `0xE2`、length ≥ 3、
  `pcVar9[8]`（body sn）等于命令 sn；成功读取 `pcVar9[9]`。
- 最小成功 body：`[status, sn, data]`；`[status, sn]`（length=2）必然失败。
- 实测虚拟侧回 `FE DC BA 00 E2 00 03 00 02 00 EF` 后，libdongle 从 E2 发出 E3。

## E3 与 E8 路径

- E3 状态机 `FUN_180025d50`：opcode `0xE3`、length ≥ 3、响应 sn 匹配；E3 请求
  `FE DC BA C0 E3 00 01 03 EF`，命令对象 sn = **3**。
- 客户端 `ota_update_client` → `FUN_180022cc0` 只安装 E1/E2/E3，**没有 E8**；E3 是最后一步。
  E3 成功后进入 client case 0x24，调用 `FUN_180006330(...,0x62)`。
- E8 只在 dongle：`ota_update_dongle` → `FUN_180028fd0`，在 `+0x1e30/+0x2050` 安装
  `FUN_1800283d0`。
- E8 路径需要收到 opcode `0xE8` 响应（状态 0、payload >3），读 4 字节 size/可选 4 字节附加字段，
  再发 E8；完成条件包括 `+0xe8 == 0` 且 `+0xec == 0`。
- HECATE.exe 里 `Load dev ota update fail` 对应 client，`ota_dongle update fail` 对应 dongle。
  当前实测日志是前者，不能期待 client 产生 E8。

## 固件解析边界

- 已定位 JLSDK 升级包的 LFSR/记录表、CRC16/CRC32、LZ4 风格 depack、`JLDGAUTH` 等；
  详见 `docs/reversing/firmware-verification.md`。
- **未解析实际固件内容**：E2 bulk 是加密/混淆后的数据，没有可验证的明文固件容器；
  解析/解密未完成。
- 不发送固件流、不做刷写实验；设备端二次校验/恢复路径未知。

## 相关工具与日志（临时工作区）

```text
%TEMP%\gx03ctl\
  PROTOCOL.md
  capture\ota_virt_sim.log       # E2 bulk 原始流
  capture\mi03_setup2.txt        # 真机小 E2 无响应
  capture\mi03_setup3.txt
  capture\e2_only_capture3.txt   # E2c only 实测（如有）
%TEMP%\hecate-proxy\hidapi_proxy.rs
  # 虚拟 HID / E1/E2/E3 流式重组实现
```

这些是临时工作区资料，不应作为 GX03Control 仓库的运行依赖；需要复现时再从日志重建。
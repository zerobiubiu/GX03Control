# JLSDK 固件校验模型（静态分析）

- 状态：参考（分析进行中）
- 对象：`C:\Program Files\HECATE\JLSDK\jl_firmware_upgrade_x64.dll`
- 工具：Ghidra（dsm）、运行时 `LoadLibrary` 探针
- MD5：`58834e465117d5855bb0fa1e23bcef4f`

## 结论先行

1. **宿主侧没有非对称签名验证**：DLL 仅导入 `KERNEL32`，无 CryptoAPI/RSA/ECDSA；升级包校验是
   **CRC32 + MD5 或 SHA-256**，哈希值存放在包头里。
2. 包头/包体使用**自定义 XOR 流加密**，种子来自包头字段与常量 `0xFFFFFFFF`，算法已定位，可复现。
3. `key sign decode` 步骤使用的函数指针 `DAT_180104750` 在 `LoadLibrary` 后仍为 **0**，其 setter
   `FUN_18005f2d0` 无调用点；本 DLL 中该步骤退化为复制/空操作，不构成签名门槛。
4. `key2024`（magic `JL24`）是升级路径中的另一类密钥块，带自身混淆、CRC 与版本分支；
   目前未发现非对称签名调用。
5. 因此：**宿主侧不阻止修改固件**；能否真正刷入取决于设备端是否独立校验，需要真实升级包与设备验证。

## 关键函数

| 地址 | 作用 |
|---|---|
| `FUN_18005ef00` | 升级包主校验流程 |
| `FUN_18005eb80` | 解析 0x60 字节包头（magic `WFCS`）、版本/回滚、分块参数 |
| `FUN_18005f200` → `FUN_18005f0d0` | 包头解混淆（XOR 流，种子 `0xFFFFFFFF`） |
| `FUN_18005ede0` | “key sign decode”：按 20 字节块解码（函数指针为 0 时复制） |
| `FUN_18005e460` / `FUN_180060690` / `FUN_18005f230` | 包体分块解码（XOR 流） |
| `FUN_18005ea30` | CRC32 + MD5/SHA-256 校验 |
| `FUN_18005f880` | MD5（初始化常量 `67452301 efcdab89 98badcfe 10325476`） |
| `FUN_18005fdd0` | SHA-256（`6a09e667 … 5be0cd19`） |
| `FUN_1800605d0` | CRC32，初值 `0x26536734`，表在 `0x1800bc1e0` |
| `FUN_180060620` | 包体 XOR 种子派生 |
| `FUN_18000fd10` | `key2024`/`JL24` 解析（版本 1/2/3 分发） |

## 校验流程

```text
读取 .ufw
  → FUN_18005eb80  解混淆包头、检查 WFCS / 版本 / 回滚 / 分块大小
  → FUN_18005ede0  key block 解码（函数指针为空时复制）
  → FUN_18005e460  按块解包体（XOR 流，种子由包头字段派生）
  → FUN_18005ea30  CRC32 比对，再按类型比对 MD5(16B) 或 SHA-256(32B)
  → 可选检查（FUN_18005e790）
  → 进入擦写/传输
```

## 密钥/种子（已定位）

| 项 | 值/算法 |
|---|---|
| 包头 XOR 种子 | `DAT_180102240 = 0xFFFFFFFF`（运行时确认） |
| 包体 XOR 种子 | `((param2 + 1) * 0x4CB2F + param1) ^ mix(...)`，`param1/2` 来自包头与块偏移 |
| XOR 流 | `FUN_18005f0d0`：逐字节 LFSR 变体，参数 `(seed, buf, len, counter, 0x20)` |
| CRC32 | 初值 `0x26536734`，无最终异或，表 `0x1800bc1e0` |
| 完整性哈希 | 类型字节（包头 +0x5E）：`0`=MD5，`2`=SHA-256，`3`=包体 XOR 路径 |

## key2024（JL24）

- 要求长度 ≥ 0x20，magic `0x34324C4A`（`JL24`）。
- 用偏移 +4 的 `u16` 作为 XOR 流种子解码；校验偏移 +4 的 CRC。
- 版本字节 +7 分发：1 → `FUN_180010050`；2 → `FUN_1800109e0`/`FUN_1800104b0`；
  3 → `FUN_1800116c0`/`FUN_180010f70`。
- 调用点位于升级相关函数（`FUN_18001c5e0`、`FUN_18001e180`、`FUN_180020d20`、`FUN_180021960`），
  说明它是升级授权/密钥数据的一部分，而非普通用户配置。

## 可信度与未知

- **高可信**：无 OS 加密 API/非对称签名导入；CRC32 与 MD5/SHA-256 的初始化常量与调用点；
  包头/包体 XOR 算法；`DAT_180104750=0` 的运行时状态。
- **未知**：真实 `.ufw` 包布局与字段边界；设备端是否二次校验/签名；`key2024` 子格式语义；
  其他构建或宿主是否注册自定义解码器。
- **风险**：即使宿主校验可重算，错误镜像仍可能被设备拒绝或变砖；需原厂包与恢复路径。

## 下一步

1. 获取一个官方 `.ufw` 包，按上述字段做离线解析，验证 CRC/哈希位置。
2. 实现只读解析器（不刷写），确认包头结构、版本/回滚字段。
3. 若需修改：先做“解包→重打包（内容不变）→CRC/哈希一致”闭环，再讨论写入与恢复。
4. 设备端验证只能通过真实写入验证；在此之前不做刷写实验。

## 实际 `.ufw` 容器层（2026-12-03 新增）

样本：`C:\ProgramData\HECATE\firmwareupgrade\gx03\`
`gx03_dongle_1.2.9.ufw`（1,557,792 B）、`gx03_device_delta_1.3.9.ufw`（877,120 B）。

### 明文目录表（dongle）

偏移 `0x1140` 起有 6 条目录项，每条 16 B 头 + 16 B 名字：

| # | 名字 | CRC32 | offset | size | flags |
|---|---|---|---|---|---|
| 0 | `uart_update.bin` | `0x51d30a3d` | `0xC0` | 19,968 | `0x1` |
| 1 | `uart_ota2.bin` | `0xd04f93ae` | `0x4EC0` | 2,725 | `0x10041` |
| 2 | `ut2_sec_ota.bin` | `0xb26b479b` | `0x5965` | 19,968 | `0x20001` |
| 3 | `edr_ota2.bin` | `0xe2f7ba4e` | `0xA765` | 34,466 | `0x30041` |
| 4 | `ble_ota.bin` | `0xecb12d8a` | `0x12E07` | 44,318 | `0x40041` |
| 5 | `ble_app_ota.bin` | `0x8e1bbc96` | `0x1DB25` | 65,688 | `0x50041` |

offset 串严格连续（`0xC0 + 0x4E00 = 0x4EC0` 等），可确认表解析正确。`0x1200` 处还有一条
`uart_update.bin` / size `0x130000` 的描述。

### 尾部 `JLUFW`

两个文件最后 16 B 均为 `4A 4C 55 46 57 00…`（`JLUFW`），其前 0x30 B 为高熵 trailer；
即 `JLUFW` 是**文件尾 magic**，不是文件头。`JLUFW` 位于 `file_size - 16`。

### 载荷

- `0x1220` 起为高熵数据；按表 offset 直接切文件并算标准 CRC32（及 DLL 的 `0x26536734` 变体）
  均与表内 CRC 不匹配。
- 因此表内 offset 更可能是**虚拟/闪存布局**，载荷需先解密/解包；不能按文件偏移直接切。
- `device_delta` 无明文名字表，疑似单镜像变体。

### API 实测

- `JL_loadUfwData` 传文件字节：返回 `0`，但随后 `JL_getUfwCrc` 返回 `0xFFFFFFEE`，
  全局 `DAT_180102228/238` 仍为 0，说明未真正留下解析结果，不能作为可靠 oracle。
- 同一 API 传 ANSI 路径 + `strlen`：返回 `0xFFFFFFFA`（失败）。
- 多组件容器实际由升级路径处理：`JL_upgradeDeviceByPath` → 工作线程 → `FUN_18001e180`；
  其中出现 `JL24`、常量 `27C6069C92DCF4A53B374FBF7EFCF8F0` 与逐块设备通信。

### 顶层容器格式（已解码）

`.ufw` 不是单一 WFCS 镜像，而是**记录表容器**。以 `gx03_dongle_1.2.9.ufw` 为例：

- 头部 0x40 B，使用 16 位 LFSR 流混淆；**本机/本包密钥为 `0xFFFF`**（来自设备 chip key
  `DAT_180106556`，默认值）。
- 头部字段（解码后）：
  - `+0x00` u16：头部 CRC16（覆盖 +0x02..+0x3F）
  - `+0x04` u32：文件总大小（= 实际文件长度）
  - `+0x08` u16：记录数
  - `+0x0A` u16：容器类型（本包为 4）
- 记录表从 `+0x40` 开始，每条 **0x50 B**，同样用 LFSR（seed=0xFFFF）混淆；字段：
  - `+0x00` u8：类型
  - `+0x04` u16：payload CRC16（CCITT，poly 0x1021，初值 0）
  - `+0x08` u32：payload 文件偏移
  - `+0x0C` u32：payload 长度
  - `+0x10`/`+0x18`：附加字段（长度/目的地等）
- 用 CRC16 校验可区分明文与加密 payload：CRC 匹配 = 按存储原样；不匹配 = 加密/设备密钥处理。

Dongle 记录表（12 条）：

| # | 类型 | 偏移 | 大小 | CRC | 说明 |
|---|---|---|---|---|---|
| 5 | `0x64` | `0x1140` | `0x2DBBD` | 匹配 | 主镜像（明文，含组件/分区表） |
| 7 | `0x00` | `0x2ED20` | `0xA7000` | 匹配 | VID/PID + 数据（`35BB`/`A2137`） |
| 8 | `0x20` | `0xD5D20` | `0xA6700` | 匹配 | 同上，第二份数据 |
| 10 | `0xA1` | `0x17C440` | `0x90` | 不匹配 | 元数据/授权块（`JLDGAUTH`） |
| 11 | `0xFF` | `0x17C4E0` | `0x40` | 匹配 | 尾部（`JLUFW`） |

Device `.ufw`：记录数 2；主镜像记录类型 `0x0E`，偏移 `0x200`，大小 `0xD6000`，CRC 不匹配（加密）；
尾部 `0xFF` 记录在 `0xD6200`。

### 主镜像与组件表

记录 5（明文）起始即一张 16 B 头 + 16 B 名字的表：

| # | 名字 | CRC32 | 虚拟 offset | 大小 | flags |
|---|---|---|---|---|---|
| 0 | `uart_update.bin` | `0x51d30a3d` | `0xC0` | 19,968 | `0x1` |
| 1 | `uart_ota2.bin` | `0xd04f93ae` | `0x4EC0` | 2,725 | `0x10041` |
| 2 | `ut2_sec_ota.bin` | `0xb26b479b` | `0x5965` | 19,968 | `0x20001` |
| 3 | `edr_ota2.bin` | `0xe2f7ba4e` | `0xA765` | 34,466 | `0x30041` |
| 4 | `ble_ota.bin` | `0xecb12d8a` | `0x12E07` | 44,318 | `0x40041` |
| 5 | `ble_app_ota.bin` | `0x8e1bbc96` | `0x1DB25` | 65,688 | `0x50041` |
| 6 | `uart_update.bin` | `0xc6db5aaf` | `0x4DE0` | `0x130000` | `0` |

offset 按 size 连续；这是**虚拟/闪存布局**，不是可直接切的文件偏移。主镜像里还包含
`uboot.boot`、`app_dir_head`、`user_api.bin`、`isd_config.ini` 等 JL SDK 字符串。

### 元数据块与 JLDGAUTH

记录 10（0x90 B）用 LFSR 流可解出明文开头：

```text
4A 4C 44 47 41 55 54 48 ...   "JLDGAUTH"
```

实测 seed `0xDE38` 可解出该 magic；块内后续为授权/版本字段。`FUN_18002b910` 会校验该
magic 并解出 0x90 B 元数据；`FUN_18002d350` 再解一层并写 `DAT_180106444/44c`（版本/CRC）。

### 当前边界

- 明文记录（主镜像、两份数据、尾部）可完整提取。
- 加密记录（params_flash、部分小记录、device 主镜像）使用设备/芯片侧密钥，宿主只做 CRC/描述，
  未在当前静态样本中解出完整明文。
- `JLDGAUTH` 元数据、PID/VID（`35BB`/`A2137`）与 CRC16/CRC32 字段已定位。

### JL SDK 配置表与 CRC 复核

主镜像内部（相对镜像 `0xA5D3` 处）是 JL SDK 的明文配置区：

- 名字：`USBDP`、`USBDM`、`flash`、`DEBUG`、`SDKJUMP`、`LATCH_IO`、`OTA_TOUT`、
  `POWER_PIN`、`uboot.boot`、`app_dir_head`、`user_api.bin`、`app_dir_head2`、
  `rst_info_head`、`isd_config.ini`、`cfg_tool.bin`。
- 名字之后跟 dword 值，形如 `0x134CF8`、`0x135252`、`0x1307D4` 等，均是 **flash 地址**，
  不是当前文件偏移。
- 这说明主镜像按**设备 flash 空间**布局；`0x1140` 的组件表 offset 也很可能是 flash/虚拟地址，
  而不是 `.ufw` 文件偏移。

CRC 复核：直接调用 DLL 的 `FUN_1800605d0`（base+0x605D0）对 `0x1140 + 组件 offset`
切片计算 CRC32，结果与 JS 实现一致（如 entry0=`0x422E1025`），但仍不等于表内
`0x51D30A3D`。因此不是 CRC 实现误差，而是**组件数据加密/压缩或地址映射未对齐**。

### Flash 基址与映射

主镜像内部 JL SDK 配置区（镜像 `0xA5D3`）给出的文件地址：

| 名字 | flash 地址 | 基址 0x130000 时镜像偏移 |
|---|---|---|
| `app_dir_head` | `0x1307D4` | `0x7D4` |
| `user_api.bin` | `0x131EAE` | `0x1EAE` |
| `app_dir_head2` | `0x131FD0` | `0x1FD0` |
| `rst_info_head` | `0x131EFC` | `0x1EFC` |
| `isd_config.ini` | `0x13234E` / `0x134A82` | `0x234E` / `0x4A82` |
| `uboot.boot` | `0x134CF8` | `0x4CF8` |

地址集中在 `0x130000..0x135xxx`，因此提出**强假设**：主镜像可能是 **flash 基址 0x130000**
的镜像，`file_offset = 0x1140 + (flash_addr - 0x130000)`。这不是已验证结论：

- 配置块自身位于镜像 `0xA5D3`；按该公式映射到 flash `0x13A5D3`，不等于列出的
  `isd_config.ini` 地址（`0x134A82`/`0x13234E`）。
- 配置表里名字后的 dword 语义尚未确认（可能是文件地址，也可能是长度/其他字段）。
- 按映射点取到的数据仍是高熵，LZ4/明文测试均失败。

因此该基址只能作为待验证的强假设；在拿到设备 flash 布局或确认 dword 语义前，不能依赖此公式。

### Depack 算法

DLL 的 `FUN_1800608b0` 是 **LZ4 block 风格**解压器：

- token 高 4 位 = literal 长度，低 4 位 = match 长度；`0xF` 继续累加；
- match 长度加 4，offset 为 2 字节小端；
- 由 `FUN_18005f460` 选择：块类型 `2` 为原样复制，`4` 为解压。

升级路径中：

- 类型 `0x2A`（`sm1_flash.bin`）会调用 `FUN_18005dd30`：设置 XOR key / key-sign，
  再走完整 WFCS 加载/解压流程；
- 类型 `0x32` 与设备镜像 `0x0E` 由宿主直接下发，**不在宿主侧 depack**；
- 本 `.ufw` 的 payload 并非裸 LZ4（rec7+0x18、dev0、rec2、镜像映射点均测试失败），
  且与 0xA1/params 的 LFSR key 组合不匹配，说明还有设备/芯片侧加密层。

### 阶段结论

- 顶层容器（0x40 头、0x50 记录、key 0xFFFF、CRC16、record 7/8 的 35BB/A2137、JLUFW tail）
  已可稳定解析。
- Flash 映射：基址 `0x130000` 与 `0x1140` 镜像偏移目前只是**待验证的强假设**；组件表 offset
  属 flash/虚拟空间这一判断较可靠，但 dword 语义与基址尚未由设备布局确认。
- Depack：已定位 DLL 的 LZ4 block 解压器与 `0x2A` 的 key/WFCS 解码路径；本包 payload 仍需
  设备/芯片密钥，宿主侧未解出明文。
- 下一步只能从设备描述符/key_mac/params_flash 或动态 HID 会话中取密钥，再调用
  `FUN_18005dd30` 解包。

### 块头与密钥探测（失败记录）

镜像内 entry0 的块头在文件 `0x1200`：

```text
af 5a db c6  e0 4d 00 00  00 00 13 00  00 00 00 00  "uart_update.bin"
```

即 u32 `0xC6DB5AAF`、u32 `0x4DE0`、u32 `0x130000`、flags 0，随后 16 B 名字；数据从
`0x1220` 开始。测试结果：

- 对 `0x1220` 起长度 `0x4DE0`/`0x4E00` 直接算标准 CRC32 与 DLL CRC32，均不等于表内
  `0x51D30A3D`；
- 先用记录同款 LFSR（key `0xFFFF` / `0x4C4AFFFF`）解码再算 CRC，仍不匹配；
- 当成裸 LZ4 block 解码失败。

说明块头之后还有一层未定位的加密/压缩变换，不是单纯的“块头 + LZ4”。

设备密钥探测：`DAT_180106556 = 0x4C4AFFFF`（"JL"+FFFF，常量）；用
`JL_queryDevicePidVidByPath` 对 MI_03/MI_04 各接口路径查询均返回 `0xFFFFFFEE`
（设备未打开），关闭 HECATE 后重试仍相同；USB 连接并唤醒后重试仍相同。

补充：`JL_queryDeviceDescByPath` 反编译显示它用 `CreateFileA` 打开 **文件路径**，再经
`FUN_180035f90` 读 300B 描述符，**不是 HID 设备查询**。因此把 HID 接口路径传给它不会工作；
300B 描述符应来自升级流程生成的文件或厂商专用协议，不是这条 HID 控制通道。

HID 控制通道单独验证可用：MI_04 Col03 共享读写成功，`01 00` 读电量、`01 02` 读设备 ID、
`02 06 01` 心跳均正常。

### IOCTL 0x2D1400 的句柄类型（实测）

反编译 `FUN_1800256c0`：设备模式会用 `\\?\` 前缀 + 盘符 + `:` 拼路径（`CreateFileA`），
即它打开的是**盘符/卷**，不是 HID 接口。`FUN_180035f90` 随后在该句柄上发
`DeviceIoControl(0x2D1400, in=12B, out=300B)` 读描述符。

在 MI_03 与 MI_04 Col03 的 HID 句柄上直接调用 `0x2D1400`（12B 输入、300B 输出）返回
`err=1`（ERROR_INVALID_FUNCTION），与上面的反编译一致：该 IOCTL 不是 HID IOCTL。

当前系统只有 C:、D: 和 1GB 虚拟卷，没有可移动卷，说明耳机未进入 JLSDK 的存储/升级模式；
要读 300B 描述符，必须先把设备切到该模式（由厂商 HID 命令触发），再对盘符发 IOCTL。

说明：本会话**没有成功读取过 300B 描述符**。所有 `0x2D1400` 调用均为 `ok=False err=1`；
任何“ok=True、已拿到 300B”的说法都未复现，不能采信。

### entry0 块头复核

镜像 entry0 的块头（文件 `0x1200`）：

```text
u32 0xC6DB5AAF   // 未知哈希/校验
u32 0x4DE0       // 数据长度
u32 0x130000     // 目标地址或解压后长度
u32 0             // flags
"uart_update.bin"
```

表项 size `0x4E00` = 块头 `0x20` + 数据 `0x4DE0`。CRC 测试结果：

| 范围 | 标准 CRC32 | DLL CRC32 |
|---|---|---|
| 块头 0x20 | `0x5EE1D849` | `0x5AA4B9E0` |
| 数据 0x4DE0 | `0xAA14A7A3` | `0xA9E6A393` |
| 块头+数据 0x4E00 | `0x22EFA656` | `0x422E1025` |

均不等于表内 `0x51D30A3D`，也不等于块头 `0xC6DB5AAF`。简单 XOR（单字节/四字节头）、
记录 LFSR key `0xFFFF`/`0x4C4AFFFF`、裸 LZ4 都不成立。

主镜像内未找到 `key_mac`/`pdn:`/`EOFFSET` 字符串，密钥不在明文字符串里。

### key2024 解析与密钥缺失

`FUN_18000fd10` 的 key2024 格式：

- magic `JL24`（`0x34324C4A`），长度 ≥ 0x20；
- `+0x04` u16 = LFSR 种子；整个块用该种子解码；
- `+0x06` 长度字段，CRC16 覆盖 `+0x06..`；
- `+0x07` 版本（1/2/3），`+0x0A` 子类型；版本 1→`FUN_180010050`，2→`FUN_1800109e0`/`FUN_1800104b0`，
  3→`FUN_1800116c0`/`FUN_180010f70`；
- 解析结果经 `FUN_180012660` 返回一个 32 位值（条目 byte1==2 时按掩码与移位取出），
  `FUN_180011e80` 生成字符串形式的 key。

**但 `.ufw` 中没有 JL24 块**：对 rec1/2/3/6/7/8/9/10 及记录头，按 LFSR 种子 0..0xFFFF
全量搜索 `JL24`，命中 0。说明 key2024 块来自设备描述符/升级卷，而不是当前 `.ufw`；
因此无法仅凭现有文件推出 payload 密钥。

进一步确认：key2024 的密钥是**块内数据**，不是由芯片 ID/设备号哈希派生：

- 版本 1 解析 `FUN_180010050` 只读取块内字段（`+0x08/+0x09/+0x0A/+0x0C/+0x10`）和
  `+0x14` 起的 0xC 字节条目数组，用 `FUN_180012e60` 建表；
- `FUN_180012660` 从表条目中按掩码/移位取 32 位值，没有 hash/KDF 调用；
- 版本解析路径中没有 MD5/SHA/AES 密钥派生调用；芯片 ID/PID 只用于匹配和 flash 容量判断。

因此仅凭 `A2137`、`35BB` 或设备号 `6C16297C8F51` 不能反推出密钥；必须有设备侧的
JL24 块或等价 dump。

### HID OTA 调用链（JL_backup）

另一条升级后端 `UpgradeItem_JL_backup` 不走盘符，而是 HID OTA：

```text
HECATE UpgradeItem_JL_backup::UpgradeThread
  → iterAllHidDevice 过滤 vid_35bb&pid_a217 + mi_03
  → CreateExecutorHandle(MI_03 path)
  → ota_update_client / ota_update_dongle  （入队任务）
  → runAllTask(handle)
  → libdongle 任务状态机 FUN_180022cc0 / FUN_180028fd0
  → CreateFileW / ReadFile / WriteFile
```

- `ota_update_*` 是 `LIBDONGLE.DLL` 的导出，不是 HECATE 内部函数；
- libdongle 只导入 `CreateFileW`/`ReadFile`/`WriteFile`/`HidD_GetHidGuid`，**不使用 hidapi**；
- 状态机里包含 `switch mode`、`enter update`、`update file`、`query`、`disconnect/reconnect`
  等阶段，模式切换在 OTA 任务内部完成。

因此 hidapi 代理无法拦截这条路径；要安全抓帧，必须对 libdongle 的 `WriteFile`/`ReadFile`
做 IAT/代码拦截，且不能在真实耳机上直接触发 OTA。

### 升级模式不是 HID 命令

反编译 `UpgradeItem_JL_disk::UpgradeThread`（`FUN_1400d6530`）与 `GetDriveLetter`
（`FUN_1400d5b30`）确认：

- 线程启动后最多等 10 秒，每秒调用一次 `GetDriveLetter`；
- `GetDriveLetter` 从 `C:` 扫到 `Y:`，对每个盘符调用 `JL_queryDeviceDesc(letter, buf, 0x1c)`；
- 描述符匹配后，直接把盘符传给 `JL_upgradeDevice(letter, 0, 1, callback)`；
- 整个流程**没有发送 HID“切换升级模式”命令**，也没有 hid_write 调用。

因此 300B 描述符来自设备暴露的**盘符/卷**（JLSDK 存储模式），而不是 HID 控制通道。
当前没有这样的卷，说明耳机未处于该模式；需要插入接收器/切到声卡模式等，使可移动卷出现。
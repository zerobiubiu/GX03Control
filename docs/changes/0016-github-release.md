# 0016 GitHub 开源与自动发布

- 状态：已执行
- 影响范围：仓库根目录、`.github/workflows/release.yml`、`LICENSE`、`THIRD_PARTY_NOTICES.md`、`README.md`、`package.json`、`src-tauri/Cargo.toml`
- 前置文档：[0015-default-audio-switch.md](0015-default-audio-switch.md)

## 背景

项目此前未纳入 Git，仅在本机运行。用户要求开源到自己的 GitHub，使用 MIT，并配置 GitHub Release 与 Actions 自动发布。

## 实施

- 初始化 Git 仓库，默认分支 `main`。
- 新增 MIT `LICENSE`（Copyright 2026 zerobiubiu）。
- `package.json` 与 `src-tauri/Cargo.toml` 增加 `"license": "MIT"`。
- 新增 `THIRD_PARTY_NOTICES.md`：
  - 官方 GX03 EQ 预设数据不随仓库 MIT 重新许可；
  - HECATE/GX03 商标归权利人；
  - 开源依赖按各自许可证；
  - 协议/逆向记录为互操作性研究内容。
- `.gitignore` 排除 `node_modules`、`dist`、`src-tauri/target`、生成的 `src-tauri/gen`、`.tmp*`、`.markindex`、工具二进制/PDB、.NET `bin/obj`。
- 新增 `.github/workflows/release.yml`：
  - 触发：推送 `v*` tag；
  - `windows-latest` + Bun + stable Rust + Cargo cache；
  - `bun install --frozen-lockfile`、`bun run build`、`bunx tauri build`；
  - 用 `softprops/action-gh-release@v2` 创建 Release，上传 NSIS 安装包和便携 exe，启用 GitHub 自动生成 release notes。
- README 增加自动发布与 License 说明，并清理本机绝对路径。
- 仓库：<https://github.com/zerobiubiu/GX03Control>（public）。

## 验证

| 检查 | 结果 |
|---|---|
| 初始提交 | `1fce301`，182 文件 |
| MIT 元数据提交 | `44450a9`，新增 `THIRD_PARTY_NOTICES.md` 与许可证字段 |
| 远程仓库 | public，默认分支 `main` |
| 远程 tree | 241 条目；本地 `git ls-files` 183 文件（差值含目录） |
| Release workflow | run `47328362315`，6m58s，成功 |
| Release | `v2.3.0`，公开，非 draft、非 prerelease |
| 资产 | `GX03.Control_2.3.0_x64-setup.exe` 1,966,702 B；`gx03-control.exe` 7,148,032 B |
| Release URL | <https://github.com/zerobiubiu/GX03Control/releases/tag/v2.3.0> |

## 已知限制

- 构建产物未做代码签名；Windows SmartScreen 可能提示未知发布者。
- Release workflow 仅覆盖 Windows x64 / NSIS；未配置 macOS/Linux 或自动更新签名。
- 官方 GX03 预设数据不纳入 MIT；再分发前需自行确认权利。
- GitHub Actions 对 Node 20 actions 给出弃用警告（checkout v4 / action-gh-release v2），当前不影响构建。
- 版本号仍为 2.3.0；后续发布按 tag `v*` 递增。
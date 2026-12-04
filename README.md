# Antigravity Parchment Theme (macOS)

[![Antigravity](https://img.shields.io/badge/Antigravity-2.38.0%20(2.36.0%2B)-D97757.svg)](https://github.com/pumblus/antigravity-parchment-theme)
[![Platform](https://img.shields.io/badge/platform-macOS-lightgrey.svg)](https://github.com/pumblus/antigravity-parchment-theme)
[![Node](https://img.shields.io/badge/node-%3E%3D22.0.0-339933.svg)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

简体中文 | [English](./README.en.md)

本仓库是基于 [@Anarcadia/chuanban-antigravity-theme-patch](https://github.com/Anarcadia/chuanban-antigravity-theme-patch)（MIT 协议）维护的 macOS 专用个人分支，面向 macOS 版 Google Antigravity（已适配 **2.38.0**，兼容 **2.36.0+**），提供暖羊皮纸 / 暖墨黑双色外观、中文汉化、实时指标与配额展示、本地 Token 分析及扁平右键菜单。

![浅色暖羊皮纸主界面与底部配额悬浮双列卡](assets/preview-light-main.png)

## 主要改动

- **暖羊皮纸 / 暖墨黑双模式**：参考 Anthropic 暖色调，浅色（`#FAF9F5` / `#F0EEE6`）与深色（`#141413` / `#1F1E1C`）随系统或客户端自动切换。完整沿用 Antigravity 2.38.0 原生同心圆角，输入框保留类官方 4px 外托环与微浮起层次，兼容 2.38.0 冬季飘雪和霜花彩蛋且不遮挡输入，同时去除侧栏按钮顶部纯白反光。如需使用官方原生主题，在配置中设 `"theme": false` 即可仅保留汉化与增强功能。
- **2,493 条中文汉化与 `[EN | 中文]` 一键切换**：覆盖 Antigravity 2.38.0 主界面、Swarm 面板及系统右键菜单；修复模型与思考强度粘连显示（如 `Gemini 4 Neon 高`）；排除侧边栏 PDF 阅读区以防误翻和卡顿；可在「设置 → 外观」一键切回英文。
- **底部实时指标、配额胶囊与本地 Token 分析**：输入框底栏显示生成速度（`tok/s`）、首字耗时（`TTFT`）、子 Agent 汇总与 `5h / 周` 配额余量，悬停可展开双列明细与重置倒计时，兼容 2.38.0 官方自带的上下文小图标及 ≥80% 预警色；设置页内置基于本机只读 SQLite 的 Token 消耗统计与参考费用估算。
- **扁平右键菜单与外部 IDE 桥接**：支持一键复制代码块、在本地 IDE 打开代码文件并跳行、用浏览器打开 `.html` / `.pdf` / `.svg`；按住 `Shift + 右键` 可随时呼出原生菜单。
- **零侵入挂载与热更新**：不修改客户端 `.asar` 安装包，通过 Antigravity 原生 Sidecar 随应用自动启停；内置应用内热更新与本地仓库热同步；个人配置存放于 `~/.gemini/antigravity/theme-patch/user/`，升级不覆盖且约 2.5 秒热重载。

## 更多预览

### 深色暖墨工作台与扁平右键菜单
![深色暖墨工作台与扁平右键菜单](assets/preview-dark-menu.png)

### 设置页 → Token 消耗分析
![设置页 Token 消耗分析](assets/preview-settings-analytics.png)

### 设置页 → 外观 `[EN | 中文]` 切换与应用内热更新
![设置页外观切换与应用内热更新](assets/preview-appearance-controls.png)

## 安装与维护

### 前置要求

- **系统与运行时**：macOS，Google Antigravity `2.36.0+`（已适配 `2.38.0`）。运行安装脚本需 Node.js `>= 22.0.0`；安装后由 Antigravity 原生 Sidecar 托管，直接复用客户端内置 Node `24.x`。
- **字体说明**：本仓库不打包闭源商业字体。本机已安装 `Anthropic Sans` / `Anthropic Serif` / `Anthropic Mono` 时会自动启用，未安装时回退至 `PingFang SC` 与系统字体。

### 方式一：交给 AI Agent 安装

让你的 AI Agent 阅读本仓库的 [`SKILL.md`](SKILL.md)，按 `node install.mjs doctor` → `node install.mjs install` → `node install.mjs verify` 顺序完成环境检查、安装与验证。

### 方式二：手动命令行安装

```bash
git clone https://github.com/pumblus/antigravity-parchment-theme.git
cd antigravity-parchment-theme
node install.mjs install
node install.mjs verify
```

### 常用维护命令

```bash
node install.mjs doctor          # 检查环境、文件完整性与 Sidecar 状态
node install.mjs upgrade --check # 检查新版本
node install.mjs upgrade         # 热更新核心文件（保留 user/ 配置）
node install.mjs relaunch        # 重启客户端以重新挂载
node install.mjs rollback        # 回滚至上一份有效备份
node install.mjs uninstall       # 卸载补丁与 Sidecar 托管（保留 user/ 目录）
```

## 常用配置（`user/config.json`）

个人配置位于 `~/.gemini/antigravity/theme-patch/user/config.json`，保存后约 2.5 秒自动热重载，升级不覆盖：

```json
{
  "metricsMode": "compact",
  "modules": {
    "theme": true,
    "i18n": true,
    "quota": true,
    "contextMenu": true
  }
}
```

- `"theme": false`：关闭外观与字体覆写，保留官方原生主题，仅启用汉化与其他功能。
- `"i18n": false`：关闭中文汉化，也可在「设置 → 外观」直接切换 `[EN | 中文]`。
- `"quota": false`：关闭底部配额查询与显示。
- `"contextMenu": false`：停用自定义右键菜单，恢复原生菜单。
- `"metricsMode": "full"`：底部指标从紧凑模式切为完整文字显示。

完整配置字段及 `custom.css` / `custom.js` / `i18n.override.json` 用法见 [`SKILL.md`](SKILL.md)。

## 合规与边界说明

- 本补丁不修改客户端 `.asar` 安装包与二进制签名，不提供反代或抓包功能，不读取或导出账号凭据。
- 本项目属于非官方前端外壳补丁，在商业软件服务条款（ToS）上仍属灰色地带。
- 默认开启的底部配额查询（`modules.quota`）会调用客户端内置额度接口。保守用户可在 `user/config.json` 中设置 `"quota": false` 退回纯本地只读模式，或改用不含配额模块的上游原版仓库。
- 本项目与 Google、Anthropic 无关，风险由使用者自行评估承担。

## 致谢与文档

- 致谢原作者 [@Anarcadia](https://github.com/Anarcadia) 及 [`chuanban-antigravity-theme-patch`](https://github.com/Anarcadia/chuanban-antigravity-theme-patch) 社区贡献者。Windows / WSL / Linux 用户请直接使用上游原版仓库。
- 文档导航：[部署与配置指南 (`SKILL.md`)](SKILL.md) · [分支差异记录 (`FORK.md`)](FORK.md) · [更新日志 (`CHANGELOG.md`)](CHANGELOG.md)
- 开源协议：[MIT License](LICENSE)

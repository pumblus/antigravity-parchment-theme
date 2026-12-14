# Antigravity Parchment Theme (macOS)

[![Antigravity](https://img.shields.io/badge/Antigravity-2.40.0%20(2.36.0%2B)-D97757.svg)](https://github.com/pumblus/antigravity-parchment-theme)
[![Platform](https://img.shields.io/badge/platform-macOS-lightgrey.svg)](https://github.com/pumblus/antigravity-parchment-theme)
[![Node](https://img.shields.io/badge/node-%3E%3D22.0.0-339933.svg)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

简体中文 | [English](./README.en.md)

本仓库是基于 [@Anarcadia/chuanban-antigravity-theme-patch](https://github.com/Anarcadia/chuanban-antigravity-theme-patch)（MIT 协议）维护的 macOS 专用个人分支（清单版本 **`6.3.16-eric.2`**，在官方放开 `enable-plugin-themes` 启用 `v7` 前沿用 `6.3.16-eric.x` 版本线），面向 macOS 版 Google Antigravity（已适配 **2.40.0**，兼容 **2.36.0+**），提供暖羊皮纸 / 暖墨黑双色外观、全量中文汉化、原生上下文小窗「性能」分区、**官方独立 MCP App Token 消耗分析**（彻底退出设置弹窗 DOM/CDP 注入，支持 App/CLI 双仓与多日期联合筛选）及扁平右键菜单。

![浅色暖羊皮纸主界面与底部配额悬浮双列卡](assets/preview-light-main.png)

## 主要改动

- **暖羊皮纸 / 暖墨黑双模式**：参考 Anthropic 暖色调，浅色（`#FAF9F5` / `#F0EEE6`）与深色（`#141413` / `#1F1E1C`）随系统或客户端自动切换。完整沿用 Antigravity 2.40.0 原生同心圆角，输入框保留类官方 4px 外托环与微浮起层次，兼容冬季飘雪和霜花彩蛋且不遮挡输入；扁平化侧栏按钮白边与 `.agy-scroll-bottom` / `.agy-scroll-top` 等原生悬浮控件投影，并中和侧栏分组高亮色。支持 `modules.themeColors` 与 `modules.editorialCss` 独立拆层，或设 `"theme": false` 仅保留汉化与增强功能。
- **4,478 条中文汉化与 `[EN | 中文]` 一键切换**：覆盖 Antigravity 2.40.0 主界面、项目设置副标题、三段式内联权限审批卡、本地对话分叉、收件箱延后/唤醒、内置技能说明（支持 `/` 斜杠菜单双行折行）、Swarm 面板及系统右键菜单；隔离分叉横幅用户父标题、PDF 预览（真 O(1) 子树隔离）与社区插件以防误译，确保 `user/i18n.override.json` 最高优先级；可在「设置 → 外观」一键切回英文。
- **原生上下文小窗「性能」分区、外部 CLI 状态与独立 MCP App Token 分析**：点击 Antigravity 2.39.0/2.40.0 原生上下文指示器时，于小窗底部内嵌只读 SQLite「性能」分区（本轮生成速度 `tok/s`、首字耗时与缓存命中率，分叉对话自动过滤克隆父记录，已停用后台 Fiber 配额轮询）；支持 `model-dispatch` 外部 CLI 空闲零占位临时徽标；「Token 消耗分析」迁出设置弹窗与 CDP 注入，由统一插件内的官方独立 MCP App（`mcp/token-analytics/` + `mcp_config.json`，`TA_CACHE_SCHEMA_REV = 8`）承载，完整保留 `All / App / CLI` 范围切换、多日期联合筛选、`step_type=23` 压缩计费、`/btw` 支线去重、冷热磁盘缓存与 Gemini 4（2026-12-01）官方参考费率估算。
- **扁平右键菜单与外部 IDE 桥接**：支持一键复制代码块、在本地 IDE 打开代码文件并跳行、用浏览器打开 `.html` / `.pdf` / `.svg`；按住 `Shift + 右键` 可随时呼出原生菜单。
- **零侵入挂载与双源热更新**：不修改客户端 `.asar` 安装包，通过 Antigravity 原生 Sidecar 随应用自动启停（同步托管 `themes/` 与 `mcp/token-analytics/`）；保留应用内双源热更新（GitHub Releases + 本地源码仓 `--from-local`）并同步更新 MCP App 运行时；个人配置存放于 `~/.gemini/antigravity/theme-patch/user/`，升级不覆盖且约 2.5 秒热重载。

## 更多预览

### 深色暖墨工作台与扁平右键菜单
![深色暖墨工作台与扁平右键菜单](assets/preview-dark-menu.png)

### 设置页 → Token 消耗分析
![设置页 Token 消耗分析](assets/preview-settings-analytics.png)

### 设置页 → 外观 `[EN | 中文]` 切换与应用内热更新
![设置页外观切换与应用内热更新](assets/preview-appearance-controls.png)

## 安装与维护

### 前置要求

- **系统与运行时**：macOS，Google Antigravity `2.36.0+`（已适配 `2.40.0`）。运行安装脚本需 Node.js `>= 22.0.0`；安装后由 Antigravity 原生 Sidecar 托管，直接复用客户端内置 Node `24.x`。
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
    "metrics": true,
    "quota": false,
    "contextMenu": true
  }
}
```

- `"theme": false`：关闭外观与字体覆写，保留官方原生主题，仅启用汉化与其他功能。
- `"i18n": false`：关闭中文汉化，也可在「设置 → 外观」直接切换 `[EN | 中文]`。
- `"metrics": false`：关闭原生上下文小窗底部只读 SQLite「性能」分区（旧 `quota` 后台轮询已默认停用，配额由原生指示器提供）。
- `"contextMenu": false`：停用自定义右键菜单，恢复原生菜单。

完整配置字段及 `custom.css` / `custom.js` / `i18n.override.json` 用法见 [`SKILL.md`](SKILL.md)。

## 合规与边界说明

- 本补丁不修改客户端 `.asar` 安装包与二进制签名，不提供反代或抓包功能，不读取或导出账号凭据。
- 本项目属于非官方前端外壳与本机只读 SQLite 读取（已停用旧版后台 React Fiber 配额主动轮询，配额由 Antigravity 2.39.0 原生指示器承接），但在商业软件服务条款（ToS）上仍属灰色地带。
- 本项目与 Google、Anthropic 无关，风险由使用者自行评估承担；追求零风险可仅使用官方插件市场或 MCP App，随时通过 `node install.mjs uninstall` 完整还原。

## 致谢与文档

- 致谢原作者 [@Anarcadia](https://github.com/Anarcadia) 及 [`chuanban-antigravity-theme-patch`](https://github.com/Anarcadia/chuanban-antigravity-theme-patch) 社区贡献者。Windows / WSL / Linux 用户请直接使用上游原版仓库。
- 文档导航：[部署与配置指南 (`SKILL.md`)](SKILL.md) · [分支差异记录 (`FORK.md`)](FORK.md) · [更新日志 (`CHANGELOG.md`)](CHANGELOG.md)
- 开源协议：[MIT License](LICENSE)

# Antigravity 暖纸主题与增强补丁（macOS）

`antigravity-parchment-theme` · `7.0.0-eric.1`

[![Version](https://img.shields.io/badge/version-7.0.0--eric.1-7A1F1A.svg)](https://github.com/pumblus/antigravity-parchment-theme)
[![Antigravity](https://img.shields.io/badge/Antigravity-2.37.0%2B-D97757.svg)](https://github.com/pumblus/antigravity-parchment-theme)
[![Node](https://img.shields.io/badge/node-%3E%3D22.0.0%20(22.13%2B%20Full)-339933.svg)](https://nodejs.org/)
[![Platform](https://img.shields.io/badge/platform-macOS-lightgrey.svg)](https://github.com/pumblus/antigravity-parchment-theme)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

> **致谢与上游说明**：本项目是基于 **[忒修斯的船板（@Anarcadia）的 `chuanban-antigravity-theme-patch`](https://github.com/Anarcadia/chuanban-antigravity-theme-patch)**（MIT 协议）构建的 **macOS 专用个人分支**，并非上游官方发布。
>
> 项目的核心架构——零构建 `core/` + `user/` 热重载分离设计、Browser 级 CDP 注入与目标发现、只读增量 SQLite 遥测与 Token 统计引擎、Swarm 跨域子帧同步、2,200+ 条母语级中文词典底座以及生命周期 CLI——**全部归功于船板（[@Anarcadia](https://github.com/Anarcadia)）及上游社区贡献者**。
>
> **如果你使用 Windows / WSL / Linux、偏爱上游的莫兰迪色与五段式主题切换器，或希望严格停留在「纯表层视觉 + 只读本地 SQLite」边界，请直接使用上游原版仓库：[`Anarcadia/chuanban-antigravity-theme-patch`](https://github.com/Anarcadia/chuanban-antigravity-theme-patch)。**

> [!WARNING]
> **合规与风险提示**：本项目为个人自用开源分享，属于**非官方 CDP 外壳补丁**（不改 `.asar` 与签名、不含反代/ACP/OAuth 导出，但商业软件 ToS 字面上仍属灰色地带）。此外，本分支默认开启的**底部模型配额（`modules.quota`）**会主动触发客户端内置的额度查询接口，近期社区对额度查询较为敏感；保守用户建议在 `user/config.json` 中设为 `"quota": false` 退回纯本地模式。追求零风险请仅使用官方插件市场 / MCP App，完整边界见文末 [技术边界与免责声明](#技术边界与免责声明)。

面向 **macOS 版 Google Antigravity（`2.36.0+`）** 的轻量暖纸/暖墨视觉重构、中文汉化、右键浮窗与 IDE 桥接、实时指标与底部模型配额增强补丁。供 AI Agent 读取的完整部署与改装规范见 **[`SKILL.md`](SKILL.md)**，与上游的逐版差异及审计记录见 **[`FORK.md`](FORK.md)**。

---

## 界面预览

### 1. 白天暖纸主界面 + 底部模型配额斜杠与悬浮双列卡
![白天暖纸主界面与底部模型配额悬浮双列卡](assets/preview-light-quota.png)

### 2. 黑夜暖墨黑工作台（Slate Dark）
![黑夜暖墨黑工作台与悬浮配额详情卡](assets/preview-dark-workbench.png)

### 3. 设置弹窗 → Token 消耗分析（本机只读 SQLite）
![设置弹窗 Token 消耗分析面板](assets/preview-settings-analytics.png)

---

## 与上游的核心差异

本分支长期按个人审美与 macOS 日常工作流选择性同步上游改进，而非全量镜像：

| 维度 | 上游原版 [`chuanban-antigravity-theme-patch`](https://github.com/Anarcadia/chuanban-antigravity-theme-patch) | 本分支 `antigravity-parchment-theme` |
| :--- | :--- | :--- |
| **平台与托管** | macOS / Windows / WSL2 / Linux + 系统守护进程（LaunchAgent / 计划任务 / systemd） | **仅 macOS + AGY 原生 Plugin Sidecar 托管**（免常驻 LaunchAgent、零外部 Node 依赖、随 AGY 自动启停，保留 `--legacy-launchd` 回退） |
| **视觉体系** | 莫兰迪默认 + 7 槽主题切换 + 系统自动跟随 + 润墨效果 | **类 Anthropic 扁平暖纸 / 暖墨黑**：零 `#FFFFFF`、零 `box-shadow`、零 `:has()`、macOS 同心超椭圆圆角，`#D97757` 仅保留给主 CTA 按钮 |
| **字体排印** | Google Sans Flex / Anthropic / 更纱黑体 | **Anthropic 三族**（`Sans` / `Serif` / `Serif Display` / `Mono` 全字重与真斜体）+ 中文优先 **`PingFang SC`** |
| **应用内更新与升级跟随** | GitHub Releases OTA 热更新 + 启动器脚本 | **极简 `git pull && node install.mjs install` 本地同步**（v7 移除应用内 OTA 抽屉与 `upgrade` 状态机）；配合 Sidecar + 4 重安全守卫的冷启动/AGY 升级后自动 CDP 接力（无需双图标，可经 `modules.cdpAutoRelaunch: false` 关闭） |
| **Token 消耗分析** | 注入至设置弹窗「Token 统计」Tab（CDP 层承载） | **独立官方标准 MCP App**（`mcp/token-analytics/` + `mcp_config.json`，零 CDP DOM 侵入，原生 `global` / `aux_pane` 双入口，完整保留 `/btw` 去重、热/冷 SQLite 缓存与离线 API 估价） |
| **底部模型配额** | 严格停留在纯视觉 + 本地 SQLite，配额由社区外部插件承接 | **内置底部配额显示**（`modules.quota` 可关）：胶囊右侧常驻 Gemini 极简斜杠 `5h X% / 周 Y%`，悬停卡底部追加 Gemini 与 Claude & GPT 双列余量与重置倒计时 |
| **未合入的上游能力** | `--sync-user`、字体自动下载、`v6.1.0` 新肤与 7 槽切换器、外部中文标题脚本检查 | **均未带入**：保留原有 `user/` 字节不覆盖，不改写桌面快捷方式或 `argv.json`，不调用仓库外脚本 |

---

## 主要特性（`7.0.0-eric.1`）

- **统一官方 Plugin 架构（Plugin Themes + MCP App + 轻量 Sidecar 托管）**：
  - 默认将原生主题（`themes/parchment-{light,dark}.json`）、独立 **Token Analytics MCP App**（`mcp/token-analytics/` + `mcp_config.json`）与精简 CDP Sidecar（`sidecars/theme-bridge/`）统一注册至 `~/.gemini/config/plugins/antigravity-parchment-theme/`，通过 `agy plugin validate --strict` 校验，随客户端自动启停、告别常驻 `LaunchAgent`；
  - 正常点击官方图标启动或 AGY 自动更新重启后，若未带本地 CDP 端口且处于安全空闲冷启动窗口（4 重守卫 + 双态冷却），自动接力补齐 `--remote-debugging-port=0` 续接换肤（可随时通过 `modules.cdpAutoRelaunch: false` 关闭）。
- **独立官方标准 MCP App（Token Analytics & Usage，零 CDP DOM 侵入）**：
  - 完整从主窗口 CDP 层剥离约 4,100 行注入代码，改以独立 MCP Server + 自包含 `app.html` 提供多维 Token 统计、`/btw` 支线去重折叠、冷热双层 SQLite 缓存（存至 `${PLUGIN_DATA}`）、离线 API 估价（支持 `user/config.json` `tokenPricing`）与 `model-dispatch` 外部 CLI 状态面板；
  - 暴露 `open_token_analytics` 工具并挂载 Antigravity 原生 `global`（侧栏/全局）与 `aux_pane`（右侧分栏）双入口，无须侵入设置弹窗 DOM。
- **昼夜暖调双模式 + `themeColors`/`editorialCss` 细粒度拆层**：
  - **白天模式**：单一精调 Anthropic 官方标准暖羊皮纸配色（侧栏 `#F0EEE6` / 阅读区 `#FAF9F5` / 选中 `#E3DACC` / 暖墨字 `#141413` / `1px` 石色细边 `#CCCBC8`），零 `#FFFFFF`、零投影，支持 `themeVars` 与 `user/custom.css` 微调。
  - **黑夜模式**：随客户端深色模式切换为暖墨黑反色配色（主背景 `#141413` / 侧栏 `#191917` / 卡片 `#1F1E1C` / 细边 `#3D3D3A` / 文字 `#FAF9F5`）。
  - **混合与纯原生主题模式**：新增 `modules.themeColors`（色阶 + 幕布同步）与 `modules.editorialCss`（Anthropic 字体栈 + 扁平几何 + 同心超椭圆圆角 + Clay 发送按钮）独立开关；设置 `"themeColors": false, "editorialCss": true` 即可与官方原生 Plugin Themes 叠用排印层；设置 `"theme": false`（或两者均 `false`）彻底关闭视觉与字体覆盖，所有注入模块全关时自动激活 **Zero-CDP Idle Gate**。
- **6 表生命周期惰性样式拆分、Blink CSS 优化器与性能护盾**：拆分 `#ag-font-faces`、`#ag-custom-fonts`、`#ag-custom-fonts-dark`（浅色态或 `themeColors: false` 零开销）、`#ag-ui-widgets`、`#ag-ui-widgets-settings`（仅设置弹窗期启用）、`#ag-ui-widgets-ctxmenu`（仅右键菜单期启用）；内置 Blink 哈希桶 `:is()` 特异度等价展开与 `modules.perfShield` 渲染护盾。
- **2,474 条静态汉化 + 原生菜单汉化 + 社区插件隔离盾 + 外观 `[EN | 中文]` 切换**：完整覆盖 Antigravity `2.37.0`（含 `17` 条新动态规则、术语统一与 Swarm 词表去重）、Electron 原生右键菜单 `REV=3`、Swarm 子帧与 `[data-ag-plugin-ui]` / `[data-ag-no-i18n]` 插件隔离盾。
- **仿 Claude 扁平右键浮窗卡片与 macOS 外部 IDE / Amark v2 桥接（`modules.contextMenu` 可关）**：支持一键复制代码块、图片操作、文件胶囊跳行打开 `/Applications` 主流 IDE、可选 Amark 联动与本地 `.html/.pdf/.svg` 浏览器直开（`Shift + 右键` 随时透传原生菜单）。
- **底部圆环指标胶囊 + 实时模型配额 + 外部 CLI 状态只读联动**：零回流圆环胶囊展示 `tok/s`、`TTFT`、上下文水位、子 Agent 汇总、Gemini / Claude & GPT 实时配额（`<= 20%` 琥珀预警对齐 2.37.0 `View Usage`），并零耦合只读展示 `model-dispatch` 外部 Codex / Claude Code CLI 运行状态（`modules.externalCliStatus`，空闲零占位）。
- **内核与个人配置物理分离**：`core/` 只读升级，`user/` 永久保留且约 `2.5s` 热重载；支持 `--safe-mode`、`relaunch`、`rollback` 与 `uninstall`。

---

## 快速安装与升级

### 前置要求

1. **系统与运行时**：macOS；运行 `install.mjs` CLI 需 **Node.js `>= 22.0.0`**（安装后 Sidecar 托管直接复用 Antigravity 内置 Node `24.x` + `node:sqlite`，运行期零外部 Node 依赖）。
2. **字体准备**：本仓库不打包闭源商业字体文件。如本机尚未安装 `Anthropic Sans` / `Anthropic Serif` / `Anthropic Mono`，请自行安装至 `~/Library/Fonts/`（或使用 `node install.mjs install-fonts --from <字体目录>`）；未安装时界面会自动回退至 macOS 原生 `PingFang SC` 与系统字体族。
3. **Antigravity 2.33.0+ 本地调试端口**：默认安装启用 Sidecar 托管与冷启动安全 CDP 自动接力（`modules.cdpAutoRelaunch: true`），常规点击官方图标启动或更新重启后自动补齐 `--remote-debugging-port=0`；如偏好手动控制，可在 `user/config.json` 设为 `"cdpAutoRelaunch": false` 后按需执行 `node install.mjs relaunch`。

### 交给 AI Agent 安装或升级

复制以下提示发给你的 AI Agent（Antigravity / Claude Code / Codex 等）：

> 请帮我克隆或拉取 `https://github.com/pumblus/antigravity-parchment-theme.git`，完整阅读仓库内的 `SKILL.md`。先运行 `node install.mjs doctor` 检查环境；取得我的本次安装权限确认后，执行 `node install.mjs install`（默认注册 AGY 原生 Sidecar 托管并保留我现有的 `~/.gemini/antigravity/theme-patch/user/` 配置），完成后运行 `node install.mjs verify` 验收。

### 常用维护命令

```bash
# 查看核心完整性、托管模式（Sidecar / MCP App / Themes / LaunchAgent）、源码同步与 CDP 诊断
node install.mjs doctor

# 本地源码仓库拉取更新后重新部署（保留 user/）
git pull && node install.mjs install

# 手动以 --remote-debugging-port=0 温和接力重启 Antigravity
node install.mjs relaunch

# 安全模式验证（临时跳过 user/ 层定位自定义配置冲突）
node install.mjs verify --safe-mode

# 回滚到上一份有效 core 备份（兼容历史 chuanban 备份）
node install.mjs rollback

# 彻底卸载（移除 Sidecar 插件与旧 LaunchAgent，无损卸除样式并保留 user/ 目录）
node install.mjs uninstall
```

> **从旧版 LaunchAgent 或上游平滑切换说明**：本分支与上游共享安装目录 `~/.gemini/antigravity/theme-patch/`，两者**不可同时安装**；直接运行 `node install.mjs install` 会自动备份旧 `core/`、保留原有 `user/`、注册 AGY 原生 Sidecar 并退场旧 `com.antigravity.theme` LaunchAgent（如需沿用传统 LaunchAgent 可传 `--legacy-launchd`），随时可通过 `rollback` 退回。

---

## 常用配置与开关（`user/config.json`）

所有个人定制仅修改 `~/.gemini/antigravity/theme-patch/user/`，保存后约 2.5 秒自动热重载，升级不覆盖：

```json
{
  "enabled": true,
  "channel": "auto",
  "preset": "high-contrast",
  "metricsMode": "compact",
  "modules": {
    "theme": true,
    "themeColors": true,
    "editorialCss": true,
    "i18n": true,
    "metrics": true,
    "quota": true,
    "externalCliStatus": true,
    "contextMenu": true,
    "composerWaxSeal": true,
    "perfShield": true,
    "perfShieldContain": false,
    "cdpAutoRelaunch": true,
    "deadlockHealer": true,
    "zoomShortcuts": true,
    "cdpEventDiscovery": true,
    "customCss": true,
    "customJs": true
  },
  "themeVars": {
    "--ag-chat-font-size": "16px"
  }
}
```

- **原生主题 + Anthropic 排印混合模式**：将 `"modules": { "themeColors": false, "editorialCss": true }` 写入 `user/config.json`，色阶交由官方原生主题（含本插件预置的 `Anthropic Parchment` / `Anthropic Slate`），同时保留 Anthropic 字体栈与扁平无阴影几何；设 `"theme": false` 则彻底关闭全部视觉与字体覆盖。
- **关闭底部模型配额显示**：将 `"modules": { "quota": false }` 写入 `user/config.json` 即可在 2.5 秒内无损移除。
- **切换旧版长条指标胶囊**：将 `"metricsMode": "full"` 即可从圆环切回完整速率文字。
- **自定义样式 / 词条 / 脚本**：分别编辑 `user/custom.css`、`user/i18n.override.json`、`user/custom.js`（详见 [`SKILL.md`](SKILL.md)）。

---

## 技术边界与免责声明

- **严格红线**：本补丁绝不提供反代或 ACP 代理调用、绝不自动发送消息或操控对话流、不绕过模型配额或权限限制、不拦截或篡改网络请求、不读取或导出 OAuth 凭据、不修改客户端 `.asar` 安装包或二进制签名（Sidecar 托管与冷启动接力均不触碰官方本体文件）。
- **风险分级与数据来源透明说明**：
  - **纯本地外壳层（主题、字体、汉化、右键浮窗、SQLite 实时指标与 Token 统计、Sidecar 托管与冷启动接力）**：仅做前端 DOM/CSS 渲染与**本机只读 SQLite**（`~/.gemini/antigravity/conversations/*.db`）查询，不修改官方程序、不发起额外后端业务请求。技术上无害，但官方对 CDP 外壳类工具历来未作明确背书，在服务条款（ToS）字面上仍属灰色地带。
  - **主动额度查询层（`modules.quota`，默认开启，可随时关闭）**：通过**只读遍历前端 React Fiber** 调用客户端自身已有的 `retrieveUserQuotaSummary()` 接口（事件驱动 + 全局 20 秒硬节流 + 2 分钟兜底轮询，后台标签页自动静默，Swarm 子帧禁用）。官方明确不支持第三方主动查询额度，且近期社区围绕额度查询较为敏感；如希望严格停留在纯本地边界，请在 `user/config.json` 中设置 `"modules": { "quota": false }`（约 2.5 秒无损移除），或改用不含配额模块的上游主线。若 Antigravity 大版本调整前端内部组件结构，该模块也可能阶段性失效，届时不影响主题与指标主体。
- **合规免责**：本项目为个人日常自用工具的开源分享，与 Google 及 Anthropic 均无任何关联、背书或合作关系。本项目按「现状（AS IS）」提供，不对账号安全、服务可用性或官方政策变动做任何明示或默示担保；因使用本补丁（尤其是开启主动额度查询功能）产生的任何账号合规或风控风险，均由使用者自行评估并承担全部责任。如追求零风险，建议仅使用官方插件市场或 MCP App，并可随时通过 `node install.mjs uninstall` 完整还原。

---

## 致谢与开源协议

- 特别致谢 **[忒修斯的船板（@Anarcadia）](https://github.com/Anarcadia)** 创作并持续打磨 [`chuanban-antigravity-theme-patch`](https://github.com/Anarcadia/chuanban-antigravity-theme-patch)，为社区奠定了极高质量的零依赖热重载架构、SQLite 增量遥测引擎与母语级汉化词典。
- 感谢上游社区所有参与定位与共建的贡献者（包括但不限于 [@honlam996](https://github.com/honlam996)、[@webber181](https://github.com/webber181) 等）。
- 本项目沿用 **[MIT License](LICENSE)**，完整保留原作者版权声明。详细同步边界、验证范围与版本演进见 **[`FORK.md`](FORK.md)** 与 **[`CHANGELOG.md`](CHANGELOG.md)**。

---
name: antigravity-parchment-theme
description: Antigravity 暖纸主题与增强补丁（macOS 专版 7.0.0-eric.1，基于 Anarcadia/chuanban-antigravity-theme-patch）。适配 Antigravity 2.37.0+，采用「统一官方 Plugin（原生 Plugin Themes + 独立 Token Analytics MCP App + 精简 CDP Sidecar）」模块化低熵架构（较 v6.1.7 净删 6,553 行 CDP 核代码）：移除主窗口 Token 统计注入与应用内 OTA 状态机，将 Token 消耗分析迁移至零 node_modules 的标准 MCP App（mcp/token-analytics/ + mcp_config.json，原生 global/aux_pane 入口）；拆分 modules.themeColors 与 modules.editorialCss（向后兼容 modules.theme=false 与 Zero-CDP Idle Gate）；保留类 Anthropic 暖羊皮纸/暖墨黑零投影昼夜主题、Anthropic 三族字体 + PingFang SC、2,474 条静态汉化与社区插件隔离盾、仿 Claude 扁平右键浮窗与 IDE/Amark v2 桥接、底部零回流圆环指标胶囊、实时模型配额（≤20% 琥珀预警对齐 2.37.0 View Usage）及 model-dispatch 外部 CLI 状态只读联动。当用户提到安装、升级、定制或排查 antigravity-parchment-theme / 暖纸主题补丁时触发。
---

> **上游致谢与分支定位**：本仓库（`antigravity-parchment-theme`）是基于 **[忒修斯的船板（@Anarcadia）的 `chuanban-antigravity-theme-patch`](https://github.com/Anarcadia/chuanban-antigravity-theme-patch)**（MIT 协议）维护的 **macOS 专用个人融合分支（`7.0.0-eric.1`）**。移除了 Windows/WSL/Linux 代码、`v6.1.0` 莫兰迪皮肤与 7 槽切换器、`--sync-user`、字体自动下载镜像、`coldBootHealer`、外部中文标题脚本，并于 `7.0.0-eric.1` 彻底移除应用内 OTA 抽屉与主窗口 Token 统计 DOM 注入，升级为 **统一官方 Plugin 架构（Plugin Themes + 独立 Token Analytics MCP App + 轻量 CDP Sidecar）**、**`themeColors`/`editorialCss` 细粒度拆层**、**4 重安全守卫 + 双态冷却的冷启动自动 CDP 接力（含 Zero-CDP Idle Gate）** 与 `2,474` 条汉化基线。完整差异与验证边界见 [FORK.md](FORK.md)。

> **2.33.0+ 启动与冷启动接力边界**：本分支绝不改写 `argv.json`、快捷方式或客户端 `.asar`。默认通过 AGY 原生 Sidecar 在安全空闲冷启动窗口（无持续活跃 `-wal` 增长、`≤30s` / 升级重启 `≤45s`、按通道隔离的双态冷却锁：已确认 CDP `8s`+`3s` 稳定期 / 未确认 `60s` + 5 分钟 3 次熔断）自动执行脱离式 `relaunch-handoff`（最长温和等待 `12s` 不强杀）补齐 `--remote-debugging-port=0`；用户可随时通过 `user/config.json` 的 `modules.cdpAutoRelaunch: false` 关闭自动接力并改用手动 `node install.mjs relaunch`。

> **合规与风险知情提示**：本项目为个人自用开源分享，与 Google / Anthropic 无关，按「现状（AS IS）」提供。主体属于非官方 CDP 外壳与本机只读 SQLite 读取（不含反代、ACP 调用、OAuth 导出或 `.asar` 修改），但 ToS 字面仍属灰色地带；其中默认开启的 `modules.quota` 会主动触发客户端内置额度查询接口（近期较为敏感），保守用户可在 `user/config.json` 中设 `"quota": false` 退回纯本地模式。账号合规风险由用户自行评估承担。

# Antigravity 暖纸主题与增强补丁（macOS · `7.0.0-eric.1`）

> **致执行端 AI Agent 的核心原则**：
> 1. **直接部署预封装核心，不要重写**：样式、词典、DOM 引擎与守护进程都在只读的 `core/` 目录，Token 统计运行于独立 `mcp/token-analytics/` MCP App，直接运行 `node install.mjs install` 完成部署；
> 2. **个性化改动仅限 `user/` 目录**：`user/` 目录在升级时默认原样保留不覆盖，修改保存后守护进程每 `2.5s` 自动热重载；
> 3. **严守平台与隔离边界**：仅支持 macOS（全局安装默认注册统一 AGY Plugin 含 Sidecar / Themes / MCP App 并退场旧 LaunchAgent，可传 `--legacy-launchd` 回退）；任何 `--target-dir` 沙箱演练不得触发宿主服务或客户端操作。

---

## 一、项目入口与字体前提

- **本分支仓库**：<https://github.com/pumblus/antigravity-parchment-theme>
- **上游原版仓库（致谢）**：<https://github.com/Anarcadia/chuanban-antigravity-theme-patch>
- **字体说明**：本仓库不打包闭源商业字体。若本机未安装 `Anthropic Sans` / `Anthropic Serif` / `Anthropic Mono`，请引导用户自行安装至 `~/Library/Fonts/`（或运行 `node install.mjs install-fonts --from <字体目录>`）；未安装时将自动回退至 `PingFang SC` 与系统字体族。

---

## 二、Node.js 分级兼容策略

守护进程（`core/daemon.mjs`）按运行时版本自动分级：

| 运行时版本 | 昼夜主题 / 字体 / 2,474 条汉化 / 右键浮窗 / 底部配额 | 死锁自愈 / 中文输入法缩放兜底 | SQLite 实时指标胶囊 & 冷热分层 Token 统计 (`node:sqlite`) |
| :--- | :---: | :---: | :---: |
| **Node.js `>= 22.13.0`**（推荐） | ✅ 启用 | ✅ 启用 | ✅ 自动启用 |
| **Node.js `22.0.0 ~ 22.12.x`** | ✅ 启用 | ✅ 启用 | ⚠️ 自动降级关闭 |
| **Node.js `< 22.0.0`** | ❌ `install.mjs` 拦截提示 | — | — |

---

## 三、目录结构：`core/` 只读核心 + `user/` 改装层

安装后部署于 macOS 路径 `~/.gemini/antigravity/theme-patch/`（与上游共享目录以防双守护冲突，不可同时安装）：

```text
antigravity-parchment-theme/
├── install.mjs                 # macOS 生命周期 CLI（install / relaunch / install-fonts / doctor / verify / rollback / uninstall / build-manifest / pack）
├── SKILL.md                    # 面向 AI Agent 的部署与二次改装规范（本文件）
├── README.md                   # 项目介绍、差异对比与快速上手
├── FORK.md                     # 与上游的逐版差异、视觉规范与验证记录
├── CHANGELOG.md                # 变更日志（含上游历史记录）
├── LICENSE                     # MIT License（保留原作者与本分支版权声明）
├── themes/                     # 官方原生 Plugin Themes（parchment-light.json / parchment-dark.json）
├── mcp/token-analytics/        # 独立官方标准 Token Analytics MCP App（server.mjs / engine.mjs / app.html，零 node_modules）
├── core/                       # 【只读核心】随版本升级整体替换，Agent 不得直接修改
│   ├── manifest.json           # 版本号（7.0.0-eric.1）、仓库元信息与 core/* SHA-256 清单
│   ├── daemon.mjs              # Node CDP 守护进程（Sidecar 托管、4 重守卫冷启动自动接力、Blink CSS 优化器与 themeColors/editorialCss 裁剪、Browser 级 CDP 事件发现、原生右键菜单 IPC 钩子、macOS 外部 IDE / Amark v2 桥接、只读增量 SQLite 实时指标与外部 CLI 监听、2.5s 热重载）
│   ├── runtime.js              # 浏览器注入引擎（6 表惰性样式拆分、themeColors/editorialCss 拆层、perfShield 护盾、外观 [EN | 中文] 切换、2,474 条词典 + 社区插件隔离盾、仿 Claude 右键浮窗、零回流底部圆环胶囊、React Fiber 配额显示）
│   ├── theme.css               # 类 Anthropic 暖纸/暖墨无投影扁平样式表（零 #FFFFFF、零 box-shadow、零 :has()，含独立 light/dark 色阶边界标记与 perfShield 护盾）
│   └── i18n.json               # 2,474 条零大小写/弯直引号冲突基准词典（Object.create(null)）
└── user/                       # 【用户改装层】升级时原样保留不覆盖，守护进程每 2.5s 热重载
    ├── config.json             # 开关配置（enabled / channel / preset / metricsMode / contextLimit / contextLimitOverride / tokenPricing / modules / themeVars）
    ├── custom.css              # 自定义追加 CSS（独立挂载于 #antigravity-user-custom-style）
    ├── i18n.override.json      # 自定义词条覆盖或新增（扁平键值对或 "exact": { ... }）
    └── custom.js               # 前端自定义 JS 钩子（支持 ctx.onCleanup(fn)）
```

---

## 四、AI Agent 标准部署流程

当用户要求安装或更新本补丁时，按顺序执行以下 3 步：

### Step 1：环境、字体与源码同步检查
```bash
node install.mjs doctor
```
- 检查 `node.tier`、`fonts.anthropicInstalled`、`antigravity.cdpStatus` 与 `coreIntegrity.sourceSync`。
- 若缺少字体，提示用户自行安装至 `~/Library/Fonts/` 或运行 `node install.mjs install-fonts --from <目录>`。

### Step 2：取得本次安装权限与风险知情确认后执行安装

执行安装前，向用户简明告知两项合规边界并取得确认：**（1）本补丁为非官方 CDP 外壳（不改 `.asar`、不含反代/ACP，但 ToS 字面属灰区），账号风险需自行评估；（2）默认开启的 `modules.quota` 会主动触发客户端内置额度查询接口（近期较敏感），如偏好保守模式可在安装后将 `user/config.json` 的 `modules.quota` 设为 `false`。**

```bash
# 默认安装（channel="auto"，单守护进程同时监听 Stable 与 Insiders）
node install.mjs install

# 仅监听单一通道
node install.mjs install --channel stable
```
`install.mjs install` 会依次完成：
1. 校验 `core/manifest.json` 的 4 个核心文件 SHA-256 完整性；
2. 当 `core/` 有变化时，先校验旧快照（兼容 `antigravity-parchment-theme` 与旧 `chuanban-antigravity-theme-patch` 备份）再更新 `core.prev/`；
3. 更新 `core/`、`themes/` 与 `mcp/token-analytics/`，**原样保留既有 `user/` 文件字节**（保留自定义 `selectors` 与 `allowedOrigins`），并记录 `.cache/source-repo.json` 供 `doctor` 诊断源码同步状态；
4. 注册统一 **AGY 原生 Plugin**（`~/.gemini/config/plugins/antigravity-parchment-theme/`，含 `themes/`、`mcp_config.json` + `mcp/token-analytics/` 与 `sidecars/theme-bridge/`，自动退场旧版 LaunchAgent；如需旧版常驻服务可传 `--legacy-launchd`），并保留 `~/.gemini/antigravity/scripts/antigravity-font-daemon.mjs` 兼容包装脚本；
5. 执行一次 `--once` 即时同步注入。

### Step 3：CDP 实机注入验收
```bash
node install.mjs verify
```
确认输出 `"ok": true`、`"version": "20261202-v7.0.0-eric.1-..."`、`"bodyReady": true`、`"hasStyle": true`、`"uiLang"` 与 `"pillMounted": true`。仍需人工或实机抽查明暗切换、字体命中、底部配额、右键浮窗与独立 Token Analytics MCP App 面板，不可仅凭标志位宣称全部体验无误。

---

## 五、隔离与安全边界

- 本分支不支持 `--sync-user`，不以覆盖方式改写已有 `user/` 文件。
- 显式 `--target-dir` 为隔离演练模式：不修改宿主 `argv`、包装脚本或系统服务，且禁止搭配 `--register-service`。
- 已移除历史上游 `coldBootHealer` 与 `Page.reload(ignoreCache)` 路径，绝不未经确认自动刷新窗口。
- **底部模型配额模块（`modules.quota`，近期敏感）**：默认启用（Swarm 子帧强制关闭），通过只读遍历前端 React Fiber 调用宿主已有 `retrieveUserQuotaSummary()`，不接触凭据、不拦截网络请求；采用事件驱动 + `20s` 全局节流 + `120s` 兜底轮询 + `document.hidden` 休眠。鉴于官方不支持第三方主动查询额度且近期风控敏感，保守用户应在 `user/config.json` 中设置 `"modules": { "quota": false }` 以退回纯本地视觉与只读 SQLite 边界。
- **合规免责**：本项目绝不含反代、ACP 调用、OAuth 导出或客户端二进制/安装包修改，与 Google 及 Anthropic 均无关联，按「现状（AS IS）」提供，不对账号安全或政策变动做担保；追求零风险请仅使用官方插件市场或 MCP App，随时可通过 `node install.mjs uninstall` 完整还原。

---

## 六、个性化改装与排障

**修改原则**：所有个性化配置仅在 `~/.gemini/antigravity/theme-patch/user/` 下修改，保存后约 2.5 秒热生效，**无需重启守护进程或 Antigravity**。

### 1. 修改配色预设、指标样式、字号变量或模块开关（`user/config.json`）

上下文水位优先级为正数 `contextLimitOverride` > 当前会话元数据窗口 > `contextLimit`（默认 `256000`）。

```json
{
  "enabled": true,
  "channel": "auto",
  "preset": "high-contrast",
  "metricsMode": "compact",
  "contextLimit": 256000,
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
- **主题拆层开关（`modules.themeColors` / `modules.editorialCss` / `modules.theme`）**：`themeColors`（默认 `true`）控制 PART II/III 昼夜色阶与幕布底色同步，`editorialCss`（默认 `true`）控制 Anthropic 三族字体栈、扁平几何、同心圆角与 Clay 发送按钮；`theme: false` 等价同时关闭两者。搭配官方原生 Plugin Themes 时可设 `"themeColors": false, "editorialCss": true`。
- **`metricsMode`**：`"compact"`（默认 SVG 圆环 + 4 行条形详情卡）或 `"full"`（完整内联速度文字）。
- **`modules`**：支持单独关闭任意子模块（如 `"themeColors": false`、`"quota": false`、`"i18n": false`）；顶层 `"enabled": false` 将在 2.5 秒内完整撤除注入样式并还原英文界面。
- **`themeVars`**：注入至 `#ag-user-theme-vars`（`--ag-dark-*` 作用于黑夜模式，`--ag-*` 作用于 `:root, body`，普通色彩变量仅作用于白天模式）。

### 2. 追加 CSS / 覆盖汉化 / 编写自定义 JS
- **`user/custom.css`**：标准 CSS，挂载于 `#antigravity-user-custom-style`；针对单模式请加 `body:not(.dark)` 或 `body.dark` 前缀。
- **`user/i18n.override.json`**：扁平键值对 `"英文原词": "自定义中文"`（或 `"exact": { ... }`），实时生效且可热还原。
- **`user/custom.js`**：在 `try/catch` 中执行（仅隔离异常，非安全沙箱），接收 `ctx`（`version` / `preset` / `config` / `modules` / `themeVars` / `dict` / `metrics` / `syncPreset()` / `ensureMetricsPill(true)` / `onCleanup(fn)`）。

### 3. 升级、排障、回滚与卸载
```bash
# 拉取最新仓库后重新部署（原样保留 user/）
git pull && node install.mjs install

# 手动温和接力重启 Antigravity 并开启本地调试端口
node install.mjs relaunch

# 安全模式：绕过 user/ 层，仅注入 core/ 定位配置冲突
node install.mjs verify --safe-mode

# 完整性、托管模式（Sidecar / MCP App / Themes）、源码同步、字体与 CDP 状态诊断
node install.mjs doctor

# 回滚到上一次有效 core 备份并重新注入
node install.mjs rollback

# 彻底卸载（移除 Sidecar/MCP App 插件与旧 LaunchAgent 并无损还原当前窗口样式与英文界面，保留 user/）
node install.mjs uninstall
```

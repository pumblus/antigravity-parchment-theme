---
name: antigravity-parchment-theme
description: Antigravity 暖纸主题与增强补丁（macOS 专版，基于 Anarcadia/chuanban-antigravity-theme-patch）。适配 Antigravity 2.40.0（兼容 2.36.0+），默认采用 AGY 原生 Plugin Sidecar 托管（免常驻 LaunchAgent、同步 staging 官方 Plugin Themes Day-0 资产 themes/parchment-{light,dark}.json 与独立官方 Token Analytics MCP App `mcp/token-analytics/` + `mcp_config.json`）、双态冷却安全 CDP 自动接力（含 Zero-CDP Idle Gate）与应用内双源一键热更新（GitHub Releases + 本地源码仓热同步）；提供类 Anthropic 暖羊皮纸/暖墨黑昼夜主题（支持 modules.themeColors 与 modules.editorialCss 拆层、采用 AGY 2.40.0 原生圆角、输入框 4px 暖纸外托环柔和微浮起并兼容冬季飘雪、零投影扁平控件与零 :has() 斜杠菜单双行换行、6 表惰性样式拆分、Blink 优化器与 perfShield）、Anthropic 三族字体 + PingFang SC、2.40.0 全量静态与动态汉化（4,478 词条、三段式权限卡、真 O(1) PDF 隔离与 doctor i18n 状态诊断）、仿 Claude 扁平右键浮窗（Shift+右键无损让位）与 IDE/Amark v3 桥接、AGY 原生上下文小窗「性能」分区、model-dispatch 外部 CLI 临时状态徽标。当用户提到安装、升级、热更新、定制或排查 antigravity-parchment-theme / 暖纸主题补丁时触发。
---

> **上游致谢与分支定位**：本仓库（`antigravity-parchment-theme`）是基于 **[忒修斯的船板（@Anarcadia）的 `chuanban-antigravity-theme-patch`](https://github.com/Anarcadia/chuanban-antigravity-theme-patch)**（MIT 协议）维护的 **macOS 专用个人分支（当前适配 Antigravity 2.40.0，核心清单版本 `6.3.16-eric.2`）**。移除了 Windows/WSL/Linux 代码、`v6.1.0..v6.3.x` 莫兰迪皮肤/壁纸与 7–8 槽切换器、侧栏配额卡与 `agy usage` 轮询、`--sync-user`、字体自动下载镜像、`coldBootHealer` 与外部中文标题脚本；在此基础上提供 **AGY 原生 Plugin Sidecar 托管 + Plugin Themes Day-0 + 独立官方 MCP App (`ta`) 托管**、**`modules.themeColors` / `modules.editorialCss` 主题拆层**、**应用内双源一键热更新（GitHub Releases + 本地源码仓，含 MCP App 同步）**、**4 重安全守卫 + 双态冷却的冷启动自动 CDP 接力**、**保留 AGY 2.40.0 官方圆角与 4px 外托环微浮起输入框（完整兼容冬季飘雪彩蛋）**、**真 O(1) PDF 预览子树隔离**、**Token 统计 `TA_CACHE_SCHEMA_REV = 8`（`All / App / CLI` 多源范围、`step_type=23` 压缩计费与多日期联合筛选）** 及 **`4,478` 条零冲突汉化基线**。完整差异与验证边界见 [FORK.md](FORK.md)。

> **2.33.0+ 启动与冷启动接力边界**：本分支绝不改写 `argv.json`、快捷方式或客户端 `.asar`。默认通过 AGY 原生 Sidecar 在安全空闲冷启动窗口（无持续活跃 `-wal` 增长、`≤30s` / 升级重启 `≤45s`、按通道隔离的双态冷却锁：已确认 CDP `8s`+`3s` 稳定期 / 未确认 `60s` + 5 分钟 3 次熔断）自动执行脱离式 `relaunch-handoff`（最长温和等待 `12s` 不强杀）补齐 `--remote-debugging-port=0`；用户可随时通过 `user/config.json` 的 `modules.cdpAutoRelaunch: false` 关闭自动接力并改用手动 `node install.mjs relaunch`。

> **合规与风险知情提示**：本项目为个人自用开源分享，与 Google / Anthropic 无关，按「现状（AS IS）」提供。主体属于非官方 CDP 外壳与本机只读 SQLite 读取（不含反代、ACP 调用、OAuth 导出或 `.asar` 修改，且已停用旧版后台 React Fiber 配额主动轮询，配额由 AGY 2.39.0 原生上下文与配额指示器提供），但 ToS 字面仍属灰色地带；账号合规风险由用户自行评估承担。

# Antigravity 暖纸主题与增强补丁（macOS · 适配 Antigravity 2.40.0）

> **致执行端 AI Agent 的核心原则**：
> 1. **直接部署预封装核心，不要重写**：样式、词典、DOM 引擎与守护进程都在只读的 `core/` 目录，直接运行 `node install.mjs install` 完成部署（或在 AGY 设置 → 外观卡片内一键热更新）；
> 2. **个性化改动仅限 `user/` 目录**：`user/` 目录在升级时默认原样保留不覆盖，修改保存后守护进程每 `2.5s` 自动热重载；
> 3. **严守平台与隔离边界**：仅支持 macOS（全局安装默认注册 AGY 原生 Plugin Sidecar 并退场旧 LaunchAgent，可传 `--legacy-launchd` 回退）；任何 `--target-dir` 沙箱演练不得触发宿主服务或客户端操作。

---

## 一、项目入口与字体前提

- **本分支仓库**：<https://github.com/pumblus/antigravity-parchment-theme>
- **上游原版仓库（致谢）**：<https://github.com/Anarcadia/chuanban-antigravity-theme-patch>
- **字体说明**：本仓库不打包闭源商业字体。若本机未安装 `Anthropic Sans` / `Anthropic Serif` / `Anthropic Mono`，请引导用户自行安装至 `~/Library/Fonts/`（或运行 `node install.mjs install-fonts --from <字体目录>`）；未安装时将自动回退至 `PingFang SC` 与系统字体族。

---

## 二、Node.js 分级兼容策略

守护进程（`core/daemon.mjs`）按运行时版本自动分级：

| 运行时版本 | 昼夜主题 / 字体 / 2.39.0 汉化 / 右键浮窗 / 外部 CLI 临时徽标 | 死锁自愈 / 中文输入法缩放兜底 | 原生上下文小窗「性能」分区 & 冷热分层 Token 统计 (`node:sqlite`) |
| :--- | :---: | :---: | :---: |
| **Node.js `>= 22.13.0`**（推荐） | ✅ 启用 | ✅ 启用 | ✅ 自动启用 |
| **Node.js `22.0.0 ~ 22.12.x`** | ✅ 启用 | ✅ 启用 | ⚠️ 自动降级关闭 |
| **Node.js `< 22.0.0`** | ❌ `install.mjs` 拦截提示 | — | — |

---

## 三、目录结构：`core/` 只读核心 + `user/` 改装层

安装后部署于 macOS 路径 `~/.gemini/antigravity/theme-patch/`（与上游共享目录以防双守护冲突，不可同时安装）：

```text
antigravity-parchment-theme/
├── install.mjs                 # macOS 生命周期 CLI（install / upgrade / relaunch / install-fonts / doctor / verify / rollback / uninstall / build-manifest / pack）
├── SKILL.md                    # 面向 AI Agent 的部署与二次改装规范（本文件）
├── README.md                   # 项目介绍、差异对比与快速上手
├── FORK.md                     # 与上游的逐版差异、视觉规范与验证记录
├── CHANGELOG.md                # 变更日志（含上游历史记录）
├── LICENSE                     # MIT License（保留原作者与本分支版权声明）
├── core/                       # 【只读核心】随版本升级整体替换，Agent 不得直接修改
│   ├── manifest.json           # 版本号、仓库元信息与 core/* SHA-256 清单
│   ├── daemon.mjs              # Node CDP 守护进程（Sidecar 托管、双源更新检查与触发（含 mcp/token-analytics 同步）、双态冷却冷启动自动接力、Blink CSS 优化器、Browser 级 CDP 事件发现、原生右键菜单 IPC 钩子、macOS 外部 IDE 白名单桥接、Amark v3 主题桥接、外部 CLI 状态只读联动、分叉过滤只读增量 SQLite 指标与 2.5s 热重载）
│   ├── runtime.js              # 浏览器注入引擎（6 表惰性样式拆分、perfShield 护盾、零 :has() 斜杠菜单双行换行、外观更新行与抽屉、modules.theme 开关、外观 [EN | 中文] 切换、2.40.0 全量词典 + 分叉标题/PDF/社区插件隔离盾、仿 Claude 右键浮窗、原生上下文小窗「性能」分区注入与外部 CLI 临时状态徽标）
│   ├── theme.css               # 类 Anthropic 暖纸/暖墨样式表（零 #FFFFFF、零 :has()、交回 AGY 2.40.0 原生圆角、输入框 4px 暖纸外托环微浮起并兼容冬季飘雪与 80% 上下文预警色、侧栏去白边与高亮中和、2.39.0/2.40.0 零投影扁平控件与斜杠折行样式）
│   └── i18n.json               # 4,478 条零大小写/弯直引号冲突基准词典（Object.create(null)）
├── mcp/
│   └── token-analytics/        # 独立官方 Token Analytics MCP App（REV=8 引擎、stdio MCP server、零依赖打包 app.html，由插件 mcp_config.json 启动）
├── themes/                     # 官方 Plugin Themes Day-0 预置资产（parchment-light.json / parchment-dark.json）
├── scripts/
│   ├── build-mcp-app.mjs       # MCP App 单文件 esbuild 打包与 --check 校验脚本
│   └── build-themes.mjs        # 零依赖原生主题资产生成器（支持 --check 漂移校验）
└── user/                       # 【用户改装层】升级时原样保留不覆盖，守护进程每 2.5s 热重载
    ├── config.json             # 开关配置（enabled / channel / preset / metricsMode / contextLimit / contextLimitOverride / updateSourceDir / tokenPricing / modules / themeVars）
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
- 检查 `node.tier`、`fonts.anthropicInstalled`、`antigravity.cdpStatus`、`i18n.status` 与 `coreIntegrity.sourceSync`。
- 若缺少字体，提示用户自行安装至 `~/Library/Fonts/` 或运行 `node install.mjs install-fonts --from <目录>`。

### Step 2：取得本次安装权限与风险知情确认后执行安装

执行安装前，向用户简明告知合规边界并取得确认：**本补丁为非官方 CDP 外壳与本机只读 SQLite 读取（不改 `.asar`、不含反代/ACP、已停用后台 Fiber 配额主动轮询，但 ToS 字面仍属灰区），账号风险需自行评估。**

```bash
# 默认安装（channel="auto"，单守护进程同时监听 Stable 与 Insiders）
node install.mjs install

# 仅监听单一通道
node install.mjs install --channel stable
```
`install.mjs install` 会依次完成：
1. 校验 `core/manifest.json` 的 4 个核心文件 SHA-256 完整性；
2. 当 `core/` 有变化时，先校验旧快照（兼容 `antigravity-parchment-theme` 与旧 `chuanban-antigravity-theme-patch` 备份）再更新 `core.prev/`；
3. 更新 `core/`，**原样保留既有 `user/` 文件字节**（保留自定义 `selectors` 与 `allowedOrigins`），并记录 `.cache/source-repo.json` 供应用内一键热同步本地源码仓；
4. 注册 **AGY 原生 Plugin Sidecar**（`~/.gemini/config/plugins/antigravity-parchment-theme/sidecars/theme-bridge/`，自动退场旧版 LaunchAgent；如需旧版常驻服务可传 `--legacy-launchd`），并保留 `~/.gemini/antigravity/scripts/antigravity-font-daemon.mjs` 兼容包装脚本；
5. 执行一次 `--once` 即时同步注入。

### Step 3：CDP 实机注入验收
```bash
node install.mjs verify
```
确认输出 `"ok": true`、`"bodyReady": true`、`"hasStyle": true`（当 `modules.theme` / `themeColors` / `editorialCss` 启用时）、`"dictCount": 4478`、`"uiLang"` 与 `"ctxPopoverExtReady": true`。仍需人工或实机抽查明暗切换、字体命中、输入框 4px 外托环与飘雪/霜花显示、侧栏「+ 新建对话」无白边、斜杠 `/` 菜单双行折行、外观更新行、原生上下文小窗「性能」分区、右键浮窗与设置弹窗 Token 统计，不可仅凭标志位宣称全部体验无误。

---

## 五、隔离与安全边界

- 本分支不支持 `--sync-user`，不以覆盖方式改写已有 `user/` 文件。
- 显式 `--target-dir` 为隔离演练模式：不修改宿主 `argv`、包装脚本或系统服务，且禁止搭配 `--register-service`。
- 已移除历史上游 `coldBootHealer` 与 `Page.reload(ignoreCache)` 路径，绝不未经确认自动刷新窗口。
- **原生上下文与配额指示器衔接（已停用 `modules.quota` 后台轮询）**：AGY 2.39.0 原生「设置 → 外观 → 高级设置 → 上下文与配额指示器」已提供上下文拆分与按需官方配额刷新；本补丁已移除旧底栏胶囊及后台 React Fiber 额度轮询（`modules.quota` 默认 `false`，兼容旧 `user/config.json` 遗留字段不报错），改为在用户点击原生指示器弹出小窗时，于底部无缝追加纯本地 SQLite「性能」分区（生成速度与缓存命中率），彻底退回纯本地只读边界。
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
  "contextLimitOverride": 0,
  "updateSourceDir": "",
  "tokenPricing": {},
  "modules": {
    "theme": true,
    "themeColors": true,
    "editorialCss": true,
    "i18n": true,
    "metrics": true,
    "quota": false,
    "externalCliStatus": true,
    "tokenAnalytics": true,
    "contextMenu": true,
    "composerWaxSeal": true,
    "perfShield": true,
    "perfShieldContain": false,
    "cdpAutoRelaunch": true,
    "updateCheck": true,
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
- **独立主题开关（`modules.theme` / `themeColors` / `editorialCss`）**：默认均为 `true`（启用 Anthropic 暖羊皮纸浅色 / Slate Dark 暖墨黑与三族字体）；`modules.theme: false` 完整剥离视觉/字体覆盖并还原原生幕布底色；亦可单独设 `"themeColors": false, "editorialCss": true`（保留 Anthropic 排印与扁平几何，色阶交由官方主题）。
- **`composerWaxSeal`**：控制输入框悬停/聚焦时的柔和微浮起递进（默认 `true`）；设为 `false` 时外框与内卡锁定在常态极淡微浮起层次，不随悬停或聚焦变化。
- **`externalCliStatus`**：默认 `true`，独立于 `modules.metrics`，空闲时 0 DOM 占位；仅在检测到本机 `model-dispatch` 外部 CLI（Codex / Claude Code）活跃或 5 分钟内刚结束的任务时于输入框底栏临时出现紧凑状态徽标，悬停展示最多 4 条任务摘要，过期自动归零隐藏。
- **`metrics`**：默认 `true`，开启时监听 AGY 2.39.0 原生上下文点击小窗，在底部追加本机只读 SQLite「性能」分区（生成速度 + 缓存命中率，分叉对话自动过滤克隆父记录）并放宽弹窗高度；旧 `modules.quota` 后台 Fiber 轮询已停用（保留字段兼容不报错）。
- **`modules`**：支持单独关闭任意子模块（如 `"theme": false` 保留官方主题、`"metrics": false` 关闭原生小窗性能分区、`"i18n": false` 退回英文）；顶层 `"enabled": false` 将在 2.5 秒内完整撤除注入样式并还原英文界面。
- **`updateSourceDir` / `tokenPricing`**：可选指定本地源码仓路径供应用内一键热同步（含 `core/` 与 `mcp/token-analytics/`），或供独立 MCP App (`ta`) 读取 `user/config.json` 覆写离线参考 API 单价。
- **Token Analytics（独立官方 MCP App `ta`）**：已从设置页/CDP 注入迁至统一插件内的官方 MCP App（`mcp/token-analytics/` + `mcp_config.json`），直接在 Antigravity 插件工具栏打开「Token Analytics」面板，无需依赖设置页注入。
- **`themeVars`**：注入至 `#ag-user-theme-vars`（`--ag-dark-*` 作用于黑夜模式，`--ag-*` 作用于 `:root, body`，普通色彩变量仅作用于白天模式）。

### 2. 追加 CSS / 覆盖汉化 / 编写自定义 JS
- **`user/custom.css`**：标准 CSS，挂载于 `#antigravity-user-custom-style`；针对单模式请加 `body:not(.dark)` 或 `body.dark` 前缀。
- **`user/i18n.override.json`**：扁平键值对 `"英文原词": "自定义中文"`（或 `"exact": { ... }`），实时生效且可热还原。
- **`user/custom.js`**：在 `try/catch` 中执行（仅隔离异常，非安全沙箱），接收 `ctx`（`version` / `preset` / `config` / `modules` / `themeVars` / `dict` / `metrics` / `syncPreset()` / `ensureMetricsPill(true)` / `onCleanup(fn)`）。

### 3. 升级、排障、回滚与卸载
```bash
# 应用外 CLI 触发原地热升级（GitHub Releases 或本地源码仓）
node install.mjs upgrade --check
node install.mjs upgrade
node install.mjs upgrade --from-local <源码仓库路径>

# 手动温和接力重启 Antigravity 并开启本地调试端口
node install.mjs relaunch

# 安全模式：绕过 user/ 层，仅注入 core/ 定位配置冲突
node install.mjs verify --safe-mode

# 完整性、托管模式、源码同步、字体与 CDP 状态诊断
node install.mjs doctor

# 回滚到上一次有效 core 备份并重新注入
node install.mjs rollback

# 彻底卸载（移除 Sidecar 插件与旧 LaunchAgent 并无损还原当前窗口样式与英文界面，保留 user/）
node install.mjs uninstall
```

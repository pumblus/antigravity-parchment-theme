# 融合分支说明（`antigravity-parchment-theme`）

## 来源与版本

- 项目名：`antigravity-parchment-theme`（Antigravity 暖纸主题与增强补丁，macOS 专用）。
- 当前基线：`main`（清单版本 `6.3.19-eric.2`，对接上游 `v6.3.19` / `aaa62db` 与 Antigravity `2.42.0` + `Gemini Helium`）。
- 上游基线：基于 [忒修斯的船板（@Anarcadia）的 `chuanban-antigravity-theme-patch`](https://github.com/Anarcadia/chuanban-antigravity-theme-patch)（MIT License）；早期基线 `v5.3.0`，选择性精简融合至 `v6.3.19` / `aaa62db`（移除所有已被 AGY 原生替代或超出轻量定位的模块，见下表），并非完整镜像。
- 选择性移植：Eric 的 PR #2，提交 `3de258fd58ccb048f9fc804ee17dce5db1348d0a`。
- 公开规范对齐：仓库与包元数据统一为 `antigravity-parchment-theme`（`install.mjs` 回滚校验同时兼容新名与旧 `chuanban-antigravity-theme-patch` 备份，卸载/重装自动退场旧 LaunchAgent 并统一使用 AGY 原生 Sidecar 托管），[LICENSE](LICENSE) 完整保留上游版权并追加本分支版权声明。

## 与上游的架构与能力差异总览

| 维度 | 上游原版 `chuanban-antigravity-theme-patch` | 本分支 `antigravity-parchment-theme` |
| :--- | :--- | :--- |
| **平台与托管** | macOS / Windows / WSL2 / Linux + 系统守护进程（LaunchAgent / 计划任务 / systemd） | 仅 macOS + AGY 原生 Plugin Sidecar 唯一托管模式（复用宿主内置 Node `24.x` + `node:sqlite`，卸载/安装自动清理历史 LaunchAgent，不再支持 `--legacy-launchd`） |
| **视觉与几何规范** | 莫兰迪默认 + 7 槽主题切换 + 系统自动跟随 + 润墨效果 | 类 Anthropic 暖纸 / 暖墨黑：5 段式惰性样式拆分（`#ag-font-faces` / `#ag-custom-fonts` / `#ag-custom-fonts-dark` / `#ag-ui-widgets` / `#ag-ui-widgets-settings`），零 `#FFFFFF`、零 `:has()`、零 `inset #FFFFFF` 冷白高光；宿主圆角归还 AGY 原生 `--nux-*`，输入框采用类官方 4px 外托环微浮起（`--ag-composer-{frame,card}-elev*`），其余区域与自家挂件保持扁平零投影；`#D97757` 仅保留给发送主 CTA 与热力图色阶 |
| **字体排印** | Google Sans Flex / Anthropic / 更纱黑体 | Anthropic 三族（`Sans` / `Serif` / `Serif Display` / `Mono` 离散字重与真斜体）+ 中文优先 `PingFang SC` |
| **升级与冷启动接力** | GitHub Releases OTA 热更新 + 启动器脚本 | CLI 触发 `node install.mjs upgrade`（GitHub Releases + `--from-local`）；daemon 保留轻量 Upgrade-Lock 退让守卫与 4 重安全守卫 + 双态冷却的冷启动 safe `cdpAutoRelaunch`（移除应用内 OTA UI 与 24h GitHub 轮询） |
| **性能与独立统计** | 纯视觉 + 本地 SQLite（含自绘底栏胶囊与子 Agent 谱系扫描），配额由社区插件承接 | AGY 原生上下文小窗内嵌单库 `gen_metadata` 标量「性能」分区（`tok/s` / TTFT / 缓存命中率，过滤分叉克隆父行，移除旧底栏胶囊、子 Agent 谱系扫描与外部 CLI 徽标）；Token Analytics 由独立官方 MCP App (`open_usage` / `query_usage`) 承接 |
| **明确排除与自精简项** | `--sync-user`、商业字体镜像下载、`v6.1.0..v6.3.x` 莫兰迪/壁纸/配额卡/蓄水池、自绘右键菜单、Amark 桥接、`cli_status` | 均不带入：`6.3.17-eric.1` 彻底移除自绘右键菜单（改用原生 Electron 菜单 + IPC 标签汉化）、外部编辑器/Amark 桥接、外部 CLI 探测/`cli_status`、应用内 OTA 抽屉、子 Agent 谱系扫描与 `--legacy-launchd` |

## 6.3.19-eric.2 Antigravity `2.42.0` 全量漏网汉化补全（2026-12-19）

- **1. 静态词典全量补扫（`core/i18n.json`：`4,654` → `5,322` 条，净增 `+668` 条）**：
  - 服务端下发模型说明与 NUX 引导卡片（`10` 条）：覆盖 `The precursor to Helium for speed and efficiency`、`Introducing Gemini Helium`、`The next evolution of Gemini models for efficient, fast tasks.`、`Creating a Project` 及其说明、`Neon/Carbon/Argon -> Helium` 分流说明及 `Gemini (4) Helium Weekly Limit`；
  - `2.42.0` 官方 `/i18n/en.json` 全量缺失多词 UI 文案（`623` 条）：覆盖 `Floating chat input` 及其描述、Chrome 标签页接管、权限审批、Hooks、插件审核、云端凭证、配额与账单等；排除句子碎片、占位符示例、底层报错、已有动态规则覆盖项及批内重复变体；
  - 安全单状态词/复合动作词（`35` 条）：排除 `tests/v238.test.mjs` 禁止的 `Untrust` 等高危裸词；全量通过零重复、零大小写/弯直引号碰撞、零禁用子串（`辅助进程`/`侧栏`/`「」`）及零康熙部首校验。
- **2. 高频动态模板规则增补（`core/runtime.js`）**：新增 `17` 组（`18` 个正则 + `1` 处扩展 `RE_ALLOW_PLUGIN_TO`）动态规则，涵盖配额重置时间、上下文窗口占比（置入数字首字符分支）、模型重试倒计时、缩放重置适配、系统默认设备、语音模式计时、Worktree/环境快捷键、始终允许规则、插件环境（离线）、浏览器思考中、本机当前对话标记、恢复环境加载、缓存单价、`Plugin installed:` / `Signed in:` / `Adding plugins from`。

## 6.3.19-eric.1 Antigravity `2.42.0` + `Gemini Helium` 适配、上游 `v6.3.18–v6.3.19` 选择性融合与 `appVersion` 修复（2026-12-19）

- **1. MCP Token Analytics 收录 `Gemini Helium` 与 `2.42.0` 模型标签归并（`mcp/token-analytics/engine.mjs`）**：
  - 补齐 `TA_SLUG_LABELS`（`gemini-4-neon-control`、`gemini-4-helium*`、`gemini-helium*` 共 13 项）与 `TA_ENUM_ID_INFO`（`1403`、`1427`、`1537`、`1556` `Gemini Helium (High)`、`1557` `Gemini Helium (Medium)`）；
  - 新增 `taCanonicalizeGemini4ElementName()` 将 `2.42.0` 去 `"4"` 的 `Gemini Carbon/Neon/Hydrogen/Argon` 与历史 `Gemini 4 ...` 统一归并为同一模型行（`Gemini Helium` 保持不带 `4`），并对齐 Helium 参考费率（`$1.50 / $0.075 / $7.50`）、`taFormatOrchestratorModelLabel()` 与 `tokenPricing` 双向自定义单价匹配（`ENGINE_VERSION` 升至 `6.3.19-eric.1`，通过 `TA_CACHE_SALT` 自动失效旧缓存）。
- **2. `2.42.0` 设置侧栏防误翻、`excludeI18n` 扩充、冬季飘雪 PDF 白名单与 `4,654` 条零碰撞词典（`core/runtime.js` / `core/i18n.json`）**：
  - 新增 `isUserSettingsWorkspaceNav()`，基于 `2.42.0` 真实 DOM 分组头（`Workspaces / 工作区`、`Projects / 项目管理`）识别用户项目并保留 `31` 项内置 `settings-nav-item-*` 回退白名单，保护同名项目 `Browser` / `Voice` / `Models` 不误翻且不阻挡未来新增内置设置页；
  - 新增设置侧栏 `H2`（`Preferences -> 偏好设置`、`System -> 系统`、保留 `Agent`）与顶层 `Voice -> 语音设置`（导航项 / 搜索结果 / 弹窗 `H1`）消歧规则；
  - 在单源 `DEFAULT_EXCLUDE_I18N_IMMUTABLE` 中新增 `29` 项 `2.41.3 / 2.42.0` 动态用户内容选择器（含远程配对码/设备行、自定义 MCP 名称/URL/密钥、上传文件路径、压缩目录、语音 picker/设置名称、底部终端标题等，并将 `sidebar-agent-hover-card-title` 提升至不可变集合）；
  - PDF 哨兵白名单（`PDF_NON_PREVIEW_GUARD_SEL` / `PDF_IGNORE_CANVAS_ANCESTOR_SEL`）加入 `[data-testid="holiday-snow-overlay"]`；
  - 精筛合入 `166` 条 `2.41.3 / 2.42.0` 高频新词条并统一 `9` 条既有 `Worktree` / `沙盒` 术语，词典总数扩充至 **`4,654` 条**（零重复、零大小写与弯直引号碰撞，剔除 `Mute tab` / `Unmute tab` 碰撞键、`Finder`/`MCP`/`Hook`/`Agents` 高危裸词及 Windows 专属词条）。
- **3. 轻量 `window.nativeStorage` 镜像、官方 Plugin Themes 自动礼让、`doctor` `themeDelivery` 与 `ctx.injectStyle`（`core/runtime.js` / `install.mjs`）**：
  - 新增 `6` 键 `window.nativeStorage` 镜像（`getItems()` + `onChanged()` + 热重载自动解绑），恢复 `html[data-ag-contrast="strong"]` 同步与官方 `jetski.pluginThemePresetCache.v1` 自动礼让（匹配 `parchment-light` / `parchment-dark` 时仅让出配色层并禁用 `#ag-custom-fonts-dark` / `#ag-user-theme-vars`，保留 `#ag-font-faces` 与排版规则；`!ENABLED` 卸载彻底归零）；
  - `inspectLiveWindow()` 补报 `hostPluginThemeCachePresent` / `officialPluginThemeActive` / `themeColorsYielded` / `contrast`；`install.mjs doctor` 在 `hosting.sidecarPlugin.themeDelivery` 中输出四态灰度交付诊断；
  - 新增 `ctx.injectStyle(id, cssText, { persistInNative, autoCleanup })`（适配上游 Issue #100，默认在 `modules.theme: false` 下保持启用且兼容 `ensureStylesAtEndOfHead()` 与清理回收）；
  - 修复 `install.mjs` `detectEnvironment()` 在 `agy` CLI 环境下误读 `ANTIGRAVITY_LS_VERSION=cli-1.6.0` 为桌面版本号的问题（忽略 `cli-` 前缀，macOS 回退 `Info.plist` 读取真实 `2.42.0`）；
  - 非沙盒 `install` / `upgrade` 时自动同步全局已存在的同名 `SKILL.md`（`--target-dir` 沙箱绝不触碰）。
- **4. 明确跳过（未带入）的上游变更**：
  - 跳过上游 `D2`（`.agy-sidebar-raised` `inset` 阴影与冷白高光令牌，本分支 `core/theme.css` 已保持零投影扁平与暖陶土选区规范）；
  - 跳过上游全部 Windows 专属改动（PR #99 缓存自愈、零 WMI PEB、Win 编码解码、`Ctrl+=/-` 缩放观察窗）、`scripts/build-stylus.mjs`、`ctx.onAppearanceBoxReady`（本分支无外观面板多插件扩展盒）及高危裸词词条。

## 6.3.17-eric.1 深度代码精简、上游 `v6.3.17` 融合与 Antigravity `2.41–2.42` 适配（2026-12-18）

- **1. 深度精简移除 6 类冗余/被原生替代子系统（核心三文件总行数由 `19,112` 行降至 `12,803` 行，`-33.0%`）**：
  - **上下文指标极简单库化**：删除旧底栏 `inlineHtml`/`tooltipHtml` 拼装、`steps` 查询与子 Agent 谱系扫描/Open Budget 调度，仅保留 `gen_metadata` 单库标量解析与分叉父行过滤（`kv.cascade_id !== cascadeId`）；
  - **移除 `model-dispatch` 外部 CLI 探测与 `cli_status` 工具**：`core/daemon.mjs`、`core/runtime.js`、`core/theme.css` 及 `mcp/token-analytics/{engine.mjs,src/server.mjs,src/app.js,src/app.css}` 统一收口，MCP 仅暴露 `open_usage` 与 `query_usage`；
  - **移除第三方 `Amark` 桥接与自绘右键菜单**：删除 `modules.contextMenu`、`#ag-custom-context-menu`、`#ag-ui-widgets-ctxmenu` 与外部编辑器/浏览器 CDP 桥接（完全交还 AGY 原生菜单，保留 `PRELOAD_CM_INSTALLER_EXPR` `REV=3` 原生 Electron 菜单汉化；样式表由 6 段简化为 5 段，`cleanupLegacyDom()` 启动与热重载时自动清扫历史遗留 DOM）；
  - **移除应用内双源 OTA UI 与 `--legacy-launchd` 注册**：升级/同步统一走 CLI `node install.mjs upgrade` / `--from-local`（daemon 仅保留 45 行 `readActiveUpgradeLock()` + `isDiskCoreVersionMismatched()` 退让守卫）；Plugin Sidecar 为唯一托管模式，拒绝 `--legacy-launchd` 并继续在安装/卸载时自动清理遗留 LaunchAgent。
- **2. 选择性融合上游 `v6.3.17`（`3d2c773`）与 Antigravity `2.41–2.42` 汉化对齐**：
  - 完整合入 `v6.3.17` 全部 `10` 条 `2.40.1` `excludeI18n` 不可变选择器（单源于 `DEFAULT_EXCLUDE_I18N_IMMUTABLE`，不篡改用户传入的 `selectors.excludeI18n` 溯源）、`Topic: <title>`（`[data-testid="side-question-tab-composer"]`）与 `Message <name>`（`[data-testid="subagent-tab-conversation"], [data-side-panel-composer]`）作用域规则、3 条静态词条及 `putMetricsById()` 32 项 LRU 缓存上限（保护正在观察的会话，跳过上游已由 AGY `2.42.0` 原生修复的单波浪号 `<del>` 等过时补丁）；
  - 扩充 `core/i18n.json` 至 **`4,488` 条**（零重复、零碰撞），补齐 `Preferences`、`Needs review`、`Show/Hide tool arguments`、`Text direction`、`Enable`、`Reveal` 及设置作用域限定 `System -> 系统`（维持全局禁用裸 `System` 以保护系统菜单与用户文本）。
- **3. 验证**：
  - 新增 `tests/v6317-slimming.test.mjs` 并同步更新全部测试，完成 `npm run build:mcp-app -- --check`、`node scripts/build-themes.mjs --check`、`node install.mjs build-manifest`、`npm run check`、`npm run test:unit`、`npm test`（含 Playwright 实机 Chrome DOM）与 `node install.mjs pack` 全绿验收。

## 6.3.16-eric.2 Token Analytics 迁移至统一官方 MCP App（`REV=8`/App+CLI/多日期全量对齐）与双源热更新同步（2026-12-14）

- **1. 统一插件 × 独立官方 MCP App（彻底退出 CDP 与设置弹窗 DOM 注入）**：
  - 将此前随 `feat/v7-modular-mcp-app` 验证的独立 MCP App（`mcp/token-analytics/{app.html,engine.mjs,server.mjs}` + `scripts/build-mcp-app.mjs`）正式并入 `main` 统一插件包，同时**保留** `6.3.16-eric.1` 的主题拆层、双态冷却与全部应用内双源热更新能力；
  - 彻底剥离 `core/theme.css`、`core/runtime.js` 与 `core/daemon.mjs` 中约 1,500+ 行注入式 Token 分析样式/面板/IPC/SQLite 扫描逻辑（`core/runtime.js` 仅保留轻量 `cleanupLegacyTokenAnalyticsDom()` 清理历史热切换残留节点，同时修复 `#ag-ui-widgets-settings` 在移除注入观测器后的睡眠/唤醒边界）。
- **2. MCP Engine / UI 与 `6.3.16-eric.1` 全量能力对齐（`TA_CACHE_SCHEMA_REV = 8`）**：
  - `mcp/token-analytics/engine.mjs`（零第三方依赖，`node:*` 纯标准库）补齐 Gemini 4（2026-12-01）官方参考费率、`step_type = 23` 压缩计费、`TA_ENUM_ID_INFO`、`~/.gemini/antigravity-cli/conversations` 双仓扫描（`storeCounts` / `hasCliStore` / `scope`）、多日期联合过滤（`dates`）及 `/btw` 支线去重与冷热双层磁盘缓存；
  - `mcp/token-analytics/src/server.mjs` 新增 `--cli-conversations-dir` 参数并为 `open_usage` / `query_usage` 补齐可选 `scope` / `dates` 参数（所有工具全名含插件/服务前缀保持 `<= 64` 字符，通过 `agy plugin validate --json` 零错误校验）；
  - `mcp/token-analytics/src/{app.js,app.css}` 同步 `All / App / CLI` 范围切换、`uiState.selectedDates` 多日期联合点选与 `(App X · CLI Y)` 徽标。
- **3. 保留双源热更新与 MCP App 联动打包（`install.mjs` / `core/daemon.mjs`）**：
  - 保留 `GitHub Releases` + `--from-local` 双源热更新及 `v6.3.13` `resolveUpgradeNodeExecPath()`；
  - 扩展 `buildDistZip`（`pack` 全量包与 `core-update` 包）、`inspectSourceSync`、`core/daemon.mjs` `inspectLocalSourceRepoState()`、`registerSidecarPlugin` 与 `runUpgrade`：统一 staging/校验 `mcp/token-analytics/{app.html,engine.mjs,server.mjs}` 与 `mcp_config.json`（先于 `sidecar.json` 原子落盘，并兼容 Stable/Insiders Helper 路径与 `assertTargetContained` `mcp/` 防逃逸校验）。
- **4. 版本线与验证**：
  - 在 AGY 开启 `enable-plugin-themes`（切入 `v7`）前保持 `6.3.16-eric.x` 版本线（当前 `6.3.16-eric.2`），删除已过时的本地分支 `feat/v7-modular-mcp-app`；
  - 新增 `tests/v6316-mcp-unification.test.mjs` 并更新 `tests/mcp-app.test.mjs` / `tests/v239.test.mjs` / `tests/v236-phase23.test.mjs` 等，已完成 `build:mcp-app --check`、`build-manifest`、`npm run check`、`build-themes --check`、`npm run test:unit`、`npm test` 与 `install.mjs pack` 全绿验收。

## 6.3.16-eric.1 Antigravity `2.40.0` 全量适配、选择性融合上游 `v6.3.11..v6.3.16` 与 `themeColors`/`editorialCss` 拆层（2026-12-14）

- **1. Antigravity `2.40.0` 漂移适配与右键无损让位（`core/runtime.js` / `core/theme.css` / `core/i18n.json`）**：
  - **渲染层右键菜单适配（上游 `v6.3.16`）**：`onContextMenu()` 在检测到 `e.shiftKey` 或命中 `PASS_THROUGH_SEL` 时，仅先关闭已展开的自绘菜单（`if (menuEl) closeMenu()`）即直接放行，绝不调用 `preventDefault()` 或 `stopImmediatePropagation()`，确保 `Shift + 右键` 与穿透区无损让位给 `2.40.0` 原生/Base UI 右键菜单；
  - **2.40.0 UI 样式与防误译隔离**：`core/theme.css` 补齐 `.agy-scroll-top` 扁平零投影样式，并将 `[data-testid="sidebar-agent-row-provisioning-status"]` 纳入单源 `DEFAULT_EXCLUDE_I18N_IMMUTABLE`；
  - **词典精筛扩充至 `4,478` 条（`+1,630` 条，零重复、零大小写与弯直引号碰撞）**：精选合入上游 `v6.3.16`（Issue #89 / #94）全量项目设置副标题描述、授权弹框文案及 `2.40.0` 新词条（`Side Question Conversation Log`、`Collapse/Expand Plugins`、`Mute/Unmute Tab`、`Scroll to Top` 等），统一执行本分支术语规范（`Sidecar` 保留英文、`侧面板`、弯双引号 `“”`、剔除高危全局短词与拆分句残片）。
- **2. 选择性融合上游 `v6.3.11..v6.3.16` macOS 核心改进**：
  - **真 O(1) PDF 预览子树隔离与 Bloom CSS 减负（`v6.3.11` + `v6.3.12`，Issue #84 / #86 / PR #87）**：`core/runtime.js` 引入 `staticPdfCache` / `staticCheckedSet` / `dynamicPdfCache` 双层 WeakMap、`pdfSentinelObs`（零 `getElementsByTagName('canvas')` 热路径全扫）与零 `clientWidth`/`clientHeight` 强制布局 `refreshDynamicPdfRoots()`，全链路接入 i18n（含 `FAST_EXCL_TAGS` `'CANVAS'` 及 `flushTranslations()` `>1500` 前置过滤）、外观、原生小窗指标及斜杠菜单观察器；`core/theme.css` 移除 `.pdf-sdk-root` 字体变量覆写并拆开跨类型 `:is([id=...], .surface-composer)` 恢复 Blink `SelectorFilter` Bloom 快速拒绝；
  - **热升级稳定 Node 路径解析（`v6.3.13` PR #88，`core/daemon.mjs`）**：新增 macOS `resolveUpgradeNodeExecPath()`（同公式 Homebrew `Cellar/<formula>/` `realpathSync` 防劫持 + `fnm`/`nvm`/`mise`/`asdf`/`volta`/`PATH` 回退），避免 `brew upgrade node` 后常驻守护进程触发热升级或接力重启报 `ENOENT`；
  - **Issue #89 三段式拆分权限卡与 `CONTROL_SCOPED_SHORT_WORDS`（`v6.3.16`）**：在 `[data-testid^="inline-permission-scope-"]` 内零 DOM 结构破坏翻译 `#text + <strong> + #text` 权限范围按钮（支持中英无损往返），补齐 `permSurface`、`Permission:`、`Managed by`、`Waiting for approval`、`Requesting permission`、`More options for`、`Open Subagent:` 等规则及 `24` 词 `CONTROL_SCOPED_SHORT_WORDS` 控件作用域守卫；
  - **`node install.mjs doctor` 新增独立 `i18n` 诊断段（`v6.3.16`，`install.mjs`）**：`inspectLiveWindow()` 补报 `i18nObserverActive`，`doctor` 输出 `i18n.status`（`active` / `disabled_by_user` / `english_edition` / `window_not_running` / `daemon_not_injected` / `dict_empty_or_observer_stopped`）。
- **3. 主题层拆层：`modules.themeColors` 与 `modules.editorialCss`（移植自 `feat/v7-modular-mcp-app`）**：
  - 在保持 `modules.theme` 向下兼容的前提下，将色阶（`themeColors`）与 Anthropic 排印/扁平几何（`editorialCss`）拆层（`core/theme.css` `PART II/III` 增设 `__AG_THEME_COLORS_{LIGHT,DARK}_{START,END}__` 标记）；`core/daemon.mjs`、`core/runtime.js` 与 `install.mjs`（`isThemeStyleExpected` / `evaluateLiveInjectionOk` / Zero-CDP Idle Gate）均支持两开关独立或组合关闭，为未来官方放开 Plugin Themes 做好零摩擦衔接。
- **4. 明确跳过的上游变更**：
  - 跳过 `v6.3.14` 与 `v6.3.15` 全部侧栏配额卡流式 `agy usage --json` 查询、蓄水池自动刷新、冷启动 90s 配额水合及 Windows 闪窗路径；
  - 跳过全局高危短词/拆分句残片与非 macOS 逻辑，且绝不自动改写用户 `user/config.json`。

## 6.3.10-eric.1 Antigravity `2.39.0` 全量适配、选择性融合上游 `v6.1.7..v6.3.10` 与 i18n 运行时加固（2026-12-09）

- **1. Antigravity `2.39.0` 全量适配（`core/runtime.js` / `core/daemon.mjs` / `core/theme.css` / `core/i18n.json`）**：
  - **分叉对话标题隔离与实时指标防污染**：`core/runtime.js` 新增 `isForkBannerParentButton()` 隔离 `2.39.0`「Forked from」横幅父对话按钮（保留用户父标题不误译，仅译 `Original conversation` / `Open Original conversation` 与 `Open ` 悬停提示前缀）；`core/daemon.mjs` 在 `parseGenMetadataRow()`、`parseConversationMetrics()`（全量与增量）及 `loadChildScalarMetrics()` 中过滤 `kv.cascade_id !== cascadeId` 的克隆父记录，保证分叉对话原生小窗的实时生成速度与缓存命中率准确纯净；
  - **2.39.0 零投影补齐、侧栏高亮去陶土色与三类 Shimmer 同步暂停**：`core/theme.css` 扁平化 `body[data-agy-theme] .agy-takeover-card`、`.agy-scroll-bottom`、`.compact-tooltip` 与 `.agy-selection-pill`（`box-shadow: none !important; border: 1px solid var(--border)`）；将 `[data-testid="sidebar-section-highlight"]` 从继承 Clay 陶土色中和为暖石/燕麦中性底边；隐藏窗口暂停动画补齐 `.shimmer-text-mask` 与 `.shimmer-text-track`（与 `.shimmer-text-content` 三类齐停）；显式将 `[data-testid="settings-search-input"]` 纳入暖灰聚焦框；`core/runtime.js` `findRightContentMountTarget()` 优先命中 `[data-testid="settings-main-scroller"]`（保留 `div.overflow-auto` 回退）；
  - **`2.39.0` 词典扩充至 `2,848` 条（`+84` 条，零重复、零大小写与弯直引号碰撞）与动态规则**：覆盖合并版 `Request Review` 权限预设（含无句号变体）、本地对话分叉、收件箱延后/唤醒（13 条静态 + `Snoozed "..."` / `Until Tomorrow, ...` / 作用域 `Until ...` 动态规则）、模型/套餐/AI 点数/重新启动（`RE_CHANGES_RESTART_APP` 同步支持 `relaunching`）、侧边栏/项目菜单/内置浏览器 `Save Image` 与 `Approved Sites` 统一说明、遥测、内联审批卡片、13 条语音通话评价标签，以及全部 14 条内置技能说明（上游 `1f8d189` 8 条 + 本机 `2.39.0` 新增 6 条 `document_deliverables` / `conversations` / `ui-plugin-navigation` / `swarm_monitor` / `swarm_narrator` / `swarm_pane`）。
- **2. 选择性融合上游 `v6.1.7`（`17cbe58`）→ `v6.3.10`（`bc32b75`）macOS 适用能力**：
  - **单源 `excludeI18n` 与 16 项 `2.38/2.39` 用户内容隔离盾（`e6b442c` / `b0f0c65` + 本机 `main.js` 核查）**：将 `DEFAULT_EXCLUDE_I18N`、`CONTAINER_IMMUTABLE_EXCLUDE_SELECTOR` 与 `TEXT_IMMUTABLE_EXCLUDE_SELECTOR` 收拢至单一来源 `DEFAULT_EXCLUDE_I18N_IMMUTABLE`，同步纳入 16 个动态 `data-testid` 及 `[data-agy-ext-root]` / `[data-agy-powertools-root]` / `#ag-ta-cursor-tip`，并保持 `core/daemon.mjs` 不改写用户 `boot.selectors.excludeI18n`；
  - **Token 统计升级（`1e82cec` / `b3149d0` / `8d90038` / `9b8c942` 适配）**：更新 Gemini 4 2026-12-01 官方 API 参考费率（Carbon/Argon `$4/$0.20/$20`、Neon `$3/$0.15/$15`、Hydrogen `$1.50/$0.075/$7.50`）；`core/daemon.mjs` 补齐 `step_type = 23` 压缩计费（提取 `fld.f === 9` `compUsageBuf`）、23 项 `TA_ENUM_ID_INFO` 映射并将 `TA_CACHE_SCHEMA_REV` 升至 **`8`**；接入 macOS `~/.gemini/antigravity-cli/conversations` CLI 存储（缺失时零成本无操作）及 `All / App / CLI` 范围切换、多日期联合筛选（热力图与 14 天柱状图点选 + 双语清除控件，暖纸扁平零投影）；
  - **零 `:has()` / 零 React Fiber 的 `/` 斜杠菜单双行换行（适配 `1f8d189` PR #74）**：通过纯 DOM 检测为斜杠列表与条目打标 `data-ag-slash-menu="1"` / `data-ag-slash-item="1"`，在窄窗下将技能说明稳妥折行（2 行截断，卸载自动清理，兼容 `modules.theme: false` 且零孤儿变量）；
  - **右键复制原生兜底与 Amark v3 主题状态桥接（`e6b442c` / `048d4ae` / `a2dc3ba` / `b0f0c65`）**：聊天选区复制新增 `copySelectionWithNativeFallback()`（优先 `document.execCommand('copy')` 避免代码块多出空行）；移植两阶段 `tryTriggerProjectNewChat()` 与不区分大小写的 `button[aria-label*="New tab" i]` 兜底；`_theme_bridge_caps.json` 升至 `version: 3`（`themeSync: true`）并原子维护 `focus/_host_theme_state.json`（未安装 Amark 时零 IO，禁用/清理/退出自动删除）。
- **3. i18n 运行时稳定性与译文质检加固（`core/runtime.js` / `core/i18n.json`）**：
  - 引入 `replaceTrimmedRegex()` 迁移 `computeTextTranslation` 中 142 处锚定正则（`^...$`）替换，根治含首尾空白文本的静默漏译并精确保留外层空白；
  - 将 `hasUserOverrideKey()` / `lookupUserOverride()` 提升至 `computeTextTranslation`、`resolveAttrTranslation` 与 `translateSingleAttr` 最前端，确保 `user/i18n.override.json` 严格优先于全部作用域/上下文规则；
  - 新增 `SETTINGS_SCOPED_SHORT_WORDS` 将易碰撞短词（`Tab` / `Strong` / `Fill` / `Narrow` / `Wide`）限定在设置弹窗、选项列表与切换组内生效；
  - 修复 `RE_REQUIRED_TO_ACTION`、`RE_PREVIEW_UNAVAIL_REASON`、`RE_ALLOW_ACTION_Q` 三处中英混拼规则，并补齐 `Context window about N% full, compacted...` `aria-label` 规则；
  - 精修 8 项导航交叉引用、术语与人称问题（`常规设置 → 权限` / `内置浏览器` / `自定义项` / `设置 > 外观界面`·`预设方案` / `审阅权限` / `凭据` / `可用侧面板界面` / `您`，以及 `/swarm`·`/automation`·`/plugin` 一行精简摘要）。
- **4. 明确跳过的上游变更**：
  - 跳过侧栏配额卡片、Card Fade（#80）、`agy usage --json` 轮询（#75）及 `ghang` 自动改写 `user/custom.{js,css}`（#81）；
  - 跳过底栏指标胶囊重构、`metricsOfficialBtn`、绿字指标及自动改写 `~/.gemini/config/config.json`（`ensureHostContextUsageIndicatorDefault`）；
  - 跳过 6 层 `box-shadow` 凹槽输入框（`d18636b`）、松绿外观设置框（`b137428`）、莫兰迪/壁纸/7–8 槽切换器及 Google Sans Flex；
  - 跳过上游 4 条高风险碎片词条与全局 1 词冲突键（`Light` / `Dark` / `System` / `Primary` / `Apply` / `Agents: 子智能体`），以及全部 Windows / WSL2 / Linux 与桌面快捷方式修改逻辑。
- **验证状态**：新增 `tests/v239.test.mjs`，已完成 `npm run check`、`node scripts/build-themes.mjs --check`、`npm run test:unit`（`177/177`）与 Chrome Playwright `npm test`（`242/242`，0 失败 / 0 跳过）全绿验证。

## 6.1.7-eric.3 Antigravity `2.38.0` 全量汉化、原生上下文小窗「性能」分区与外部 CLI 临时徽标（2026-12-05）

- **Antigravity `2.38.0` 全量静态与动态汉化补齐（`b0ab3f8`，`core/i18n.json` / `core/runtime.js`）**：静态词典新增 `271` 条至 **`2,764` 条**（零重复、零大小写与弯直引号碰撞），完整覆盖 `2.38.0` 用量面板、设置页、插件市场、权限审批与上下文弹窗文案，并同步补齐动态正则规则。
- **方案 B 原生上下文小窗「性能」分区（`b0ab3f8` / `4e86003` / `e1a7763`，`core/daemon.mjs` / `core/runtime.js` / `core/theme.css`）**：点击 AGY `2.38.0` 原生上下文指示器时，于原生弹窗底部按官方用量区块像素级排版（12px/16px 字号、原生字体、主前景色行标签、柔和数值、间距与进度圆环，亮/暗自适应且零孤儿变量）内嵌只读 SQLite「性能」分区，实时展示本轮生成速度（`tok/s`、首字耗时与总耗时）与缓存命中率（本轮 + 本会话）。
- **移除旧版底栏胶囊并彻底停用后台 React Fiber 配额轮询（`b0ab3f8`，`core/daemon.mjs` / `core/runtime.js` / `core/theme.css`）**：交由 AGY `2.38.0` 原生上下文与配额 UI 承接，默认 `modules.quota: false`（保留配置字段兼容不报错），显著降低 DOM 注入与后台轮询开销并进一步收窄合规灰区。
- **`model-dispatch` 外部 CLI 空闲隐藏临时徽标（`b0ab3f8`，`core/runtime.js` / `core/theme.css`）**：解耦独立于 `modules.metrics`，空闲时在输入框底栏保持 `0` 节点 / `0` 像素占位；仅在检测到本机外部 Codex / Claude Code CLI 活跃或 `5` 分钟内刚结束的任务时临时出现紧凑状态徽标（悬停展示最多 `4` 条任务摘要），过期自动归零隐藏。

## 6.1.7-eric.2（2026-12-04：`eafe168` / `1014931` / `a4c4e22`）Antigravity `2.38.0` 适配、归还官方圆角与方案 B 输入框微浮起

- **1. Antigravity `2.38.0` 全面适配、归还原生圆角与模型档位修复（`eafe168`）**：
  - **归还全部宿主圆角，保留 B 类自家挂件圆角（`core/theme.css`）**：删除 PART I `--ag-radius-*`、宿主 `--nux-*` 圆角/inset 变量、用户气泡/卡片/inset-shell/行内 `code`/`kbd`/`pre`/输入框外框与内卡圆角、Section 7 弹窗/菜单/侧栏圆角、宿主 `@supports (corner-shape: superellipse(1.5))` 覆写块，以及浮动胶囊 `22px/18px` 与顶部托盘削平/反削平补丁；全面交回 AGY 2.38.0 官方 `--nux-*` 同心圆角体系，仅保留 PART IV–VI 自家注入挂件（胶囊/浮卡/Token 统计/自绘右键）的 B 类圆角。
  - **输入框顶部托盘外框承托 + 2.38.0 冬季飘雪彩蛋兼容（`core/theme.css`）**：移除脆弱的 `beforeCard` `:nth-child(1 of ...)` 不透明底色/底线覆写与已失效的 `--ag-composer-tray-divider`，改由外框 `.surface-composer` 统一背景承接顶部托盘，根除对 `holiday-snow-overlay` 的遮挡冲突；对保留的 `> :not(.surface-composer-card)` 控件规则追加 0 特异性排除 `:not(:where([data-testid^="holiday-"], .pointer-events-none.absolute.inset-0))`，并为 `[data-testid="holiday-frost-dismiss-button"]` 补齐 `box-shadow: none !important`（保留飘雪与霜花正常可见）。
  - **放行原生上下文指示器 80% 琥珀预警色（`core/theme.css`）**：在亮/暗双模式底栏 `button`/`span`/`svg` 与 `:hover` 规则中追加 `:not(.text-warning):not([data-testid="context-usage-indicator"]):not([data-testid="context-usage-indicator"] *)`，避免覆盖原生 `>= 80%` 琥珀预警色。
  - **PDF 文本层隔离盾（`core/runtime.js`）**：将 `.pdf-sdk-root` 纳入 `DEFAULT_EXCLUDE_I18N`、`APPEARANCE_SKIP_SELECTOR`、`METRICS_DOM_SKIP_SEL` 与 `CONTAINER_IMMUTABLE_EXCLUDE_SELECTOR`，防止英文 PDF 误译与滚动重扫。
  - **修复模型思考强度吞空格 + 2.38.0 词典扩充至 `2,493` 条（`core/runtime.js` / `core/i18n.json`）**：移除误剥前导空格的 `RE_PURE_ALPHA` 分支，改为精确保留原始前导空白（`Gemini 4 Neon 高` 不再粘连为 `Neon高`）；新增 `RE_EFFORT_CTX_SUFFIX` 支持 `" High · 1M"` → `" 高 · 1M"`；新增 `19` 条 2.38.0 静态词条至 **`2,493` 条**（含 `"Minimal": "最低"`、`"Runs in": "运行于"`、冬季彩蛋、账号隐私、定时自动化、上下文明细与内置浏览器清理文案，零重复、零大小写与弯直引号碰撞，且与 `feat/v7-modular-mcp-app` 字节级一致）；新增 `[data-testid="context-usage-panel"]` 作用域词条（`Free`→`空闲`、`% used`、`of`、`tokens`）及 2.38.0 动态正则（`Show N more (M remaining)`、`Show more (N)`、上下文圆环 `aria-label`）。
- **2. 输入框改用方案 B 类官方柔和微浮起 + 清除官方拟物按钮冷白顶边（`1014931`）**：
  - 移除 `.surface-composer` / `#antigravity.agentSidePanelInputBox` 聚焦态硬碳黑 `#3D3D3A` 实线外框及废弃的 `--ag-seal-*` / `--ag-wax-seal-hover` 变量，改用 `padding: 1px !important; border: 0 solid transparent !important;` 与 6 个方案 B 柔和微浮起变量 `--ag-composer-{frame,card}-elev{,-hover,-focus}`（常态/悬停/聚焦平滑递进，`composerWaxSeal: off` 锁定常态，零 `inset #FFFFFF` 反光）；搜索框 `--ag-input-focus-border` 柔和化为暖灰（浅色 `#A4A196` / 深色 `#67655E`）。
  - 针对 `body[data-agy-theme] .agy-sidebar-raised`（含「+ 新建对话」`[data-testid="new-conversation-button"]`）及 `body[data-agy-theme] [data-slot="toggle-group"] > button[data-pressed]`（含亮/暗 `:hover`）强制 `box-shadow: none !important` 并补 `1px solid var(--border)` 扁平细边，消除官方硬编码 `inset 0 1px 0 #FFFFFF` 顶边亮白线。
- **3. 恢复输入框 4px 外托环 + 5px 淡描边对齐 2.38.0 积雪脊（`a4c4e22`）**：
  - 经本机 2.38.0 `compiled_tailwind.css` 与 `main.js` 坐标核实，冬季积雪脊画布固定落在 `.surface-composer` 外框上方 `-5px`（两端圆角半径 `26px = 21px + 5px`），`.voice-glow-ring` 亦按 `inset: -4px` 贴合；据此在浅/深色 `--ag-composer-frame-elev{,-hover,-focus}` 中补回 `0 0 0 4px var(--ag-composer-tray-bg)` 外托环与 `0 0 0 5px rgba(...)` 极淡外描边，使积雪脊严丝合缝坐落在托环顶边，内卡保持零 `inset` 冷白反光。
- **验证状态**：新增 `tests/v238.test.mjs`（静态审计 + 真实 Chrome DOM 回归），`npm run check`、`npm run test:unit`（`172/172`）、`npm test`（`235/235`，0 失败 / 0 跳过）全绿，并在本机 Antigravity `2.38.0` 上完成热更新与 `install.mjs verify` / `doctor` 全绿实测。

## 融合内容

1. 保留上游 2.31.1 的新增行为：大小写兜底词典查找（精确匹配优先、避免误译小写标识符）、对话轮次跳转/历史加载动态标签、侧栏 `data-active=""` 状态、Node 22 SQLite 实验性警告处理。
2. 保留上游昼夜主题、输入框/指标胶囊布局、SQLite 增量指标、翻译隔离与热重载清理机制。
3. 严格对齐 Anthropic 设计规范重构字体体系与 UI 视觉规范：
   - **字体体系**：补齐 `Anthropic Serif` / `Anthropic Serif Display` / `Anthropic Sans` / `Anthropic Sans Display` / `Anthropic Mono` 的 `300/400/500/600/700` 静态字重与真斜体（`italic`）映射（保留上游可变 Web 字体优先）；西文与数字严格遵循 Anthropic 三族及纯西文回退，中文统一优先回退 `PingFang SC`；打字输入框（Lexical / `textarea` / `input` / 占位符）、快捷键 `<kbd>`、实时指标胶囊与悬浮面板统一回归 `Anthropic Sans`（指标配 `tabular-nums` 等宽数字），首页欢迎语采用 `Anthropic Serif Display`（`400`），代码、路径、Monaco 编辑器与终端严格保留 `Anthropic Mono`，清理非标 `450`/`520` 字重与人工 `text-shadow`。
   - **UI 色彩、表面层级与扁平同心几何**：白天模式全面对齐官方暖羊皮纸色阶（`#F0EEE6` Ivory Medium 侧栏与托盘、`#FAF9F5` Ivory Light 主阅读区与卡片、`#E3DACC` Oat Warm 选中态、`#141413` Slate Dark 主文字、`1px solid #CCCBC8` Stone 细线分割，严守零 `#FFFFFF` 纯冷白）；移除输入框 `1.5px` 暗红蜡封外框与全部悬浮 `box-shadow` 投影，改用扁平纸张层叠与 `1px` 石色/暖墨细边三态过渡；收敛 `#D97757`（悬停 `#C6613F`）陶土色仅作用于发送主按钮，移除工具栏悬停与搜索框聚焦的陶土色装饰；Markdown 正文链接补齐常驻 `1px` 细下划线；圆角体系对齐 macOS HIG 同心梯度与超椭圆连续曲率（`corner-shape: superellipse(1.5)`：主画布/弹窗 `12px`、输入框外框 `12px` → 内卡片 `11px`、气泡/代码块/菜单外框 `10px` → 菜单高亮项 `6px`、侧栏行与搜索框 `6px`、行内代码 `4px`，同时保留底栏 `rounded-full` 胶囊与圆形主按钮纯正弧度）；黑夜模式由冷调碳黑+谷歌蓝重构为 Anthropic/Claude 暖墨黑反色体系（`#141413` Slate Dark 背景、`#191917` 侧栏、`#1F1E1C` 卡片、`1px solid #3D3D3A` 暖墨细边、`#FAF9F5` 暖象牙文字与 `#D97757` 陶土主按钮）。
4. 保留上游全部 1740 个词条，词典扩至 1756 条（忽略大小写及弯直单引号也无重复）。选择性合入 PR 的自然文案与常用操作，保留 `Thinking → 正在思考`、更自然的反馈按钮以及新版本“取消生成”标签。`Turbo` / `Turbo mode` 统一为“完全模式（Turbo）”，避免被理解为单纯加速；工作区外访问警告明确保留凭证、密钥与提示注入风险。 `New` 使用上游新增的上下文规则：操作按钮为“新建”，模型徽标为“新”；不再用静态词条抢先覆盖。
5. 不移植 `--sync-user`。保留已有 `user/` 文件；没有显式配置变更时，`config.json` 的内容与格式均不重写。不再因默认 `inputBoxId` 而删除整组自定义 selectors；上游运行时兼容处理仍在内存中进行。

## 6.1.7-eric.1 选择性融合上游 `v6.1.5..v6.1.7` 与 Antigravity `2.37.0` 适配（2026-12-02）

- **选择性移植上游 `v6.1.5..v6.1.7`（`42d7c06..17cbe58`）中全部 macOS 适用修复与改进**：
  1. **Issue `#57`（`v6.1.7`）：`/btw` 支线提问快照库（`trajectory_type = 22`）Token 去重与标题解析（`core/daemon.mjs` / `core/runtime.js`）**：
     - `TA_CACHE_SCHEMA_REV` 升至 `7`（触发冷热分层缓存安全重建）；`taParseGenMetadataRowToCall()` 在单库解析期拦截 `kv.cascade_id !== dbId` 的克隆父会话记录并回传 `reqId`；
     - `taParseConversationDetailDb()` 读取 `trajectory_meta.trajectory_type` 与倒序 `parent_references`（提取 `forkParentId` / `forkStepIdx`）及分叉后首条 `step_type = 14` 用户提示词摘要（`taExtractUserStepPromptSnippet`）；
     - `queryTokenAnalytics()` 按「主会话 → 子 Agent → `/btw` 支线」优先级维护全局 `seenRequestIds` 去重集，将 `/btw` 正确折叠归属至父主会话且不污染「子 Agent」KPI；前端会话表区分显示子 Agent 与 `/btw` 支线徽标（`含 N 条支线 (/btw)`）及 `支线提问` / `Side Question` 子行标签。
  2. **Sidecar 冷启动 / 升级后双态冷却守卫修复（`v6.1.7` M2 适配至 macOS Sidecar，`core/daemon.mjs` / `install.mjs`）**：
     - 保留 `.cache/cdp-relaunch-guard.json` 隔离存储边界，新增按通道隔离（`byChannel`）与双态冷却：`promoteToHost()` 确认非 iframe 主窗 CDP 连通后写入 `cdpConfirmedAtMs`，已确认接力的防抖冷却由 `60s` 降至 `8s`（且确认后至少 `3s` 稳定期），未确认仍严格维持 `60s`，并增设单通道 5 分钟最多 3 次硬熔断与冷启动窗口内暂缓（`defer`，不永久拉黑新 PID）；
     - `install.mjs` `runRelaunch()` 同步写入按通道隔离的 `manual-cli-relaunch` 冷却记录，与 Sidecar 自动接力共享状态。
  3. **可选 `Amark` 插件 v2 零耦合桥接与产物右键修复（`v6.1.5` `a030488` / `v6.1.6` `a76455e` / `v6.1.7` `17cbe58`，`core/daemon.mjs` / `core/runtime.js`）**：
     - 复用既有 `amarkFocusWatchers` 维护 `focus/_theme_bridge_caps.json` 实时能力信标（`version: 2`，支持 `user/config.json` `enabled: false` 与守护进程退出时自动清理）并监听 `_create_chat_request.json`；
     - 前端（仅在 `boot.amarkInstalled` 时挂载，未安装仍零监听、零全局变量）补齐 `ensureAmarkOpenInAuxPane` 与 `createConversationFromAmark`，采用同步 `ClipboardEvent('paste')` + `ev.defaultPrevented` 根治 Lexical 提示词双次粘贴；
     - 修复文件胶囊右键「用 Amark 打开」：优先从 `/c/<uuid>` 提取主会话 ID、改用 `window.__ag_ensure_amark_aux_pane` 避免被宿主 `brain/` 产物预览截胡，并恢复 `.md` 文件的「在编辑器中打开」共存菜单项。
  4. **语音录制条红标豁免与最大化副栏悬浮框底部避让（`v6.1.5` `a231ebd`，`core/theme.css`）**：
     - 为输入框底栏 / `.border-b` 规则中的 `span`/`svg` 补齐 `:not(.text-red-500)`，保留语音录制红标原色；
     - 将 `.agy-floating-composer-host` 统一上抬至 `bottom: 36px !important`，避让副栏插件底部状态栏。
- **跳过（未带入）的上游变更**：
  - 跳过 `v6.1.5` `a231ebd` 中的全部 `:not(:has(> .agy-floating-composer-shelf-wrap:not([data-open="true"])))` 规则（本分支已于 `6.0.6-eric.1` 通过零 `:has()` 方案根治展开态悬浮框顶部圆角）、全部 `.agy-floating-composer-*` `box-shadow` 立体阴影规则及 `21px` 圆角覆盖（严守 Anthropic 暖纸零 `:has()`、零 `box-shadow` 与 `12px/11px` 同心圆角规范）；
  - 跳过上游 `/tmp/ag-cdp-relaunch-guard.json` 路径及全部 Windows/WSL/Linux 相关逻辑。
- **Antigravity `2.37.0` 全量汉化升级、术语统一与动态规则补齐（`core/i18n.json` / `core/runtime.js`）**：
  - 词典由 `2,397` 条更新至 **`2,474` 条**（新增 `81` 条 2.37.0 静态文案、移除 `4` 条旧版高误伤碎片词条 `when working in this project.` / `to have the agent generate a plan.` / `to be installed.` 等，精修 `95` 条 P0/P1/P2 译文；零重复键、零大小写与弯直引号碰撞）；
  - 按审阅口径统一核心术语：`Settings → 设置`（避免与 macOS 系统设置撞名）、`Side Panel → 侧面板`、`Folders → 文件夹`、`Conversation → 对话`、`Credentials → 凭据`、`Mention → 提及`、`Sidecar` 保留英文（`Sidecar 视图` / `Sidecar 已禁用` / `与蜂群 Sidecar 断开连接，正在重试`）、两条模型配额用尽提示统一为 `该模型的配额已用尽。`；
  - 清理 `SWARM_FRAME_ONLY_DICT` 中与主词典重复的 `30` 个键，将统一译文（如 `Blocked → 受阻`、`Not started → 未开始`）收拢进 `core/i18n.json` 并让 `RE_SWARM_CHIP_TIP` 走统一 `dictLookup()`；
  - 新增 `17` 条 2.37.0 动态规则（覆盖插件市场搜索、插件/应用空结果、`Retry loading sign-in for <name>`、`N tools · sign in for more`、`Sign in to <name>`、MCP 工具开关与鉴权提示、浏览器滚动像素增量、`Nd Nh Nm Ns left` 倒计时、语音麦克风提示、附件上传/重试，及严格按 2.37.0 `data-testid` 作用域限定的附件 `Remove <item>` 与 `[data-testid="voice-error-tip"]` 内拆分子节点 `to use Voice.`）。
- **Antigravity `2.37.0` 底部配额阈值对齐与官方 Plugin Themes Day-0 预适配（`scripts/build-themes.mjs` / `themes/*.json` / `core/theme.css` / `core/daemon.mjs` / `install.mjs`）**：
  - 底部配额胶囊琥珀预警阈值由 `<= 25%` 调整为 `<= 20%`，与 Antigravity `2.37.0` 原生 `View Usage`（`<= 20%`）一致；
  - 新增零依赖生成器 `scripts/build-themes.mjs`（支持 `--check` 漂移检测），基于 `anthropic-design/tokens.json` 确定性生成 `themes/parchment-light.json`（`Anthropic Parchment`）与 `themes/parchment-dark.json`（`Anthropic Slate`），包含完整 18 个 `seeds` 与 18 个 `syntax` 键并通过 `agy plugin validate --strict` 校验；
  - `install.mjs` 在注册 Sidecar 插件时同步落盘 `<pluginDir>/themes/*.json`（保持 `plugin.json` 无多余 `themes` 字段，卸载时干净移除），`pack` 确定性打入 `themes/` 与 `scripts/build-themes.mjs`，`doctor` 输出 `hosting.sidecarPlugin.themes` 状态；
  - 修复 `modules.theme: false` 下 `9` 处控件 CSS 孤儿 `--ag-*` 变量泄漏并清理 `2` 处死变量，调整 `core/daemon.mjs` 为先裁剪 `stripThemeCssIfDisabled` 再运行 `optimizeCssForBlinkBuckets()`，并新增 **Zero-CDP Idle Gate**（全部注入模块关闭且无有效 `user/custom.{css,js}` 时抑制 `cdpAutoRelaunch`，为官方放开 Plugin Themes 门控后的无感减熵做好准备）。

## 6.1.4-eric.1 选择性融合上游 `v6.1.4` 与 `model-dispatch` 外部 CLI 状态只读联动（2026-12-01）

- **选择性融合上游 `v6.1.4`（`42d7c06`）全部 macOS 适用改进（跳过 Windows DirectWrite 与莫兰迪/草墨石砚/幽林深色预设 CSS 块）**：
  1. **Token 消耗分析离线参考 API 估价与零延迟跟随说明气泡（`core/daemon.mjs` / `core/runtime.js` / `core/theme.css`）**：
     - 透传 `user/config.json` 可选 `tokenPricing` 自定义单价覆盖；内置 2026 年 Anthropic/Gemini/GPT-OSS 离线参考费率表（`taResolveModelPricing` / `taEstimateFactCost` / `taFormatUsd`）；
     - KPI 首卡右侧新增双行竖长参考估价胶囊，按模型/配额池列表升级 `13:7` 黄金双栏与 5/4 列 `subgrid` 并展示估价明细，热力图悬浮卡追加参考 API 估价；严格遵守暖纸克制规范（估价文字采用暖墨/静谧灰而非 Clay 陶土色）；
     - 新增 `#ag-ta-cursor-tip`（暖墨底 `rgba(20, 20, 19, 0.94)` + 暖象牙字 `#FAF9F5`，零投影、纯 `translate3d` 跟手）替代原生 `title`，并统一四栏文案为「等效成本 / 总 Token 数 / 净增消耗 / 调用次数」；
  2. **主页弹出零迟滞优化与 CSS 选择器二期深挖减税（`core/runtime.js` / `core/theme.css`）**：
     - 消除主窗口路由切换翻转 `<html data-ag-page-type="home|chat">` 触发的全树重算，主页输入框顶栏改由 `div.agy-home` 锚定；
     - 在冷样式表 `#ag-ui-widgets-settings` 还原 `[role="dialog"] .select-text` 的无衬线继承，清零剩余 `[class*=]` 子串扫描并拆分底栏选择器；
     - `modules.perfShield` 扩展覆盖 `.agy-sidebar-row`（不含 `box-shadow`）与 `2.36.0` `[data-split-sized]` / `[data-peek-surface]` 动画让帧（含 `deferredRouteMountAfterAnim` 与 `FAST_EXCL_TAGS` 跳过集）；顺手将社区插件标记 `[data-agy-ext-root]` / `[data-agy-powertools-root]` 加入 i18n 隔离盾；
  3. **可选 `Amark` 插件零耦合静默联动（`core/daemon.mjs` / `core/runtime.js`）**：按需探测 `~/.gemini/config/plugins/amark/plugin.json`，未安装时零监听、零全局变量、零菜单项。
- **本分支原创：`model-dispatch` 外部 CLI（Codex / Claude Code）只读状态联动（`modules.externalCliStatus`，默认 `true`）**：
  - `core/daemon.mjs` 仅只读监听 `~/.gemini/antigravity/plugin_data/model-dispatch/state.json`（mtime 缓存 + `fs.watch` 200ms 防抖 + PID 存活/10 分钟心跳防僵尸，无文件或空闲零开销）；
  - `core/runtime.js` + `core/theme.css` 在有活跃或 5 分钟内刚结束的外部 CLI 任务时，于底部胶囊内联展示暖纸极简状态徽标（运行中 Clay 小圆点，空闲 0 像素占位），悬浮详情卡底部追加最多 4 条任务摘要（引擎/角色、阶段、耗时、工具/文件/Token 与最新动作或报错）。

## 6.1.3-eric.2 应用内热升级 Stage B 竞态根治（2026-11-30）

- 根治应用内 OTA / 本地热更新在 Stage A → Stage B 期间偶发被常驻旧版守护进程 2.5s tick 反向覆写旧版本头导致 `Stage B live window verification failed` 误回滚的竞态缺陷（`core/daemon.mjs` / `install.mjs`）：
  1. **常驻进程升级期静默与版本头防缝合（`core/daemon.mjs`）**：新增 `getProcessBaseVersion()` 与 `isDiskCoreVersionMismatched()`，扩展 `readActiveUpgradeLock()` 返回 `startedAtMs`；`sync()` 与 `rebuildBundleIfNeeded()` 在检测到 `updateUpgradeInFlight || readActiveUpgradeLock().active || isDiskCoreVersionMismatched()` 时直接让权跳过重打包与重注入，杜绝旧进程用内存旧 `BASE_VERSION` 拼接磁盘新代码覆盖窗口；
  2. **Stage B `--once` 预清旧常驻进程（`core/daemon.mjs`，向前兼容旧版升级者）**：新增 `stopStaleDaemonsBeforeStageBVerify()`，在 `RUN_ONCE` 检测到活跃 `stage-b-verify` 锁时，于注入前温和停止 `mtime <= lock.startedAtMs` 的旧常驻守护进程并短等其退出，确保从无锁守卫的旧版（如 `6.1.2-eric.1` / `6.1.3-eric.1`）升级时也能一次命中新版本；
  3. **Stage B 复验兜底与按时间戳精准交接（`install.mjs`）**：`acquireUpgradeLock()` 保持稳定 `startedAtMs`；`stopRunningDaemonProcesses({ onlyOlderThanMs })` 跳过 Sidecar 已自动拉起的新版 PID；Stage B 首次验真若仍被漏网旧进程覆写，先停旧进程等待 `250ms` 再补注复验一次，确认仍失败才回滚。
- 验证状态：已完成 `npm run check`、单元测试 `157/157`、全量 `217/217` 自动化测试（含 `tests/v613.test.mjs` 新增热升级竞态防御回归单测，0 失败 / 0 跳过）及 `node install.mjs pack` 确定性打包校验。

## 6.1.3-eric.1 选择性融合上游 `v6.1.3`（设置弹窗状态机与 Base UI `2.36.0` 生命周期加固，2026-11-30）

- 完整移植上游 `v6.1.3`（`ac203f2..89f2f7c`）全部前端稳定性与生命周期加固（不涉 Windows/WSL/Linux、莫兰迪皮肤、词典或守护进程逻辑，省略本分支不存在的 `clearWarmupPollTimer`）：
  1. **Base UI `2.36.0` 关闭态识别与 `#ag-ui-widgets-settings` 冷样式表精准休眠（`core/runtime.js`）**：
     - 新增 `SETTINGS_OPEN_MODAL_SEL` 排除 `[data-closed]`、`[data-ending-style]`、`[inert]`、`[aria-hidden="true"]`、`[hidden]`，同步收紧 `SETTINGS_SURFACE_SEL` 与 `syncSettingsAppearanceUpdateDot()`；
     - 新增全局 `settingsSurfaceAttrObs` + `observeSettingsSurfaceCloseAttrs()`，确保即使关闭 `modules.tokenAnalytics: false`，纯外观模式关闭设置弹窗后也能立即休眠 `#ag-ui-widgets-settings`。
  2. **Token 统计状态机「DOM 单一事实源」防抢占与快筛（`core/runtime.js` / `core/theme.css`）**：
     - 移除 `syncSettingsModal()` 末尾用闭包 `tabActive` 反向覆写 `modal[data-ag-token-tab-active="1"]` 的路径，DOM 未挂载激活属性时自动回收悬空 `tabActive`；关窗时强制清理残留激活属性、隐藏面板并关闭设置冷样式表；
     - 将原生设置正文滚动容器 `[data-ag-native-settings-scroll="1"]` 纳入 `MODAL_FAST_SKIP_SEL` 首位，阻断「对话管理 → 展开明细」等正文重绘触发无意义重入与误跳；补齐 `isOwnTokenMutation()` 避免紧急挂载期自我触发；
     - 修复搜索过滤态下 `__ag_ta_prev_active_nav === ''` 无法感知 Tab 切换的盲区，并在 `core/theme.css` 为 `#ag-token-analytics-panel` 补齐 `flex: 1 1 0%; min-height: 0;` 防止 Flex 布局下滚动区溢出。
  3. **全屏抽屉（`modalFullScreen`）与窄屏挂载解耦、陈旧闭包清理与后台降级（`core/runtime.js`）**：
     - 拆分 `findNavMountTarget()` 与 `findRightContentMountTarget()`，支持侧栏抽屉未展开时先挂载右侧面板、抽屉展开后补采基准导航项；新增 `isModalContainerClosed()`、`findMobileSettingsDrawer()`、`closeMobileSettingsDrawerDeferred()` 与 `clearPendingOpenTokenTab()`，点击抽屉内入口或切回原生项时自动收起移动抽屉；
     - 导航点击与捕获监听器改用实时 DOM 查询，放行侧栏折叠按钮（`[data-testid="settings-sidebar"] button.hover\:underline`）；`window.__ag_open_token_analytics_tab()` 前置校验 `[data-testid="settings-button"]` 与内容挂载点并将超时收紧至 `1200ms`；`scheduleModalSync()` 在 `document.hidden` 下改走 `16ms` 定时器降级并在卸载时正确清理。
- 验证状态：已完成 `npm run check`、单元测试 `156/156`、全量 `216/216` 自动化测试（含 `tests/v613.test.mjs` 2 项静态与本机 Chrome DOM 回归测试，0 失败 / 0 跳过）及 `node install.mjs pack` 确定性打包校验；仅更新本地仓库源码与测试，未自动改动宿主安装目录或推送远端。

## 6.1.2-eric.1 AGY 原生 Sidecar 托管、应用内双源热更新、冷启动自动接力与 `v6.0.7..v6.1.2` 选择性融合（2026-11-29）

- **自研架构升级（超越上游 LaunchAgent 常驻模型，macOS 专属）**：
  1. **AGY 原生 Plugin Sidecar 托管（免常驻 `LaunchAgent`、零外部 Node 依赖，`install.mjs` / `core/daemon.mjs`）**：
     - 默认 `node install.mjs install` 将守护进程注册为 Antigravity 原生插件 Sidecar（`~/.gemini/config/plugins/antigravity-parchment-theme/sidecars/theme-bridge/{bridge.mjs,sidecar.json}`），无需编辑 `~/.gemini/config/config.json`，按「先落盘 `plugin.json` / `bridge.mjs` → 再原子重命名 `sidecar.json`」消除毫秒级热发现竞态，并自动退场旧版 `com.antigravity.theme` / `com.antigravity.customfont` LaunchAgent；
     - 由 Antigravity 内置 `Antigravity Helper`（`ELECTRON_RUN_AS_NODE=1`，Node `24.x` + 原生 `node:sqlite`）随宿主自动拉起与退出，不再常驻独立系统后台进程；保留 `--legacy-launchd` 回退开关，`doctor` 新增 `hosting` 字段展示托管模式与日志路径。
  2. **冷启动 / 客户端升级重启无 CDP 安全自动接力（`modules.cdpAutoRelaunch`，`core/daemon.mjs` / `install.mjs`）**：
     - 客户端通过 Dock、聚焦搜索或自动更新（`--updated`）在无 `--remote-debugging-port` 下启动时，Sidecar 立即启动并启用 4 重安全守卫（无 CDP 标志、常规冷启动 `≤30s` / 升级重启 `≤45s` 窗口、忽略 0 字节且经 `1.5s` 双采样确认会话目录无持续 `-wal` 增长、`.cache/cdp-relaunch-guard.json` `60s` 冷却防循环），通过 detached `install.mjs relaunch-handoff` 校验主进程 PID、温和 `SIGTERM`（最长等 `12s` 覆盖宿主内置 `5s` LS 关闭超时、不强杀）、清洗 `ELECTRON_RUN_AS_NODE` 后以 `/usr/bin/open -a` 补齐 `--remote-debugging-port=0` 接力重启，省去双应用图标，且升级 AGY 后自动续接换肤；另提供手动 `node install.mjs relaunch` 子命令，支持 `modules.cdpAutoRelaunch: false` 关闭。
  3. **应用内双源一键热更新（GitHub Releases + 本地源码仓热同步，`install.mjs` / `core/daemon.mjs` / `core/runtime.js` / `core/theme.css`）**：
     - 基于上游 `v6.0.7` PR #54 + `v6.1.1` PR #55 适配本分支：支持「设置 → 外观」更新行、更新内容抽屉、导航红点、SemVer 2.0 比较（`alpha < beta < rc < eric < release`）、24 小时低频被动检测、3 阶段事务热升级（`.cache/upgrade.lock` + `core.prev` 备份 + Stage B 实机版本强校验与失败自动回滚 + Sidecar 优雅退出自动重拉）、`coreUpdateBundle` 失败自动回退 `fullBundle` 及 Zip-Slip / 符号链接 / 包名校验；
     - 新增本分支专属**本地源码仓热同步**：安装时自动记录 `.cache/source-repo.json`（也支持 `user/config.json` `updateSourceDir`），守护进程实时比对源码与已装 `core/` 的 SHA-256，检测到改动即在 AGY 外观卡片亮起「同步本地仓库」一键原地热同步（CLI：`node install.mjs upgrade --from-local <dir>`）；
     - 升级 `install.mjs pack` 为固定 `2026-01-01T00:00:00Z` mtime 的确定性打包，单次产出完整包 `dist/antigravity-parchment-theme-v*.zip`、精简热更新包 `dist/core-update-v*.zip` 与 `dist/latest.json`；严格对齐 Anthropic 暖纸/暖墨零投影规范（零 `#FFFFFF`、零 `box-shadow`、`#D97757` 仅限主 CTA 按钮）。
- **选择性融合上游 `v6.0.7`（`59c97a3`）与 `v6.1.2`（`0156832`）macOS 核心优化**：
  1. **6 表生命周期惰性拆分、Blink 哈希桶优化器与性能护盾（`v6.1.2`，`core/daemon.mjs` / `core/runtime.js` / `core/theme.css`）**：
     - 前端 `<style>` 由 3 表细分为 6 表：`#ag-font-faces`、`#ag-custom-fonts`、`#ag-custom-fonts-dark`（浅色态 `disabled=true` 零规则开销）、`#ag-ui-widgets`、`#ag-ui-widgets-settings`（仅设置弹窗期激活，关闭 `220ms` 后自动禁用）、`#ag-ui-widgets-ctxmenu`（仅自绘右键打开期激活，关闭 `150ms` 后禁用）；`--cleanup-only` 与 `enabled: false` 完整卸载全部 6 表无残留；
     - `core/daemon.mjs` 新增纯 macOS `optimizeCssForBlinkBuckets()`，在严格保持 CSS 特异度与 `@layer base` / `@media` 完整的前提下展开末尾 `:is(...)` 进入 Blink ID/Class 快速哈希桶；
     - 移植 `modules.perfShield`（默认 `true`，隐藏窗口暂停无限动画、`aux-pane-split` `500ms -> 200ms` 并附 `window.__ag_is_pane_animating` 延迟胶囊重排）与 `modules.perfShieldContain`（默认 `false` 可选实验 containment）、零回流指标胶囊宽度缓存（`borderBoxSize` WeakMap）及 `WeakRef` + 复合键 `focusin` 短路。
  2. **`2.36.0` UI 细节修复、社区插件隔离盾与 `2,397` 条词典（`v6.0.7`，`core/i18n.json` / `core/runtime.js` / `core/theme.css`）**：
     - 合并 `139` 条 `2.36.0` 增量词条至 `2,397` 条（零重复、零大小写与弯直引号碰撞），新增 `MENU_SCOPED_SHORT_WORDS`（`File` / `Zoom` 仅在按钮/菜单/导航内翻译，不误伤正文）、`No settings match "..."`、`Hide non-admin (N)`、浮动输入框评论/附件量词前缀（` 条评论` / ` 个附件`）及 `— restore split view` 属性翻译；
     - 新增 `@layer base` 气泡内联代码与 `.md-code-surface` 暖纸底色覆写（在 CSS Cascade L5 中稳压 Tailwind v4 `@layer utilities` 的 `!bg-background/70`）、浮动输入框同心圆角（`22px`/`18px`）、设置顶部搜索框跳出 Token 统计死锁修复（点选项/`Enter` 退出，点 `Clear search` 保持）及 `[data-ag-plugin-ui]` / `[data-ag-no-i18n]` / `[data-ag-sb-ui]` / `[data-ag-quota-ui]` 社区插件汉化隔离盾。
- 未带入上游 `v6.1.0` 的 `meadow`/`forest-night` 莫兰迪新肤、7 槽配色切换器、Google Sans Flex 及全部 Windows/WSL/Linux 代码。
- 验证状态：已完成 `npm run check`、全量 `214` 项自动化测试（含 `tests/v612.test.mjs` 新增 8 项单测与真 Chrome DOM 测试，0 失败 / 0 跳过）、`node install.mjs pack` 确定性打包实测，以及 macOS Antigravity `2.36.0` 实机验证（成功由旧 LaunchAgent 平滑迁移至 AGY 原生 Sidecar `host=sidecar`、`dictCount: 2397`、`coreIntegrity.clean: true`，并实测 `Cmd+Q` 退出后正常点击官方图标冷启动自动接力重启并挂上暖纸皮肤）。

## 6.0.6-eric.1 选择性融合上游 `v6.0.5` + `v6.0.6`（2026-11-28）

- 选择性移植上游 `v6.0.5`（`e52ca77`）与 `v6.0.6`（`b318277`）中适用于 macOS 专版的核心修复与双语增强（PR #47 `Leaving Soon` 已于 `6.0.4-eric.1` 合入，本轮零重复）：
  1. **Review / Diff 虚拟化代码行防误译、祖先去重热恢复与全局观察器提速（Issue #50 / PR #51，`core/runtime.js`）**：
     - 将 `.view-lines, .code-line .line-content, .code-line .token` 纳入 `DEFAULT_EXCLUDE_I18N`、`CONTAINER_IMMUTABLE_EXCLUDE_SELECTOR` 与 Markdown 内嵌属性守卫（利用本分支 `runtime.js` 自动合并机制覆盖自定义 `selectors.excludeI18n`，不污染配置来源区分）；
     - 升级重注入且处于中文态时，对已打开 Diff 视图的 `.code-line .line-content, .code-line .token, .view-lines` 做祖先去重 `restoreAllTranslations` 原位还原英文代码标识符；
     - 将 `.monaco-diff-editor, .view-lines, .code-line` 同步补入 `APPEARANCE_SKIP_SELECTOR`、`METRICS_DOM_SKIP_SEL` 与 `MODAL_FAST_SKIP_SEL` 三处全局 `MutationObserver` 快速短路列表。
  2. **Electron 原生右键菜单 IPC 钩子 `REV=3` 与自绘右键用户词典覆盖穿透（`core/daemon.mjs` / `core/runtime.js`）**：
     - `PRELOAD_CM_HOOK_REV` 升级至 `3`：引入 `reqId` nonce 握手防并发串包（主世界监听兼容旧数组与 `{ reqId, items }` 双协议，并移除冗余 `MODULES.i18n === false` 门禁，修复初始英文切中文后右键未译问题）；`cmHookUnsupportedEndpoints` 由永久 `Set` 升级为「连续 2 次零命中才暂停 10 分钟」的 TTL `Map`；
     - 暴露 `window.__ag_lookup_user_override` 让自绘右键浮窗 `contextStrings()` 同样遵守 `user/i18n.override.json` 最高优先级；`CM_SCOPED_DICT` 补 `Standalone: '独立对话'`，`FIXED_SUBMENU_ACTION_IDS` 补齐 4 项 `group-outside*` / `project-outside*`。
  3. **5 项动态用户内容隔离、Swarm `<select>` 防重置与动态正则细节（`core/runtime.js`）**：
     - `DEFAULT_EXCLUDE_I18N` 补入 `[data-testid="coordinator-card-title"]`、`[data-testid="coordinator-card-latest-line"]`、`[data-testid="context-provider-hover-card-title"]`、`[data-testid="ask-question-header-text"]`、`[data-testid="ask-question-option-text"]`；
     - `installSwarmDomShields()` 对 `SELECT`（`#f-channel`）在重写/刷新/清理 `innerHTML` 前后保存并恢复 `.value`；
     - `RE_PCT_LEFT` 兼容 `<1% left`（`c0 === 60` 分流），`RE_USED_LIMIT` 兼容 `less than a minute` 与 `d/h/m/s` 简写，`SKIP_ARIA_LABEL_VALUES` 支持通过 `selectors.skipAriaLabels` 扩展。
  4. **Token 统计面板全界面 `[EN | 中文]` 双语化、`Claude & GPT` 标注与 `gpt-` 思考 Token 识别（`core/runtime.js` / `core/daemon.mjs`）**：
     - 补齐 Token 消耗分析面板全部骨架、指标卡、热力图浮层、模型/场景行、会话表与项目卡的中英双语渲染与切换即重绘（面板级事件监听加 `dataset.agPanelBound` 一次性防重绑保护），配额池统一标注 `Claude & GPT`；
     - `core/daemon.mjs` `parseGenMetadataRow()` 补入 `apiProvider === 31 || apiProvider === 32 || /^(?:claude|gpt)-/i.test(slug)`。
  5. **Antigravity `2.36.0` 实机适配、历史代码瘦身与冷热分层优化（融合版专属）**：
     - **浮动输入框圆角与指标绑定修复（`core/theme.css` / `core/runtime.js`）**：定位并修复 `2.36.0` 最大化侧栏展开态浮动输入框（`.agy-floating-composer-expanded`）因闭合态状态抽屉外层占位 `<div>` 误触发托盘规则而导致 `.surface-composer-card` 顶部圆角被削为 `0px` 与画出多余底线的问题；为 `[data-open="true"]` 抽屉提供独立暖纸托盘样式；在 `resolveBoxCascadeId()` 中显式识别 `[data-testid="aux-pane-floating-composer"]`，使浮动展开框同步显示 `tok/s · TTFT` 与配额；
     - **`2.36.0` 词典扩充至 `2,258` 条与 RTL 逻辑边框（`core/i18n.json` / `core/runtime.js` / `core/theme.css`）**：补齐浮动状态条、`Skipped`、插件 `See more`、组织策略禁用与预付钱包耗尽等 14 条静态词条及 4 条动态规则（零重复与大小写碰撞），`blockquote` 改用 `border-inline-start` 适配 `2.35.0` RTL 标签页；
     - **冗余兼容清理**：移除 `coldBootHealer`（及 `__agRequestHardReload`）、`data-newux-theme` 选择器、`claude-desktop-purewhite` / `vintage-deep` 多余白天预设及 `localStorage` 劫持钩子（仅保留一次性旧值安全清理）；将缩放快捷键兜底精简为中文输入法 + Swarm 子帧转发（移除 60ms 竞态定时器和 `resize` 监听）；精简 `syncCurtainSurfaceColor()` 移除离屏 Canvas 与临时 `<span>` 探针（`runtime.js` 净减 482 行，`theme.css` 净减 72 行）；
     - **无限对话历史冷热分层缓存与独立主题开关（`core/daemon.mjs` / `core/runtime.js` / `core/theme.css`）**：Token 统计磁盘索引拆分为 `token-analytics-cold.json`（`>7d`，热态更新零重写）与 `token-analytics-hot.json`（近 7 天），自动迁移并清理旧 `token-analytics-index.json`，血缘空闲轮询跳过 `>7d` 已确认冷库；新增 `modules.theme`（默认 `true`），设为 `false` 时守护进程与运行时完整剥离主题/字体样式并停止覆盖幕布底色，同时 `#ag-ui-widgets` 控件自动继承原生主题 CSS 变量，可无痛搭配官方 Everforest / Nord 等原生主题使用。
- 未带入上游 `v6.0.5` PR #49 的 Windows + WSL2 9P UNC 退避 / `wslSqliteStagingCache` / 后台预热轮询、Issue #48 的 5 槽配色/跟随系统状态机及 `install.mjs` 字体镜像/跨仓迁移逻辑。

## 6.0.4-eric.1 源码选择性融合与 Anthropic 规范代码轻量化审计（2026-11-26）

- 选择性移植上游 `v6.0.4`（`c345f54..73dc3e9`）中适用于 macOS 专版的核心能力，并对照官方 Anthropic 设计规范对整套样式与运行时做了一次彻底审计与轻量化重构：
  1. **Antigravity `2.35.2` 适配与词典扩充至 `2,244` 条（`core/i18n.json` / `core/runtime.js`）**：
     - 补齐 `2.35.2` 运行期模型选择器解锁后的 3 条提示词条及 13 条原生右键菜单词条（总数 `2,244` 条，零重复、零大小写与弯直引号碰撞）；
     - 升级 `RE_ARIA_MODEL` 解析句号/逗号拼接的运行态提示尾巴（`. Applies to ...` / `, Model cannot be changed...`）；`DEFAULT_EXCLUDE_I18N` 补齐 `[data-testid^="conversation-group-"]`、`[data-testid^="conversation-project-"]` 与 `[data-ag-context-menu]` 防误译隔离。
  2. **Electron 原生右键菜单（`showContextMenu`）跨隔离世界三级免 GC 汉化（Issue #44，`core/daemon.mjs` / `core/runtime.js`）**：
     - 针对左侧会话栏、Monaco 编辑器等走 `window.electronNative.showContextMenu` 的系统原生菜单，通过 CDP 监听 `Electron Isolated Context` 按「`0.3ms` 符号缓存 → `5.9ms` 监听器闭包 `[[Scopes]]` 查找 → 带熔断的 `queryObjects` 兜底」定位 `IpcRenderer.prototype.invoke`；
     - 同步 `CustomEvent`（`__ag_cm_req` / `__ag_cm_res`）握手 + `mergeLabelsOnly` 结构校验仅替换 `label`，保留 `user/i18n.override.json` 最高优先级并跳过用户分组/项目名，切换英文或禁用补丁时自动 `unhook`。
  3. **macOS 精简版仿 Claude 右键浮窗卡片与外部 IDE / 本地浏览器安全桥接（PR #46，`core/runtime.js` / `core/theme.css` / `core/daemon.mjs`）**：
     - 前端彻底剔除 Windows/Linux/日语分支，代码由上游 `1,615` 行精简至 `~680` 行；接管对话正文、代码块（复制代码块）、外链、图片（复制图片/另存图片）、文件胶囊与右侧文件栏（含 `#L10-L20` / `:10:1` 行号解析与访达定位）及输入框，支持 `Shift + 右键` 随时透传原生菜单、键盘方向键导航与按需挂载/解绑关闭监听器；`modules.contextMenu: false` 与 Swarm 子帧自动完整剥离载荷；
     - 守护进程彻底剔除 Windows 注册表 / HKCR / WSL UNC 探测代码，仅保留 macOS `/Applications` 与 `~/Applications` 12 款主流 IDE 轻量探测（5 分钟 TTL 内存 + `.cache/external-editors.json` 磁盘缓存）与无 Shell `execFile` 白名单桥接（`__agOpenInBrowser` 仅放行真实存在的 `.html/.pdf/.svg` 本地文件，`__agOpenInEditor` 仅放行已探测 IDE 并清洗 `ELECTRON_RUN_AS_NODE`，含 `350ms` 节流）；外部中文标题脚本、`spawnSync`/`execSync`/`shell: true` 仍保持严格禁止。
  4. **Anthropic 设计规范全量审计与代码轻量化清理（`core/theme.css` / `core/runtime.js`）**：
     - 清除 `core/theme.css` 残存的 2 处 `:has()` 反向选择器（实现全表严格零 `:has()`）、4 个零引用死变量（`--ag-composer-card-*` / `--ag-seal-home-*`）与 3 个恒为 `none` 的 `--ag-ink-shadow-*` 变量；修复 `#ag-theme-btn-tooltip` 缺少 `transform: translate(-50%, -100%)` 导致的定位偏移 bug 与 `.ag-tt-qcard` 引用未定义 `--ag-radius-row` 拼写 bug；
     - 严格收敛 `Clay (#D97757)` 仅作用于发送主 CTA（和数据热力图色阶）：消除 Token 统计面板中 6 处非 CTA UI 元素的 Clay 误用（侧栏选中图标、筛选栏激活边框、清除链接改为 `1px` 下划线暖墨文字、柱状图选中日期、列表选中行与复选框 `accent-color`）及 1 处冷灰 `rgba(127,127,127)`；
     - 将 Part IV 指标胶囊/悬浮卡/配额卡重构为语义 CSS 变量统一驱动，新增 Anthropic 暖纸/暖墨零阴影同心超椭圆 `.ag-ctx-card` 样式后，`core/theme.css` 整体净减 264 行；将语言切换按钮 tooltip 的 `window` 关闭监听器改为按需挂载/解绑。
- 未带入上游 `v6.0.4` 的 Cloudflare R2 / GitHub Release / 飞书字体自动下载器镜像（`install.mjs` +462 行）及物理分仓变更。

## 6.0.3-eric.1 源码选择性融合（2026-11-25）

- 保留本分支 Anthropic 暖羊皮纸（`#FAF9F5` / `#F0EEE6` / `#E3DACC`）与 Slate Dark 暖墨黑（`#141413` / `#191917` / `#1F1E1C`）视觉体系、`Anthropic Sans/Serif/Mono` + `PingFang SC` 字体栈、零 `#FFFFFF`、零 `box-shadow` 与 macOS 同心超椭圆几何；选择性移植上游 `v6.0.0..v6.0.3` 中适用于 macOS 专版的交互、性能与 Antigravity `2.35.1` 适配：
  1. **三段式样式隔离、单层输入框与零 `:has()` 性能清理（`core/theme.css` / `core/runtime.js`）**：
     - 拆分 `#ag-font-faces`（常驻 `@font-face` 注册表，永不移动）、`#ag-custom-fonts`（主题规则）与 `#ag-ui-widgets`（语言切换、指标胶囊、Token 统计）三段 `<style>`；
     - 输入框外框去内边距、内卡去独立描边，收敛为单层 `1px` 扁平细边并保持 `12px/11px` 同心圆角与顶栏托盘分隔；
     - 移除 `core/theme.css` 与 `core/runtime.js` 中全部 `:has()` 反向选择器；补充侧栏不透明 `--sidebar` 覆盖、工具栏按钮柔和焦点态及暖羊皮纸/Slate Dark 低饱和 `--syntax-*` / `--color-diffEditor-*` 变量。
  2. **设置 → 外观免刷新 `[EN | 中文]` 语言切换与 `2.35.1` 汉化（`core/i18n.json` / `core/runtime.js` / `core/daemon.mjs`）**：
     - 仅在 `.agy-card` 末尾挂载独立 `[EN | 中文]` 切换行，不改动原生 3 枚主题按钮；切换时免重新注入实时翻译/还原全部页面与 Swarm 子帧，并经 `__agSetUiLang` 原子写回 `user/config.json` 的 `modules.i18n`（保留其余字段）；
     - 词典扩至 `2,226` 条（零重复、零大小写与弯直引号碰撞，统一双引号与“任务组”/“浏览器 Agent”术语），完成 `2.35.1` 35 处 Title Case → Sentence case 迁移，补齐子 Agent、步骤计划、面包屑实体防误译、蜂巢图谱动态规则及 Swarm 1.5s 轮询实例级 DOM 防闪烁护盾。
  3. **底部圆环指标胶囊与 Token 统计升级（`core/daemon.mjs` / `core/runtime.js` / `core/theme.css`）**：
     - 默认切换为 `metricsMode: 'compact'`（SVG 圆环进度 + 4 行条形悬浮详情卡，仍支持 `metricsMode: 'full'`），补齐 Claude 合并思考展示、子 Agent/Swarm `step_type = 101` `[Message]` 唤醒轮次口径、`dbFound` 远程 SSH 采样门禁、260ms 悬停意图防误触、自愈订阅重试、DOM 局部观察器与 2-hop 队列合批；
     - Token 统计升级至 `TA_CACHE_SCHEMA_REV = 5`（55 项模型标签映射、合并配额池名为 `Claude`、跳过全零行、Swarm `worker` 归入实际成员名），前端升级为容器查询 `4:3` 布局、CSS `subgrid` 列对齐、定高日期舞台、常驻筛选条与 `ResizeObserver` 溢出渐隐遮罩。
  4. **诊断增强（`install.mjs`）**：`inspectLiveWindow` 增加 `uiLang` 字段；`doctor` 新增 `coreIntegrity.sourceSync` 比对源码仓库与已安装目录的 SHA-256 同步状态。
  5. **底部指标胶囊与悬浮卡模型配额显示（融合版独占，2026-11-25）**：
     - 通过只读遍历页面 React Fiber 发现宿主已有 `retrieveUserQuotaSummary()` 服务（不依赖混淆名、不接触凭据或网络拦截、Swarm 子帧禁用，支持 `modules.quota: false` 关闭），解决客户端运行期间锁死模型选择器导致无法查看用量的问题；
     - 底部指标胶囊右侧以 `1px × 10px` 细竖线衔接极简斜杠格式，常驻显示 Gemini 剩余额度（中文 `5h X% / 周 Y%`、英文 `5h X% / 7d Y%`，空会话可独立挂载；`≤25%` 琥珀预警、`≤10%` 砖红告警）；悬停详情卡底部追加「模型用量 / Model Quota」双列同心卡，并列展示 Gemini 与 Claude & GPT 各自 5h/周余量、4px 进度条及重置倒计时（不侵入设置弹窗 Token 统计）；
     - 采用事件驱动 + 节流刷新（初始化含 `0.8s/2.5s/6s` 重试、新步骤 `3.5s` 防抖、悬停超 `45s` 后台补刷、借既有 3s 巡检满 `120s` 或重置归零补刷，全局 `20s` 最小间隔、单飞去重且 `document.hidden` 静默），并补齐 `tests/quota-pill.test.mjs` 3 项单元与无头 Chrome 回归测试。
- 未带入上游莫兰迪色与 5 槽主题切换器、外观「跟随系统」开关、Google Sans Flex / macOS 润墨、`claude-warm` 预设、Windows/WSL/Linux 代码及 `v6.0.2` Google Drive 字体自动下载器。

## 5.5.5-eric.1 源码同步与实机热更新（2026-11-23 UTC）

- 选择性合入上游 `v5.5.5`（`7cfffb8`）中适用于 macOS 专用融合版的变更：
  1. **`2.34.0` 编排器两处汉化补齐（`core/i18n.json`）**：补齐系统设置「编排器设置」说明文案与聊天模型选择器编排器行悬停提示两处词条，基准词典由 `1,956` 条增至 `1,958` 条（零重复、零大小写与弯直引号碰撞）。
  2. **MIT 开源协议声明（`LICENSE` / `install.mjs`）**：在仓库根目录补充上游 MIT `LICENSE`（保留原版权声明），并将其纳入 `install.mjs` `buildDistZip()` 打包清单。
  3. **版本号同步（`core/daemon.mjs` / `core/runtime.js` / `install.mjs` / `core/manifest.json`）**：升级至 `5.5.5-eric.1` / `20261123-v5.5.5-eric.1`。
- 未带入上游 Windows 与非 LaunchAgent 专属变更：Windows 计划任务 `TimeTrigger` 5 分钟保活与 `doctor`/`install` XML 触发器自检（融合版使用 macOS `LaunchAgent` 原生 `KeepAlive`）、`--keep-alive` 跳过 `rebuildBundleIfNeeded()`（无该轮询路径）、`install.mjs` `detached: true` 后台 `spawn` 固定 `cwd`（无 `detached spawn` / `relaunch` 路径），以及直接写入 `/tmp/ag-theme-daemon.log` 的 `uncaughtExceptionMonitor`/启动日志（延续不直接追加共享 `/tmp` 文件的安全边界，且 `LaunchAgent` 已将 `stdout`/`stderr` 重定向至 `/tmp/antigravity-font-daemon.{log,err}`）。
- 验证与部署结果：三项语法检查、`142` 项单测与 `195` 项全量回归（含新增 `tests/v555.test.mjs` 2 项）全部通过（0 失败 / 0 跳过）；`node install.mjs pack` 生成 `dist/chuanban-antigravity-theme-patch-v5.5.5-eric.1.zip` 并校验 4 个核心文件 SHA-256 及 `LICENSE` 入包。随后执行 `node install.mjs install` 热更新至 `~/.gemini/antigravity/theme-patch`（保留 `user/`、不重启客户端），`verify` 与 `doctor` 实测确认当前运行中 Antigravity 主窗口及 3 个 Swarm 子帧已注入 `20261123-v5.5.5-eric.1-stable-f51d0cce`，`dictCount: 1958`、`hasStyle: true`、`coreIntegrity.clean: true`、`LaunchAgent` 正常运行。未提交、未推送远端。

## 5.5.4-eric.1 源码同步与实机热更新（2026-11-22 UTC）

- 选择性移植上游 `v5.5.4`（`c1e72d3` / PR #28 `83f5451`）中适用于 macOS 专版的 Token 统计全链路加速、归因校准、前端交互与 CSS 层叠优化：
  1. **Token 统计 SQLite 增量引擎与磁盘持久化（`core/daemon.mjs` / `install.mjs` / `.gitignore`）**：
     - 合并重复的 Protobuf 解码器为 `parseProtoAll(buf, tolerant)` 并统一复用于指标与统计；`taResolveStepLookup` 改为二分查找；
     - `steps` 查询通过 SQL `CASE` 跳过 `step_type = 132` 冗余 `step_payload` 溢出页（保留完整 `metadata` 与 `step_type = 14/101` 所需内容），0 调用空库直接短路；近 24h 活跃库保留 `_inc` 状态，按 `WHERE idx >= ?` 配合冻结行 `len` 与前 24 字节 `hex` 锚点增量重读尾部（Undo 改写历史行时自动回退全量重算，并清理上游冗余的 `aRow.headHex === undefined` 校验）；
     - 新增带 `TA_CACHE_SALT` 算法指纹的 `.cache/token-analytics-index.json` 单飞异步原子磁盘缓存（损坏或盐值不匹配自愈、`--safe-mode` 豁免、`force === 'hard'` 全量重算、2 秒防抖落盘；10 分钟空闲 GC 同步重置磁盘加载标记与 IPC JSON 缓存）；`install.mjs uninstall`（含 `--target-dir` 沙箱）自动清理 `.cache/`，`.gitignore` 忽略 `.cache/`；
     - 将 `memory` 归因收窄为工具名 `memory_*` 或工具 JSON 入参路径（`Path`/`TargetFile`/`File`/`path`/`file_path`/`uri`）匹配 `MEMORY.md`/`knowledge`/`memories`，消除正文误判；合入 `2.34.0` Orchestrator 规划时间线归因（`step_type = 14/101` + `exit_plan_mode` + `Orchestrator (...)` 标签格式化）；修正 `taClassifyModelPool` 中 `usedClaude` 优先度并补齐 6 条新模型映射；IPC 回包升级为缓存化 `JSON.parse("<escaped>")`，为 `runTokenAnalyticsQuery` 的 `.finally()` 补 `.catch(() => {})`。
  2. **前端视图模型缓存、防粘滞浮层与表格防溢出（`core/runtime.js` / `core/theme.css`）**：
     - 时间窗新增「今日」（`data-range="1"`）并在切换范围时自动清理越界 `selectedDate`；支持 `Shift+点击刷新` 触发 `'hard'` 重算，已有数据刷新时仅置灰按钮不闪清面板；缓存 TTL 调至 60s 并结合 `__ag_last_metrics.sig` 变化及弹窗关闭 >3s 重开自动刷新；
     - 引入 `taCalcDateRangeBounds`（含跨午夜时钟校正）、`cachedBaseVm` + 预置 `_searchHay` 的 `baseSessions` 与 `80ms` 搜索防抖；热力图浮层改为按需挂载/卸载 6 个全局监听器（未悬停时为 0）并按格子坐标居中定位，滚动/滚轮/缩放/失焦/`Escape`/移出即关；`modalObs` 消除数组展开并将重扫条件收窄为 `tabActive && !panel.isConnected`；沿用本分支单事件委托与 `ag-ta-num-font`；
     - `core/theme.css` 将输入框三态改为「具体会话基础层 + 首页高特异度覆盖」，消除 3 条 `:not(:has(...))` 反向子树匹配（完整保留 1px Stone/Cloud Dark/Slate 扁平细边与零阴影）；补齐会话表列宽省略、悬停横向滚动条与 `#ag-ta-tooltip` 隐藏去延迟，保持暖纸/暖墨与零纯白规范。
- 未带入上游约 450 行 Windows WSL2 异步探测（`wsl.exe` / `reg query Lxss` / `inspectWin32WslProbeDemand`）、UNC 退避回填、WSL P9 SQLite 基库复用缓存、`EPERM/EBUSY` 重试循环及暗红蜡封样式；`core/i18n.json` 本版无改动。
- 验证与部署结果：三项语法检查、`140` 项单测与 `193` 项完整回归（含 `tests/v554.test.mjs` 3 项，覆盖真实 `node:sqlite` 与本机 Chrome 无头合成 DOM）全部通过（0 失败 / 0 跳过）；`node install.mjs pack` 打包并校验 4 个核心文件 SHA-256。随后按用户要求执行 `node install.mjs install` 热更新至 `~/.gemini/antigravity/theme-patch`（保留 `user/`、不重启客户端），`verify` 与 `doctor` 实测确认当前运行中 Antigravity 主窗口及 3 个 Swarm 子帧已注入 `20261122-v5.5.4-eric.1-stable-6219e2de`，`hasStyle: true`、`coreIntegrity.clean: true`、`LaunchAgent` 正常运行。未推送远端。

## 5.5.3-eric.1 源码同步与精简边界（2026-11-21 UTC）

- 先将此前本机工作区 `5.5.2-eric.1` 提交为独立基线（`52993c9`），再选择性精简融合上游 `v5.5.3`（`0aec663`）：
  1. **`2.34.0` 界面漂移修复与性能清理**：`core/theme.css` 补齐三层浏览器打孔 `:not([data-has-three-layer-browser-hole="true"])`、内嵌面板改为自身属性 `:not([data-has-browser-hole="true"])`、行内文件胶囊（`[data-uri^="file:"]` / `[data-uri^="vscode-"]` 等）恢复 `Anthropic Mono` 与 i18n 不可变排除，非文件 `.inline-pill` 恢复 `Anthropic Sans`（不引入 Google Sans Flex 可变轴）；清理多处末尾 `*` 通配符并收窄输入框底栏选择器。
  2. **词典扩充与动态翻译增强**：`core/i18n.json` 新增 80 条至 1,956 条（零重复、零大小写与弯直引号碰撞，统一「任务组」「转为独立对话」及模型分流描述）；`core/runtime.js` 新增 `…` ↔ `...` 双向兜底、无括号模型努力度后缀（限定控件上下文）、`Quote`/`Comment` 交互控件上下文门禁、`SWARM_FRAME_ONLY_DICT` 增量状态短词，以及 i18n 观察器自写入短路、祖先去重后再判阈值（`1500` / `120`）、指标胶囊 RAF 布局合批、`scheduleRouteCheck` 防抖与 `darkColorSchemeMql` 缓存；Swarm 子帧跳过设置守卫、`resize` 与指标逻辑。
  3. **守护进程空闲轮询优化**：`core/daemon.mjs` 在 `BrowserWatcher` 在线时的非心跳拍（5/6 拍）跳过 `/json/list` HTTP 轮询，按 `fullScannedChannels` 精确清理失效缓存，仅对 `page` 绑定/同步指标；`noMetaPending` 为超过 5 分钟仍无元数据的空库增加自动退出机制。
  4. **精简版设置弹窗「Token 统计」Tab（PR #25）**：
     - 后端复用既有 `getDbStatByPath()` / `textDecoder` 并剔除全部 Windows/WSL UNC 代码（仅保留 macOS 临时目录与大小写合并），保留只读 SQLite 异步分片扫描（每 8 库/16ms 让出事件循环）、10 分钟空闲缓存回收及 Swarm/禁用态载荷裁剪；
     - 前端采用事件委托与数据驱动切换器替代循环逐项绑定，剔除未用死代码，保留零噪声设置弹窗定向观察器与 `cleanupTokenAnalyticsDom()` 无损清理；
     - 样式按融合版 Anthropic 规范重写（浅色 `#FAF9F5`/`#F0EEE6`、深色暖墨黑 `#141413`/`#1F1E1C`、`1px` 细边、零 `#FFFFFF` 与零 `box-shadow` 投影、同心圆角与 `Anthropic Sans` 等宽数字），篇幅较上游缩减逾半；不自动改写 `user/config.json`。
- 未带入上游 Windows 保活（`PT5M` / `--keep-alive` / `lockfile`）与 `.lnk` 自愈、M2 冷启动自动重启相关预筛/死端口穿透、中文标题外挂 `stale_inode` PID 门控、Google Sans Flex 外链去重与 macOS 润墨规则。
- 验证结果：三项语法检查、`138` 项单测与 `190` 项完整回归（含 `tests/v553.test.mjs` 5 项，使用本机 Chrome 无头合成 DOM 与真实 `node:sqlite` 临时库）全部通过（0 失败 / 0 跳过）；`node install.mjs pack` 打包并校验 4 个核心文件 SHA-256。本轮仅更新源码与隔离测试，未修改本机已安装目录、未重启守护进程、未推送远端。

## 5.5.2-eric.1 源码同步与 macOS 专版收敛边界（2026-11-20 UTC）

- 选择性移植上游 `v5.5.2`（`aadfc54ac4e0bf54ff24ffe3f251fae33cc7fee1`）的四项 macOS 可用改动，不是全量合并：
  1. **macOS 稳定 Node 软链解析（#20）**：`install.mjs` 新增 `resolveStableNodeExecPath()`，对 Homebrew `Cellar` / keg-only `node@22`/`node@24` 及 `fnm` 默认别名经 `fs.realpathSync` 核验同一实体后写入 `LaunchAgent` plist，并在 `doctor` 输出 `node.serviceExecPath`。
  2. **Browser 级 CDP 事件驱动目标发现（#21）**：`core/daemon.mjs` 优先读取 `DevToolsActivePort` 第 2 行 `browserWsPath`（兜底 `/json/version` 且校验回环地址与端口），订阅 `Target.setDiscoverTargets` 监听 `Target.targetCreated` / `targetInfoChanged` / `targetDestroyed`；支持 0 窗口菜单栏驻留保活、`attachingTargetIds` / `destroyedWhileAttaching` 并发清理、`syncStartMs` + `attachedAt` 防竞态误杀、`fallbackPort` 外部 Chrome/Edge/Brave 过滤、`PENDING_RETRY_DELAYS_MS = [30, 50, 100, 200]`、`modules.cdpEventDiscovery: false` 开关及 `config.json` `port` 别名。**不带入上游 M2 冷启动自动重启**。
  3. **冷启动过渡文档防误判 `non_host`（#22）**：`HOST_PROBE_EXPRESSION` 将 `about:`、`chrome-error:`、`data:` 判为 `'pending'`；`isSkippedNonHost()` 结合本地全 URL 变更失效、标题含 `Antigravity` 后 150ms 快速解封与有上限退避复检。
  4. **`syncChuanbanPreset()` 表面同步签名短路**：`core/runtime.js` 引入 `window.__ag_style_rev` 与 `window.__ag_last_surface_sync_key`，避免弹窗滚动锁修改 `body` 属性时重复调用 `syncCurtainSurfaceColor()` 触发 `getComputedStyle`。
- **彻底去除 Windows / WSL / Linux 客户端与服务支持**：
  - `core/daemon.mjs` 移除全部 WSL2 UNC 发现与退避逻辑、Windows `tasklist`/PowerShell WMI PID 校验、`node:child_process` 导入及非 macOS 路径/词典分支；
  - `install.mjs` 移除 Windows `.NET ZipFile` 打包、CRLF 自愈、VBS/`schtasks`/`HKCU\Run`/注册表字体/`WM_FONTCHANGE`、`spawn` 导入及 Linux `systemd`/`fc-cache`；对全局 `install`/`rollback`/`uninstall` 与 `install-fonts` 强制校验 `process.platform === 'darwin'`，同时保留 `--target-dir` 沙箱、`doctor --target-dir`、`pack`、`build-manifest` 与测试在 Linux CI 运行；
  - `core/runtime.js` 移除 `syncWinTitleBarOverlay()` 及非 macOS 缩放快捷键分支；`core/theme.css` 移除全部 `html[data-ag-os="win32"]` DirectWrite 规则与纯 Windows 系统回退字体名（`Segoe UI`、`Microsoft YaHei*`、`Consolas`）；
  - `core/i18n.json` 保留全部 1,876 条静态词条（含 ~10 条 WSL/Windows 界面词条），以便与上游词典对齐。
- **中文文案复核与代码清理**：
  - 按 `humanizer-zh` 原则逐项核对 `core/i18n.json` 与 `core/runtime.js` 动态文案，修正 64 条静态译文及 4 处动态模板（修正 URL 读取误译为“文件读取”、移除未在原文出现的“匿名/与提示音/插入/实时/旗舰/内置/编排模型”等增译、修正“以出于法律原因”“法律援助”“无法正常运作”“提升为主对话”“对其产生影响”“方可”等翻译腔，统一“账号”“套餐”“MCP 服务器”“Google Drive”“多方案择优（Best of N）”“暂无受阻项/暂无阻塞项”与双引号样式），保留全部 1,876 键与 `translation-review.json` 已审条目不变；同步精简 `README.md` 与 `SKILL.md` 中的宣传性用语。
  - 代码优化：`install.mjs` 移除死代码 `ALLOWED_ORIGINS`、`inspectJsoncRootObject()`、`ensureArgvRemoteDebugging()`，提取共享 `httpGetLocalJson()`；`core/daemon.mjs` 移除死函数 `getDbSignature()`，复用 `setBoundedMap()`、`readPortInfo()` 与 `httpGetLocalJson()`；`core/runtime.js` 移除死函数 `extractCascadeId()`，预计算输入框选择器、消除 `ensureMetricsPill()` 重复 `resolveBoxCascadeId()`、`isExcludedElement()` 合并非排除节点的两次 `closest()` 遍历为一次、属性 `MutationObserver` 仅更新变更属性并跳过缺失属性；`core/theme.css` 去除重复 `local('Anthropic Serif Web Text Light')`、16 处未引用阴影/边框变量并合并重复菜单项排版规则。
- 未带入上游 Windows SuperTTC 卡顿修复/退订、Google Sans Flex 外链清理与暖夜按钮观察器（本分支不存在对应代码）；v5.5.1 TDZ 修复本分支已于 `5.3.0-eric.1` 完成。
- 验证结果：三项语法检查、`134` 项单测与 `185` 项完整回归（含 `tests/v552.test.mjs` 8 项）全部通过（0 失败 / 0 跳过），`node install.mjs pack` 生成并校验 4 个核心文件 SHA-256。随后按用户明确指令对本机 `~/.gemini/antigravity/theme-patch` 执行了热安装与 `LaunchAgent` 更新。

## 5.5.0-eric.1 源码同步边界（2026-11-19 UTC）

- 选择性适配上游 `b3bc3b05afbef244c8cadae08ed04a7bbdb71b1c` 的 Antigravity 2.33.0 变更，不是全量合并。新增无 `data-newux-theme` 的几何、输入框与侧栏选中态选择器；现有宿主识别已支持裸 `data-agy-theme`，无需放宽来源门禁。
- 保留全部 Anthropic/PingFang 字体、离散字重、无文字阴影、暖纸/暖墨色值与圆角声明。不采用上游 Google Sans Flex 外链/字体注入、AgSarasaUI 映射、macOS 润墨或新配色。
- 新增 70 条汉化至 1876 条，既有 1806 条逐字保留；不可撤销浏览数据清除、麦克风异常、支线插入及设置流程时态保持原义。
- 2.33.0 不再默认开放本地 CDP。改进诊断，区分端点可达、陈旧端口文件、未运行、运行未带标志、标志存在但端点不可达、无法枚举进程。端点可达不等于认证宿主；注入/宿主检查另行验证。端口值严格限定 1–65535，拒绝非数组或非 200 的目标列表。
- **不移植 M1/M2 或 relaunch**：无自动退出/杀进程/重启、无 `--force` 重启、无快捷方式改写、无历史启动器删除、无默认 `cdpAutoRelaunch`。不再在安装时默改旧 `argv.json` 以假定开启端口。仅报告显式启动建议；实际开启本地调试、启动客户端和部署仍须另行授权。暂不扩张 Windows/Linux 的进程诊断，无法可靠识别时报告 unknown 而非假绿。
- 用户称已退出客户端仅用于明确此次源码工作不需中断会话；本轮没有启动客户端，没有执行真实安装、服务变更、注入、远程发布或改写配置。既有多分屏代次/回执、软预算、冷启动默认关闭和外部标题脚本隔离保持不变。
- 最终三项语法检查、129 项单测和 178 项完整回归全部通过（0 失败/0 跳过）。新增 9 项安装器/诊断、6 项汉化与 3 项选择器/安全测试；浏览器使用临时无头 Chrome 合成页面，没有打开真实客户端。13 个仓库用户/已安装核心及用户文件哈希不变；安装版仍为 5.3.0-eric.2。端点检查属于启发式本机诊断，实际客户端启动/注入体验及 Windows/Linux 实机尚未验收。

## 5.4.3-eric.1 源码同步边界（2026-11-18 UTC）

- 选择性移植上游主线 `0af9c2e95fb2d50f311eadad67a6604e95b1b201`（manifest/changelog 为 5.4.3，提交标题含 rc3），包含已合并的 PR #17。此前主线 `6b3783d` 已评估；不是全量合并。
- 支持多分屏、`/btw` 支线提问与子 Agent 侧栏各自绑定指标；空草稿不继承主会话数据，悬浮内容与观察器按面板隔离，窄栏按实际指标宽度折行。保留旧主胶囊 ID 供诊断/用户扩展使用，诊断增加 `pillCount`。单窗口最多订阅 12 个会话。
- 融合版额外加固异步订阅/导航/版本代次检查和逐会话渲染回执，旧 DOM 读取或旧推送不能覆盖新订阅，无渲染器不能当作推送成功。单目标串行合并同步，每批共享 45 次 DB 打开/60ms 软预算、目录索引快照和轮转顺序；预算耗尽延后，不清空已有指标。预算不跨窗口共享，不能中断单次阻塞文件/SQLite 调用，目录枚举也不是硬时限。
- 新增 50 条静态汉化至 1806 条，旧 1756 条逐字保留；补齐模型思考档位、退出码等动态文案与历史对话标题隔离。冷启动初始脚本大小快照避免 HEAD 探测污染，但实验性自动重载仍默认关闭，保留草稿/焦点/交互及令牌复检。
- 暖纸/暖墨、Anthropic/PingFang 字体、圆角与自定义配置均保留；不带入上游新深色预设切换/写回、标题外挂执行和复制修复命令，也暂不带入后台日志截断（需另行文件所有权/符号链接安全验证）。先前未验证的 Windows/WSL 大改仍不带入。
- 仅本机源码与隔离测试；不安装、不重启后台、不注入或刷新真实客户端，不推送。真实 Antigravity 2.32.2、多窗口与 Windows/WSL 实机不在本轮验收范围。
- 最终三项语法检查、113 项单测及 160 项完整回归全部通过，0 失败/0 跳过。新增 29 项：13 项 daemon（含临时只读 SQLite）、7 项安装器/词典、8 项真实 Chrome 合成 DOM 浏览器测试及 1 项冷启动资源判定单测；修订旧测试适配新多面板语义。没有安装依赖；浏览器使用临时无头资料，没有连接真实客户端。13 个仓库用户/已安装核心及用户文件哈希保持不变，安装版仍为 5.3.0-eric.2。

## 5.4.2-eric.1 源码同步边界（2026-11-17 UTC）

- 选择性移植上游宿主指纹门禁与 Swarm 宿主明暗同步，避免把普通本地网页预览当作 Antigravity 界面。宿主指纹是减少误注入的识别启发式，不是对恶意网页的安全认证。
- 保留 Eric 的暖纸/暖墨、字体、圆角、全部 1756 个词条及此前逐项择优的动态文案。Swarm 使用当前融合版配色，而非上游的新暖夜预设。若 CDP 未提供父窗口标识且存在多个同通道窗口，安全退回原生/系统状态，不猜测父窗口；真实多窗口同步仍待实际使用验证。
- 不引入新的外观按钮和配置写回，不覆盖 `user/`；没有配置写入竞态可由本轮新功能触发。BOM 与对象校验只用于配置读取。未引入大规模 Windows PID/权限与 WSL2 双轨读取更改，留待对应平台验证。
- 安装器诊断逐个识别真正宿主，避免首个预览页被误作工作区；不可读页面不当作已验证宿主，`verify` 无目标或未注入不再返回成功。诊断来源匹配拒绝 `localhost.evil` 等前缀冒充。
- 仅修改本机源码与隔离测试，不安装、不重启后台、不注入或刷新当前 Antigravity，不改远端。已安装皮肤仍为 5.3.0-eric.2。实机行为与 Windows/WSL 不在本轮验收范围内。
- 最终三项语法检查、93 项单测和 131 项完整隔离回归均通过（0 失败、0 跳过）。新增 28 项检查覆盖非宿主预览、加载/导航竞态、重注入与停用、父窗映射、缺失回调重试、系统跟随、明暗双向切换、配置 BOM/异常对象与宿主诊断。使用现有 Node/Playwright 与已安装 Chrome 的临时无头资料，没有安装依赖；默认 Playwright 浏览器缺失，显式 `CHROMIUM_PATH` 后完整通过。

## 5.3.0-eric.2 汉化择优复审（2026-11-15 UTC）

- 重新对照上游与 eric.1 的 **32 个同键分歧和 16 个补充词条**，不再以旧译优先。逐项保留/采用/改写结果记录在源码仓库 `translation-review.json`；另修复双方共有的 13 处说明，最终 43 条静态译文改变，仍为 1756 键，无缺失和大小写/弯引号冲突。
- 统一 Agent、对话、Artifact、审阅/批准/确认的含义。Turbo 保留“完全模式（Turbo）”而非速度宣传；四个静态权限选择标签与动态无障碍标签一致。文件夹权限不偷换为工作区，文档审阅不增译成“生成工件时”。完整保留查看/编辑、凭证/密钥、提示注入与其他漏洞利用风险；严格模式详情链接不再丢失。
- 遥测提示保留将来时，AI 点数 overages 译为“超额使用”而非容易误解的“抵扣”，不添加免费或具体计费承诺。默认设置文案、配套网站与应用昵称不擅增设备或本地范围。
- Thinking/Running 持续态与 Thought/Worked 完成态分开，中文时长保留“不到 1 秒/分钟”；入队立即发生、本轮结束后发送。Swarm 的 Threads 译为任务组，未完成不等于进行中；受阻、已终止及等待响应方数量按实际语义处理，专属短词仍限定 Swarm 帧。
- 指标标签明确主会话与子 Agent 分列，显示模型上下文容量，不再将其说成已验证的压缩触发阈值。macOS 用废纸篓，Windows/Linux 用回收站，平台默认先合并，个人词典覆盖始终最后生效。
- 保留全部视觉和安全边界，未修改 `user/`。三项语法检查、73 项单测、103 项完整隔离回归全部通过；新检查覆盖全部审计条目、权限标签一致、动态时态/队列、Swarm 帧隔离、平台词典覆盖和指标术语。本次源码复审不等于已执行热更新；真实部署另行取得确认。

## 历史 5.3.0-eric.1 同步边界（2026-11-15）

- 新增 110 条 2.32.1 静态词条，总计 1756 条，保留全部 1740 条上游键和原有有意选择的译文。保留 Turbo“完全模式”与凭证/密钥/提示注入警告；不修改 `user/` 模板或已安装用户文件。
- 合入动态上下文窗口与显式 `contextLimitOverride`、缓冲输出 `Hold` 指标、子 Agent 血缘统计和渐进汇总、WSL 慢路径退避；指标来自本地只读 SQLite，不发送到外部服务。同步中显示并非最终总量，实际 Windows/WSL 仍未实测；同步文件系统调用的耗时预算不是硬中断。
- 保留字体/真斜体、PingFang、暖纸暖墨、同心圆角及 Clay 仅主按钮的设计。新增 PDF SDK 变量仅在已启用皮肤的 body 范围生效，子 Agent 徽标采用中性暖灰而非上游蓝色或陶土装饰。
- 未合入中文标题外挂的 inode / lsof / ps 健康探测，也不显示依赖外挂的警告。上游新增探测并不等于移除了旧的自动执行：其启动/周期流程仍可能调用 Python `patch --auto`；本版整个外部脚本调用链均不带回。
- 实验性 `coldBootHealer` 仍默认关闭，保留上一版严格门禁；`--sync-user`、强制扩张来源白名单均未恢复。回滚仍完整校验 manifest、哈希、大小与路径，隔离目标不会操作真实自启/客户端。
- 修复上游自定义上下文上限首次启动的缓存 TDZ、显式/数组 UNC 路径退避遗漏、迟写及修正子会话血缘、临时 stat 失败误删关系。Markdown 控件属性例外区分默认规则与用户显式排除，并保留原始载荷来源；关闭皮肤时取消旧 metrics RAF，防止指标胶囊被重建。
- 主胶囊的上下文/速率仍表示主会话最新调用，子 Agent 输入与次数单列；累计输出才显示主+子合计。指标窗口是元数据报告值，不是保证实际压缩触发点。每拍 45 次 DB / 60ms 为各阶段软预算，不保证端到端 60ms，也不能中断一次阻塞的文件系统/SQLite 调用。
- 本轮仅同步源码和隔离测试，不安装、不重启守护服务、不注入或刷新真实客户端。此前 5.2.0-eric.1 已在另行取得确认后热更新，此处历史开发记录中的“未安装”仅描述当次源码阶段。

## 5.2.0 同步边界

- 合入上游 5.1.7 至 5.2.0 的 130 条新增词条及合适的译文修订、2.32.0 MCP/本地克隆动态模板、弯引号查找、Win32 缩放与原生标题栏、WSL 懒探测、PowerShell 数组修正和回滚/隔离目标改进。保留当前融合版相对于 5.1.6 上游有意选择的 54 条译文，包括 Turbo“完全模式”和凭证/密钥/提示注入警告；没有采用把权限模式叫作“极速”的译法。
- 完整保留 Eric 的字体/真斜体/字重、PingFang 顺序、暖调配色与同心圆角；仅补 Windows 可变字体别名及限定在 Windows 的轴值兼容，并重置代码/路径/编辑器/公式的轴值。
- 不带回 `--sync-user`，仓库 `user/` 模板不变。回滚只作用于 core，要求完整 manifest、SHA-256、字节数及安全文件路径，先验证 staging 再替换。任何实际替换的旧 core 都先原样快照并核对前后指纹；损坏/手改 core 的隔离快照不进入自动回滚，也不覆盖最后有效 core.prev。显式 `--target-dir` 不修改宿主调试端口、wrapper 或服务，不用 `--register-service` 绕过隔离。
- 上游冷启动自动强刷默认开启且异步回退保护不足。本版实验性 `coldBootHealer` **默认关闭**，只有显式布尔 `true` 才启动。加强上下文验证、请求 token、首页/前台/草稿/编辑焦点/IME/交互/弹窗/运行态与重注入失效检查；去除 daemon `Page.reload` 与不安全延迟回退，由请求页面最后同步复查再普通 `location.reload()`。这不保证强制绕过缓存，也不代表真实客户端草稿或跨窗状态已完全验证。
- 本轮只更新本地源码并进行隔离测试，不安装、不刷新实际客户端、不修改已安装皮肤，不发布或触发远端 CI。

## 5.1.6 同步边界

- 合入 2.31.2 的 Swarm 协作子帧、编排模型/超高思考档位动态汉化、原生缩放去重、抽屉浏览器透明保护与 LaunchAgent 启停竞态修复。
- 保留全部本地 Anthropic 字体、PingFang 中文优先回退、暖纸/暖墨色阶、扁平表面与 macOS 同心连续圆角；没有恢复上游的冷白/碳黑配色和 Slab 输入框字体。
- 显式 `user/config.json.allowedOrigins` 仍是完整覆盖（包括 `[]`）；只在未配置时使用含 Swarm 的默认来源，不把默认来源强行加回用户白名单。
- 原生幕布颜色桥接调用客户端 `setThemeColor`，会持久化应用主题色（`app_storage.json`），并非只改内存。禁用时尝试还原原生颜色；不写应用包或运行外部标题脚本。
- 此次仅同步和测试仓库源码，不安装、重启或操作正在使用的 Antigravity；实机体验按用户要求留待使用中发现问题再处理。

## 外部脚本边界

上游守护进程在 macOS 会检查 `~/.gemini/antigravity/scripts/antigravity-zh-title-patch.py` 是否存在，并定期以 `patch --auto` 执行。该脚本不在仓库中，不受 `core/manifest.json` 校验，且守护逻辑以应用内 `language_server` 二进制文件的变化作为再次执行依据。

本分支移除这条自动执行路径，也不查找或运行该外部脚本。脚本内容未被审阅，不能断言它恶意或确认其具体修改；这里只避免主题守护进程自动执行仓库外代码。若另行需要中文标题二进制补丁，应作为独立功能审阅、备份并取得授权。

`user/custom.js` 仍是用户主动维护的扩展点，具有页面 JavaScript 权限。try/catch 只隔离异常，并非安全沙箱。只使用信任的代码；`verify --safe-mode` 可跳过用户扩展层。真实安装仍会配置主题系统自启，2.33.0 的 CDP 调试启动须另行授权，本次开发没有执行真实安装或修改客户端。

## 可复现检查

运行时仍为零 npm 依赖；开发测试需要 Playwright 和 Chromium：

```bash
npm ci
npx playwright install chromium
npm run check
npm run test:unit
npm test
node install.mjs doctor --target-dir .
node install.mjs pack
```

`tests/typography.test.mjs` 包含字体静态回归与明/暗模式计算样式夹具。`tests/integration.test.mjs` 包含词典/manifest、安全边界、实际翻译函数单元测试、浏览器翻译隔离/热重载，以及安装文件/配置/备份保留。安装器测试使用临时目录和 VM，将系统服务、CDP、子进程与应用探测替换为 stub，不进行真实安装。

浏览器夹具不能替代真实 Antigravity 的 DOM、已安装字体、系统服务与实时数据库验收。`doctor` 的 `coreIntegrity.clean` 只证明文件与 manifest 一致，不能据此宣称客户端注入成功。

## 历史 5.3.0-eric.1 开发验证记录（2026-11-15 UTC）

- `npm run check` 通过三项语法检查；`npm run test:unit` 66 项通过；完整 `npm test` 96 项通过，0 失败、0 跳过（完整数包含单测）。复用 Node 24.13.1、Playwright 1.62.1 和已有 Chromium，无依赖安装。
- 新增 13 项 daemon VM/临时 SQLite 测试：真实顶层冷启动、配置变更与载荷来源、context/streamRatio、尾行替换和截断、子孙去重与缓存、仅子库更新、删除/重建、100 子库预算渐进汇总、超过 64 个占位关系、迟写/更正/暂时 stat 失败、UNC 显式及数组路径退避。文件读取限定临时目录，数据库连接断言只读，真实子进程/网络/服务替换为拒绝或 stub。
- 新增 9 项翻译/指标渲染测试：Swarm 专属文案、文本字面保留、默认 Markdown 控件属性、4 类用户显式排除、动态变更/词典覆盖与禁用清理。已有冷启动完整触发链和草稿/多窗口门禁继续通过，仍默认禁用，未做实机刷新。
- 新增 PDF 字体变量作用域、连字、插件标题、暖灰子 Agent 徽标夹具；明暗设计与保护代码/输入区的字体回归继续通过。17 项安装器临时测试包含本次真实 core 字节的安装→回滚，配置字节不变且无宿主副作用。
- 确认原 1646 条译文全部保留，完整覆盖上游 1740 键，总数 1756，原始/大小写/弯直引号均无碰撞；manifest 四文件 SHA-256 和字节数匹配。真实安装目录及 `user/` 在同步前后比对，未修改。
- 全部执行限于隔离夹具，未验证真实 Windows/WSL、字体命中、线上会话或客户端新指标。完整 Git bundle 和恢复验证结果保存在本次本机备份目录；未发布或改远端。

## 历史 5.2.0 开发验证记录（2026-11-14 UTC）

- 通过 `npm run check` 的 3 项语法检查、`npm run test:unit` 的 50 项隔离单测，以及 `npm test` 全部 72 项回归（包含明暗样式与 Windows 轴值的无头 Chromium 夹具），0 失败、0 跳过。复用本机已有 Node 24.13.1 / Playwright 1.62.1 / Chromium，没有安装依赖或操作真实客户端。
- 通过完整词典覆盖、54 条选定本地译文保留、1646 键原始/大小写/弯引号唯一与 4 个 core 文件的 manifest 哈希/字节校验。`user/` 模板和已安装 core/user 文件在更新前后按 SHA-256 比对。
- 安装器 16 项新增 VM + 临时目录测试覆盖普通安装→重装→回滚→卸载全生命周期、缺省字段/CRLF 配置字节保留、selectors、默认全局流程的 stub 行为、自定义目标/符号链接隔离、拒绝绕过隔离、坏 manifest/缺文件/坏哈希/用户备份/链接、复制与 rename 故障、最后有效备份保留、手改/损坏旧 core 原样隔离备份与卸载异常配置恢复。并非运行真实安装器。
- 冷启动 11 项新增 VM/mock WebSocket/fake timer 测试包含 attach→addBinding→HEAD 漂移→binding→指定 execution context→最后同步门禁→reload 完整链，多窗口隔离及草稿/附件/IME/弹窗/运行态/导航/焦点/前后台/热重注入/禁用/存储失败/伪造请求。默认关闭；DOM 无法证明不可见后台任务安全，普通 reload 不保证绕缓存。
- Windows PowerShell 5.1 修复仅静态检查；Windows 原生字体、IPC、任务计划与 WSL 未实测。WSL 同步 UNC 探测的 400ms 预算在调用返回后才计算，不是硬超时。
- 原 main 更新前已生成并验证完整 Git bundle。最终本地提交、恢复校验及日志位于本轮备份目录。未推送远端、触发 CI、安装新皮肤、重启服务或执行真实 Antigravity 验收。

## 历史 5.1.6 开发验证记录（2026-11-13 UTC）

- `npm run check`：三项 JavaScript 语法检查通过。
- `npm run test:unit`：22 项通过；完整 `npm test`：43 项通过、0 失败、0 跳过（包含明暗两套计算样式子测试）。使用本机已有 Node 24.13.1、Playwright 1.62.1 与 Chromium headless shell，仅打开临时夹具页面，不连接真实 Antigravity。
- 通过 manifest 的 4 个核心文件 SHA-256/字节数校验、全部 1500 个上游词条保留及 1524 键大小写唯一检查。保留原融合版 56 条有意选择的翻译；唯一不再保留的静态 `New` 由已测试的上下文动态规则替代。
- 新回归覆盖 2.31.2 编排器/超高档位/限额、New 操作与徽标区分、Lexical 和 Swarm 正文隔离、iframe 入口约束、显式来源白名单、缩放去重/重置/重注入取消、原生主题色失败重试/串行恢复，以及 LaunchAgent 已加载但无 PID 的状态判断。修复了这些边界上的上游逻辑问题；原生主题色调用若永久不完成，恢复队列仍会等待，实机 IPC 行为未在本轮验证。
- 原有 `user/` 模板不变，安装器临时目录测试确认已有配置、自定义 selectors 与备份无损。仓库更新前已保存并验证完整 Git bundle。
- 按用户要求不追加实机测试；没有重新安装皮肤、重启服务、触碰字体/应用包/个人数据，也没有推送或触发远端 CI。已安装版本的升级另行处理。

## 历史 5.1.5 开发验证记录（不代表本次结果）

- 通过：10 组非浏览器回归、三项 JavaScript 语法检查、4 个核心文件的 SHA-256/字节数校验、zip 打包后逐文件校验；确认没有删除上游词典键，`user/` 模板未改动。
- 2.31.1 新增回归覆盖大小写兜底、精确覆盖优先、小写标识符豁免、轮次跳转、历史加载及“没有更早消息”的无障碍标签。
- 浏览器夹具未完成：环境禁止 Chromium 创建进程单例 Unix socket。4 个浏览器顶层测试在启动阶段失败，其中明/暗排版包含的 12 个计算样式子测试未执行。此限制不代表 UI 断言通过。
- 真实 Antigravity、字体与活动 CDP 端口在本环境中均不存在。未执行真实安装、注册自启、修改调试端口或运行外部脚本。
- Node 22/24 GitHub Actions 工作流已随源码准备，但远端发布与 Actions 运行仍待确认。

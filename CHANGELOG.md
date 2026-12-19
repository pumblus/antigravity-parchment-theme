# Changelog

> **说明**：本文件记录 `antigravity-parchment-theme`（macOS 专用分支）的演进摘要，并在下方完整保留上游 **[忒修斯的船板（@Anarcadia）`chuanban-antigravity-theme-patch`](https://github.com/Anarcadia/chuanban-antigravity-theme-patch)** 的历史变更记录。本分支的详细同步边界与测试记录以 [FORK.md](FORK.md) 为准。

## 6.3.19-eric.2（2026-12-19 · macOS 专用 · Antigravity `2.42.0` 全量漏网汉化补全）

- **全量重扫并补齐 `+668` 条静态汉化词条（`core/i18n.json`：`4,654` → `5,322` 条，零碰撞）**：补齐服务端下发的 `Gemini Hydrogen/Helium` 模型说明与 NUX 引导卡片（含 `The precursor to Helium for speed and efficiency`、`Introducing Gemini Helium`、`Neon/Carbon/Argon -> Helium` 分流说明）、Antigravity `2.42.0` `/i18n/en.json` 全量缺失多词 UI 文案（含 `Floating chat input` 及其描述、Chrome 标签页接管、权限审批、Hooks、插件审核、配额账单等）以及 `35` 条安全无歧义状态/动作词；严守零重复、零大小写与弯直引号碰撞、零禁用子串及零康熙部首，继续排除 `Untrust` 等高危裸词。
- **增补 `17` 组 `2.42.0` 高频动态模板规则（`core/runtime.js`）**：新增配额重置时间、上下文窗口占比（置入数字首字符分支）、模型不可用重试倒计时、缩放重置适配、系统默认设备、语音模式计时、Worktree/环境快捷键、始终允许规则、插件环境离线状态、浏览器思考中、本机当前对话标记、恢复环境加载、缓存单价、`Plugin installed:` / `Signed in:` / `Adding plugins from`，并扩展 `RE_ALLOW_PLUGIN_TO` 兼容省略 `plugin` 后缀的句式。详见 [FORK.md](FORK.md)。

## 6.3.19-eric.1（2026-12-19 · macOS 专用 · Antigravity `2.42.0` + `Gemini Helium` 适配、上游 `v6.3.18–v6.3.19` 选择性融合与 `appVersion` 修复）

- **MCP Token Analytics 收录 `Gemini Helium` 与 `2.42.0` 模型标签归并（`mcp/token-analytics/engine.mjs`）**：补齐 `1403`/`1427`/`1537`/`1556`/`1557` 与 `gemini-4-neon-control`、`gemini-(4-)helium*` 映射；新增 `taCanonicalizeGemini4ElementName()` 将去 `"4"` 的 `Gemini Carbon/Neon/Hydrogen/Argon` 归并至同一模型行并对齐 Helium `$1.50/$0.075/$7.50` 参考费率。
- **`2.42.0` 设置侧栏防误翻、`excludeI18n` 扩充、`holiday-snow-overlay` 白名单与 `4,654` 条词典（`core/runtime.js` / `core/i18n.json`）**：新增 `isUserSettingsWorkspaceNav()` 分组头守卫与 `H2` / 顶层 `Voice -> 语音设置` 消歧，单源 `DEFAULT_EXCLUDE_I18N_IMMUTABLE` 新增 `29` 项动态用户内容选择器，PDF 哨兵白名单加入 `[data-testid="holiday-snow-overlay"]`；精筛合入 `166` 条新词条并统一 `9` 条 `Worktree`/`沙盒` 术语（零碰撞）。
- **轻量 `window.nativeStorage` 镜像、官方主题自动礼让、`themeDelivery` 四态诊断、`ctx.injectStyle` 与 `appVersion` 修复**：镜像 6 键恢复 `data-ag-contrast="strong"` 与 `jetski.pluginThemePresetCache.v1` 自动礼让，`doctor` 新增 `hosting.sidecarPlugin.themeDelivery`，暴露 `ctx.injectStyle()`，修复 `agy` CLI 环境下 `ANTIGRAVITY_LS_VERSION=cli-1.6.0` 遮蔽 `Info.plist` `2.42.0` 版本号问题，并在非沙盒 `install`/`upgrade` 自动同步全局已存在的同名 `SKILL.md`。详见 [FORK.md](FORK.md)。

## 6.3.17-eric.1（2026-12-18 · macOS 专用 · 深度精简、上游 `v6.3.17` 融合与 Antigravity `2.41–2.42` 适配）

- **移除已被 AGY 原生替代或冗余的 6 类子系统（`core/{daemon.mjs,runtime.js,theme.css}` 总行数 `19,112 -> 12,803`，精简 `-33.0%`）**：
  - 删除旧底栏胶囊 `inlineHtml`/`tooltipHtml`、子 Agent 谱系索引与 `steps` 查询，仅保留单库 `gen_metadata` 标量「性能」解析（过滤分叉克隆父行）与 `putMetricsById()` 32 项 LRU 缓存上限；
  - 删除 `model-dispatch` 外部 CLI 探测/徽标与 MCP `cli_status` 工具（`mcp/token-analytics/` 仅保留 `open_usage` 与 `query_usage`）；
  - 删除自绘右键菜单（`modules.contextMenu` / `#ag-ui-widgets-ctxmenu`）与外部编辑器/`Amark` 桥接，交还 AGY 原生菜单并保留 `REV=3` 原生 Electron IPC 菜单汉化（6 段样式表简化为 5 段，`cleanupLegacyDom()` 自动清扫历史残留 DOM）；
  - 移除应用内双源 OTA 更新抽屉（升级与 `--from-local` 统一通过 `node install.mjs upgrade` 执行，daemon 仅保留轻量 Upgrade-Lock 退让守卫）及 `--legacy-launchd` 注册路径（Sidecar 为唯一托管模式）。
- **选择性融合上游 `v6.3.17` 与 AGY `2.41–2.42` 汉化对齐**：合入全部 `10` 条 `2.40.1` `excludeI18n` 选择器、`Topic:` / `Message <name>` 作用域规则与词典增补，扩充 `core/i18n.json` 至 **`4,488` 条**（新增 `Preferences`、`Needs review`、`Show/Hide tool arguments`、`Text direction`、作用域限定 `System -> 系统` 及 `Enable`/`Reveal`）。详见 [FORK.md](FORK.md)。

## 6.3.16-eric.2（2026-12-14 · macOS 专用 · Token Analytics 迁入统一官方 MCP App + 双源热同步扩展）

- **Token Analytics 迁出设置弹窗与 CDP 注入，接入统一官方 MCP App（`mcp/token-analytics/`）**：
  - 清零 `core/{theme.css,runtime.js,daemon.mjs}` 内的注入式 Token 统计 CSS/面板/IPC/SQLite 扫描，显著减重注入负载并保留 `cleanupLegacyTokenAnalyticsDom()` 清理历史节点及 `#ag-ui-widgets-settings` 弹窗休眠唤醒修复；
  - `mcp/token-analytics/{engine.mjs,src/server.mjs,src/app.js,src/app.css}` 完整对齐 `TA_CACHE_SCHEMA_REV = 8`：`step_type = 23` 压缩计费、App + CLI 双仓扫描、`All / App / CLI` 范围切换、多日期联合筛选、Gemini 4（2026-12-01）官方费率、`/btw` 支线去重、冷热双层缓存与外部 CLI 探针；工具名均通过 `agy plugin validate --json`（0 error，前缀总长 `<= 64`）。
- **保留应用内双源热更新并同步打包 MCP App（`install.mjs` / `core/daemon.mjs`）**：
  - `pack` 全量包与 `core-update` 包、`inspectSourceSync`、`daemon.mjs` `inspectLocalSourceRepoState()`、`registerSidecarPlugin` 与 `upgrade`（含 `--from-local`）同步覆盖 `mcp/token-analytics/{app.html,engine.mjs,server.mjs}` 与 `mcp_config.json`，并保留 `resolveUpgradeNodeExecPath()` 与 `themes/` Day-0 预适配。详细变更见 [FORK.md](FORK.md)。

## 6.3.16-eric.1（2026-12-14 · macOS 专用 · Antigravity `2.40.0` 适配、上游 `v6.3.11..v6.3.16` 选择性融合与主题拆层）

- **Antigravity `2.40.0` 适配与右键让位（`core/runtime.js` / `core/theme.css` / `core/i18n.json`）**：
  - 适配 `2.40.0` 渲染层右键菜单体系：`onContextMenu()` 对 `Shift + 右键` 与穿透区仅关闭已开自绘菜单并无损放行，消除死点击；
  - `core/theme.css` 补齐 `.agy-scroll-top` 扁平零投影样式，单源 `DEFAULT_EXCLUDE_I18N_IMMUTABLE` 纳入 `[data-testid="sidebar-agent-row-provisioning-status"]`；
  - 词典精筛扩充至 **`4,478` 条**（零重复、零碰撞，保留本分支术语与高危短词防误伤边界），补齐 `2.40.0` 项目设置副标题、内联权限卡及新 UI 文案。
- **选择性融合上游 `v6.3.11..v6.3.16` macOS 核心修复**：
  - **真 O(1) PDF 预览隔离与 Bloom CSS 减负（`v6.3.11`–`v6.3.12`）**：引入静态/动态双层 WeakMap + `pdfSentinelObs`（零全文档 `canvas` 热扫、零强制布局读取），移除 `.pdf-sdk-root` 字体覆写并拆分跨类型 `:is([id=...], .surface-composer)` 选择器；
  - **热升级稳定 Node 路径解析（`v6.3.13`）**：新增 macOS 同公式 Homebrew `realpathSync` 校验与版本管理器回退解析，避免升级 Node 后触发热升级报 `ENOENT`；
  - **Issue #89 三段式拆分权限卡、`CONTROL_SCOPED_SHORT_WORDS` 与 `doctor` 汉化状态诊断（`v6.3.16`）**：兼容 React `#text + <strong> + #text` 权限范围按钮并支持 `[EN | 中文]` 无损往返，`install.mjs doctor` 新增独立 `i18n` 状态段（明确跳过 `v6.3.14..v6.3.15` 侧栏配额卡轮询与蓄水池逻辑）。
- **主题开关细粒度拆层（`modules.themeColors` / `modules.editorialCss`）**：支持独立控制色阶与 Anthropic 排印/扁平几何并向下兼容 `modules.theme: false`，同步升级 Zero-CDP Idle Gate 与 `doctor`/`verify` 主题预期校验。详见 [FORK.md](FORK.md)。

## 6.3.10-eric.1（2026-12-09 · macOS 专用 · Antigravity `2.39.0` 适配与上游 `v6.1.7..v6.3.10` 选择性融合）

- **Antigravity `2.39.0` 全量适配（`core/runtime.js` / `core/daemon.mjs` / `core/theme.css` / `core/i18n.json`）**：
  - **分叉对话标题隔离与实时指标防污染**：隔离 `2.39.0`「Forked from」横幅父对话用户标题按钮（仅译 `Original conversation` / `Open Original conversation` 与 `Open ` 前缀），`core/daemon.mjs` 全量/增量实时指标过滤 `kv.cascade_id !== cascadeId` 的克隆父记录；
  - **2.39.0 零投影补齐、侧栏高亮去陶土色与三类 Shimmer 同步暂停**：扁平化 `.agy-takeover-card`、`.agy-scroll-bottom`、`.compact-tooltip` 与 `.agy-selection-pill` 原生阴影，中和 `[data-testid="sidebar-section-highlight"]` 继承的 Clay 色为暖石中性色，隐藏窗口同步暂停 `.shimmer-text-mask` / `.shimmer-text-track` / `.shimmer-text-content`，显式覆盖 `[data-testid="settings-search-input"]` 暖灰聚焦框并优先命中 `[data-testid="settings-main-scroller"]`；
  - **词典扩充至 `2,848` 条（`+84` 条，零重复与零碰撞）**：补齐 `Request Review` 合并权限预设、本地对话分叉、收件箱延后/唤醒（13 条静态 + 3 条动态规则）、模型/套餐/AI 点数/`relaunching` 重启提示、`Save Image` 与 `Approved Sites` 统一说明、遥测、内联审批卡片、13 条语音评价标签及全部 14 条内置技能说明（上游 8 条 + 本机 `2.39.0` 新增 6 条）。
- **选择性融合上游 `v6.1.7..v6.3.10`（`17cbe58..bc32b75`）macOS 适用能力**：
  - **单源 `excludeI18n` 与 16 项动态用户内容隔离**：收拢至单一常量 `DEFAULT_EXCLUDE_I18N_IMMUTABLE` 并补齐 16 个 `2.38/2.39` 动态 `data-testid` 及扩展根节点；
  - **Token 统计升级（`TA_CACHE_SCHEMA_REV = 8`）**：更新 Gemini 4 2026-12-01 官方参考费率，补齐 `step_type = 23` 压缩计费与 23 项 `TA_ENUM_ID_INFO` 映射，接入 macOS `~/.gemini/antigravity-cli/conversations` CLI 存储（缺失零成本跳过）并新增 `All / App / CLI` 范围切换与多日期联合筛选；
  - **零 `:has()` / 零 React Fiber 的 `/` 斜杠菜单双行折行**：纯 DOM 特征打标 `data-ag-slash-menu="1"` / `data-ag-slash-item="1"`，窄屏下 2 行截断并兼容 `modules.theme: false`；
  - **右键复制原生兜底与 Amark v3 主题桥接**：聊天选区复制优先 `document.execCommand('copy')` 避免代码块多余空行，移植两阶段 `tryTriggerProjectNewChat()` 与不区分大小写的 `New tab` 兜底，`_theme_bridge_caps.json` 升至 `version: 3` 并原子维护 `focus/_host_theme_state.json`（未装 Amark 零 IO）。
- **i18n 运行时稳定性与译文质检加固**：引入 `replaceTrimmedRegex()` 根治 142 处锚定正则首尾空白漏译，前置 `user/i18n.override.json` 覆盖至全部作用域/上下文规则之前，新增 `SETTINGS_SCOPED_SHORT_WORDS` 隔离 `Tab`/`Strong`/`Fill`/`Narrow`/`Wide`，修复 3 处中英混拼动态规则并精修 8 项导航交叉引用、术语与人称问题。详见 [FORK.md](FORK.md)。

## 6.1.7-eric.3（2026-12-05 · macOS 专用 · Antigravity `2.38.0` 全量汉化与原生小窗性能分区）

- **Antigravity `2.38.0` 全量汉化（`core/i18n.json` / `core/runtime.js`）**：静态词典扩充 `271` 条至 **`2,764` 条**（零大小写与弯直引号碰撞），补全 `2.38.0` 用量、设置、插件市场、审批与上下文面板文案及相关动态规则。
- **方案 B 原生上下文小窗「性能」分区（`core/daemon.mjs` / `core/runtime.js` / `core/theme.css`）**：在 AGY `2.38.0` 原生上下文点击小窗底部追加本机只读 SQLite「性能」分区（生成速度 + 缓存命中率），字号、间距、圆环与亮/暗主前景色标签像素级对齐官方用量区块（`modules.theme: false` 无孤儿变量）。
- **移除旧版底栏胶囊与后台 Fiber 配额轮询（`core/daemon.mjs` / `core/runtime.js` / `core/theme.css`）**：停用后台 React Fiber 配额主动轮询并移除旧底栏指标/配额常驻胶囊，默认 `modules.quota: false`（保留配置字段兼容不报错），配额与上下文回归 AGY `2.38.0` 原生指示器。
- **外部 CLI 空闲隐藏临时徽标（`core/runtime.js` / `core/theme.css`）**：`modules.externalCliStatus` 独立运行，空闲时 0 DOM 占位；仅在检测到本机 `model-dispatch` 外部 CLI（Codex / Claude Code）活跃或 5 分钟内刚结束任务时临时浮现紧凑状态徽标并支持悬停摘要，过期自动隐藏。详见 [FORK.md](FORK.md)。

## 6.1.7-eric.2（2026-12-04 · macOS 专用 · Antigravity `2.38.0` 适配）

- **视觉与圆角体系（`core/theme.css`）**：
  - **全面交回 AGY `2.38.0` 官方原生圆角**：移除对宿主原生 UI（主画布、弹窗、菜单、侧栏、用户气泡、代码块、输入框外框/内卡与浮动胶囊）的全部 `border-radius`、`--nux-*` 与宿主 `superellipse` 覆写，仅保留自家注入挂件的 B 类圆角；
  - **输入框改用类官方 4px 暖纸/暖墨外托环柔和微浮起（方案 B）**：取消聚焦态硬碳黑 `#3D3D3A` 实线外框，改以 `padding: 1px` + `0 0 0 4px` 暖纸外托环 + `0 0 0 5px` 极淡描边与柔和浮起层次（`--ag-composer-{frame,card}-elev*`），严丝合缝承接 `2.38.0` 冬季积雪脊（`-5px` 落点）与 `.voice-glow-ring`，同时彻底去除官方冷白顶边反光；搜索框聚焦边框同步柔和化为暖灰；
  - **清除侧栏「+ 新建对话」与分组按下态按钮顶部亮白边**：清除 `.agy-sidebar-raised` 与 `[data-slot="toggle-group"] > button[data-pressed]`（含亮/暗 `:hover`）硬编码的 `inset 0 1px 0 #FFFFFF` 拟物高光，改为干净 `1px` 扁平细边。
- **Antigravity `2.38.0` 兼容修复（`core/theme.css` / `core/runtime.js`）**：
  - **根治冬季飘雪彩蛋遮挡输入框**：移除 `beforeCard` 的 `:nth-child(1 of ...)` 刷底与底线规则改由外框 `.surface-composer` 统一承托顶部托盘，对托盘控件规则排除 `[data-testid^="holiday-"]` 与 `.pointer-events-none.absolute.inset-0`，并为「隐藏飘雪」按钮补 `box-shadow: none !important`；
  - **放行原生上下文指示器 80% 琥珀预警色**：在亮/暗底栏按钮、`span`、`svg` 及 `:hover` 规则中豁免 `.text-warning` 与 `[data-testid="context-usage-indicator"]`；
  - **PDF 文本层免翻译与观察器快筛**：将 `.pdf-sdk-root` 纳入 4 处 i18n 隔离与观察器跳过选择器，防止英文 PDF 误译与滚动卡顿。
- **汉化修复与词典扩充（`core/i18n.json` / `core/runtime.js`）**：
  - **修复模型思考强度粘连吞空格**：移除 `RE_PURE_ALPHA` 剥离前导空白分支，修复 `Gemini 4 Neon 高` 等全部思考档位的空格显示，并新增触发器 `" High · 1M"` 组合后缀动态翻译；
  - **词典扩充至 `2,493` 条**：新增 `"Minimal": "最低"`、`"Runs in": "运行于"` 及冬季彩蛋、账号隐私、定时自动化、上下文明细与内置浏览器清理等 `19` 条 2.38.0 静态文案（零碰撞），补齐 `[data-testid="context-usage-panel"]` 作用域翻译及 Review 列表 / Hover Card / 上下文圆环 `aria-label` 动态正则。详见 [FORK.md](FORK.md)。

## 6.1.7-eric.1（2026-12-02 · macOS 专用）

- **选择性融合上游 `v6.1.5..v6.1.7`（`42d7c06..17cbe58`）全部 macOS 适用修复（严守零 `:has()`、零 `box-shadow` 与零非 macOS 边界）**：
  - **Issue `#57` `/btw` 支线快照 Token 去重与标题解析（`TA_CACHE_SCHEMA_REV = 7`，`core/daemon.mjs` / `core/runtime.js`）**：单库解析期剔除 `cascade_id !== dbId` 克隆历史记录，聚合期按「主会话 → 子 Agent → `/btw` 支线」优先级全局按 `request_id` 去重，倒序解析 `parent_references` 归属父主会话并提取分叉后首条用户提问摘要，会话表区分展示 `/btw` 支线徽标与「支线提问 / Side Question」子行；
  - **Sidecar 冷启动 / 更新后双态冷却守卫修复（`core/daemon.mjs` / `install.mjs`）**：基于 `.cache/cdp-relaunch-guard.json` 实现按通道隔离与双态冷却（主窗 CDP 连通确认后冷却由 `60s` 降至 `8s` + `3s` 稳定期、未确认维持 `60s`、5 分钟最多 3 次熔断、窗口内暂缓不误拉黑新 PID），解决客户端更新后短时间二次重启撞上冷却锁导致主题掉线；
  - **可选 `Amark` v2 零耦合桥接与产物右键修复（`core/daemon.mjs` / `core/runtime.js`）**：维护 `focus/_theme_bridge_caps.json` 能力信标与 `_create_chat_request.json` 监听、同步 `ClipboardEvent('paste')` 根治 Lexical 提示词双次粘贴、右键「用 Amark 打开」直呼右侧 `aux_pane` 并恢复 `.md`「在编辑器中打开」共存项（未装 Amark 零开销）；
  - **输入框语音录制红标豁免与副栏悬浮框底部避让（`core/theme.css`）**：为 `.border-b` / 底栏 `span`/`svg` 补齐 `:not(.text-red-500)` 保留录音红标原色，并将 `.agy-floating-composer-host` 上抬至 `bottom: 36px`（跳过上游 `:has()` 与 `box-shadow` 规则）。
- **Antigravity `2.37.0` 汉化全面升级与运行时适配（`core/i18n.json` / `core/runtime.js`）**：
  - 静态词典扩充并精修至 **`2,474` 条**（新增 `81` 条 2.37.0 缺失文案、精修 `95` 条 P0/P1/P2 错译与术语不统一、清理 `4` 条旧版高误伤碎片，零重复与零碰撞；统一 `Settings → 设置`、`Side Panel → 侧面板`、`Folders → 文件夹`、`Sidecar` 保留英文与配额用尽文案）；
  - 清理 `SWARM_FRAME_ONLY_DICT` 全部 `30` 个与主词典重复的键，并新增 `17` 条 2.37.0 动态规则（含 `Retry loading sign-in for <name>`、市场/MCP/语音/上传/滚动像素/倒计时，及严格按 `data-testid` 作用域限定的附件 `Remove <item>` 与 `[data-testid="voice-error-tip"]` 内 `to use Voice.`）；
  - 底部模型配额琥珀预警阈值由 `<= 25%` 对齐至 Antigravity `2.37.0` 原生 `View Usage` 标准的 `<= 20%`。
- **AGY 官方 Plugin Themes Day-0 预适配与无主题模式加固（`scripts/build-themes.mjs` / `themes/*.json` / `core/theme.css` / `core/daemon.mjs` / `install.mjs`）**：
  - 新增 `scripts/build-themes.mjs`（支持 `--check`）与确定性原生主题资产 `themes/parchment-{light,dark}.json`（18 `seeds` + 18 `syntax`，通过 `agy plugin validate --strict`），Sidecar 安装/升级自动同步至 `<pluginDir>/themes/` 并由 `doctor` 汇报状态；
  - 彻底清零 `modules.theme: false` 下 `9` 处控件 CSS 孤儿 `--ag-*` 变量与 `2` 处死变量，修正 `stripThemeCssIfDisabled` 先于 Blink 优化器的顺序，并新增 Zero-CDP Idle Gate（全部注入模块关闭且无自定义资产时跳过 `cdpAutoRelaunch`）。详见 [FORK.md](FORK.md)。

## 6.1.4-eric.1（2026-12-01 · macOS 专用）

- **选择性融合上游 `v6.1.4`（`42d7c06`）**：
  - **Token 统计离线官方 API 参考估价与跟手说明气泡**：新增 100% 离线参考估价（支持 `user/config.json` 的 `tokenPricing` 自定义单价覆盖）、暖墨零投影跟手说明气泡 `#ag-ta-cursor-tip`、`13:7` 双栏 `subgrid` 对齐与四栏通俗改名（`等效成本 / 总 Token 数 / 净增消耗 / 调用次数`）；
  - **主页弹出零迟滞与二期 CSS 选择器减税**：移除主窗口 `<html data-ag-page-type>` 翻转改由 `div.agy-home` 锚定、清理剩余 `[class*=]` 子串扫描、补齐 `2.36.0` `[data-split-sized]` / `[data-peek-surface]` 动画让帧、`FAST_EXCL_TAGS` 与跨插件 `[data-agy-ext-root]` 隔离盾；
  - **可选 `Amark` 插件零耦合静默联动**：仅在已安装 Amark 时启用右键「用 Amark 打开」与会话反向聚焦，未安装零开销。
- **新增 `model-dispatch` 外部 CLI 状态只读联动（`modules.externalCliStatus`，默认开启）**：只读消费 `~/.gemini/antigravity/plugin_data/model-dispatch/state.json`，在底部胶囊与悬浮卡中以暖纸极简风格实时展示外部 Codex / Claude Code CLI 的运行阶段、耗时、工具与文件变更摘要（空闲零占位，自带僵尸进程自愈）。详见 [FORK.md](FORK.md)。

## 6.1.3-eric.2（2026-11-30 · macOS 专用）

- **根治应用内热更新 Stage B 偶发版本校验竞态误回滚（`core/daemon.mjs` / `install.mjs`）**：
  - 常驻守护进程在 `updateUpgradeInFlight`、`upgrade.lock` 活跃或磁盘 `core/manifest.json` 版本已领先进程内存 `BASE_VERSION` 时自动静默让权，杜绝 2.5s tick 用旧版本头反向覆写刚注入的新版窗口；
  - 新版 `daemon.mjs --once` 在 `stage-b-verify` 锁期间注入前自动温和清理早于锁时间的旧常驻进程（向前兼容从旧版热升级），`install.mjs` Stage B 补齐停旧进程后复验一次的兜底，Stage C 按 `onlyOlderThanMs` 避免误杀 Sidecar 已拉起的新进程。详见 [FORK.md](FORK.md)。

## 6.1.3-eric.1（2026-11-30 · macOS 专用）

- **选择性融合上游 `v6.1.3`（`89f2f7c`）设置弹窗 × Token 统计状态机与 Base UI `2.36.0` 生命周期加固**：
  - **根治设置页「对话管理 → 展开明细」偶发误跳至 Token 统计**：确立 `modal[data-ag-token-tab-active="1"]` DOM 单一事实源（移除闭包反向覆写路径），将 `[data-ag-native-settings-scroll="1"]` 纳入 `MODAL_FAST_SKIP_SEL` 快筛，并补齐 `isOwnTokenMutation()` 防自触发；
  - **修复 `2.36.0` Base UI 驻留关闭态漏判与冷样式表休眠**：`SETTINGS_OPEN_MODAL_SEL`、`syncSettingsAppearanceUpdateDot()`、`isModalContainerClosed()` 与 `settingsSurfaceAttrObs` 对齐 `[data-closed]` / `[data-ending-style]` / `[inert]` / `[hidden]`，关窗即清理残留状态并休眠 `#ag-ui-widgets-settings`（含 `modules.tokenAnalytics: false` 模式）；
  - **解耦全屏抽屉与窄屏挂载生命周期**：拆出 `findNavMountTarget` / `findRightContentMountTarget`，支持抽屉未展开时挂载面板与切页后自动收起移动抽屉；消除旧 DOM 闭包引用、修复搜索过滤空基准盲区、收紧无入口等待超时至 `1200ms`，为后台隐藏窗口补齐 `16ms` 定时器降级并在 `core/theme.css` 为 `#ag-token-analytics-panel` 补齐 `flex: 1 1 0%; min-height: 0;`。详见 [FORK.md](FORK.md)。

## 6.1.2-eric.1（2026-11-29 · macOS 专用）

- **AGY 原生 Plugin Sidecar 托管（告别常驻 `LaunchAgent`）**：默认 `install` 将守护进程托管为 Antigravity 原生插件 Sidecar（复用宿主内置 Node `24.x` + `node:sqlite`，零外部 Node 依赖、随 AGY 启停），自动退场旧版 LaunchAgent（保留 `--legacy-launchd` 兼容选项）。
- **冷启动 / 升级重启无 CDP 安全自动接力（`modules.cdpAutoRelaunch`）**：无 CDP 启动或客户端更新重启（`--updated`）时，在 4 重安全守卫（冷启动短窗、会话 `-wal` 零活跃写入、PID 校验、60s 冷却锁）全通过后，通过脱离式 `relaunch-handoff`（清洗 `ELECTRON_RUN_AS_NODE`）温和接力补齐 `--remote-debugging-port=0`，升级 AGY 后自动续接换肤且无需双应用图标。
- **应用内双源一键热更新（GitHub Releases + 本地源码仓热同步）**：在「设置 → 外观」新增暖纸风格补丁更新行、更新内容抽屉与导航红点，支持 GitHub Releases OTA（确定性 `core-update-v*.zip` + `fullBundle` 回退 + SHA-256 / Zip-Slip 校验 + Stage B 实机版本验真与失败自动回滚）及本地开发仓库改动一键热同步（CLI：`node install.mjs upgrade [--from-local <dir>]`）。
- **选择性融合上游 `v6.0.7` 与 `v6.1.2` 性能及 `2.36.0` 修复**：升级 6 表生命周期惰性样式拆分（浅色态关闭黑夜表、弹窗/右键表按需激活）、Blink 哈希桶 `:is()` 特异度等价展开优化器、`modules.perfShield` / `modules.perfShieldContain` 渲染护盾与零回流胶囊缓存；补齐 `2.36.0` `@layer base` 气泡代码底色覆写、设置搜索框跳出 Token 统计死锁修复、社区插件 `[data-ag-plugin-ui]` 隔离盾与 `139` 条新词条（总数 `2,397` 条）。跳过 `v6.1.0` 新肤与全部非 macOS 逻辑，详见 [FORK.md](FORK.md)。

## 6.0.6-eric.1（2026-11-28 · macOS 专用）

- **选择性同步上游 `v6.0.5`（`e52ca77`）与 `v6.0.6`（`b318277`）macOS 专版能力**：
  - 合入 `v6.0.6` Issue #50 / PR #51：隔离 Review / Diff 视图 `.view-lines, .code-line .line-content, .code-line .token` 防止代码标识符被误译，支持热注入祖先去重原位还原英文代码，并将 `.monaco-diff-editor, .view-lines, .code-line` 纳入三大全局 `MutationObserver` 快速跳过列表；
  - 合入 `v6.0.5` 原生右键菜单 IPC 钩子 `REV=3`（`reqId` nonce 防串包、10 分钟 TTL 自愈熔断、修复初始英文切中文门禁），补齐 `Standalone` 与 `*-outside*` 侧栏右键，打通自绘右键浮窗对 `user/i18n.override.json` 的最高优先级覆盖；
  - 补齐 5 项动态用户内容防误译选择器、Swarm `#f-channel` `<select>` 防重置、`<1% left` / `less than a minute` / `d/h/m/s` 动态规则与 `selectors.skipAriaLabels` 扩展；
  - 补齐设置弹窗「Token 统计」全界面 `[EN | 中文]` 实时双语渲染与 `Claude & GPT` 池标注，`parseGenMetadataRow` 补齐 `gpt-` / `apiProvider 31/32` 思考 Token 识别（未带入 Windows/WSL2 UNC 退避及 5 槽主题状态机，PR #47 已于 `6.0.4-eric.1` 合入）。
- **Antigravity `2.36.0` 适配与架构精简优化（融合版专属）**：
  - **修复 `2.36.0` 最大化侧栏浮动输入框展开态顶部圆角异常与指标绑定**：排除闭合态 `.agy-floating-composer-shelf-wrap` 及其占位包装层误触托盘规则，恢复展开态 `12px/11px` 同心圆角与打开态托盘分隔线；扩展 `resolveBoxCascadeId()` 识别 `[data-testid="aux-pane-floating-composer"]` 使浮动展开框同步显示 `tok/s · TTFT` 实时指标；
  - **补齐 `2.36.0` 新文案与 `2.35.0` RTL 逻辑边框**：词典增至 `2,258` 条（覆盖浮动状态条、`Skipped`、插件 `See more`、组织禁用提示与预付钱包耗尽提示，配套动态规则），`blockquote` 改为 `border-inline-start`；
  - **历史冗余代码瘦身**：剔除 `coldBootHealer`（含 `__agRequestHardReload`）、`2.33.0` 已废弃的 `data-newux-theme` 兼容层、两套未用白天预设（`claude-desktop-purewhite` / `vintage-deep`）与 `localStorage` 劫持钩子；将缩放快捷键拦截精简为中文输入法 + Swarm 子帧兜底（普通与小键盘交由 `2.36+` 原生菜单），并移除幕布同步的离屏 Canvas / 临时 DOM 探针（核心前端净减约 550 行）；
  - **长历史冷热分层缓存与独立主题开关（`modules.theme`）**：适配 `2.35.0+` 无限本地对话历史，将 Token 统计磁盘缓存拆分为 `token-analytics-cold.json`（>7 天，热态变更零重写）与 `token-analytics-hot.json`（近 7 天），自动迁移旧单文件并在血缘空闲轮询跳过 >7 天已确认冷库；新增 `modules.theme`（默认 `true`），设为 `false` 时剥离视觉/字体 CSS、保留原版主题（如原生 Everforest / Nord）的同时无缝复用汉化、配额、指标、Token 统计与右键浮窗。详见 [FORK.md](FORK.md)。

## 6.0.4-eric.1（2026-11-26 · macOS 专用）

- **选择性同步上游 `v6.0.4`（`73dc3e9`）macOS 专版能力**：
  - 适配 Antigravity `2.35.2` 运行期模型选择器解锁与句号尾巴 `RE_ARIA_MODEL` 解析，词典扩至 `2,244` 条并补齐侧栏自定义分组/项目名防误译排除；
  - 合入 Issue #44 Electron 原生右键菜单（`showContextMenu`）跨隔离世界三级免 GC 汉化（支持 `user/i18n.override.json` 最高优先级与切英文自动还原）；
  - 合入 macOS 精简版 PR #46 仿 Claude 紧凑右键浮窗卡片（`modules.contextMenu` 可关，`Shift + 右键` 透传）及无 Shell `execFile` 白名单外部 IDE（VS Code / Cursor / Windsurf / Zed / JetBrains / Sublime）与本地 `.html/.pdf/.svg` 浏览器预览桥接（彻底剔除 Windows/WSL/Linux 代码，未带入字体自动下载镜像）。
- **Anthropic 设计规范全量审计与代码轻量化**：
  - 清除 `core/theme.css` 残存 2 处 `:has()`、7 个死/冗余变量与冷灰残留，修复 `[EN | 中文]` tooltip 居中偏移与未定义 `--ag-radius-row` 拼写 bug；收敛 Token 统计 6 处非 CTA Clay 误用；重构 Part IV 指标/配额样式为语义变量并新增扁平无阴影 `.ag-ctx-card`，全样式表净减 264 行；语言切换 tooltip 监听器改为按需挂载/解绑。详见 [FORK.md](FORK.md)。

## 6.0.3-eric.1（2026-11-25 · macOS 专用）

- **开源分支规范重构**：项目与包元数据更名为 `antigravity-parchment-theme`（回滚校验向后兼容旧 `chuanban-antigravity-theme-patch` 备份），重构 `README.md` / `SKILL.md` 同步至 `6.0.3-eric.1` 并显式致谢上游作者与 MIT 版权。
- **底部指标胶囊与悬浮卡模型配额显示（融合版独占）**：只读遍历前端 React Fiber 发现宿主已有 `retrieveUserQuotaSummary()` 服务（`modules.quota` 可关，Swarm 子帧禁用），底栏胶囊右侧以 `1px × 10px` 竖线衔接极简斜杠常驻展示 Gemini 余量（`5h X% / 周 Y%`），悬停详情卡底部追加 Gemini 与 Claude & GPT 双列同心卡、4px 进度条与重置倒计时，配合事件驱动 + 20s 节流 + 120s 兜底轮询刷新。
- **选择性同步上游 `v6.0.0..v6.0.3`（`c345f54`）**：三段式样式隔离与零 `:has()` 清理、单层扁平输入框、外观 `[EN | 中文]` 免刷新语言切换、`2,226` 条 `2.35.1` 汉化词典、底部默认紧凑圆环胶囊（`metricsMode: 'compact'`）与 Token 统计 `TA_CACHE_SCHEMA_REV = 5` 容器查询布局重构；保留本分支 Anthropic 暖纸/暖墨视觉规范。详见 [FORK.md](FORK.md)。

## 5.5.5-eric.1（2026-11-23 · macOS 专用）

选择性同步上游 `v5.5.5`（`7cfffb8`）：补齐 `2.34.0` 编排器两处汉化至 `1,958` 条，引入仓库根目录 MIT `LICENSE` 并纳入 `install.mjs pack` 打包清单。详见 [FORK.md](FORK.md)。

## 5.5.4-eric.1（2026-11-22 · macOS 专用）

选择性同步上游 `v5.5.4`（`c1e72d3`）Token 统计 SQLite 增量索引与磁盘持久化缓存、前端视图模型缓存、按需挂载热力图浮层与输入三态零 `:has()` 优化（剔除 Windows/WSL2 探测逻辑）。详见 [FORK.md](FORK.md)。

## 5.5.3-eric.1（2026-11-21 · macOS 专用）

选择性精简融合上游 `v5.5.3`（`0aec663`）的 macOS 可用改进与设置弹窗「Token 统计」Tab（PR #25）：适配 Antigravity `2.34.0` 三层浏览器打孔与行内文件胶囊（`[data-uri^="file:"]` 等恢复 `Anthropic Mono` 与 i18n 不可变排除，非文件 `.inline-pill` 保持 `Anthropic Sans`）；词典扩充 80 条至 1,956 条并对齐融合版术语，新增 `…` ↔ `...` 双向兜底、无括号模型努力度后缀与 `Quote`/`Comment` 交互控件上下文门禁；清理 `theme.css` 末尾 `*` 通配符并收窄输入框底栏选择器；升级 i18n 观察器自写入短路、祖先去重、指标胶囊 RAF 布局合批、`scheduleRouteCheck` 防抖与 Swarm 子帧裁剪；守护进程增加 `BrowserWatcher` 在线快路径（减 5/6 `/json/list` 轮询）、`fullScannedChannels` 精确清理与 `noMetaPending` 5 分钟自动毕业；接入精简 macOS 专版 Token 统计面板（移除 Windows/WSL UNC 冗余，采用事件委托与 Anthropic 暖纸/暖墨零阴影样式，Swarm 子帧及关闭模块时自动剥离载荷）。未带入 Windows 保活/快捷方式自愈、M2 冷启动自动重启、外链字体去重或中文标题外挂逻辑。详见 FORK.md。

## 融合版 5.5.2-eric.1（2026-11-20 · macOS 专用）

选择性融合上游 `v5.5.2`（`aadfc54`）的四项 macOS 可用改进：Browser 级 CDP 事件驱动目标发现（`Target.setDiscoverTargets`、`fallbackPort` 外部浏览器过滤、并发附着与竞态防护）、冷启动过渡文档识别（`about:`/`chrome-error:`/`data:` → `pending`）与标题感知 `non_host` 快速复检、macOS Homebrew/fnm 稳定 Node 软链解析（`LaunchAgent` 与 `doctor` `node.serviceExecPath`），以及 `syncChuanbanPreset()` 表面同步签名短路。同时将融合分支精简为 macOS 专用版，移除 Windows/WSL/Linux 客户端、系统服务、字体注册与 DirectWrite CSS 代码（`core/daemon.mjs` 不再导入 `child_process`），保留 `core/i18n.json` 全部 1,876 条静态词条及 Linux CI 校验能力。详见 FORK.md。

## 融合版 5.5.0-eric.1（2026-11-19）

选择性适配 2.33.0 的无旧主题标记选择器、70 条汉化及实际 CDP 可达性诊断。保留 Eric 的全部字体与视觉声明，不带入上游字体重设或自动终止/重启接力。安装不再默改旧 argv 调试参数；显式调试启动与部署另行授权。源码与实机状态分开，详见 FORK.md。

## 融合版 5.4.3-eric.1（2026-11-18）

选择性合入上游主线的多分屏、支线提问及子 Agent 独立指标与动态折行，新增 50 条汉化及历史标题隔离，修复冷启动探测的 HEAD 干扰。额外补足订阅代次、真实渲染回执和每目标共享预算；保留全部个性化与安装边界。未带入外部标题补丁、预设写回或日志截断。具体测试与限制见 FORK.md。

## 融合版 5.4.2-eric.1（2026-11-17）

选择性移植本地网页预览隔离和 Swarm 明暗同步，增强宿主诊断与配置读取，保留既有外观、汉化和配置边界。未带入上游新配色/切换按钮或 Windows/WSL 大改；源码更新不等于已安装。详细边界见 FORK.md。

> 本文件保留上游变更记录，包含上游自身的验收与行为声明。融合版的实现差异和实际测试结果以 [FORK.md](FORK.md) 为准；未合入自动外部标题脚本执行或强制扩大自定义来源白名单。

本项目的所有重要版本演进、客户端漂移适配、汉化扩充与跨平台架构加固均记录于此文件。

---

## [v5.3.0] - 2026-11-15

> **适用版本**：Antigravity `2.32.1+` / `2.32.0`（`CL=1021296516`，向下完全兼容 `2.31.x` / `2.30.0`）
> **核验基线**：macOS `2.32.1`（`846` 真实会话库 / `320` 子 Agent 大树压测） × Windows 11 `2.32.1`（`850` 库 NTFS + `\\wsl.localhost` 慢路径压测 & `DirectWrite` CDP 真机验收）双端联合发版
> **社区致谢**：特别感谢 [@honlam996](https://github.com/honlam996)（[Issue #3](https://github.com/Anarcadia/chuanban-antigravity-theme-patch/issues/3) · [Issue #4](https://github.com/Anarcadia/chuanban-antigravity-theme-patch/issues/4) · [Issue #5](https://github.com/Anarcadia/chuanban-antigravity-theme-patch/issues/5) · [PR #6](https://github.com/Anarcadia/chuanban-antigravity-theme-patch/pull/6) · [PR #7](https://github.com/Anarcadia/chuanban-antigravity-theme-patch/pull/7)）的深入定位与高质量代码贡献！

### Added（子 Agent / 本地 `/swarm` 血缘遥测聚合、动态上下文上限与 `1,740` 条 `2.32.1` 词典）
- **子 Agent 与本地 `/swarm` 派生会话血缘索引及消耗汇总（`core/daemon.mjs` / `core/theme.css`，合入 [#7](https://github.com/Anarcadia/chuanban-antigravity-theme-patch/pull/7) 并追加规模化加固）**：
  - 读取会话 `.db` 中 `trajectory_metadata_blob` 的 Protobuf `field 5 (parentId)` 与 `field 6 (rootId)` 构建全树血缘图，支持根会话及任意中间节点向下递归汇总全部后代子 Agent 的调用次数、输入/缓存/思考/回复 Token；
  - 底部指标胶囊新增昼夜双色 `<span class="ag-sub-badge">+N sub</span>` 徽标，悬浮详情卡新增「子 Agent (`N`)」明细行并将「累计输出量」升级为 `总计 X (主 Y + 子 Z)`；
  - **846~850 库 / 320 子 Agent 规模化加固**：将 `childMetricsCache` LRU 容量由 `256` 扩充至 `4,096`（内存 `< 600 KB`，根除 `> 256` 子 Agent 按序遍历 100% 循环驱逐，单拍热态耗时由 `105.9ms` 降至 `2.26ms`）；为冷启动目录扫描与单会话未命中缓存读取增加每拍双重预算（`<= 45 DB / 60ms`）与损坏子库负缓存，渐进排空期展示 `· 同步中` 直至精确收敛。
- **模型真实动态上下文窗口读取与缓冲型调用速率守卫（`core/daemon.mjs`，合入 [#6](https://github.com/Anarcadia/chuanban-antigravity-theme-patch/pull/6)）**：
  - 从 `gen_metadata` `chat(9) -> chatStart(10) -> ctxWin(4)` 动态解析模型真实上下文上限（如 `256k` / `840k` / `1M`），新增 `user/config.json` `contextLimitOverride`（三级优先级：`contextLimitOverride > maxCtx > contextLimit`），支持 2.5 秒热重载即时生效；
  - 引入 `streamRatio` 物理判别拦截工具批量刷出导致的虚高流式 `tok/s`，非流式调用在胶囊内联展示等宽 `Hold X.Xs`，并在悬浮卡区分「端到端（含等待）」与「等待 | 刷出 | 总计」。
- **Antigravity `2.32.1` 双平台全量汉化覆盖，词典扩充至 `1,740` 条（`core/i18n.json` / `core/runtime.js`）**：
  - 新增 **110 条** `2.32.1` 静态词条（`1,630 -> 1,740` 条，保持 0 原始重复键、0 大小写与弯直引号碰撞），全覆盖 Swarm 2.0 蜂群概览/时间线/纪要员视图、MCP 交互卡片、图片附件与评论草稿恢复、WSL 远程连接面板、SSH 机器切换器、Windows 终端沙盒可用性警告及设置作用域标签；
  - 新增 **28 条**精准动态正则与 **26 条** `SWARM_FRAME_ONLY_DICT` 子帧隔离短词典（保护主窗口零误伤），以及严格限定 `[data-testid="ssh-machine-switcher-status"]` 的 `Connected to <host>` 动态规则；
  - **Markdown 渲染区内嵌 UI 控件属性白名单穿透（`core/runtime.js`）**：在保持 `[data-markdown-root]` 正文/代码块文本节点与用户 `<a title>` 零遍历（流式输出 `O(1)` 零开销）的前提下，定向汉化表格操作菜单（`Table options` / `Scrollable table`）、外部链接提示（`Opens external link: ...`）及内嵌对话/插件跳转按钮无障碍提示。

### Fixed（WSL2 UNC `0-I/O` 熔断闭环、`2.32.1` `.pdf-sdk-root` / 连字修复与 macOS 标题补丁健康提示）
- **Windows WSL2 UNC 慢路径 `45s` 熔断器全链路 `0-I/O` 闭环（`core/daemon.mjs`）**：
  - 闭合 `resolveConversationDbPath`、`getDbState`、`refreshLineageIndex`（含 `!backoffSkipped` 半截扫描保护，防止误删未扫血缘节点）、`parseConversationMetrics` 与 `syncMetricsForSession` 在 `\\wsl.localhost` / `\\wsl$` 挂起时的穿透漏点，拆分 `'missing'` / `'unc_deferred'` 内部哨兵消除双平台缺失子库二次 `statSync`，冷却期内实现 `0` 次底层 UNC 文件系统阻塞调用。
- **`2.32.1` `.pdf-sdk-root` 局部字体变量穿透、全局连字恢复与 Swarm 标题字重轴保护（`core/theme.css`）**：
  - 接管 `2.32.1` `jetbox.css` `@scope (.pdf-sdk-root)` 新增的 `--sdk-font-family`、`--sdk-font-family-mono`、`--sdk-comment-font-family` 与 `--agy-gsf-fvs`；
  - 显式声明 `font-variant-ligatures: normal !important`，中和 `2.32.1` `compiled_tailwind.css` 与 `swarm_styles.css` 新增 `no-contextual` 对全局连字的继承误关，并重置 Swarm 插件子帧标题的 Google Sans Flex 专有可变轴（保护 `Anthropic Sans` 粗体渲染）。
- **macOS 本地中文标题外挂脚本非侵入健康状态感知（`core/daemon.mjs` / `core/theme.css`）**：
  - 在 `darwin` 平台且本机存在可选外挂脚本状态时，自动识别后台热更新导致的 `language_server` 内存旧 `inode` 驻留或 macOS TCC 权限拦截，在指标胶囊渲染轻量橙点并在悬浮卡底部给出单行恢复指引（Windows 与未装外挂环境零开销、零显示）。

---

## [v5.2.0] - 2026-11-14

> **适用版本**：Antigravity `2.32.0+` / `2.31.2`（向下完全兼容 `2.31.1` / `2.31.0` / `2.30.0`）
> **核验基线**：macOS Antigravity `2.32.0` 二进制与实机 CDP 全栈零漂移核验 + `1,630` 条全词库系统性去机翻精校验收

### Changed（全词库系统性去机翻精校与五大高频术语统一）
- **环境选择器机翻修正与非 Git 目录说明补全（`core/i18n.json` / `core/runtime.js`）**：
  - 将输入框底部运行环境选择器的生硬直译 `"Local Checkout"`（原译 `本地检出`）修正为简洁准确的 **`本地`**，配套将 `"Keeps your checkout untouched"` 润色为 **`不影响当前本地目录`**，动态副标题 `Work locally on <target>` 润色为 `在本地 <target> 中工作`；
  - 补齐非 Git 普通文件夹点开环境选择器时的禁用说明与分支标签等 9 条漏翻项（`Worktrees are available for Git repositories`、`Worktrees are not available for this project`、`Worktrees are a git feature. This folder is shared as is.`、`Search past worktrees...`、`Search past workspaces...`、`Unknown Worktree`、`Base branch for new worktree`、`Worktree branch`、`Remote branch`）。
- **全界面核心术语一致性统一（`core/i18n.json` / `core/runtime.js`）**：
  - **`Artifact` 约定俗成原文保留**：废除工业机翻感较重的“交付工件 / 工件”，全界面（右侧栏标签、对话过程流式状态、设置与评论提示）统一保留 **`Artifact`**（如 `已编辑文件与 Artifact`、`正在编辑 Artifact`、`Artifact 审阅策略`），并在 `runtime.js` 新增 `joinZhVerbNoun()` 自动保持中英文间标准空格；
  - **`支线提问`（`/btw`）统一**：废除电路术语“旁路提问”，全量 15 处相关文案统一为 **`支线提问`**（如 `支线提问 (/btw)`、`新建支线提问`）；
  - **`Worktree` 统一**：消除同一菜单内“工作树”与“Worktree”半中半英混用，全量统一保留 **`Worktree`**（如 `新建 Worktree`、`在新建 Worktree 中运行`）；
  - **`Agent / 子 Agent` 统一**：全库 104 处混用的“智能体 / 代理 / 子代理 / 子智能体”及无障碍轮次角色统一为 **`Agent` / `子 Agent`**；
  - **按钮去冗余英文括号尾巴与细节硬伤修正**：清理 23 处日常按钮与预设选项后的冗余英文括号尾巴（如 `极速模式`、`自动判断`、`自动判断（预览）`、`始终直接执行`、`请求审阅`、`蜂群协作`、`协调器`、`错误反馈`，仅保留 `Best of N`、`Hooks` 等必要专名）；修正 `"Execute URLs"`（`执行网址` → `可操控网址`）、顶栏 `"Review"`（`代码审查` → `审阅`）、`"Review plans and walkthroughs"`（`演练报告` → `完成总结`）、首页问候 `"what should we build today?"`（`构建些什么` → `今天想做点什么？`），并统一 `Conversation → 对话`、`沙箱 → 沙盒`、Swarm `Narrator → 纪要员`。

### Added（Antigravity `2.32.0` 新增 UI 静态词条与动态模板全覆盖）
- **新增 34 条 `2.32.0` 客户端原生 UI 词条至 `1,630` 条（`core/i18n.json`）**：
  - 覆盖 `2.32.0` 新增的提示词跳转与备用发送快捷键（`Jump to Previous/Next Prompt`、`Submit Prompt (Alternate to Enter)`、`Code Search`）、SSH 连接与切回本机（`Connect to SSH Host…`、`Stop SSH Server…`、`Switch to This Computer`）、内置浏览器下载拦截状态（`Blocked: file type not allowed`、`Canceled`、`Interrupted`）、网页登录失败手动授权码兜底与企业账号登录向导（`Trouble signing in? Enter authorization code`、`Copy sign-in link`、`Use Business Account` 等 9 条）、终端沙盒与插件 MCP 服务启动状态徽章（`1 MCP server failed to start`、`Setup required` 等 6 条）以及 `Remote` 远程 GitHub 仓库克隆至本地向导（`Only GitHub repos are included in Remote`、`Clone to a local folder` 等 8 条），保持 100% 原始 JSON 零重复键、零大小写与弯直引号冲突。
- **新增 2 条 `2.32.0` 动态正则模板（`core/runtime.js`）**：
  - 新增 `RE_MCP_FAILED_START`（`<N> MCP servers failed to start` → `<N> 个 MCP 服务器启动失败`）与 `RE_USES_LOCAL_CLONE`（`Uses your local clone, <project>` → `使用本地克隆：<project>`）。

---

## [v5.1.9] - 2026-11-14

> **适用版本**：Antigravity `2.31.2+`（`CL=1019359392`，向下完全兼容 `2.31.1` / `2.31.0` / `2.30.0`）
> **核验基线**：Windows 11 `2.31.2` 发版后全链路回归审计热修（Batch `#007`）+ macOS `2.31.2` 沙箱与真机 CDP 双重验收

### Fixed（Windows PowerShell 5.1 二维数组兼容、回滚安全校验与 `--target-dir` 沙箱隔离）
- **Windows PowerShell `5.1` `ConvertFrom-Json` 嵌套二维数组兼容修复（`install.mjs`）**：
  - 修复 `buildDistZip()`（`pack` 子命令）与 `runInstallFonts()`（`install-fonts` 子命令）在 Windows PowerShell `5.1` 下因 `@(Get-Content ... | ConvertFrom-Json)` 将 JSON 数组包装为单元素外层 `Object[][]` 导致的成员枚举扁平化异常（此前在 Windows PowerShell 5.1 下运行 `pack` 会必现抛出 `System.NotSupportedException`，运行 `install-fonts` 安装 `>=2` 个字体时会导致 Win32 `AddFontResourceW` 收到空格拼接路径而静默注册 `0` 个字体）；
  - `runInstallFonts()` 新增 `AddFontResourceW > 0` 真实会话注册计数（`fontRegisteredCount`）与 `SendNotifyMessage` 返回值联合校验，并补充 `--from` 指向已安装字体目录时的同路径自拷贝保护。
- **`rollback` 核心备份完整性校验与 `--sync-user` 备份目录隔离（`install.mjs`）**：
  - 修复启用 `--sync-user` 生成 `backups/<timestamp>-user/` 后，若在缺失 `core.prev` 的极端情况下执行 `rollback`，按字典序倒序枚举会误命中 `<timestamp>-user` 并将仅含用户配置的目录覆盖至 `core/` 的高危隐患；现强制排除 `-user` 后缀并通过 `isValidCoreBackup()` 校验 `daemon.mjs` 与 `runtime.js` 同时存在。
- **`--target-dir` 自定义沙箱测试目录全生命周期隔离与软链接路径等价识别（`install.mjs`）**：
  - 当显式传入非默认 `--target-dir`（且未带 `--register-service`）执行 `install`、`rollback` 或 `uninstall` 时，自动跳过全局 `~/.antigravity/argv.json` 修改、`~/.gemini/antigravity/scripts/antigravity-font-daemon.mjs` 包装脚本重写以及宿主系统 `LaunchAgent` / `systemd` / `schtasks` 常驻服务启停销毁，确保沙箱演练对正式运行环境零惊扰；
  - `isSameTargetPath()` 结合 `fs.realpathSync.native`（含父目录软链接回退）与大小写归一化，完整兼容 macOS `/tmp` ↔ `/private/tmp` 软链接及 Windows 大小写不敏感路径比对。
- **冷启动兜底包自愈器非文本 `<input>` 控件误判排除（`core/runtime.js`）**：
  - `isWindowUntouchedAndIdleForColdHeal()` 在原有 `hidden` / `checkbox` / `radio` 豁免基础上，进一步排除自带非空默认 `.value` 的 `range`（默认 `"50"`）、`color`（默认 `"#000000"`）、`button`、`submit`、`reset` 与 `file` 类型 `<input>`，避免首屏挂载滑块或取色控件时误阻断冷启动自愈。

### Added（1,587 条零冲突词典、动态人名首页问候与 Worktree / Swarm 细节汉化）
- **扩充 `2.31.2` 首页卡片与 Worktree 分支词条至 1,587 条（`core/i18n.json`）**：
  - 新增 `Local Checkout`、`New Fig Workspace`、`Unknown Environment`、`Worktree Branches`、`Configure Branches`、`Loading worktrees…`、`Announcements and tips`、`Previous card`、`Next card` 及无署名首页问候语等 12 条静态词条，保持 100% 原始 JSON 零重复键、零大小写与弯直引号冲突。
- **新增 7 条首页动态人名问候与 Worktree / Fig 工作区副标题动态汉化（`core/runtime.js`）**：
  - 支持带用户昵称的 `2.31.2` 首页问候（`Hey <name>, what should we build today?`、`Welcome back, <name>. Where should we pick up?`、`Good to see you, <name>. What's next?`）动态汉化；
  - 支持新建对话分支选择器动态副标题（`Work locally on <branch>`、`Work in <target>`、`Worktree from <branch>[, and reuse <env>]`、`Automatically create a new Fig/Piper/JJ workspace...`）及 Swarm 面板分段控件 `aria-label="File"`（`文件`）精准汉化。

---

## [v5.1.8] - 2026-11-14

> **适用版本**：Antigravity `2.31.2+`（`CL=1019359392`，向下完全兼容 `2.31.1` / `2.31.0` / `2.30.0`）
> **核验基线**：社区 Issue `#1` / PR `#2` 实机源码核验与择优吸收 + macOS `2.31.2` CDP 全断言回归验证
> **社区致谢**：特别感谢 [@webber181](https://github.com/webber181)（[Issue #1](https://github.com/Anarcadia/chuanban-antigravity-theme-patch/issues/1)）与 [@pumblus](https://github.com/pumblus)（Eric Zhou · [PR #2](https://github.com/Anarcadia/chuanban-antigravity-theme-patch/pull/2)）的详实排查与共建贡献！

### Fixed（冷启动内嵌兜底包无感自愈、无障碍正则修复与字体回退兜底）
- **冷启动 `embedded assets` 旧版兜底包零流量安全自愈（`core/daemon.mjs` / `core/runtime.js`）**：
  - 针对 Antigravity 冷启动期 `language_server` 先返回内置旧版兜底包（导致偶发缺失 `Remote` 远程项目入口）、约 1~5 秒后才切换至 Mendel/Fastpush 新版 `/main.js` 的官方竞态缺陷（由 [@webber181](https://github.com/webber181) 在 [#1](https://github.com/Anarcadia/chuanban-antigravity-theme-patch/issues/1) 定位反馈），新增受 `modules.coldBootHealer`（默认 `true`）控制的零流量安全自愈器；
  - 采用 `PerformanceResourceTiming` 已加载字节数与 `HEAD /main.js`（`ETag` 十六进制体积头 / `Content-Length`，**0 字节响应体下载开销**）比对，并在重载前强制校验六重安全门禁（仅限冷启动前 `25s` 窗口、未发生任何键盘输入/粘贴/输入法组合、所有 Lexical/输入框草稿为空、无打开弹窗或运行中任务、`sessionStorage` 单会话单次锁），通过 `daemon.mjs` `__agRequestHardReload` 绑定执行 `Page.reload({ ignoreCache: true })`（`60s` 冷却保护），彻底杜绝额外拉取 ~12MB 脚本或误清用户草稿的风险。
- **带括号权限预设名称（`Auto (Preview)`）的无障碍标签匹配修复（`core/runtime.js`）**：
  - 修复 `RE_ARIA_PERM_FIXED` 在匹配 `"Agent permissions preset: Auto (Preview), Automatically decide if commands run."` 时因模式名自身含括号被提前截断导致漏翻的正则缺陷，并补齐运行态会话行 `[data-testid="running-row-stop"]` 的 `"Stop <会话名>"` 动态无障碍标签翻译。
- **未安装更纱黑体时的输入框中文字形防点阵退化与桌面版 Anthropic 字体别名兼容（`core/theme.css`）**：
  - 在 `Anthropic Serif` / `Anthropic Sans` `@font-face` 中追加 `Anthropic Serif Text`、`Anthropic Sans Text` 及对应 `Bold` 桌面版 `local()` 别名兜底（由 [@pumblus](https://github.com/pumblus) 在 [#2](https://github.com/Anarcadia/chuanban-antigravity-theme-patch/pull/2) 建议，置于现有 Web 可变字体声明之后，对 Google Drive 官方字体包与 Windows `DirectWrite` 零干扰）；
  - 在输入框编辑区（Lexical / `contenteditable` / `textarea`）字体栈末尾 `monospace` 之前补充 `'PingFang SC'`、`'Hiragino Sans GB'`、`'Microsoft YaHei UI'`、`'Microsoft YaHei'`，确保未安装 `Sarasa-SuperTTC.ttc` 的 Windows 用户在输入框中文排版时优雅回退至微软雅黑，不再跌落至新宋体（`NSimSun`）。

### Added（1,575 条零冲突词典补全、`--sync-user` 安全同步开关与备用字体源指引）
- **补齐 21 条 `2.31.2` 原生漏翻 UI 词条至 1,575 条（`core/i18n.json`）**：
  - 基于 [@pumblus](https://github.com/pumblus) 在 [#2](https://github.com/Anarcadia/chuanban-antigravity-theme-patch/pull/2) 的提议核验并补齐跨平台对称词条：文件管理器定位（`Reveal in Finder` / `Show in File Explorer` / `Show in File Manager`）、会话已读状态与调试菜单（`Mark Read` / `Mark Unread` / `View Debug`）、项目与工作区排序筛选（`Sort Projects` / `Sort Workspaces` / `Filter` / `Display`）、思考与复制状态（`Thinking...` / `Thinking…` / `Thought Process` / `Copy code` / `Copy error messages` / `Copied` / `Stop`）及生命周期钩子事件名（`Pre/Post Tool Use`、`Pre/Post Invocation`），保持 100% 大小写与弯直引号不敏感唯一性。
- **`install.mjs install --sync-user` 可选非破坏性同步参数（`install.mjs`）**：
  - 默认继续严格保护已有 `user/` 改装层永不覆盖；当进阶用户或调试场景显式传入 `--sync-user` 时，自动先将原 `target/user/` 备份至 `backups/<timestamp>-user/`，再按 4 模板白名单同步最新 `user/` 模板（源自 [#2](https://github.com/Anarcadia/chuanban-antigravity-theme-patch/pull/2) 建议并加固自动备份）。
- **文档补充 `Sarasa-SuperTTC.ttc` 官方开源备用源与冷启动排障说明（`README.md` / `SKILL.md`）**：
  - 针对 `791 MB` `Sarasa-SuperTTC.ttc` 偶发触发 Google Drive 24 小时单文件下载配额限制的问题（[@webber181](https://github.com/webber181) 在 [#1](https://github.com/Anarcadia/chuanban-antigravity-theme-patch/issues/1) 反馈），补充 macOS（`brew install --cask font-sarasa-gothic`）与 Windows/Linux（[`be5invis/Sarasa-Gothic` GitHub Releases](https://github.com/be5invis/Sarasa-Gothic/releases)）备用获取方式及冷启动 `Cmd/Ctrl + Shift + R` 手动强刷提示。

### Contributors（本版社区贡献致谢）
- **[@webber181](https://github.com/webber181)**（[Issue #1](https://github.com/Anarcadia/chuanban-antigravity-theme-patch/issues/1)）：定位反馈 Antigravity `language_server` 冷启动 `embedded assets` 与 Mendel/Fastpush 切换时序竞态根因及 `Sarasa-SuperTTC.ttc` Google Drive 下载配额备用源建议。
- **[@pumblus](https://github.com/pumblus)**（Eric Zhou · [PR #2](https://github.com/Anarcadia/chuanban-antigravity-theme-patch/pull/2)）：贡献桌面版 Anthropic 字体别名映射、未装更纱时输入框中文回退、漏翻 UI 词条线索与 `install.mjs --sync-user` 参数。

---

## [v5.1.7] - 2026-11-14

> **适用版本**：Antigravity `2.31.2+`（`CL=1019359392`，向下完全兼容 `2.31.1` / `2.31.0` / `2.30.0`）
> **核验基线**：Windows `2.31.2` 实机排障热修合流 + macOS `2.31.2` 实机 CDP 全断言回归 + `Claude Sonnet 5.5 (High)` 独立对抗审查闭环加固

### Fixed（Windows `2.31.2` 专有缺陷根治与双平台对称加固）
- **Windows `DirectWrite` 可变字体 `wght/opsz` 双轴全字重/斜体修复（`core/theme.css`）**：
  - 针对 `AnthropicSerif-*.ttf` 默认 `wght=300` 轴导致 Windows `DirectWrite` 将 `nameID 4/6` 暴露为 `'Anthropic Serif Web Text Light'` / `'AnthropicSerifWebWeb-TextLight'` 进而使 `600 900` 粗体回退至 `Sarasa Mono Slab SC` 的底层缺陷，补齐 `Anthropic Serif` 与 `Anthropic Sans` `@font-face` `local()` 全名声明；
  - 在 `html[data-ag-os="win32"]` 下显式注入 `:is(p, li, ...)` 正文（`'wght' 400, 'opsz' 16`）、`:is(i, em, .italic)` 斜体（`'wght' 400`）、`.font-medium` 中黑（`'wght' 500`）、`:is(strong, b, h1~h6, th, .font-semibold, .font-bold)` 粗体及粗斜体嵌套（`'wght' 600, 'opsz' 16`）与代码块内嵌 `normal` 还原规则，同时对 macOS `CoreText` 保持 0 干扰。
- **Windows 计划任务电池断电强杀与 72 小时时限修复（`install.mjs`）**：
  - `registerSystemService()` 在创建 `AntigravityThemeDaemon` 后通过 PowerShell `Set-ScheduledTask` 关闭 `DisallowStartIfOnBatteries`、`StopIfGoingOnBatteries`、清除 `ExecutionTimeLimit='PT0S'` 72 小时上限并设置 `MultipleInstances='Parallel'`，根治笔记本拔电休眠唤醒后守护进程失活；同步在 `install` 流程向安装目录拷入 `CHANGELOG.md`。
- **Windows/Linux `0ms` 长按连发缩放、异步 `resize` 水位追踪与欧式键盘保护（`core/runtime.js`）**：
  - 保留 macOS 主键盘 `60ms` `NSMenu` 原生菜单加速双倍跳变防抖窗口，将无原生 `NSMenu` 加速器的 Windows / Linux 及 macOS 数字小键盘与 `_` 改为 `0ms` 即时执行（彻底修复长按 `Ctrl + =/-` `e.repeat` `33ms` 周期被 `60ms` 定时器重置吞键的缺陷）；
  - 修复 `void ipcRenderer.invoke('window:zoom-*')` 异步缩放期间 `__ag_zoom_resize_fn` 水位吸收逻辑，补齐 `plugin://swarm--` 子帧小键盘 `Ctrl + Numpad0`、`_` 及中文输入法归一化转发，并收窄 `isCjkImeKey`（移除 `Dead` 重音死键）防止误伤德语 QWERTZ `Ctrl+ß` / `Ctrl+´`。
- **Windows 原生标题栏按钮 `setTitleBarOverlay` 昼夜反差同步与 `2.31.2` 主题优先级对齐（`core/runtime.js`）**：
  - 新增支持 `color-mix()` / `oklch()` 零 DOM 污染离屏解析的 `resolveCssColorToHex6()` 与仅在 `win32` 顶层窗口激活的 `syncWinTitleBarOverlay()`，实时同步标题栏最小化/最大化/关闭按钮反差，禁用/卸载（含 `<head>` 早注阶段）时精准还原宿主原生色值；
  - 修正跨版本升级场景下旧版 `localStorage['theme-mode']` 残留压过 `2.31.2` 实时 `colorScheme` 与 `hostThemeMode` 的优先级缺陷。
- **Windows WSL 会话库按需懒探测、休眠退避与双游标零重扫（`core/daemon.mjs`）**：
  - 新增基于 `%APPDATA%\Antigravity\wsl_state.json`（及 `ANTIGRAVITY_WSL_DISTRO` 环境变量）缓存、未命中短冷却负缓存与 `>400ms` 慢响应 `45s` 自动熔断退避的 WSL `\\wsl.localhost\<distro>` / `\\wsl$\<distro>` 按需懒解析（本地会话命中时 0 UNC 网络探测，避免休眠 WSL2 VM 被轮询唤醒或阻塞主线程），并合并 `getDbState` 消除单轮重复 `statSync`。
- **Windows 守护进程三态 PID 防误杀、字体占用容错与 `.NET ZipFile` 打包（`install.mjs` / `core/daemon.mjs`）**：
  - `checkDaemonPidState()` 引入 `'confirmed' | 'not_daemon' | 'uncertain'` 三态校验与 `12s` WMI 超时重试，既杜绝系统重启后 PID 复用误杀无关 `node.exe`，又防止登录高负载超时误删 `.pid` 制造孤儿双守护进程；
  - `install-fonts` 捕获客户端运行期 `EBUSY/EPERM/EACCES` 字体内存映射锁并归入 `skippedLocked`，通过 `25s` 超时的 `gdi32!AddFontResource` 与异步 `SendNotifyMessage(HWND_BROADCAST, WM_FONTCHANGE)` 即时广播刷新；
  - `buildDistZip()` 双端共享 `user/` 4 模板白名单，Windows 下采用 `.NET System.IO.Compression.ZipFile` 原生流式生成 POSIX `/` 路径规范压缩包，彻底告别 `Compress-Archive` 30 秒卡顿与反斜杠归档污染。

### Added（Swarm 隐藏预加载感知、弯引号归一与 1,554 条词典扩充）
- **`plugin://swarm--` OOPIF 顶层重注入与宿主 `config.json` 主题兜底（`core/daemon.mjs` / `core/runtime.js`）**：
  - 修复 `daemon.mjs` `Page.frameNavigated` 在 OOPIF 子帧上因携带 `frame.parentId` 漏触发重注入的问题；
  - `daemon.mjs` 新增 `~/.gemini/config/config.json` `userSettings.themeMode` `mtime` 缓存读取并注入 `bootPayload.hostThemeMode`（纳入热更新签名），解决 Swarm 面板隐藏预加载期 `hostLum === null` 时的初始深浅色对齐。
- **弯引号（`\u2018`/`\u2019`）双向归一化与 1,554 条零冲突词典（`core/i18n.json` / `core/runtime.js`）**：
  - `dictLookup()` 新增 `DICT_APOS` 双向弯单引号（`’`/`‘` ↔ `'`）归一化映射（同时兼容宿主弯引号 DOM 与用户 `i18n.override.json` 弯引号覆盖，且保持 `dictCount` 精确恒定）；
  - `core/i18n.json` 扩充 54 条新词条至 **1,554 条**（保持 100% 大小写不敏感与弯直引号不敏感唯一性），支持带多词后缀的 `Version X.Y.Z · <Channel>` 版本号文本与 4 组 Swarm 任务/讨论计数动态正则（`X of Y tasks done`、`Up next · N`、`N posts`、`N members`）。

---

## [v5.1.6] - 2026-11-13

> **适用版本**：Antigravity `2.31.2+`（`CL=1019359392`，向下完全兼容 `2.31.1` / `2.31.0` / `2.30.0`）
> **核验基线**：实机 CDP 回归断言全绿 + `Claude Sonnet 5.5 (High)` 独立只读对抗审查闭环加固

### Added（新增特性与新模型/新模块全量汉化）
- **云端动态下发新模型家族与提示汉化（`core/runtime.js` / `core/i18n.json`）**：
  - 支持 `Orchestrator (<Model>)` 动态译为 `编排器 (<Model>)`（含列表项与底部选择器 `aria-label` 当前模型联动）；
  - 新增编排器分流气泡动态规则（`"<Model> that may offload routine steps to <Sub>. Same <Model>-level quality, fewer tokens used."` → `"可将常规步骤分流至 <Sub> 执行的 <Model> 编排模型。保持 <Model> 同等质量，消耗更少 Token。"`）；
  - 补齐 `Gemini 4 Hydrogen Extra` / `Extra High` / `XHigh` 超高思考档位（列表文案与无障碍标签均映射为 `超高`）、模型下线预告（`"<Model> will be removed from Antigravity on <Date>."`）与模型周期限额标题（`"<Model> Weekly/Daily/Monthly Limit"`）；
  - 智能区分操作按钮与模型/卡片徽标中的 `"New"`：独立操作按钮（含 `.rounded-full` 胶囊形 `+ New`）译为 `新建`，模型选择器及特性胶囊徽标译为 `新`，`Fast` / `Notice` 徽标分别译为 `极速` / `提示`。
- **1,500 条严格零大小写冲突词典（较 `v5.1.5` 净增 406 条）与 26 组新增动态正则**：
  - 全覆盖 `2.31.2` 新增的 **Swarm 蜂群协作面板**（`Swarm` / `Roster` / `Board` / `Coordinator` / `Spawn worker` 等）、**Automations 自动化任务**、**Coordinators 协调员**、**Environments 运行环境**、**Marketplace 插件市场**、**会话排序与归档筛选器**、**语音通话录音清理弹窗** 与 **消息排队发送快捷键提示**；
  - 保持 100% 大小写不敏感键唯一性（`len(keys) == len(lower_keys) == 1500`），原生兼容 Windows PowerShell 5.1 `ConvertFrom-Json`。
- **`plugin://swarm--` 蜂群协作 OOP 子帧全栈接管（`core/daemon.mjs` / `core/runtime.js` / `core/theme.css`）**：
  - `daemon.mjs` 支持挂载并热注入 `type === "iframe"` 且 Origin 匹配 `plugin://swarm--` 的官方内置协作面板（继续严格隔离 Artifact / HTML 预览子帧），并在 `user/config.json` 自定义 `allowedOrigins` 时与内置白名单取并集；
  - `theme.css` 补齐 `--font-family` 变量映射以接管 `2.31.2` `[data-agy-font]` 与 Swarm 面板字体栈；
  - 严格隔离保护 Swarm 面板中的 `.msg-body`、`#raw`、`[data-testid="swarm-raw"]` 与 `#swarm-title` 用户/Agent 正文零误伤，并跳过对子帧的无意义 SQLite 指标轮询。
- **`2.31.2` BaseWindow `curtainView` 原生幕布底色主动桥接（`core/runtime.js`）**：
  - 新增 `syncCurtainSurfaceColor()`（支持 `#RGB`、`#RRGGBB`、`rgb()/rgba()` 与 `color(srgb ...)` 解析），通过 `electronNative.wcvBrowser.setThemeColor` 将主题 `--background` 实时同步至 Electron 主进程 `curtainView` 与 `app_storage.json`，消除启动与切换会话时的原生背景色差闪白；禁用/卸载时自动还原原生底色与标题栏覆盖色。

### Fixed（功能漂移与对抗审阅缺陷修复）
- **根治 `2.31.2` 原生菜单缩放快捷键双倍跳变（`core/runtime.js`）**：
  - 针对 `2.31.2` `dist/menu.js` / `dist/hubZoom.js` 新增的原生 `View` 菜单加速器，引入轻量 `resize` 缩放水位跟踪（`__ag_settled_zoom` + `80ms` 前置外部缩放检测 + `60ms` 延迟差值复核），无论主进程菜单先于或后于渲染层 `keydown` 触发均确保单次按键只缩放一档，同时完整保留数字小键盘、欧式键盘与 Windows 无菜单栏兜底能力，并在调用 `preventDefault()` 前先行校验原生方法存在。
- **修复 Swarm 子帧深浅色反向锁死与描边选择器越界（`core/runtime.js` / `core/theme.css`）**：
  - Swarm 子帧直接读取 `preload.js` 注入 `document.documentElement.style` 的内联宿主 `--background` 计算亮度并双向同步 `data-theme` 与 `data-ag-theme-mode`，避免被样式表浅色 `!important` 反向锁死；
  - `theme.css` Part II 浅色模式通用描边规则补齐 `:not([data-ag-theme-mode="dark"])`，防止在无 `body.dark` 类名的深色子帧中误命中。
- **移除宿主 `data-agy-theme` 布尔空属性误判依赖（`core/runtime.js`）**：
  - `2.31.2` 在深浅色下均向 `body` 写入空值 `data-agy-theme=""`；移除旧版 `bodyAgyTheme === 'onyx'` 判定与冗余属性监听，消除潜在模式误判。
- **内置浏览器 `WebContentsView` 抽屉打孔与 `.agy-titlebar` 透明保护（`core/theme.css`）**：
  - 新增 `body[data-has-drawer-browser-hole="true"]`、`.surface-opaque`、`.browser-hole-ancestor` 透明保护及 `[data-browser-hole="true"]::after` 内嵌描边豁免；对 `.agy-sheet .agy-titlebar.bg-sidebar` 豁免实色背景覆盖。
- **无障碍属性翻译精准放行与动态正则性能门控（`core/runtime.js`）**：
  - 放开 Lexical `[contenteditable="true"]` 输入框与对话轮次导航点（`[data-testid="conversation-navigator-turn"]`）自身的 `aria-label` / `placeholder` / `title` 翻译，同时严密隔离其内部文本节点；
  - 收紧 `RE_MODEL_PERIOD_LIMIT` 至显式模型家族前缀并为跨首字母动态正则增加长度与特征子串前置短路，消除长文本回溯与常规英语短语误伤。
- **macOS `LaunchAgent` 启停竞态消除与 TCC 权限日志收敛（`install.mjs` / `core/daemon.mjs`）**：
  - `install.mjs` 在 `registerSystemService()` 中核验真实运行 `pid` 并轮询等待异步 `bootout` 完成；`runUninstall()` 先卸载 `LaunchAgent` 并确认退出后再清理残留进程，杜绝 `KeepAlive` 复活竞态；
  - `daemon.mjs` 在 macOS App Management TCC 拦截 `/Applications/Antigravity.app` 写入时降级打印单次说明，不再每轮重连重复刷屏。

---

## [v5.1.5] - 2026-11-12

- 融合 macOS 与 Windows PC 双端针对 Antigravity `2.31.1` 的实机漂移审计修复（Batch #003）。
- `core/runtime.js` 新增首字母大写不敏感兜底索引 `DICT_CI`（自动兼容 `Toggle Sidebar` / `Toggle sidebar` 等大小写漂移且零误伤小写代码标识符），补齐 `No more older messages, showing X of Y` 与 `Go to turn X of Y` 动态无障碍翻译。
- `core/i18n.json` 扩充至 **1,094 条严格零大小写冲突词条**（覆盖 Fork、Best of N、Scheduled Tasks、快捷键编辑器、沙箱与浏览器权限、命令面板标签并统一「置顶 / 取消置顶」用语）。
- `core/theme.css` 兼容 `2.31.1` 布尔空属性 `[data-active=""]`；`install.mjs` 屏蔽 Node 22 `node:sqlite` `ExperimentalWarning` 噪声。

---

## [v5.1.4] - 2026-11-11

- 修复 `2.31.0` `.surface-composer-card`（`flex-direction: column`）下折行实时指标胶囊 `flex-basis: 100%` 纵向撑高溢出输入框底边的缺陷。
- 回调常规窗口恒定同行阈值（`< 165px` 窄栏折行、`>= 180px` 滞回恢复），为 `ResizeObserver` 补齐左右按钮组宽度签名监听与会话路由切换强制重算。

---

## [v5.1.3] - 2026-11-11

- 合并 Windows `2.31.0` 前端适配、3 轮性能对抗审计与 macOS `v5.1.2` Opus 安全加固：适配 `[data-markdown-root]`、Lexical 等距 Slab 输入框、`input-cancel-button` 昼夜双态、Base UI `[role="listbox"]` 与 `electronNative.resetZoom`，词典扩充至 900 条。
- `core/daemon.mjs` SQLite 遥测升级为双游标独立坐标系 `O(1)` 增量读取；`core/runtime.js` 引入 `WeakMap` 不可变容器 `O(1)` 缓存短路与 `ctx.onCleanup(fn)` 生命周期钩子；`install.mjs` 升级为 JSONC 安全解析与 Windows 单一权威 `schtasks` 自启。

---

## [v5.1.2] - 2026-11-11

- 修复 `2.31.0` 内置浏览器 `data-has-browser-hole="true"` 透明打孔兼容、`html[style]` 昼夜切换竞争、`<input>` 占位符翻译、`applyThemeVars` 样式层叠顺序及 macOS `LaunchAgent` 孤立进程 `PATH` 注入。

---

## [v5.1.1] - 2026-11-10

- 修复 Windows `DirectWrite` 双轴可变字体 `STAT` 表家族解析（`'Anthropic Serif/Sans Web Display Light'`）、消除 `Georgia` 高低数字与微软雅黑截胡，接入 Windows `schtasks` 常驻与 `.gitattributes` `LF` 护栏。

---

## [v5.1.0] - 2026-11-10

- 实现昼夜双模式独立解耦：白天模式保留三套暖纸预设与古朴暗红蜡封，黑夜模式 `0ms` 还原官方 `onyx` Default Dark 碳黑配色（`#070708` / `#111114` / `#15151A` / `#2F71E3`），CSS 变量化精简 47% 体积。

---

## [v5.0.0 ~ v5.0.1] - 2026-11-04 ~ 2026-11-10

- 重构为「`core/` 只读黄金内核 + `user/` 2.5 秒可逆热重载改装层 + `install.mjs` 跨平台生命周期 CLI」模块化架构，完整适配 Antigravity `2.30.0`。

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const cssSrc = fs.readFileSync(path.join(ROOT, 'core/theme.css'), 'utf8');
const runtimeSrc = fs.readFileSync(path.join(ROOT, 'core/runtime.js'), 'utf8');
const i18nRaw = fs.readFileSync(path.join(ROOT, 'core/i18n.json'), 'utf8');
const i18nDict = JSON.parse(i18nRaw);

function sliceBetween(src, startMarker, endMarker) {
  const s = src.indexOf(startMarker);
  assert.ok(s >= 0, `missing start marker: ${startMarker}`);
  const e = src.indexOf(endMarker, s);
  assert.ok(e > s, `missing end marker: ${endMarker}`);
  return src.slice(s, e);
}

function buildI18nHarness(isSwarm = false) {
  const lookupSrc = sliceBetween(
    runtimeSrc,
    '  const DICT = Object.assign(Object.create(null), boot.i18nDict || {});',
    '  let scanBodyFn = null;'
  );
  const helperSrc =
    sliceBetween(runtimeSrc, '    const RE_HAS_CJK =', '    function translateTextNode(node)') +
    '\n' +
    sliceBetween(runtimeSrc, '    function resolveAttrTranslation(atrim, el)', '    const ATTR_TO_ORIG =');
  const script = `
    const boot = { i18nDict: __dict, i18nOverrideKeys: [] };
    const window = {};
    const IS_SWARM_PLUGIN_FRAME = ${isSwarm};
    const origTextMap = new WeakMap();
    const immutableTextExclCache = new WeakMap();
    const immutableContainerExclCache = new WeakMap();
    const EXCLUDE_SELECTOR = '';
    const TEXT_IMMUTABLE_EXCLUDE_SELECTOR = '';
    const MARKDOWN_ATTR_EXCLUDE_SELECTOR = '';
    const CONTAINER_IMMUTABLE_EXCLUDE_SELECTOR = '';
    const FORM_ATTR_EXCLUDE_SELECTOR = '';
    function isFormAttrTarget() { return false; }
    ${lookupSrc}
    ${helperSrc}
    ({ computeTextTranslation, resolveAttrTranslation, dictLookup, SWARM_FRAME_ONLY_DICT });
  `;
  return vm.runInNewContext(script, { __dict: i18nDict });
}

function mockEl(matchingSelectors = [], tagName = 'SPAN', attrs = {}) {
  const set = new Set(matchingSelectors);
  return {
    nodeType: 1,
    tagName,
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
    hasAttribute: (k) => k in attrs,
    closest: (sel) => {
      for (const s of set) {
        if (sel.includes(s)) return { tagName, getAttribute: (k) => attrs[k] || null, hasAttribute: (k) => k in attrs };
      }
      return null;
    }
  };
}

let sharedBrowser;
after(async () => {
  if (sharedBrowser) await sharedBrowser.close();
});

test('v238 static CSS invariants: zero host radius overrides, zero :has(), B-class widget radii preserved', () => {
  const themePart = sliceBetween(cssSrc, '/* __AG_THEME_RULES_START__ */', '/* __AG_WIDGETS_CSS_START__ */').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(themePart, /:has\(/, 'theme CSS must never use :has()');
  assert.doesNotMatch(themePart, /--nux-composer-frame-radius|--nux-composer-radius|--nux-radius-lg|--nux-radius-md|--nux-overlay-inset/, 'host --nux-* radius vars must not be overridden');
  assert.doesNotMatch(themePart, /--ag-radius-/, 'PART I theme layer must not define or apply host --ag-radius-*');
  assert.doesNotMatch(themePart, /corner-shape:\s*superellipse/, 'host superellipse overrides must be removed');
  assert.doesNotMatch(themePart, /:nth-child\(1 of div:not\(\.surface-composer-card\)/, 'brittle beforeCard nth-child tray override must be removed');
  assert.doesNotMatch(themePart, /--ag-seal-chat-focus-border/, 'hard charcoal focus border token must be replaced by Plan B soft elevation');
  assert.match(themePart, /\[data-testid="holiday-frost-dismiss-button"\]\s*\{\s*box-shadow:\s*none\s*!important;/, 'holiday dismiss button keeps flat zero-shadow invariant');
  assert.match(themePart, /body\[data-agy-theme\] \.agy-sidebar-raised[\s\S]*?box-shadow:\s*none\s*!important;/, 'raised sidebar button strips native white inset highlight');
  assert.match(themePart, /body\[data-agy-theme\] \[data-slot="toggle-group"\] > button\[data-pressed\][\s\S]*?box-shadow:\s*none\s*!important;/, 'pressed toggle-group button strips native white inset highlight');

  const widgetsPart = cssSrc.slice(cssSrc.indexOf('/* __AG_CORE_WIDGETS_CSS_START__ */'));
  for (const token of ['--ag-radius-card', '--ag-radius-menu', '--ag-radius-menu-inset', '--ag-radius-menu-item', '--ag-radius-control', '--ag-radius-inline']) {
    assert.ok(widgetsPart.includes(token), `B-class widget token ${token} must remain in PART IV`);
  }
});

test('v238 i18n dictionary: 2,764 entries, zero collisions, all 2.38.0 static strings & effort levels present', () => {
  const rawKeys = [...i18nRaw.matchAll(/^  ("(?:[^"\\]|\\.)*"):/gm)].map((m) => JSON.parse(m[1]));
  assert.equal(rawKeys.length, 2764);
  assert.equal(Object.keys(i18nDict).length, 2764);
  assert.equal(new Set(rawKeys).size, rawKeys.length);
  assert.equal(new Set(rawKeys.map((k) => k.toLowerCase().replace(/[\u2018\u2019]/g, "'"))).size, rawKeys.length);

  // High-risk short words and case-collision keys must never be bare-added to global i18n.json
  for (const forbidden of [
    'Active',
    'Trust',
    'Untrust',
    'Trusted',
    'Always',
    'Never',
    'Required',
    'Paused.',
    'Reset',
    'Protocol',
    'Standalone',
    'from a plugin',
    'parent conversation',
    'not on roster'
  ]) {
    assert.equal(Object.hasOwn(i18nDict, forbidden), false, `forbidden global key present: ${forbidden}`);
  }

  const expected = [
    ['Minimal', '最低'],
    ['Send after the current tool call.', '在当前工具调用结束后发送。'],
    ['Hide snow', '隐藏飘雪'],
    ['Hide Seasonal Touches', '隐藏季节彩蛋'],
    ['Seasonal touches', '季节彩蛋'],
    ['Small holiday details through Jan 1', '1 月 1 日前展示轻巧的节日细节'],
    ['Hide name and email', '隐藏姓名和邮箱'],
    ['Runs in', '运行于'],
    ['Runs as', '运行身份'],
    ['Same conversation each run', '每次在同一对话中运行'],
    ['New conversation each run', '每次新建对话运行'],
    ['Context Window', '上下文窗口'],
    ['Instructions and tools', '指令与工具'],
    ['Manage', '管理'],
    ['Loading cookies…', '正在加载 Cookie…'],
    // Module 1: Banked Resets & AI Credits
    ['Banked Resets', '备用配额重置'],
    ['Use 1 banked reset?', '使用 1 次备用配额重置？'],
    ['Reset Gemini usage', '重置 Gemini 用量'],
    ['Covered by Banked Resets', '支持备用配额重置'],
    ['Gemini quota restored to 100%!', 'Gemini 配额已恢复至 100%！'],
    ["AI Credits are used when you've exceeded your model quota.", '超出模型配额后将消耗 AI 点数。'],
    // Module 2: Gemini API Key
    ['API Keys', 'API 密钥'],
    ['Gemini API Key', 'Gemini API 密钥'],
    ['Enter API key', '输入 API 密钥'],
    ['Manage API Key', '管理 API 密钥'],
    ['Resetting...', '正在重置...'],
    // Module 3: Chrome Cookie Import, Site Security & Live Browser
    ['Import from Chrome', '从 Chrome 导入'],
    ['Back to Cookies by Site', '返回按站点管理 Cookie'],
    ['Site Access', '站点访问'],
    ['Browser File Downloads', '浏览器文件下载'],
    ['Certificate details', '证书详情'],
    ['Your connection is not private', '您的连接不是私密连接'],
    ['Live browser', '实时浏览器'],
    ['Take control', '接管控制'],
    // Module 4: Workspace Trust & Computer Use
    ['This project is in Restricted Mode', '此项目处于受限模式'],
    ['Stay restricted', '保持受限'],
    ['Trusted (inherited)', '已信任（继承）'],
    ['Computer use: app permissions', '计算机控制：应用权限'],
    ['Revoke all Always', '撤销全部“始终允许”'],
    ['Confirm before the agent continues', '请确认后再让 Agent 继续'],
    ["Approve isn't available: type this yourself.", '不支持直接批准：请自行输入。'],
    ['Take over myself', '由我接管'],
    ['Deny & Stop', '拒绝并停止'],
    ['macOS Permissions Ready', 'macOS 权限已就绪'],
    ['Relaunch ↻', '重新启动 ↻'],
    ["Waiting for the agents' windows…", '正在等待 Agent 窗口…'],
    // Module 5: Automations & Sidecars
    ['in the same conversation', '在同一对话中'],
    ['Only Automations', '仅自动化任务'],
    ['Set up in chat', '在对话中配置'],
    ['Edit in chat', '在对话中编辑'],
    ['Execution Identity', '执行身份'],
    ['Start Automation', '启动自动化任务'],
    ['Host Endpoint', '宿主机端点'],
    // Module 6: Conversation, Feed, Cost, Voice, Plugins/Skills
    ['Enable Best-of-2', '启用 Best-of-2'],
    ["You're all caught up", '已全部处理完毕'],
    ['Approve & proceed', '批准并继续'],
    ['Expand Questionnaire', '展开问卷'],
    ['Pricing is based on public API pricing', '按公开 API 定价估算'],
    ['· estimated', '· 估算'],
    ['Rate call', '评价本次通话'],
    ['Voice dictation error', '语音听写出错'],
    ['Make default', '设为默认'],
    ['Next: Review Permissions', '下一步：审查权限'],
    ['Confirm & Save', '确认并保存'],
    ['Upload to Remote', '上传到远程'],
    ['Could not load the plugin panel.', '无法加载插件面板。'],
    // Module 7: Remote Control, SSH, Cloud Disclosure, Preview/Terminal
    ['Remote Control Instances', '远程控制实例'],
    ['SSH Host', 'SSH 主机'],
    ['1 hidden host', '1 台已隐藏主机'],
    ['Loading hosts…', '正在加载主机…'],
    ['Loading Repositories…', '正在加载仓库…'],
    ["This chat's environment is paused", '此对话的运行环境已暂停'],
    ['Resume environment', '恢复环境'],
    ['Empty table', '空表格'],
    ['Starting terminal…', '正在启动终端…'],
    ['Preview unavailable', '无法预览'],
    ['Files and resources in cloud workspaces', '云端工作区中的文件与资源']
  ];
  for (const [k, v] of expected) {
    assert.equal(i18nDict[k], v, `mismatch for ${k}`);
  }

  // #7 Verifier supplement: both legacy (2.36/2.37) and 2.38.0 Enable browser agent descriptions + 4 cascadeAutoExecutionPolicy descriptions
  assert.ok(i18nDict['Let the agent use browser tools to open URLs, read web pages, and interact with browser content. This gives the agent access to important (and often critical) knowledge and methods of validation, but any browser integration does increase exposure to external malicious parties for security exploits.']);
  assert.ok(i18nDict['Let the agent open URLs, read web pages, and interact with browser content. This gives the agent access to important (and often critical) knowledge and methods of validation, but any browser integration does increase exposure to external malicious parties for security exploits.']);
  assert.ok(i18nDict['The agent never asks for confirmation before executing terminal commands (except those in the Deny list). This provides the agent with the maximum ability to operate over long periods without intervention, but also has the highest risk of the agent executing an unsafe terminal command.']);
  assert.ok(i18nDict['Terminal commands automatically proceed inside the sandbox. A command that needs to leave the sandbox proceeds only if an agent judges it reversible, and otherwise requests review.']);
  assert.ok(i18nDict['The agent always asks for confirmation before executing terminal commands (except those in the Allow list).']);
  assert.ok(i18nDict['Terminal command automatically proceeds if the command runs inside the sandbox. Otherwise, it requests review.']);

  assert.ok(i18nDict['Hide your name, email, and profile photo from the greeting, settings, and feedback screens.']);
  assert.ok(i18nDict["Each run continues this automation's latest unarchived conversation, or starts one if there is none."]);
  assert.ok(i18nDict['Compacted since the last response; counts update after the next one.']);
  assert.ok(i18nDict['Clear history, cookies and site data from the built-in browser, or manage cookies for each site.']);
  assert.ok(i18nDict['Cookies, site storage and cache. Signs you out of all sites in the built-in browser and reloads its open tabs.']);
  assert.ok(i18nDict['An agent is using the built-in browser. Clearing its data signs the agent out of sites and may interrupt its task.']);
  assert.ok(i18nDict["Cookies the built-in browser stores for each site. Deleting a site's cookies usually signs you out of it. Other site data (local storage, IndexedDB, cache) is cleared only by Browsing data → Clear."]);
});

test('v238 runtime i18n unit: preserves leading space on model effort, translates High · 1M, context-usage-panel, and 2.38.0 regexes', () => {
  assert.doesNotMatch(runtimeSrc, /RE_PURE_ALPHA/, 'unused RE_PURE_ALPHA must be removed');
  for (const name of ['DEFAULT_EXCLUDE_I18N', 'APPEARANCE_SKIP_SELECTOR', 'CONTAINER_IMMUTABLE_EXCLUDE_SELECTOR']) {
    const idx = runtimeSrc.indexOf(name);
    assert.ok(idx > 0, `missing ${name}`);
    const stmt = runtimeSrc.slice(idx, runtimeSrc.indexOf(';', idx));
    assert.ok(stmt.includes('.pdf-sdk-root'), `${name} must include .pdf-sdk-root`);
  }

  const { computeTextTranslation, resolveAttrTranslation } = buildI18nHarness();
  const triggerEl = mockEl(['[data-testid="model-selector-trigger"]', 'button'], 'SPAN');

  // Effort levels with leading space (ModelSelectorButton inline span)
  assert.equal(computeTextTranslation(' High', triggerEl), ' 高');
  assert.equal(computeTextTranslation(' Low', triggerEl), ' 低');
  assert.equal(computeTextTranslation(' Medium', triggerEl), ' 中');
  assert.equal(computeTextTranslation(' Minimal', triggerEl), ' 最低');
  assert.equal(computeTextTranslation(' Extra', triggerEl), ' 超高');
  assert.equal(computeTextTranslation(' XHigh', triggerEl), ' 超高');
  assert.equal(computeTextTranslation(' Max', triggerEl), ' 最高');
  assert.equal(computeTextTranslation(' Extra High', triggerEl), ' 超高');
  assert.equal(computeTextTranslation('High', triggerEl), '高');

  // Combined effort + context window suffix
  assert.equal(computeTextTranslation(' High · 1M', triggerEl), ' 高 · 1M');
  assert.equal(computeTextTranslation(' Minimal · 200k', triggerEl), ' 最低 · 200k');
  assert.equal(computeTextTranslation(' Extra High · 1M', triggerEl), ' 超高 · 1M');

  // Scoped [data-testid="context-usage-panel"] strings
  const ctxPanelEl = mockEl(['[data-testid="context-usage-panel"]']);
  assert.equal(computeTextTranslation('Free', ctxPanelEl), '空闲');
  assert.equal(computeTextTranslation('Free', mockEl([])), null, 'Free outside context-usage-panel must not be translated');
  assert.equal(computeTextTranslation('% used', ctxPanelEl), '% 已使用');
  assert.equal(computeTextTranslation(' of ', ctxPanelEl), ' / ');
  assert.equal(computeTextTranslation(' tokens', ctxPanelEl), ' Token');

  // 2.38.0 dynamic regexes
  assert.equal(computeTextTranslation('Show 200 more (1,450 remaining)'), '展开其余 200 项（剩余 1,450 项）');
  assert.equal(computeTextTranslation('Show 50 more'), '展开其余 50 项');
  assert.equal(computeTextTranslation('Show more (12)'), '查看更多 (12)');

  // Native context indicator aria-labels
  assert.equal(resolveAttrTranslation('Context window 85% full'), '上下文窗口已使用 85%');
  assert.equal(
    resolveAttrTranslation('Context window about 92% full, compacted since the last response'),
    '上下文窗口已使用约 92%，自上次回复后已压缩'
  );
  assert.equal(resolveAttrTranslation('42% of the context window used'), '已使用 42% 上下文窗口');
});

test('v238 full i18n coverage: dynamic regexes, scoped short words, and Swarm-only frame isolation', () => {
  const { computeTextTranslation: tr, resolveAttrTranslation: trAttr } = buildI18nHarness(false);
  const { computeTextTranslation: trSwarm, resolveAttrTranslation: trAttrSwarm, SWARM_FRAME_ONLY_DICT } = buildI18nHarness(true);
  const plainEl = mockEl([]);

  // 1) DICT_CI & curly-apostrophe auto-normalization
  assert.equal(trAttr('Gemini API key', plainEl), 'Gemini API 密钥');
  assert.equal(tr('SSH host', plainEl), 'SSH 主机');
  assert.equal(tr('SSH Host…', plainEl), 'SSH 主机…');
  assert.equal(tr('Loading Hosts…', plainEl), '正在加载主机…');
  assert.equal(tr('Approve isn\u2019t available: type this yourself.', plainEl), '不支持直接批准：请自行输入。');
  assert.equal(tr('Waiting for the agents\u2019 windows\u2026', plainEl), '正在等待 Agent 窗口…');
  assert.equal(tr(' · estimated', plainEl), ' · 估算');

  // 2) Modules 1–7 dynamic template regexes
  const dynTextCases = [
    // Module 1: Banked Resets & AI Credits
    ['2 banked resets available', '可用 2 次备用配额重置'],
    ['1 banked reset available', '可用 1 次备用配额重置'],
    ['Use banked reset (3 left)', '使用备用配额重置（剩余 3 次）'],
    [' · Expires Dec 31 (5d left)', ' · 12 月 31 日 到期（剩余 5 天）'],
    ['Redeemed Gemini quota reset! Gemini 3 Pro is back to 100%.', '已兑换 Gemini 配额重置！Gemini 3 Pro 已恢复至 100%。'],
    [
      "When toggled on, Google Antigravity will use your AI credits to fulfill model requests once you're out of model quota. Google Antigravity will always use your model quota first before using AI credits.",
      '开启后，模型配额用尽时 Google Antigravity 将使用您的 AI 点数完成请求，且始终优先消耗模型配额。'
    ],
    // Module 2: Settings
    ['Changes take effect after restarting Antigravity.', '重启 Antigravity 后更改生效。'],
    ['Saved Gemini API key ending in ab12', '已保存尾号为 ab12 的 Gemini API 密钥'],
    ['Low contrast ratio (2.4:1). Text may be hard to read.', '对比度偏低（2.4:1），文字可能难以辨认。'],
    // Module 3: Browser & Chrome Cookie Import & Live Browser
    ['No sites match \u201cgithub\u201d.', '未找到匹配“github”的站点。'],
    ['Could not import cookies for github.com.', '无法导入 github.com 的 Cookie。'],
    [
      'Browser agent waits while you use its tab; other agents keep working. Select Done to hand the tab back.',
      '您使用此标签页期间，Browser agent 会暂停等待，其他 Agent 继续运行。选择“完成”即可交还控制权。'
    ],
    [
      'Browser agent has stopped; other agents keep working. The tab is yours until you select Done.',
      'Browser agent 已停止，其他 Agent 继续运行。在选择“完成”前此标签页归您操作。'
    ],
    // Module 4: Workspace Trust & Computer Use
    ['Trust folders in my-repo?', '信任 my-repo 中的文件夹吗？'],
    ['Always allow Slack (still asks before deleting or sending)', '始终允许 Slack（删除或发送前仍会询问）'],
    ['Never allow Mail', '从不允许 Mail'],
    ['Allow sending email to alice@example.com?', '允许 sending email to alice@example.com 吗？'],
    ['Verified by Antigravity', '已由 Antigravity 验证'],
    ['Relaunch Antigravity to finish Screen Recording.', '重启 Antigravity 以完成屏幕录制权限配置。'],
    [
      'Allow stays disabled until Antigravity verifies this app. You can wait, retry, or deny.',
      '在 Antigravity 完成此应用验证前，“允许”将保持禁用。您可以等待、重试或拒绝。'
    ],
    [
      'Couldn\u2019t verify this app with Antigravity. Allow stays disabled \u2014 retry or deny.',
      '无法通过 Antigravity 验证此应用，“允许”保持禁用——请重试或拒绝。'
    ],
    // Module 5: Automations & Sidecars
    ['Required to save: Trigger, Instructions', '保存前需填写：Trigger, Instructions'],
    ['Step 2 of 4', '第 2 / 4 步'],
    [
      "Connect an account for GitHub, Linear so the agent can run automations while you're offline.",
      '连接 GitHub, Linear 账号，以便 Agent 在您离线时运行自动化任务。'
    ],
    // Module 6: Conversation, Feed, Voice, Plugins/Skills
    ['No connectors match \u201cslack\u201d', '未找到匹配“slack”的连接器'],
    ['No MCP servers found for "linear"', '未找到与“linear”相关的 MCP 服务器'],
    ['Compare responses from 2 models side-by-side to find the best result.', '并排对比 2 个模型的回复，择优选择最佳结果。'],
    ['Retrying transcription (attempt 2)…', '正在重试转写（第 2 次）…'],
    ['Send all (3)', '全部发送 (3)'],
    ['Forked from Build plan', '派生自 Build plan'],
    ['Turn 5', '第 5 轮'],
    ['Select model with ⌘/', '按 ⌘/ 选择模型'],
    [
      '2 agents are working quietly in the background. Anything that needs your input will show up here.',
      '2 个 Agent 正在后台静默运行，需要您处理的事项将显示于此。'
    ],
    ['Upload all local (4)', '上传全部本地项 (4)'],
    // Module 7: Sidebar, SSH, Preview, Move Conv, Update In Progress
    ['Show in Sidebar (3/8)', '在侧边栏显示 (3/8)'],
    ['4 hidden hosts', '4 台已隐藏主机'],
    ["You're signing in on dev-box. Your sign-in stays on that machine.", '您正在 dev-box 上登录，登录状态仅保留在该机器上。'],
    ['Preview unavailable — file too large', '无法预览 — file too large'],
    ['Remove this conversation from its workspace?', '将此对话从所属工作区移除？'],
    ['Remove this conversation from its project?', '将此对话从所属项目移除？'],
    ['Move this conversation to "dev-home"?', '将此对话移至“dev-home”？'],
    [
      'You have 3 conversations in progress. Updating will interrupt them, and they will automatically resume once the update completes.',
      '您有 3 个进行中的对话。更新将暂时中断它们，并在更新完成后自动恢复。'
    ],
    [
      "You have 2 conversations in progress. Updating will cancel them and you'll need to manually restart them.",
      '您有 2 个进行中的对话。更新将取消它们，之后需要您手动重新启动。'
    ]
  ];
  for (const [input, expected] of dynTextCases) {
    assert.equal(tr(input, plainEl), expected, `dynamic text mismatch for: ${input}`);
  }

  // 3) Attribute dynamic regexes & scoped aria-labels
  assert.equal(trAttr('Background color picker', plainEl), '背景色选择器');
  assert.equal(trAttr('Import cookies for github.com', plainEl), '导入 github.com 的 Cookie');
  assert.equal(trAttr('Update cookies for github.com', plainEl), '更新 github.com 的 Cookie');
  assert.equal(trAttr('Delete cookies for github.com', plainEl), '删除 github.com 的 Cookie');
  assert.equal(trAttr('Live tab of Browser agent', plainEl), 'Browser agent 的实时标签页');
  assert.equal(trAttr('Keyboard input for Browser agent', plainEl), 'Browser agent 的键盘输入');
  assert.equal(trAttr('Account this MCP server uses: work', plainEl), '此 MCP 服务器使用的账号：work');
  assert.equal(trAttr('Run Daily Digest now', plainEl), '立即运行 Daily Digest');
  assert.equal(trAttr('Edit Daily Digest in chat', plainEl), '在对话中编辑 Daily Digest');

  const trustBtnEl = mockEl([], 'BUTTON', { 'data-testid': 'folder-trust-btn' });
  const untrustBtnEl = mockEl([], 'BUTTON', { 'data-testid': 'folder-untrust-btn' });
  const appPolSelEl = mockEl([], 'DIV', { 'data-testid': 'computer-app-policy-select-com.apple.Safari' });
  const autoRestartEl = mockEl([], 'BUTTON', { 'data-testid': 'automation-restart' });
  const sidecarToggleEl = mockEl([], 'BUTTON', { 'data-testid': 'sidecar-enable-toggle' });
  assert.equal(trAttr('Trust /Users/dev/app', trustBtnEl), '信任 /Users/dev/app');
  assert.equal(trAttr('Trust /Users/dev/app', plainEl), null, 'Trust <path> must stay scoped');
  assert.equal(trAttr('Untrust /Users/dev/app', untrustBtnEl), '取消信任 /Users/dev/app');
  assert.equal(trAttr('Permission for Safari', appPolSelEl), 'Safari 的权限');
  assert.equal(trAttr('Restart Daily Sync', autoRestartEl), '重启 Daily Sync');
  assert.equal(trAttr('Restart Daily Sync', plainEl), null, 'Restart <name> must stay scoped');
  assert.equal(trAttr('Pause Daily Sync', sidecarToggleEl), '暂停 Daily Sync');
  assert.equal(trAttr('Resume Daily Sync', sidecarToggleEl), '恢复 Daily Sync');

  // 4) Scoped short words & split fragments (positive inside scope + negative outside scope)
  const scopedCases = [
    ['available', '[data-testid="banked-resets-count"]', '可用'],
    ['You have', '[data-testid="banked-reset-offer-hint"]', '您有可用的'],
    ['This will restore your', '[data-testid="banked-reset-confirm-description"]', '此操作会将您的'],
    [', expires Dec 31', '[data-testid="banked-reset-confirm-description"]', '，12 月 31 日 到期'],
    ['no banked resets', '[data-testid="banked-reset-confirm-description"]', '0 次备用配额重置'],
    ['2 banked resets', '[data-testid="banked-reset-confirm-description"]', '2 次备用配额重置'],
    ['3 left', '[data-testid^="banked-reset-row-"]', '剩余 3 次'],
    ['Active', '[data-testid="api-keys-status-badge"]', '已启用'],
    ['Reset', '[data-testid="gemini-api-key-clear-button"]', '重置'],
    ['Add', '[data-testid="api-keys-section"]', '添加'],
    ['Protocol', '[data-testid="url-security-certificate"]', '协议'],
    ['Unknown', '[data-testid="url-security-popover"]', '未知'],
    ['5 cookies', '[data-testid="browser-site-data-site"]', '5 个 Cookie'],
    ['Trust', '[data-testid="workspace-trust-banner-trust-btn"]', '信任'],
    ['Untrust', '[data-testid="folder-untrust-btn"]', '取消信任'],
    ['Trusted', '[data-testid="folder-trust-badge"]', '已信任'],
    ['Always', '[data-testid="computer-app-policies"]', '始终允许'],
    ['Never', '[data-testid^="computer-app-policy-"]', '从不允许'],
    ['Required', '[data-testid$="-required"]', '必填'],
    ['Paused.', '[data-testid="sidecar-detail"]', '已暂停。'],
    ['12 / 50 rows', '[data-testid="csv-row-count"]', '12 / 50 行'],
    ['50 rows', '[data-testid="csv-row-count"]', '50 行']
  ];
  for (const [input, scopeSel, expected] of scopedCases) {
    assert.equal(tr(input, mockEl([scopeSel])), expected, `scoped hit failed for ${input} in ${scopeSel}`);
    assert.equal(tr(input, plainEl), null, `scoped word must NOT translate globally: ${input}`);
  }

  // 5) Module 8: Swarm-only static entries & dynamic regexes strictly isolated to IS_SWARM_PLUGIN_FRAME
  for (const k of Object.keys(SWARM_FRAME_ONLY_DICT)) {
    assert.equal(Object.hasOwn(i18nDict, k), false, `SWARM_FRAME_ONLY_DICT must not duplicate main dict: ${k}`);
  }
  const swarmCases = [
    ['not on roster', '不在花名册'],
    ['No loaded posts match', '已加载发言中无匹配项'],
    ['Retry loading earlier posts', '重试加载更早的发言'],
    ['Searching earlier posts…', '正在搜索更早的发言…'],
    ['Exporting…', '正在导出…'],
    ['Swarm stalled — no agents working', '蜂群已停滞——暂无运行中的 Agent'],
    ['No one is on this thread yet.', '此任务组暂无成员。'],
    ['Loading earlier posts… (40 older)', '正在加载更早的发言…（还有 40 条）'],
    ['Loading 25 earlier posts.', '正在加载更早的 25 条发言。'],
    ['25 earlier posts could not be loaded.', '无法加载更早的 25 条发言。'],
    ['Retry loading 12 earlier posts', '重试加载更早的 12 条发言'],
    ['Show 50 earlier posts (120 older)', '显示更早的 50 条发言（共 120 条更早）'],
    ['#backend is archived: this addresses nobody', '#backend 已归档：此提及不会唤醒任何成员'],
    ['Everyone in #backend', '#backend 中的所有成员'],
    ['builder runs on mac-mini; open it there.', 'builder 运行在 mac-mini 上，请在对应机器打开。'],
    ['Exporting swarm.gif…', '正在导出 swarm.gif…'],
    ['Rendering swarm.gif…', '正在渲染 swarm.gif…'],
    ['Exporting 65%', '正在导出 65%'],
    ['Exported swarm.gif (42 frames, 1.2 MB)', '已导出 swarm.gif（42 帧，1.2 MB）'],
    ['Download swarm.gif', '下载 swarm.gif'],
    ['42 frames · 1.2 MB', '42 帧 · 1.2 MB'],
    ['@worker-1 ran out of quota', '@worker-1 配额已耗尽'],
    ['@worker-1 looks stuck', '@worker-1 似乎受阻'],
    ['@worker-1 hit an error', '@worker-1 遇到错误'],
    ['Working for @coordinator', '正在为 @coordinator 工作'],
    ['3 bees', '3 只工蜂'],
    ['Open @verifier', '打开 @verifier']
  ];
  for (const [input, expected] of swarmCases) {
    assert.equal(trSwarm(input, plainEl), expected, `swarm frame mismatch for: ${input}`);
    assert.notEqual(tr(input, plainEl), expected, `swarm rule leaked to main frame for: ${input}`);
  }
  assert.equal(trAttrSwarm('Go to #14 on the Board', plainEl), '跳至讨论板 #14');
  assert.equal(trAttrSwarm('Go to #14 (verifier)', plainEl), '跳至 #14（verifier）');
  assert.equal(trAttr('Go to #14 on the Board', plainEl), null);
});

test('v238 runtime real Chrome DOM: holiday snow unoccluded, context indicator warning color preserved, pdf-sdk-root excluded, model effort spacing intact', async (t) => {
  const { chromium } = require('playwright');
  const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  sharedBrowser ||= await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_PATH || (fs.existsSync(chromePath) ? chromePath : undefined)
  });
  const page = await sharedBrowser.newPage({ viewport: { width: 1200, height: 800 } });
  t.after(() => page.close());

  await page.route('**/*', (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html>
      <html>
        <head>
          <style>
            .surface-composer { position: relative; border-radius: 21px; }
            .surface-composer-card { position: relative; z-index: 1; border-radius: 20px; }
            .pointer-events-none.absolute.inset-0 { position: absolute; inset: 0; pointer-events: none; z-index: 2; }
            .text-warning { color: var(--warning) !important; }
            [data-testid="holiday-frost-dismiss-button"] { box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25); opacity: 0.72; color: rgb(12, 34, 56); font-weight: 400; }
            body[data-agy-theme] .agy-sidebar-raised { box-shadow: inset 0 1px 0 #FFFFFF, inset 0 0 0 1px rgb(10 10 12 / 0.07), 0 1px 2px rgb(10 10 12 / 0.06); }
            body[data-agy-theme] .agy-sidebar-raised:hover { box-shadow: inset 0 1px 0 #FFFFFF, inset 0 0 0 1px rgb(10 10 12 / 0.12), 0 1px 3px rgb(10 10 12 / 0.1); }
            body[data-agy-theme] [data-slot="toggle-group"] > button[data-pressed] { box-shadow: inset 0 1px 0 #FFFFFF, 0 1px 2px rgb(10 10 12 / 0.08); }
          </style>
        </head>
        <body data-agy-theme="default">
          <button data-testid="new-conversation-button" class="agy-sidebar-raised">+ New conversation</button>
          <div data-slot="toggle-group">
            <button id="pressed-toggle-btn" data-pressed="">Light</button>
          </div>
          <div id="antigravity.agentSidePanelInputBox" class="surface-composer">
            <div data-testid="holiday-snow-overlay" class="pointer-events-none absolute inset-0 z-[2]">
              <div data-testid="holiday-snow-ridge-hit"></div>
              <button data-testid="holiday-frost-dismiss-button">Hide snow</button>
            </div>
            <div class="surface-composer-card">
              <div aria-hidden="true" data-testid="holiday-frost-overlay" class="pointer-events-none absolute inset-0 -z-[1] overflow-hidden rounded-[inherit]"></div>
              <input id="composer-input" type="text" />
              <div class="agy-composer-footer">
                <div>
                  <button data-testid="model-selector-trigger">
                    <span id="model-label">Gemini 4 Neon<span id="model-effort" class="opacity-70"> High</span></span>
                  </button>
                  <button data-testid="model-selector-trigger" id="model-ctx-btn">
                    <span id="model-ctx-label">Gemini 4 Neon<span id="model-effort-ctx" class="opacity-70"> High · 1M</span></span>
                  </button>
                </div>
                <div>
                  <button data-testid="context-usage-indicator" class="text-warning" aria-label="Context window about 85% full, compacted since the last response">
                    <svg id="ctx-svg" width="16" height="16"><circle cx="8" cy="8" r="6"></circle></svg>
                  </button>
                  <button data-testid="send-button">Send</button>
                </div>
              </div>
            </div>
          </div>
          <div data-testid="context-usage-panel">
            <span id="ctx-title">Context Window</span>
            <span id="ctx-free">Free</span>
            <span id="ctx-pct">85</span><span id="ctx-pct-suffix">% used</span>
          </div>
          <div class="pdf-sdk-root">
            <span id="pdf-text">Settings</span>
            <span id="pdf-high">High</span>
            <span id="pdf-manage">Manage</span>
          </div>
        </body>
      </html>`
    })
  );

  await page.goto('http://fixture.invalid/');
  await page.evaluate(
    runtimeSrc.replace('__AG_BOOT_PAYLOAD__', () =>
      JSON.stringify({
        version: '20261204-v6.1.7-eric.2',
        platform: 'darwin',
        enabled: true,
        preset: 'high-contrast',
        themeMode: 'light',
        cssText: cssSrc,
        i18nDict,
        modules: { theme: true, i18n: true, metrics: false, quota: false, tokenAnalytics: false, contextMenu: false, deadlockHealer: false, zoomShortcuts: false }
      })
    )
  );
  await page.waitForTimeout(150);

  const res = await page.evaluate(() => {
    const snow = getComputedStyle(document.querySelector('[data-testid="holiday-snow-overlay"]'));
    const dismissEl = document.querySelector('[data-testid="holiday-frost-dismiss-button"]');
    const dismiss = getComputedStyle(dismissEl);
    const ctxBtnEl = document.querySelector('[data-testid="context-usage-indicator"]');
    const ctxBtn = getComputedStyle(ctxBtnEl);
    const ctxSvg = getComputedStyle(document.getElementById('ctx-svg'));
    const outer = getComputedStyle(document.querySelector('.surface-composer'));
    const card = getComputedStyle(document.querySelector('.surface-composer-card'));
    return {
      snowBg: snow.backgroundColor,
      snowBorderB: snow.borderBottomWidth,
      dismissShadow: dismiss.boxShadow,
      dismissOpacity: dismiss.opacity,
      dismissWeight: dismiss.fontWeight,
      dismissColor: dismiss.color,
      dismissText: dismissEl.textContent,
      ctxBtnColor: ctxBtn.color,
      ctxSvgColor: ctxSvg.color,
      ctxAria: ctxBtnEl.getAttribute('aria-label'),
      outerBg: outer.backgroundColor,
      outerRadius: outer.borderRadius,
      cardBg: card.backgroundColor,
      cardRadius: card.borderRadius,
      modelText: document.getElementById('model-label').textContent,
      modelCtxText: document.getElementById('model-ctx-label').textContent,
      ctxPanelTitle: document.getElementById('ctx-title').textContent,
      ctxPanelFree: document.getElementById('ctx-free').textContent,
      ctxPanelPctSuffix: document.getElementById('ctx-pct-suffix').textContent,
      pdfTexts: ['pdf-text', 'pdf-high', 'pdf-manage'].map((id) => document.getElementById(id).textContent)
    };
  });

  // 1) Holiday snow layer unoccluded & dismiss button flat without tray override
  assert.equal(res.snowBg, 'rgba(0, 0, 0, 0)', 'holiday-snow-overlay must stay completely transparent');
  assert.equal(res.snowBorderB, '0px', 'holiday-snow-overlay must not get bottom border');
  assert.equal(res.dismissShadow, 'none', 'holiday-frost-dismiss-button must have box-shadow: none');
  assert.equal(res.dismissWeight, '400', 'holiday-frost-dismiss-button must not be hit by composer tray font-weight override');
  assert.equal(res.dismissColor, 'rgb(12, 34, 56)', 'holiday-frost-dismiss-button must not be hit by composer tray color override');
  assert.equal(res.dismissOpacity, '0.72', 'holiday-frost-dismiss-button must not be forced to opacity 1');
  assert.equal(res.dismissText, '隐藏飘雪');

  // 2) Outer frame tray backing + native concentric radii
  assert.equal(res.outerBg, 'rgb(240, 238, 230)', '.surface-composer provides warm tray backing');
  assert.equal(res.outerRadius, '21px', '.surface-composer keeps official 21px radius');
  assert.equal(res.cardBg, 'rgb(250, 249, 245)', '.surface-composer-card keeps parchment card bg');
  assert.equal(res.cardRadius, '20px', '.surface-composer-card keeps official 20px radius');

  // 3) Context usage indicator preserves 80% warning amber color (#9F6B19 -> rgb(159, 107, 25))
  assert.equal(res.ctxBtnColor, 'rgb(159, 107, 25)', 'context-usage-indicator .text-warning must keep light --warning amber');
  assert.equal(res.ctxSvgColor, 'rgb(159, 107, 25)', 'context-usage-indicator child svg must inherit warning amber');
  assert.equal(res.ctxAria, '上下文窗口已使用约 85%，自上次回复后已压缩');

  // 4) Model effort spacing & combined suffix
  assert.equal(res.modelText, 'Gemini 4 Neon 高');
  assert.equal(res.modelCtxText, 'Gemini 4 Neon 高 · 1M');

  // 5) Scoped context-usage-panel
  assert.equal(res.ctxPanelTitle, '上下文窗口');
  assert.equal(res.ctxPanelFree, '空闲');
  assert.equal(res.ctxPanelPctSuffix, '% 已使用');

  // 6) .pdf-sdk-root completely excluded from i18n
  assert.deepEqual(res.pdfTexts, ['Settings', 'High', 'Manage']);

  // 7) Dark mode :hover keeps amber warning color (#D9A441 -> rgb(217, 164, 65)) on context-usage-indicator & native color on Hide snow
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-ag-theme-mode', 'dark');
    document.body.classList.add('dark');
  });
  await page.locator('[data-testid="context-usage-indicator"]').hover();
  const darkCtxHover = await page.evaluate(() => ({
    btn: getComputedStyle(document.querySelector('[data-testid="context-usage-indicator"]')).color,
    svg: getComputedStyle(document.getElementById('ctx-svg')).color
  }));
  assert.equal(darkCtxHover.btn, 'rgb(217, 164, 65)', 'dark mode hovered context-usage-indicator must retain --warning amber');
  assert.equal(darkCtxHover.svg, 'rgb(217, 164, 65)', 'dark mode hovered context-usage-indicator svg must retain --warning amber');
  await page.locator('[data-testid="holiday-frost-dismiss-button"]').hover({ force: true });
  const darkDismissHover = await page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="holiday-frost-dismiss-button"]')).color);
  assert.equal(darkDismissHover, 'rgb(12, 34, 56)', 'dark mode hovered Hide snow button must not be forced to #FAF9F5');

  // 8) Plan B composer elevation (no #3D3D3A hard border, soft elevation shadow without white inset) & flat raised sidebar/toggle buttons (light & dark + hover)
  for (const mode of ['light', 'dark']) {
    await page.evaluate((m) => {
      document.documentElement.setAttribute('data-ag-theme-mode', m);
      document.documentElement.setAttribute('data-ag-wax-seal', 'on');
      document.body.classList.toggle('dark', m === 'dark');
    }, mode);
    await page.locator('#composer-input').focus();
    await page.waitForTimeout(220);
    const compFocus = await page.evaluate(() => {
      const outer = getComputedStyle(document.querySelector('.surface-composer'));
      const card = getComputedStyle(document.querySelector('.surface-composer-card'));
      const newConv = getComputedStyle(document.querySelector('[data-testid="new-conversation-button"]'));
      const pressed = getComputedStyle(document.getElementById('pressed-toggle-btn'));
      return {
        outerBorderW: outer.borderTopWidth,
        outerBorderColor: outer.borderTopColor,
        outerPadTop: outer.paddingTop,
        outerShadow: outer.boxShadow,
        cardShadow: card.boxShadow,
        newConvShadow: newConv.boxShadow,
        newConvBorderW: newConv.borderTopWidth,
        pressedShadow: pressed.boxShadow,
        pressedBorderW: pressed.borderTopWidth
      };
    });
    assert.equal(compFocus.outerBorderW, '0px', `${mode} focused composer uses soft shadow ring, not hard border`);
    assert.notEqual(compFocus.outerBorderColor, 'rgb(61, 61, 58)', `${mode} focused composer must not have #3D3D3A border`);
    assert.equal(compFocus.outerPadTop, '1px', `${mode} composer keeps 1px concentric padding for 21px/20px radii`);
    assert.notEqual(compFocus.outerShadow, 'none', `${mode} focused composer outer frame has Plan B soft elevation`);
    assert.ok(compFocus.outerShadow.includes('0px 0px 0px 4px'), `${mode} composer outer frame keeps 4px outer ring to seat holiday snow ridge at -5px`);
    assert.ok(compFocus.outerShadow.includes('0px 0px 0px 5px'), `${mode} composer outer frame keeps 5px outer hairline ring`);
    assert.notEqual(compFocus.cardShadow, 'none', `${mode} focused composer card has Plan B soft elevation`);
    assert.ok(!/inset/i.test(compFocus.outerShadow), `${mode} composer outer frame must not contain inset white highlight`);
    assert.ok(!/inset/i.test(compFocus.cardShadow), `${mode} composer inner card must not contain inset white highlight`);
    assert.equal(compFocus.newConvShadow, 'none', `${mode} .agy-sidebar-raised strips native white inset highlight`);
    assert.equal(compFocus.newConvBorderW, '1px', `${mode} .agy-sidebar-raised gets clean 1px flat border`);
    assert.equal(compFocus.pressedShadow, 'none', `${mode} pressed toggle-group button strips native white inset highlight`);
    assert.equal(compFocus.pressedBorderW, '1px', `${mode} pressed toggle-group button gets clean 1px flat border`);

    await page.locator('[data-testid="new-conversation-button"]').hover();
    await page.locator('#pressed-toggle-btn').hover();
    const hoverRaised = await page.evaluate(() => ({
      newConvShadow: getComputedStyle(document.querySelector('[data-testid="new-conversation-button"]')).boxShadow,
      pressedShadow: getComputedStyle(document.getElementById('pressed-toggle-btn')).boxShadow
    }));
    assert.equal(hoverRaised.newConvShadow, 'none', `${mode} hovered .agy-sidebar-raised stays flat with zero white highlight`);
    assert.equal(hoverRaised.pressedShadow, 'none', `${mode} hovered pressed toggle button stays flat`);
  }
});

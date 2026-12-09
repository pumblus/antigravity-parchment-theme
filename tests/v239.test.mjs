import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const cssSrc = fs.readFileSync(path.join(ROOT, 'core/theme.css'), 'utf8');
const runtimeSrc = fs.readFileSync(path.join(ROOT, 'core/runtime.js'), 'utf8');
const daemonSrc = fs.readFileSync(path.join(ROOT, 'core/daemon.mjs'), 'utf8');
const i18nRaw = fs.readFileSync(path.join(ROOT, 'core/i18n.json'), 'utf8');
const i18nDict = JSON.parse(i18nRaw);

function sliceBetween(src, startMarker, endMarker) {
  const s = src.indexOf(startMarker);
  assert.ok(s >= 0, `missing start marker: ${startMarker}`);
  const e = src.indexOf(endMarker, s);
  assert.ok(e > s, `missing end marker: ${endMarker}`);
  return src.slice(s, e);
}

function buildI18nHarness({ isSwarm = false, overrideDict = {} } = {}) {
  const dictWithOverrides = Object.assign({}, i18nDict, overrideDict);
  const overrideKeys = Object.keys(overrideDict);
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
    const boot = { i18nDict: __dict, i18nOverrideKeys: __overrideKeys };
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
    ({ computeTextTranslation, resolveAttrTranslation, dictLookup, hasUserOverrideKey, lookupUserOverride });
  `;
  return vm.runInNewContext(script, { __dict: dictWithOverrides, __overrideKeys: overrideKeys });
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

test('v239 i18n dictionary: exact 2,848 entries, zero collisions, 2.39.0 strings & builtin skills present, forbidden keys absent', () => {
  const rawKeys = [...i18nRaw.matchAll(/^  ("(?:[^"\\]|\\.)*"):/gm)].map((m) => JSON.parse(m[1]));
  assert.equal(rawKeys.length, 2848);
  assert.equal(Object.keys(i18nDict).length, 2848);
  assert.equal(new Set(rawKeys).size, rawKeys.length, 'no duplicate keys');
  assert.equal(
    new Set(rawKeys.map((k) => k.toLowerCase().replace(/[\u2018\u2019]/g, "'"))).size,
    rawKeys.length,
    'no case or straight/curly apostrophe collisions'
  );

  // Forbidden upstream sentence fragments & risky bare 1-word global keys
  for (const forbidden of [
    'when working in this project.',
    'to have the agent generate a plan.',
    'to be installed.',
    'Light',
    'Dark',
    'System',
    'Primary',
    'Apply',
    'Agents'
  ]) {
    assert.equal(Object.hasOwn(i18nDict, forbidden), false, `forbidden global key must stay absent: ${forbidden}`);
  }

  // Verified 2.39.0 static strings across Request Review, Forking, Snooze/Wake, Models/Credits, Sidebar/Browser, Skills
  const expected = [
    ['Run commands in sandbox; ask before sensitive operations.', '在沙盒内运行命令；敏感操作前先征得您确认。'],
    ['Creating Fork...', '正在创建分叉...'],
    ['Current Folder', '当前文件夹'],
    ['New Git Worktree', '新建 Git Worktree'],
    ['Deleted conversation', '已删除的对话'],
    ['Original conversation', '原对话'],
    ['Open Original conversation', '打开原对话'],
    ['Snooze', '延后提醒'],
    ['Snoozed', '已延后'],
    ['Wake now', '立即唤醒'],
    ['Guided model selection', '引导式模型选择'],
    ['Other plan options', '其他套餐选项'],
    ['Relaunch', '重新启动'],
    ['Relaunching...', '正在重新启动...'],
    ['View archived in the sidebar (Customize Sidebar).', '可在侧边栏（自定义侧边栏）中查看已归档内容。'],
    ['Pin Project', '置顶项目'],
    ['Pin Workspace', '置顶工作区'],
    ['Copy Workspace Name', '复制工作区名称'],
    ['Save Image', '另存图片'],
    ['Telemetry is turned off for your account.', '您的账号已关闭遥测上报。'],
    ['Approved Sites', '已批准的网站'],
    ['Add Skill', '添加技能'],
    ['Unread mention', '未读提及'],
    ['· Offline', '· 离线'],
    ['Next: Review Permissions', '下一步：审阅权限']
  ];
  for (const [en, zh] of expected) {
    assert.equal(i18nDict[en], zh, `mismatch for ${en}`);
  }

  // Verify 14 built-in skill descriptions (8 upstream + 6 local 2.39.0 skills)
  const skillPrefixes = [
    'Comprehensive guide and reference for the Antigravity Customization System.',
    'Provides a comprehensive guide, quick reference, and sitemap for Google Antigravity',
    'How to render rich interactive HTML widgets inline in the chat',
    'Build, package, and debug MCP Apps for Antigravity:',
    "Migrates the user's MCP servers, skills, slash commands",
    'Automatically migrate legacy workflows to modern skills',
    'How to write and run a dynamic workflow script with the `run_workflow` tool:',
    'Guidelines for interacting with GitHub and request permissions',
    'Manage local Antigravity conversations programmatically over HTTP+JSON:',
    'Discover UI plugin panels relevant to the current task',
    'ONLY for the native-swarm worker whose brief says it is the monitor.'
  ];
  const allKeys = Object.keys(i18nDict);
  for (const prefix of skillPrefixes) {
    assert.ok(
      allKeys.some((k) => k.startsWith(prefix)),
      `missing built-in skill description starting with: ${prefix}`
    );
  }
});

test('v239 i18n unit: replaceTrimmedRegex whitespace preservation, relaunching, override precedence, SETTINGS_SCOPED_SHORT_WORDS & 20-selector excludeI18n parity', () => {
  // 1) Zero remaining raw.replace(RE_*) sites & single-source DEFAULT_EXCLUDE_I18N_IMMUTABLE parity
  assert.doesNotMatch(runtimeSrc, /raw\.replace\(RE_/, 'anchored RE_* must use replaceTrimmedRegex instead of raw.replace');
  const immBlock = sliceBetween(runtimeSrc, 'const DEFAULT_EXCLUDE_I18N_IMMUTABLE = [', '];');
  const requiredExcludes = [
    'automation-command-text',
    'dynamic-oauth-callback-uri',
    'live-browser-tab-address',
    'workspace-trust-folder',
    'computer-confirmation-agent',
    'computer-confirmation-message',
    'computer-app-policy-message',
    'sidebar-agent-row-summary',
    'conversation-hover-card-machine-name',
    'mobile-deployment-name',
    'breadcrumb-collapsible-label',
    'user-mcp-server-name',
    'user-mcp-server-url',
    'url-security-host',
    'external-link-confirm-uri',
    'webview-download-filename',
    'data-agy-ext-root',
    'data-agy-powertools-root',
    'ag-ta-cursor-tip',
    'pdf-sdk-root'
  ];
  for (const tok of requiredExcludes) {
    assert.ok(immBlock.includes(tok), `DEFAULT_EXCLUDE_I18N_IMMUTABLE missing ${tok}`);
  }
  assert.ok(
    runtimeSrc.includes('const DEFAULT_EXCLUDE_I18N = DEFAULT_EXCLUDE_I18N_IMMUTABLE.concat('),
    'DEFAULT_EXCLUDE_I18N must derive from DEFAULT_EXCLUDE_I18N_IMMUTABLE'
  );
  assert.ok(
    runtimeSrc.includes('const CONTAINER_IMMUTABLE_EXCLUDE_SELECTOR = DEFAULT_EXCLUDE_I18N_IMMUTABLE'),
    'CONTAINER_IMMUTABLE_EXCLUDE_SELECTOR must derive from DEFAULT_EXCLUDE_I18N_IMMUTABLE'
  );

  // 2) Whitespace-padded anchored dynamic regexes preserve outer whitespace
  const { computeTextTranslation: tr, resolveAttrTranslation: trAttr } = buildI18nHarness();
  const plainEl = mockEl([]);
  assert.equal(tr(' 85% left ', plainEl), ' 85% 剩余 ');
  assert.equal(tr(' 12 files changed\n', plainEl), ' 12 个文件变更\n');
  assert.equal(tr('\n  Turn 5\n', plainEl), '\n  第 5 轮\n');
  assert.equal(tr('Changes take effect after relaunching Antigravity.', plainEl), '重启 Antigravity 后更改生效。');
  assert.equal(tr('Snoozed "Fix auth"', plainEl), '已延后“Fix auth”');
  assert.equal(tr('Until Tomorrow, 9:00 AM.', plainEl), '延后至明天 9:00 AM。');
  assert.equal(tr('Until Mon, 9:00 AM.', mockEl(['[role="status"]'])), '延后至 Mon, 9:00 AM。');
  assert.equal(tr('Until Mon, 9:00 AM.', plainEl), null, 'generic Until ... outside toast/menu must stay untranslated');
  assert.equal(tr('Allow sending email to alice@example.com?', plainEl), null, 'must not Chinglish-splice English verb clauses');
  assert.equal(tr('Allow Slack?', plainEl), '允许 Slack 吗？');
  assert.equal(tr('Required to save: Trigger, Instructions', plainEl), '保存前需填写：触发条件、指令');
  assert.equal(tr('Preview unavailable — file too large', plainEl), '无法预览 — 文件过大');
  assert.equal(
    trAttr('Context window about 92% full, compacted since the last response', plainEl),
    '上下文窗口已使用约 92%，自上次回复后已压缩'
  );

  // 3) user/i18n.override.json precedence over scoped & contextual rules
  const { computeTextTranslation: trOv } = buildI18nHarness({
    overrideDict: {
      Free: '自定义空闲',
      Active: '自定义启用',
      Trust: '自定义信任',
      New: '自定义新建',
      Comment: '自定义评论',
      Quote: '自定义引用'
    }
  });
  assert.equal(trOv('Free', mockEl(['[data-testid="context-usage-panel"]'])), '自定义空闲');
  assert.equal(trOv('Active', mockEl(['[data-testid="api-keys-status-badge"]'])), '自定义启用');
  assert.equal(trOv('Trust', mockEl(['[data-testid="folder-trust-btn"]'])), '自定义信任');
  assert.equal(trOv('New', mockEl(['button'], 'BUTTON')), '自定义新建');
  assert.equal(trOv('Comment', mockEl(['button'], 'BUTTON')), '自定义评论');
  assert.equal(trOv('Quote', mockEl(['button'], 'BUTTON')), '自定义引用');

  // 4) SETTINGS_SCOPED_SHORT_WORDS: Tab, Strong, Fill, Narrow, Wide
  const settingsEl = mockEl(['.settings-modal-container']);
  const optionEl = mockEl(['[role="option"]']);
  for (const [word, expectedZh] of [
    ['Tab', 'Tab 补全'],
    ['Strong', '高对比度'],
    ['Fill', '铺满全宽'],
    ['Narrow', '居中紧凑'],
    ['Wide', '全宽铺开']
  ]) {
    assert.equal(tr(word, plainEl), null, `${word} must stay untranslated outside settings/options`);
    assert.equal(tr(word, settingsEl), expectedZh, `${word} must translate inside .settings-modal-container`);
    assert.equal(tr(word, optionEl), expectedZh, `${word} must translate inside [role="option"]`);
  }
});

test('v239 CSS invariants: zero #FFFFFF/:has()/inset-white, 2.39.0 zero-shadow flattening, neutralized highlight, 3 shimmer classes, slash wrap & zero orphan vars', () => {
  const uncommented = cssSrc.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(uncommented, /#FFFFFF\b/i, 'theme.css must contain zero pure #FFFFFF');
  assert.doesNotMatch(uncommented, /:has\(/i, 'theme.css must contain zero :has() selectors');
  assert.doesNotMatch(uncommented, /inset\s+0\s+1px\s+0\s+#fff/i, 'theme.css must contain zero inset white top highlights');

  // 2.39.0 zero-shadow flattening
  for (const sel of ['.agy-takeover-card', '.agy-scroll-bottom', '.compact-tooltip', '.agy-selection-pill']) {
    assert.ok(uncommented.includes(sel), `missing zero-shadow flattening rule for ${sel}`);
  }
  assert.match(
    uncommented,
    /\[data-testid="sidebar-section-highlight"\][\s\S]*?--ag-sidebar-highlight-bg/,
    'sidebar-section-highlight must use neutral warm stone/oat tokens instead of Clay'
  );
  // 3 shimmer pause classes under hidden window
  for (const cls of ['.shimmer-text-mask', '.shimmer-text-track', '.shimmer-text-content']) {
    assert.ok(
      uncommented.includes(`html:not([data-ag-perf-shield="off"])[data-ag-window-hidden="1"] ${cls}`),
      `perfShield hidden-window pause missing ${cls}`
    );
  }
  // Settings search input focus + no-:has() slash menu wrap + TA scope/multi-date
  assert.ok(uncommented.includes('[data-testid="settings-search-input"]'), 'settings-search-input must be in search-focus rule');
  assert.ok(uncommented.includes('[data-ag-slash-menu="1"]'), 'missing [data-ag-slash-menu="1"] styles');
  assert.ok(uncommented.includes('[data-ag-slash-item="1"]'), 'missing [data-ag-slash-item="1"] styles');
  for (const cls of ['.ag-ta-scope-group', '.ag-ta-scope-btn', '.ag-ta-date-bar.selected', '.ag-ta-date-multi-hint']) {
    assert.ok(uncommented.includes(cls), `missing Token Analytics style ${cls}`);
  }

  // Zero orphan --ag-* vars in slash wrap block under PART IV core widgets
  const coreWidgetsCss = sliceBetween(cssSrc, '/* __AG_CORE_WIDGETS_CSS_START__ */', '/* __AG_TOKEN_ANALYTICS_CSS_START__ */').replace(/\/\*[\s\S]*?\*\//g, '');
  const slashBlock = sliceBetween(coreWidgetsCss, '[data-ag-slash-menu="1"]', '.ag-native-perf-sec');
  assert.doesNotMatch(slashBlock, /var\(--ag-/, 'slash wrap CSS in PART IV must not depend on theme-layer --ag-* vars');
});

test('v239 Token Analytics unit: Gemini 4 official 2026-12-01 rates, All/App/CLI scope filtering & multi-date union view-model', () => {
  const taStart = runtimeSrc.indexOf('const taPricingMemo = new Map();');
  const taEnd = runtimeSrc.indexOf('const uiState = {');
  assert.ok(taStart > 0 && taEnd > taStart, 'Token Analytics pricing/view-model block not found');
  const taVmBlock = runtimeSrc.slice(taStart, taEnd);

  const ctx = vm.createContext({
    boot: { tokenPricing: null },
    taFilterAndSortSessions: (sessions) => sessions,
    taGetMetricVal: (row, m) => Number(row?.[m] || 0),
    taMakeEmptyTotals: () => ({ calls: 0, inTok: 0, cacheRead: 0, outTok: 0, thinkTok: 0, respTok: 0, total: 0, weighted: 0, billable: 0, costUsd: 0 }),
    taAddTotals: (dst, src) => {
      dst.calls += Number(src.calls || 0);
      dst.inTok += Number(src.inTok || 0);
      dst.cacheRead += Number(src.cacheRead || 0);
      dst.outTok += Number(src.outTok || 0);
      dst.total += Number(src.total || 0);
      dst.weighted += Number(src.weighted || 0);
      dst.billable += Number(src.billable || 0);
    },
    taCalcCacheRate: (t) => (t.inTok + t.cacheRead > 0 ? t.cacheRead / (t.inTok + t.cacheRead) : null),
    taCalcDateRangeBounds: () => null,
    taIsDateInRange: () => true
  });
  vm.runInContext(
    `${taVmBlock}\nglobalThis.api = { taResolveModelPricing, taComputeViewModel };`,
    ctx
  );

  // 1) Gemini 4 official API rates (effective 2026-12-01)
  const carbon = ctx.api.taResolveModelPricing('Gemini 4 Carbon (High)', 'Gemini');
  assert.deepEqual(JSON.parse(JSON.stringify(carbon)), { in: 4, cache: 0.2, out: 20, approx: false });
  const argon = ctx.api.taResolveModelPricing('Gemini 4 Argon', 'Argon');
  assert.deepEqual(JSON.parse(JSON.stringify(argon)), { in: 4, cache: 0.2, out: 20, approx: false });
  const neon = ctx.api.taResolveModelPricing('Gemini 4 Neon (High)', 'Gemini');
  assert.deepEqual(JSON.parse(JSON.stringify(neon)), { in: 3, cache: 0.15, out: 15, approx: false });
  const hydrogen = ctx.api.taResolveModelPricing('Gemini 4 Hydrogen (Medium)', 'Gemini');
  assert.deepEqual(JSON.parse(JSON.stringify(hydrogen)), { in: 1.5, cache: 0.075, out: 7.5, approx: false });
  const orchCarbon = ctx.api.taResolveModelPricing('Orchestrator (Carbon)', 'Gemini');
  assert.deepEqual(JSON.parse(JSON.stringify(orchCarbon)), { in: 4, cache: 0.2, out: 20, approx: true });

  // 2) Scope filtering + multi-date union selection math
  const nowSec = Math.floor(new Date('2026-12-08T12:00:00').getTime() / 1000);
  const payload = {
    nowSec,
    conversations: {
      cApp: { id: 'cApp', store: 'app', title: 'App chat', projectKey: 'p1', projectName: 'dev-home', source: 'desktop', isSubagent: false, isSideQuestion: false, rootId: 'cApp', lastTs: nowSec },
      cCli: { id: 'cCli', store: 'cli', title: 'CLI run', projectKey: 'p2', projectName: 'cli-proj', source: 'cli', isSubagent: false, isSideQuestion: false, rootId: 'cCli', lastTs: nowSec }
    },
    facts: [
      { date: '2026-12-06', cid: 'cApp', store: 'app', model: 'Gemini 4 Neon', pool: 'Gemini', scenario: 'chat', subagentType: '', calls: 2, inTok: 100, cacheRead: 200, outTok: 50, thinkTok: 0, respTok: 50, total: 350, weighted: 420, billable: 150 },
      { date: '2026-12-07', cid: 'cApp', store: 'app', model: 'Gemini 4 Neon', pool: 'Gemini', scenario: 'tools', subagentType: '', calls: 1, inTok: 300, cacheRead: 0, outTok: 100, thinkTok: 0, respTok: 100, total: 400, weighted: 900, billable: 400 },
      { date: '2026-12-08', cid: 'cCli', store: 'cli', model: 'Claude Opus 5.5', pool: 'Claude', scenario: 'internal', subagentType: '', calls: 1, inTok: 500, cacheRead: 0, outTok: 100, thinkTok: 0, respTok: 100, total: 600, weighted: 1100, billable: 600 }
    ]
  };
  const baseState = {
    metric: 'weighted',
    rangeDays: 30,
    scope: 'all',
    selectedDates: new Set(),
    selectedDate: null,
    selectedProject: 'ALL',
    selectedModel: null,
    modelGroup: 'model',
    selectedScenario: null
  };

  const vmAll = ctx.api.taComputeViewModel(payload, baseState);
  assert.equal(vmAll.kpi.calls, 4);
  const vmCli = ctx.api.taComputeViewModel(payload, { ...baseState, scope: 'cli' });
  assert.equal(vmCli.kpi.calls, 1);
  assert.equal(vmCli.kpi.total, 600);
  const vmUnion = ctx.api.taComputeViewModel(payload, { ...baseState, selectedDates: new Set(['2026-12-06', '2026-12-08']) });
  assert.equal(vmUnion.kpi.calls, 3, 'multi-date union includes Dec 6 (2 calls) + Dec 8 (1 call), skips Dec 7');
  assert.equal(vmUnion.kpi.windowDays, 2);
});

test('v239 daemon unit: forked live metrics filter, step_type=23 compaction billing, CLI store + scope + multi-date union & Amark v3 bridge', async () => {
  const norm = (x) => JSON.parse(JSON.stringify(x));
  const encodeVarint = (v) => {
    const bytes = [];
    let n = BigInt(v);
    do {
      let b = Number(n & 0x7fn);
      n >>= 7n;
      if (n > 0n) b |= 0x80;
      bytes.push(b);
    } while (n > 0n);
    return Buffer.from(bytes);
  };
  const pVar = (f, v) => Buffer.concat([encodeVarint((f << 3) | 0), encodeVarint(v)]);
  const pBytes = (f, buf) => {
    const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
    return Buffer.concat([encodeVarint((f << 3) | 2), encodeVarint(b.length), b]);
  };
  const mkKv = (k, v) => pBytes(20, Buffer.concat([pBytes(1, k), pBytes(2, v)]));
  const mkGenRow = ({ cid, reqId = '', inTok = 100, outTok = 50, cacheRead = 400, enumId = 1532, slug = 'gemini-4-neon', ttft = 1, stream = 2 }) => {
    const usage = Buffer.concat([pVar(1, enumId), pVar(2, inTok), pVar(3, outTok), pVar(5, cacheRead), pVar(6, 1)]);
    const kvBufs = [mkKv('cascade_id', cid)];
    if (reqId) kvBufs.push(mkKv('request_id', reqId));
    return pBytes(1, Buffer.concat([pBytes(4, usage), pBytes(11, pVar(1, ttft)), pBytes(12, pVar(1, stream)), pBytes(19, slug), ...kvBufs]));
  };
  const mkStepMeta = ({ tsSec, compUsage = null }) => {
    const parts = [pBytes(1, pVar(1, tsSec))];
    if (compUsage) {
      const cu = Buffer.concat([
        pVar(1, compUsage.enumId || 1532),
        pVar(2, compUsage.inTok || 0),
        pVar(3, compUsage.outTok || 0),
        pVar(5, compUsage.cacheRead || 0),
        pVar(6, compUsage.apiProvider || 1),
        compUsage.reqId ? pBytes(7, compUsage.reqId) : Buffer.alloc(0)
      ]);
      parts.push(pBytes(9, cu));
    }
    return Buffer.concat(parts);
  };

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-v239-daemon-'));
  try {
    // 1) Forked-conversation live popover metrics filtering (full + incremental)
    const mSlice = sliceBetween(daemonSrc, '// 4. SQLite', '// 4.5 SQLite');
    const mCache = new Map();
    const incMap = new Map();
    const mCtx = vm.createContext({
      fs, path, os, crypto, process, Buffer, Uint8Array, performance, TextDecoder, DatabaseSync,
      activeConfig: { modules: { i18n: true }, installedLocale: 'zh-CN', metricsMode: 'full', contextLimit: 256000, contextLimitOverride: 0 },
      metricsConfigEpoch: 0,
      metricsCache: mCache,
      incrementalMetricsMap: incMap,
      lastBestEffortPayloadCache: new Map(),
      setMetricsCache: (k, v) => mCache.set(k, v),
      setIncrementalMetrics: (k, v) => incMap.set(k, v)
    });
    vm.runInContext(`${mSlice}\nglobalThis.api = { parseConversationMetrics };`, mCtx);

    const convDir = path.join(tmp, 'live-convs');
    fs.mkdirSync(convDir, { recursive: true });
    const parentId = '11111111-1111-4111-8111-111111111111';
    const forkId = '22222222-2222-4222-8222-222222222222';
    const forkDbPath = path.join(convDir, `${forkId}.db`);
    let db = new DatabaseSync(forkDbPath);
    db.exec('CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB); CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, metadata BLOB, step_payload BLOB);');
    db.prepare('INSERT INTO gen_metadata VALUES (0, ?)').run(mkGenRow({ cid: parentId, inTok: 9999, outTok: 888, cacheRead: 77777 }));
    db.close();

    const r0 = mCtx.api.parseConversationMetrics(forkId, convDir, { dbPath: forkDbPath, sig: 's0' }, { sig: 'c0', descendantIds: [] });
    assert.equal(r0.hasData, false, 'fork with only cloned parent rows must report hasData=false');

    db = new DatabaseSync(forkDbPath);
    db.prepare('INSERT INTO gen_metadata VALUES (1, ?)').run(mkGenRow({ cid: forkId, inTok: 200, outTok: 100, cacheRead: 800, ttft: 1, stream: 2 }));
    db.close();
    const r1 = mCtx.api.parseConversationMetrics(forkId, convDir, { dbPath: forkDbPath, sig: 's1' }, { sig: 'c1', descendantIds: [] });
    assert.equal(r1.hasData, true);
    assert.equal(r1.perf.calls, 1);
    assert.equal(r1.perf.sessionCachePct, 80);
    assert.equal(r1.perf.tps, 50);

    // 2) step_type=23 compaction billing + TA_ENUM_ID_INFO + CLI store + scope + multi-date union
    const taSlice = sliceBetween(daemonSrc, 'const TA_MEM_FILE_RE', '// 5. CDP');
    const protoSlice = sliceBetween(daemonSrc, '// 4. SQLite', 'function parseProto(');
    const statSlice = sliceBetween(daemonSrc, 'function getDbStatByPath(', 'function resolveConversationDbPath(');
    const cacheDir = path.join(tmp, 'cache');
    fs.mkdirSync(cacheDir, { recursive: true });
    const taCtx = vm.createContext({
      fs, path, os, crypto, process, Buffer, Uint8Array, performance, TextDecoder, DatabaseSync,
      setImmediate, setTimeout, clearTimeout,
      textDecoder: new TextDecoder('utf-8', { fatal: false }),
      BASE_VERSION: 'test', CACHE_DIR: cacheDir, SAFE_MODE: false, RUN_ONCE: false, daemonExiting: false,
      tokenAnalyticsDbCache: new Map(), tokenAnalyticsSummariesCache: new Map(),
      tokenAnalyticsCacheState: { diskLoaded: false, persistTimer: null, flushInFlight: false, flushPending: false, coldDirty: false, hotDirty: false, lastJsonDataRef: null, lastJsonStr: '' },
      lastTokenAnalyticsAccessMs: 0, inFlightTokenAnalyticsPromise: null, inFlightTokenAnalyticsKey: ''
    });
    vm.runInContext(`${protoSlice}\n${statSlice}\n${taSlice}\nglobalThis.api = { queryTokenAnalytics, TA_CACHE_SCHEMA_REV };`, taCtx);
    assert.equal(taCtx.api.TA_CACHE_SCHEMA_REV, 8);

    const day1Sec = Math.floor(new Date('2026-12-06T12:00:00').getTime() / 1000);
    const day2Sec = Math.floor(new Date('2026-12-07T12:00:00').getTime() / 1000);
    const day3Sec = Math.floor(new Date('2026-12-08T12:00:00').getTime() / 1000);
    const nowSec = day3Sec + 3600;
    const appDir = path.join(tmp, 'app-store', 'conversations');
    const cliDir = path.join(tmp, 'cli-store', 'conversations');
    fs.mkdirSync(appDir, { recursive: true });
    fs.mkdirSync(cliDir, { recursive: true });

    const appCid = '33333333-3333-4333-8333-333333333333';
    db = new DatabaseSync(path.join(appDir, `${appCid}.db`));
    db.exec('CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB); CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, metadata BLOB, step_payload BLOB);');
    db.prepare('INSERT INTO steps VALUES (0, 15, ?, NULL)').run(mkStepMeta({ tsSec: day1Sec }));
    db.prepare('INSERT INTO steps VALUES (1, 23, ?, NULL)').run(mkStepMeta({ tsSec: day2Sec, compUsage: { enumId: 1532, inTok: 500, outTok: 200, cacheRead: 1000, reqId: 'comp-1' } }));
    db.prepare('INSERT INTO gen_metadata VALUES (0, ?)').run(mkGenRow({ cid: appCid, reqId: 'app-1', inTok: 100, outTok: 50, cacheRead: 200, enumId: 1532, slug: '' }));
    db.close();

    const cliCid = '44444444-4444-4444-8444-444444444444';
    db = new DatabaseSync(path.join(cliDir, `${cliCid}.db`));
    db.exec('CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB); CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, metadata BLOB, step_payload BLOB);');
    db.prepare('INSERT INTO steps VALUES (0, 15, ?, NULL)').run(mkStepMeta({ tsSec: day3Sec }));
    db.prepare('INSERT INTO gen_metadata VALUES (0, ?)').run(mkGenRow({ cid: cliCid, reqId: 'cli-1', inTok: 300, outTok: 100, cacheRead: 0, enumId: 1405, slug: '' }));
    db.close();

    const allRes = norm(await taCtx.api.queryTokenAnalytics({ conversationsDir: appDir, cliConversationsDir: cliDir }, { maxDays: 30, force: true, nowSec }));
    assert.deepEqual(allRes.stats.storeCounts, { all: 2, app: 1, cli: 1 });
    assert.equal(allRes.stats.hasCliStore, true);
    assert.equal(allRes.stats.totalCalls, 3);
    const compFact = allRes.facts.find((f) => f.scenario === 'memory' && f.date === '2026-12-07');
    assert.ok(compFact, 'compaction step_type=23 must be billed under memory');
    assert.equal(compFact.model, 'Gemini 4 Neon (High)');
    assert.equal(allRes.conversations[cliCid].store, 'cli');
    assert.equal(allRes.conversations[appCid].store, 'app');

    const cliRes = norm(await taCtx.api.queryTokenAnalytics({ conversationsDir: appDir, cliConversationsDir: cliDir }, { maxDays: 30, scope: 'cli', nowSec }));
    assert.equal(cliRes.scope, 'cli');
    assert.equal(cliRes.stats.totalCalls, 1);
    assert.deepEqual(Object.keys(cliRes.conversations), [cliCid]);

    const datesRes = norm(await taCtx.api.queryTokenAnalytics({ conversationsDir: appDir, cliConversationsDir: cliDir }, { maxDays: 30, dates: ['2026-12-08', '2026-12-06'], nowSec }));
    assert.deepEqual(datesRes.selectedDates, ['2026-12-06', '2026-12-08']);
    assert.equal(datesRes.stats.totalCalls, 2);

    const noCliRes = norm(await taCtx.api.queryTokenAnalytics({ conversationsDir: appDir, cliConversationsDir: path.join(tmp, 'missing-cli') }, { maxDays: 30, nowSec }));
    assert.deepEqual(noCliRes.stats.storeCounts, { all: 1, app: 1, cli: 0 });
    assert.equal(noCliRes.stats.hasCliStore, false);

    // 3) Amark v3 theme-state bridge
    const amSlice = sliceBetween(daemonSrc, '// 2.45 Amark', '// 2.46 model-dispatch');
    const homeDir = path.join(tmp, 'amark-home');
    const focusDir = path.join(homeDir, '.gemini', 'antigravity', 'plugin_data', 'amark', 'focus');
    const pluginDir = path.join(homeDir, '.gemini', 'config', 'plugins', 'amark');
    const userDir = path.join(tmp, 'amark-user');
    fs.mkdirSync(focusDir, { recursive: true });
    fs.mkdirSync(pluginDir, { recursive: true });
    fs.mkdirSync(userDir, { recursive: true });
    fs.writeFileSync(path.join(pluginDir, 'plugin.json'), '{}');
    fs.writeFileSync(path.join(userDir, 'config.json'), JSON.stringify({ enabled: true }));
    const amCtx = vm.createContext({
      fs, path, os: { ...os, homedir: () => homeDir }, process,
      USER_DIR: userDir, HOST_CONFIG_PATH: path.join(homeDir, '.gemini', 'config', 'config.json'),
      RUN_ONCE: false, SAFE_MODE: false, FORCE_CLEANUP: false, attachedTargets: new Map(),
      activeConfig: { enabled: true, modules: { theme: true } }, cachedHostThemeMode: 'light',
      getFileMtimeSig(p) { try { const st = fs.statSync(p); return `${st.mtimeMs}:${st.size}`; } catch { return '0:0'; } },
      readJsonSafe(p, fb) { try { return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : fb; } catch { return fb; } }
    });
    vm.runInContext(`${amSlice}\nglobalThis.api = { getAmarkPluginBundleState, syncAmarkHostThemeState, clearAllAmarkThemeBridgeCaps };`, amCtx);

    amCtx.api.getAmarkPluginBundleState();
    const caps = JSON.parse(fs.readFileSync(path.join(focusDir, '_theme_bridge_caps.json'), 'utf8'));
    const stLight = JSON.parse(fs.readFileSync(path.join(focusDir, '_host_theme_state.json'), 'utf8'));
    assert.equal(caps.version, 3);
    assert.equal(caps.themeSync, true);
    assert.equal(stLight.mode, 'light');
    assert.equal(stLight.activePreset, 'parchment');
    amCtx.api.syncAmarkHostThemeState({ mode: 'dark' });
    const stDark = JSON.parse(fs.readFileSync(path.join(focusDir, '_host_theme_state.json'), 'utf8'));
    assert.equal(stDark.mode, 'dark');
    assert.equal(stDark.activePreset, 'slate-dark');
    amCtx.api.clearAllAmarkThemeBridgeCaps();
    assert.equal(fs.existsSync(path.join(focusDir, '_theme_bridge_caps.json')), false);
    assert.equal(fs.existsSync(path.join(focusDir, '_host_theme_state.json')), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('v239 runtime real Chrome DOM: fork banner user-title isolation, no-:has() slash menu stamping vs @ mentions, and 2.39.0 excludeI18n guards', async (t) => {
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
        <head><style>:root { --border: #CCCBC8; --primary: #D97757; }</style></head>
        <body data-agy-theme="light">
          <div id="fork-banner" title="Open side-by-side view">
            <span id="fork-prefix">Forked from</span>
            <button id="fork-user-btn" title="Open Plan"><span id="fork-user-title" class="truncate">Plan</span></button>
            <button id="fork-orig-btn" title="Open Original conversation"><span id="fork-orig-text">Original conversation</span></button>
            <span id="fork-del-text" data-testid="fork-banner-deleted-parent">Deleted conversation</span>
          </div>

          <div id="unguarded-check">
            <span id="mcp-name" data-testid="user-mcp-server-name">Settings</span>
            <span id="machine-name" data-testid="conversation-hover-card-machine-name">Plan</span>
            <span id="agent-summary" data-testid="sidebar-agent-row-summary">Memory</span>
            <span id="generic-tab">Tab</span>
          </div>

          <div data-testid="agent-input-box">
            <div id="slash-menu" data-mention-menu role="listbox">
              <div id="slash-opt-1" role="option">
                <span data-testid="menu-option-label">/plan</span>
                <span data-testid="menu-option-description">Create a step-by-step plan</span>
              </div>
              <div id="slash-opt-2" role="option">
                <span data-testid="menu-option-label">/compact</span>
              </div>
            </div>
            <div id="at-menu" data-mention-menu role="listbox">
              <div id="at-opt-1" role="option">
                <span data-testid="menu-option-label">@README.md</span>
                <span data-testid="menu-option-description">docs/README.md</span>
              </div>
            </div>
          </div>

          <div class="agy-takeover-card" id="takeover-card">Card</div>
          <div data-testid="sidebar-section-highlight" id="sb-hl">Highlight</div>
        </body>
      </html>`
    })
  );
  await page.addInitScript(() => {
    window.__APP_CONFIG__ = { productName: 'antigravity' };
  });
  await page.goto('http://fixture.invalid/');

  const bootPayload = {
    version: '20261209-v6.3.10-eric.1',
    platform: 'darwin',
    enabled: true,
    preset: 'high-contrast',
    installedLocale: 'zh-CN',
    cssText: cssSrc,
    customCss: '',
    themeVars: {},
    i18nDict,
    i18nOverrideKeys: [],
    installedEditors: [],
    selectors: {},
    modules: {
      theme: true,
      i18n: true,
      metrics: false,
      quota: false,
      tokenAnalytics: false,
      contextMenu: false,
      deadlockHealer: false,
      zoomShortcuts: false
    },
    config: { enabled: true }
  };

  await page.evaluate(runtimeSrc.replace('__AG_BOOT_PAYLOAD__', () => JSON.stringify(bootPayload)));
  await page.waitForTimeout(150);

  const res = await page.evaluate(() => ({
    forkPrefix: document.getElementById('fork-prefix').textContent,
    forkUserTitle: document.getElementById('fork-user-title').textContent,
    forkUserBtnTitle: document.getElementById('fork-user-btn').getAttribute('title'),
    forkOrigText: document.getElementById('fork-orig-text').textContent,
    forkOrigBtnTitle: document.getElementById('fork-orig-btn').getAttribute('title'),
    forkDelText: document.getElementById('fork-del-text').textContent,
    mcpName: document.getElementById('mcp-name').textContent,
    machineName: document.getElementById('machine-name').textContent,
    agentSummary: document.getElementById('agent-summary').textContent,
    genericTab: document.getElementById('generic-tab').textContent,
    slashMenuAttr: document.getElementById('slash-menu').getAttribute('data-ag-slash-menu'),
    slashOpt1Attr: document.getElementById('slash-opt-1').getAttribute('data-ag-slash-item'),
    slashOpt2Attr: document.getElementById('slash-opt-2').getAttribute('data-ag-slash-item'),
    atMenuAttr: document.getElementById('at-menu').getAttribute('data-ag-slash-menu'),
    atOpt1Attr: document.getElementById('at-opt-1').getAttribute('data-ag-slash-item'),
    takeoverShadow: getComputedStyle(document.getElementById('takeover-card')).boxShadow
  }));

  assert.equal(res.forkPrefix, '分叉自');
  assert.equal(res.forkUserTitle, 'Plan', 'user parent conversation title inside Fork Banner must stay untranslated');
  assert.equal(res.forkUserBtnTitle, '打开 Plan', 'tooltip prefix Open -> 打开 while keeping user title intact');
  assert.equal(res.forkOrigText, '原对话');
  assert.equal(res.forkOrigBtnTitle, '打开原对话');
  assert.equal(res.forkDelText, '已删除的对话');
  assert.equal(res.mcpName, 'Settings', 'user-mcp-server-name must be excluded from i18n');
  assert.equal(res.machineName, 'Plan', 'conversation-hover-card-machine-name must be excluded from i18n');
  assert.equal(res.agentSummary, 'Memory', 'sidebar-agent-row-summary must be excluded from i18n');
  assert.equal(res.genericTab, 'Tab', 'Tab outside settings/options must remain untranslated');
  assert.equal(res.slashMenuAttr, '1', 'slash / listbox must be stamped data-ag-slash-menu="1"');
  assert.equal(res.slashOpt1Attr, '1', 'slash option with description must be stamped data-ag-slash-item="1"');
  assert.equal(res.slashOpt2Attr, null, 'slash option without description must not be stamped');
  assert.equal(res.atMenuAttr, null, '@ mention listbox must not be stamped as slash menu');
  assert.equal(res.atOpt1Attr, null, '@ mention option must not be stamped as slash item');
  assert.equal(res.takeoverShadow, 'none', '2.39.0 takeover card must have zero box-shadow');
});

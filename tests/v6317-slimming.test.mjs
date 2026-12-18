import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const daemonSrc = read('core/daemon.mjs');
const runtimeSrc = read('core/runtime.js');
const themeCss = read('core/theme.css');
const installSrc = read('install.mjs');
const i18nRaw = read('core/i18n.json');
const i18nDict = JSON.parse(i18nRaw);

let sharedBrowser = null;
after(async () => {
  if (sharedBrowser) await sharedBrowser.close();
});

function sliceBetween(src, startMarker, endMarker) {
  const s = src.indexOf(startMarker);
  assert.ok(s >= 0, `Missing start marker: ${startMarker}`);
  const e = src.indexOf(endMarker, s);
  assert.ok(e > s, `Missing end marker: ${endMarker}`);
  return src.slice(s, e);
}

test('v6317 static audit: removed subsystems stay absent and versions bump to 6.3.17-eric.1', () => {
  assert.ok(installSrc.includes("const PATCH_VERSION = '6.3.17-eric.1';"));
  assert.ok(daemonSrc.includes("const BASE_VERSION = '20261218-v6.3.17-eric.1';"));
  assert.ok(runtimeSrc.includes("const PATCH_VERSION = boot.version || '20261218-v6.3.17-eric.1';"));

  for (const forbidden of [
    'getAmarkPluginBundleState',
    'syncAmarkHostThemeState',
    '__agOpenInAmark',
    'readExternalCliStateSnapshot',
    'buildExtCliInlineHtml',
    '__agUpdateAction',
    'resolveUpgradeNodeExecPath',
    'refreshLineageIndex',
    'loadChildScalarMetrics',
    '__AG_CONTEXT_MENU_CSS_START__',
    '#ag-custom-context-menu',
    '#ag-ui-widgets-ctxmenu',
    'function registerSystemService'
  ]) {
    assert.equal(daemonSrc.includes(forbidden), false, `daemon.mjs must not contain removed symbol: ${forbidden}`);
    assert.equal(runtimeSrc.includes(forbidden), false, `runtime.js must not contain removed symbol: ${forbidden}`);
    assert.equal(themeCss.includes(forbidden), false, `theme.css must not contain removed symbol: ${forbidden}`);
    assert.equal(installSrc.includes(forbidden), false, `install.mjs must not contain removed symbol: ${forbidden}`);
  }

  // Must retain native context menu translator, single-DB gen_metadata parser, and 5-sheet CSS lifecycle
  assert.ok(daemonSrc.includes('const PRELOAD_CM_HOOK_REV = 3;'));
  assert.ok(daemonSrc.includes('function readActiveUpgradeLock('));
  assert.ok(runtimeSrc.includes('cleanupLegacyDom();'));
  assert.equal(runtimeSrc.includes('__ag_render_ext_cli = function'), false);
  assert.ok(!themeCss.includes('html[data-ag-page-type="home"]'));
  assert.ok(!themeCss.includes(':nth-child(1 of div:not(.surface-composer-card)'));
});

test('v6317 upstream v6.3.17 ports: 10x 2.40.1 excludeI18n selectors and 32-entry putMetricsById LRU cache', () => {
  const expected2401 = [
    '[data-testid="side-question-tab-header-name"]',
    '[data-testid="subagent-tab-header-title"]',
    '[data-testid="branch-pill-label"]',
    '[data-testid="branch-repo-label"]',
    '[data-testid="file-title-name"]',
    '[data-testid="builtin-browser-download-dir-value"]',
    '[data-testid="webview-download-filename"]',
    '[data-testid="background-task-command"]',
    '[data-testid="ssh-host-label"]',
    '[data-testid="ssh-config-file-name"]'
  ];

  const immSlice = sliceBetween(runtimeSrc, 'const DEFAULT_EXCLUDE_I18N_IMMUTABLE =', 'const DEFAULT_EXCLUDE_I18N_FORM_TEXT_ONLY =');
  for (const sel of expected2401) {
    assert.ok(immSlice.includes(sel), `runtime DEFAULT_EXCLUDE_I18N_IMMUTABLE missing ${sel}`);
  }

  // putMetricsById 32-entry LRU cap preserving watched cascadeIds
  const cacheCode = sliceBetween(runtimeSrc, '  const MAX_RENDERER_METRICS_CACHE =', '  window.__ag_render_metrics =');
  const watchedId = '00000000-0000-4000-8000-000000000000';
  const ctx = vm.createContext({
    metricsById: Object.create(null),
    window: { __ag_watched_cascade_ids: [watchedId] }
  });
  vm.runInContext(`${cacheCode}\nglobalThis.putMetricsById = putMetricsById;`, ctx);

  for (let i = 0; i < 40; i++) {
    const cid = `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
    ctx.putMetricsById(cid, { cascadeId: cid, n: i });
  }
  const keys = Object.keys(ctx.metricsById);
  assert.equal(keys.length, 32, 'putMetricsById must cap cache at 32 entries');
  assert.ok(keys.includes(watchedId), 'watched cascadeId must be protected from LRU eviction');
});

test('v6317 i18n: v6.3.17 + AGY 2.41-2.42 entries, zero collisions, Topic:/Message scoped rules, and scoped System/Enable/Reveal', () => {
  const rawKeys = [...i18nRaw.matchAll(/^  ("(?:[^"\\]|\\.)*"):/gm)].map((m) => JSON.parse(m[1]));
  assert.equal(new Set(rawKeys).size, rawKeys.length, 'i18n.json must have zero duplicate keys');
  assert.equal(
    new Set(rawKeys.map((k) => k.toLowerCase().replace(/[\u2018\u2019]/g, "'"))).size,
    rawKeys.length,
    'i18n.json must have zero case/quote collisions'
  );
  // Global bare 'System' collision contract from v239 must still hold
  assert.equal(Object.hasOwn(i18nDict, 'System'), false);

  for (const [k, v] of [
    ['Side question message', '支线提问消息'],
    ['Ask a side question', '发起支线提问'],
    ['Message subagent', '向子 Agent 发送消息'],
    ['Preferences', '偏好设置'],
    ['Needs review', '待审阅'],
    ['Show tool arguments', '显示工具参数'],
    ['Hide tool arguments', '隐藏工具参数'],
    ['Text direction', '文字方向'],
    ['Enable', '启用'],
    ['Reveal', '显示文件']
  ]) {
    assert.equal(i18nDict[k], v, `Expected i18n.json entry ${k} -> ${v}`);
  }

  const lookupCode =
    sliceBetween(runtimeSrc, '  const SWARM_FRAME_ONLY_DICT =', '  let scanBodyFn = null;') +
    '\n' +
    sliceBetween(runtimeSrc, '    const RE_HAS_CJK =', '    function translateTextNode(node)') +
    '\n' +
    sliceBetween(runtimeSrc, '    function resolveAttrTranslation(atrim, el)', '    const ATTR_TO_ORIG =');

  const ctx = vm.createContext({
    IS_SWARM_PLUGIN_FRAME: false,
    DICT: Object.assign(Object.create(null), i18nDict),
    DICT_APOS: new Map(),
    DICT_CI: new Map(Object.entries(i18nDict).map(([k, v]) => [k.toLowerCase(), v])),
    RE_CURLY_APOS: /[\u2018\u2019]/g,
    origTextMap: new WeakMap(),
    EXCLUDE_SELECTOR: 'code',
    TEXT_IMMUTABLE_EXCLUDE_SELECTOR: 'code',
    MARKDOWN_ATTR_EXCLUDE_SELECTOR: 'code',
    FORM_ATTR_EXCLUDE_SELECTOR: 'code',
    immutableTextExclCache: new WeakMap(),
    immutableContainerExclCache: new WeakMap(),
    isFormAttrTarget: () => false
  });
  vm.runInContext(`${lookupCode}\nglobalThis.api = { computeTextTranslation, resolveAttrTranslation };`, ctx);

  const mkEl = (matched) => ({
    tagName: 'SPAN',
    getAttribute: () => null,
    closest: (sel) => {
      for (const token of matched) {
        if (sel.includes(token)) return {};
      }
      return null;
    }
  });

  // Scoped Topic: and Message <name>
  assert.equal(
    ctx.api.computeTextTranslation('Topic: Refactor Auth Flow', mkEl(['side-question-tab-composer'])),
    '主题：Refactor Auth Flow'
  );
  assert.equal(
    ctx.api.computeTextTranslation('Topic: Refactor Auth Flow', mkEl([])),
    null,
    'Topic: outside side-question-tab-composer must stay untranslated'
  );
  assert.equal(
    ctx.api.computeTextTranslation('Message Explorer', mkEl(['subagent-tab-conversation'])),
    '向 Explorer 发送消息'
  );
  assert.equal(
    ctx.api.resolveAttrTranslation('Message Reviewer', mkEl(['data-side-panel-composer'])),
    '向 Reviewer 发送消息'
  );
  assert.equal(
    ctx.api.computeTextTranslation('Message Explorer', mkEl([])),
    null,
    'Message <name> outside subagent composer must stay untranslated'
  );

  // Scoped System / Enable / Reveal inside controls/settings
  assert.equal(ctx.api.computeTextTranslation('System', mkEl(['.settings-modal-container'])), '系统');
  assert.equal(ctx.api.computeTextTranslation('System', mkEl(['toggle-group'])), '系统');
  assert.equal(ctx.api.computeTextTranslation('System', mkEl([])), null, 'Bare System outside settings/controls must remain untranslated');
  assert.equal(ctx.api.computeTextTranslation('Enable', mkEl(['button'])), '启用');
  assert.equal(ctx.api.computeTextTranslation('Reveal', mkEl(['[role="menuitem"]'])), '显示文件');
});

test('v6317 daemon single-DB perf parser omits dead HTML fields and filters forked parent rows', async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-v6317-perf-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  const code =
    sliceBetween(daemonSrc, 'const lastBestEffortPayloadCache =', 'const MAX_METRICS_CACHE_SIZE =') +
    '\nconst MAX_METRICS_CACHE_SIZE = 30;\n' +
    sliceBetween(daemonSrc, 'function setMetricsCache(', 'let activeConfig =') +
    '\n' +
    sliceBetween(daemonSrc, 'function parseProtoAll(', '// 5. CDP 目标发现') +
    '\n';

  const ctx = vm.createContext({
    fs,
    path,
    Buffer,
    Uint8Array,
    TextDecoder,
    DatabaseSync,
    Map,
    Set,
    Math,
    Number,
    String
  });
  vm.runInContext(`${code}\nglobalThis.parseConversationMetrics = parseConversationMetrics;`, ctx);

  const varint = (n) => {
    const out = [];
    let v = BigInt(n);
    while (v >= 0x80n) {
      out.push(Number((v & 0x7fn) | 0x80n));
      v >>= 7n;
    }
    out.push(Number(v));
    return Buffer.from(out);
  };
  const field = (n, v) =>
    typeof v === 'number'
      ? Buffer.concat([varint(n * 8), varint(v)])
      : Buffer.concat([varint(n * 8 + 2), varint(v.length), v]);
  const proto = (...pairs) => Buffer.concat(pairs.map(([n, v]) => field(n, v)));

  const mkRow = (cid, outTok, stream = 2, wait = 1) =>
    proto([
      1,
      proto(
        [4, proto([2, 1000], [3, outTok], [5, 3000], [9, 10], [10, outTok - 10])],
        [11, proto([1, wait])],
        [12, proto([1, stream])],
        [20, proto([1, Buffer.from('cascade_id')], [2, Buffer.from(cid)])]
      )
    ]);

  const parentId = '11111111-1111-4111-8111-111111111111';
  const forkId = '22222222-2222-4222-8222-222222222222';
  const dbPath = path.join(tmp, `${forkId}.db`);
  const db = new DatabaseSync(dbPath);
  db.exec('CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);');
  db.prepare('INSERT INTO gen_metadata VALUES (0, ?), (1, ?)').run(mkRow(parentId, 900, 1), mkRow(forkId, 200, 2));
  db.close();

  const res = ctx.parseConversationMetrics(forkId, tmp, { dbPath, sig: 's1' });
  assert.equal(res.hasData, true);
  assert.equal(res.dbFound, true);
  assert.equal(res.inlineHtml, undefined);
  assert.equal(res.tooltipHtml, undefined);
  assert.equal(res.perf.calls, 1, 'must ignore cloned parent row where kv.cascade_id !== forkId');
  assert.equal(res.perf.tps, 100);
  assert.equal(res.perf.ttftSec, 1);
  assert.equal(res.perf.totalSec, 3);
  assert.equal(res.perf.cachePct, 75);
});

test('v6317 runtime real Chrome DOM: cleanupLegacyDom scrubs stale v6.3.16 artifacts and maintains 5-sheet CSS lifecycle', async (t) => {
  const { chromium } = require('playwright');
  const macChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  sharedBrowser ||= await chromium.launch({
    headless: true,
    executablePath:
      process.env.CHROMIUM_PATH ||
      (fs.existsSync(macChrome) ? macChrome : fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
  });
  const page = await sharedBrowser.newPage({ viewport: { width: 1000, height: 700 } });
  t.after(() => page.close());

  await page.route('**/*', (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><html>
        <head>
          <style id="ag-ui-widgets-ctxmenu">.stale-ctx{}</style>
        </head>
        <body data-agy-theme="default">
          <div id="ag-custom-context-menu">stale menu</div>
          <div class="ag-ext-cli-pill" data-ag-ext-cli-pill="1">stale cli</div>
          <div data-ag-patch-update-row="1">stale update row</div>
          <span data-ag-update-nav-dot="1"></span>
        </body>
      </html>`
    })
  );
  await page.addInitScript(() => {
    window.__APP_CONFIG__ = { productName: 'antigravity' };
  });
  await page.goto('http://fixture.invalid/');

  const bootPayload = {
    version: '20261218-v6.3.17-eric.1',
    platform: 'darwin',
    enabled: true,
    preset: 'high-contrast',
    installedLocale: 'zh-CN',
    cssText: themeCss,
    i18nDict,
    modules: { theme: true, i18n: true, metrics: false, deadlockHealer: false, zoomShortcuts: false }
  };

  await page.evaluate(runtimeSrc.replace('__AG_BOOT_PAYLOAD__', () => JSON.stringify(bootPayload)));
  await page.waitForTimeout(100);

  const res = await page.evaluate(() => ({
    staleCount: document.querySelectorAll(
      '#ag-ui-widgets-ctxmenu, #ag-custom-context-menu, .ag-ext-cli-pill, [data-ag-patch-update-row="1"], [data-ag-update-nav-dot="1"]'
    ).length,
    sheets: ['ag-font-faces', 'ag-custom-fonts', 'ag-custom-fonts-dark', 'ag-ui-widgets', 'ag-ui-widgets-settings'].every((id) =>
      Boolean(document.getElementById(id))
    )
  }));
  assert.equal(res.staleCount, 0, 'cleanupLegacyDom() must scrub stale pre-6.3.17 DOM & ctxmenu sheet on hot upgrade');
  assert.equal(res.sheets, true, 'all 5 active sheets must be mounted');
});

test('v6317 MCP token-analytics stdio exposes strictly open_usage and query_usage', async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-v6317-mcp-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const convDir = path.join(tmp, 'convs');
  const dataDir = path.join(tmp, 'data');
  fs.mkdirSync(convDir, { recursive: true });
  fs.mkdirSync(dataDir, { recursive: true });

  const proc = spawn(
    process.execPath,
    [
      path.join(ROOT, 'mcp', 'token-analytics', 'server.mjs'),
      `--data-dir=${dataDir}`,
      `--conversations-dir=${convDir}`
    ],
    { stdio: ['pipe', 'pipe', 'pipe'] }
  );
  t.after(() => {
    try {
      proc.kill();
    } catch {}
  });

  const sendReq = (id, method, params = {}) => {
    proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${method}`)), 5000);
      let buf = '';
      const onData = (chunk) => {
        buf += chunk.toString('utf8');
        const lines = buf.split('\n');
        buf = lines.pop() || '';
        for (const line of lines) {
          if (!line.trim()) continue;
          const msg = JSON.parse(line);
          if (msg.id === id) {
            clearTimeout(timer);
            proc.stdout.off('data', onData);
            if (msg.error) reject(new Error(msg.error.message || 'MCP error'));
            else resolve(msg.result);
            return;
          }
        }
      };
      proc.stdout.on('data', onData);
    });
  };

  await sendReq(1, 'initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'v6317-test', version: '1.0.0' }
  });
  proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');

  const tools = await sendReq(2, 'tools/list');
  assert.deepEqual(
    tools.tools.map((tool) => tool.name).sort(),
    ['open_usage', 'query_usage']
  );
});

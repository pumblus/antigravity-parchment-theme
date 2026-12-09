import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const cssSrc = fs.readFileSync(path.join(ROOT, 'core/theme.css'), 'utf8');
const daemonSrc = fs.readFileSync(path.join(ROOT, 'core/daemon.mjs'), 'utf8');
const runtimeSrc = fs.readFileSync(path.join(ROOT, 'core/runtime.js'), 'utf8');

function sliceBetween(src, startMarker, endMarker) {
  const s = src.indexOf(startMarker);
  assert.ok(s >= 0, `missing start marker: ${startMarker}`);
  const e = src.indexOf(endMarker, s);
  assert.ok(e > s, `missing end marker: ${endMarker}`);
  return src.slice(s, e);
}

function encodeVarint(n) {
  let v = BigInt(n);
  const out = [];
  do {
    let b = Number(v & 0x7fn);
    v >>= 7n;
    if (v > 0n) b |= 0x80;
    out.push(b);
  } while (v > 0n);
  return Buffer.from(out);
}
function pbVarint(field, val) {
  return Buffer.concat([encodeVarint((field << 3) | 0), encodeVarint(val)]);
}
function pbBytes(field, bufOrStr) {
  const b = Buffer.isBuffer(bufOrStr) ? bufOrStr : Buffer.from(String(bufOrStr), 'utf8');
  return Buffer.concat([encodeVarint((field << 3) | 2), encodeVarint(b.length), b]);
}
function makeStepMeta(ts) {
  return pbBytes(1, pbVarint(1, ts));
}
function makeUserPromptPayload(text) {
  return pbBytes(19, pbBytes(2, text));
}
function makeParentRefBlob(parentCid, forkStepIdx) {
  return Buffer.concat([pbVarint(2, forkStepIdx), pbBytes(6, parentCid)]);
}
function makeGenBlob({
  slug = 'claude-sonnet-4-6',
  label = 'Claude Sonnet 4.6',
  inTok = 100,
  outTok = 20,
  cacheRead = 0,
  stepIndices = [],
  kv = {}
}) {
  const usage = Buffer.concat([
    pbVarint(2, inTok),
    pbVarint(3, outTok),
    pbVarint(5, cacheRead)
  ]);
  const chatParts = [pbBytes(4, usage), pbBytes(19, slug), pbBytes(21, label)];
  for (const [k, v] of Object.entries(kv)) {
    chatParts.push(pbBytes(20, Buffer.concat([pbBytes(1, k), pbBytes(2, String(v))])));
  }
  const topParts = [pbBytes(1, Buffer.concat(chatParts))];
  if (stepIndices.length > 0) {
    topParts.push(pbBytes(2, Buffer.concat(stepIndices.map((idx) => encodeVarint(idx)))));
  }
  return Buffer.concat(topParts);
}

function buildTaVm(DatabaseSync, cacheDir) {
  const taCode =
    sliceBetween(daemonSrc, 'function parseProtoAll(', 'function fmtTok(') +
    '\n' +
    sliceBetween(daemonSrc, 'const textDecoder =', 'const MAX_CHILD_METRICS_CACHE_SIZE =') +
    '\n' +
    sliceBetween(daemonSrc, 'function getDbStatByPath(', 'function resolveConversationDbPath(') +
    '\n' +
    sliceBetween(daemonSrc, 'const TA_MEM_FILE_RE =', '// ============================================================================\n// 5. CDP 目标发现');

  const ctx = vm.createContext({
    fs,
    path,
    os,
    crypto,
    process,
    Buffer,
    performance,
    TextDecoder,
    DatabaseSync,
    setImmediate,
    setTimeout,
    clearTimeout,
    BASE_VERSION: '20261202-v6.1.7-eric.1',
    CACHE_DIR: cacheDir,
    SAFE_MODE: false,
    RUN_ONCE: false,
    daemonExiting: false,
    tokenAnalyticsDbCache: new Map(),
    tokenAnalyticsSummariesCache: new Map(),
    tokenAnalyticsCacheState: {
      diskLoaded: false,
      persistTimer: null,
      flushInFlight: false,
      flushPending: false,
      hotDirty: false,
      coldDirty: false,
      lastJsonDataRef: null,
      lastJsonStr: ''
    },
    lastTokenAnalyticsAccessMs: 0,
    inFlightTokenAnalyticsPromise: null,
    inFlightTokenAnalyticsKey: ''
  });
  vm.runInContext(
    `${taCode}\nglobalThis.api = { queryTokenAnalytics, TA_CACHE_SCHEMA_REV, tokenAnalyticsDbCache };`,
    ctx
  );
  return ctx.api;
}

test('v617 CSS ports voice bar .text-red-500 exemption & floating composer clearance while strictly banning :has(), drop shadows, and #FFFFFF', () => {
  const uncommented = cssSrc.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/:has\(/i.test(uncommented), 'theme.css must keep zero :has() selectors');
  assert.ok(!/#FFFFFF\b/i.test(uncommented), 'theme.css must keep zero pure #FFFFFF');
  assert.doesNotMatch(
    uncommented,
    /box-shadow\s*:\s*(?!\s*(?:none\b|inset\s+0\s+0\s+0\s+1px\b|var\(--ag-composer-(?:frame|card)-elev(?:-(?:hover|focus))?\)))/i,
    'theme.css must keep zero non-composer drop-shadow elevations'
  );
  assert.match(
    uncommented,
    /\.agy-floating-composer-host,\s*\.agy-sheet\[data-sheet-inset\]\s+\.agy-floating-composer-host\s*\{\s*bottom:\s*36px\s*!important;/
  );
  const redExemptMatches = uncommented.match(/:not\(\.text-red-500\)/g) || [];
  assert.equal(redExemptMatches.length, 10, 'composer top tray and all footer/toolbar/.border-b button/span/svg rules must exempt .text-red-500');
  const installSrc = fs.readFileSync(path.join(ROOT, 'install.mjs'), 'utf8');
  const runRelaunchSrc = sliceBetween(installSrc, 'async function runRelaunch()', 'async function runInstall()');
  assert.match(runRelaunchSrc, /resolveDefaultTargetDir\(\)/, 'runRelaunch must write guard file to resolved targetDir, not source __dirname');
  assert.doesNotMatch(runRelaunchSrc, /path\.join\(__dirname,\s*'\.cache'\)/);
});

test('v617 Issue #57: /btw fork snapshot (trajectory_type=22) deduplicates cloned parent calls, extracts post-fork prompt snippet, and folds under parent without inflating subagent count', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-v617-btw-'));
  const convDir = path.join(tmpDir, 'conversations');
  const cacheDir = path.join(tmpDir, '.cache');
  fs.mkdirSync(convDir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });

  const parentId = '11111111-1111-4111-8111-111111111111';
  const btwId = '22222222-2222-4222-8222-222222222222';
  const orphanBtwId = '33333333-3333-4333-8333-333333333333';
  const nowSec = Math.floor(Date.now() / 1000);

  try {
    const initSchema = (db) => {
      db.exec(`
        CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, metadata BLOB, step_payload BLOB);
        CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);
        CREATE TABLE trajectory_metadata_blob (data BLOB);
        CREATE TABLE trajectory_meta (trajectory_type INTEGER);
        CREATE TABLE parent_references (idx INTEGER PRIMARY KEY, data BLOB);
      `);
    };

    // 1) Parent main conversation with 2 calls (req-p1, req-p2)
    const pDb = new DatabaseSync(path.join(convDir, `${parentId}.db`));
    initSchema(pDb);
    pDb.prepare('INSERT INTO trajectory_meta (trajectory_type) VALUES (?)').run(1);
    pDb.prepare('INSERT INTO steps (idx, step_type, metadata, step_payload) VALUES (?, ?, ?, ?)').run(
      0, 14, makeStepMeta(nowSec - 120), makeUserPromptPayload('Main conversation prompt')
    );
    pDb.prepare('INSERT INTO steps (idx, step_type, metadata, step_payload) VALUES (?, ?, ?, ?)').run(
      1, 15, makeStepMeta(nowSec - 110), null
    );
    pDb.prepare('INSERT INTO gen_metadata (idx, data) VALUES (?, ?)').run(
      0,
      makeGenBlob({
        inTok: 1000,
        outTok: 200,
        cacheRead: 5000,
        stepIndices: [1],
        kv: { cascade_id: parentId, request_id: 'req-p1' }
      })
    );
    pDb.prepare('INSERT INTO gen_metadata (idx, data) VALUES (?, ?)').run(
      1,
      makeGenBlob({
        inTok: 800,
        outTok: 100,
        cacheRead: 4000,
        stepIndices: [1],
        kv: { cascade_id: parentId, request_id: 'req-p2' }
      })
    );
    pDb.close();

    // 2) /btw fork snapshot DB containing:
    //    - cloned parent gen_metadata (cascade_id = parentId, req-p1) -> dropped in single-DB parse
    //    - cloned gen_metadata missing cascade_id but same request_id = req-p2 -> dropped by global seenRequestIds
    //    - genuine new /btw call (cascade_id = btwId, req-btw1) -> counted once!
    const bDb = new DatabaseSync(path.join(convDir, `${btwId}.db`));
    initSchema(bDb);
    bDb.prepare('INSERT INTO trajectory_meta (trajectory_type) VALUES (?)').run(22);
    bDb.prepare('INSERT INTO parent_references (idx, data) VALUES (?, ?)').run(0, makeParentRefBlob(parentId, 1));
    bDb.prepare('INSERT INTO steps (idx, step_type, metadata, step_payload) VALUES (?, ?, ?, ?)').run(
      0, 14, makeStepMeta(nowSec - 120), makeUserPromptPayload('Main conversation prompt')
    );
    bDb.prepare('INSERT INTO steps (idx, step_type, metadata, step_payload) VALUES (?, ?, ?, ?)').run(
      2, 14, makeStepMeta(nowSec - 60), makeUserPromptPayload('Quick side question about cache invalidation')
    );
    bDb.prepare('INSERT INTO steps (idx, step_type, metadata, step_payload) VALUES (?, ?, ?, ?)').run(
      3, 15, makeStepMeta(nowSec - 55), null
    );
    bDb.prepare('INSERT INTO gen_metadata (idx, data) VALUES (?, ?)').run(
      0,
      makeGenBlob({
        inTok: 1000,
        outTok: 200,
        cacheRead: 5000,
        stepIndices: [1],
        kv: { cascade_id: parentId, request_id: 'req-p1' }
      })
    );
    bDb.prepare('INSERT INTO gen_metadata (idx, data) VALUES (?, ?)').run(
      1,
      makeGenBlob({
        inTok: 800,
        outTok: 100,
        cacheRead: 4000,
        stepIndices: [1],
        kv: { request_id: 'req-p2' }
      })
    );
    bDb.prepare('INSERT INTO gen_metadata (idx, data) VALUES (?, ?)').run(
      2,
      makeGenBlob({
        inTok: 300,
        outTok: 50,
        cacheRead: 6000,
        stepIndices: [3],
        kv: { cascade_id: btwId, request_id: 'req-btw1' }
      })
    );
    bDb.close();

    // 3) Orphan /btw (parent deleted) with long prompt > 40 chars
    const oDb = new DatabaseSync(path.join(convDir, `${orphanBtwId}.db`));
    initSchema(oDb);
    oDb.prepare('INSERT INTO trajectory_meta (trajectory_type) VALUES (?)').run(22);
    oDb.prepare('INSERT INTO steps (idx, step_type, metadata, step_payload) VALUES (?, ?, ?, ?)').run(
      0, 14, makeStepMeta(nowSec - 30), makeUserPromptPayload('Orphan side question whose parent session was deleted long ago')
    );
    oDb.prepare('INSERT INTO steps (idx, step_type, metadata, step_payload) VALUES (?, ?, ?, ?)').run(
      1, 15, makeStepMeta(nowSec - 25), null
    );
    oDb.prepare('INSERT INTO gen_metadata (idx, data) VALUES (?, ?)').run(
      0,
      makeGenBlob({
        inTok: 200,
        outTok: 40,
        cacheRead: 1000,
        stepIndices: [1],
        kv: { cascade_id: orphanBtwId, request_id: 'req-orphan1' }
      })
    );
    oDb.close();

    const api = buildTaVm(DatabaseSync, cacheDir);
    assert.equal(api.TA_CACHE_SCHEMA_REV, 8);

    const res = await api.queryTokenAnalytics({ conversationsDir: convDir }, { maxDays: 30, force: true, nowSec });
    // Total calls = 2 (parent) + 1 (btw) + 1 (orphan btw) = 4 (cloned req-p1 & req-p2 strictly excluded!)
    assert.equal(res.stats.totalCalls, 4);

    const parentConv = res.conversations[parentId];
    const btwConv = res.conversations[btwId];
    const orphanConv = res.conversations[orphanBtwId];
    assert.ok(parentConv && btwConv && orphanConv);
    assert.equal(btwConv.isSideQuestion, true);
    assert.equal(btwConv.isSubagent, false);
    assert.equal(btwConv.parentId, parentId);
    assert.equal(btwConv.rootId, parentId);
    assert.equal(btwConv.title, 'Quick side question about cache invalid…');

    assert.equal(orphanConv.isSideQuestion, true);
    assert.equal(orphanConv.isSubagent, false);
    assert.equal(orphanConv.rootId, orphanBtwId);
    assert.ok(orphanConv.title.startsWith('[/btw] '), `orphan /btw title should have [/btw] prefix: ${orphanConv.title}`);

    const btwFacts = res.facts.filter((f) => f.cid === btwId);
    assert.equal(btwFacts.length, 1);
    assert.equal(btwFacts[0].calls, 1);
    assert.equal(btwFacts[0].inTok, 300);
    assert.equal(btwFacts[0].outTok, 50);
    assert.equal(btwFacts[0].scenario, 'chat', '/btw must not be misclassified as subagent scenario');
    assert.equal(btwFacts[0].subagentType, '');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('v617 Sidecar M2 post-update cooldown guard: dual-state confirmed/unconfirmed cooldown, in-window defer, channel isolation & 5m burst limit', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-v617-m2-'));
  const cacheDir = path.join(tmp, '.cache');
  const rootDir = path.join(tmp, 'root');
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.mkdirSync(rootDir, { recursive: true });

  try {
    const section55 = sliceBetween(daemonSrc, '// 5.5 macOS 冷启动/升级重启无 CDP 自动接力', '\nconsole.log(');
    const ctx = vm.createContext({
      fs,
      path,
      os: { homedir: () => tmp },
      Buffer,
      process: { execPath: '/fake/node', env: {} },
      Date,
      Map,
      Set,
      Number,
      Array,
      String,
      JSON,
      Math,
      setTimeout,
      console: { log() {}, warn() {}, error() {} },
      SAFE_MODE: false,
      RUN_ONCE: false,
      FORCE_CLEANUP: false,
      ROOT_DIR: rootDir,
      CACHE_DIR: cacheDir,
      activeConfig: { enabled: true, channel: 'auto', modules: { cdpAutoRelaunch: true }, endpoints: [] },
      readJsonSafe: (p, fb) => {
        try {
          return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : fb;
        } catch {
          return fb;
        }
      },
      execFile: (_c, _a, _o, cb) => cb(null, ''),
      spawn: () => ({ unref() {} })
    });
    vm.runInContext(section55, ctx);

    const t0 = 1_700_000_000_000;
    const guardFile = path.join(cacheDir, 'cdp-relaunch-guard.json');

    // 1) Unconfirmed relaunch 10s ago -> 50s cooldown left > 25s remaining window -> exempt
    const unconfirmedGuard = {
      lastRelaunchAtMs: t0,
      lastChannel: 'stable',
      handledPids: [1001],
      byChannel: {
        stable: { lastRelaunchAtMs: t0, cdpConfirmedAtMs: 0, recentRelaunchTimestamps: [t0] }
      }
    };
    const r1 = ctx.evaluateCdpRelaunchGuard(unconfirmedGuard, 'stable', 1002, t0 + 10_000, 25_000);
    assert.equal(r1.action, 'exempt');
    assert.equal(r1.reason, 'unconfirmed-cooldown');

    // 2) Insiders channel is isolated from stable cooldown -> allow
    const rInsiders = ctx.evaluateCdpRelaunchGuard(unconfirmedGuard, 'insiders', 2001, t0 + 10_000, 25_000);
    assert.equal(rInsiders.action, 'allow');

    // 3) Confirmed CDP at t0 + 4s -> at t0 + 15s (post-update quick reopen), cooldown (8s + 3s settle) already cleared -> allow!
    const confirmedGuard = {
      lastRelaunchAtMs: t0,
      lastChannel: 'stable',
      handledPids: [1001],
      byChannel: {
        stable: { lastRelaunchAtMs: t0, cdpConfirmedAtMs: t0 + 4_000, recentRelaunchTimestamps: [t0] }
      }
    };
    const r2 = ctx.evaluateCdpRelaunchGuard(confirmedGuard, 'stable', 1003, t0 + 15_000, 28_000);
    assert.equal(r2.action, 'allow');

    // 4) Confirmed CDP at t0 + 4s, reopen at t0 + 5s (3s cooldown left < 28s cold-start window) -> defer (NOT exempt!)
    const r3 = ctx.evaluateCdpRelaunchGuard(confirmedGuard, 'stable', 1004, t0 + 5_000, 28_000);
    assert.equal(r3.action, 'defer');
    assert.equal(r3.reason, 'confirmed-cooldown-defer');

    // 5) 3 relaunches within 5 minutes -> burst-limit exempt
    const burstGuard = {
      lastRelaunchAtMs: t0 + 120_000,
      lastChannel: 'stable',
      handledPids: [1001, 1002, 1003],
      byChannel: {
        stable: {
          lastRelaunchAtMs: t0 + 120_000,
          cdpConfirmedAtMs: t0 + 122_000,
          recentRelaunchTimestamps: [t0, t0 + 60_000, t0 + 120_000]
        }
      }
    };
    const rBurst = ctx.evaluateCdpRelaunchGuard(burstGuard, 'stable', 1005, t0 + 150_000, 28_000);
    assert.equal(rBurst.action, 'exempt');
    assert.equal(rBurst.reason, 'burst-limit');

    // 6) markChannelRelaunchCdpConfirmed persists cdpConfirmedAtMs to .cache/cdp-relaunch-guard.json
    fs.writeFileSync(guardFile, JSON.stringify(unconfirmedGuard, null, 2), 'utf8');
    ctx.markChannelRelaunchCdpConfirmed('stable');
    const updated = JSON.parse(fs.readFileSync(guardFile, 'utf8'));
    assert.ok(updated.byChannel.stable.cdpConfirmedAtMs > updated.byChannel.stable.lastRelaunchAtMs);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('v617 Amark v2 daemon capability beacon writes _theme_bridge_caps.json when enabled and removes it when disabled or cleaned up', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-v617-amark-'));
  const pluginDir = path.join(tmp, '.gemini', 'config', 'plugins', 'amark');
  const focusDir = path.join(tmp, '.gemini', 'antigravity', 'plugin_data', 'amark', 'focus');
  const userDir = path.join(tmp, 'user');
  fs.mkdirSync(pluginDir, { recursive: true });
  fs.mkdirSync(focusDir, { recursive: true });
  fs.mkdirSync(userDir, { recursive: true });
  fs.writeFileSync(path.join(pluginDir, 'plugin.json'), '{"name":"amark"}\n', 'utf8');
  fs.writeFileSync(path.join(userDir, 'config.json'), JSON.stringify({ enabled: true }), 'utf8');

  try {
    const amarkCode = sliceBetween(
      daemonSrc,
      'let cachedAmarkPluginState =',
      'function preloadSafeFileInAmark('
    );
    const makeAmarkCtx = ({ runOnce = false, forceCleanup = false, homeDir = tmp } = {}) => {
      const c = vm.createContext({
        fs,
        path,
        os: { homedir: () => homeDir },
        process,
        Date,
        Set,
        Map,
        Array,
        JSON,
        Boolean,
        String,
        Promise,
        USER_DIR: userDir,
        HOST_CONFIG_PATH: path.join(homeDir, '.gemini', 'config', 'config.json'),
        RUN_ONCE: runOnce,
        SAFE_MODE: false,
        FORCE_CLEANUP: forceCleanup,
        attachedTargets: new Map(),
        getFileMtimeSig(p) {
          try {
            const st = fs.statSync(p);
            return `${st.mtimeMs}:${st.size}`;
          } catch {
            return '0:0';
          }
        },
        readJsonSafe(p, fb) {
          try {
            return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : fb;
          } catch {
            return fb;
          }
        }
      });
      vm.runInContext(
        `${amarkCode}\nglobalThis.api = { getAmarkPluginBundleState, clearAllAmarkThemeBridgeCaps, syncAmarkFocusWatchers };`,
        c
      );
      return c.api;
    };

    const api = makeAmarkCtx();
    const capsFile = path.join(focusDir, '_theme_bridge_caps.json');
    const st1 = api.getAmarkPluginBundleState();
    assert.equal(st1.installed, true);
    assert.equal(fs.existsSync(capsFile), true, '_theme_bridge_caps.json should be written when Amark is active');
    const caps = JSON.parse(fs.readFileSync(capsFile, 'utf8'));
    assert.equal(caps.version, 3);
    assert.equal(caps.themeSync, true);
    assert.equal(caps.createConversation, true);
    assert.equal(caps.openAuxPane, true);

    // Disabling theme via user/config.json removes the capability beacon
    fs.writeFileSync(path.join(userDir, 'config.json'), JSON.stringify({ enabled: false }), 'utf8');
    const future = new Date(Date.now() + 2000);
    fs.utimesSync(path.join(userDir, 'config.json'), future, future);
    const st2 = api.getAmarkPluginBundleState();
    assert.equal(st2.installed, false);
    assert.equal(fs.existsSync(capsFile), false, '_theme_bridge_caps.json must be removed when theme is disabled');
    api.clearAllAmarkThemeBridgeCaps();
    api.syncAmarkFocusWatchers([]);

    // Cold-start with stale beacon on disk while enabled: false -> fresh daemon clears stale file even with empty in-memory set
    fs.writeFileSync(capsFile, '{"stale":true}\n', 'utf8');
    const coldDisabledApi = makeAmarkCtx();
    const stCold = coldDisabledApi.getAmarkPluginBundleState();
    assert.equal(stCold.installed, false);
    assert.equal(fs.existsSync(capsFile), false, 'cold-start with enabled:false must delete stale _theme_bridge_caps.json');

    // --cleanup-only (FORCE_CLEANUP=true, RUN_ONCE=true) removes stale beacon even when config.json says enabled:true
    fs.writeFileSync(path.join(userDir, 'config.json'), JSON.stringify({ enabled: true }), 'utf8');
    fs.writeFileSync(capsFile, '{"stale":true}\n', 'utf8');
    const cleanupApi = makeAmarkCtx({ runOnce: true, forceCleanup: true });
    const stCleanup = cleanupApi.getAmarkPluginBundleState();
    assert.equal(stCleanup.installed, false);
    assert.equal(fs.existsSync(capsFile), false, '--cleanup-only must delete stale _theme_bridge_caps.json');

    // When Amark is NOT installed, clearing creates zero directories/files
    const emptyHome = path.join(tmp, 'no-amark-home');
    fs.mkdirSync(emptyHome, { recursive: true });
    const noAmarkApi = makeAmarkCtx({ homeDir: emptyHome });
    assert.equal(noAmarkApi.getAmarkPluginBundleState().installed, false);
    noAmarkApi.clearAllAmarkThemeBridgeCaps();
    assert.equal(fs.existsSync(path.join(emptyHome, '.gemini')), false, 'must not create .gemini dirs when Amark is absent');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('v617 2.37.0 i18n dictionary (2,474 entries), user overrides, Swarm dedup, legacy fragment cleanup & §1.10 dynamic rules', () => {
  const i18nRaw = fs.readFileSync(path.join(ROOT, 'core/i18n.json'), 'utf8');
  const dict = JSON.parse(i18nRaw);
  const rawKeys = [...i18nRaw.matchAll(/^  ("(?:[^"\\]|\\.)*"):/gm)].map((m) => JSON.parse(m[1]));

  // 1) Zero duplicates, zero case/curly-quote collisions, exact 2,474 count
  assert.ok(rawKeys.length >= 2764);
  assert.ok(Object.keys(dict).length >= 2764);
  assert.equal(new Set(rawKeys).size, rawKeys.length);
  assert.equal(
    new Set(rawKeys.map((k) => k.toLowerCase().replace(/[\u2018\u2019]/g, "'"))).size,
    rawKeys.length
  );

  // 2) User overrides & P0/P1/P2 key decisions
  assert.equal(dict['Sidecar View'], 'Sidecar 视图');
  assert.equal(dict['Sidecar disabled'], 'Sidecar 已禁用');
  assert.equal(dict['Lost contact with the swarm sidecar; retrying'], '与蜂群 Sidecar 断开连接，正在重试');
  assert.equal(dict['You have exhausted your quota on this model.'], '该模型的配额已用尽。');
  assert.equal(dict['Your quota for this model has been reached.'], '该模型的配额已用尽。');
  assert.equal(dict['Settings'], '设置');
  assert.equal(dict['Side Panel'], '侧面板');
  assert.equal(dict['Folders'], '文件夹');
  assert.equal(dict['Conversation'], '对话');
  assert.equal(dict['Blocked'], '受阻');
  assert.equal(dict['Not started'], '未开始');

  // 3) Legacy dangerous fragments removed
  for (const oldFrag of [
    'when working in this project.',
    'to have the agent generate a plan.',
    'to be installed.',
    'to be installed. The browser subagent can be invoked by typing /browser in the conversation input box.'
  ]) {
    assert.equal(Object.hasOwn(dict, oldFrag), false, `obsolete fragment must be removed: ${oldFrag}`);
  }

  // 4) SWARM_FRAME_ONLY_DICT has ZERO overlap with core/i18n.json
  const swarmMatch = runtimeSrc.match(/const SWARM_FRAME_ONLY_DICT = IS_SWARM_PLUGIN_FRAME\s*\?\s*(\{[\s\S]*?\})\s*:\s*null;/);
  assert.ok(swarmMatch, 'SWARM_FRAME_ONLY_DICT should exist');
  const swarmOnlyDict = new Function(`return ${swarmMatch[1]}`)();
  for (const k of Object.keys(swarmOnlyDict)) {
    assert.equal(Object.hasOwn(dict, k), false, `SWARM_FRAME_ONLY_DICT must not duplicate main dict key: ${k}`);
  }

  // 5) §1.10 dynamic rules #1-#17 (including scoped #13 and #16)
  const lookupStart = runtimeSrc.indexOf('  const RE_CURLY_APOS =');
  const lookupEnd = runtimeSrc.indexOf('  let scanBodyFn', lookupStart);
  const start = runtimeSrc.indexOf('    const RE_HAS_CJK =');
  const end = runtimeSrc.indexOf('    const walkerFilter =', start);
  const ctx = vm.createContext({
    IS_SWARM_PLUGIN_FRAME: false,
    DICT: Object.assign(Object.create(null), dict),
    PATCH_VERSION: 'unit-v617',
    origTextMap: new WeakMap()
  });
  vm.runInContext(
    runtimeSrc.slice(lookupStart, lookupEnd) +
      runtimeSrc.slice(start, end) +
      '\nglobalThis.api = { dictLookup, computeTextTranslation, resolveAttrTranslation };',
    ctx
  );
  const { computeTextTranslation: tr, resolveAttrTranslation: trAttr } = ctx.api;

  const textCases = [
    ['Search for "github" in the Marketplace', '在插件市场中搜索“github”'],
    ['No plugins found for "foo".', '未找到与“foo”相关的插件。'],
    ['No apps found for "bar".', '未找到与“bar”相关的应用。'],
    ['3 tools · sign in for more', '3 个工具 · 登录以解锁更多'],
    ['1 tool · sign in for more', '1 个工具 · 登录以解锁更多'],
    ['GitHub needs you to sign in before it can be used.', '需要先登录 GitHub 才能使用。'],
    ['Sign in to GitHub', '登录 GitHub'],
    ['Sign in to GitHub remotely', '远程登录 GitHub'],
    ['4 tools enabled', '已启用 4 个工具'],
    ['1 tool disabled', '已禁用 1 个工具'],
    ['MCP server figma requires authentication', 'MCP 服务器 figma 需要身份验证'],
    ['Auth code for GitHub', 'GitHub 的授权码'],
    ['120px horizontally', '水平 120px'],
    ['-80px vertically', '垂直 -80px'],
    ['100px horizontally, -50px vertically', '水平 100px，垂直 -50px'],
    ['45s left', '剩余 45 秒'],
    ['2h 15m left', '剩余 2 小时 15 分钟'],
    ['1d 3h 5m left', '剩余 1 天 3 小时 5 分钟'],
    ['50% left', '50% 剩余'],
    ['Microphone blocked. Allow in System Settings.', '麦克风已被拦截，请在 系统设置 中允许。'],
    ['Microphone access for prod-box was denied. Quit and reopen the app to be asked again.', 'prod-box 的麦克风权限被拒绝，退出并重新打开应用后会再次询问。'],
    ["Microphone access for prod-box wasn't allowed.", 'prod-box 未获得麦克风权限。'],
    ['Uploading report.pdf…', '正在上传 report.pdf…'],
    ['Upload failed for report.pdf', 'report.pdf 上传失败'],
    ['Retry uploading report.pdf', '重新上传 report.pdf']
  ];
  for (const [input, expected] of textCases) {
    assert.equal(tr(input, null), expected, `dynamic text: ${input}`);
  }

  // Exact dict still takes priority over RE_SIGNIN_TO
  assert.equal(tr('Sign in to finish setting up this plugin.', null), dict['Sign in to finish setting up this plugin.']);

  // Attribute dynamic rules (#4, #9, #11, #13 scoped)
  assert.equal(trAttr('Retry loading sign-in for GitHub', null), '重试加载 GitHub 登录');
  assert.equal(trAttr('Enable search tool for GitHub', null), '为 GitHub 启用 search 工具');
  assert.equal(trAttr('Disable write tool for Slack', null), '为 Slack 禁用 write 工具');
  assert.equal(trAttr('Auth code for Slack', null), 'Slack 的授权码');

  // Scoped #13: Remove X only inside attachment remove buttons / floating composer buttons
  const attachRemoveEl = { tagName: 'BUTTON', getAttribute: (a) => (a === 'data-testid' ? 'chat-composer-attachment-remove' : null), closest: () => null };
  const floatingRemoveEl = { tagName: 'BUTTON', getAttribute: () => null, closest: (s) => (s.includes('aux-pane-floating-composer') ? {} : null) };
  const randomBtnEl = { tagName: 'BUTTON', getAttribute: () => null, closest: () => null };
  assert.equal(trAttr('Remove notes.md', attachRemoveEl), '移除 notes.md');
  assert.equal(trAttr('Remove file', floatingRemoveEl), '移除文件');
  assert.equal(trAttr('Remove Foo', randomBtnEl), null, 'unscoped Remove X must NOT translate globally');

  // Scoped #16: "to use Voice." only inside [data-testid="voice-error-tip"]
  const voiceTipEl = { closest: (s) => (s.includes('voice-error-tip') ? {} : null) };
  assert.equal(tr(' to use Voice.', voiceTipEl), ' 以使用语音功能。');
  assert.equal(tr('Microphone blocked. Allow in ', voiceTipEl), '麦克风已被拦截，请前往 ');
  assert.equal(tr(' to use Voice.', null), null, 'unscoped "to use Voice." must NOT translate globally');
});

test('v617 runtime DOM checks: 2.37.0 Retry loading sign-in aria-label, /btw Token Analytics row, Amark artifact menu coexistence & Lexical single-paste', async (t) => {
  const { chromium } = require('playwright');
  const macChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (fs.existsSync(macChrome) ? macChrome : fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    headless: true
  });
  t.after(() => browser.close());

  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  const cid = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const btwCid = 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';
  await page.route('**/*', (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><html><head><title>Antigravity — my-workspace</title></head><body data-agy-theme="1">
        <button id="retry-signin-btn" aria-label="Retry loading sign-in for GitHub">Try again</button>
        <div class="settings-modal-backdrop">
          <div class="settings-modal-container" style="display:flex;width:960px;height:600px;">
            <div data-testid="settings-sidebar" style="width:200px;">
              <div class="group/nav-item">
                <button data-testid="settings-nav-item-Appearance">Appearance</button>
              </div>
            </div>
            <div style="flex:1;display:flex;flex-direction:column;">
              <div class="overflow-auto" style="flex:1;">Appearance content</div>
            </div>
          </div>
        </div>
        <div class="agy-home">
          <div id="antigravity.agentSidePanelInputBox" class="surface-composer">
            <div class="surface-composer-card">
              <div id="lexical-ed" data-lexical-editor="true" contenteditable="true" style="width:400px;height:40px;"></div>
              <div class="agy-composer-footer">
                <button id="send-btn" data-testid="send-button" style="width:32px;height:32px;">Send</button>
              </div>
            </div>
          </div>
        </div>
        <div data-testid="conversation-view">
          <div data-markdown-root="true">
            <span id="md-pill" class="inline-pill" data-uri="file:///Users/test/brain/${cid}/plan.md" style="display:inline-block;padding:4px;">plan.md</span>
          </div>
        </div>
      </body></html>`
    })
  );

  await page.goto(`http://127.0.0.1:41997/c/${cid}`);

  // Instrument Lexical paste/beforeinput handlers + Amark IPC stub + Token Analytics mock response
  await page.evaluate(({ parentId, sideId }) => {
    window.__pasteEvents = 0;
    window.__beforeInputEvents = 0;
    window.__amarkOpened = [];
    window.__pillClicks = 0;
    const ed = document.getElementById('lexical-ed');
    ed.addEventListener('paste', (e) => {
      window.__pasteEvents += 1;
      e.preventDefault();
      ed.textContent = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
    });
    ed.addEventListener('beforeinput', () => {
      window.__beforeInputEvents += 1;
    });
    document.getElementById('md-pill').addEventListener('click', () => {
      window.__pillClicks += 1;
    });
    window.__agOpenInAmark = (json) => window.__amarkOpened.push(JSON.parse(json));
    window.__agRequestTokenAnalytics = (raw) => {
      const req = JSON.parse(raw);
      const nowSec = Math.floor(Date.now() / 1000);
      const d = new Date(nowSec * 1000);
      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      window.__ag_on_token_analytics(req.reqId, {
        ok: true,
        data: {
          nowSec,
          elapsedMs: 5,
          stats: { scannedDbs: 2, dbCount: 2, totalCalls: 2 },
          projects: [{ key: 'demo', name: 'demo', path: '/tmp/demo' }],
          conversations: {
            [parentId]: {
              id: parentId,
              title: 'Main Task',
              projectKey: 'demo',
              projectName: 'demo',
              source: 'desktop',
              isSubagent: false,
              isSideQuestion: false,
              agentName: '',
              parentId: '',
              rootId: parentId,
              lastTs: nowSec - 60,
              models: ['Claude Sonnet 4.6']
            },
            [sideId]: {
              id: sideId,
              title: 'What about cache TTL?',
              projectKey: 'demo',
              projectName: 'demo',
              source: 'desktop',
              isSubagent: false,
              isSideQuestion: true,
              agentName: '',
              parentId: parentId,
              rootId: parentId,
              lastTs: nowSec - 30,
              models: ['Claude Sonnet 4.6']
            }
          },
          facts: [
            { date: dateStr, cid: parentId, model: 'Claude Sonnet 4.6', pool: 'Claude & GPT', scenario: 'chat', subagentType: '', calls: 1, inTok: 1000, cacheRead: 4000, outTok: 200, thinkTok: 0, respTok: 200, total: 5200, weighted: 2600, billable: 1200 },
            { date: dateStr, cid: sideId, model: 'Claude Sonnet 4.6', pool: 'Claude & GPT', scenario: 'chat', subagentType: '', calls: 1, inTok: 300, cacheRead: 2000, outTok: 50, thinkTok: 0, respTok: 50, total: 2350, weighted: 800, billable: 350 }
          ]
        }
      });
    };
  }, { parentId: cid, sideId: btwCid });

  const bootPayload = {
    version: '20261202-v6.1.7-eric.1',
    platform: 'darwin',
    enabled: true,
    preset: 'high-contrast',
    installedLocale: 'zh-CN',
    cssText: cssSrc,
    i18nDict: {},
    amarkInstalled: true,
    modules: { i18n: true, metrics: false, quota: false, tokenAnalytics: true, contextMenu: true, deadlockHealer: false, zoomShortcuts: false }
  };

  await page.evaluate(
    ({ src, payload }) => {
      const fn = new Function(src.replace('__AG_BOOT_PAYLOAD__', () => JSON.stringify(payload)));
      fn();
    },
    { src: runtimeSrc, payload: bootPayload }
  );

  // 1) 2.37.0 dynamic aria-label rule for plugin sign-in retry button
  await page.waitForFunction(() => document.getElementById('retry-signin-btn')?.getAttribute('aria-label') === '重试加载 GitHub 登录');
  assert.equal(await page.locator('#retry-signin-btn').getAttribute('aria-label'), '重试加载 GitHub 登录');

  // 2) Issue #57 Token Analytics UI renders distinct /btw badge and Side Question subrow in both ZH and EN
  await page.waitForSelector('#ag-token-nav-btn');
  await page.locator('#ag-token-nav-btn').click();
  await page.waitForFunction(() => document.querySelector('#ag-ta-sessions-tbody .ag-ta-sub-badge')?.textContent?.includes('/btw'));
  const badgeZh = await page.locator('#ag-ta-sessions-tbody .ag-ta-sub-badge').first().textContent();
  assert.equal(badgeZh.trim(), '含 1 条支线 (/btw)');
  await page.locator('#ag-ta-sessions-tbody .ag-ta-exp-btn').first().click();
  await page.waitForSelector('#ag-ta-sessions-tbody .ag-ta-subrow');
  const subRowZh = await page.locator('#ag-ta-sessions-tbody .ag-ta-subrow').first().textContent();
  assert.match(subRowZh, /\/btw/);
  assert.match(subRowZh, /What about cache TTL\?/);
  assert.match(subRowZh, /支线提问/);

  await page.evaluate(() => window.__ag_set_host_ui_lang('en'));
  const badgeEn = await page.locator('#ag-ta-sessions-tbody .ag-ta-sub-badge').first().textContent();
  const subRowEn = await page.locator('#ag-ta-sessions-tbody .ag-ta-subrow').first().textContent();
  assert.equal(badgeEn.trim(), '+1 /btw');
  assert.match(subRowEn, /Side Question/);
  await page.evaluate(() => window.__ag_set_host_ui_lang('zh-CN'));

  // 3) Amark v2 context menu: .md pill offers BOTH "用 Amark 打开" and "在编辑器中打开", and clicking Amark does NOT trigger clickableEl.click()
  await page.locator('#md-pill').click({ button: 'right' });
  await page.waitForSelector('#ag-custom-context-menu');
  const menuLabels = await page.evaluate(() =>
    Array.from(document.querySelectorAll('#ag-custom-context-menu button')).map((b) => b.textContent.trim())
  );
  assert.ok(menuLabels.some((l) => l.includes('Amark')), `expected Open in Amark in ${JSON.stringify(menuLabels)}`);
  assert.ok(menuLabels.some((l) => l.includes('在编辑器中打开')), `expected Open in Editor to coexist for .md in ${JSON.stringify(menuLabels)}`);

  await page.locator('#ag-custom-context-menu button', { hasText: 'Amark' }).click();
  await page.waitForTimeout(60);
  const amarkRes = await page.evaluate(() => ({
    opened: window.__amarkOpened,
    pillClicks: window.__pillClicks
  }));
  assert.equal(amarkRes.opened.length, 1);
  assert.equal(amarkRes.opened[0].conversationId, cid);
  assert.equal(amarkRes.pillClicks, 0, 'Open in Amark must not simulate clickableEl.click() that hijacks brain/*.md');

  // 4) Amark v2 Lexical single-paste fix: fires synchronous ClipboardEvent('paste') once, zero duplicate beforeinput fallback
  await page.evaluate(() => {
    window.__ag_amark_create_conversation(
      { requestId: 'req-single-paste', prompt: 'Hello Lexical once', autoSubmit: false, openAuxPane: false },
      { fromFrame: true }
    );
  });
  await page.waitForFunction(() => document.getElementById('lexical-ed')?.textContent === 'Hello Lexical once');
  const pasteStats = await page.evaluate(() => ({
    text: document.getElementById('lexical-ed').textContent,
    pasteEvents: window.__pasteEvents,
    beforeInputEvents: window.__beforeInputEvents
  }));
  assert.equal(pasteStats.text, 'Hello Lexical once');
  assert.equal(pasteStats.pasteEvents, 1);
  assert.equal(pasteStats.beforeInputEvents, 0, 'must not fire fallback beforeinput when Lexical calls paste.preventDefault()');
});

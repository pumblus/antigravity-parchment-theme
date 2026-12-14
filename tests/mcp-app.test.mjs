import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

import { MAX_APP_HTML_BYTES, validateAppCss, validateAppHtml } from '../scripts/build-mcp-app.mjs';
import {
  ENGINE_VERSION,
  TA_CACHE_SCHEMA_REV,
  parseProtoAll,
  readExternalCliStateSnapshot,
  taClassifyModelPool,
  taEstimateFactCost,
  taFormatUsd,
  taParseUserPricingEntries,
  taResolveModelPricing
} from '../mcp/token-analytics/engine.mjs';

const execFileAsync = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MCP_DIR = path.join(ROOT, 'mcp', 'token-analytics');
const SERVER_PATH = path.join(MCP_DIR, 'server.mjs');
const ENGINE_PATH = path.join(MCP_DIR, 'engine.mjs');
const APP_HTML_PATH = path.join(MCP_DIR, 'app.html');
const APP_JS_SRC = path.join(MCP_DIR, 'src', 'app.js');
const APP_CSS_SRC = path.join(MCP_DIR, 'src', 'app.css');
const BUILD_SCRIPT = path.join(ROOT, 'scripts', 'build-mcp-app.mjs');

// ============================================================================
// Protobuf & SQLite Fixture Helpers
// ============================================================================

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

function makeStepMeta(ts, toolCall = null) {
  const parts = [pbBytes(1, pbVarint(1, ts))];
  if (toolCall) {
    const tcParts = [pbBytes(2, toolCall.name)];
    if (toolCall.argsJson) tcParts.push(pbBytes(3, toolCall.argsJson));
    parts.push(pbBytes(4, Buffer.concat(tcParts)));
  }
  return Buffer.concat(parts);
}

function makeUserPromptPayload(text) {
  return pbBytes(19, pbBytes(2, text));
}

function makeParentRefBlob(parentCid, forkStepIdx) {
  return Buffer.concat([pbVarint(2, forkStepIdx), pbBytes(6, parentCid)]);
}

function makeTrajMetaBlob({ workspaceUri = '', parentId = '', rootId = '' } = {}) {
  const parts = [];
  if (parentId) parts.push(pbBytes(5, parentId));
  if (rootId) parts.push(pbBytes(6, rootId));
  if (workspaceUri) parts.push(pbBytes(7, workspaceUri));
  return Buffer.concat(parts);
}

function makeGenBlob({
  slug = 'claude-sonnet-4-6',
  label = 'Claude Sonnet 4.6',
  inTok = 100,
  outTok = 20,
  cacheRead = 0,
  thinkTok = 0,
  respTok = 0,
  stepIndices = [],
  kv = {}
}) {
  const usageParts = [pbVarint(2, inTok), pbVarint(3, outTok), pbVarint(5, cacheRead)];
  if (thinkTok > 0) usageParts.push(pbVarint(9, thinkTok));
  if (respTok > 0) usageParts.push(pbVarint(10, respTok));
  const usage = Buffer.concat(usageParts);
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

function initConvSchema(db) {
  db.exec(`
    CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, metadata BLOB, step_payload BLOB);
    CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);
    CREATE TABLE trajectory_metadata_blob (data BLOB);
    CREATE TABLE trajectory_meta (trajectory_type INTEGER);
    CREATE TABLE parent_references (idx INTEGER PRIMARY KEY, data BLOB);
  `);
}

// ============================================================================
// Stdio JSON-RPC Client Harness
// ============================================================================

function spawnMcpServer(serverScriptPath, args = []) {
  const child = spawn(process.execPath, [serverScriptPath, ...args], {
    stdio: ['pipe', 'pipe', 'pipe']
  });

  let stdoutBuf = '';
  let stderrBuf = '';
  const pending = new Map();
  let nextId = 1;

  child.stderr.on('data', (chunk) => {
    stderrBuf += chunk.toString('utf8');
  });

  child.stdout.on('data', (chunk) => {
    stdoutBuf += chunk.toString('utf8');
    let nl;
    while ((nl = stdoutBuf.indexOf('\n')) >= 0) {
      const line = stdoutBuf.slice(0, nl).trim();
      stdoutBuf = stdoutBuf.slice(nl + 1);
      if (!line) continue;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        continue;
      }
      if (msg && msg.id !== undefined && pending.has(msg.id)) {
        const entry = pending.get(msg.id);
        pending.delete(msg.id);
        clearTimeout(entry.timer);
        if (msg.error) {
          entry.reject(new Error(`RPC error ${msg.error.code}: ${msg.error.message}`));
        } else {
          entry.resolve(msg.result);
        }
      }
    }
  });

  child.on('exit', (code, signal) => {
    for (const [id, entry] of pending.entries()) {
      clearTimeout(entry.timer);
      entry.reject(new Error(`MCP server exited early (code=${code}, signal=${signal}): ${stderrBuf}`));
      pending.delete(id);
    }
  });

  function request(method, params = {}, timeoutMs = 10000) {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`RPC timeout for ${method} (stderr: ${stderrBuf})`));
      }, timeoutMs);
      pending.set(id, { resolve, reject, timer });
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
    });
  }

  function notify(method, params = {}) {
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method, params })}\n`);
  }

  async function close() {
    if (child.exitCode === null && !child.killed) {
      child.stdin.end();
      await new Promise((resolve) => {
        const t = setTimeout(() => {
          try {
            child.kill('SIGTERM');
          } catch {}
          resolve();
        }, 1500);
        child.once('exit', () => {
          clearTimeout(t);
          resolve();
        });
      });
    }
  }

  return { child, request, notify, close, getStderr: () => stderrBuf };
}

// ============================================================================
// 1. Build Drift, CSP, Visual & Dependency Invariants
// ============================================================================

test('build-mcp-app --check passes with zero drift and app.html satisfies MCP App & Anthropic visual invariants', async () => {
  const { stdout } = await execFileAsync(process.execPath, [BUILD_SCRIPT, '--check'], { cwd: ROOT });
  assert.match(stdout, /Verified 2 artifacts/);

  const html = fs.readFileSync(APP_HTML_PATH, 'utf8');
  const htmlBytes = Buffer.byteLength(html, 'utf8');
  assert.ok(htmlBytes > 1024, 'app.html should contain bundled SDK and UI');
  assert.ok(htmlBytes < MAX_APP_HTML_BYTES, `app.html (${htmlBytes}B) must stay strictly under 10 MiB`);

  assert.deepEqual(validateAppHtml(html), [], 'app.html must pass all CSP and CSS validations');
  assert.doesNotMatch(html, /<script\b[^>]*\bsrc\s*=/i, 'app.html must not load external scripts');
  assert.doesNotMatch(html, /<link\b[^>]*\bhref\s*=/i, 'app.html must not load external stylesheets');
  assert.doesNotMatch(
    html,
    /https?:\/\/(?:cdn\.|cdnjs\.|unpkg\.com|cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)/i,
    'app.html must not reference any external CDN URLs'
  );

  const cssSrc = fs.readFileSync(APP_CSS_SRC, 'utf8');
  assert.deepEqual(validateAppCss(cssSrc), [], 'src/app.css must satisfy all Anthropic visual invariants');
  assert.match(cssSrc, /#FAF9F5/i, 'light palette must use warm parchment #FAF9F5');
  assert.match(cssSrc, /#F0EEE6/i, 'light palette must use canvas #F0EEE6');
  assert.match(cssSrc, /#E3DACC/i, 'light palette must use oat warm #E3DACC');
  assert.match(cssSrc, /#141413/i, 'palette must use slate dark #141413');
  assert.match(cssSrc, /#CCCBC8/i, 'light border must use stone #CCCBC8');
  assert.match(cssSrc, /#191917/i, 'dark surface must use #191917');
  assert.match(cssSrc, /#1F1E1C/i, 'dark card must use #1F1E1C');
  assert.match(cssSrc, /#3D3D3A/i, 'dark border must use #3D3D3A');
  assert.match(cssSrc, /#D97757/i, 'Clay #D97757 present for heatmap & primary CTA');
  assert.match(cssSrc, /--color-background-primary/, 'must inherit host CSS variables');
  assert.match(cssSrc, /html\[data-theme="dark"\]/, 'must respond to applyDocumentTheme("dark")');

  const appJsSrc = fs.readFileSync(APP_JS_SRC, 'utf8');
  assert.match(appJsSrc, /from\s+['"]@modelcontextprotocol\/ext-apps['"]/, 'app.js must use official @modelcontextprotocol/ext-apps SDK');
  assert.match(appJsSrc, /\bapplyDocumentTheme\b/);
  assert.match(appJsSrc, /\bapplyHostStyleVariables\b/);
  const onToolInputIdx = appJsSrc.indexOf('app.ontoolinput');
  const onToolResultIdx = appJsSrc.indexOf('app.ontoolresult');
  const onHostCtxIdx = appJsSrc.indexOf('app.onhostcontextchanged');
  const connectIdx = appJsSrc.indexOf('await app.connect()');
  assert.ok(onToolInputIdx > 0 && onToolInputIdx < connectIdx, 'ontoolinput must be registered before app.connect()');
  assert.ok(onToolResultIdx > 0 && onToolResultIdx < connectIdx, 'ontoolresult must be registered before app.connect()');
  assert.ok(onHostCtxIdx > 0 && onHostCtxIdx < connectIdx, 'onhostcontextchanged must be registered before app.connect()');
});

test('engine.mjs and bundled server.mjs have zero external npm runtime imports', () => {
  const engineSrc = fs.readFileSync(ENGINE_PATH, 'utf8');
  const engineImports = [...engineSrc.matchAll(/^\s*import\s+[\s\S]*?from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1]);
  assert.ok(engineImports.length > 0);
  for (const spec of engineImports) {
    assert.ok(spec.startsWith('node:'), `engine.mjs must only import node:* built-ins, got: ${spec}`);
  }

  const serverSrc = fs.readFileSync(SERVER_PATH, 'utf8');
  const serverImports = [...serverSrc.matchAll(/\bfrom\s*["']([^"']+)["']/g)].map((m) => m[1]);
  assert.ok(serverImports.length > 0);
  for (const spec of serverImports) {
    assert.ok(
      spec.startsWith('node:') || spec === './engine.mjs',
      `bundled server.mjs must only import node:* or ./engine.mjs, got: ${spec}`
    );
  }
});

// ============================================================================
// 2. Engine Unit Tests (Pricing, Pool Classification, External CLI Probe)
// ============================================================================

test('engine offline API pricing, custom override, pool classification, and protobuf parser work accurately', () => {
  assert.equal(TA_CACHE_SCHEMA_REV, 8);
  assert.equal(ENGINE_VERSION, '6.3.16-eric.2');
  assert.equal(taClassifyModelPool({ label: 'Claude Sonnet 4.6' }), 'Claude');
  assert.equal(taClassifyModelPool({ slug: 'gpt-oss-120b-maas' }), 'Claude');
  assert.equal(taClassifyModelPool({ slug: 'gemini-4-argon-high' }), 'Argon');
  assert.equal(taClassifyModelPool({ slug: 'gemini-3.8-flash' }), 'Gemini');

  // Gemini 4 official API rates (effective 2026-12-01)
  const g4Carbon = taResolveModelPricing('Gemini 4 Carbon (High)', 'Gemini');
  assert.deepEqual({ in: g4Carbon.in, cache: g4Carbon.cache, out: g4Carbon.out, approx: g4Carbon.approx }, { in: 4, cache: 0.2, out: 20, approx: false });
  const g4Argon = taResolveModelPricing('Gemini 4 Argon', 'Argon');
  assert.deepEqual({ in: g4Argon.in, cache: g4Argon.cache, out: g4Argon.out, approx: g4Argon.approx }, { in: 4, cache: 0.2, out: 20, approx: false });
  const g4Neon = taResolveModelPricing('Gemini 4 Neon (High)', 'Gemini');
  assert.deepEqual({ in: g4Neon.in, cache: g4Neon.cache, out: g4Neon.out, approx: false }, { in: 3, cache: 0.15, out: 15, approx: false });
  const g4Hydrogen = taResolveModelPricing('Gemini 4 Hydrogen (Medium)', 'Gemini');
  assert.deepEqual({ in: g4Hydrogen.in, cache: g4Hydrogen.cache, out: g4Hydrogen.out, approx: false }, { in: 1.5, cache: 0.075, out: 7.5, approx: false });
  const orchCarbon = taResolveModelPricing('Orchestrator (Carbon)', 'Gemini');
  assert.deepEqual({ in: orchCarbon.in, cache: orchCarbon.cache, out: orchCarbon.out, approx: orchCarbon.approx }, { in: 4, cache: 0.2, out: 20, approx: true });

  // Default pricing for Claude Sonnet 4.6: $3 in / $0.3 cache / $15 out per 1M
  const defaultRate = taResolveModelPricing('Claude Sonnet 4.6', 'Claude');
  assert.equal(defaultRate.in, 3.0);
  assert.equal(defaultRate.cache, 0.3);
  assert.equal(defaultRate.out, 15.0);

  const cost = taEstimateFactCost({
    model: 'Claude Sonnet 4.6',
    pool: 'Claude',
    inTok: 1_000_000,
    cacheRead: 2_000_000,
    outTok: 500_000
  });
  // 3 + 0.6 + 7.5 = 11.1
  assert.ok(Math.abs(cost.costUsd - 11.1) < 1e-6);
  assert.equal(taFormatUsd(cost.costUsd, { mode: 'exact' }), '$11.10');
  assert.equal(taFormatUsd(cost.costUsd, { mode: 'pill' }), '$11.1');

  // Custom tokenPricing override
  const entries = taParseUserPricingEntries({
    'claude sonnet 4.6': { in: 1.5, cache: 0.15, out: 7.5 }
  });
  const customCost = taEstimateFactCost(
    { model: 'Claude Sonnet 4.6', pool: 'Claude', inTok: 1_000_000, cacheRead: 0, outTok: 1_000_000 },
    entries
  );
  assert.equal(customCost.custom, true);
  assert.ok(Math.abs(customCost.costUsd - 9.0) < 1e-6);

  // Protobuf round-trip sanity
  const raw = Buffer.concat([pbVarint(2, 12345), pbBytes(19, 'claude-sonnet-4-6')]);
  const parsed = parseProtoAll(raw);
  assert.equal(parsed.find((x) => x.f === 2)?.v, 12345);
  assert.equal(Buffer.from(parsed.find((x) => x.f === 19)?.buf).toString('utf8'), 'claude-sonnet-4-6');
});

test('external CLI status probe handles missing file, live PID, dead PID, and stale 10-min heartbeat safely', (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-mcp-extcli-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const missingSnap = readExternalCliStateSnapshot({ stateFile: path.join(tmpDir, 'nonexistent.json') });
  assert.equal(missingSnap.activeCount, 0);
  assert.deepEqual(missingSnap.workers, []);
  assert.equal(missingSnap.sig, 'empty');

  const now = Date.now();
  const stateFile = path.join(tmpDir, 'state.json');
  fs.writeFileSync(
    stateFile,
    JSON.stringify({
      workers: [
        {
          sessionId: 'w-live',
          engine: 'codex',
          model: 'gpt-5.3-codex',
          role: 'auditor',
          mode: 'read-only',
          status: 'running',
          phase: 'tool',
          pid: process.pid,
          startedAt: now - 30_000,
          updatedAt: now - 5_000,
          toolCalls: 4,
          filesChanged: ['a.js'],
          usage: { inputTokens: 12000, cacheReadTokens: 8000, outputTokens: 1500, costUsd: 0.12 },
          lastActivity: 'Inspecting engine.mjs'
        },
        {
          sessionId: 'w-stale',
          engine: 'claude',
          model: 'claude-sonnet-4-6',
          mode: 'edit',
          status: 'running',
          phase: 'thinking',
          pid: process.pid,
          startedAt: now - 12 * 60_000,
          updatedAt: now - 11 * 60_000, // >10m stale AND >5m old -> fails and falls out of recent window
          lastActivity: 'Stalled'
        },
        {
          sessionId: 'w-deadpid',
          engine: 'claude',
          model: 'claude-opus-4-6',
          mode: 'read-only',
          status: 'running',
          phase: 'tool',
          pid: 99999999, // dead PID
          startedAt: now - 20_000,
          updatedAt: now - 10_000, // recent enough to show as failed
          lastActivity: 'Crashed worker'
        }
      ]
    }),
    'utf8'
  );

  const snap = readExternalCliStateSnapshot({
    stateFile,
    now,
    pidAliveFn: (pid) => pid === process.pid
  });
  assert.equal(snap.activeCount, 1);
  assert.equal(snap.workers.length, 2);
  assert.equal(snap.workers[0].sessionId, 'w-live');
  assert.equal(snap.workers[0].status, 'running');
  assert.equal(snap.workers[1].sessionId, 'w-deadpid');
  assert.equal(snap.workers[1].status, 'failed');
});

// ============================================================================
// 3. Full Real Stdio JSON-RPC Integration Test (Isolated Standalone Dir + SQLite)
// ============================================================================

test('real stdio MCP server works standalone (no node_modules), serves MCP App resource/tools, deduplicates /btw, writes cold/hot cache, and respects custom pricing', async (t) => {
  const { DatabaseSync } = await import('node:sqlite');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-mcp-e2e-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  // Copy ONLY the 3 standalone plugin runtime files to an isolated dir with ZERO node_modules
  const standaloneDir = path.join(tmpDir, 'plugin-runtime');
  fs.mkdirSync(standaloneDir, { recursive: true });
  fs.copyFileSync(SERVER_PATH, path.join(standaloneDir, 'server.mjs'));
  fs.copyFileSync(ENGINE_PATH, path.join(standaloneDir, 'engine.mjs'));
  fs.copyFileSync(APP_HTML_PATH, path.join(standaloneDir, 'app.html'));

  const convRoot = path.join(tmpDir, 'antigravity');
  const convDir = path.join(convRoot, 'conversations');
  const dataDir = path.join(tmpDir, 'plugin-data');
  const cfgPath = path.join(tmpDir, 'user-config.json');
  const extCliPath = path.join(tmpDir, 'ext-cli-state.json');
  fs.mkdirSync(convDir, { recursive: true });

  // Custom tokenPricing override for GPT-OSS 120B (override to $1.00 in / $0.10 cache / $4.00 out)
  fs.writeFileSync(
    cfgPath,
    JSON.stringify({
      tokenPricing: {
        'gpt-oss 120b': { in: 1.0, cache: 0.1, out: 4.0 }
      }
    }),
    'utf8'
  );

  // External CLI live state
  const nowMs = Date.now();
  fs.writeFileSync(
    extCliPath,
    JSON.stringify({
      workers: [
        {
          sessionId: 'ext-1',
          engine: 'codex',
          model: 'gpt-5.3-codex',
          role: 'reviewer',
          mode: 'read-only',
          status: 'running',
          phase: 'responding',
          pid: process.pid,
          startedAt: nowMs - 15_000,
          updatedAt: nowMs - 2_000,
          toolCalls: 2,
          filesChanged: [],
          usage: { inputTokens: 5000, cacheReadTokens: 2000, outputTokens: 800, costUsd: 0.05 },
          lastActivity: 'Drafting review findings'
        }
      ]
    }),
    'utf8'
  );

  const nowSec = Math.floor(nowMs / 1000);
  const oldSec = nowSec - 12 * 86400; // >7d -> cold cache tier
  const parentId = '11111111-1111-4111-8111-111111111111';
  const btwId = '22222222-2222-4222-8222-222222222222';
  const coldId = '33333333-3333-4333-8333-333333333333';

  // conversation_summaries.db
  const sumDb = new DatabaseSync(path.join(convRoot, 'conversation_summaries.db'));
  sumDb.exec(`
    CREATE TABLE conversation_summaries (
      conversation_id TEXT PRIMARY KEY,
      title TEXT,
      workspace_uris TEXT,
      project_id TEXT,
      source TEXT,
      agent_name TEXT,
      parent_conversation_id TEXT,
      nesting_depth INTEGER,
      last_modified_time TEXT
    );
  `);
  sumDb
    .prepare(
      'INSERT INTO conversation_summaries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(
      parentId,
      'Build MCP Token Analytics',
      JSON.stringify(['file:///Users/test/Projects/antigravity-parchment-theme']),
      'proj-1',
      'CORTEX_TRAJECTORY_SOURCE_DESKTOP',
      '',
      '',
      0,
      new Date(nowMs).toISOString()
    );
  sumDb
    .prepare(
      'INSERT INTO conversation_summaries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(
      coldId,
      'Archive Cold Session',
      JSON.stringify(['file:///Users/test/Projects/antigravity-parchment-theme']),
      'proj-1',
      'CORTEX_TRAJECTORY_SOURCE_DESKTOP',
      '',
      '',
      0,
      new Date(oldSec * 1000).toISOString()
    );
  sumDb.close();

  // 1) Main hot conversation DB (2 calls: Claude Sonnet 4.6 + MEMORY.md tool step)
  const pDb = new DatabaseSync(path.join(convDir, `${parentId}.db`));
  initConvSchema(pDb);
  pDb.prepare('INSERT INTO trajectory_meta (trajectory_type) VALUES (?)').run(1);
  pDb
    .prepare('INSERT INTO trajectory_metadata_blob (data) VALUES (?)')
    .run(makeTrajMetaBlob({ workspaceUri: 'file:///Users/test/Projects/antigravity-parchment-theme' }));
  pDb
    .prepare('INSERT INTO steps VALUES (?, ?, ?, ?)')
    .run(0, 14, makeStepMeta(nowSec - 120), makeUserPromptPayload('Main prompt'));
  pDb.prepare('INSERT INTO steps VALUES (?, ?, ?, ?)').run(1, 15, makeStepMeta(nowSec - 110), null);
  pDb
    .prepare('INSERT INTO steps VALUES (?, ?, ?, ?)')
    .run(
      2,
      132,
      makeStepMeta(nowSec - 90, { name: 'write_file', argsJson: JSON.stringify({ Path: '/repo/MEMORY.md' }) }),
      null
    );
  pDb.prepare('INSERT INTO gen_metadata VALUES (?, ?)').run(
    0,
    makeGenBlob({
      slug: 'claude-sonnet-4-6',
      label: 'Claude Sonnet 4.6',
      inTok: 1000,
      outTok: 200,
      cacheRead: 5000,
      stepIndices: [1],
      kv: { cascade_id: parentId, request_id: 'req-p1' }
    })
  );
  pDb.prepare('INSERT INTO gen_metadata VALUES (?, ?)').run(
    1,
    makeGenBlob({
      slug: 'claude-sonnet-4-6',
      label: 'Claude Sonnet 4.6',
      inTok: 800,
      outTok: 100,
      cacheRead: 4000,
      stepIndices: [2],
      kv: { cascade_id: parentId, request_id: 'req-p2' }
    })
  );
  pDb.close();

  // 2) /btw fork snapshot DB (trajectory_type = 22)
  //    - cloned parent row with cascade_id = parentId (req-p1) -> dropped in DB parse
  //    - cloned row missing cascade_id but same request_id = req-p2 -> dropped by seenRequestIds
  //    - genuine new /btw call (cascade_id = btwId, req-btw1) -> counted once!
  const bDb = new DatabaseSync(path.join(convDir, `${btwId}.db`));
  initConvSchema(bDb);
  bDb.prepare('INSERT INTO trajectory_meta (trajectory_type) VALUES (?)').run(22);
  bDb.prepare('INSERT INTO parent_references VALUES (?, ?)').run(0, makeParentRefBlob(parentId, 2));
  bDb
    .prepare('INSERT INTO steps VALUES (?, ?, ?, ?)')
    .run(0, 14, makeStepMeta(nowSec - 120), makeUserPromptPayload('Main prompt'));
  bDb
    .prepare('INSERT INTO steps VALUES (?, ?, ?, ?)')
    .run(3, 14, makeStepMeta(nowSec - 40), makeUserPromptPayload('Quick btw check on cache tiers'));
  bDb.prepare('INSERT INTO steps VALUES (?, ?, ?, ?)').run(4, 15, makeStepMeta(nowSec - 35), null);
  bDb.prepare('INSERT INTO gen_metadata VALUES (?, ?)').run(
    0,
    makeGenBlob({
      slug: 'claude-sonnet-4-6',
      label: 'Claude Sonnet 4.6',
      inTok: 1000,
      outTok: 200,
      cacheRead: 5000,
      stepIndices: [1],
      kv: { cascade_id: parentId, request_id: 'req-p1' }
    })
  );
  bDb.prepare('INSERT INTO gen_metadata VALUES (?, ?)').run(
    1,
    makeGenBlob({
      slug: 'claude-sonnet-4-6',
      label: 'Claude Sonnet 4.6',
      inTok: 800,
      outTok: 100,
      cacheRead: 4000,
      stepIndices: [2],
      kv: { request_id: 'req-p2' }
    })
  );
  bDb.prepare('INSERT INTO gen_metadata VALUES (?, ?)').run(
    2,
    makeGenBlob({
      slug: 'claude-sonnet-4-6',
      label: 'Claude Sonnet 4.6',
      inTok: 300,
      outTok: 50,
      cacheRead: 6000,
      stepIndices: [4],
      kv: { cascade_id: btwId, request_id: 'req-btw1' }
    })
  );
  bDb.close();

  // 3) Cold DB (>7d mtime) using GPT-OSS 120B (tests Claude & GPT pool + custom tokenPricing + cold cache file)
  const coldDbPath = path.join(convDir, `${coldId}.db`);
  const cDb = new DatabaseSync(coldDbPath);
  initConvSchema(cDb);
  cDb.prepare('INSERT INTO trajectory_meta (trajectory_type) VALUES (?)').run(1);
  cDb
    .prepare('INSERT INTO steps VALUES (?, ?, ?, ?)')
    .run(0, 15, makeStepMeta(oldSec), null);
  cDb.prepare('INSERT INTO gen_metadata VALUES (?, ?)').run(
    0,
    makeGenBlob({
      slug: 'gpt-oss-120b-maas',
      label: 'GPT-OSS 120B',
      inTok: 500_000,
      outTok: 250_000,
      cacheRead: 1_000_000,
      stepIndices: [0],
      kv: { cascade_id: coldId, request_id: 'req-cold1' }
    })
  );
  cDb.close();
  const coldDate = new Date(oldSec * 1000);
  fs.utimesSync(coldDbPath, coldDate, coldDate);

  // Spawn standalone server from isolated directory (zero node_modules!)
  const client = spawnMcpServer(path.join(standaloneDir, 'server.mjs'), [
    `--data-dir=${dataDir}`,
    `--conversations-dir=${convDir}`,
    `--config-path=${cfgPath}`,
    `--ext-cli-state=${extCliPath}`
  ]);
  t.after(async () => {
    await client.close();
  });

  // 1. initialize
  const initRes = await client.request('initialize', {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'mcp-app-test', version: '1.0.0' }
  });
  assert.ok(initRes.capabilities?.resources, 'server must declare resources capability');
  assert.ok(initRes.capabilities?.tools, 'server must declare tools capability');
  client.notify('notifications/initialized', {});

  // 2. resources/list & resources/read
  const resList = await client.request('resources/list');
  assert.equal(resList.resources.length, 1);
  assert.equal(resList.resources[0].uri, 'ui://token-analytics/app.html');
  assert.equal(resList.resources[0].mimeType, 'text/html;profile=mcp-app');
  assert.equal(resList.resources[0]._meta?.ui?.prefersBorder, false);

  const resRead = await client.request('resources/read', { uri: 'ui://token-analytics/app.html' });
  assert.equal(resRead.contents.length, 1);
  assert.equal(resRead.contents[0].mimeType, 'text/html;profile=mcp-app');
  assert.ok(resRead.contents[0].text.includes('<!DOCTYPE html>'));
  assert.equal(resRead.contents[0]._meta?.ui?.prefersBorder, false);

  // 3. tools/list contract
  const toolsRes = await client.request('tools/list');
  const byName = new Map(toolsRes.tools.map((tool) => [tool.name, tool]));
  assert.deepEqual([...byName.keys()].sort(), [
    'cli_status',
    'open_usage',
    'query_usage'
  ]);
  for (const tool of toolsRes.tools) {
    const qualified = `mcp_antigravity-parchment-theme_ta_${tool.name}`;
    assert.match(
      qualified,
      /^[a-zA-Z0-9_-]{1,64}$/,
      `Qualified MCP tool name "${qualified}" (${qualified.length} chars) must stay <= 64 chars`
    );
  }

  const openTool = byName.get('open_usage');
  assert.equal(openTool._meta?.ui?.resourceUri, 'ui://token-analytics/app.html');
  const entrypoints = openTool._meta?.['com.google.antigravity/ui']?.entrypoints || [];
  assert.deepEqual(entrypoints, [
    { type: 'global', title: 'Token Analytics' },
    { type: 'aux_pane', title: 'Token Analytics' }
  ]);
  assert.ok(!openTool.inputSchema.required || openTool.inputSchema.required.length === 0);

  assert.deepEqual(byName.get('query_usage')._meta?.ui?.visibility, ['app']);
  assert.deepEqual(byName.get('cli_status')._meta?.ui?.visibility, ['app']);

  // 4. tools/call open_usage with empty {} (entrypoint launch contract)
  const openRes = await client.request('tools/call', {
    name: 'open_usage',
    arguments: {}
  });
  assert.ok(!openRes.isError);
  assert.match(openRes.content[0].text, /Token Analytics \(30d\):/);
  const openPayloadBytes = Buffer.byteLength(JSON.stringify(openRes), 'utf8');
  assert.ok(openPayloadBytes < 64 * 1024, `open_usage result (${openPayloadBytes}B) must stay compact << 1 MiB`);
  assert.equal(openRes.structuredContent.stats.totalCalls, 4, 'must count 2 parent + 1 /btw + 1 cold = 4 unique calls');
  assert.equal(openRes.structuredContent.hasCustomPricing, true);

  // Verify Cold (>7d) and Hot (<=7d) disk cache files were persisted under --data-dir
  const hotCachePath = path.join(dataDir, 'token-analytics-hot.json');
  const coldCachePath = path.join(dataDir, 'token-analytics-cold.json');
  assert.ok(fs.existsSync(hotCachePath), 'hot disk cache must be written under --data-dir');
  assert.ok(fs.existsSync(coldCachePath), 'cold disk cache must be written under --data-dir');
  const hotObj = JSON.parse(fs.readFileSync(hotCachePath, 'utf8'));
  const coldObj = JSON.parse(fs.readFileSync(coldCachePath, 'utf8'));
  assert.equal(Object.keys(hotObj.entries).length, 2, 'hot tier holds parent + /btw DBs');
  assert.equal(Object.keys(coldObj.entries).length, 1, 'cold tier holds >7d DB');

  // 5. tools/call query_usage (warm cache hit!)
  const queryWarm = await client.request('tools/call', {
    name: 'query_usage',
    arguments: { days: 365, force: false }
  });
  assert.ok(!queryWarm.isError);
  const full = queryWarm.structuredContent;
  assert.equal(full.schemaRev, 8);
  assert.equal(full.stats.dbCount, 3);
  assert.equal(full.stats.totalCalls, 4);
  assert.equal(full.stats.cacheHits, 3, 'second call should hit warm cache for all 3 DBs');
  assert.equal(full.stats.cacheMisses, 0);

  // Verify /btw dedup, parent collapse, and post-fork prompt snippet
  const btwConv = full.conversations[btwId];
  assert.ok(btwConv, '/btw conversation must exist');
  assert.equal(btwConv.isSideQuestion, true);
  assert.equal(btwConv.isSubagent, false);
  assert.equal(btwConv.rootId, parentId, '/btw must fold under parent conversation');
  assert.equal(btwConv.title, 'Quick btw check on cache tiers');

  const btwFacts = full.facts.filter((f) => f.cid === btwId);
  assert.equal(btwFacts.length, 1);
  assert.equal(btwFacts[0].calls, 1, 'cloned parent calls inside /btw DB must be deduplicated');
  assert.equal(btwFacts[0].inTok, 300);
  assert.equal(btwFacts[0].outTok, 50);

  // Verify memory attribution on parent's MEMORY.md tool step
  const parentMemoryFact = full.facts.find((f) => f.cid === parentId && f.scenario === 'memory');
  assert.ok(parentMemoryFact, 'MEMORY.md tool step must be attributed to memory scenario');
  assert.equal(parentMemoryFact.calls, 1);

  // Verify Claude & GPT pool + custom tokenPricing override on GPT-OSS 120B
  // 0.5M * $1 + 1.0M * $0.1 + 0.25M * $4 = $0.5 + $0.1 + $1.0 = $1.60
  const coldFact = full.facts.find((f) => f.cid === coldId);
  assert.ok(coldFact);
  assert.equal(coldFact.pool, 'Claude', 'GPT-OSS 120B must classify into Claude & GPT pool');
  assert.ok(Math.abs(coldFact.costUsd - 1.6) < 1e-6, `expected $1.60 custom API cost, got ${coldFact.costUsd}`);

  // 6. tools/call query_usage with force: 'hard' bypasses cache
  const queryHard = await client.request('tools/call', {
    name: 'query_usage',
    arguments: { days: 365, force: 'hard' }
  });
  assert.equal(queryHard.structuredContent.stats.cacheHits, 0);
  assert.equal(queryHard.structuredContent.stats.cacheMisses, 3);
  assert.equal(queryHard.structuredContent.stats.totalCalls, 4);

  // 7. tools/call cli_status
  const extRes = await client.request('tools/call', {
    name: 'cli_status',
    arguments: {}
  });
  assert.ok(!extRes.isError);
  assert.equal(extRes.structuredContent.activeCount, 1);
  assert.equal(extRes.structuredContent.workers[0].sessionId, 'ext-1');
  assert.equal(extRes.structuredContent.workers[0].engine, 'codex');
});

test('server.mjs supports --html=<path> override for fast UI iteration', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-mcp-html-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
  const customHtmlPath = path.join(tmpDir, 'custom.html');
  const sentinelHtml = '<!DOCTYPE html><html><body>custom-mcp-app-sentinel</body></html>';
  fs.writeFileSync(customHtmlPath, sentinelHtml, 'utf8');

  const client = spawnMcpServer(SERVER_PATH, [
    `--data-dir=${path.join(tmpDir, 'data')}`,
    `--conversations-dir=${path.join(tmpDir, 'empty-convs')}`,
    `--html=${customHtmlPath}`
  ]);
  t.after(async () => {
    await client.close();
  });

  await client.request('initialize', {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'html-override-test', version: '1.0.0' }
  });
  client.notify('notifications/initialized', {});

  const resRead = await client.request('resources/read', { uri: 'ui://token-analytics/app.html' });
  assert.equal(resRead.contents[0].text, sentinelHtml);
});

test('stdio MCP server supports step_type=23 compaction billing, dual-store All/App/CLI scope, and multi-date union selection', async (t) => {
  const { DatabaseSync } = await import('node:sqlite');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-mcp-dual-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const appConvDir = path.join(tmpDir, 'app-convs');
  const cliConvDir = path.join(tmpDir, 'cli-convs');
  const dataDir = path.join(tmpDir, 'data');
  fs.mkdirSync(appConvDir, { recursive: true });
  fs.mkdirSync(cliConvDir, { recursive: true });

  const day1Sec = Math.floor(new Date('2026-12-06T12:00:00').getTime() / 1000);
  const day2Sec = Math.floor(new Date('2026-12-07T12:00:00').getTime() / 1000);
  const day3Sec = Math.floor(new Date('2026-12-08T12:00:00').getTime() / 1000);

  const mkCompMeta = (tsSec, { enumId = 1532, inTok = 500, outTok = 200, cacheRead = 1000, reqId = 'comp-1' } = {}) => {
    const cu = Buffer.concat([
      pbVarint(1, enumId),
      pbVarint(2, inTok),
      pbVarint(3, outTok),
      pbVarint(5, cacheRead),
      pbVarint(6, 1),
      pbBytes(7, reqId)
    ]);
    return Buffer.concat([pbBytes(1, pbVarint(1, tsSec)), pbBytes(9, cu)]);
  };

  const appCid = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  let db = new DatabaseSync(path.join(appConvDir, `${appCid}.db`));
  initConvSchema(db);
  db.prepare('INSERT INTO steps VALUES (0, 15, ?, NULL)').run(makeStepMeta(day1Sec));
  db.prepare('INSERT INTO steps VALUES (1, 23, ?, NULL)').run(mkCompMeta(day2Sec));
  db.prepare('INSERT INTO gen_metadata VALUES (0, ?)').run(
    Buffer.concat([
      pbBytes(
        1,
        Buffer.concat([
          pbBytes(4, Buffer.concat([pbVarint(1, 1532), pbVarint(2, 100), pbVarint(3, 50), pbVarint(5, 200), pbVarint(6, 1)])),
          pbBytes(19, ''),
          pbBytes(20, Buffer.concat([pbBytes(1, 'cascade_id'), pbBytes(2, appCid)])),
          pbBytes(20, Buffer.concat([pbBytes(1, 'request_id'), pbBytes(2, 'app-1')]))
        ])
      )
    ])
  );
  db.close();

  const cliCid = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  db = new DatabaseSync(path.join(cliConvDir, `${cliCid}.db`));
  initConvSchema(db);
  db.prepare('INSERT INTO steps VALUES (0, 15, ?, NULL)').run(makeStepMeta(day3Sec));
  db.prepare('INSERT INTO gen_metadata VALUES (0, ?)').run(
    Buffer.concat([
      pbBytes(
        1,
        Buffer.concat([
          pbBytes(4, Buffer.concat([pbVarint(1, 1405), pbVarint(2, 300), pbVarint(3, 100), pbVarint(5, 0), pbVarint(6, 1)])),
          pbBytes(19, ''),
          pbBytes(20, Buffer.concat([pbBytes(1, 'cascade_id'), pbBytes(2, cliCid)])),
          pbBytes(20, Buffer.concat([pbBytes(1, 'request_id'), pbBytes(2, 'cli-1')]))
        ])
      )
    ])
  );
  db.close();

  const client = spawnMcpServer(SERVER_PATH, [
    `--data-dir=${dataDir}`,
    `--conversations-dir=${appConvDir}`,
    `--cli-conversations-dir=${cliConvDir}`
  ]);
  t.after(async () => {
    await client.close();
  });

  await client.request('initialize', {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'dual-store-test', version: '1.0.0' }
  });
  client.notify('notifications/initialized', {});

  const qAll = await client.request('tools/call', {
    name: 'query_usage',
    arguments: { days: 365, force: true }
  });
  assert.ok(!qAll.isError);
  const allData = qAll.structuredContent;
  assert.equal(allData.schemaRev, 8);
  assert.deepEqual(allData.stats.storeCounts, { all: 2, app: 1, cli: 1 });
  assert.equal(allData.stats.hasCliStore, true);
  assert.equal(allData.stats.totalCalls, 3);
  const compFact = allData.facts.find((f) => f.scenario === 'memory' && f.date === '2026-12-07');
  assert.ok(compFact, 'compaction step_type=23 must be billed under memory');
  assert.equal(compFact.model, 'Gemini 4 Neon (High)');

  const qCli = await client.request('tools/call', {
    name: 'query_usage',
    arguments: { days: 365, scope: 'cli' }
  });
  assert.equal(qCli.structuredContent.scope, 'cli');
  assert.equal(qCli.structuredContent.stats.totalCalls, 1);
  assert.deepEqual(Object.keys(qCli.structuredContent.conversations), [cliCid]);

  const openDates = await client.request('tools/call', {
    name: 'open_usage',
    arguments: { days: 365, scope: 'all', dates: ['2026-12-08', '2026-12-06'] }
  });
  assert.ok(!openDates.isError);
  assert.deepEqual(openDates.structuredContent.selectedDates, ['2026-12-06', '2026-12-08']);
  assert.equal(openDates.structuredContent.stats.totalCalls, 2);
});

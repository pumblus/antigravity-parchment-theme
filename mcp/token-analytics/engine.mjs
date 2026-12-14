/**
 * Token Analytics & External CLI Read-Only Engine (Pure Node >= 22.13, zero npm deps).
 *
 * Extracted from antigravity-parchment-theme baseline (7d0773c:core/daemon.mjs + runtime.js):
 * - Protobuf wire parser (parseProtoAll / parseProto)
 * - SQLite trajectory scanner with incremental anchor cache & Cold (>7d) / Hot (<=7d) disk tiers
 * - /btw fork snapshot (trajectory_type === 22) dedup & parent collapse + step_type=23 compaction billing (TA_CACHE_SCHEMA_REV = 8)
 * - Dual-store scanning (App + ~/.gemini/antigravity-cli/conversations) with scope & multi-date filtering
 * - Model label normalization, memory attribution, and Claude & GPT pool classification
 * - Offline reference API cost estimation with read-only user/config.json tokenPricing override
 * - Read-only model-dispatch external CLI worker status probe (PID liveness + 10-min heartbeat)
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { performance } from 'node:perf_hooks';

export const ENGINE_VERSION = '6.3.16-eric.2';
export const TA_CACHE_SCHEMA_REV = 8;
export const TA_HOT_WINDOW_MS = 7 * 86400 * 1000;
export const EXT_CLI_RECENT_WINDOW_MS = 5 * 60 * 1000;
export const EXT_CLI_STALE_RUNNING_MS = 10 * 60 * 1000;

export const TA_MEM_FILE_RE =
  /(?:^|[\\/])MEMORY\.md$|[\\/]\.gemini[\\/]antigravity(?:-insiders|-cli)?[\\/]knowledge[\\/]|[\\/]memories[\\/]/i;

export const TA_SLUG_LABELS = Object.freeze({
  'gemini-pro-orchestrator': 'Orchestrator (Carbon)',
  'gemini-pro-orchestrator-neon': 'Orchestrator (Neon)',
  'gemini-pro-orchestrator-g1-pro': 'Orchestrator (Argon)',
  'gemini-pro-orchestrator-argon': 'Orchestrator (Argon)',
  'gemini-pro-orchestrator-carbon': 'Orchestrator (Carbon)',
  'gemini-flash-worker-agy': 'Gemini 4 Hydrogen (Orchestrator)',
  'gemini-4-hydrogen': 'Gemini 4 Hydrogen',
  'gemini-4-hydrogen-low': 'Gemini 4 Hydrogen (Low)',
  'gemini-4-hydrogen-medium': 'Gemini 4 Hydrogen (Medium)',
  'gemini-4-hydrogen-high': 'Gemini 4 Hydrogen (High)',
  'gemini-4-hydrogen-xhigh': 'Gemini 4 Hydrogen (Extra High)',
  'gemini-4-hydrogen-sonar': 'Gemini 4 Hydrogen (Sonar)',
  'gemini-4-hydrogen-tiered-high': 'Gemini 4 Hydrogen (High)',
  'gemini-4-hydrogen-tiered-xhigh': 'Gemini 4 Hydrogen (Extra High)',
  'gemini-4-argon': 'Gemini 4 Argon',
  'gemini-4-argon-b': 'Gemini 4 Argon (High)',
  'gemini-4-argon-low': 'Gemini 4 Argon (Low)',
  'gemini-4-argon-medium': 'Gemini 4 Argon (Medium)',
  'gemini-4-argon-high': 'Gemini 4 Argon (High)',
  'gemini-4-argon-trial': 'Gemini 4 Argon',
  'gemini-4-carbon': 'Gemini 4 Carbon',
  'gemini-4-carbon-low': 'Gemini 4 Carbon (Low)',
  'gemini-4-carbon-medium': 'Gemini 4 Carbon (Medium)',
  'gemini-4-carbon-high': 'Gemini 4 Carbon (High)',
  'gemini-4-neon': 'Gemini 4 Neon',
  'gemini-4-neon-low': 'Gemini 4 Neon (Low)',
  'gemini-4-neon-medium': 'Gemini 4 Neon (Medium)',
  'gemini-4-neon-high': 'Gemini 4 Neon (High)',
  'gemini-4-neon-xhigh': 'Gemini 4 Neon (XHigh)',
  'gemini-3.8-flash': 'Gemini 3.8 Flash',
  'gemini-3.8-flash-n': 'Gemini 3.8 Flash',
  'gemini-3.8-flash-low': 'Gemini 3.8 Flash (Low)',
  'gemini-3.8-flash-medium': 'Gemini 3.8 Flash (Medium)',
  'gemini-3.8-flash-high': 'Gemini 3.8 Flash (High)',
  'gemini-3.8-flash-tiered': 'Gemini 3.8 Flash',
  'gemini-3.7-flash': 'Gemini 3.7 Flash',
  'gemini-3.5-flash': 'Gemini 3.5 Flash',
  'gemini-3.5-flash-lite': 'Gemini 3.5 Flash Lite',
  'gemini-3-pro': 'Gemini 3 Pro',
  'gemini-2.5-pro': 'Gemini 2.5 Pro',
  'claude-sonnet-4-6': 'Claude Sonnet 4.6',
  'claude-sonnet-5-5': 'Claude Sonnet 5.5',
  'claude-sonnet-5-5-low': 'Claude Sonnet 5.5 (Low)',
  'claude-sonnet-5-5-medium': 'Claude Sonnet 5.5 (Medium)',
  'claude-sonnet-5-5-high': 'Claude Sonnet 5.5 (High)',
  'claude-opus-4-6': 'Claude Opus 4.6',
  'claude-opus-4-6-thinking': 'Claude Opus 4.6 (Thinking)',
  'claude-opus-5-5': 'Claude Opus 5.5',
  'claude-opus-5-5-low': 'Claude Opus 5.5 (Low)',
  'claude-opus-5-5-medium': 'Claude Opus 5.5 (Medium)',
  'claude-opus-5-5-high': 'Claude Opus 5.5 (High)',
  'claude-opus-5-5-max': 'Claude Opus 5.5 (Max)',
  'gpt-oss-120b-medium': 'GPT-OSS 120B (Medium)',
  'gpt-oss-120b-maas': 'GPT-OSS 120B',
  'gpt-oss-20b-maas': 'GPT-OSS 20B'
});

export const TA_ENUM_ID_INFO = Object.freeze({
  342: { slug: 'gpt-oss-120b-medium', label: 'GPT-OSS 120B (Medium)' },
  1198: { slug: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite' },
  1319: { slug: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (Medium)' },
  1322: { slug: 'gemini-3.8-flash-tiered', label: 'Gemini 3.8 Flash' },
  1401: { slug: 'claude-opus-5-5-medium', label: 'Claude Opus 5.5 (Medium)' },
  1402: { slug: 'claude-opus-5-5-high', label: 'Claude Opus 5.5 (High)' },
  1404: { slug: 'claude-sonnet-5-5-medium', label: 'Claude Sonnet 5.5 (Medium)' },
  1405: { slug: 'claude-sonnet-5-5-high', label: 'Claude Sonnet 5.5 (High)' },
  1417: { slug: 'gemini-4-argon', label: 'Gemini 4 Argon (High)' },
  1418: { slug: 'gemini-4-argon', label: 'Gemini 4 Argon (Medium)' },
  1419: { slug: 'gemini-4-argon', label: 'Gemini 4 Argon (Low)' },
  1437: { slug: 'gemini-4-carbon', label: 'Gemini 4 Carbon (Medium)' },
  1438: { slug: 'gemini-4-carbon', label: 'Gemini 4 Carbon (Low)' },
  1525: { slug: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (High)' },
  1526: { slug: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Medium)' },
  1528: { slug: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Extra High)' },
  1530: { slug: 'gemini-4-hydrogen-tiered-high', label: 'Gemini 4 Hydrogen (High)' },
  1531: { slug: 'gemini-4-hydrogen-tiered-xhigh', label: 'Gemini 4 Hydrogen (Extra High)' },
  1532: { slug: 'gemini-4-neon', label: 'Gemini 4 Neon (High)' },
  1533: { slug: 'gemini-4-neon', label: 'Gemini 4 Neon (Medium)' },
  1535: { slug: 'gemini-4-neon', label: 'Gemini 4 Neon (XHigh)' },
  1667: { slug: 'gemini-pro-orchestrator', label: 'Orchestrator (Carbon)' },
  1669: { slug: 'gemini-flash-worker-agy', label: 'Gemini 4 Hydrogen (Orchestrator)' }
});

export const TA_CACHE_SALT = crypto
  .createHash('sha1')
  .update(
    JSON.stringify({
      v: ENGINE_VERSION,
      rev: TA_CACHE_SCHEMA_REV,
      slugs: TA_SLUG_LABELS,
      enums: TA_ENUM_ID_INFO,
      memRe: TA_MEM_FILE_RE.source
    })
  )
  .digest('hex')
  .slice(0, 16);

const textDecoder = new TextDecoder('utf-8', { fatal: false });
const yieldEventLoop = () => new Promise((resolve) => setImmediate(resolve));

let cachedSqliteDatabaseSync = null;
let sqliteLoadAttempted = false;

async function ensureSqliteDatabaseSync() {
  if (sqliteLoadAttempted) return cachedSqliteDatabaseSync;
  sqliteLoadAttempted = true;
  try {
    const mod = await import('node:sqlite');
    cachedSqliteDatabaseSync = mod?.DatabaseSync || null;
  } catch {
    cachedSqliteDatabaseSync = null;
  }
  return cachedSqliteDatabaseSync;
}

// ============================================================================
// File & Path Helpers
// ============================================================================

export function readJsonSafe(filePath, fallback = null) {
  try {
    if (!filePath || !fs.existsSync(filePath)) return fallback;
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function getFileMtimeSig(filePath) {
  try {
    const st = fs.statSync(filePath, { throwIfNoEntry: false });
    return st ? `${st.mtimeMs}:${st.size}` : '0:0';
  } catch {
    return '0:0';
  }
}

export function getDbStatByPath(dbPath) {
  try {
    const st = fs.statSync(dbPath, { throwIfNoEntry: false });
    if (!st) return null;
    const wst = fs.statSync(`${dbPath}-wal`, { throwIfNoEntry: false });
    const walSig = wst ? `${wst.mtimeMs}:${wst.size}` : '0:0';
    return {
      dbPath,
      mtimeMs: Math.max(st.mtimeMs || 0, wst ? wst.mtimeMs || 0 : 0),
      sig: `${st.mtimeMs}:${st.size}|${walSig}`
    };
  } catch {
    return null;
  }
}

export function resolveDefaultDataDir() {
  return path.join(os.homedir(), '.gemini', 'antigravity', 'plugin_data', 'antigravity-parchment-theme', 'token-analytics');
}

export function resolveDefaultUserConfigPath() {
  return path.join(os.homedir(), '.gemini', 'antigravity', 'theme-patch', 'user', 'config.json');
}

export function resolveConversationsDir({ conversationsDir = '', channel = 'stable' } = {}) {
  if (conversationsDir && String(conversationsDir).trim()) {
    return path.resolve(String(conversationsDir).trim());
  }
  const subDir = channel === 'insiders' ? '.gemini/antigravity-insiders' : '.gemini/antigravity';
  return path.join(os.homedir(), subDir, 'conversations');
}

export function resolveCliConversationsDir({
  cliConversationsDir = '',
  configPath = resolveDefaultUserConfigPath(),
  conversationsDir = ''
} = {}) {
  if (cliConversationsDir && String(cliConversationsDir).trim()) {
    return path.resolve(String(cliConversationsDir).trim());
  }
  const cfg = readJsonSafe(configPath, null);
  const cfgDir = typeof cfg?.cliConversationsDir === 'string' ? cfg.cliConversationsDir.trim() : '';
  if (cfgDir) {
    const expanded = cfgDir.startsWith('~/') ? path.join(os.homedir(), cfgDir.slice(2)) : cfgDir;
    return path.resolve(expanded);
  }
  // When caller passes an explicit custom conversationsDir (e.g. unit test fixture) without explicit CLI dir, do not pull host CLI DBs.
  if (conversationsDir && String(conversationsDir).trim()) {
    return '';
  }
  return path.join(os.homedir(), '.gemini', 'antigravity-cli', 'conversations');
}

export function taNormalizeScope(rawScope) {
  const s = String(rawScope || '').trim().toLowerCase();
  if (s === 'app' || s === 'cli') return s;
  return 'all';
}

export function taNormalizeDatesFilter(rawDates) {
  const seen = new Set();
  const push = (val) => {
    if (!val) return;
    if (Array.isArray(val) || val instanceof Set) {
      for (const item of val) push(item);
      return;
    }
    for (const part of String(val).split(',')) {
      const s = part.trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) seen.add(s);
    }
  };
  push(rawDates);
  return [...seen].sort();
}

// ============================================================================
// Protobuf Wire Parser
// ============================================================================

export function parseProtoAll(buf, tolerant = false) {
  const fields = [];
  if (!buf || typeof buf.length !== 'number' || buf.length === 0) return fields;
  let i = 0;
  const n = buf.length;
  while (i < n) {
    let tag = 0;
    let shift = 0;
    while (i < n) {
      const b = buf[i++];
      tag |= (b & 0x7f) << shift;
      if (!(b & 0x80)) break;
      shift += 7;
      if (shift > 35) return fields;
    }
    const fn = tag >>> 3;
    const wt = tag & 7;
    if (fn <= 0 || fn > 10000) break;
    if (wt === 0) {
      let val = 0;
      let m = 1;
      while (i < n) {
        const b = buf[i++];
        val += (b & 0x7f) * m;
        if (!(b & 0x80)) break;
        m *= 128;
        if (m > 2 ** 64) return fields;
      }
      fields.push({ f: fn, w: 0, v: val });
    } else if (wt === 2) {
      let len = 0;
      let s = 0;
      while (i < n) {
        const b = buf[i++];
        len |= (b & 0x7f) << s;
        if (!(b & 0x80)) break;
        s += 7;
        if (s > 35) return fields;
      }
      if (len < 0 || i + len > n) {
        if (tolerant && i < n) {
          fields.push({ f: fn, w: 2, buf: buf.subarray(i), partial: true });
        }
        break;
      }
      fields.push({ f: fn, w: 2, buf: buf.subarray(i, i + len) });
      i += len;
    } else if (wt === 1) {
      if (i + 8 > n) break;
      fields.push({ f: fn, w: 1, buf: buf.subarray(i, i + 8) });
      i += 8;
    } else if (wt === 5) {
      if (i + 4 > n) break;
      fields.push({ f: fn, w: 5, buf: buf.subarray(i, i + 4) });
      i += 4;
    } else {
      break;
    }
  }
  return fields;
}

export function parseProto(buf) {
  const out = new Map();
  for (const fld of parseProtoAll(buf, false)) {
    out.set(fld.f, fld.w === 0 ? fld.v : fld.buf);
  }
  return out;
}

function taParsePackedVarints(buf) {
  const out = [];
  if (!buf || typeof buf.length !== 'number') return out;
  let i = 0;
  while (i < buf.length) {
    let v = 0;
    let s = 0;
    while (i < buf.length) {
      const b = buf[i++];
      v |= (b & 0x7f) << s;
      if (!(b & 0x80)) break;
      s += 7;
      if (s > 35) return out;
    }
    out.push(v);
  }
  return out;
}

const taGetField = (fields, num) => fields.find((x) => x.f === num);
const taGetAllFields = (fields, num) => fields.filter((x) => x.f === num);
const taFieldToStr = (f) => (f?.buf ? textDecoder.decode(f.buf) : '');

// ============================================================================
// Offline Reference API Cost Estimation + Optional user/config.json Override
// ============================================================================

export function taParseUserPricingEntries(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
  const out = [];
  for (const [k, v] of Object.entries(raw)) {
    const keyNorm = String(k || '').trim().toLowerCase();
    if (!keyNorm || !v) continue;
    const inR = Number(Array.isArray(v) ? v[0] : v.in ?? v.input);
    const cacheR = Number(Array.isArray(v) ? v[1] : v.cache ?? v.cacheRead);
    const outR = Number(Array.isArray(v) ? v[2] : v.out ?? v.output);
    if (Number.isFinite(inR) && Number.isFinite(outR)) {
      out.push({
        keyNorm,
        rate: {
          in: Math.max(0, inR),
          cache: Number.isFinite(cacheR) ? Math.max(0, cacheR) : Math.max(0, inR * 0.1),
          out: Math.max(0, outR),
          approx: Boolean(v.approx),
          custom: true
        }
      });
    }
  }
  return out;
}

export function taResolveModelPricing(modelName, poolName, userPricingEntries = []) {
  const mRaw = String(modelName || '').trim();
  const pRaw = String(poolName || '').trim();
  const s = mRaw.toLowerCase();

  if (Array.isArray(userPricingEntries) && userPricingEntries.length > 0) {
    for (const entry of userPricingEntries) {
      if (s === entry.keyNorm || s.includes(entry.keyNorm)) {
        return entry.rate;
      }
    }
  }

  if (s.includes('opus 5') || s.includes('opus-5')) {
    return { in: 4.0, cache: 0.2, out: 20.0, approx: false };
  }
  if (s.includes('opus')) {
    return { in: 5.0, cache: 0.5, out: 25.0, approx: false };
  }
  if (s.includes('sonnet 5') || s.includes('sonnet-5')) {
    return { in: 2.0, cache: 0.1, out: 10.0, approx: false };
  }
  if (s.includes('sonnet')) {
    return { in: 3.0, cache: 0.3, out: 15.0, approx: false };
  }
  if (s.includes('haiku 5') || s.includes('haiku-5')) {
    return { in: 0.1, cache: 0.01, out: 0.5, approx: false };
  }
  if (s.includes('haiku')) {
    return { in: 1.0, cache: 0.1, out: 5.0, approx: false };
  }
  if (s.includes('gpt-oss 120b') || s.includes('gpt-oss-120b')) {
    return { in: 0.15, cache: 0.04, out: 0.6, approx: false };
  }
  if (s.includes('gpt-oss 20b') || s.includes('gpt-oss-20b') || s.includes('gpt-oss')) {
    return { in: 0.075, cache: 0.02, out: 0.3, approx: false };
  }
  // Gemini 4 published standard rates (USD per 1M tokens, effective 2026-12-01).
  const orchestrated = s.includes('orchestrator');
  if (s.includes('hydrogen')) {
    return { in: 1.5, cache: 0.075, out: 7.5, approx: orchestrated };
  }
  if (s.includes('carbon') || s.includes('argon')) {
    return { in: 4.0, cache: 0.2, out: 20.0, approx: orchestrated };
  }
  if (s.includes('neon')) {
    return { in: 3.0, cache: 0.15, out: 15.0, approx: orchestrated };
  }
  if (s.includes('3.8 flash') || s.includes('3.8-flash')) {
    return { in: 0.75, cache: 0.075, out: 3.75, approx: false };
  }
  if (s.includes('3.7 flash') || s.includes('3.7-flash') || s.includes('3.6 flash')) {
    return { in: 0.75, cache: 0.075, out: 3.75, approx: true };
  }
  if (s.includes('flash lite') || s.includes('flash-lite')) {
    return { in: 0.3, cache: 0.03, out: 2.5, approx: false };
  }
  if (s.includes('flash')) {
    return { in: 0.3, cache: 0.03, out: 2.5, approx: false };
  }
  if (s.includes('2.5 pro') || s.includes('2.5-pro')) {
    return { in: 1.25, cache: 0.125, out: 10.0, approx: false };
  }
  if (s.includes('3 pro') || s.includes('3.1 pro') || s.includes('3-pro') || s.includes('3.1-pro')) {
    return { in: 2.0, cache: 0.2, out: 12.0, approx: false };
  }
  if (orchestrated || s.includes('gemini 4') || s.includes('gemini-4')) {
    return { in: 2.0, cache: 0.2, out: 12.0, approx: true };
  }
  if (pRaw === 'Claude') {
    return { in: 2.0, cache: 0.1, out: 10.0, approx: true };
  }
  return { in: 2.0, cache: 0.2, out: 12.0, approx: true };
}

export function taEstimateFactCost(fact, userPricingEntries = []) {
  const rate = taResolveModelPricing(fact?.model, fact?.pool, userPricingEntries);
  const inCostUsd = ((fact?.inTok || 0) / 1e6) * rate.in;
  const cacheCostUsd = ((fact?.cacheRead || 0) / 1e6) * rate.cache;
  const outCostUsd = ((fact?.outTok || 0) / 1e6) * rate.out;
  return {
    inCostUsd,
    cacheCostUsd,
    outCostUsd,
    costUsd: inCostUsd + cacheCostUsd + outCostUsd,
    approx: Boolean(rate.approx),
    custom: Boolean(rate.custom)
  };
}

export function taFormatUsd(usd, { mode = 'cell' } = {}) {
  if (typeof usd !== 'number' || !Number.isFinite(usd) || usd <= 0) {
    return mode === 'cell' ? '$0' : '$0.00';
  }
  if (usd < 0.01) return '<$0.01';
  if (mode === 'exact') {
    return `$${usd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (mode === 'pill') {
    if (usd >= 10000) return `$${(usd / 1000).toFixed(1)}k`;
    if (usd >= 1000) return `$${Math.round(usd).toLocaleString('en-US')}`;
    if (usd >= 100) return `$${Math.round(usd)}`;
    if (usd >= 10) return `$${usd.toFixed(1)}`;
    return `$${usd.toFixed(2)}`;
  }
  if (usd >= 1000) return `$${(usd / 1000).toFixed(usd >= 10000 ? 1 : 2).replace(/\.0+$/, '')}k`;
  if (usd >= 100) return `$${Math.round(usd)}`;
  if (usd >= 10) return `$${usd.toFixed(1)}`;
  return `$${usd.toFixed(2)}`;
}

export function readOptionalTokenPricingOverride(configPath = resolveDefaultUserConfigPath()) {
  const cfg = readJsonSafe(configPath, null);
  const raw =
    cfg && cfg.tokenPricing && typeof cfg.tokenPricing === 'object' && !Array.isArray(cfg.tokenPricing)
      ? cfg.tokenPricing
      : null;
  return raw;
}

// ============================================================================
// Trajectory & Metadata Attribution Helpers
// ============================================================================

function taInspectToolArgsForMemory(toolName, argsBuf) {
  if (/^memory_/i.test(toolName)) return true;
  if (!argsBuf || argsBuf.length === 0) return false;
  const headSample = textDecoder.decode(argsBuf.length > 4096 ? argsBuf.subarray(0, 4096) : argsBuf);
  if (!/memory|memories|knowledge/i.test(headSample)) return false;
  try {
    const obj = JSON.parse(textDecoder.decode(argsBuf));
    const pathVal = String(
      obj?.Path || obj?.TargetFile || obj?.File || obj?.path || obj?.file_path || obj?.uri || ''
    ).trim();
    return Boolean(pathVal && TA_MEM_FILE_RE.test(pathVal));
  } catch {
    return false;
  }
}

function taInspectStepMetadata(metaBuf, isToolStep, isCompactionStep = false) {
  let ts = 0;
  let isExitPlan = false;
  let hasMemoryPath = false;
  let compUsageBuf = null;
  if (!metaBuf || !metaBuf.length) return { ts, isExitPlan, hasMemoryPath, compUsageBuf };
  let toolChecked = !isToolStep;
  for (const fld of parseProtoAll(metaBuf, true)) {
    if (ts === 0 && fld.w === 2 && fld.buf.length >= 2 && fld.buf.length <= 24) {
      const sec = taGetField(parseProtoAll(fld.buf), 1)?.v;
      if (sec && sec > 1700000000 && sec < 1950000000) ts = sec;
    } else if (!toolChecked && fld.f === 4 && fld.w === 2 && fld.buf.length >= 8) {
      toolChecked = true;
      let tName = '';
      let tArgsBuf = null;
      for (const tcFld of parseProtoAll(fld.buf, true)) {
        if (tcFld.f === 2 && tcFld.w === 2 && !tcFld.partial) {
          tName = textDecoder.decode(tcFld.buf);
        } else if (tcFld.f === 3 && tcFld.w === 2) {
          tArgsBuf = tcFld.buf;
        }
      }
      if (tName === 'exit_plan_mode') isExitPlan = true;
      hasMemoryPath = taInspectToolArgsForMemory(tName, tArgsBuf);
    } else if (isCompactionStep && !compUsageBuf && fld.f === 9 && fld.w === 2 && !fld.partial && fld.buf.length >= 4) {
      compUsageBuf = fld.buf;
    }
    if (ts > 0 && toolChecked && (!isCompactionStep || compUsageBuf !== null)) break;
  }
  return { ts, isExitPlan, hasMemoryPath, compUsageBuf };
}

function taResolveStepLookup(stepTs, fallbackSec) {
  const sorted = [...stepTs.keys()].sort((a, b) => a - b);
  return (stepIdx) => {
    if (stepTs.has(stepIdx)) return stepTs.get(stepIdx);
    let lo = 0;
    let hi = sorted.length - 1;
    let best = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      if (sorted[mid] <= stepIdx) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    if (best >= 0) return stepTs.get(sorted[best]);
    return sorted.length > 0 ? stepTs.get(sorted[0]) : fallbackSec;
  };
}

function taExtractUserStepPlanConfig(payloadBuf) {
  if (!payloadBuf || !payloadBuf.length) return null;
  const u19 = taGetField(parseProtoAll(payloadBuf), 19);
  if (!u19?.buf) return null;
  const u19Fields = parseProtoAll(u19.buf);
  let plannerEnum = 0;
  let execEnum = 0;
  let planFlag = false;
  const mc12 = taGetField(u19Fields, 12);
  if (mc12?.buf) {
    const mc1 = taGetField(parseProtoAll(mc12.buf), 1);
    if (mc1?.buf) {
      const mcFields = parseProtoAll(mc1.buf);
      plannerEnum = taGetField(mcFields, 1)?.v || 0;
      const f60 = taGetField(mcFields, 60);
      if (f60?.buf) execEnum = taGetField(parseProtoAll(f60.buf), 1)?.v || 0;
    }
  }
  const u18 = taGetField(u19Fields, 18);
  if (u18?.buf) {
    const f3 = taGetField(parseProtoAll(u18.buf), 3);
    if (f3?.buf) {
      const f1 = taGetField(parseProtoAll(f3.buf), 1);
      if (f1?.buf) planFlag = parseProtoAll(f1.buf).some((x) => x.f === 6 && x.v === 1);
    }
  }
  return { orchestrator: Boolean(execEnum > 0 || planFlag), plannerEnum, execEnum };
}

function taResolvePlanStateLookup(planTimeline) {
  if (!Array.isArray(planTimeline) || planTimeline.length === 0) return () => null;
  return (stepIdx) => {
    let lo = 0;
    let hi = planTimeline.length - 1;
    let best = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      if (planTimeline[mid].idx <= stepIdx) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return best >= 0 ? planTimeline[best] : null;
  };
}

export function taNormalizePath(raw) {
  let s = String(raw || '').trim();
  if (!s) return '';
  if (s.startsWith('file://')) {
    s = s.slice(7);
    try {
      s = decodeURIComponent(s);
    } catch {}
  }
  s = s.replace(/\/{2,}/g, '/');
  if (s.length > 1) s = s.replace(/\/+$/, '');
  return s || '/';
}

const TA_NORMALIZED_OS_TMP = taNormalizePath(os.tmpdir()).toLowerCase();

function taIsTempPath(p) {
  if (!p) return false;
  const low = p.toLowerCase();
  if (TA_NORMALIZED_OS_TMP.length > 1 && (low === TA_NORMALIZED_OS_TMP || low.startsWith(`${TA_NORMALIZED_OS_TMP}/`))) {
    return true;
  }
  return /^(?:\/private)?\/tmp(?:\/|$)|^\/var\/folders(?:\/|$)/i.test(low);
}

function taParseWorkspaceUrisList(workspaceUris) {
  if (!workspaceUris) return [];
  if (Array.isArray(workspaceUris)) return workspaceUris.map(taNormalizePath).filter(Boolean);
  const str = String(workspaceUris).trim();
  if (!str) return [];
  if (str.startsWith('[')) {
    try {
      const arr = JSON.parse(str);
      if (Array.isArray(arr)) return arr.map(taNormalizePath).filter(Boolean);
    } catch {}
  }
  const decoded = taNormalizePath(str);
  return decoded ? [decoded] : [];
}

export function taNormalizeProjectInfo(workspaceUris, projectId = '') {
  const paths = taParseWorkspaceUrisList(workspaceUris);
  const nonTemp = paths.find((p) => !taIsTempPath(p));
  const chosen = nonTemp || paths[0] || '';
  if (!chosen || (String(projectId || '').trim() === 'outside-of-project' && !nonTemp)) {
    return { key: '__none__', name: '未绑定项目', rawBasename: '未绑定项目', path: '', isTemp: false };
  }
  if (taIsTempPath(chosen)) {
    return { key: '__tmp__', name: '临时目录 (/tmp)', rawBasename: '临时目录 (/tmp)', path: '/tmp', isTemp: true };
  }
  const parts = chosen.split('/').filter(Boolean);
  const base = parts[parts.length - 1] || chosen;
  return { key: chosen.toLowerCase(), name: base, rawBasename: base, path: chosen, isTemp: false };
}

export function taClassifyModelPool({ label = '', slug = '', modelEnum = '', usedClaude = '', apiProvider = 0 } = {}) {
  const combined = `${label} ${slug} ${modelEnum}`.toLowerCase();
  if (combined.includes('argon')) return 'Argon';
  if (combined.includes('claude') || combined.includes('gpt')) return 'Claude';
  if (combined.includes('gemini') || combined.includes('orchestrator')) return 'Gemini';
  if (apiProvider === 26 || apiProvider === 31 || apiProvider === 32) return 'Claude';
  if (String(usedClaude).toLowerCase() === 'true') return 'Claude';
  return 'Gemini';
}

export function taNormalizeModelLabel({ label = '', slug = '', modelEnum = '', enumId = 0 } = {}) {
  const trimmedLabel = String(label || '').trim();
  if (trimmedLabel) return trimmedLabel;
  const trimmedSlug = String(slug || '').trim();
  if (trimmedSlug) return TA_SLUG_LABELS[trimmedSlug] || trimmedSlug;
  if (modelEnum) return String(modelEnum).trim();
  if (enumId > 0 && TA_ENUM_ID_INFO[enumId]) {
    const info = TA_ENUM_ID_INFO[enumId];
    return info.label || TA_SLUG_LABELS[info.slug] || info.slug;
  }
  return `model-${enumId || 'unknown'}`;
}

export function taFormatOrchestratorModelLabel(label) {
  const trimmed = String(label || '').trim();
  if (!trimmed || /orchestrator/i.test(trimmed)) return trimmed;
  let core = trimmed.replace(/^Gemini\s+4\s+/i, '');
  const parenMatch = core.match(/^(.+?)\s*\(([^()]+)\)$/);
  if (parenMatch) core = `${parenMatch[1].trim()} · ${parenMatch[2].trim()}`;
  return `Orchestrator (${core})`;
}

export function taResolveCallScenario(baseScenario, isSubagent, source) {
  if (isSubagent) return 'subagent';
  if (baseScenario === 'planning' || baseScenario === 'memory') return baseScenario;
  if (source === 'cli') return 'internal';
  return baseScenario || 'internal';
}

function taParseIsoSeconds(val) {
  if (!val) return 0;
  const str = String(val).trim();
  if (!str || str.startsWith('0001-01-01')) return 0;
  const ms = Date.parse(str.includes('T') ? str : str.replace(' ', 'T'));
  return Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
}

export function taToLocalDateString(tsSec) {
  const d = new Date(tsSec * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function taExtractUserStepPromptSnippet(payloadBuf, maxChars = 40) {
  if (!payloadBuf) return '';
  try {
    const top = parseProtoAll(payloadBuf);
    for (const f19 of taGetAllFields(top, 19)) {
      if (!f19?.buf) continue;
      const sub = parseProtoAll(f19.buf);
      const txt = taFieldToStr(taGetField(sub, 2)).replace(/\s+/g, ' ').trim();
      if (txt) {
        return txt.length > maxChars ? `${txt.slice(0, maxChars - 1)}…` : txt;
      }
    }
  } catch {}
  return '';
}

function withReadOnlyDb(DatabaseSync, dbPath, timeoutMs, fn) {
  let db;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true, timeout: timeoutMs });
    return fn(db);
  } finally {
    try {
      db?.close();
    } catch {}
  }
}

function taParseGenMetadataRowToCall(
  row,
  { dbId = '', isSideQuestion = false, lookupTs, lookupPlanState, stepByIdx, compactionStepIndices, trajParentId, state }
) {
  const top = parseProtoAll(row.data);
  const chatField = taGetField(top, 1);
  if (!chatField?.buf) return null;
  const chat = parseProtoAll(chatField.buf);
  const usageField = taGetField(chat, 4);
  if (!usageField?.buf) return null;
  const usage = parseProtoAll(usageField.buf);

  const kv = {};
  for (const entry of taGetAllFields(chat, 20)) {
    const pair = parseProtoAll(entry.buf);
    const k = taFieldToStr(taGetField(pair, 1));
    if (k) kv[k] = taFieldToStr(taGetField(pair, 2));
  }

  const cascadeId = String(kv.cascade_id || '').trim();
  const reqId = String(kv.request_id || '').trim();
  if (cascadeId && dbId && cascadeId !== dbId) {
    if (!state.firstForeignCascadeId) state.firstForeignCascadeId = cascadeId;
    return null;
  }

  const stepIndicesField = taGetField(top, 2);
  const stepIndices = stepIndicesField?.buf ? taParsePackedVarints(stepIndicesField.buf) : [];
  const refStep = stepIndices.length > 0 ? stepIndices[0] : Number(kv.last_step_index) || 0;
  const ts = lookupTs(refStep);

  let hasStep132 = false;
  let hasStep15 = false;
  let hasLinkedStep = false;
  let hasMemoryStep = false;
  let hasExitPlanStep = false;
  let hasNearbyCompaction = false;
  for (const sIdx of stepIndices) {
    const info = stepByIdx.get(sIdx);
    if (info) {
      hasLinkedStep = true;
      if (info.stepType === 132) hasStep132 = true;
      else if (info.stepType === 15) hasStep15 = true;
      if (info.hasMemoryPath) hasMemoryStep = true;
      if (info.isExitPlan) hasExitPlanStep = true;
    }
    if (
      compactionStepIndices.has(sIdx) ||
      compactionStepIndices.has(sIdx - 1) ||
      compactionStepIndices.has(sIdx + 1)
    ) {
      hasNearbyCompaction = true;
    }
  }
  if (!hasNearbyCompaction && stepIndices.length === 0 && refStep > 0) {
    hasNearbyCompaction =
      compactionStepIndices.has(refStep) ||
      compactionStepIndices.has(refStep - 1) ||
      compactionStepIndices.has(refStep + 1);
  }

  const slug = taFieldToStr(taGetField(chat, 19));
  const rawLabel = taFieldToStr(taGetField(chat, 21));
  const enumId = taGetField(usage, 1)?.v || taGetField(chat, 3)?.v || 0;
  const apiProvider = taGetField(usage, 6)?.v || 0;
  const modelEnum = kv.model_enum || '';
  const usedClaude = kv.used_claude || '';
  const baseLabel = taNormalizeModelLabel({ label: rawLabel, slug, modelEnum, enumId });
  const pool = taClassifyModelPool({ label: baseLabel, slug, modelEnum, usedClaude, apiProvider });
  if (state.localEnumMap && enumId > 0 && !baseLabel.startsWith('model-') && !state.localEnumMap.has(enumId)) {
    state.localEnumMap.set(enumId, { model: baseLabel, pool });
  }

  const slugLower = String(slug || '').toLowerCase();
  const labelTrim = String(baseLabel || '').trim();
  const planSt = lookupPlanState(refStep);
  let isOrchestratorPlanning = false;
  if (slugLower.includes('worker')) {
    isOrchestratorPlanning = false;
  } else if (slugLower.includes('orchestrator') || /^orchestrator\b/i.test(labelTrim)) {
    isOrchestratorPlanning = true;
  } else if (hasExitPlanStep) {
    isOrchestratorPlanning = true;
  } else if (planSt?.orchestrator) {
    if (planSt.plannerEnum > 0 && planSt.execEnum > 0 && planSt.plannerEnum !== planSt.execEnum) {
      isOrchestratorPlanning = enumId === planSt.plannerEnum;
    } else {
      isOrchestratorPlanning = Boolean(planSt.inPlanPhase);
    }
  }

  let baseScenario = 'internal';
  if (isOrchestratorPlanning) {
    baseScenario = 'planning';
  } else if (hasNearbyCompaction || hasMemoryStep) {
    baseScenario = 'memory';
  } else if (hasLinkedStep) {
    if (hasStep132) baseScenario = 'tools';
    else if (hasStep15) baseScenario = 'chat';
  }

  const inTok = taGetField(usage, 2)?.v || 0;
  const outTok = taGetField(usage, 3)?.v || 0;
  const cacheRead = taGetField(usage, 5)?.v || 0;
  const thinkTok = taGetField(usage, 9)?.v || 0;
  const respTok = taGetField(usage, 10)?.v || 0;

  const subagentType = String(kv.subagent_type || '').trim();
  const parentCascadeId = String(kv.parent_cascade_id || '').trim();
  const rootCascadeId = String(kv.root_cascade_id || '').trim();
  if (!state.firstParentCascadeId && parentCascadeId) state.firstParentCascadeId = parentCascadeId;
  if (!state.firstRootCascadeId && rootCascadeId) state.firstRootCascadeId = rootCascadeId;
  if (!state.firstSubagentType && subagentType) state.firstSubagentType = subagentType;
  if (inTok === 0 && cacheRead === 0 && outTok === 0) return null;

  const isSubagentCall = !isSideQuestion && Boolean(trajParentId || state.firstParentCascadeId || subagentType);
  const finalModelLabel =
    isOrchestratorPlanning && !isSubagentCall ? taFormatOrchestratorModelLabel(baseLabel) : baseLabel;
  if (!subagentType && !baseLabel.startsWith('model-')) {
    state.lastMainModel = baseLabel;
    state.lastMainPool = pool;
  }

  return {
    gIdx: row.idx,
    reqId,
    ts,
    model: finalModelLabel,
    pool,
    inTok,
    cacheRead,
    outTok,
    thinkTok,
    respTok,
    total: inTok + cacheRead + outTok,
    weighted: Math.round(inTok + 0.1 * cacheRead + 6 * outTok),
    billable: inTok + outTok,
    baseScenario,
    subagentType
  };
}

function taIngestStepRow(
  row,
  stepTs,
  stepByIdx,
  compactionStepIndices,
  planTimeline,
  planCursor,
  rawCompactions = null,
  { isSideQuestion = false, forkStepIdx = -1 } = {}
) {
  const isComp = row.step_type === 23;
  const { ts, isExitPlan, hasMemoryPath, compUsageBuf } = taInspectStepMetadata(
    row.metadata,
    row.step_type === 132,
    isComp
  );
  if (ts > 0) stepTs.set(row.idx, ts);
  if (isComp) {
    compactionStepIndices.add(row.idx);
    if (rawCompactions && !(isSideQuestion && forkStepIdx >= 0 && row.idx <= forkStepIdx) && compUsageBuf) {
      const cu = parseProtoAll(compUsageBuf);
      const inTok = taGetField(cu, 2)?.v || 0;
      const outTok = taGetField(cu, 3)?.v || 0;
      const cacheRead = taGetField(cu, 5)?.v || 0;
      if (inTok + cacheRead + outTok > 0) {
        rawCompactions.set(row.idx, {
          stepIdx: row.idx,
          ts,
          enumId: taGetField(cu, 1)?.v || 0,
          apiProvider: taGetField(cu, 6)?.v || 0,
          reqId: taFieldToStr(taGetField(cu, 7)).trim(),
          inTok,
          outTok,
          cacheRead,
          thinkTok: taGetField(cu, 9)?.v || 0,
          respTok: taGetField(cu, 10)?.v || 0
        });
      }
    }
  }
  if (row.step_type === 14 && row.step_payload) {
    const cfg = taExtractUserStepPlanConfig(row.step_payload);
    if (cfg) {
      planCursor.cur = { ...cfg, inPlanPhase: cfg.orchestrator };
      planTimeline.push({ ...planCursor.cur, idx: row.idx });
    }
  } else if (row.step_type === 101 && row.step_payload && planCursor.cur.orchestrator) {
    const headStr = textDecoder.decode(row.step_payload);
    if (headStr.includes('Plan mode is off:') && planCursor.cur.inPlanPhase) {
      planCursor.cur = { ...planCursor.cur, inPlanPhase: false };
      planTimeline.push({ ...planCursor.cur, idx: row.idx });
    } else if (headStr.includes('[plan review]') && !planCursor.cur.inPlanPhase) {
      planCursor.cur = { ...planCursor.cur, inPlanPhase: true };
      planTimeline.push({ ...planCursor.cur, idx: row.idx });
    }
  }
  stepByIdx.set(row.idx, { stepType: row.step_type, hasMemoryPath, isExitPlan });
}

function taAppendCompactionCalls(calls, rawCompactions, { lookupTs, lineageState }) {
  if (!rawCompactions || rawCompactions.size === 0) return;
  const localReqIds = new Set(calls.map((c) => c.reqId).filter(Boolean));
  const localEnumMap = lineageState.localEnumMap || new Map();
  let appended = false;
  for (const rc of rawCompactions.values()) {
    if (rc.reqId && localReqIds.has(rc.reqId)) continue;
    if (rc.reqId) localReqIds.add(rc.reqId);
    const localHit = rc.enumId > 0 ? localEnumMap.get(rc.enumId) : null;
    const staticHit = rc.enumId > 0 ? TA_ENUM_ID_INFO[rc.enumId] : null;
    const model =
      localHit?.model ||
      (staticHit ? taNormalizeModelLabel({ label: staticHit.label, slug: staticHit.slug, enumId: rc.enumId }) : '') ||
      lineageState.lastMainModel ||
      taNormalizeModelLabel({ enumId: rc.enumId });
    const pool =
      localHit?.pool ||
      (lineageState.lastMainPool && model === lineageState.lastMainModel
        ? lineageState.lastMainPool
        : taClassifyModelPool({ label: model, slug: staticHit?.slug || '', apiProvider: rc.apiProvider }));
    const ts = rc.ts > 0 ? rc.ts : lookupTs(rc.stepIdx);
    calls.push({
      gIdx: -1,
      isCompaction: true,
      reqId: rc.reqId,
      ts,
      model,
      pool,
      inTok: rc.inTok,
      cacheRead: rc.cacheRead,
      outTok: rc.outTok,
      thinkTok: rc.thinkTok,
      respTok: rc.respTok,
      total: rc.inTok + rc.cacheRead + rc.outTok,
      weighted: Math.round(rc.inTok + 0.1 * rc.cacheRead + 6 * rc.outTok),
      billable: rc.inTok + rc.outTok,
      baseScenario: 'memory',
      subagentType: lineageState.firstSubagentType || ''
    });
    appended = true;
  }
  if (appended) {
    calls.sort((a, b) => (a.ts || 0) - (b.ts || 0));
  }
}

const TA_STEPS_SELECT_BASE = `SELECT idx, step_type, metadata,
  CASE
    WHEN step_type = 14 THEN step_payload
    WHEN step_type = 101 THEN substr(step_payload, 1, 1024)
    ELSE NULL
  END AS step_payload
  FROM steps`;

function taParseConversationDetailDb(DatabaseSync, dbPath, statInfo, prevCacheEntry = null) {
  const dbId = path.basename(dbPath, '.db');
  try {
    return withReadOnlyDb(DatabaseSync, dbPath, 150, (db) => {
      const fallbackSec = Math.floor((statInfo?.mtimeMs || Date.now()) / 1000);
      let trajParentId = '';
      let trajRootId = '';
      let trajWorkspaceUri = '';
      let trajProjectId = '';
      try {
        const mrow = db.prepare('SELECT data FROM trajectory_metadata_blob LIMIT 1').get();
        if (mrow?.data) {
          const mf = parseProtoAll(mrow.data);
          trajParentId = taFieldToStr(taGetField(mf, 5)).trim();
          trajRootId = taFieldToStr(taGetField(mf, 6)).trim();
          trajWorkspaceUri = taFieldToStr(taGetField(mf, 7)).trim();
          trajProjectId = taFieldToStr(taGetField(mf, 18)).trim();
          if (!trajWorkspaceUri) {
            const wsField = taGetField(mf, 1);
            if (wsField?.buf) {
              const wsSub = parseProtoAll(wsField.buf);
              trajWorkspaceUri =
                taFieldToStr(taGetField(wsSub, 1)).trim() || taFieldToStr(taGetField(wsSub, 2)).trim();
            }
          }
        }
      } catch {}

      let trajectoryType = 0;
      try {
        const tmRow = db.prepare('SELECT trajectory_type FROM trajectory_meta LIMIT 1').get();
        if (tmRow && tmRow.trajectory_type != null) {
          trajectoryType = Number(tmRow.trajectory_type) || 0;
        }
      } catch {}

      let forkParentId = '';
      let forkStepIdx = -1;
      try {
        const prefRows = db.prepare('SELECT idx, data FROM parent_references ORDER BY idx DESC').all();
        for (const pr of prefRows) {
          if (!pr?.data) continue;
          const pf = parseProtoAll(pr.data);
          const pCid = taFieldToStr(taGetField(pf, 6)).trim();
          if (pCid && pCid !== dbId) {
            forkParentId = pCid;
            forkStepIdx = Number(taGetField(pf, 2)?.v ?? -1);
            break;
          }
        }
      } catch {}

      const isSideQuestion = trajectoryType === 22;

      const gmStat = db.prepare('SELECT COUNT(*) AS cnt, COALESCE(MAX(idx), -1) AS maxIdx FROM gen_metadata').get();
      const genCount = Number(gmStat?.cnt || 0);
      const maxGenIdx = Number(gmStat?.maxIdx ?? -1);
      if (genCount === 0) {
        return {
          ok: true,
          dbId,
          mtimeSec: fallbackSec,
          trajMeta: {
            trajectoryType,
            forkParentId,
            firstForeignCascadeId: '',
            sideQuestionTitle: '',
            parentId: trajParentId,
            rootId: trajRootId,
            subagentType: '',
            workspaceUri: trajWorkspaceUri,
            projectId: trajProjectId
          },
          calls: [],
          _inc: null
        };
      }

      const stStat = db.prepare('SELECT COUNT(*) AS cnt, COALESCE(MAX(idx), -1) AS maxIdx FROM steps').get();
      const stepCount = Number(stStat?.cnt || 0);
      const maxStepIdx = Number(stStat?.maxIdx ?? -1);

      const prevInc = prevCacheEntry?._inc;
      const prevParsed = prevCacheEntry?.parsed;
      const startStepIdx = prevInc ? Math.max(0, prevInc.maxStepIdx - 4) : 0;
      const startGenIdx = prevInc ? Math.max(0, prevInc.maxGenIdx - 1) : 0;
      let anchorValid = false;
      if (
        prevInc &&
        prevParsed?.ok &&
        genCount >= prevInc.genCount &&
        maxGenIdx >= prevInc.maxGenIdx &&
        stepCount >= prevInc.stepCount &&
        maxStepIdx >= prevInc.maxStepIdx
      ) {
        if (startGenIdx > 0 && prevInc.anchorIdx >= 0) {
          const prefixCnt =
            db.prepare('SELECT COUNT(*) AS cnt FROM gen_metadata WHERE idx < ?').get(startGenIdx)?.cnt ?? -1;
          const aRow = db
            .prepare('SELECT length(data) AS len, hex(substr(data, 1, 24)) AS hex FROM gen_metadata WHERE idx = ?')
            .get(prevInc.anchorIdx);
          anchorValid = Boolean(
            prefixCnt === prevInc.frozenGenCount &&
              aRow &&
              aRow.len === prevInc.anchorLen &&
              aRow.hex === prevInc.anchorHex
          );
        } else {
          anchorValid = startGenIdx === 0;
        }
      }

      if (anchorValid) {
        const deltaSteps = db.prepare(`${TA_STEPS_SELECT_BASE} WHERE idx >= ? ORDER BY idx ASC`).all(startStepIdx);
        const deltaGenRows = db
          .prepare('SELECT idx, data FROM gen_metadata WHERE idx >= ? ORDER BY idx ASC')
          .all(startGenIdx);
        const baseCalls = prevParsed.calls.filter(
          (c) => typeof c.gIdx === 'number' && c.gIdx >= 0 && c.gIdx < startGenIdx
        );
        if (baseCalls.length + deltaGenRows.length <= genCount) {
          const stepTs = new Map(prevInc.stepTs);
          const stepByIdx = new Map(prevInc.stepByIdx);
          const compactionStepIndices = new Set(prevInc.compactionStepIndices);
          const rawCompactions = new Map(prevInc.rawCompactions || []);
          for (const k of [...stepTs.keys()]) if (k >= startStepIdx) stepTs.delete(k);
          for (const k of [...stepByIdx.keys()]) if (k >= startStepIdx) stepByIdx.delete(k);
          for (const k of [...compactionStepIndices]) if (k >= startStepIdx) compactionStepIndices.delete(k);
          for (const k of [...rawCompactions.keys()]) if (k >= startStepIdx) rawCompactions.delete(k);
          const planTimeline = prevInc.planTimeline.filter((p) => p.idx < startStepIdx);
          const lastPt = planTimeline.length > 0 ? planTimeline[planTimeline.length - 1] : null;
          const planCursor = {
            cur: lastPt
              ? {
                  orchestrator: Boolean(lastPt.orchestrator),
                  plannerEnum: lastPt.plannerEnum || 0,
                  execEnum: lastPt.execEnum || 0,
                  inPlanPhase: Boolean(lastPt.inPlanPhase)
                }
              : { orchestrator: false, plannerEnum: 0, execEnum: 0, inPlanPhase: false }
          };
          let sideQuestionTitle = prevInc.sideQuestionTitle || prevParsed?.trajMeta?.sideQuestionTitle || '';
          for (const row of deltaSteps) {
            taIngestStepRow(row, stepTs, stepByIdx, compactionStepIndices, planTimeline, planCursor, rawCompactions, {
              isSideQuestion,
              forkStepIdx
            });
            if (isSideQuestion && !sideQuestionTitle && row.step_type === 14 && row.idx > forkStepIdx && row.step_payload) {
              sideQuestionTitle = taExtractUserStepPromptSnippet(row.step_payload);
            }
          }
          const lookupTs = taResolveStepLookup(stepTs, fallbackSec);
          const lookupPlanState = taResolvePlanStateLookup(planTimeline);
          const lineageState = {
            firstParentCascadeId: prevInc.firstParentCascadeId || '',
            firstRootCascadeId: prevInc.firstRootCascadeId || '',
            firstSubagentType: prevInc.firstSubagentType || '',
            firstForeignCascadeId: prevInc.firstForeignCascadeId || '',
            localEnumMap: new Map(prevInc.localEnumMap || []),
            lastMainModel: prevInc.lastMainModel || '',
            lastMainPool: prevInc.lastMainPool || ''
          };
          for (const row of deltaGenRows) {
            const c = taParseGenMetadataRowToCall(row, {
              dbId,
              isSideQuestion,
              lookupTs,
              lookupPlanState,
              stepByIdx,
              compactionStepIndices,
              trajParentId,
              state: lineageState
            });
            if (c) baseCalls.push(c);
          }
          taAppendCompactionCalls(baseCalls, rawCompactions, { lookupTs, lineageState });
          const nextStartGenIdx = Math.max(0, maxGenIdx - 1);
          const nextFrozenCnt =
            nextStartGenIdx > 0
              ? db.prepare('SELECT COUNT(*) AS cnt FROM gen_metadata WHERE idx < ?').get(nextStartGenIdx)?.cnt ?? 0
              : 0;
          const nextFrozenRow =
            nextStartGenIdx > 0
              ? db
                  .prepare(
                    'SELECT idx, length(data) AS len, hex(substr(data, 1, 24)) AS hex FROM gen_metadata WHERE idx < ? ORDER BY idx DESC LIMIT 1'
                  )
                  .get(nextStartGenIdx)
              : null;
          return {
            ok: true,
            dbId,
            mtimeSec: fallbackSec,
            trajMeta: {
              trajectoryType,
              forkParentId,
              firstForeignCascadeId: lineageState.firstForeignCascadeId,
              sideQuestionTitle,
              parentId: trajParentId || lineageState.firstParentCascadeId,
              rootId: trajRootId || lineageState.firstRootCascadeId,
              subagentType: lineageState.firstSubagentType,
              workspaceUri: trajWorkspaceUri,
              projectId: trajProjectId
            },
            calls: baseCalls,
            _inc: {
              genCount,
              maxGenIdx,
              stepCount,
              maxStepIdx,
              frozenGenCount: nextFrozenCnt,
              anchorIdx: nextFrozenRow ? nextFrozenRow.idx : -1,
              anchorLen: nextFrozenRow ? nextFrozenRow.len : 0,
              anchorHex: nextFrozenRow ? nextFrozenRow.hex : '',
              stepTs,
              stepByIdx,
              compactionStepIndices,
              rawCompactions,
              planTimeline,
              sideQuestionTitle,
              firstParentCascadeId: lineageState.firstParentCascadeId,
              firstRootCascadeId: lineageState.firstRootCascadeId,
              firstSubagentType: lineageState.firstSubagentType,
              firstForeignCascadeId: lineageState.firstForeignCascadeId,
              localEnumMap: lineageState.localEnumMap,
              lastMainModel: lineageState.lastMainModel,
              lastMainPool: lineageState.lastMainPool
            }
          };
        }
      }

      const stepTs = new Map();
      const stepByIdx = new Map();
      const compactionStepIndices = new Set();
      const rawCompactions = new Map();
      const planTimeline = [];
      const planCursor = { cur: { orchestrator: false, plannerEnum: 0, execEnum: 0, inPlanPhase: false } };
      let sideQuestionTitle = '';

      for (const row of db.prepare(`${TA_STEPS_SELECT_BASE} ORDER BY idx ASC`).all()) {
        taIngestStepRow(row, stepTs, stepByIdx, compactionStepIndices, planTimeline, planCursor, rawCompactions, {
          isSideQuestion,
          forkStepIdx
        });
        if (isSideQuestion && !sideQuestionTitle && row.step_type === 14 && row.idx > forkStepIdx && row.step_payload) {
          sideQuestionTitle = taExtractUserStepPromptSnippet(row.step_payload);
        }
      }
      const lookupTs = taResolveStepLookup(stepTs, fallbackSec);
      const lookupPlanState = taResolvePlanStateLookup(planTimeline);

      const calls = [];
      const lineageState = {
        firstParentCascadeId: '',
        firstRootCascadeId: '',
        firstSubagentType: '',
        firstForeignCascadeId: '',
        localEnumMap: new Map(),
        lastMainModel: '',
        lastMainPool: ''
      };
      const allGenRows = db.prepare('SELECT idx, data FROM gen_metadata ORDER BY idx ASC').all();
      for (const row of allGenRows) {
        const c = taParseGenMetadataRowToCall(row, {
          dbId,
          isSideQuestion,
          lookupTs,
          lookupPlanState,
          stepByIdx,
          compactionStepIndices,
          trajParentId,
          state: lineageState
        });
        if (c) calls.push(c);
      }
      taAppendCompactionCalls(calls, rawCompactions, { lookupTs, lineageState });

      const nextStartGenIdx = Math.max(0, maxGenIdx - 1);
      let fullFrozenCnt = 0;
      let lastFrozenGen = null;
      if (nextStartGenIdx > 0) {
        for (const row of allGenRows) {
          if (row.idx < nextStartGenIdx) {
            fullFrozenCnt += 1;
            lastFrozenGen = row;
          }
        }
      }
      const fullAnchorHex = lastFrozenGen?.data
        ? Buffer.from(lastFrozenGen.data.subarray(0, Math.min(24, lastFrozenGen.data.length)))
            .toString('hex')
            .toUpperCase()
        : '';

      return {
        ok: true,
        dbId,
        mtimeSec: fallbackSec,
        trajMeta: {
          trajectoryType,
          forkParentId,
          firstForeignCascadeId: lineageState.firstForeignCascadeId,
          sideQuestionTitle,
          parentId: trajParentId || lineageState.firstParentCascadeId,
          rootId: trajRootId || lineageState.firstRootCascadeId,
          subagentType: lineageState.firstSubagentType,
          workspaceUri: trajWorkspaceUri,
          projectId: trajProjectId
        },
        calls,
        _inc: {
          genCount,
          maxGenIdx,
          stepCount,
          maxStepIdx,
          frozenGenCount: fullFrozenCnt,
          anchorIdx: lastFrozenGen ? lastFrozenGen.idx : -1,
          anchorLen: lastFrozenGen?.data ? lastFrozenGen.data.length : 0,
          anchorHex: fullAnchorHex,
          stepTs,
          stepByIdx,
          compactionStepIndices,
          rawCompactions,
          planTimeline,
          sideQuestionTitle,
          firstParentCascadeId: lineageState.firstParentCascadeId,
          firstRootCascadeId: lineageState.firstRootCascadeId,
          firstSubagentType: lineageState.firstSubagentType,
          firstForeignCascadeId: lineageState.firstForeignCascadeId,
          localEnumMap: lineageState.localEnumMap,
          lastMainModel: lineageState.lastMainModel,
          lastMainPool: lineageState.lastMainPool
        }
      };
    });
  } catch (err) {
    return { ok: false, dbId, error: err?.message || String(err) };
  }
}

// ============================================================================
// Read-Only model-dispatch External CLI Status Reader
// ============================================================================

export function resolveExtCliStateFile(explicitPath = '') {
  if (explicitPath && String(explicitPath).trim()) {
    return path.resolve(String(explicitPath).trim());
  }
  const customDir = String(process.env.MODEL_DISPATCH_DATA_DIR || '').trim();
  if (customDir) return path.join(path.resolve(customDir), 'state.json');
  return path.join(os.homedir(), '.gemini', 'antigravity', 'plugin_data', 'model-dispatch', 'state.json');
}

export function isLocalPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

export function readExternalCliStateSnapshot({ stateFile = '', now = Date.now(), pidAliveFn = isLocalPidAlive } = {}) {
  const resolvedPath = resolveExtCliStateFile(stateFile);
  const fileSig = getFileMtimeSig(resolvedPath);
  if (fileSig === '0:0') {
    return { activeCount: 0, workers: [], sig: 'empty', updatedAt: now };
  }
  const raw = readJsonSafe(resolvedPath, null);
  if (!raw || !Array.isArray(raw.workers) || raw.workers.length === 0) {
    return { activeCount: 0, workers: [], sig: 'empty', updatedAt: now };
  }
  const visible = [];
  for (const w of raw.workers) {
    if (!w || typeof w !== 'object' || typeof w.sessionId !== 'string') continue;
    const engine = w.engine === 'codex' || w.engine === 'claude' ? w.engine : '';
    if (!engine) continue;
    let status = String(w.status || '');
    const updatedAt = Number(w.updatedAt || w.startedAt || 0);
    const startedAt = Number(w.startedAt || updatedAt || now);
    if (status === 'running') {
      const pidDead = Number.isInteger(w.pid) && w.pid > 0 && !pidAliveFn(w.pid);
      const stale = updatedAt > 0 && now - updatedAt > EXT_CLI_STALE_RUNNING_MS;
      if (pidDead || stale) status = 'failed';
    }
    const finishedAt = Number(w.finishedAt || 0) || null;
    if (status !== 'running') {
      const refTime = finishedAt || updatedAt;
      if (!refTime || now - refTime > EXT_CLI_RECENT_WINDOW_MS) continue;
    }
    const durationMs =
      status === 'running'
        ? Math.max(0, now - startedAt)
        : Math.max(0, Number(w.durationMs) || (finishedAt ? finishedAt - startedAt : 0));
    visible.push({
      sessionId: w.sessionId,
      engine,
      model: String(w.model || 'default').slice(0, 64),
      role: String(w.role || '').slice(0, 48),
      mode: String(w.mode || 'read-only').slice(0, 20),
      status,
      phase: String(w.phase || '').slice(0, 20),
      lastActivity: String(w.lastActivity || '').slice(0, 120),
      startedAt,
      updatedAt,
      finishedAt,
      durationMs,
      toolCalls: Math.max(0, Number(w.toolCalls) || 0),
      filesChangedCount: Array.isArray(w.filesChanged) ? w.filesChanged.length : 0,
      inputTokens: Math.max(0, Number(w.usage?.inputTokens) || 0),
      cacheReadTokens: Math.max(0, Number(w.usage?.cacheReadTokens) || 0),
      outputTokens: Math.max(0, Number(w.usage?.outputTokens) || 0),
      costUsd: typeof w.usage?.costUsd === 'number' && Number.isFinite(w.usage.costUsd) ? w.usage.costUsd : null,
      error: String(w.error || '').slice(0, 140)
    });
    if (visible.length >= 4) break;
  }
  if (visible.length === 0) {
    return { activeCount: 0, workers: [], sig: 'empty', updatedAt: now };
  }
  const activeCount = visible.filter((w) => w.status === 'running').length;
  const sig = visible
    .map(
      (w) =>
        `${w.sessionId}:${w.status}:${w.phase}:${w.toolCalls}:${w.filesChangedCount}:${Math.floor(w.durationMs / 1000)}:${w.lastActivity}:${w.error}`
    )
    .join('|');
  return { activeCount, workers: visible, sig, updatedAt: now };
}

// ============================================================================
// Compact Summary Builder (for open_token_analytics < 1 MiB trajectory result)
// ============================================================================

export function buildAnalyticsSummary(payload, { days = 30, scope = 'all', dates = [] } = {}) {
  const facts = Array.isArray(payload?.facts) ? payload.facts : [];
  const conversations = payload?.conversations || {};
  const normScope = taNormalizeScope(scope);
  const normDates = taNormalizeDatesFilter(dates);
  const dateFilterSet = normDates.length > 0 ? new Set(normDates) : null;
  const nowSec = Number(payload?.nowSec) || Math.floor(Date.now() / 1000);
  const rangeDays = Number(days) || 30;
  let minDate = '';
  let maxDate = '';
  if (!dateFilterSet && rangeDays > 0 && rangeDays < 365) {
    const end = new Date(nowSec * 1000);
    end.setHours(0, 0, 0, 0);
    const start = new Date(end.getTime() - (rangeDays - 1) * 86400000);
    minDate = taToLocalDateString(Math.floor(start.getTime() / 1000));
    maxDate = taToLocalDateString(Math.floor(end.getTime() / 1000));
  }

  let calls = 0;
  let inTok = 0;
  let cacheRead = 0;
  let outTok = 0;
  let total = 0;
  let weighted = 0;
  let billable = 0;
  let costUsd = 0;
  const convSet = new Set();
  const modelTotals = new Map();

  for (const f of facts) {
    if (normScope !== 'all') {
      const conv = conversations[f.cid];
      const fStore = f.store || conv?.store || (conv?.source === 'cli' ? 'cli' : 'app');
      if (fStore !== normScope) continue;
    }
    if (dateFilterSet) {
      if (!dateFilterSet.has(f.date)) continue;
    } else if (minDate && (f.date < minDate || f.date > maxDate)) {
      continue;
    }
    calls += f.calls || 0;
    inTok += f.inTok || 0;
    cacheRead += f.cacheRead || 0;
    outTok += f.outTok || 0;
    total += f.total || 0;
    weighted += f.weighted || 0;
    billable += f.billable || 0;
    costUsd += f.costUsd || 0;
    if (f.cid) convSet.add(f.cid);
    const m = modelTotals.get(f.model) || { model: f.model, pool: f.pool, calls: 0, weighted: 0, total: 0, costUsd: 0 };
    m.calls += f.calls || 0;
    m.weighted += f.weighted || 0;
    m.total += f.total || 0;
    m.costUsd += f.costUsd || 0;
    modelTotals.set(f.model, m);
  }

  const totalInput = inTok + cacheRead;
  const cacheRate = totalInput > 0 ? Number(((cacheRead / totalInput) * 100).toFixed(1)) : null;
  const topModels = [...modelTotals.values()]
    .sort((a, b) => b.weighted - a.weighted)
    .slice(0, 5)
    .map((m) => ({
      model: m.model,
      pool: m.pool,
      calls: m.calls,
      weighted: m.weighted,
      total: m.total,
      costUsd: Number(m.costUsd.toFixed(4))
    }));

  return {
    version: payload?.version || 1,
    generatedAt: payload?.generatedAt || new Date(nowSec * 1000).toISOString(),
    rangeDays,
    scope: normScope,
    selectedDates: normDates,
    elapsedMs: payload?.elapsedMs || 0,
    stats: payload?.stats || {
      dbCount: 0,
      scannedDbs: 0,
      failedDbs: 0,
      totalCalls: 0,
      conversationCount: 0,
      projectCount: 0,
      cacheHits: 0,
      cacheMisses: 0,
      storeCounts: { all: 0, app: 0, cli: 0 },
      hasCliStore: false
    },
    windowSummary: {
      calls,
      conversations: convSet.size,
      inTok,
      cacheRead,
      outTok,
      total,
      weighted,
      billable,
      cacheRatePct: cacheRate,
      costUsd: Number(costUsd.toFixed(4)),
      costFormatted: taFormatUsd(costUsd, { mode: 'pill' })
    },
    topModels,
    hasCustomPricing: Boolean(payload?.pricing?.hasCustomPricing)
  };
}

// ============================================================================
// Stateful Engine Factory (Cold/Hot Disk Cache + Query Runner)
// ============================================================================

export function createTokenAnalyticsEngine({
  dataDir = '',
  conversationsDir = '',
  cliConversationsDir = '',
  channel = 'stable',
  configPath = '',
  extCliStateFile = ''
} = {}) {
  const resolvedDataDir = dataDir && String(dataDir).trim() ? path.resolve(String(dataDir).trim()) : resolveDefaultDataDir();
  const resolvedConfigPath =
    configPath && String(configPath).trim() ? path.resolve(String(configPath).trim()) : resolveDefaultUserConfigPath();

  const hotCacheFile = path.join(resolvedDataDir, 'token-analytics-hot.json');
  const coldCacheFile = path.join(resolvedDataDir, 'token-analytics-cold.json');
  const legacyCacheFile = path.join(resolvedDataDir, 'token-analytics-index.json');

  const dbCache = new Map();
  const summariesCache = new Map();
  const cacheState = {
    diskLoaded: false,
    flushInFlight: false,
    flushPending: false,
    hotDirty: false,
    coldDirty: false
  };

  let inFlightPromise = null;
  let inFlightKey = '';

  let cachedPricingSig = '';
  let cachedPricingRaw = null;
  let cachedPricingEntries = [];

  function loadUserPricing() {
    const sig = getFileMtimeSig(resolvedConfigPath);
    if (sig === cachedPricingSig) {
      return { raw: cachedPricingRaw, entries: cachedPricingEntries };
    }
    cachedPricingSig = sig;
    if (sig === '0:0') {
      cachedPricingRaw = null;
      cachedPricingEntries = [];
    } else {
      cachedPricingRaw = readOptionalTokenPricingOverride(resolvedConfigPath);
      cachedPricingEntries = taParseUserPricingEntries(cachedPricingRaw);
    }
    return { raw: cachedPricingRaw, entries: cachedPricingEntries };
  }

  function loadSummariesCached(DatabaseSync, summariesDbPath, force) {
    if (!summariesDbPath) return new Map();
    const sigInfo = getDbStatByPath(summariesDbPath);
    if (!sigInfo) return new Map();
    const cached = summariesCache.get(summariesDbPath);
    if (force !== 'hard' && cached && cached.sig === sigInfo.sig) return cached.map;
    try {
      const fresh = withReadOnlyDb(DatabaseSync, summariesDbPath, 150, (db) => {
        const map = new Map();
        const rows = db
          .prepare(
            `SELECT conversation_id, title, workspace_uris, project_id, source, agent_name,
                    parent_conversation_id, nesting_depth, last_modified_time
             FROM conversation_summaries`
          )
          .all();
        for (const r of rows) {
          if (!r?.conversation_id) continue;
          map.set(r.conversation_id, {
            id: r.conversation_id,
            title: String(r.title || '').trim(),
            workspaceUris: String(r.workspace_uris || ''),
            projectId: String(r.project_id || ''),
            source: String(r.source || '') === 'CORTEX_TRAJECTORY_SOURCE_CLI' ? 'cli' : 'desktop',
            agentName: String(r.agent_name || '').trim(),
            parentId: String(r.parent_conversation_id || '').trim(),
            nestingDepth: Number(r.nesting_depth || 0) || 0,
            lastModifiedSec: taParseIsoSeconds(r.last_modified_time)
          });
        }
        return map;
      });
      summariesCache.set(summariesDbPath, { sig: sigInfo.sig, map: fresh });
      return fresh;
    } catch {
      return cached ? cached.map : new Map();
    }
  }

  async function loadCacheTier(filePath) {
    try {
      const raw = await fs.promises.readFile(filePath, 'utf8');
      const obj = JSON.parse(raw);
      if (!obj || obj.salt !== TA_CACHE_SALT || !obj.entries || typeof obj.entries !== 'object') {
        await fs.promises.unlink(filePath).catch(() => {});
        return { loaded: false, invalid: true };
      }
      let count = 0;
      for (const [dbPath, item] of Object.entries(obj.entries)) {
        if (item && typeof item.sig === 'string' && item.parsed?.ok && Array.isArray(item.parsed.calls)) {
          dbCache.set(dbPath, {
            sig: item.sig,
            mtimeMs: Number(item.mtimeMs) || 0,
            parsed: item.parsed,
            _inc: null
          });
          count += 1;
        }
      }
      return { loaded: true, count, invalid: false };
    } catch (err) {
      if (err && err.code !== 'ENOENT') {
        await fs.promises.unlink(filePath).catch(() => {});
        return { loaded: false, invalid: true };
      }
      return { loaded: false, invalid: false };
    }
  }

  async function loadDiskCacheIfNeeded(force) {
    if (force === 'hard') {
      dbCache.clear();
      summariesCache.clear();
      cacheState.diskLoaded = true;
      cacheState.coldDirty = true;
      cacheState.hotDirty = true;
      return;
    }
    if (cacheState.diskLoaded || dbCache.size > 0) return;
    cacheState.diskLoaded = true;
    const coldRes = await loadCacheTier(coldCacheFile);
    const hotRes = await loadCacheTier(hotCacheFile);
    if (!coldRes.loaded && !hotRes.loaded && !coldRes.invalid && !hotRes.invalid) {
      const legacyRes = await loadCacheTier(legacyCacheFile);
      if (legacyRes.loaded) {
        cacheState.coldDirty = true;
        cacheState.hotDirty = true;
      }
    }
    if (coldRes.invalid) cacheState.coldDirty = true;
    if (hotRes.invalid) cacheState.hotDirty = true;
  }

  async function writeTierAtomic(targetFile, entriesObj) {
    const tmpFile = `${targetFile}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2, 8)}.tmp`;
    try {
      await fs.promises.mkdir(resolvedDataDir, { recursive: true });
      await fs.promises.writeFile(
        tmpFile,
        JSON.stringify({ salt: TA_CACHE_SALT, updatedAt: Date.now(), entries: entriesObj }),
        'utf8'
      );
      await fs.promises.rename(tmpFile, targetFile);
      return true;
    } catch {
      await fs.promises.unlink(tmpFile).catch(() => {});
      return false;
    }
  }

  async function flushDiskCache() {
    if (dbCache.size === 0 && !cacheState.coldDirty && !cacheState.hotDirty) return;
    if (cacheState.flushInFlight) {
      cacheState.flushPending = true;
      return;
    }
    cacheState.flushInFlight = true;
    try {
      do {
        cacheState.flushPending = false;
        const hotCutoffMs = Date.now() - TA_HOT_WINDOW_MS;
        const hotEntries = Object.create(null);
        const coldEntries = Object.create(null);
        let coldCount = 0;
        for (const [dbPath, item] of dbCache.entries()) {
          if (item && item.sig && item.parsed?.ok) {
            const mtimeMs = Number(item.mtimeMs) || 0;
            const record = { sig: item.sig, mtimeMs, parsed: item.parsed };
            if (mtimeMs > 0 && mtimeMs < hotCutoffMs) {
              coldEntries[dbPath] = record;
              coldCount += 1;
            } else {
              hotEntries[dbPath] = record;
            }
          }
        }
        const needColdWrite = Boolean(cacheState.coldDirty) || (coldCount > 0 && !fs.existsSync(coldCacheFile));
        const needHotWrite = Boolean(cacheState.hotDirty) || needColdWrite || !fs.existsSync(hotCacheFile);

        let hotOk = true;
        let coldOk = true;
        if (needHotWrite) {
          hotOk = await writeTierAtomic(hotCacheFile, hotEntries);
          if (hotOk) cacheState.hotDirty = false;
        }
        if (needColdWrite) {
          if (coldCount > 0) {
            coldOk = await writeTierAtomic(coldCacheFile, coldEntries);
          } else {
            await fs.promises.unlink(coldCacheFile).catch(() => {});
            coldOk = true;
          }
          if (coldOk) cacheState.coldDirty = false;
        }
        if (hotOk && coldOk && fs.existsSync(legacyCacheFile)) {
          await fs.promises.unlink(legacyCacheFile).catch(() => {});
        }
      } while (cacheState.flushPending);
    } finally {
      cacheState.flushInFlight = false;
    }
  }

  async function executeQuery({
    maxDays = 365,
    force = false,
    channel: reqChannel = channel,
    conversationsDir: reqConvDir = conversationsDir,
    cliConversationsDir: reqCliConvDir = cliConversationsDir,
    scope = 'all',
    dates = [],
    nowSec = Math.floor(Date.now() / 1000)
  } = {}) {
    const DatabaseSync = await ensureSqliteDatabaseSync();
    if (!DatabaseSync) {
      throw new Error('Node.js >= 22.13.0 with built-in node:sqlite is required for Token Analytics');
    }

    const t0 = performance.now();
    await loadDiskCacheIfNeeded(force);
    let sliceStartMs = performance.now();
    const normScope = taNormalizeScope(scope);
    const normDates = taNormalizeDatesFilter(dates);
    const dateFilterSet = normDates.length > 0 ? new Set(normDates) : null;

    const appConvDir = resolveConversationsDir({ conversationsDir: reqConvDir, channel: reqChannel });
    const rawCliConvDir = resolveCliConversationsDir({
      cliConversationsDir: reqCliConvDir,
      configPath: resolvedConfigPath,
      conversationsDir: reqConvDir
    });
    const cliConvDir =
      rawCliConvDir && path.resolve(rawCliConvDir) !== path.resolve(appConvDir) ? rawCliConvDir : '';

    const storeDefs = [{ store: 'app', convDir: appConvDir }];
    if (cliConvDir) storeDefs.push({ store: 'cli', convDir: cliConvDir });

    const summariesByStore = new Map();
    const dbCandidateByKey = new Map();
    const activePaths = new Set();
    const storeCounts = { all: 0, app: 0, cli: 0 };

    let statIter = 0;
    for (const def of storeDefs) {
      const dirExists = Boolean(def.convDir && fs.existsSync(def.convDir));
      const storeSummaries = dirExists
        ? loadSummariesCached(DatabaseSync, path.join(path.dirname(def.convDir), 'conversation_summaries.db'), force)
        : new Map();
      summariesByStore.set(def.store, storeSummaries);
      if (!dirExists) continue;

      let entries = [];
      try {
        entries = fs.readdirSync(def.convDir).filter((name) => name.endsWith('.db'));
        entries.sort((a, b) => {
          const sa = storeSummaries.get(a.slice(0, -3))?.lastModifiedSec || 0;
          const sb = storeSummaries.get(b.slice(0, -3))?.lastModifiedSec || 0;
          return sb - sa || a.localeCompare(b);
        });
      } catch {}

      for (const fileName of entries) {
        const dbPath = path.join(def.convDir, fileName);
        const sigInfo = getDbStatByPath(dbPath);
        if (sigInfo) {
          activePaths.add(dbPath);
          storeCounts[def.store] += 1;
          storeCounts.all += 1;
          if (normScope === 'all' || normScope === def.store) {
            const cid = path.basename(fileName, '.db');
            const candKey = `${def.store}\x00${cid}`;
            dbCandidateByKey.set(candKey, { dbPath, sigInfo, store: def.store });
          }
        }
        statIter += 1;
        if (statIter % 80 === 0 && performance.now() - sliceStartMs >= 16) {
          await yieldEventLoop();
          sliceStartMs = performance.now();
        }
      }
    }

    const parsedDbs = [];
    const failedDbs = [];
    let cacheHits = 0;
    let cacheMisses = 0;
    let missesSinceYield = 0;
    const hotCutoffMs = Date.now() - TA_HOT_WINDOW_MS;

    const dbEntries = [...dbCandidateByKey.values()].sort(
      (a, b) => (b.sigInfo.mtimeMs || 0) - (a.sigInfo.mtimeMs || 0) || a.dbPath.localeCompare(b.dbPath)
    );
    for (const { dbPath, sigInfo, store } of dbEntries) {
      const cached = force !== 'hard' ? dbCache.get(dbPath) : null;
      if (cached && cached.sig === sigInfo.sig) {
        if (!cached.mtimeMs && sigInfo.mtimeMs) {
          cached.mtimeMs = sigInfo.mtimeMs;
        }
        cacheHits += 1;
        parsedDbs.push({ store, parsed: cached.parsed });
        continue;
      }

      cacheMisses += 1;
      missesSinceYield += 1;
      const rawResult = taParseConversationDetailDb(DatabaseSync, dbPath, sigInfo, force !== 'hard' ? cached : null);
      if (rawResult.ok) {
        const { _inc, ...compactParsed } = rawResult;
        const mtimeMs = sigInfo.mtimeMs || 0;
        const keepInc = _inc && Date.now() - mtimeMs < 86400000 ? _inc : null;
        const wasCold = Boolean(cached && cached.mtimeMs > 0 && cached.mtimeMs < hotCutoffMs);
        dbCache.set(dbPath, { sig: sigInfo.sig, mtimeMs, parsed: compactParsed, _inc: keepInc });
        if (mtimeMs > 0 && mtimeMs < hotCutoffMs) {
          cacheState.coldDirty = true;
        } else {
          cacheState.hotDirty = true;
          if (wasCold) cacheState.coldDirty = true;
        }
        parsedDbs.push({ store, parsed: compactParsed });
      } else if (cached?.parsed) {
        parsedDbs.push({ store, parsed: cached.parsed });
      } else {
        failedDbs.push({ dbId: rawResult.dbId, error: rawResult.error });
      }

      if (missesSinceYield >= 8 || performance.now() - sliceStartMs >= 16) {
        await yieldEventLoop();
        sliceStartMs = performance.now();
        missesSinceYield = 0;
      }
    }

    let prunedCount = 0;
    const managedPrefixes = storeDefs
      .filter((def) => def.convDir)
      .map((def) => (def.convDir.endsWith(path.sep) ? def.convDir : `${def.convDir}${path.sep}`));
    for (const [oldPath, oldItem] of Array.from(dbCache.entries())) {
      if (managedPrefixes.some((p) => oldPath.startsWith(p)) && !activePaths.has(oldPath)) {
        if (oldItem && oldItem.mtimeMs > 0 && oldItem.mtimeMs < hotCutoffMs) {
          cacheState.coldDirty = true;
        } else {
          cacheState.hotDirty = true;
        }
        dbCache.delete(oldPath);
        prunedCount += 1;
      }
    }
    if (cacheMisses > 0 || prunedCount > 0 || force === 'hard' || cacheState.coldDirty || cacheState.hotDirty) {
      await flushDiskCache();
    }

    const { raw: userPricingRaw, entries: userPricingEntries } = loadUserPricing();
    const cutoffSec = maxDays > 0 && maxDays < 36500 ? nowSec - maxDays * 86400 : 0;
    const rawMetaById = new Map();
    for (const { store, parsed } of parsedDbs) {
      const id = parsed.dbId;
      if (rawMetaById.has(id) && store === 'cli') continue;
      const summaries = summariesByStore.get(store) || new Map();
      const sum = summaries.get(id);
      const trajectoryType = Number(parsed.trajMeta.trajectoryType || 0);
      const isSideQuestion = trajectoryType === 22;
      const forkParentId = parsed.trajMeta.forkParentId || parsed.trajMeta.firstForeignCascadeId || '';
      const baseParentId = sum?.parentId || parsed.trajMeta.parentId || '';
      const parentId = baseParentId || (isSideQuestion ? forkParentId : '');
      const rawRoot = parsed.trajMeta.rootId || '';
      const agentName = sum?.agentName || parsed.trajMeta.subagentType || '';
      const isSubagent =
        !isSideQuestion &&
        Boolean((sum && sum.nestingDepth > 0) || baseParentId || agentName || (rawRoot && rawRoot !== id));
      rawMetaById.set(id, {
        id,
        store,
        title: sum?.title || '',
        sideQuestionTitle: parsed.trajMeta.sideQuestionTitle || '',
        source: sum?.source || (store === 'cli' ? 'cli' : 'desktop'),
        agentName,
        parentId,
        rawRoot,
        isSubagent,
        isSideQuestion,
        proj: taNormalizeProjectInfo(
          sum?.workspaceUris || parsed.trajMeta.workspaceUri || '',
          sum?.projectId || parsed.trajMeta.projectId || ''
        ),
        parsed
      });
    }

    const resolveRootId = (id) => {
      const seen = new Set();
      let cur = id;
      while (cur && !seen.has(cur)) {
        seen.add(cur);
        const m = rawMetaById.get(cur);
        if (!m) break;
        if (m.parentId && rawMetaById.has(m.parentId) && m.parentId !== cur) {
          cur = m.parentId;
          continue;
        }
        if (m.rawRoot && rawMetaById.has(m.rawRoot) && m.rawRoot !== cur) {
          cur = m.rawRoot;
          continue;
        }
        return cur;
      }
      const m = rawMetaById.get(id);
      return m?.parentId || m?.rawRoot || id;
    };

    const resolvedMetaById = new Map();
    const projectRegistry = new Map();
    for (const [id, m] of rawMetaById.entries()) {
      const rootId = resolveRootId(id);
      const proj =
        m.proj.key === '__none__' && rootId !== id && rawMetaById.has(rootId) ? rawMetaById.get(rootId).proj : m.proj;
      let reg = projectRegistry.get(proj.key);
      if (!reg) {
        reg = { key: proj.key, path: proj.path, isTemp: proj.isTemp, votes: new Map() };
        projectRegistry.set(proj.key, reg);
      }
      reg.votes.set(proj.rawBasename, (reg.votes.get(proj.rawBasename) || 0) + 1);
      if (!reg.path && proj.path) reg.path = proj.path;

      let fallbackTitle = `会话 ${id.slice(0, 8)}`;
      if (m.isSideQuestion) {
        const sqText = m.sideQuestionTitle || `支线提问 (${id.slice(0, 8)})`;
        fallbackTitle = rootId === id ? `[/btw] ${sqText}` : sqText;
      } else if (m.isSubagent) {
        fallbackTitle = `${m.agentName || 'subagent'} 子任务 (${id.slice(0, 8)})`;
      }

      resolvedMetaById.set(id, {
        id,
        store: m.store,
        title: m.title || fallbackTitle,
        source: m.source,
        agentName: m.agentName,
        parentId: m.parentId || ((m.isSubagent || m.isSideQuestion) && rootId !== id ? rootId : ''),
        rootId,
        isSubagent: m.isSubagent,
        isSideQuestion: m.isSideQuestion,
        projectKey: proj.key,
        parsed: m.parsed
      });
    }

    const projects = [...projectRegistry.values()]
      .map((p) => {
        let name = p.key;
        if (p.key === '__none__') name = '未绑定项目';
        else if (p.key === '__tmp__') name = '临时目录 (/tmp)';
        else {
          const best = [...p.votes.entries()].sort(
            (a, b) =>
              b[1] - a[1] ||
              (/^[A-Z]/.test(b[0]) ? 1 : 0) - (/^[A-Z]/.test(a[0]) ? 1 : 0) ||
              a[0].localeCompare(b[0])
          )[0];
          name = best?.[0] || p.key;
        }
        return { key: p.key, name, path: p.path, isTemp: p.isTemp };
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
    const projNameByKey = new Map(projects.map((p) => [p.key, p.name]));

    const factsMap = new Map();
    const conversations = {};
    const dailyMap = new Map();
    const seenRequestIds = new Set();
    const metaPriority = (m) => (m.isSideQuestion ? 2 : m.isSubagent ? 1 : 0);
    const orderedMetas = [...resolvedMetaById.values()].sort(
      (a, b) => metaPriority(a) - metaPriority(b) || a.id.localeCompare(b.id)
    );
    let totalCalls = 0;

    for (const meta of orderedMetas) {
      const windowCalls = [];
      for (const c of meta.parsed.calls) {
        if (c.reqId) {
          if (seenRequestIds.has(c.reqId)) continue;
          seenRequestIds.add(c.reqId);
        }
        if (cutoffSec > 0 && c.ts < cutoffSec) continue;
        const dateStr = taToLocalDateString(c.ts || meta.parsed.mtimeSec);
        if (dateFilterSet && !dateFilterSet.has(dateStr)) continue;
        windowCalls.push({ c, date: dateStr });
      }
      if (windowCalls.length === 0) continue;

      let lastTs = 0;
      const modelSet = new Set();
      for (const { c, date } of windowCalls) {
        totalCalls += 1;
        if (c.ts > lastTs) lastTs = c.ts;
        modelSet.add(c.model);

        const callIsSubagent = !meta.isSideQuestion && (meta.isSubagent || Boolean(c.subagentType));
        const rawSubType =
          c.subagentType === 'worker' && meta.agentName ? meta.agentName : c.subagentType || meta.agentName;
        const subagentType = callIsSubagent ? rawSubType || 'subagent' : '';
        const scenario = taResolveCallScenario(c.baseScenario, callIsSubagent, meta.source);
        const fKey = `${date}\x00${meta.id}\x00${meta.store}\x00${c.model}\x00${c.pool}\x00${scenario}\x00${subagentType}`;
        let fact = factsMap.get(fKey);
        if (!fact) {
          fact = {
            date,
            cid: meta.id,
            store: meta.store,
            model: c.model,
            pool: c.pool,
            scenario,
            subagentType,
            calls: 0,
            inTok: 0,
            cacheRead: 0,
            outTok: 0,
            thinkTok: 0,
            respTok: 0,
            total: 0,
            weighted: 0,
            billable: 0
          };
          factsMap.set(fKey, fact);
        }
        fact.calls += 1;
        fact.inTok += c.inTok;
        fact.cacheRead += c.cacheRead;
        fact.outTok += c.outTok;
        fact.thinkTok += c.thinkTok;
        fact.respTok += c.respTok;
        fact.total += c.total;
        fact.weighted += c.weighted;
        fact.billable += c.billable;

        let dAcc = dailyMap.get(date);
        if (!dAcc) {
          dAcc = { date, calls: 0, inTok: 0, cacheRead: 0, outTok: 0, total: 0, weighted: 0, billable: 0, costUsd: 0 };
          dailyMap.set(date, dAcc);
        }
        dAcc.calls += 1;
        dAcc.inTok += c.inTok;
        dAcc.cacheRead += c.cacheRead;
        dAcc.outTok += c.outTok;
        dAcc.total += c.total;
        dAcc.weighted += c.weighted;
        dAcc.billable += c.billable;
      }

      conversations[meta.id] = {
        id: meta.id,
        store: meta.store,
        title: meta.title,
        projectKey: meta.projectKey,
        projectName: projNameByKey.get(meta.projectKey) || '未绑定项目',
        source: meta.source,
        isSubagent: meta.isSubagent,
        isSideQuestion: meta.isSideQuestion,
        agentName: meta.agentName,
        parentId: meta.parentId,
        rootId: meta.rootId,
        lastTs,
        models: [...modelSet]
      };
    }

    const facts = [...factsMap.values()].map((fact) => {
      const cost = taEstimateFactCost(fact, userPricingEntries);
      const dAcc = dailyMap.get(fact.date);
      if (dAcc) dAcc.costUsd += cost.costUsd;
      return {
        ...fact,
        inCostUsd: cost.inCostUsd,
        cacheCostUsd: cost.cacheCostUsd,
        outCostUsd: cost.outCostUsd,
        costUsd: cost.costUsd,
        approx: cost.approx
      };
    });
    facts.sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : b.weighted - a.weighted));

    const usedProjectKeys = new Set(Object.values(conversations).map((c) => c.projectKey));
    const activeProjects = projects.filter((p) => usedProjectKeys.has(p.key));

    return {
      version: 1,
      schemaRev: TA_CACHE_SCHEMA_REV,
      generatedAt: new Date(nowSec * 1000).toISOString(),
      nowSec,
      defaultMetric: 'weighted',
      scope: normScope,
      selectedDates: normDates,
      elapsedMs: Number((performance.now() - t0).toFixed(2)),
      stats: {
        dbCount: dbEntries.length,
        scannedDbs: parsedDbs.length,
        failedDbs: failedDbs.length,
        totalCalls,
        conversationCount: Object.keys(conversations).length,
        projectCount: activeProjects.length,
        cacheHits,
        cacheMisses,
        storeCounts,
        hasCliStore: storeCounts.cli > 0
      },
      pricing: {
        hasCustomPricing: userPricingEntries.length > 0,
        overrides: userPricingRaw || null
      },
      projects: activeProjects,
      conversations,
      facts,
      dailySummary: [...dailyMap.values()].sort((a, b) => a.date.localeCompare(b.date))
    };
  }

  function queryTokenAnalytics(opts = {}) {
    const normScope = taNormalizeScope(opts.scope);
    const normDates = taNormalizeDatesFilter(opts.dates);
    const key = `${opts.channel || channel}|${opts.conversationsDir || conversationsDir}|${opts.cliConversationsDir || cliConversationsDir}|${opts.maxDays || 365}|${normScope}|${normDates.join(',')}`;
    if (!opts.force && inFlightPromise && inFlightKey === key) {
      return inFlightPromise;
    }
    const prev = inFlightPromise;
    const run = (async () => {
      if (prev) {
        try {
          await prev;
        } catch {}
      }
      return executeQuery({ ...opts, scope: normScope, dates: normDates });
    })();
    inFlightKey = key;
    inFlightPromise = run;
    run
      .finally(() => {
        if (inFlightPromise === run) {
          inFlightPromise = null;
          inFlightKey = '';
        }
      })
      .catch(() => {});
    return run;
  }

  function getExternalCliStatus(opts = {}) {
    return readExternalCliStateSnapshot({
      stateFile: opts.stateFile || extCliStateFile,
      now: opts.now,
      pidAliveFn: opts.pidAliveFn
    });
  }

  return {
    dataDir: resolvedDataDir,
    hotCacheFile,
    coldCacheFile,
    queryTokenAnalytics,
    getExternalCliStatus,
    flushDiskCache
  };
}

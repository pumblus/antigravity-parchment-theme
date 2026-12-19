#!/usr/bin/env node
/**
 * antigravity-parchment-theme · CDP Theme & Live Metrics Daemon (core/daemon.mjs)
 *
 * 架构特性（精简版 v6.3.19-eric.2 · macOS 专用 · AGY Plugin Sidecar + MCP App 托管）：
 * 1. 动态 Node 分级：
 *    - Node >= 22.0：昼夜双模式主题（暖纸浅色 + 暖墨深色）、Anthropic 三族字体、单层扁平输入框、扩展汉化（含 Electron 原生右键菜单跨隔离世界免 GC 汉化）、宿主隔离、Browser 级 CDP 事件发现与在线快路径、死锁修复与 Swarm 适配。
 *    - Node >= 22.13：动态 `await import('node:sqlite')` 解锁原生上下文小窗实时性能指标（单库 `gen_metadata` O(1) 增量尾行解析）；「Token 消耗分析」由独立官方 MCP App 提供。
 * 2. 模块化与热重载：
 *    - 周期性检测 `user/config.json`、`user/custom.css`、`user/i18n.override.json`、`user/custom.js` 的 mtime，
 *      用户或对方 Agent 修改 `user/` 层后 2.5 秒内自动重新构建签名并热更新至所有打开的 Antigravity 窗口。
 * 3. 双通道同进程共生：
 *    - 默认 `channel: "auto"` 同时探测 Stable 与 Insiders 调试端口（亦可通过 `--channel stable|insiders` 锁定单通道）。
 * 4. 安全模式隔离：
 *    - 支持 `--safe-mode` 启动参数，一键绕过 `user/` 改装层，仅加载 `core/` 黄金内核用于故障定界。
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import crypto from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const CORE_DIR = path.join(ROOT_DIR, 'core');
const USER_DIR = path.join(ROOT_DIR, 'user');
const CACHE_DIR = path.join(ROOT_DIR, '.cache');

// ============================================================================
// 0. 动态探测 node:sqlite（Node >= 22.13 自动解锁，低版本优雅降级）
// ============================================================================
let DatabaseSync = null;
try {
  const sqliteMod = await import('node:sqlite').catch(() => null);
  if (sqliteMod && typeof sqliteMod.DatabaseSync === 'function') {
    DatabaseSync = sqliteMod.DatabaseSync;
  }
} catch {
  DatabaseSync = null;
}

// ============================================================================
// 1. CLI 参数解析（同时兼容 --flag value 与 --flag=value）与跨平台路径探测
// ============================================================================
const args = process.argv.slice(2);
const hasFlag = (f) => args.some((a) => a === f || a.startsWith(f + '='));
function getArg(flag, fallback = null) {
  for (let i = 0; i < args.length; i++) {
    if (args[i] === flag && i + 1 < args.length) return args[i + 1];
    if (args[i].startsWith(flag + '=')) return args[i].slice(flag.length + 1);
  }
  return fallback;
}

const SAFE_MODE = hasFlag('--safe-mode');
const FORCE_CLEANUP = hasFlag('--cleanup-only');
const RUN_ONCE = hasFlag('--once') || FORCE_CLEANUP;
const CLI_CHANNEL = getArg('--channel', null);
const IS_SIDECAR_HOSTED = Boolean(process.env.ANTIGRAVITY_SIDECAR_WEB_PORT || process.env.ANTIGRAVITY_SOURCE_METADATA);

function readJsonSafe(filePath, fallback = {}) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function readTextSafe(filePath, fallback = '') {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return fallback;
  }
}

function getFileMtimeSig(filePath) {
  try {
    const st = fs.statSync(filePath, { throwIfNoEntry: false });
    return st ? `${st.mtimeMs}:${st.size}` : '0:0';
  } catch {
    return '0:0';
  }
}

function resolveChannelPaths(singleChannel = 'stable', userCfg = {}) {
  const home = os.homedir();
  const isInsiders = singleChannel === 'insiders';
  const appDirName = isInsiders ? 'Antigravity - Insiders' : 'Antigravity';
  const geminiSubDir = isInsiders ? '.gemini/antigravity-insiders' : '.gemini/antigravity';
  const defaultPortFile = path.join(home, 'Library', 'Application Support', appDirName, 'DevToolsActivePort');

  const defaultConvDir = path.join(home, geminiSubDir, 'conversations');
  const dotDir = path.join(home, isInsiders ? '.antigravity-insiders' : '.antigravity');
  const argvPath = path.join(dotDir, 'argv.json');
  let fallbackPort = isInsiders ? 9223 : 9222;
  try {
    if (fs.existsSync(argvPath)) {
      const stripped = fs
        .readFileSync(argvPath, 'utf8')
        .replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
      const m = stripped.match(/"remote-debugging-port"\s*:\s*(\d+)/);
      const parsedArgvPort = m ? parseInt(m[1], 10) : 0;
      if (Number.isInteger(parsedArgvPort) && parsedArgvPort > 0 && parsedArgvPort <= 65535) {
        fallbackPort = parsedArgvPort;
      }
    }
  } catch {}

  const portFile = getArg('--port-file', userCfg.portFile || defaultPortFile);
  const channelInstalled =
    fs.existsSync(portFile) || fs.existsSync(path.dirname(defaultPortFile)) || fs.existsSync(dotDir);
  const explicitConvDir = getArg('--conversations-dir', userCfg.conversationsDir || '');
  const primaryConvDir = explicitConvDir || defaultConvDir;
  const cliConvDir =
    typeof userCfg.cliConversationsDir === 'string'
      ? userCfg.cliConversationsDir
      : explicitConvDir
        ? ''
        : path.join(home, '.gemini', 'antigravity-cli', 'conversations');

  const rawFallbackPort = Number(userCfg.fallbackPort);
  const rawPort = Number(userCfg.port);
  const customFallbackPort =
    Number.isInteger(rawFallbackPort) && rawFallbackPort > 0 && rawFallbackPort <= 65535
      ? rawFallbackPort
      : Number.isInteger(rawPort) && rawPort > 0 && rawPort <= 65535
        ? rawPort
        : 0;

  return {
    channel: singleChannel,
    portFile,
    geminiSubDir,
    explicitConvDir: Boolean(explicitConvDir),
    fallbackPort: customFallbackPort || fallbackPort,
    channelInstalled,
    conversationsDir: primaryConvDir,
    cliConversationsDir: cliConvDir
  };
}

function resolveActiveChannelEndpoints(channelMode = 'auto', userCfg = {}) {
  const explicitPortFile = getArg('--port-file', userCfg.portFile || '');
  if (explicitPortFile) {
    const ch = channelMode === 'insiders' ? 'insiders' : 'stable';
    return [resolveChannelPaths(ch, userCfg)];
  }
  if (channelMode === 'stable') {
    return [resolveChannelPaths('stable', userCfg)];
  }
  if (channelMode === 'insiders') {
    return [resolveChannelPaths('insiders', userCfg)];
  }
  // 'auto' 或 'both'：同时轮询 Stable 与 Insiders 两个通道，互不抢占
  return [resolveChannelPaths('stable', userCfg), resolveChannelPaths('insiders', userCfg)];
}

// ============================================================================
// 2. 动态构建注入载荷（支持 core/ + user/ 实时合并与热更新签名）
// ============================================================================
const BASE_VERSION = '20261219-v6.3.19-eric.2';
let cachedBundleSig = '';
let cachedInjectScript = '';
let cachedIframeInjectScript = '';
let cachedPatchVersion = '';
let metricsConfigEpoch = 0;
const lastBestEffortPayloadCache = new Map(); // initialized before the first bundle rebuild
const metricsCache = new Map(); // dbPath -> { sig, payload }
const incrementalMetricsMap = new Map(); // dbPath -> { rowCount, maxIdx, userStepsCount, lastUserStepIdx, items, validItems, totalIn, totalCache, totalOut, totalThink, totalResp }
const MAX_METRICS_CACHE_SIZE = 30;

function setMetricsCache(dbPath, entry) {
  if (metricsCache.has(dbPath)) metricsCache.delete(dbPath);
  metricsCache.set(dbPath, entry);
  if (metricsCache.size > MAX_METRICS_CACHE_SIZE) {
    const oldestKey = metricsCache.keys().next().value;
    if (oldestKey) {
      metricsCache.delete(oldestKey);
      incrementalMetricsMap.delete(oldestKey);
    }
  }
}

function setIncrementalMetrics(dbPath, state) {
  if (incrementalMetricsMap.has(dbPath)) incrementalMetricsMap.delete(dbPath);
  incrementalMetricsMap.set(dbPath, state);
  if (incrementalMetricsMap.size > MAX_METRICS_CACHE_SIZE) {
    const oldestKey = incrementalMetricsMap.keys().next().value;
    if (oldestKey) incrementalMetricsMap.delete(oldestKey);
  }
}

let activeConfig = {
  enabled: true,
  channel: 'auto',
  preset: 'high-contrast',
  installedLocale: 'zh-CN',
  contextLimit: 256000,
  contextLimitOverride: 0,
  modules: {
    theme: true,
    themeColors: true,
    editorialCss: true,
    i18n: true,
    metrics: true,
    composerWaxSeal: true,
    perfShield: true,
    perfShieldContain: false,
    cdpAutoRelaunch: true,
    deadlockHealer: true,
    zoomShortcuts: true,
    cdpEventDiscovery: true,
    customCss: true,
    customJs: true
  },
  themeVars: {},
  allowedOrigins: [
    'http://127.0.0.1',
    'https://127.0.0.1',
    'http://localhost',
    'https://localhost',
    'vscode-file://',
    'plugin://swarm--'
  ],
  endpoints: []
};

function normalizeOverrideDict(rawObj) {
  if (!rawObj || typeof rawObj !== 'object') return {};
  const source = rawObj.exact && typeof rawObj.exact === 'object' ? rawObj.exact : rawObj;
  const clean = {};
  for (const [k, v] of Object.entries(source)) {
    if (k.startsWith('_')) continue;
    if (typeof v === 'string') {
      clean[k] = v;
    }
  }
  return clean;
}

const HOST_CONFIG_PATH = path.join(os.homedir(), '.gemini', 'config', 'config.json');
let cachedHostCfgFileSig = '';
let cachedHostThemeMode = null;
let cfgWriteSeq = 0;

function normalizeUiLangValue(rawVal) {
  const s = String(rawVal || '').trim().toLowerCase();
  if (s === 'en' || s === 'en-us' || s === 'english' || s === 'off' || s === 'false' || s === '0') {
    return 'en';
  }
  return 'target';
}

function broadcastUiLangToTargets(rawUiLang, excludeTargetId = null) {
  if (!activeConfig.enabled) return;
  const normLang = normalizeUiLangValue(rawUiLang);
  const wantI18n = normLang !== 'en';
  if (activeConfig.modules && typeof activeConfig.modules === 'object') {
    activeConfig.modules.i18n = wantI18n;
    metricsConfigEpoch += 1;
  }
  const expr = `window.__ag_set_host_ui_lang && window.__ag_set_host_ui_lang(${JSON.stringify(normLang)})`;
  const tasks = [];
  for (const [id, entry] of attachedTargets.entries()) {
    if (!entry?.hostConfirmed) continue;
    if (entry.updateNewDocScript) {
      tasks.push(entry.updateNewDocScript().catch(() => {}));
    }
    if (!excludeTargetId || id !== excludeTargetId) {
      if (entry.send) {
        tasks.push(entry.send('Runtime.evaluate', { expression: expr, returnByValue: false }).catch(() => {}));
      }
    }
    if (entry.type !== 'iframe') {
      if (wantI18n && entry.ensurePreloadContextMenuHook) {
        tasks.push(entry.ensurePreloadContextMenuHook().catch(() => {}));
      } else if (!wantI18n && entry.removePreloadContextMenuHook) {
        tasks.push(entry.removePreloadContextMenuHook().catch(() => {}));
      }
      if (entry.syncMetricsForSession) {
        tasks.push(entry.syncMetricsForSession(true).catch(() => {}));
      }
    }
  }
  if (tasks.length > 0) {
    void Promise.allSettled(tasks);
  }
}

function persistUiLangToUserConfig(rawUiLang, skipNewDocSync = false) {
  if (SAFE_MODE) return false;
  const normLang = normalizeUiLangValue(rawUiLang);
  const wantI18n = normLang !== 'en';
  const cfgPath = path.join(USER_DIR, 'config.json');
  const tmpPath = `${cfgPath}.tmp-${process.pid}-ul-${++cfgWriteSeq}`;
  try {
    fs.mkdirSync(USER_DIR, { recursive: true });
    let currentObj = {};
    if (fs.existsSync(cfgPath)) {
      let parsed = null;
      try {
        const rawText = fs.readFileSync(cfgPath, 'utf8').replace(/^\uFEFF/, '');
        parsed = JSON.parse(rawText);
      } catch {
        return false;
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return false;
      }
      currentObj = parsed;
    }
    const curModules =
      currentObj.modules && typeof currentObj.modules === 'object' && !Array.isArray(currentObj.modules)
        ? currentObj.modules
        : {};
    if (curModules.i18n === wantI18n && 'i18n' in curModules) {
      return true;
    }
    const nextModules = Object.assign({ i18n: wantI18n }, curModules, { i18n: wantI18n });
    const updatedObj = {};
    let inserted = false;
    for (const [k, v] of Object.entries(currentObj)) {
      if (k === 'modules') {
        updatedObj.modules = nextModules;
        inserted = true;
      } else {
        updatedObj[k] = v;
      }
    }
    if (!inserted) {
      updatedObj.modules = nextModules;
    }
    fs.writeFileSync(tmpPath, `${JSON.stringify(updatedObj, null, 2)}\n`, 'utf8');
    fs.renameSync(tmpPath, cfgPath);
    if (rebuildBundleIfNeeded({ fromUiPersist: true }) && !skipNewDocSync) {
      const tasks = [];
      for (const [, entry] of attachedTargets.entries()) {
        if (entry?.hostConfirmed && entry.updateNewDocScript) {
          tasks.push(entry.updateNewDocScript().catch(() => {}));
        }
      }
      if (tasks.length > 0) void Promise.allSettled(tasks);
    }
    return true;
  } catch {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {}
    return false;
  }
}

// ============================================================================
// 2.2 命令行升级锁让步守卫（防止 install.mjs upgrade Stage B 覆盖竞态）
// ============================================================================
const UPDATE_UPGRADE_LOCK_FILE = path.join(CACHE_DIR, 'upgrade.lock');

function getProcessBaseVersion() {
  const cleaned = String(BASE_VERSION || '').replace(/-(?:stable|insiders|disabled)(?:-.*)?$/i, '');
  const m = cleaned.match(/(\d+\.\d+\.\d+(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?)/);
  return m ? m[1] : '6.3.17-eric.1';
}

function isDiskCoreVersionMismatched() {
  if (RUN_ONCE || SAFE_MODE) return false;
  try {
    const manifest = readJsonSafe(path.join(CORE_DIR, 'manifest.json'), null);
    const diskVer = manifest && typeof manifest.version === 'string' ? manifest.version.trim().replace(/^v/i, '') : '';
    const procVer = getProcessBaseVersion();
    return Boolean(diskVer && procVer && diskVer !== procVer);
  } catch {
    return false;
  }
}

function readActiveUpgradeLock() {
  try {
    if (!fs.existsSync(UPDATE_UPGRADE_LOCK_FILE)) return { active: false, pid: 0, phase: '', startedAtMs: 0 };
    const parsed = JSON.parse(fs.readFileSync(UPDATE_UPGRADE_LOCK_FILE, 'utf8'));
    const pid = Number(parsed?.pid || 0);
    const startedAt = Number(parsed?.startedAtMs || 0);
    if (!pid || pid <= 0 || (startedAt > 0 && Date.now() - startedAt > 10 * 60 * 1000)) {
      return { active: false, pid: 0, phase: '', startedAtMs: 0 };
    }
    try {
      process.kill(pid, 0);
    } catch (err) {
      if (!err || err.code !== 'EPERM') return { active: false, pid: 0, phase: '', startedAtMs: 0 };
    }
    return {
      active: true,
      pid,
      phase: typeof parsed?.phase === 'string' ? parsed.phase : 'upgrade',
      startedAtMs: Number.isFinite(startedAt) && startedAt > 0 ? startedAt : 0
    };
  } catch {
    return { active: false, pid: 0, phase: '', startedAtMs: 0 };
  }
}

function readHostThemeMode() {
  const fileSig = getFileMtimeSig(HOST_CONFIG_PATH);
  if (fileSig === cachedHostCfgFileSig) {
    return cachedHostThemeMode;
  }
  cachedHostCfgFileSig = fileSig;
  if (fileSig === '0:0') {
    cachedHostThemeMode = null;
    return null;
  }
  try {
    const hostCfg = readJsonSafe(HOST_CONFIG_PATH, {});
    const raw = String(hostCfg?.userSettings?.themeMode || '').toUpperCase();
    if (raw === 'THEME_MODE_DARK') cachedHostThemeMode = 'dark';
    else if (raw === 'THEME_MODE_LIGHT') cachedHostThemeMode = 'light';
    else if (raw === 'THEME_MODE_INHERIT') cachedHostThemeMode = 'inherit';
    else cachedHostThemeMode = null;
  } catch {
    cachedHostThemeMode = null;
  }
  return cachedHostThemeMode;
}

// ============================================================================
// 2.5 Blink CSS 选择器分桶编译器（消除右端裸 :is() 退化入 universal_rules_ 全局桶）
// ============================================================================
function splitCssTopLevel(str, sepChar) {
  const out = [];
  let cur = '';
  let p = 0;
  let b = 0;
  let q = '';
  for (let i = 0; i < str.length; i++) {
    const c = str[i];
    if (q) {
      cur += c;
      if (c === '\\' && i + 1 < str.length) cur += str[++i];
      else if (c === q) q = '';
      continue;
    }
    if (c === '"' || c === "'") {
      q = c;
      cur += c;
      continue;
    }
    if (c === '(') p++;
    else if (c === ')') p = Math.max(0, p - 1);
    else if (c === '[') b++;
    else if (c === ']') b = Math.max(0, b - 1);
    if (c === sepChar && p === 0 && b === 0) {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
      continue;
    }
    cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function consumeCssEscapedIdent(sel, startIdx, permitSlash = false) {
  let i = startIdx;
  const n = sel.length;
  while (i < n) {
    const ch = sel[i];
    if (ch === '\\') {
      i++;
      if (i < n && /[0-9a-fA-F]/.test(sel[i])) {
        let hexCount = 0;
        while (i < n && hexCount < 6 && /[0-9a-fA-F]/.test(sel[i])) {
          i++;
          hexCount++;
        }
        if (i < n && /\s/.test(sel[i])) i++;
      } else if (i < n) {
        i++;
      }
      continue;
    }
    const code = sel.charCodeAt(i);
    if (code >= 128 || /[a-zA-Z0-9_-]/.test(ch) || (permitSlash && ch === '/')) {
      i++;
      continue;
    }
    break;
  }
  return i;
}

function maxSpecificityOfSelectorList(listText) {
  const subs = splitCssTopLevel(listText, ',');
  let maxS = [0, 0, 0];
  for (const sub of subs) {
    const sp = calcCssSpecificity(sub);
    if (
      sp[0] > maxS[0] ||
      (sp[0] === maxS[0] && sp[1] > maxS[1]) ||
      (sp[0] === maxS[0] && sp[1] === maxS[1] && sp[2] > maxS[2])
    ) {
      maxS = sp;
    }
  }
  return maxS;
}

function calcCssSpecificity(sel) {
  let a = 0;
  let b = 0;
  let c = 0;
  let i = 0;
  const n = sel.length;
  while (i < n) {
    const ch = sel[i];
    if (/\s|>|\+|~|\*/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '#') {
      a++;
      i = consumeCssEscapedIdent(sel, i + 1, false);
      continue;
    }
    if (ch === '.') {
      b++;
      i = consumeCssEscapedIdent(sel, i + 1, true);
      continue;
    }
    if (ch === '[') {
      b++;
      i++;
      let q = '';
      while (i < n) {
        if (q) {
          if (sel[i] === '\\') i += 2;
          else {
            if (sel[i] === q) q = '';
            i++;
          }
          continue;
        }
        if (sel[i] === '"' || sel[i] === "'") {
          q = sel[i];
          i++;
          continue;
        }
        if (sel[i] === ']') {
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    if (ch === ':' && sel[i + 1] === ':') {
      c++;
      i += 2;
      let peName = '';
      while (i < n && /[a-zA-Z0-9_-]/.test(sel[i])) peName += sel[i++];
      if (sel[i] === '(') {
        let depth = 1;
        i++;
        let inner = '';
        let q = '';
        while (i < n && depth > 0) {
          const cc = sel[i];
          if (q) {
            inner += cc;
            if (cc === '\\' && i + 1 < n) inner += sel[++i];
            else if (cc === q) q = '';
            i++;
            continue;
          }
          if (cc === '"' || cc === "'") {
            q = cc;
            inner += cc;
            i++;
            continue;
          }
          if (cc === '(') depth++;
          else if (cc === ')') {
            depth--;
            if (depth === 0) {
              i++;
              break;
            }
          }
          inner += cc;
          i++;
        }
        if (peName.toLowerCase() === 'slotted') {
          const sp = calcCssSpecificity(inner);
          a += sp[0];
          b += sp[1];
          c += sp[2];
        }
      }
      continue;
    }
    if (ch === ':') {
      i++;
      let name = '';
      while (i < n && /[a-zA-Z0-9_-]/.test(sel[i])) name += sel[i++];
      const lname = name.toLowerCase();
      if (sel[i] === '(') {
        let depth = 1;
        i++;
        let inner = '';
        let q = '';
        while (i < n && depth > 0) {
          const cc = sel[i];
          if (q) {
            inner += cc;
            if (cc === '\\' && i + 1 < n) inner += sel[++i];
            else if (cc === q) q = '';
            i++;
            continue;
          }
          if (cc === '"' || cc === "'") {
            q = cc;
            inner += cc;
            i++;
            continue;
          }
          if (cc === '(') depth++;
          else if (cc === ')') {
            depth--;
            if (depth === 0) {
              i++;
              break;
            }
          }
          inner += cc;
          i++;
        }
        if (lname === 'where') {
          // 0 specificity
        } else if (lname === 'is' || lname === 'not' || lname === 'has') {
          const maxS = maxSpecificityOfSelectorList(inner);
          a += maxS[0];
          b += maxS[1];
          c += maxS[2];
        } else if (lname === 'nth-child' || lname === 'nth-last-child') {
          b++;
          const ofMatch = inner.match(/^[\s\S]*?\bof\s+([\s\S]+)$/i);
          if (ofMatch && ofMatch[1]) {
            const maxS = maxSpecificityOfSelectorList(ofMatch[1]);
            a += maxS[0];
            b += maxS[1];
            c += maxS[2];
          }
        } else {
          b++;
        }
      } else if (lname === 'before' || lname === 'after' || lname === 'first-line' || lname === 'first-letter') {
        c++;
      } else {
        b++;
      }
      continue;
    }
    if (/[a-zA-Z]/.test(ch) || sel.charCodeAt(i) >= 128 || ch === '\\') {
      c++;
      i = consumeCssEscapedIdent(sel, i, false);
      continue;
    }
    i++;
  }
  return [a, b, c];
}

function cmpCssSpecificity(s1, s2) {
  return s1[0] - s2[0] || s1[1] - s2[1] || s1[2] - s2[2];
}

function splitRightmostCompound(sel) {
  let lastBreak = -1;
  let p = 0;
  let b = 0;
  let q = '';
  for (let i = 0; i < sel.length; i++) {
    const c = sel[i];
    if (q) {
      if (c === '\\') i++;
      else if (c === q) q = '';
      continue;
    }
    if (c === '"' || c === "'") {
      q = c;
      continue;
    }
    if (c === '(') p++;
    else if (c === ')') p = Math.max(0, p - 1);
    else if (c === '[') b++;
    else if (c === ']') b = Math.max(0, b - 1);
    else if (p === 0 && b === 0 && (/\s/.test(c) || c === '>' || c === '+' || c === '~')) lastBreak = i;
  }
  if (lastBreak < 0) return { prefix: '', rightmost: sel.trim() };
  return { prefix: sel.slice(0, lastBreak + 1), rightmost: sel.slice(lastBreak + 1).trim() };
}

function hasOuterBlinkBucketAnchor(rm) {
  let stripped = '';
  let p = 0;
  let q = '';
  for (let i = 0; i < rm.length; i++) {
    const c = rm[i];
    if (q) {
      if (p === 0) stripped += c;
      if (c === '\\' && i + 1 < rm.length) {
        const nx = rm[++i];
        if (p === 0) stripped += nx;
      } else if (c === q) q = '';
      continue;
    }
    if (c === '"' || c === "'") {
      q = c;
      if (p === 0) stripped += c;
      continue;
    }
    if (c === '(') {
      p++;
      continue;
    }
    if (c === ')') {
      p = Math.max(0, p - 1);
      continue;
    }
    if (p === 0) stripped += c;
  }
  const base = stripped.replace(/::?[a-zA-Z0-9_-]+/g, '').trim();
  if (!base || base === '*') return false;
  if (/#[a-zA-Z0-9_\\-]+/.test(base)) return true;
  if (/\.[a-zA-Z0-9_\\/-]+/.test(base)) return true;
  if (/^[a-zA-Z][a-zA-Z0-9-]*/.test(base)) return true;
  const attrs = base.match(/\[[^\]]+\]/g) || [];
  if (attrs.some((attr) => !/^\[class\*=/.test(attr))) return true;
  return false;
}

function hasTopLevelCssCombinator(sel) {
  const s = sel.trim();
  let p = 0;
  let b = 0;
  let q = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '\\') i++;
      else if (c === q) q = '';
      continue;
    }
    if (c === '"' || c === "'") {
      q = c;
      continue;
    }
    if (c === '(') p++;
    else if (c === ')') p = Math.max(0, p - 1);
    else if (c === '[') b++;
    else if (c === ']') b = Math.max(0, b - 1);
    else if (p === 0 && b === 0 && (/\s/.test(c) || c === '>' || c === '+' || c === '~')) return true;
  }
  return false;
}

function makeCssSpecificityPad(da, db, dc) {
  if (da === 0 && db === 0 && dc === 0) return '';
  const tagPad = dc > 0 ? Array(dc).fill('ag-s').join(' ') : '';
  const attrPad = '#__ag_s'.repeat(da) + '.__ag_s'.repeat(db);
  return `:is(*, ${tagPad + attrPad})`;
}

function unwrapRightmostIsSelector(sel) {
  const { prefix, rightmost } = splitRightmostCompound(sel);
  if (hasOuterBlinkBucketAnchor(rightmost)) return [sel];
  if (!rightmost.startsWith(':is(')) return [sel];
  let depth = 0;
  let q = '';
  let closeIdx = -1;
  for (let i = 3; i < rightmost.length; i++) {
    const c = rightmost[i];
    if (q) {
      if (c === '\\') i++;
      else if (c === q) q = '';
      continue;
    }
    if (c === '"' || c === "'") {
      q = c;
      continue;
    }
    if (c === '(') depth++;
    else if (c === ')') {
      depth--;
      if (depth === 0) {
        closeIdx = i;
        break;
      }
    }
  }
  if (closeIdx < 0) return [sel];
  const inner = rightmost.slice(4, closeIdx);
  const suffix = rightmost.slice(closeIdx + 1);
  const branches = splitCssTopLevel(inner, ',');
  const origInnerSpec = calcCssSpecificity(`:is(${inner})`);
  const fullOrigSpec = calcCssSpecificity(sel);
  const trimmedPrefix = prefix.trim();
  const prefixSplitMatch = trimmedPrefix ? prefix.match(/^([\s\S]*?)(\s*[>+~]\s*|\s+)$/) : null;

  const expanded = [];
  const leftoverMixed = [];
  for (const br of branches) {
    if (
      (trimmedPrefix && hasTopLevelCssCombinator(br)) ||
      /::|(?:^|:)(?:before|after|first-line|first-letter)\b/i.test(br)
    ) {
      leftoverMixed.push(br);
      continue;
    }
    const directBase = `${prefix}${br}${suffix}`;
    const directSpec = calcCssSpecificity(directBase);
    const da1 = fullOrigSpec[0] - directSpec[0];
    const db1 = fullOrigSpec[1] - directSpec[1];
    const dc1 = fullOrigSpec[2] - directSpec[2];
    if (da1 >= 0 && db1 >= 0 && dc1 >= 0) {
      const candidate = `${prefix}${br}${makeCssSpecificityPad(da1, db1, dc1)}${suffix}`;
      if (cmpCssSpecificity(calcCssSpecificity(candidate), fullOrigSpec) === 0) {
        for (const sub of unwrapRightmostIsSelector(candidate)) expanded.push(sub);
        continue;
      }
    }
    if (prefixSplitMatch && prefixSplitMatch[1] && prefixSplitMatch[1].trim()) {
      const borrowedPrefix = `:where(${prefixSplitMatch[1].trim()})${prefixSplitMatch[2]}`;
      const borrowedBase = `${borrowedPrefix}${br}${suffix}`;
      const borrowedSpec = calcCssSpecificity(borrowedBase);
      const da2 = fullOrigSpec[0] - borrowedSpec[0];
      const db2 = fullOrigSpec[1] - borrowedSpec[1];
      const dc2 = fullOrigSpec[2] - borrowedSpec[2];
      if (da2 >= 0 && db2 >= 0 && dc2 >= 0) {
        const candidate = `${borrowedPrefix}${br}${makeCssSpecificityPad(da2, db2, dc2)}${suffix}`;
        if (cmpCssSpecificity(calcCssSpecificity(candidate), fullOrigSpec) === 0) {
          for (const sub of unwrapRightmostIsSelector(candidate)) expanded.push(sub);
          continue;
        }
      }
    }
    leftoverMixed.push(br);
  }
  if (leftoverMixed.length > 0) {
    const tagPad = origInnerSpec[2] > 0 ? Array(origInnerSpec[2]).fill('ag-s').join(' ') : '';
    const attrPad = '#__ag_s'.repeat(origInnerSpec[0]) + '.__ag_s'.repeat(origInnerSpec[1]);
    const dummy = tagPad + attrPad;
    const groupInner = dummy ? [...leftoverMixed, dummy].join(', ') : leftoverMixed.join(', ');
    expanded.push(`${prefix}:is(${groupInner})${suffix}`);
  }
  return expanded;
}

function optimizeCssForBlinkBuckets(src) {
  if (!src) return '';
  let out = '';
  let i = 0;
  const n = src.length;
  while (i < n) {
    if (/\s/.test(src[i])) {
      out += src[i++];
      continue;
    }
    if (src[i] === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      if (end < 0) {
        out += src.slice(i);
        break;
      }
      out += src.slice(i, end + 2);
      i = end + 2;
      continue;
    }
    let p = 0;
    let b = 0;
    let q = '';
    const start = i;
    while (i < n) {
      const ch = src[i];
      if (q) {
        if (ch === '\\') i += 2;
        else {
          if (ch === q) q = '';
          i++;
        }
        continue;
      }
      if (ch === '"' || ch === "'") {
        q = ch;
        i++;
        continue;
      }
      if (ch === '/' && src[i + 1] === '*') {
        const end = src.indexOf('*/', i + 2);
        i = end < 0 ? n : end + 2;
        continue;
      }
      if (ch === '(') p++;
      else if (ch === ')') p = Math.max(0, p - 1);
      else if (ch === '[') b++;
      else if (ch === ']') b = Math.max(0, b - 1);
      else if (p === 0 && b === 0 && (ch === '{' || ch === ';')) break;
      i++;
    }
    const header = src.slice(start, i).trim();
    if (i >= n) {
      out += src.slice(start);
      break;
    }
    if (src[i] === ';') {
      out += src.slice(start, i + 1);
      i++;
      continue;
    }
    const bodyStart = i;
    let cDepth = 0;
    while (i < n) {
      const ch = src[i];
      if (q) {
        if (ch === '\\') i += 2;
        else {
          if (ch === q) q = '';
          i++;
        }
        continue;
      }
      if (ch === '"' || ch === "'") {
        q = ch;
        i++;
        continue;
      }
      if (ch === '/' && src[i + 1] === '*') {
        const end = src.indexOf('*/', i + 2);
        i = end < 0 ? n : end + 2;
        continue;
      }
      if (ch === '{') cDepth++;
      else if (ch === '}') {
        cDepth--;
        if (cDepth === 0) {
          i++;
          break;
        }
      }
      i++;
    }
    const body = src.slice(bodyStart, i);
    if (header.startsWith('@media') || header.startsWith('@supports') || header.startsWith('@layer')) {
      const innerBody = body.slice(1, -1);
      out += `${header} {${optimizeCssForBlinkBuckets(innerBody)}}`;
    } else if (header.startsWith('@') || header === ':root') {
      out += `${header} ${body}`;
    } else {
      const cleanHeader = header.replace(/\/\*[\s\S]*?\*\//g, '');
      const subs = splitCssTopLevel(cleanHeader, ',');
      if (subs.length === 0) continue;
      const nextSubs = [];
      for (const sub of subs) {
        for (const u of unwrapRightmostIsSelector(sub)) nextSubs.push(u);
      }
      out += `${nextSubs.join(',\n')} ${body}`;
    }
  }
  return out;
}

function rebuildBundleIfNeeded(opts = {}) {
  const fromUiPersist = !!(opts && opts.fromUiPersist);
  const upgradeYieldActive =
    (typeof readActiveUpgradeLock === 'function' && readActiveUpgradeLock().active) ||
    (typeof isDiskCoreVersionMismatched === 'function' && isDiskCoreVersionMismatched());
  if (!RUN_ONCE && cachedInjectScript && upgradeYieldActive) {
    return false;
  }
  const coreFiles = [
    path.join(CORE_DIR, 'theme.css'),
    path.join(CORE_DIR, 'i18n.json'),
    path.join(CORE_DIR, 'runtime.js')
  ];
  const userFiles = SAFE_MODE
    ? []
    : [
        path.join(USER_DIR, 'config.json'),
        path.join(USER_DIR, 'custom.css'),
        path.join(USER_DIR, 'i18n.override.json'),
        path.join(USER_DIR, 'custom.js')
      ];

  const hostThemeMode = readHostThemeMode();
  const sig =
    [...coreFiles, ...userFiles].map(getFileMtimeSig).join('|') +
    `|hostTheme:${hostThemeMode || ''}|safe:${SAFE_MODE}|cleanup:${FORCE_CLEANUP ? 1 : 0}|cli:${CLI_CHANNEL || ''}`;
  if (sig === cachedBundleSig && cachedInjectScript) {
    return false;
  }

  const userCfg = SAFE_MODE ? {} : readJsonSafe(path.join(USER_DIR, 'config.json'), {});
  const enabled = FORCE_CLEANUP ? false : SAFE_MODE ? true : userCfg.enabled !== false;
  const channel = CLI_CHANNEL || userCfg.channel || 'auto';
  const preset = userCfg.preset || 'high-contrast';
  const rawInstalledLocale = String(userCfg.installedLocale || 'zh-CN').trim() || 'zh-CN';
  const installedLocale =
    rawInstalledLocale === 'none' || rawInstalledLocale === 'zh-CN' ? rawInstalledLocale : 'zh-CN';
  const prevActiveI18nEnabled = activeConfig?.modules ? activeConfig.modules.i18n !== false : null;
  const rawCtxLimit = Number(userCfg.contextLimit);
  const contextLimit = Number.isFinite(rawCtxLimit) && rawCtxLimit > 0 ? rawCtxLimit : 256000;
  const rawCtxOverride = Number(userCfg.contextLimitOverride);
  const contextLimitOverride = Number.isFinite(rawCtxOverride) && rawCtxOverride > 0 ? rawCtxOverride : 0;
  if (
    activeConfig &&
    (contextLimit !== activeConfig.contextLimit ||
      contextLimitOverride !== activeConfig.contextLimitOverride)
  ) {
    metricsCache.clear();
    lastBestEffortPayloadCache.clear();
    metricsConfigEpoch += 1;
  }

  const rawModules = Object.assign({}, userCfg.features || {}, userCfg.modules || {});
  if (typeof rawModules.metricsCapsule === 'boolean' && typeof rawModules.metrics !== 'boolean') {
    rawModules.metrics = rawModules.metricsCapsule;
  }
  const modules = Object.assign(
    {
      theme: true,
      themeColors: true,
      editorialCss: true,
      i18n: true,
      metrics: true,
      composerWaxSeal: true,
      perfShield: true,
      perfShieldContain: false,
      cdpAutoRelaunch: true,
      deadlockHealer: true,
      zoomShortcuts: true,
      cdpEventDiscovery: true,
      customCss: true,
      customJs: true
    },
    rawModules
  );
  // Silently drop deprecated module flags while remaining backward-compatible with existing user configs
  delete modules.quota;
  delete modules.externalCliStatus;
  delete modules.contextMenu;
  delete modules.updateCheck;
  delete modules.metricsCapsule;
  if (SAFE_MODE && activeConfig?.modules && typeof activeConfig.modules.i18n === 'boolean') {
    modules.i18n = activeConfig.modules.i18n;
  }
  if (!DatabaseSync) {
    modules.metrics = false;
  }

  const themeVars = !SAFE_MODE && userCfg.themeVars && typeof userCfg.themeVars === 'object' ? userCfg.themeVars : {};
  const endpoints = resolveActiveChannelEndpoints(channel, userCfg);

  const normalizedSelectors = Object.assign({}, userCfg.selectors || {});
  if (
    normalizedSelectors.branchPillInBox &&
    !String(normalizedSelectors.branchPillInBox).includes('project-branch-picker')
  ) {
    delete normalizedSelectors.branchPillInBox;
  }
  if (normalizedSelectors.homeGreeting && !String(normalizedSelectors.homeGreeting).includes('home-splash-content')) {
    delete normalizedSelectors.homeGreeting;
  }

  const DEFAULT_ALLOWED_ORIGINS = [
    'http://127.0.0.1',
    'https://127.0.0.1',
    'http://localhost',
    'https://localhost',
    'vscode-file://',
    'plugin://swarm--'
  ];

  activeConfig = {
    enabled,
    channel,
    preset,
    installedLocale,
    contextLimit,
    contextLimitOverride,
    modules,
    themeVars,
    selectors: normalizedSelectors,
    allowedOrigins: Array.isArray(userCfg.allowedOrigins)
      ? userCfg.allowedOrigins
      : DEFAULT_ALLOWED_ORIGINS,
    endpoints
  };

  const baseCss = readTextSafe(path.join(CORE_DIR, 'theme.css'), '');
  const customCss = !SAFE_MODE && modules.customCss ? readTextSafe(path.join(USER_DIR, 'custom.css'), '') : '';

  const userOverrideDict =
    installedLocale === 'none' || SAFE_MODE
      ? {}
      : normalizeOverrideDict(readJsonSafe(path.join(USER_DIR, 'i18n.override.json'), {}));
  const i18nOverrideKeys = Object.keys(userOverrideDict);

  const mergedDict =
    installedLocale === 'none'
      ? {}
      : Object.assign({}, readJsonSafe(path.join(CORE_DIR, 'i18n.json'), {}), userOverrideDict);

  const customJs = !SAFE_MODE && modules.customJs ? readTextSafe(path.join(USER_DIR, 'custom.js'), '') : '';
  const hasCustomCssContent = Boolean(String(customCss || '').replace(/\/\*[\s\S]*?\*\//g, '').trim());
  const hasCustomJsContent = Boolean(
    String(customJs || '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
      .trim()
  );
  const hasCustomAssets = hasCustomCssContent || hasCustomJsContent;
  const themeColorsEnabled = modules.theme !== false && modules.themeColors !== false;
  const editorialCssEnabled = modules.theme !== false && modules.editorialCss !== false;
  const allInjectionModulesOff =
    !themeColorsEnabled &&
    !editorialCssEnabled &&
    modules.i18n === false &&
    modules.metrics === false;
  activeConfig.hasCustomAssets = hasCustomAssets;
  activeConfig.zeroCdpIdle = !FORCE_CLEANUP && enabled && allInjectionModulesOff && !hasCustomAssets;
  const runtimeTemplate = readTextSafe(path.join(CORE_DIR, 'runtime.js'), '');

  const { i18n: _omitI18nFromHash, ...hashModules } = modules;
  const hash = crypto
    .createHash('sha256')
    .update(String(enabled))
    .update(runtimeTemplate)
    .update(baseCss)
    .update(customCss)
    .update(JSON.stringify(mergedDict))
    .update(customJs)
    .update(
      JSON.stringify({
        preset,
        installedLocale,
        i18nOverrideKeys,
        modules: hashModules,
        themeVars,
        selectors: activeConfig.selectors,
        hostThemeMode
      })
    )
    .digest('hex')
    .slice(0, 8);

  if (!fromUiPersist && enabled) {
    if (prevActiveI18nEnabled !== null && (modules.i18n !== false) !== prevActiveI18nEnabled) {
      broadcastUiLangToTargets(modules.i18n === false ? 'en' : 'target', null);
    }
  }

  const channelTag = channel === 'insiders' ? 'insiders' : 'stable';
  cachedPatchVersion = `${BASE_VERSION}-${channelTag}-${hash}`;


  const RE_STRIP_PERF_SHIELD_CSS = /\/\* __AG_PERF_SHIELD_CSS_START__ \*\/[\s\S]*?\/\* __AG_PERF_SHIELD_CSS_END__ \*\//g;
  const RE_STRIP_PERF_SHIELD_CONTAIN_CSS =
    /\/\* __AG_PERF_SHIELD_CONTAIN_START__ \*\/[\s\S]*?\/\* __AG_PERF_SHIELD_CONTAIN_END__ \*\//g;
  const RE_STRIP_THEME_COLORS_LIGHT =
    /\/\* __AG_THEME_COLORS_LIGHT_START__ \*\/[\s\S]*?\/\* __AG_THEME_COLORS_LIGHT_END__ \*\//g;
  const RE_STRIP_THEME_COLORS_DARK =
    /\/\* __AG_THEME_COLORS_DARK_START__ \*\/[\s\S]*?\/\* __AG_THEME_COLORS_DARK_END__ \*\//g;
  const THEME_RULES_MARKER = '/* __AG_THEME_RULES_START__ */';
  const THEME_COLORS_LIGHT_MARKER = '/* __AG_THEME_COLORS_LIGHT_START__ */';
  const WIDGETS_CSS_MARKER = '/* __AG_WIDGETS_CSS_START__ */';

  const stripThemeCssIfDisabled = (rawCss) => {
    if (!themeColorsEnabled && !editorialCssEnabled) {
      const wIdx = rawCss.indexOf(WIDGETS_CSS_MARKER);
      return wIdx >= 0 ? rawCss.slice(wIdx) : '';
    }
    let out = rawCss;
    if (!editorialCssEnabled) {
      const lightIdx = out.indexOf(THEME_COLORS_LIGHT_MARKER);
      if (lightIdx >= 0) {
        out = `${THEME_RULES_MARKER}\n${out.slice(lightIdx)}`;
      }
    }
    if (!themeColorsEnabled) {
      out = out.replace(RE_STRIP_THEME_COLORS_LIGHT, '').replace(RE_STRIP_THEME_COLORS_DARK, '');
    }
    return out;
  };

  let cssPreOpt = stripThemeCssIfDisabled(baseCss);
  if (cssPreOpt) {
    if (modules.perfShield === false) cssPreOpt = cssPreOpt.replace(RE_STRIP_PERF_SHIELD_CSS, '');
    if (modules.perfShield === false || modules.perfShieldContain !== true) {
      cssPreOpt = cssPreOpt.replace(RE_STRIP_PERF_SHIELD_CONTAIN_CSS, '');
    }
  }
  const optimizedBaseCss = cssPreOpt && cssPreOpt.trim() ? optimizeCssForBlinkBuckets(cssPreOpt) : '';

  const bootPayload = {
    version: cachedPatchVersion,
    platform: 'darwin',
    hostThemeMode,
    enabled,
    preset,
    installedLocale,
    cssText: optimizedBaseCss,
    customCss,
    themeVars,
    i18nDict: mergedDict,
    i18nOverrideKeys,
    modules,
    selectors: activeConfig.selectors,
    config: {
      enabled,
      channel,
      preset,
      installedLocale,
      contextLimit,
      contextLimitOverride,
      modules,
      themeVars
    },
    customJs
  };

  cachedInjectScript = runtimeTemplate.replace('})(__AG_BOOT_PAYLOAD__);', () => `})(${JSON.stringify(bootPayload)});`);

  const iframePayload = Object.assign({}, bootPayload, {
    cssText: optimizedBaseCss,
    modules,
    config: Object.assign({}, bootPayload.config, { modules })
  });
  cachedIframeInjectScript = runtimeTemplate.replace('})(__AG_BOOT_PAYLOAD__);', () => `})(${JSON.stringify(iframePayload)});`);
  cachedBundleSig = sig;
  return true;
}

rebuildBundleIfNeeded();

// ============================================================================
// 3. 单实例 PID 锁（防止重复启动守护进程）
// ============================================================================
function checkDaemonPidState(pid) {
  if (!pid || pid <= 0 || pid === process.pid) return 'not_daemon';
  try {
    process.kill(pid, 0);
  } catch (err) {
    return err && err.code === 'EPERM' ? 'uncertain' : 'not_daemon';
  }
  return 'confirmed';
}

const pidKey = CLI_CHANNEL || 'default';
const PID_FILE = path.join(os.tmpdir(), `ag-theme-daemon-${pidKey}.pid`);
if (!RUN_ONCE) {
  try {
    if (fs.existsSync(PID_FILE)) {
      const oldPid = parseInt(fs.readFileSync(PID_FILE, 'utf8').trim(), 10);
      const pidState = checkDaemonPidState(oldPid);
      if (pidState === 'confirmed') {
        try {
          process.kill(oldPid, 'SIGTERM');
        } catch {}
      } else if (pidState === 'uncertain') {
        console.warn(`[Daemon] Existing PID ${oldPid} could not be signaled (EPERM); skipping duplicate startup.`);
        process.exit(0);
      }
    }
    fs.writeFileSync(PID_FILE, String(process.pid), 'utf8');
    const cleanPid = () => {
      try {
        if (fs.existsSync(PID_FILE) && fs.readFileSync(PID_FILE, 'utf8').trim() === String(process.pid)) {
          fs.unlinkSync(PID_FILE);
        }
      } catch {}
    };
    process.on('exit', cleanPid);
    process.on('SIGINT', () => {
      daemonExiting = true;
      closeAllBrowserWatchers();
      cleanPid();
      process.exit(0);
    });
    process.on('SIGTERM', () => {
      daemonExiting = true;
      closeAllBrowserWatchers();
      cleanPid();
      process.exit(0);
    });
  } catch {}
}

async function stopStaleDaemonsBeforeStageBVerify() {
  if (!RUN_ONCE || SAFE_MODE || FORCE_CLEANUP) return [];
  const lock = readActiveUpgradeLock();
  if (!lock.active || lock.phase !== 'stage-b-verify') return [];
  const tmpDir = os.tmpdir();
  const signaledPids = [];
  try {
    for (const f of fs.readdirSync(tmpDir)) {
      if (!f.startsWith('ag-theme-daemon-') || !f.endsWith('.pid')) continue;
      const pidPath = path.join(tmpDir, f);
      let stat = null;
      try {
        stat = fs.statSync(pidPath);
      } catch {
        continue;
      }
      if (lock.startedAtMs > 0 && stat && stat.mtimeMs > lock.startedAtMs) {
        continue;
      }
      let oldPid = 0;
      try {
        oldPid = parseInt(fs.readFileSync(pidPath, 'utf8').trim(), 10);
      } catch {
        continue;
      }
      if (!oldPid || oldPid <= 0 || oldPid === process.pid || oldPid === lock.pid) continue;
      const pidState = checkDaemonPidState(oldPid);
      if (pidState === 'confirmed') {
        try {
          process.kill(oldPid, 'SIGTERM');
          signaledPids.push(oldPid);
        } catch {}
      } else if (pidState === 'uncertain') {
        continue;
      }
      try {
        fs.unlinkSync(pidPath);
      } catch {}
    }
  } catch {}
  if (signaledPids.length > 0) {
    const deadline = Date.now() + 300;
    while (Date.now() < deadline) {
      const anyAlive = signaledPids.some((pid) => checkDaemonPidState(pid) === 'confirmed');
      if (!anyAlive) break;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }
  return signaledPids;
}

// ============================================================================
// 4. SQLite + Protobuf 实时会话指标解析器（读取 ~/.gemini/antigravity/conversations/<id>.db）
// ============================================================================

function parseProtoAll(buf, tolerant = false) {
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

function parseProto(buf) {
  const out = new Map();
  for (const fld of parseProtoAll(buf, false)) {
    out.set(fld.f, fld.w === 0 ? fld.v : fld.buf);
  }
  return out;
}

const resolvedCascadeDbCache = new Map();
const lastKnownDbStateCache = new Map(); // dbPath -> { dbPath, rawSig, sig }
const UUID_RE = /^[0-9a-f-]{36}$/i;
const DB_FILE_RE = /^([0-9a-f-]{36})\.db$/i;
const textDecoder = new TextDecoder('utf-8', { fatal: false });
function setBoundedMap(map, key, val, maxEntries = 64) {
  if (map.has(key)) map.delete(key);
  map.set(key, val);
  if (map.size > maxEntries) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
}

function readUtf8(val) {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (val instanceof Uint8Array) return textDecoder.decode(val);
  return '';
}

function getDbStatByPath(dbPath) {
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

function resolveConversationDbPath(cascadeId, endpointOrDir) {
  if (!cascadeId || !endpointOrDir) return '';
  if (Array.isArray(endpointOrDir)) {
    const dirs = endpointOrDir.filter(Boolean);
    for (let i = 0; i < dirs.length; i++) {
      const candidate = path.join(dirs[i], `${cascadeId}.db`);
      if (fs.existsSync(candidate)) return candidate;
    }
    return dirs.length > 0 ? path.join(dirs[0], `${cascadeId}.db`) : '';
  }
  if (typeof endpointOrDir === 'string') {
    return path.join(endpointOrDir, `${cascadeId}.db`);
  }

  const primaryDir = endpointOrDir.conversationsDir || '';
  const cacheKey = `${endpointOrDir.channel || 'default'}|${primaryDir}|${cascadeId}`;
  const cachedPath = resolvedCascadeDbCache.get(cacheKey);
  if (cachedPath) {
    if (fs.existsSync(cachedPath)) {
      return cachedPath;
    }
    resolvedCascadeDbCache.delete(cacheKey);
  }

  if (primaryDir) {
    const primaryCandidate = path.join(primaryDir, `${cascadeId}.db`);
    if (fs.existsSync(primaryCandidate)) {
      setBoundedMap(resolvedCascadeDbCache, cacheKey, primaryCandidate, 64);
      return primaryCandidate;
    }
    return primaryCandidate;
  }

  return '';
}

function getDbState(cascadeId, endpointOrDir) {
  try {
    const dbPath = resolveConversationDbPath(cascadeId, endpointOrDir);
    if (!dbPath) return null;
    const st = fs.statSync(dbPath, { throwIfNoEntry: false });
    if (!st) {
      lastKnownDbStateCache.delete(dbPath);
      return null;
    }
    const wst = fs.statSync(`${dbPath}-wal`, { throwIfNoEntry: false });
    const walSig = wst ? `${wst.mtimeMs}:${wst.size}` : '0:0';
    const rawSig = `${st.mtimeMs}:${st.size}|${walSig}`;
    const stateObj = {
      dbPath,
      rawSig,
      sig: `${dbPath}#${rawSig}`
    };
    setBoundedMap(lastKnownDbStateCache, dbPath, stateObj, 64);
    return stateObj;
  } catch {
    return null;
  }
}

function parseGenMetadataRow(r) {
  const top = parseProto(r.data);
  const chatRaw = top.get(1);
  const chat = new Map();
  let rowCascadeId = '';
  if (chatRaw instanceof Uint8Array) {
    for (const fld of parseProtoAll(chatRaw, false)) {
      if (fld.f === 20 && fld.w === 2 && fld.buf && !rowCascadeId) {
        let pairKey = '';
        let pairVal = '';
        for (const pf of parseProtoAll(fld.buf, false)) {
          if (pf.f === 1 && pf.w === 2 && pf.buf) pairKey = textDecoder.decode(pf.buf);
          else if (pf.f === 2 && pf.w === 2 && pf.buf) pairVal = textDecoder.decode(pf.buf);
        }
        if (pairKey === 'cascade_id' && pairVal) {
          rowCascadeId = pairVal.trim();
        }
      }
      chat.set(fld.f, fld.w === 0 ? fld.v : fld.buf);
    }
  }
  const usageRaw = chat.get(4);
  const usage = usageRaw instanceof Uint8Array ? parseProto(usageRaw) : new Map();
  const chatStartRaw = chat.get(9);
  const chatStart = chatStartRaw instanceof Uint8Array ? parseProto(chatStartRaw) : new Map();
  const ctxWinRaw = chatStart.get(10);
  const ctxWin = ctxWinRaw instanceof Uint8Array ? parseProto(ctxWinRaw) : new Map();
  const estCtx = ctxWin.get(1) || 0;
  const maxCtx = ctxWin.get(4) || 0;
  const ttftRaw = chat.get(11);
  const ttftMap = ttftRaw instanceof Uint8Array ? parseProto(ttftRaw) : new Map();
  const streamRaw = chat.get(12);
  const streamMap = streamRaw instanceof Uint8Array ? parseProto(streamRaw) : new Map();

  const inTok = usage.get(2) || 0;
  const outTok = usage.get(3) || 0;
  const cacheRead = usage.get(5) || 0;
  const apiProvider = usage.get(6) || 0;
  const thinkTok = usage.get(9) || 0;
  const respTok = usage.get(10) || 0;
  const slugRaw = chat.get(19);
  const slug = slugRaw instanceof Uint8Array ? textDecoder.decode(slugRaw) : '';
  const thinkUnreported =
    !usage.has(9) &&
    thinkTok === 0 &&
    (apiProvider === 26 || apiProvider === 31 || apiProvider === 32 || /^(?:claude|gpt)-/i.test(slug));
  const ttft = (ttftMap.get(1) || 0) + (ttftMap.get(2) || 0) / 1e9;
  const stream = (streamMap.get(1) || 0) + (streamMap.get(2) || 0) / 1e9;

  return {
    idx: r.idx,
    rowCascadeId,
    inTok,
    outTok,
    cacheRead,
    ctx: inTok + cacheRead,
    estCtx,
    maxCtx,
    thinkTok,
    respTok,
    thinkUnreported,
    ttft,
    stream,
    totDur: ttft + stream
  };
}

function parseConversationMetrics(cascadeId, endpointOrDir, precomputedState = null) {
  if (!DatabaseSync) return null;
  if (!cascadeId || !UUID_RE.test(cascadeId)) return null;
  const state = precomputedState || getDbState(cascadeId, endpointOrDir);
  if (!state || !state.dbPath || !state.sig) return { cascadeId, hasData: false, dbFound: false };
  const { dbPath, sig } = state;

  const cached = metricsCache.get(dbPath);
  if (cached && cached.sig === sig) {
    return cached.payload;
  }

  let db;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true, timeout: 200 });
    const metaStat = db.prepare('SELECT COUNT(*) AS cnt, COALESCE(MAX(idx), -1) AS maxIdx FROM gen_metadata').get();
    const rowCount = metaStat?.cnt ?? 0;
    const maxIdx = metaStat?.maxIdx ?? -1;
    if (rowCount === 0 || maxIdx < 0) {
      db.close();
      db = null;
      incrementalMetricsMap.delete(dbPath);
      const emptyPayload = { cascadeId, hasData: false, dbFound: true, sig };
      setMetricsCache(dbPath, { sig, payload: emptyPayload });
      return emptyPayload;
    }

    let inc = incrementalMetricsMap.get(dbPath);
    if (inc && (rowCount < inc.rowCount || maxIdx < inc.maxIdx)) {
      inc = null;
    }

    if (inc) {
      const startIdx = inc.maxIdx;
      const deltaRows = db.prepare('SELECT idx, data FROM gen_metadata WHERE idx >= ? ORDER BY idx ASC').all(startIdx);
      while (inc.items.length > 0 && inc.items[inc.items.length - 1].idx >= startIdx) {
        const popped = inc.items.pop();
        if (!popped.foreign) {
          inc.totalIn -= popped.inTok;
          inc.totalCache -= popped.cacheRead;
        }
      }
      while (inc.validItems.length > 0 && inc.validItems[inc.validItems.length - 1].idx >= startIdx) {
        inc.validItems.pop();
      }
      if (inc.items.length + deltaRows.length === rowCount) {
        for (let i = 0; i < deltaRows.length; i++) {
          const p = parseGenMetadataRow(deltaRows[i]);
          p.foreign = Boolean(p.rowCascadeId && cascadeId && p.rowCascadeId !== cascadeId);
          inc.items.push(p);
          if (!p.foreign) {
            inc.totalIn += p.inTok;
            inc.totalCache += p.cacheRead;
            if (p.ctx > 0 || p.outTok > 0) inc.validItems.push(p);
          }
        }
        inc.rowCount = rowCount;
        inc.maxIdx = maxIdx;
      } else {
        inc = null;
      }
    }

    if (!inc) {
      const rows = db.prepare('SELECT idx, data FROM gen_metadata ORDER BY idx ASC').all();
      const items = [];
      const validItems = [];
      let totalIn = 0;
      let totalCache = 0;
      for (let i = 0; i < rows.length; i++) {
        const p = parseGenMetadataRow(rows[i]);
        p.foreign = Boolean(p.rowCascadeId && cascadeId && p.rowCascadeId !== cascadeId);
        items.push(p);
        if (!p.foreign) {
          totalIn += p.inTok;
          totalCache += p.cacheRead;
          if (p.ctx > 0 || p.outTok > 0) validItems.push(p);
        }
      }
      inc = {
        rowCount: rows.length,
        maxIdx: rows.length > 0 ? rows[rows.length - 1].idx : -1,
        items,
        validItems,
        totalIn,
        totalCache
      };
    }

    db.close();
    db = null;
    setIncrementalMetrics(dbPath, inc);

    const { validItems: valid, totalIn, totalCache } = inc;
    if (valid.length === 0) {
      const emptyPayload = { cascadeId, hasData: false, dbFound: true, sig };
      setMetricsCache(dbPath, { sig, payload: emptyPayload });
      return emptyPayload;
    }

    const last = valid[valid.length - 1];
    const rawStreamTps = last.stream >= 0.5 ? last.outTok / last.stream : 0;
    const e2eTps = last.totDur > 0 ? last.outTok / last.totDur : 0;
    const streamRatio = last.totDur > 0 ? last.stream / last.totDur : 0;
    const useStream =
      rawStreamTps > 0 &&
      rawStreamTps <= 600 &&
      (streamRatio >= 0.15 || (last.stream >= 2.0 && rawStreamTps <= 250));
    const displayTps = useStream ? rawStreamTps : e2eTps;

    const perf = {
      tps: Number.isFinite(displayTps) && displayTps > 0 ? Number(displayTps.toFixed(1)) : 0,
      useStream: Boolean(useStream),
      ttftSec: Number.isFinite(last.ttft) && last.ttft >= 0 ? Number(last.ttft.toFixed(1)) : null,
      totalSec: Number.isFinite(last.totDur) && last.totDur > 0 ? Number(last.totDur.toFixed(1)) : null,
      cachePct: last.ctx > 0 ? Math.max(0, Math.min(100, Math.round((last.cacheRead / last.ctx) * 100))) : null,
      sessionCachePct:
        totalIn + totalCache > 0
          ? Math.max(0, Math.min(100, Math.round((totalCache / (totalIn + totalCache)) * 100)))
          : null,
      calls: valid.length
    };

    const payload = {
      cascadeId,
      hasData: true,
      dbFound: true,
      sig,
      perf
    };
    setBoundedMap(lastBestEffortPayloadCache, dbPath, payload, 64);
    setMetricsCache(dbPath, { sig, payload });
    return payload;
  } catch {
    return {
      cascadeId,
      transientError: true,
      cachedPayload: cached?.payload || lastBestEffortPayloadCache.get(dbPath) || null
    };
  } finally {
    try {
      db?.close();
    } catch {}
  }
}

// ============================================================================
// 5. CDP 目标发现、WebSocket 会话挂载与热更新推送
// ============================================================================
const attachedTargets = new Map();
const targetThemeModes = new Map();
const targetMetaMap = new Map();
const skippedNonHostTargets = new Map(); // targetId -> { url, origin, skippedAt, attempts, titleHadAg }
const browserWatchers = new Map(); // `${channel}:${port}` -> { ws, wsUrl, port, channel, endpoint, reconnectAfterMs, closing }
const browserWatcherBackoffUntil = new Map(); // `${channel}:${port}` -> timestamp ms
const attachingTargetIds = new Set();
const destroyedWhileAttaching = new Set();
let daemonExiting = false;

function getTargetOriginKey(urlStr) {
  const raw = String(urlStr || '').trim();
  if (!raw) return '';
  try {
    const u = new URL(raw);
    if (u.origin && u.origin !== 'null') return u.origin.toLowerCase();
    return `${u.protocol}//${u.host}`.toLowerCase();
  } catch {
    return raw.slice(0, 120).toLowerCase();
  }
}

// CDP may omit parentId. Never guess between multiple host windows.
function resolveParentThemeTarget(target, endpoint) {
  let curId = target?.parentId || null;
  const seen = new Set();
  while (curId && !seen.has(curId)) {
    seen.add(curId);
    const entry = attachedTargets.get(curId);
    if (entry?.type === 'page') {
      return entry.hostConfirmed && entry.endpoint?.channel === endpoint?.channel ? curId : null;
    }
    const meta = targetMetaMap.get(curId);
    if (!meta || meta.type === 'page') return null;
    curId = meta.parentId || null;
  }
  if (seen.size) return null;
  const candidates = [...attachedTargets].filter(([, entry]) =>
    entry.hostConfirmed && entry.type === 'page' && entry.endpoint?.channel === endpoint?.channel
  );
  return candidates.length === 1 ? candidates[0][0] : null;
}

function resolveParentThemeMode(target, endpoint) {
  const id = resolveParentThemeTarget(target, endpoint);
  return id ? targetThemeModes.get(id) || null : null;
}

function syncThemeToChildIframes() {
  for (const [, entry] of attachedTargets.entries()) {
    if (!entry.hostConfirmed || entry.type !== 'iframe') continue;
    const mode = activeConfig.enabled ? resolveParentThemeMode(entry, entry.endpoint) : null;
    if (entry.lastParentThemeMode === mode) continue;
    entry.lastParentThemeMode = mode;
    const relayGeneration = (entry.themeRelayGeneration || 0) + 1;
    entry.themeRelayGeneration = relayGeneration;
    const retry = () => { if (entry.themeRelayGeneration === relayGeneration) entry.lastParentThemeMode = undefined; };
    entry.send('Runtime.evaluate', {
      expression: `typeof window.__ag_set_host_theme_mode === 'function' && (window.__ag_set_host_theme_mode(${JSON.stringify(mode)}), true)`,
      returnByValue: true
    }).then(result => { if (result?.result?.result?.value !== true || result.error || result.result?.exceptionDetails) retry(); }).catch(retry);
    entry.updateNewDocScript?.().catch(() => {});
  }
}


function isExemptInternalTarget(target) {
  const url = String(target?.url || '');
  if (target?.type === 'iframe' && url.startsWith('plugin://swarm--')) return true;
  if (url.startsWith('vscode-file://')) return true;
  return false;
}

const HOST_PROBE_EXPRESSION = `(function(){
  try {
    var loc = window.location;
    var isSwarm = !!(loc && ((loc.protocol === 'plugin:' && /^swarm--/i.test(loc.hostname || '')) || /^plugin:\\/\\/swarm--/i.test(String(loc.href || ''))));
    if (isSwarm || (loc && loc.protocol === 'vscode-file:')) return 'host';
    if (window.__APP_CONFIG__ && window.__APP_CONFIG__.productName === 'antigravity') return 'host';
    if (
      window.electronNative &&
      ((typeof window.electronNative.setTitleBarOverlay === 'function' &&
        window.nativeStorage &&
        typeof window.nativeStorage.getItems === 'function') ||
        (typeof window.electronNative.getZoomLevel === 'function' &&
          window.electronNative.wcvBrowser &&
          typeof window.electronNative.wcvBrowser.setThemeColor === 'function'))
    ) return 'host';
    if (
      typeof document !== 'undefined' &&
      typeof document.querySelector === 'function' &&
      document.querySelector('link[href*="/jetbox.css"], body[data-agy-theme], body[data-newux-theme], [id="antigravity.agentSidePanelInputBox"]')
    ) return 'host';
    if (
      typeof document === 'undefined' ||
      !document.documentElement ||
      document.readyState === 'loading' ||
      (loc && (loc.protocol === 'chrome-error:' || loc.protocol === 'about:' || loc.protocol === 'data:'))
    ) {
      return 'pending';
    }
    return 'non_host';
  } catch (e) {
    return 'pending';
  }
})()`;

function readPort(portFile) {
  return readPortInfo(portFile).port;
}

function redactTargetLabelForLog(raw) {
  return String(raw || '').replace(/([?&#](?:access_)?token=)[^&#\s)]+/gi, '$1<redacted>');
}

let lastIframeInjectLogAt = 0;
let lastIframeInjectLogVer = '';
let suppressedIframeInjectCount = 0;

function shouldLogIframeTargetLifecycle(patchVer) {
  const now = Date.now();
  if (patchVer !== lastIframeInjectLogVer || now - lastIframeInjectLogAt >= 600000) {
    const extra = suppressedIframeInjectCount > 0 ? ` (+${suppressedIframeInjectCount} routine iframe mounts)` : '';
    lastIframeInjectLogVer = patchVer;
    lastIframeInjectLogAt = now;
    suppressedIframeInjectCount = 0;
    return { log: true, suffix: extra };
  }
  suppressedIframeInjectCount += 1;
  return { log: false, suffix: '' };
}

function readPortInfo(portFile) {
  try {
    const raw = fs.readFileSync(portFile, 'utf8').trim();
    const lines = raw.split(/\r?\n/);
    const port = /^\d+$/.test(lines[0]) ? Number(lines[0]) : 0;
    const validPort = Number.isInteger(port) && port > 0 && port <= 65535 ? port : null;
    const wsPath = (lines[1] || '').trim();
    return {
      port: validPort,
      browserWsPath: wsPath.startsWith('/') ? wsPath : ''
    };
  } catch {
    return { port: null, browserWsPath: '' };
  }
}

function isExternalNonHostBrowserProduct(browserStr, userAgentStr = '') {
  const b = String(browserStr || '').trim();
  const ua = String(userAgentStr || '').trim();
  if (!b && !ua) return false;
  if (/electron|antigravity/i.test(b) || /electron\/|antigravity\//i.test(ua)) return false;
  return /^(?:Headless)?Chrome\/|^Edg\/|^Brave\//i.test(b);
}

function isValidLoopbackWsUrl(rawWs, port) {
  try {
    const u = new URL(String(rawWs || '').trim());
    return (
      (u.protocol === 'ws:' || u.protocol === 'wss:') &&
      (u.hostname === '127.0.0.1' || u.hostname === 'localhost') &&
      Number(u.port) === Number(port) &&
      !u.username &&
      !u.password
    );
  } catch {
    return false;
  }
}

function httpGetLocalJson(port, urlPath, timeoutMs = 450) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (val) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };
    const req = http.get({ host: '127.0.0.1', port, path: urlPath, timeout: timeoutMs }, (res) => {
      if (res.statusCode !== 200) {
        res.resume?.();
        return done({ ok: false, value: null });
      }
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          done({ ok: true, value: JSON.parse(data) });
        } catch {
          done({ ok: false, value: null });
        }
      });
      res.on('error', () => done({ ok: false, value: null }));
    });
    req.on('error', () => done({ ok: false, value: null }));
    req.on('timeout', () => {
      req.destroy();
      done({ ok: false, value: null });
    });
  });
}

async function fetchBrowserVersionInfo(port) {
  const res = await httpGetLocalJson(port, '/json/version', 450);
  const parsed = res.value;
  if (!res.ok || !parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { wsUrl: '', externalBrowser: false };
  }
  const rawWs = typeof parsed.webSocketDebuggerUrl === 'string' ? parsed.webSocketDebuggerUrl.trim() : '';
  return {
    wsUrl: isValidLoopbackWsUrl(rawWs, port) ? rawWs : '',
    externalBrowser: isExternalNonHostBrowserProduct(parsed.Browser, parsed['User-Agent'])
  };
}

async function fetchBrowserWsUrl(port, rejectExternal = false) {
  const info = await fetchBrowserVersionInfo(port);
  if (rejectExternal && info.externalBrowser) return '';
  return info.wsUrl;
}

async function fetchTargetsResult(port) {
  const res = await httpGetLocalJson(port, '/json/list', 450);
  if (res.ok && Array.isArray(res.value)) {
    return { reachable: true, targets: res.value };
  }
  return { reachable: false, targets: [] };
}

function fetchTargets(port) {
  return fetchTargetsResult(port).then((res) => res.targets);
}

function isAllowedOrigin(urlStr) {
  if (!urlStr || typeof urlStr !== 'string') return false;
  return activeConfig.allowedOrigins.some((prefix) => {
    if (typeof prefix !== 'string' || !prefix) return false;
    if (['http://localhost', 'https://localhost', 'http://127.0.0.1', 'https://127.0.0.1'].includes(prefix)) {
      try {
        const url = new URL(urlStr), allowed = new URL(prefix);
        return url.protocol === allowed.protocol && url.hostname === allowed.hostname && !url.username && !url.password;
      } catch { return false; }
    }
    return urlStr.startsWith(prefix);
  });
}

function isEventDiscoveryEnabled() {
  const isRunOnce = typeof RUN_ONCE !== 'undefined' && Boolean(RUN_ONCE);
  return Boolean(
    !isRunOnce &&
      !daemonExiting &&
      activeConfig.enabled &&
      activeConfig.modules?.cdpEventDiscovery !== false
  );
}

function closeAllBrowserWatchers() {
  for (const [, entry] of browserWatchers.entries()) {
    entry.closing = true;
    try {
      entry.ws?.close();
    } catch {}
  }
  browserWatchers.clear();
  browserWatcherBackoffUntil.clear();
}

function isSkippedNonHost(t, nowMs = Date.now()) {
  const id = String(t?.id || t?.targetId || '').trim();
  if (!id) return false;
  const skipped = skippedNonHostTargets.get(id);
  if (!skipped) return false;
  const url = String(t.url || '');
  if (skipped.url && url && skipped.url !== url) return false;
  const originKey = getTargetOriginKey(url);
  if (skipped.origin && originKey && skipped.origin !== originKey) return false;
  const attempts = skipped.attempts || 1;
  const ageMs = nowMs - (skipped.skippedAt || 0);
  const titleHasAg = String(t.title || '').includes('Antigravity');
  if (titleHasAg && !skipped.titleHadAg && attempts < 6 && ageMs >= 150) return false;
  if (titleHasAg && attempts < 6 && ageMs >= 3000) return false;
  if (attempts < 3 && ageMs >= 8000) return false;
  return true;
}

function isCandidateTargetInfo(t, nowMs = Date.now()) {
  if (!t || typeof t !== 'object') return false;
  const id = String(t.id || t.targetId || '').trim();
  if (!id) return false;
  const type = String(t.type || '');
  const url = String(t.url || '');
  if (!(type === 'page' || (type === 'iframe' && url.startsWith('plugin://swarm--')))) {
    return false;
  }
  if (url.startsWith('devtools://')) return false;
  if (!isAllowedOrigin(url)) return false;
  if (String(t.title || '').includes('Launchpad')) return false;
  if (isSkippedNonHost(t, nowMs)) return false;
  return true;
}

function handleBrowserTargetUpsert(info, watcherEntry) {
  if (!isEventDiscoveryEnabled()) return;
  if (!info || typeof info !== 'object') return;
  const targetId = String(info.targetId || info.id || '').trim();
  if (!targetId) return;

  const url = String(info.url || '');
  const title = String(info.title || '');
  const prevMeta = targetMetaMap.get(targetId);
  const nextParentId = info.parentId || prevMeta?.parentId || null;
  targetMetaMap.set(targetId, {
    type: info.type || prevMeta?.type || '',
    parentId: nextParentId,
    channel: watcherEntry.channel || prevMeta?.channel || 'stable',
    updatedAt: Date.now()
  });

  const skipped = skippedNonHostTargets.get(targetId);
  if (
    skipped &&
    (!isAllowedOrigin(url) ||
      (skipped.url && url && skipped.url !== url) ||
      (skipped.origin && getTargetOriginKey(url) !== skipped.origin))
  ) {
    skippedNonHostTargets.delete(targetId);
  }

  const existingAttached = attachedTargets.get(targetId);
  if (existingAttached) {
    if (url || title) {
      existingAttached.updateTargetUrl?.(url, title);
    }
    return;
  }

  if (attachingTargetIds.has(targetId)) return;
  if (!isCandidateTargetInfo(info, Date.now())) return;

  const syntheticTarget = {
    id: targetId,
    type: info.type,
    title: info.title || '',
    url,
    parentId: nextParentId,
    webSocketDebuggerUrl: `ws://127.0.0.1:${watcherEntry.port}/devtools/page/${targetId}`
  };
  void attachTarget(syntheticTarget, watcherEntry.endpoint);
}

function handleBrowserTargetDestroyed(rawTargetId) {
  const targetId = String(rawTargetId || '').trim();
  if (!targetId) return;
  if (attachingTargetIds.has(targetId)) {
    destroyedWhileAttaching.add(targetId);
  }
  const entry = attachedTargets.get(targetId);
  if (entry) {
    attachedTargets.delete(targetId);
    try {
      entry.ws?.close();
    } catch {}
  }
  targetThemeModes.delete(targetId);
  targetMetaMap.delete(targetId);
  skippedNonHostTargets.delete(targetId);
  syncThemeToChildIframes();
}

async function ensureBrowserWatcher(endpoint, port, browserWsPath = '', isFallbackPort = false) {
  if (!isEventDiscoveryEnabled() || !port) return false;
  const channel = endpoint?.channel || 'stable';
  const watcherKey = `${channel}:${port}`;

  // 同通道切换了新端口时，主动关闭旧端口上的残留 BrowserWatcher
  for (const [key, entry] of Array.from(browserWatchers.entries())) {
    if (entry.channel === channel && entry.port !== port) {
      entry.closing = true;
      browserWatchers.delete(key);
      browserWatcherBackoffUntil.delete(key);
      try {
        entry.ws?.close();
      } catch {}
    }
  }

  const desiredWsUrl = browserWsPath && browserWsPath.startsWith('/') ? `ws://127.0.0.1:${port}${browserWsPath}` : '';
  const existing = browserWatchers.get(watcherKey);
  if (existing && existing.ws) {
    const isAlive = existing.ws.readyState === WebSocket.CONNECTING || existing.ws.readyState === WebSocket.OPEN;
    const sameEndpointUrl = !desiredWsUrl || existing.wsUrl === desiredWsUrl;
    if (isAlive && sameEndpointUrl) {
      existing.endpoint = endpoint;
      return true;
    }
    existing.closing = true;
    browserWatchers.delete(watcherKey);
    try {
      existing.ws.close();
    } catch {}
  }

  const backoffUntil = browserWatcherBackoffUntil.get(watcherKey) || 0;
  if (Date.now() < backoffUntil) {
    return false;
  }

  const wsUrl = desiredWsUrl || (await fetchBrowserWsUrl(port, isFallbackPort));
  if (!wsUrl || !isEventDiscoveryEnabled()) return false;

  const existingAfterAwait = browserWatchers.get(watcherKey);
  if (
    existingAfterAwait &&
    existingAfterAwait.ws &&
    (existingAfterAwait.ws.readyState === WebSocket.CONNECTING || existingAfterAwait.ws.readyState === WebSocket.OPEN) &&
    existingAfterAwait.wsUrl === wsUrl
  ) {
    existingAfterAwait.endpoint = endpoint;
    return true;
  }

  try {
    const ws = new WebSocket(wsUrl);
    const watcherEntry = {
      ws,
      wsUrl,
      port,
      channel,
      endpoint,
      reconnectAfterMs: 0,
      closing: false
    };
    browserWatchers.set(watcherKey, watcherEntry);

    let msgId = 1;
    let disconnected = false;
    const handleDisconnect = () => {
      if (disconnected) return;
      disconnected = true;
      clearTimeout(watcherConnectTimer);
      if (browserWatchers.get(watcherKey) === watcherEntry) {
        browserWatchers.delete(watcherKey);
      }
      if (!watcherEntry.closing && isEventDiscoveryEnabled()) {
        const until = Date.now() + 5000;
        watcherEntry.reconnectAfterMs = until;
        browserWatcherBackoffUntil.set(watcherKey, until);
      }
    };

    const watcherConnectTimer = setTimeout(() => {
      if (!disconnected && ws.readyState === WebSocket.CONNECTING) {
        try {
          ws.close();
        } catch {}
        handleDisconnect();
      }
    }, 3000);

    ws.addEventListener('open', () => {
      clearTimeout(watcherConnectTimer);
      if (watcherEntry.closing || !isEventDiscoveryEnabled()) {
        try {
          ws.close();
        } catch {}
        return;
      }
      browserWatcherBackoffUntil.delete(watcherKey);
      watcherEntry.reconnectAfterMs = 0;
      try {
        ws.send(
          JSON.stringify({
            id: msgId++,
            method: 'Target.setDiscoverTargets',
            params: { discover: true }
          })
        );
        console.log(`[Daemon] Browser CDP watcher connected (${channel}:${port})`);
      } catch {}
    });

    ws.addEventListener('message', (event) => {
      if (watcherEntry.closing || !isEventDiscoveryEnabled()) return;
      let msg;
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (!msg || !msg.method) return;
      if (msg.method === 'Target.targetCreated' || msg.method === 'Target.targetInfoChanged') {
        handleBrowserTargetUpsert(msg.params?.targetInfo, watcherEntry);
      } else if (msg.method === 'Target.targetDestroyed') {
        handleBrowserTargetDestroyed(msg.params?.targetId);
      }
    });

    ws.addEventListener('close', handleDisconnect);
    ws.addEventListener('error', handleDisconnect);
    return true;
  } catch {
    if (isEventDiscoveryEnabled()) {
      browserWatcherBackoffUntil.set(watcherKey, Date.now() + 5000);
    }
    return false;
  }
}

const CASCADE_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_WATCHED_CASCADES = 12;

function normalizeCascadeIdList(raw) {
  const candidates = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string') candidates.push(item);
    }
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed) {
      let decoded = trimmed;
      try {
        decoded = decodeURIComponent(trimmed);
      } catch {}
      for (const part of decoded.split(/[+,]/)) {
        candidates.push(part);
      }
    }
  }
  const seen = new Set();
  const out = [];
  for (const item of candidates) {
    const clean = String(item || '').trim().toLowerCase();
    if (!CASCADE_UUID_RE.test(clean) || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= MAX_WATCHED_CASCADES) break;
  }
  return out;
}

function parseMetricsSubscriptionPayload(rawPayload) {
  const raw = String(rawPayload ?? '').trim();
  if (!raw) return { valid: false, ids: [] };
  if (raw.startsWith('[')) {
    try {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        return { valid: true, ids: normalizeCascadeIdList(arr) };
      }
    } catch {}
    return { valid: false, ids: [] };
  }
  const ids = normalizeCascadeIdList(raw);
  return { valid: ids.length > 0, ids };
}

const PRELOAD_CM_HOOK_REV = 3;
const CM_HOOK_CIRCUIT_BREAKER_TTL_MS = 10 * 60 * 1000;
const cmHookUnsupportedEndpoints = new Map(); // key: `${channel}:${port}` -> { zeroHits, blockedUntil }

function isCmEndpointCircuitOpen(endpointKey) {
  const rec = cmHookUnsupportedEndpoints.get(endpointKey);
  if (!rec) return false;
  if (rec.blockedUntil > 0 && Date.now() < rec.blockedUntil) return true;
  if (rec.blockedUntil > 0) cmHookUnsupportedEndpoints.delete(endpointKey);
  return false;
}

// Runs inside Electron Isolated Context: unwraps ipcRenderer or owner along prototype chain, installs REV=3 CustomEvent wrapper (with reqId nonce) + mergeLabelsOnly + clean unhook
const PRELOAD_CM_INSTALLER_EXPR = `(function(cand) {
  const ipc = cand && typeof cand === 'object'
    ? (typeof cand.invoke === 'function' && typeof cand.send === 'function' && typeof cand.on === 'function'
        ? cand
        : (cand.ipcRenderer && typeof cand.ipcRenderer.invoke === 'function' && typeof cand.ipcRenderer.send === 'function'
            ? cand.ipcRenderer
            : null))
    : null;
  if (!ipc) return 0;
  let owner = ipc;
  while (owner && owner !== Object.prototype && !Object.prototype.hasOwnProperty.call(owner, 'invoke')) {
    owner = Object.getPrototypeOf(owner);
  }
  if (!owner || owner === Object.prototype || typeof owner.invoke !== 'function') return 0;
  const origInvoke = typeof owner.__ag_orig_invoke === 'function' ? owner.__ag_orig_invoke : owner.invoke;
  if (typeof owner.__ag_orig_invoke !== 'function') {
    Object.defineProperty(owner, '__ag_orig_invoke', {
      value: origInvoke,
      configurable: true,
      enumerable: false,
      writable: false
    });
  }
  function mergeLabelsOnly(origArr, transArr) {
    if (!Array.isArray(origArr) || !Array.isArray(transArr) || origArr.length !== transArr.length) {
      return origArr;
    }
    let changed = false;
    const out = new Array(origArr.length);
    for (let i = 0; i < origArr.length; i++) {
      const o = origArr[i];
      const t = transArr[i];
      if (!o || typeof o !== 'object') {
        out[i] = o;
        continue;
      }
      if (!t || typeof t !== 'object' || (o.id ?? '') !== (t.id ?? '') || (o.type ?? '') !== (t.type ?? '')) {
        return origArr;
      }
      const nextLabel = typeof t.label === 'string' && typeof o.label === 'string' ? t.label : o.label;
      let nextSub = o.submenu;
      if (Array.isArray(o.submenu) && o.submenu.length > 0 && Array.isArray(t.submenu)) {
        nextSub = mergeLabelsOnly(o.submenu, t.submenu);
      }
      if (nextLabel !== o.label || nextSub !== o.submenu) {
        changed = true;
        const copy = Object.assign({}, o, { label: nextLabel });
        if (Array.isArray(o.submenu)) copy.submenu = nextSub;
        out[i] = copy;
      } else {
        out[i] = o;
      }
    }
    return changed ? out : origArr;
  }
  let cmReqSeq = 0;
  const wrapper = function(channel, ...args) {
    if (
      channel === 'window:show-context-menu' &&
      Array.isArray(args[0]) &&
      args[0].length > 0 &&
      typeof document !== 'undefined' &&
      document.documentElement
    ) {
      const uiLang = document.documentElement.getAttribute('data-ag-lang');
      if (uiLang && uiLang !== 'en') {
        const reqId = 'cm-' + Date.now() + '-' + (++cmReqSeq) + '-' + Math.random().toString(36).slice(2, 8);
        let resItems = null;
        const onRes = (ev) => {
          if (resItems !== null || !ev || typeof ev.detail !== 'string') return;
          try {
            const parsedRes = JSON.parse(ev.detail);
            if (parsedRes && parsedRes.reqId === reqId && Array.isArray(parsedRes.items)) {
              resItems = parsedRes.items;
            }
          } catch (e0) {}
        };
        document.addEventListener('__ag_cm_res', onRes);
        try {
          document.dispatchEvent(new CustomEvent('__ag_cm_req', { detail: JSON.stringify({ reqId, items: args[0] }) }));
          if (resItems) {
            args[0] = mergeLabelsOnly(args[0], resItems);
          }
        } catch (e) {
        } finally {
          try {
            document.removeEventListener('__ag_cm_res', onRes);
          } catch (e2) {}
        }
      }
    }
    return origInvoke.apply(this, [channel, ...args]);
  };
  try {
    Object.defineProperty(owner, 'invoke', {
      value: wrapper,
      writable: true,
      enumerable: false,
      configurable: true
    });
  } catch (e) {
    return 0;
  }
  if (owner.invoke !== wrapper) return 0;
  const symIpc = Symbol.for('ag.ipcR');
  const symUnhook = Symbol.for('ag.unhookCm');
  Object.defineProperty(globalThis, symIpc, { value: owner, configurable: true, enumerable: false, writable: true });
  Object.defineProperty(globalThis, symUnhook, {
    value: function() {
      try {
        if (typeof owner.__ag_orig_invoke === 'function') {
          Object.defineProperty(owner, 'invoke', {
            value: owner.__ag_orig_invoke,
            writable: true,
            enumerable: false,
            configurable: true
          });
        }
        delete owner.__ag_orig_invoke;
        delete globalThis.__ag_preload_cm_hook_rev;
        delete globalThis[symIpc];
        delete globalThis[symUnhook];
      } catch (e) {}
    },
    configurable: true,
    enumerable: false,
    writable: true
  });
  globalThis.__ag_preload_cm_hook_rev = ${PRELOAD_CM_HOOK_REV};
  return 1;
})`;

function attachTarget(target, endpoint) {
  const wsUrl = target.webSocketDebuggerUrl;
  if (!wsUrl) return Promise.resolve(false);
  if (attachedTargets.has(target.id) || attachingTargetIds.has(target.id)) {
    return Promise.resolve(false);
  }
  attachingTargetIds.add(target.id);
  destroyedWhileAttaching.delete(target.id);

  return new Promise((resolveAttach) => {
    let ws = null;
    let settled = false;
    const finishAttach = (ok) => {
      if (!settled) {
        settled = true;
        clearTimeout(attachTimeout);
        attachingTargetIds.delete(target.id);
        if (destroyedWhileAttaching.delete(target.id)) {
          if (attachedTargets.get(target.id)?.ws === ws) {
            attachedTargets.delete(target.id);
          }
          targetThemeModes.delete(target.id);
          targetMetaMap.delete(target.id);
          skippedNonHostTargets.delete(target.id);
          try {
            ws?.close();
          } catch {}
          resolveAttach(false);
          return;
        }
        resolveAttach(ok);
      }
    };
    const attachTimeout = setTimeout(() => finishAttach(false), 2500);

    try {
      ws = new WebSocket(wsUrl);
      let msgId = 1;
      let watchedCascadeIds = [];
      let hasExplicitSubscription = false;
      let subscriptionGeneration = 0;
      let metricsCursor = 0;
      let metricsSyncPromise = null;
      let metricsQueuedForce = false;
      const perCascadeState = new Map();
      const resetMetricsSubscription = () => {
        subscriptionGeneration += 1;
        hasExplicitSubscription = false;
        watchedCascadeIds = [];
        perCascadeState.clear();
      };
      const acceptMetricsSubscription = (ids, explicit = true) => {
        if (hasExplicitSubscription === explicit && ids.join(',') === watchedCascadeIds.join(',')) return false;
        subscriptionGeneration += 1;
        watchedCascadeIds = ids;
        hasExplicitSubscription = explicit;
        metricsCursor = 0;
        perCascadeState.clear();
        return true;
      };
      let evalScriptId = null;
      const pendingCallbacks = new Map();
      let currentTargetUrl = String(target.url || '');
      let currentTargetTitle = String(target.title || '');
      let navigationGeneration = 0;
      let hostConfirmed = false;
      let nonHostSettled = false;
      let pendingProbe = false;
      let probingPending = false;
      let pendingRecheckQueued = false;
      let pendingRetryCount = 0;
      let pendingRetryTimer = null;
      let runtimeEnabled = false;
      let pageEnabled = false;
      let bindingsAdded = false;
      let initialAttachDone = false;
      let navDebounceTimer = null;
      let preloadIsolatedContextId = null;
      let preloadCmHookedContextId = null;
      let preloadCmHookInFlight = null;
      const cmHookAttemptsByCtx = new Map();

      const send = (method, params = {}, timeoutMs = 2500) =>
        new Promise((resolve) => {
          if (ws.readyState !== WebSocket.OPEN) return resolve(null);
          const id = msgId++;
          const timer = setTimeout(() => {
            pendingCallbacks.delete(id);
            resolve(null);
          }, timeoutMs);
          pendingCallbacks.set(id, (msg) => {
            clearTimeout(timer);
            resolve(msg);
          });
          ws.send(JSON.stringify({ id, method, params }));
        });

      const removePreloadContextMenuHook = async () => {
        preloadCmHookedContextId = null;
        const ctxId = preloadIsolatedContextId;
        if (target.type !== 'page' || ctxId === null || ws.readyState !== WebSocket.OPEN) {
          return false;
        }
        try {
          await send('Runtime.evaluate', {
            contextId: ctxId,
            returnByValue: true,
            expression: `(function(){ const fn = globalThis[Symbol.for('ag.unhookCm')]; if (typeof fn === 'function') { fn(); return true; } return false; })()`
          });
          return true;
        } catch {
          return false;
        }
      };

      const ensurePreloadContextMenuHook = () => {
        const endpointKey = `${endpoint.channel}:${endpoint.port}`;
        if (
          target.type !== 'page' ||
          !hostConfirmed ||
          nonHostSettled ||
          !activeConfig.enabled ||
          activeConfig.modules?.i18n === false ||
          activeConfig.installedLocale === 'none' ||
          preloadIsolatedContextId === null ||
          ws.readyState !== WebSocket.OPEN ||
          isCmEndpointCircuitOpen(endpointKey)
        ) {
          return Promise.resolve(false);
        }
        if (preloadCmHookedContextId === preloadIsolatedContextId) {
          return Promise.resolve(true);
        }
        if (preloadCmHookInFlight) {
          return preloadCmHookInFlight;
        }
        const ctxId = preloadIsolatedContextId;
        const attemptRec = cmHookAttemptsByCtx.get(ctxId) || { count: 0, nextAllowedAt: 0 };
        if (Date.now() < attemptRec.nextAllowedAt) {
          return Promise.resolve(false);
        }

        preloadCmHookInFlight = (async () => {
          const objGroup = `ag-preload-cm-${ctxId}`;
          try {
            const fastRes = await send('Runtime.evaluate', {
              contextId: ctxId,
              returnByValue: true,
              expression: `(function() {
                if (globalThis.__ag_preload_cm_hook_rev === ${PRELOAD_CM_HOOK_REV}) return 2;
                const cached = globalThis[Symbol.for('ag.ipcR')];
                if (cached) return ${PRELOAD_CM_INSTALLER_EXPR}(cached);
                return 0;
              })()`
            });
            const fastVal = Number(fastRes?.result?.result?.value) || 0;
            if (fastVal > 0) {
              preloadCmHookedContextId = ctxId;
              cmHookAttemptsByCtx.delete(ctxId);
              cmHookUnsupportedEndpoints.delete(endpointKey);
              return true;
            }
            if (ws.readyState !== WebSocket.OPEN || preloadIsolatedContextId !== ctxId) {
              return false;
            }

            const winRes = await send('Runtime.evaluate', {
              contextId: ctxId,
              objectGroup: objGroup,
              expression: 'window'
            });
            const winObjId = winRes?.result?.result?.objectId;
            if (winObjId) {
              const listenersRes = await send('DOMDebugger.getEventListeners', { objectId: winObjId });
              const listeners = listenersRes?.result?.listeners || [];
              for (const l of listeners) {
                if (!l?.handler?.objectId) continue;
                const propsRes = await send('Runtime.getProperties', {
                  objectId: l.handler.objectId,
                  ownProperties: false
                });
                const scopesProp = (propsRes?.result?.internalProperties || []).find((p) => p.name === '[[Scopes]]');
                if (!scopesProp?.value?.objectId) continue;
                const scopesArrRes = await send('Runtime.getProperties', {
                  objectId: scopesProp.value.objectId,
                  ownProperties: true
                });
                for (const sp of scopesArrRes?.result?.result || []) {
                  if (!sp?.value?.objectId || sp.value.description === 'Global') continue;
                  const varsRes = await send('Runtime.getProperties', {
                    objectId: sp.value.objectId,
                    ownProperties: true
                  });
                  for (const v of varsRes?.result?.result || []) {
                    if (!v?.value?.objectId) continue;
                    const installRes = await send('Runtime.callFunctionOn', {
                      objectId: v.value.objectId,
                      returnByValue: true,
                      functionDeclaration: `function() { return ${PRELOAD_CM_INSTALLER_EXPR}(this); }`
                    });
                    if (Number(installRes?.result?.result?.value) > 0) {
                      preloadCmHookedContextId = ctxId;
                      cmHookAttemptsByCtx.delete(ctxId);
                      cmHookUnsupportedEndpoints.delete(endpointKey);
                      return true;
                    }
                  }
                }
              }
            }

            if (ws.readyState !== WebSocket.OPEN || preloadIsolatedContextId !== ctxId) {
              return false;
            }

            const protoRes = await send('Runtime.evaluate', {
              contextId: ctxId,
              objectGroup: objGroup,
              expression: 'Object.prototype'
            });
            const protoId = protoRes?.result?.result?.objectId;
            if (!protoId) {
              const idx = Math.min(attemptRec.count, 2);
              attemptRec.count += 1;
              attemptRec.nextAllowedAt = Date.now() + [5000, 30000, 300000][idx];
              cmHookAttemptsByCtx.set(ctxId, attemptRec);
              return false;
            }
            const qoRes = await send(
              'Runtime.queryObjects',
              { prototypeObjectId: protoId, objectGroup: objGroup },
              6000
            );
            const arrId = qoRes?.result?.objects?.objectId;
            if (!arrId) {
              const idx = Math.min(attemptRec.count, 2);
              attemptRec.count += 1;
              attemptRec.nextAllowedAt = Date.now() + [5000, 30000, 300000][idx];
              cmHookAttemptsByCtx.set(ctxId, attemptRec);
              return false;
            }
            const hookRes = await send('Runtime.callFunctionOn', {
              objectId: arrId,
              returnByValue: true,
              functionDeclaration: `function() {
                const installFn = ${PRELOAD_CM_INSTALLER_EXPR};
                for (let i = 0; i < this.length; i++) {
                  const o = this[i];
                  if (!o || typeof o !== 'object') continue;
                  try {
                    if (installFn(o) > 0) return 1;
                  } catch (e) {}
                }
                return 0;
              }`
            });
            if ((Number(hookRes?.result?.result?.value) || 0) > 0) {
              preloadCmHookedContextId = ctxId;
              cmHookAttemptsByCtx.delete(ctxId);
              cmHookUnsupportedEndpoints.delete(endpointKey);
              return true;
            }
            const idx = Math.min(attemptRec.count, 2);
            attemptRec.count += 1;
            attemptRec.nextAllowedAt = Date.now() + [5000, 30000, 300000][idx];
            cmHookAttemptsByCtx.set(ctxId, attemptRec);
            const epRec = cmHookUnsupportedEndpoints.get(endpointKey) || { zeroHits: 0, blockedUntil: 0 };
            epRec.zeroHits += 1;
            if (epRec.zeroHits >= 2) {
              epRec.blockedUntil = Date.now() + CM_HOOK_CIRCUIT_BREAKER_TTL_MS;
              console.warn(`[Daemon] Preload IpcRenderer not found on ${endpointKey} (${epRec.zeroHits}x); native context menu i18n paused for 10m.`);
            }
            cmHookUnsupportedEndpoints.set(endpointKey, epRec);
            return false;
          } catch {
            const idx = Math.min(attemptRec.count, 2);
            attemptRec.count += 1;
            attemptRec.nextAllowedAt = Date.now() + [5000, 30000, 300000][idx];
            cmHookAttemptsByCtx.set(ctxId, attemptRec);
            return false;
          } finally {
            try {
              await send('Runtime.releaseObjectGroup', { objectGroup: objGroup });
            } catch {}
            preloadCmHookInFlight = null;
            if (
              preloadIsolatedContextId !== null &&
              preloadIsolatedContextId !== ctxId &&
              preloadCmHookedContextId !== preloadIsolatedContextId
            ) {
              queueMicrotask(() => {
                void ensurePreloadContextMenuHook();
              });
            }
          }
        })();
        return preloadCmHookInFlight;
      };

      let newDocQueue = Promise.resolve();
      let lastNewDocSig = '';

      const buildTargetInjectScript = () => {
        const uiLangVal = activeConfig.modules?.i18n === false ? 'en' : 'target';
        if (target.type !== 'iframe') {
          return {
            script: activeConfig.enabled
              ? `window.__ag_host_ui_lang=${JSON.stringify(uiLangVal)};\n${cachedInjectScript}`
              : cachedInjectScript,
            parentMode: '',
            uiLangVal
          };
        }
        if (!activeConfig.enabled) {
          return { script: cachedIframeInjectScript, parentMode: '', uiLangVal };
        }
        const entry = attachedTargets.get(target.id);
        const parentMode = resolveParentThemeMode(entry || target, entry?.endpoint || endpoint) || '';
        const modeVal = parentMode === 'dark' || parentMode === 'light' ? parentMode : null;
        return {
          script: `window.__ag_host_theme_mode=${modeVal ? JSON.stringify(modeVal) : 'null'};\nwindow.__ag_host_ui_lang=${JSON.stringify(uiLangVal)};\n${cachedIframeInjectScript}`,
          parentMode: modeVal || '',
          uiLangVal
        };
      };

      const updateNewDocScript = (force = false) => {
        newDocQueue = newDocQueue
          .then(async () => {
            if (!hostConfirmed || nonHostSettled || ws.readyState !== WebSocket.OPEN) return;
            const { script, parentMode, uiLangVal } = buildTargetInjectScript();
            const nextSig = `${activeConfig.enabled}|${cachedPatchVersion}|${uiLangVal || ''}|${parentMode}`;
            if (!force && evalScriptId && nextSig === lastNewDocSig) return;
            if (evalScriptId) {
              await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: evalScriptId });
              evalScriptId = null;
            }
            if (activeConfig.enabled && hostConfirmed && !nonHostSettled) {
              const addRes = await send('Page.addScriptToEvaluateOnNewDocument', { source: script });
              if (addRes?.result?.identifier) {
                evalScriptId = addRes.result.identifier;
                lastNewDocSig = nextSig;
                if (!hostConfirmed || nonHostSettled) {
                  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: evalScriptId });
                  evalScriptId = null;
                }
              }
            } else {
              lastNewDocSig = nextSig;
            }
          })
          .catch(() => {});
        return newDocQueue;
      };

      const inject = async () => {
        resetMetricsSubscription();
        if (!hostConfirmed || nonHostSettled || !isAllowedOrigin(currentTargetUrl)) return false;
        const generation = navigationGeneration;
        const { script } = buildTargetInjectScript();
        const res = await send('Runtime.evaluate', {
          expression: script,
          returnByValue: true
        });
        if (!res || ws.readyState !== WebSocket.OPEN || destroyedWhileAttaching.has(target.id) || generation !== navigationGeneration || !hostConfirmed || nonHostSettled) return false;
        if (res?.error) {
          console.error(`[Daemon] Injection error on ${target.id}:`, res.error.message || res.error);
          return false;
        } else if (res?.result?.exceptionDetails) {
          console.error(
            `[Daemon] Injection failed on ${target.id}: Script Exception:`,
            res.result.exceptionDetails.exception?.description || res.result.exceptionDetails.text
          );
          return false;
        } else {
          if (target.type === 'page') {
            const isRunOnce = typeof RUN_ONCE !== 'undefined' && RUN_ONCE;
            if (!activeConfig.enabled) {
              targetThemeModes.delete(target.id);
              if (isRunOnce) {
                await removePreloadContextMenuHook();
              } else {
                void removePreloadContextMenuHook();
              }
            } else {
              const resolvedMode = res?.result?.result?.value;
              if (resolvedMode === 'dark' || resolvedMode === 'light') {
                const prevMode = targetThemeModes.get(target.id);
                targetThemeModes.set(target.id, resolvedMode);
                if (prevMode !== resolvedMode) {
                  syncThemeToChildIframes(target.id, resolvedMode);
                }
              }
              if (activeConfig.modules?.i18n === false || activeConfig.installedLocale === 'none') {
                if (isRunOnce) {
                  await removePreloadContextMenuHook();
                } else {
                  void removePreloadContextMenuHook();
                }
              } else if (isRunOnce) {
                await ensurePreloadContextMenuHook();
              } else {
                void ensurePreloadContextMenuHook();
              }
            }
          }
          if (target.type === 'iframe') {
            const gate = shouldLogIframeTargetLifecycle(cachedPatchVersion);
            if (gate.log) {
              console.log(
                `[Daemon] Injected (${cachedPatchVersion}) into iframe ${target.id} [${endpoint.channel}]${gate.suffix}`
              );
            }
          } else {
            console.log(`[Daemon] Injected (${cachedPatchVersion}) into target ${target.id} [${endpoint.channel}]`);
          }
          return true;
        }
      };

      const runMetricsSync = async (force = false, skipDomEval = false) => {
        const admitted = () => hostConfirmed && !nonHostSettled && ws.readyState === WebSocket.OPEN &&
          target.type === 'page' && isAllowedOrigin(currentTargetUrl) && DatabaseSync && activeConfig.modules.metrics && activeConfig.enabled;
        if (!admitted()) return;
        const navigation = navigationGeneration;
        let generation = subscriptionGeneration;
        const version = cachedPatchVersion;
        const valid = () => admitted() && navigation === navigationGeneration && generation === subscriptionGeneration && version === cachedPatchVersion;
        if (!skipDomEval && (!hasExplicitSubscription || force)) {
          const evalRes = await send('Runtime.evaluate', {
            expression: `(function(){
              if (Array.isArray(window.__ag_watched_cascade_ids) && typeof window.__ag_watched_cascade_sig === 'string') {
                return { ids: window.__ag_watched_cascade_ids, signature: window.__ag_watched_cascade_sig };
              }
              var out = [];
              var seen = {};
              var add = function(v) {
                var s = String(v || '').trim().toLowerCase();
                if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s) && !seen[s]) {
                  seen[s] = true;
                  out.push(s);
                }
              };
              var addTab = function(v) {
                var m = String(v || '').trim().match(/^(?:side_question|subagent_convo)__([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);
                if (m) add(m[1]);
              };
              var views = document.querySelectorAll('[data-testid="conversation-view"][data-cascade-id], [data-testid="side-question-tab-conversation"][data-cascade-id], [data-testid="subagent-tab-conversation"][data-cascade-id]');
              for (var i = 0; i < views.length; i++) add(views[i].getAttribute('data-cascade-id'));
              var activeTabs = document.querySelectorAll('[data-active-tab-id^="side_question__"], [data-active-tab-id^="subagent_convo__"]');
              for (var t = 0; t < activeTabs.length; t++) addTab(activeTabs[t].getAttribute('data-active-tab-id'));
              try {
                var dec = decodeURIComponent(window.location.pathname || '');
                var m = dec.match(/\\/c\\/([^/?#]+)/i);
                if (m) {
                  var parts = m[1].split(/[+%]/);
                  for (var j = 0; j < parts.length; j++) add(parts[j]);
                }
                var sp = new URLSearchParams(window.location.search || '');
                add(sp.get('focused'));
                add(sp.get('cascadeId'));
                var tabs = sp.getAll('tab');
                for (var u = 0; u < tabs.length; u++) addTab(tabs[u]);
              } catch (e) {}
              if (out.length === 0) {
                var sel = document.querySelectorAll('[data-testid=conversation-row-sidebar][data-selected=true]');
                for (var k = 0; k < sel.length; k++) add(sel[k].getAttribute('data-cascade-id'));
              }
              return { ids: out };
            })()`,
            returnByValue: true
          });
          if (!valid()) return;
          const raw = evalRes?.result?.result?.value;
          if (raw && typeof raw === 'object' && Array.isArray(raw.ids)) {
            const ids = normalizeCascadeIdList(raw.ids);
            // DOM fallback is provisional. An empty/unhydrated page must keep being
            // polled until its runtime supplies a matching explicit signature.
            const explicit = typeof raw.signature === 'string' && raw.signature === ids.join(',');
            acceptMetricsSubscription(ids, explicit);
            generation = subscriptionGeneration;
          }
        }
        if (!valid() || watchedCascadeIds.length === 0) return;
        const ids = [...watchedCascadeIds];
        const subscriptionSig = ids.join(',');
        const currentEndpoint = attachedTargets.get(target.id)?.endpoint || endpoint;
        const pendingUpdates = [];
        const start = metricsCursor % ids.length;
        for (let i = 0; i < ids.length; i++) {
          const index = (start + i) % ids.length;
          const cid = ids[index];
          metricsCursor = (index + 1) % ids.length;
          let state = perCascadeState.get(cid);
          if (!state) { state = { lastPushedHash: '', lastRenderedSig: '' }; perCascadeState.set(cid, state); }
          const dbState = getDbState(cid, currentEndpoint);
          const sig = dbState?.sig || 'empty';
          const sessionKey = `${cid}@${sig}|${metricsConfigEpoch}`;
          if (!force && sessionKey === state.lastPushedHash) continue;
          const payload = parseConversationMetrics(cid, currentEndpoint, dbState);
          if (!payload || payload.transientError) {
            if (force && payload?.cachedPayload) pendingUpdates.push({ cid, payload: payload.cachedPayload });
            continue;
          }
          const renderedSig = `${payload.hasData ? '1' : '0'}:${payload.dbFound ? '1' : '0'}\n${JSON.stringify(payload.perf || null)}`;
          if (force || renderedSig !== state.lastRenderedSig) {
            pendingUpdates.push({ cid, payload, state, renderedSig, sessionKey, canCommitHash: true });
          } else {
            state.lastPushedHash = sessionKey;
          }
        }
        if (!valid() || !pendingUpdates.length) return;
        const payloads = pendingUpdates.map(u => u.payload);
        const response = await send('Runtime.evaluate', {
          expression: `(function(){
            if (window.__ag_patch_version !== ${JSON.stringify(version)} ||
                window.__ag_watched_cascade_sig !== ${JSON.stringify(subscriptionSig)} ||
                typeof window.__ag_render_metrics !== 'function') return [];
            const ack = [];
            for (const p of ${JSON.stringify(payloads)}) {
              if (window.__ag_render_metrics(p) === true) ack.push(p.cascadeId);
            }
            return ack;
          })()`,
          returnByValue: true
        });
        if (!valid() || response?.error || response?.result?.exceptionDetails) return;
        const ack = response?.result?.result?.value;
        if (!Array.isArray(ack)) return;
        const accepted = new Set(ack);
        for (const u of pendingUpdates) {
          if (!u.state || !accepted.has(u.cid) || perCascadeState.get(u.cid) !== u.state) continue;
          u.state.lastRenderedSig = u.renderedSig;
          u.state.lastPushedHash = u.canCommitHash ? u.sessionKey : '';
        }
      };

      let queuedMetricsSync = null;
      const syncMetricsForSession = (force = false, skipDomEval = false) => {
        if (metricsSyncPromise) {
          queuedMetricsSync = {
            force: Boolean(queuedMetricsSync?.force || force),
            skipDomEval: queuedMetricsSync ? Boolean(queuedMetricsSync.skipDomEval && skipDomEval) : Boolean(skipDomEval)
          };
          return metricsSyncPromise;
        }
        metricsSyncPromise = (async () => {
          let curForce = force;
          let curSkip = skipDomEval;
          try {
            let hops = 0;
            while (hops < 2) {
              hops += 1;
              await runMetricsSync(curForce, curSkip);
              if (!queuedMetricsSync) break;
              curForce = queuedMetricsSync.force;
              curSkip = queuedMetricsSync.skipDomEval;
              queuedMetricsSync = null;
            }
          } catch {}
          finally {
            queuedMetricsSync = null;
            metricsSyncPromise = null;
          }
        })();
        return metricsSyncPromise;
      };

      const checkAndInject = async () => {
        try {
          if (!hostConfirmed || nonHostSettled || ws.readyState !== WebSocket.OPEN) return;
          const generation = navigationGeneration;
          if (!isAllowedOrigin(currentTargetUrl)) {
            if (attachedTargets.get(target.id)?.ws === ws) {
              attachedTargets.delete(target.id);
              targetThemeModes.delete(target.id);
            }
            try {
              ws.close();
            } catch {}
            return;
          }
          if (isExemptInternalTarget({ type: target.type, url: currentTargetUrl })) {
            const checkRes = await send('Runtime.evaluate', {
              expression:
                '({ ok: window.__ag_patch_version === ' +
                JSON.stringify(cachedPatchVersion) +
                ' && (' +
                JSON.stringify(!activeConfig.enabled) +
                ' || (window.__ag_body_ready === true && !!document.getElementById("ag-custom-fonts"))), mode: ' +
                JSON.stringify(target.type === 'iframe' ? 'iframe' : 'page') +
                ' === "iframe" ? (window.__ag_host_theme_mode || null) : (window.__ag_resolved_theme_mode || null) })',
              returnByValue: true
            });
            if (generation !== navigationGeneration || !hostConfirmed || nonHostSettled) return;
            const checkVal = checkRes?.result?.result?.value;
            if (!checkVal || checkVal.ok !== true) {
              await inject();
              await syncMetricsForSession(true);
            } else if (activeConfig.enabled && target.type === 'page') {
              if (checkVal.mode === 'dark' || checkVal.mode === 'light') {
                const prevMode = targetThemeModes.get(target.id);
                targetThemeModes.set(target.id, checkVal.mode);
                if (prevMode !== checkVal.mode) {
                  syncThemeToChildIframes(target.id, checkVal.mode);
                }
              }
            } else if (activeConfig.enabled && target.type === 'iframe') {
              const entry = attachedTargets.get(target.id);
              const parentMode = resolveParentThemeMode(entry || target, entry?.endpoint || endpoint);
              if (checkVal.mode !== parentMode) {
                await send('Runtime.evaluate', {
                  expression: `window.__ag_set_host_theme_mode && window.__ag_set_host_theme_mode(${JSON.stringify(parentMode)})`,
                  returnByValue: false
                });
                await updateNewDocScript();
              } else if (!evalScriptId) {
                await updateNewDocScript();
              }
            }
            return;
          }
          const checkRes = await send('Runtime.evaluate', {
            expression: `({
              injected: window.__ag_patch_version === ${JSON.stringify(cachedPatchVersion)} && (${JSON.stringify(!activeConfig.enabled)} || (window.__ag_body_ready === true && !!document.getElementById("ag-custom-fonts"))),
              skipNonHost: window.__ag_skip_non_host === true,
              kind: ${HOST_PROBE_EXPRESSION},
              mode: window.__ag_resolved_theme_mode || null
            })`,
            returnByValue: true
          });
          if (generation !== navigationGeneration || !hostConfirmed || nonHostSettled) return;
          const state = checkRes?.result?.result?.value;
          if (!state || typeof state !== 'object') return;
          if (state.skipNonHost || state.kind === 'non_host') {
            await markNonHostAndDetach(currentTargetUrl);
            return;
          }
          if (state.kind === 'pending') {
            return;
          }
          if (state.injected !== true) {
            await inject();
            await syncMetricsForSession(true);
          } else if (activeConfig.enabled && target.type === 'page') {
            if (!evalScriptId) {
              await updateNewDocScript();
            }
            if (state.mode === 'dark' || state.mode === 'light') {
              const prevMode = targetThemeModes.get(target.id);
              targetThemeModes.set(target.id, state.mode);
              if (prevMode !== state.mode) {
                syncThemeToChildIframes(target.id, state.mode);
              }
            }
            if (activeConfig.modules?.i18n === false || activeConfig.installedLocale === 'none') {
              void removePreloadContextMenuHook();
            } else {
              void ensurePreloadContextMenuHook();
            }
          }
        } catch {}
      };

      const clearPendingTimer = () => {
        if (pendingRetryTimer) {
          clearTimeout(pendingRetryTimer);
          pendingRetryTimer = null;
        }
      };

      const probeHostKind = async () => {
        const generation = navigationGeneration;
        const res = await send('Runtime.evaluate', {
          expression: HOST_PROBE_EXPRESSION,
          returnByValue: true
        });
        if (generation !== navigationGeneration) return 'pending';
        const val = res?.result?.result?.value;
        return val === 'host' || val === 'non_host' || val === 'pending' ? val : 'pending';
      };

      const markNonHostAndDetach = async (reasonUrl = currentTargetUrl) => {
        if (nonHostSettled) return;
        nonHostSettled = true;
        pendingProbe = false;
        hostConfirmed = false;
        clearPendingTimer();
        if (navDebounceTimer) {
          clearTimeout(navDebounceTimer);
          navDebounceTimer = null;
        }
        const skippedUrl = String(reasonUrl || target.url || '');
        const originKey = getTargetOriginKey(skippedUrl);
        if (skippedUrl || originKey) {
          const prevSkipped = skippedNonHostTargets.get(target.id);
          const sameEntry =
            prevSkipped &&
            (!prevSkipped.url || prevSkipped.url === skippedUrl) &&
            (!prevSkipped.origin || prevSkipped.origin === originKey);
          const attempts = sameEntry ? (prevSkipped.attempts || 1) + 1 : 1;
          const titleHasAg = String(currentTargetTitle || target.title || '').includes('Antigravity');
          skippedNonHostTargets.set(target.id, {
            url: skippedUrl,
            origin: originKey,
            skippedAt: Date.now(),
            attempts,
            titleHadAg: Boolean((sameEntry && prevSkipped.titleHadAg) || titleHasAg)
          });
        }
        if (evalScriptId && ws.readyState === WebSocket.OPEN) {
          const idToRemove = evalScriptId;
          evalScriptId = null;
          try {
            await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: idToRemove });
          } catch {}
        }
        if (attachedTargets.get(target.id)?.ws === ws) {
          attachedTargets.delete(target.id);
          targetThemeModes.delete(target.id);
        }
        clearTimeout(attachTimeout);
        try {
          ws.close();
        } catch {}
        finishAttach(false);
      };

      const promoteToHost = async () => {
        if (hostConfirmed || nonHostSettled || ws.readyState !== WebSocket.OPEN) return false;
        const generation = navigationGeneration;
        hostConfirmed = true;
        pendingProbe = false;
        clearPendingTimer();
        skippedNonHostTargets.delete(target.id);
        const entry = attachedTargets.get(target.id);
        if (entry && entry.ws === ws) {
          entry.hostConfirmed = true;
        }
        if (target.type !== 'iframe' && typeof markChannelRelaunchCdpConfirmed === 'function') {
          markChannelRelaunchCdpConfirmed(endpoint.channel);
        }
        if (target.type === 'iframe') {
          const gate = shouldLogIframeTargetLifecycle(cachedPatchVersion);
          if (gate.log) {
            console.log(
              `[Daemon] Attached iframe: ${target.id} (${redactTargetLabelForLog(target.title || target.url || 'iframe')}) [${endpoint.channel}]${gate.suffix}`
            );
          }
        } else {
          console.log(
            `[Daemon] Attached target: ${target.id} (${redactTargetLabelForLog(target.title || 'Untitled')}) [${endpoint.channel}]`
          );
        }
        if (!pageEnabled) {
          pageEnabled = true;
          await send('Page.enable');
        }
        if (!runtimeEnabled) {
          runtimeEnabled = true;
          await send('Runtime.enable');
        }
        if (ws.readyState !== WebSocket.OPEN || nonHostSettled || !hostConfirmed || generation !== navigationGeneration) {
          finishAttach(false);
          return false;
        }
        if (!bindingsAdded) {
          bindingsAdded = true;
          if (target.type === 'page') {
            await send('Runtime.addBinding', { name: '__agRequestMetrics' });
            await send('Runtime.addBinding', { name: '__agSetUiLang' });
          }
        }
        if (ws.readyState !== WebSocket.OPEN || nonHostSettled || !hostConfirmed || generation !== navigationGeneration) {
          finishAttach(false);
          return false;
        }
        await updateNewDocScript(true);
        if (generation !== navigationGeneration || !hostConfirmed || nonHostSettled) return false;
        const ok = await inject();
        if (target.type === 'page') {
          await syncMetricsForSession(true);
        }
        initialAttachDone = true;
        clearTimeout(attachTimeout);
        finishAttach(ok);
        return ok;
      };

      const PENDING_RETRY_DELAYS_MS = [30, 50, 100, 200];
      const schedulePendingRetry = () => {
        clearPendingTimer();
        if (!pendingProbe || hostConfirmed || nonHostSettled || ws.readyState !== WebSocket.OPEN) return;
        if (pendingRetryCount >= 40) {
          pendingProbe = false;
          if (attachedTargets.get(target.id)?.ws === ws) {
            attachedTargets.delete(target.id);
            targetThemeModes.delete(target.id);
          }
          clearTimeout(attachTimeout);
          try {
            ws.close();
          } catch {}
          finishAttach(false);
          return;
        }
        const delayMs = PENDING_RETRY_DELAYS_MS[Math.min(pendingRetryCount, PENDING_RETRY_DELAYS_MS.length - 1)];
        pendingRetryCount += 1;
        pendingRetryTimer = setTimeout(() => {
          pendingRetryTimer = null;
          void recheckPendingHost();
        }, delayMs);
      };

      const recheckPendingHost = async () => {
        if (!pendingProbe || hostConfirmed || nonHostSettled || ws.readyState !== WebSocket.OPEN) return;
        if (probingPending) {
          pendingRecheckQueued = true;
          return;
        }
        probingPending = true;
        try {
          if (!isAllowedOrigin(currentTargetUrl)) {
            pendingProbe = false;
            clearPendingTimer();
            if (attachedTargets.get(target.id)?.ws === ws) {
              attachedTargets.delete(target.id);
              targetThemeModes.delete(target.id);
            }
            clearTimeout(attachTimeout);
            try {
              ws.close();
            } catch {}
            finishAttach(false);
            return;
          }
          if (isExemptInternalTarget({ type: target.type, url: currentTargetUrl })) {
            await promoteToHost();
            return;
          }
          const kind = await probeHostKind();
          if (ws.readyState !== WebSocket.OPEN || nonHostSettled || hostConfirmed) return;
          if (kind === 'host') {
            await promoteToHost();
          } else if (kind === 'non_host') {
            await markNonHostAndDetach(currentTargetUrl);
          } else if (!pendingRecheckQueued) {
            schedulePendingRetry();
          }
        } finally {
          probingPending = false;
          if (pendingRecheckQueued) {
            pendingRecheckQueued = false;
            if (pendingProbe && !hostConfirmed && !nonHostSettled && ws.readyState === WebSocket.OPEN) {
              void recheckPendingHost();
            }
          }
        }
      };

      ws.addEventListener('open', async () => {
        if (destroyedWhileAttaching.has(target.id) || ws.readyState !== WebSocket.OPEN || nonHostSettled) {
          finishAttach(false);
          return;
        }
        if (isExemptInternalTarget(target)) {
          await promoteToHost();
          return;
        }
        if (!runtimeEnabled) {
          runtimeEnabled = true;
          await send('Runtime.enable');
        }
        if (ws.readyState !== WebSocket.OPEN || nonHostSettled || destroyedWhileAttaching.has(target.id)) {
          finishAttach(false);
          return;
        }
        const kind = await probeHostKind();
        if (ws.readyState !== WebSocket.OPEN || nonHostSettled || destroyedWhileAttaching.has(target.id)) {
          finishAttach(false);
          return;
        }
        if (kind === 'host') {
          await promoteToHost();
          return;
        }
        if (kind === 'non_host') {
          await markNonHostAndDetach(currentTargetUrl);
          return;
        }
        pendingProbe = true;
        if (!pageEnabled) {
          pageEnabled = true;
          await send('Page.enable');
        }
        if (ws.readyState !== WebSocket.OPEN || nonHostSettled || destroyedWhileAttaching.has(target.id)) {
          finishAttach(false);
          return;
        }
        await recheckPendingHost();
      });

      ws.addEventListener('message', (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          if (msg.id && pendingCallbacks.has(msg.id)) {
            const cb = pendingCallbacks.get(msg.id);
            pendingCallbacks.delete(msg.id);
            cb(msg);
            return;
          }
          if (msg.method === 'Runtime.executionContextCreated') {
            const ctx = msg.params?.context;
            if (
              ctx &&
              ctx.name === 'Electron Isolated Context' &&
              ctx.auxData?.isDefault === false &&
              (!ctx.auxData.frameId || ctx.auxData.frameId === target.id)
            ) {
              preloadIsolatedContextId = ctx.id;
              if (hostConfirmed && target.type === 'page' && activeConfig.enabled) {
                void ensurePreloadContextMenuHook();
              }
            }
            return;
          }
          if (msg.method === 'Runtime.executionContextsCleared') {
            preloadIsolatedContextId = null;
            preloadCmHookedContextId = null;
            cmHookAttemptsByCtx.clear();
            return;
          }
          if (msg.method === 'Runtime.executionContextDestroyed') {
            const deadId = msg.params?.executionContextId;
            if (deadId !== undefined) {
              cmHookAttemptsByCtx.delete(deadId);
            }
            if (deadId === preloadIsolatedContextId) {
              preloadIsolatedContextId = null;
              preloadCmHookedContextId = null;
            }
            return;
          }
          if (msg.method === 'Runtime.bindingCalled' && msg.params?.name === '__agRequestMetrics') {
            if (!hostConfirmed || nonHostSettled || target.type !== 'page' || !activeConfig.enabled) return;
            const parsed = parseMetricsSubscriptionPayload(msg.params.payload);
            if (parsed.valid) {
              const changed = acceptMetricsSubscription(parsed.ids);
              if (changed || parsed.ids.length > 0) {
                syncMetricsForSession(true, true);
              }
            }
            return;
          }
          if (msg.method === 'Runtime.bindingCalled' && msg.params?.name === '__agSetUiLang') {
            if (!hostConfirmed || nonHostSettled || target.type !== 'page' || !activeConfig.enabled) return;
            const normLang = normalizeUiLangValue(msg.params.payload);
            const persistedOk = SAFE_MODE ? true : persistUiLangToUserConfig(normLang, true);
            if (persistedOk) {
              broadcastUiLangToTargets(normLang, target.id);
            }
            return;
          }
          if (
            msg.method === 'Page.frameNavigated' &&
            (!msg.params?.frame?.parentId || msg.params.frame.id === target.id) &&
            msg.params?.frame?.url
          ) {
            currentTargetUrl = String(msg.params.frame.url);
            navigationGeneration += 1;
            resetMetricsSubscription();
            hostConfirmed = false;
            pendingProbe = true;
            pendingRetryCount = 0;
            targetThemeModes.delete(target.id);
            syncThemeToChildIframes();
          }
          if (
            msg.method === 'Page.frameNavigated' ||
            msg.method === 'Page.loadEventFired' ||
            msg.method === 'Page.domContentEventFired'
          ) {
            if (!msg.params?.frame || !msg.params.frame.parentId || msg.params.frame.id === target.id) {
              if (pendingProbe && !hostConfirmed && !nonHostSettled) {
                void recheckPendingHost();
                return;
              }
              if (!initialAttachDone) return;
              if (navDebounceTimer) clearTimeout(navDebounceTimer);
              navDebounceTimer = setTimeout(() => {
                navDebounceTimer = null;
                checkAndInject();
              }, 120);
            }
          }
        } catch {}
      });

      const closeHandler = () => {
        resetMetricsSubscription();
        clearTimeout(attachTimeout);
        clearPendingTimer();
        pendingProbe = false;
        if (navDebounceTimer) {
          clearTimeout(navDebounceTimer);
          navDebounceTimer = null;
        }
        for (const [, cb] of pendingCallbacks) cb(null);
        pendingCallbacks.clear();
        if (attachedTargets.get(target.id)?.ws === ws) {
          attachedTargets.delete(target.id);
          targetThemeModes.delete(target.id);
        }
        finishAttach(false);
      };
      ws.addEventListener('close', closeHandler);
      ws.addEventListener('error', closeHandler);

      attachedTargets.set(target.id, {
        ws,
        type: target.type,
        parentId: target.parentId || null,
        attachedAt: Date.now(),
        send,
        updateNewDocScript,
        inject,
        checkAndInject,
        syncMetricsForSession,
        ensurePreloadContextMenuHook,
        removePreloadContextMenuHook,
        endpoint,
        get hostConfirmed() {
          return hostConfirmed;
        },
        set hostConfirmed(v) {
          hostConfirmed = Boolean(v);
        },
        updateTargetUrl: (u, nextTitle = '') => {
          let changed = false;
          if (nextTitle) {
            const tStr = String(nextTitle);
            if (tStr !== currentTargetTitle) {
              currentTargetTitle = tStr;
              if (tStr.includes('Antigravity')) changed = true;
            }
          }
          if (u) {
            const nextUrl = String(u);
            if (nextUrl !== currentTargetUrl) {
              currentTargetUrl = nextUrl;
              changed = true;
            }
          }
          if (changed && pendingProbe && !hostConfirmed && !nonHostSettled && ws.readyState === WebSocket.OPEN) {
            void recheckPendingHost();
          }
        },
        setActiveCascade: (cid) => {
          acceptMetricsSubscription(normalizeCascadeIdList(cid));
        }
      });
    } catch {
      clearTimeout(attachTimeout);
      finishAttach(false);
    }
  });
}

let isSyncing = false;
let syncTickCount = 0;
// This fork is runtime-only: never execute an unversioned external binary-patch script.

const fallbackBackoffUntil = new Map();

async function sync() {
  if (isSyncing) return;
  isSyncing = true;
  const syncStartMs = Date.now();
  syncTickCount = (syncTickCount + 1) % 6000;
  try {
    const upgradeYieldActive =
      (typeof readActiveUpgradeLock === 'function' && readActiveUpgradeLock().active) ||
      (typeof isDiskCoreVersionMismatched === 'function' && isDiskCoreVersionMismatched());
    if (!RUN_ONCE && upgradeYieldActive) {
      return;
    }
    const bundleChanged = rebuildBundleIfNeeded();
    if (!activeConfig.enabled) {
      targetThemeModes.clear();
    }
    if (!isEventDiscoveryEnabled()) {
      closeAllBrowserWatchers();
    }
    const shouldHeartbeatCheck = bundleChanged || syncTickCount % 6 === 1;

    const activeTargetIds = new Set();
    const seenRawTargetIds = new Set();
    const fullScannedChannels = new Set();
    const reachableChannels = new Set();
    const pendingPages = [];
    const pendingIframes = [];
    const fastPathPageEntries = [];

    const probedPorts = new Set();
    const nowMs = Date.now();
    for (const endpoint of activeConfig.endpoints) {
      const portInfo = readPortInfo(endpoint.portFile);
      let activePort = portInfo.port;
      let activeBrowserWsPath = portInfo.browserWsPath;

      // BrowserWatcher 在线时的非心跳拍快路径：跳过 /json/list HTTP 轮询（削减 5/6 轮询），每 6 拍或配置热更新仍执行全量对账
      const liveWatcher =
        !RUN_ONCE && !shouldHeartbeatCheck && isEventDiscoveryEnabled() && activePort
          ? browserWatchers.get(`${endpoint.channel}:${activePort}`)
          : null;
      if (liveWatcher && liveWatcher.ws && liveWatcher.ws.readyState === WebSocket.OPEN) {
        probedPorts.add(activePort);
        reachableChannels.add(endpoint.channel);
        liveWatcher.endpoint = endpoint;
        for (const [id, entry] of attachedTargets.entries()) {
          if ((entry.endpoint?.channel || 'stable') !== endpoint.channel) continue;
          const rs = entry.ws?.readyState;
          if (rs === WebSocket.OPEN || rs === WebSocket.CONNECTING) {
            activeTargetIds.add(id);
            if (entry.hostConfirmed && entry.type !== 'iframe' && entry.syncMetricsForSession) {
              fastPathPageEntries.push(entry);
            }
          }
        }
        continue;
      }

      let fromPortFile = false;
      let reachable = false;
      let targets = [];
      if (activePort && !probedPorts.has(activePort)) {
        probedPorts.add(activePort);
        const res = await fetchTargetsResult(activePort);
        reachable = res.reachable;
        targets = res.targets;
        if (reachable) fromPortFile = true;
      }
      if (
        !reachable &&
        endpoint.channelInstalled !== false &&
        endpoint.fallbackPort &&
        !probedPorts.has(endpoint.fallbackPort) &&
        (RUN_ONCE || nowMs >= (fallbackBackoffUntil.get(endpoint.fallbackPort) || 0))
      ) {
        probedPorts.add(endpoint.fallbackPort);
        const res = await fetchTargetsResult(endpoint.fallbackPort);
        if (!res.reachable) {
          fallbackBackoffUntil.set(endpoint.fallbackPort, nowMs + 10000);
        } else {
          const verInfo = await fetchBrowserVersionInfo(endpoint.fallbackPort);
          if (verInfo.externalBrowser) {
            fallbackBackoffUntil.set(endpoint.fallbackPort, nowMs + 10000);
          } else {
            reachable = true;
            targets = res.targets;
            fallbackBackoffUntil.delete(endpoint.fallbackPort);
            activePort = endpoint.fallbackPort;
            activeBrowserWsPath = '';
          }
        }
      }
      if (!reachable) continue;

      fullScannedChannels.add(endpoint.channel);
      if (fromPortFile || targets.length > 0) {
        reachableChannels.add(endpoint.channel);
      }

      if (isEventDiscoveryEnabled() && activePort) {
        await ensureBrowserWatcher(endpoint, activePort, activeBrowserWsPath, !fromPortFile);
      }
      if (targets.length === 0) continue;

      for (const t of targets) {
        if (!t?.id) continue;
        seenRawTargetIds.add(t.id);
        targetMetaMap.set(t.id, {
          type: t.type,
          parentId: t.parentId || null,
          channel: endpoint.channel,
          updatedAt: Date.now()
        });
        const skipped = skippedNonHostTargets.get(t.id);
        if (
          skipped &&
          (!isAllowedOrigin(t.url) ||
            (skipped.url && String(t.url || '') && skipped.url !== String(t.url)) ||
            (skipped.origin && getTargetOriginKey(t.url) !== skipped.origin))
        ) {
          skippedNonHostTargets.delete(t.id);
        }
      }

      const pages = targets.filter((t) => Boolean(t.webSocketDebuggerUrl) && isCandidateTargetInfo(t, nowMs));

      for (const page of pages) {
        activeTargetIds.add(page.id);
        if (page.type === 'iframe') {
          pendingIframes.push({ page, endpoint });
        } else {
          pendingPages.push({ page, endpoint });
        }
      }
    }

    const syncTargetBatch = async (items) => {
      const attachPromises = [];
      for (const { page, endpoint } of items) {
        if (!attachedTargets.has(page.id)) {
          if (!attachingTargetIds.has(page.id)) {
            attachPromises.push(attachTarget(page, endpoint));
          }
        } else {
          const entry = attachedTargets.get(page.id);
          entry.endpoint = endpoint;
          entry.parentId = page.parentId || entry.parentId || null;
          entry.updateTargetUrl?.(page.url, page.title);
          if (entry.hostConfirmed) {
            if (bundleChanged && entry.updateNewDocScript) {
              await entry.updateNewDocScript();
            }
            if (shouldHeartbeatCheck && entry.checkAndInject) await entry.checkAndInject();
            if (entry.type !== 'iframe' && entry.syncMetricsForSession) {
              await entry.syncMetricsForSession(bundleChanged);
            }
          }
        }
      }
      if (attachPromises.length > 0) {
        await Promise.allSettled(attachPromises);
      }
    };

    // 先同步宿主 page 目标以获取权威深浅色状态，再同步子 Swarm iframe（确保 --once 与冷启动零闪烁）
    await syncTargetBatch(pendingPages);
    await syncTargetBatch(pendingIframes);
    for (const entry of fastPathPageEntries) {
      if (entry.hostConfirmed && entry.ws?.readyState === WebSocket.OPEN && entry.syncMetricsForSession) {
        await entry.syncMetricsForSession(false);
      }
    }

    // 清理已关闭的目标连接（防竞态误杀：跳过本轮快照开始后由 BrowserWS 新附着的目标）
    for (const [id, entry] of attachedTargets.entries()) {
      if (!activeTargetIds.has(id)) {
        if (entry.attachedAt && entry.attachedAt >= syncStartMs) {
          continue;
        }
        try {
          entry.ws.close();
        } catch {}
        attachedTargets.delete(id);
        targetThemeModes.delete(id);
      }
    }
    if (fullScannedChannels.size > 0) {
      for (const [id, skipped] of skippedNonHostTargets.entries()) {
        const metaCh = targetMetaMap.get(id)?.channel;
        if ((!metaCh || fullScannedChannels.has(metaCh)) && !seenRawTargetIds.has(id) && (skipped?.skippedAt || 0) < syncStartMs) {
          skippedNonHostTargets.delete(id);
        }
      }
      for (const [id, meta] of targetMetaMap.entries()) {
        if (
          (!meta?.channel || fullScannedChannels.has(meta.channel)) &&
          !seenRawTargetIds.has(id) &&
          !attachedTargets.has(id) &&
          !attachingTargetIds.has(id) &&
          (meta?.updatedAt || 0) < syncStartMs
        ) {
          targetMetaMap.delete(id);
        }
      }
    } else if (reachableChannels.size === 0 && attachedTargets.size === 0 && attachingTargetIds.size === 0) {
      for (const [id, skipped] of skippedNonHostTargets.entries()) {
        if ((skipped?.skippedAt || 0) < syncStartMs) {
          skippedNonHostTargets.delete(id);
        }
      }
      for (const [id, meta] of targetMetaMap.entries()) {
        if ((meta?.updatedAt || 0) < syncStartMs) {
          targetMetaMap.delete(id);
        }
      }
    }
    syncThemeToChildIframes();
    if (!RUN_ONCE && !SAFE_MODE) {
      if (
        reachableChannels.size === 0 &&
        attachedTargets.size === 0 &&
        attachingTargetIds.size === 0 &&
        typeof maybeAutoRelaunchColdStartWithoutCdpAsync === 'function'
      ) {
        await maybeAutoRelaunchColdStartWithoutCdpAsync(reachableChannels);
      }
    }
  } finally {
    isSyncing = false;
  }
}

// ============================================================================
// 5.5 macOS 冷启动/升级重启无 CDP 自动接力（纯异步 + 4 重安全守卫 + Sidecar 脱离交接）
// ============================================================================
function getCdpRelaunchGuardFile() {
  return path.join(CACHE_DIR, 'cdp-relaunch-guard.json');
}
const CDP_RELAUNCH_UNCONFIRMED_COOLDOWN_MS = 60000;
const CDP_RELAUNCH_CONFIRMED_COOLDOWN_MS = 8000;
const CDP_RELAUNCH_POST_CONFIRM_SETTLE_MS = 3000;
const CDP_RELAUNCH_BURST_WINDOW_MS = 300000;
const CDP_RELAUNCH_MAX_PER_BURST_WINDOW = 3;
const ignoredUnflaggedHostPids = new Set();
const deferredGuardLoggedPids = new Set();
const confirmedGuardRelaunchAtByChannel = new Map();
let isCdpRelaunching = false;

function normalizeChannelGuardState(guard, channel) {
  const byCh = guard && typeof guard.byChannel === 'object' && !Array.isArray(guard.byChannel) ? guard.byChannel : {};
  const entry = byCh[channel] && typeof byCh[channel] === 'object' ? byCh[channel] : {};
  const topChannel = String(guard?.lastChannel || '').trim().toLowerCase();
  const topApplies = !topChannel || topChannel === 'auto' || topChannel === 'both' || topChannel === channel;
  const topLastAt = topApplies ? Number(guard?.lastRelaunchAtMs) || 0 : 0;
  const entryLastAt = Number(entry.lastRelaunchAtMs) || 0;
  const lastRelaunchAtMs = Math.max(entryLastAt, topLastAt);
  const cdpConfirmedAtMs = Number(entry.cdpConfirmedAtMs) || 0;
  const recentRelaunchTimestamps = Array.isArray(entry.recentRelaunchTimestamps)
    ? entry.recentRelaunchTimestamps.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0)
    : [];
  return {
    lastRelaunchAtMs,
    cdpConfirmedAtMs,
    recentRelaunchTimestamps
  };
}

function markChannelRelaunchCdpConfirmed(channel) {
  if (!channel || RUN_ONCE || typeof CACHE_DIR === 'undefined') return;
  const guardFile = getCdpRelaunchGuardFile();
  const guard = readJsonSafe(guardFile, null);
  if (!guard || typeof guard !== 'object') return;
  const chState = normalizeChannelGuardState(guard, channel);
  if (!chState.lastRelaunchAtMs || chState.cdpConfirmedAtMs > chState.lastRelaunchAtMs) {
    confirmedGuardRelaunchAtByChannel.set(channel, chState.lastRelaunchAtMs);
    return;
  }
  if (confirmedGuardRelaunchAtByChannel.get(channel) === chState.lastRelaunchAtMs) {
    return;
  }
  const nowMs = Date.now();
  const confirmedAtMs = Math.max(nowMs, chState.lastRelaunchAtMs + 1);
  const byChannel =
    guard.byChannel && typeof guard.byChannel === 'object' && !Array.isArray(guard.byChannel)
      ? { ...guard.byChannel }
      : {};
  const prevEntry = byChannel[channel] && typeof byChannel[channel] === 'object' ? byChannel[channel] : {};
  byChannel[channel] = {
    ...prevEntry,
    lastRelaunchAtMs: chState.lastRelaunchAtMs,
    cdpConfirmedAtMs: confirmedAtMs,
    recentRelaunchTimestamps: chState.recentRelaunchTimestamps.filter(
      (ts) => ts <= nowMs + 5000 && nowMs - ts < CDP_RELAUNCH_BURST_WINDOW_MS
    )
  };
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(guardFile, `${JSON.stringify({ ...guard, byChannel }, null, 2)}\n`, 'utf8');
    confirmedGuardRelaunchAtByChannel.set(channel, chState.lastRelaunchAtMs);
  } catch {}
}

function evaluateCdpRelaunchGuard(guard, channel, pid, nowMs, remainingWindowMs) {
  const handledPids = Array.isArray(guard?.handledPids)
    ? guard.handledPids.map((n) => Number(n)).filter(Boolean)
    : [];
  if (handledPids.includes(pid)) {
    return {
      action: 'exempt',
      reason: 'handled-pid',
      remainingCooldownMs: 0,
      detail: `handledPids contains PID ${pid}`
    };
  }

  const chState = normalizeChannelGuardState(guard, channel);
  const recentBurst = chState.recentRelaunchTimestamps.filter(
    (ts) => ts <= nowMs + 5000 && nowMs - ts < CDP_RELAUNCH_BURST_WINDOW_MS
  );
  if (recentBurst.length >= CDP_RELAUNCH_MAX_PER_BURST_WINDOW) {
    return {
      action: 'exempt',
      reason: 'burst-limit',
      remainingCooldownMs: CDP_RELAUNCH_BURST_WINDOW_MS,
      detail: `recentRelaunchesIn5m=${recentBurst.length}/${CDP_RELAUNCH_MAX_PER_BURST_WINDOW}`
    };
  }

  if (chState.lastRelaunchAtMs > 0) {
    const deltaMs = nowMs - chState.lastRelaunchAtMs;
    const confirmedAfterLast = chState.cdpConfirmedAtMs > chState.lastRelaunchAtMs;
    let remainingCooldownMs = 0;
    if (confirmedAfterLast) {
      const remSinceRelaunch = CDP_RELAUNCH_CONFIRMED_COOLDOWN_MS - deltaMs;
      const remSinceConfirm = CDP_RELAUNCH_POST_CONFIRM_SETTLE_MS - (nowMs - chState.cdpConfirmedAtMs);
      remainingCooldownMs = Math.max(remSinceRelaunch, remSinceConfirm);
    } else {
      remainingCooldownMs = CDP_RELAUNCH_UNCONFIRMED_COOLDOWN_MS - deltaMs;
    }

    if (remainingCooldownMs > 0) {
      if (Number.isFinite(remainingWindowMs) && remainingCooldownMs + 500 < remainingWindowMs) {
        return {
          action: 'defer',
          reason: confirmedAfterLast ? 'confirmed-cooldown-defer' : 'unconfirmed-cooldown-defer',
          remainingCooldownMs,
          detail: `lastRelaunchDeltaMs=${deltaMs}, confirmed=${confirmedAfterLast}, remainingCooldownMs=${remainingCooldownMs}`
        };
      }
      return {
        action: 'exempt',
        reason: confirmedAfterLast ? 'confirmed-cooldown' : 'unconfirmed-cooldown',
        remainingCooldownMs,
        detail: `lastRelaunchDeltaMs=${deltaMs}, confirmed=${confirmedAfterLast}, remainingCooldownMs=${remainingCooldownMs}`
      };
    }
  }

  return { action: 'allow', reason: 'ok', remainingCooldownMs: 0, detail: '' };
}

function parseMacPsEtimeSec(raw) {
  const s = String(raw || '').trim();
  if (!s) return Number.POSITIVE_INFINITY;
  const m = s.match(/^(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+)$/);
  if (!m) return Number.POSITIVE_INFINITY;
  const days = Number(m[1] || 0);
  const hrs = Number(m[2] || 0);
  const mins = Number(m[3] || 0);
  const secs = Number(m[4] || 0);
  return days * 86400 + hrs * 3600 + mins * 60 + secs;
}

function parseMacUnflaggedHostProcesses(psOutput, channelMode = 'auto') {
  const hosts = [];
  for (const line of String(psOutput || '').split('\n')) {
    const m = line.trim().match(/^(\d+)\s+(\S+)\s+(.+)$/);
    if (!m) continue;
    const pid = Number(m[1]);
    const elapsedSec = parseMacPsEtimeSec(m[2]);
    const cmd = m[3];
    const appMatch = cmd.match(/^(.+\/Antigravity( - Insiders)?\.app)\/Contents\/MacOS\/Antigravity(?:\s+(.*))?$/);
    if (!appMatch || !appMatch[1].startsWith('/')) continue;
    const argv = appMatch[3] || '';
    if (/(?:^|\s)--(?:type|import)(?:=|\s)|--ms-enable-electron-run-as-node|sidecar_sdk/.test(argv)) continue;
    const ch = appMatch[2] ? 'insiders' : 'stable';
    if (channelMode !== 'auto' && channelMode !== 'both' && channelMode !== ch) continue;
    hosts.push({
      pid,
      elapsedSec,
      channel: ch,
      appPath: appMatch[1],
      cmd,
      argv,
      hasCdpFlag: /(?:^|\s)--remote-debugging-port(?:=|\s)\d+(?=\s|$)/.test(argv),
      hasUpdatedFlag: /(?:^|\s)--updated(?:\s|$)/.test(argv)
    });
  }
  return hosts;
}

function splitMacArgvPreservingSimpleFlags(argvStr) {
  const raw = String(argvStr || '').trim();
  if (!raw) return [];
  const out = [];
  const tokens = raw.match(/"[^"]*"|'[^']*'|\S+/g) || [];
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i].replace(/^['"]|['"]$/g, '');
    if (!tok || tok === '--updated') continue;
    if (tok === '--remote-debugging-port') {
      i += 1;
      continue;
    }
    if (tok.startsWith('--remote-debugging-port=')) continue;
    out.push(tok);
  }
  return out;
}

function listRecentNonEmptyWalFiles(endpoint, windowSec = 15, minMtimeMs = 0) {
  const convDir = endpoint?.conversationsDir;
  if (!convDir) return [];
  const hits = [];
  try {
    if (!fs.existsSync(convDir)) return [];
    const cutoff = Math.max(Date.now() - windowSec * 1000, minMtimeMs || 0);
    for (const name of fs.readdirSync(convDir)) {
      if (!name.endsWith('-wal')) continue;
      const fullPath = path.join(convDir, name);
      const st = fs.statSync(fullPath, { throwIfNoEntry: false });
      if (st && st.size > 0 && st.mtimeMs >= cutoff) {
        hits.push({ name, fullPath, size: st.size, mtimeMs: st.mtimeMs });
      }
    }
  } catch {}
  return hits;
}

function hasActiveConversationWalWrite(endpoint, windowSec = 15, minMtimeMs = 0) {
  return listRecentNonEmptyWalFiles(endpoint, windowSec, minMtimeMs).length > 0;
}

async function detectGrowingConversationWalAsync(endpoint, windowSec = 15, minMtimeMs = 0, sampleDelayMs = 1500) {
  const initial = listRecentNonEmptyWalFiles(endpoint, windowSec, minMtimeMs);
  if (initial.length === 0) return { active: false, reason: 'no-recent-wal' };
  const initialMap = new Map(initial.map((w) => [w.name, w]));
  if (sampleDelayMs > 0 && typeof setTimeout === 'function') {
    await new Promise((resolve) => setTimeout(resolve, sampleDelayMs));
  }
  const after = listRecentNonEmptyWalFiles(endpoint, windowSec, minMtimeMs);
  for (const w of after) {
    const prev = initialMap.get(w.name);
    if (!prev || w.size !== prev.size || w.mtimeMs > prev.mtimeMs) {
      return { active: true, reason: `wal-growing:${w.name}(${prev ? prev.size : 0}->${w.size})` };
    }
  }
  return { active: false, reason: `wal-static-startup:${initial[0].name}(${initial[0].size})` };
}

let loggedEmptyHostProbeOnce = false;
async function probeRunningMacHostProcessesAsync(channelMode = 'auto') {
  if (typeof execFile !== 'function') return [];
  return await new Promise((resolve) => {
    execFile('/bin/ps', ['-axo', 'pid=,etime=,command='], { encoding: 'utf8', timeout: 2000, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => {
      if (err) {
        if (!loggedEmptyHostProbeOnce) {
          loggedEmptyHostProbeOnce = true;
          console.warn(`[Antigravity Daemon] Cold-start host ps probe failed: ${err.message || err}`);
        }
        return resolve([]);
      }
      resolve(parseMacUnflaggedHostProcesses(stdout, channelMode));
    });
  });
}

function isZeroCdpIdleGateActive(cfg = activeConfig) {
  if (!cfg || !cfg.enabled) return false;
  if (typeof FORCE_CLEANUP !== 'undefined' && FORCE_CLEANUP) return false;
  if (cfg.zeroCdpIdle === true) return true;
  const m = cfg.modules || {};
  const themeColorsOff = m.theme === false || m.themeColors === false;
  const editorialCssOff = m.theme === false || m.editorialCss === false;
  const allInjectionModulesOff =
    themeColorsOff &&
    editorialCssOff &&
    m.i18n === false &&
    m.metrics === false;
  if (!allInjectionModulesOff) return false;
  return cfg.hasCustomAssets !== true;
}

async function maybeAutoRelaunchColdStartWithoutCdpAsync(reachableChannels = null, opts = {}) {
  if (
    SAFE_MODE ||
    RUN_ONCE ||
    (typeof FORCE_CLEANUP !== 'undefined' && FORCE_CLEANUP) ||
    isCdpRelaunching ||
    !activeConfig.enabled ||
    activeConfig.modules?.cdpAutoRelaunch === false ||
    isZeroCdpIdleGateActive(activeConfig) ||
    typeof spawn !== 'function' ||
    typeof path === 'undefined' ||
    typeof ROOT_DIR === 'undefined' ||
    typeof CACHE_DIR === 'undefined'
  ) {
    return false;
  }

  const hostProcs = await probeRunningMacHostProcessesAsync(activeConfig.channel);
  if (hostProcs.length === 0) return false;

  const installScript = path.join(ROOT_DIR, 'install.mjs');
  if (!fs.existsSync(installScript)) return false;

  const walSampleDelayMs = Number.isFinite(Number(opts.walSampleDelayMs)) ? Number(opts.walSampleDelayMs) : 1500;

  for (const proc of hostProcs) {
    if (proc.hasCdpFlag || ignoredUnflaggedHostPids.has(proc.pid)) continue;
    if (reachableChannels && reachableChannels.has(proc.channel)) continue;

    const maxWindowSec = proc.hasUpdatedFlag ? 45 : 30;
    if (proc.elapsedSec > maxWindowSec) {
      ignoredUnflaggedHostPids.add(proc.pid);
      console.log(
        `[Antigravity Daemon] Cold-start CDP handoff skipped for ${proc.channel} PID ${proc.pid}: age=${proc.elapsedSec}s > ${maxWindowSec}s`
      );
      continue;
    }

    const ep = activeConfig.endpoints.find((e) => e.channel === proc.channel) || activeConfig.endpoints[0];
    const procBirthMs = Number.isFinite(proc.elapsedSec) ? Date.now() - proc.elapsedSec * 1000 + 800 : 0;
    const walCheck = await detectGrowingConversationWalAsync(ep, 15, procBirthMs, walSampleDelayMs);
    if (walCheck.active) {
      ignoredUnflaggedHostPids.add(proc.pid);
      console.log(
        `[Antigravity Daemon] Cold-start CDP handoff skipped for ${proc.channel} PID ${proc.pid}: ${walCheck.reason}`
      );
      continue;
    }

    const guard = readJsonSafe(getCdpRelaunchGuardFile(), {});
    const handledPids = Array.isArray(guard.handledPids) ? guard.handledPids.map((n) => Number(n)).filter(Boolean) : [];
    const nowMs = Date.now();
    const remainingWindowMs = Math.max(0, (maxWindowSec - proc.elapsedSec) * 1000);
    const guardEval = evaluateCdpRelaunchGuard(guard, proc.channel, proc.pid, nowMs, remainingWindowMs);
    if (guardEval.action === 'defer') {
      if (!deferredGuardLoggedPids.has(proc.pid)) {
        deferredGuardLoggedPids.add(proc.pid);
        console.log(
          `[Antigravity Daemon] Deferring cold-start CDP handoff for ${proc.channel} PID ${proc.pid}: ${guardEval.reason} (${guardEval.detail})`
        );
      }
      continue;
    }
    if (guardEval.action === 'exempt') {
      ignoredUnflaggedHostPids.add(proc.pid);
      deferredGuardLoggedPids.delete(proc.pid);
      console.log(
        `[Antigravity Daemon] Cold-start CDP handoff skipped for ${proc.channel} PID ${proc.pid}: guard ${guardEval.reason} (${guardEval.detail}). Run \`node ${installScript} relaunch\` when idle.`
      );
      continue;
    }

    isCdpRelaunching = true;
    try {
      ignoredUnflaggedHostPids.add(proc.pid);
      deferredGuardLoggedPids.delete(proc.pid);
      confirmedGuardRelaunchAtByChannel.delete(proc.channel);
      fs.mkdirSync(CACHE_DIR, { recursive: true });
      const relaunchNowMs = Date.now();
      const reason = proc.hasUpdatedFlag ? 'cold-start-post-update' : 'cold-start-unflagged';
      const prevByChannel =
        guard && typeof guard.byChannel === 'object' && !Array.isArray(guard.byChannel) ? { ...guard.byChannel } : {};
      const prevChState = normalizeChannelGuardState(guard, proc.channel);
      const nextRecent = [
        ...prevChState.recentRelaunchTimestamps.filter(
          (ts) => ts <= relaunchNowMs + 5000 && relaunchNowMs - ts < CDP_RELAUNCH_BURST_WINDOW_MS
        ),
        relaunchNowMs
      ];
      prevByChannel[proc.channel] = {
        lastRelaunchAtMs: relaunchNowMs,
        lastOldPid: proc.pid,
        cdpConfirmedAtMs: 0,
        reason,
        recentRelaunchTimestamps: nextRecent
      };
      const nextGuard = {
        lastRelaunchAtMs: relaunchNowMs,
        lastChannel: proc.channel,
        lastOldPid: proc.pid,
        reason,
        walNote: walCheck.reason,
        handledPids: Array.from(new Set([...handledPids.slice(-15), proc.pid])),
        byChannel: prevByChannel
      };
      try {
        fs.writeFileSync(getCdpRelaunchGuardFile(), `${JSON.stringify(nextGuard, null, 2)}\n`, 'utf8');
      } catch {}

      const relaunchArgs = [...splitMacArgvPreservingSimpleFlags(proc.argv), '--remote-debugging-port=0'];
      const argsB64 = Buffer.from(JSON.stringify(relaunchArgs), 'utf8').toString('base64');
      const nodeBin =
        process.env.ANTIGRAVITY_NODE_PATH && fs.existsSync(process.env.ANTIGRAVITY_NODE_PATH)
          ? process.env.ANTIGRAVITY_NODE_PATH
          : process.execPath;

      // 通过 detached 子进程执行接力重启，确保 Sidecar 随宿主退出时仍能完成等待与重新拉起
      const helper = spawn(
        nodeBin,
        [installScript, 'relaunch-handoff', '--pid', String(proc.pid), '--app', proc.appPath, '--args-b64', argsB64],
        {
          cwd: os.homedir(),
          detached: true,
          stdio: 'ignore'
        }
      );
      helper.unref();
      console.log(
        `[Antigravity Daemon] Scheduled detached CDP handoff for ${proc.channel} PID ${proc.pid} (age=${proc.elapsedSec}s, updated=${proc.hasUpdatedFlag}, wal=${walCheck.reason})`
      );
      return true;
    } catch (err) {
      console.warn(`[Antigravity Daemon] Cold-start CDP handoff spawn error for PID ${proc.pid}: ${err?.message || err}`);
      return false;
    } finally {
      isCdpRelaunching = false;
    }
  }
  return false;
}

console.log(
  `[Antigravity Daemon] Started (${cachedPatchVersion}) | host=${IS_SIDECAR_HOSTED ? 'sidecar' : 'standalone'} | channel=${activeConfig.channel} | sqlite=${!!DatabaseSync} | safeMode=${SAFE_MODE}`
);

if (RUN_ONCE) {
  await stopStaleDaemonsBeforeStageBVerify();
}
await sync();
if (RUN_ONCE) {
  daemonExiting = true;
  closeAllBrowserWatchers();
  for (const [, entry] of attachedTargets.entries()) {
    try {
      entry.ws.close();
    } catch {}
  }
  process.exit(0);
} else {
  setInterval(sync, 2500);
}

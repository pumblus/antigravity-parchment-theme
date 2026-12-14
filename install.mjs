#!/usr/bin/env node
/**
 * antigravity-parchment-theme · macOS 一键安装、自检、安全模式验证、打包与回滚 CLI (install.mjs)
 * Forked from Anarcadia/chuanban-antigravity-theme-patch (MIT License)
 *
 * 支持子命令：
 *   node install.mjs install       [--channel auto|stable|insiders] [--preset high-contrast] [--legacy-launchd] [--target-dir <dir>]
 *   node install.mjs upgrade       [--check] [--from-local <repo-dir>] [--manifest-url <url>] [--force] [--target-dir <dir>]
 *   node install.mjs relaunch      [--channel auto|stable|insiders] [--force]
 *   node install.mjs install-fonts --from <font-folder-path>
 *   node install.mjs doctor        [--channel auto|stable|insiders] [--target-dir <dir>]
 *   node install.mjs verify        [--safe-mode] [--channel auto|stable|insiders] [--target-dir <dir>]
 *   node install.mjs rollback      [--skip-service-restart] [--target-dir <dir>]
 *   node install.mjs uninstall     [--target-dir <dir>]
 *   node install.mjs build-manifest
 *   node install.mjs pack
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import crypto from 'node:crypto';
import { execSync, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 屏蔽 Node 22.x 动态探测 node:sqlite 时的 ExperimentalWarning 噪声，保持 doctor/verify JSON 输出纯净
const _origEmitWarning = process.emitWarning;
process.emitWarning = function (warning, ...rest) {
  const type = typeof rest[0] === 'string' ? rest[0] : rest[0] && rest[0].type;
  if (type === 'ExperimentalWarning' || (warning && warning.name === 'ExperimentalWarning')) return;
  return _origEmitWarning.call(this, warning, ...rest);
};

const GOOGLE_DRIVE_URL = 'https://drive.google.com/drive/folders/1NX92SgVUqtSjWg6bt6sIJXy-cn7J_boC';
const UPSTREAM_REPO_URL = 'https://github.com/Anarcadia/chuanban-antigravity-theme-patch';
const GITHUB_REPO_URL = 'https://github.com/pumblus/antigravity-parchment-theme';
const OFFICIAL_LATEST_JSON_URL = `${GITHUB_REPO_URL}/releases/latest/download/latest.json`;
const MANIFEST_NAME = 'antigravity-parchment-theme';
const PATCH_VERSION = '6.3.16-eric.2';
const MIN_ANTIGRAVITY_VERSION = '2.34.0';
const ALLOWED_MANIFEST_NAMES = new Set([MANIFEST_NAME, 'chuanban-antigravity-theme-patch']);
const DETERMINISTIC_ZIP_MTIME = new Date('2026-01-01T00:00:00Z');

const args = process.argv.slice(2);
const subcommand = args.find((a) => !a.startsWith('-')) || 'help';
const hasFlag = (f) => args.some((a) => a === f || a.startsWith(f + '='));
function getArg(flag, fallback = null) {
  for (let i = 0; i < args.length; i++) {
    if (args[i] === flag && i + 1 < args.length) return args[i + 1];
    if (args[i].startsWith(flag + '=')) return args[i].slice(flag.length + 1);
  }
  return fallback;
}

function sha256File(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function canonicalPath(p) {
  const resolved = path.resolve(p);
  try {
    return fs.realpathSync.native ? fs.realpathSync.native(resolved) : fs.realpathSync(resolved);
  } catch {
    const parent = path.dirname(resolved);
    if (parent && parent !== resolved) return path.join(canonicalPath(parent), path.basename(resolved));
    return resolved;
  }
}

function isSameTargetPath(a, b) {
  const pa = canonicalPath(a);
  const pb = canonicalPath(b);
  return process.platform === 'darwin'
    ? pa.toLowerCase() === pb.toLowerCase()
    : pa === pb;
}

function assertMacOsHost(action) {
  if (process.platform !== 'darwin') {
    throw new Error(`This macOS-only fork does not support ${action} on ${process.platform}.`);
  }
}

function resolveGlobalInstallDir() {
  return path.join(os.homedir(), '.gemini', 'antigravity', 'theme-patch');
}

function resolveDefaultTargetDir() {
  const installed = resolveGlobalInstallDir();
  if (fs.existsSync(path.join(installed, 'core', 'daemon.mjs'))) {
    return installed;
  }
  return __dirname;
}

// ============================================================================
// 1. 生成与校验 core/manifest.json 及 dist/ 发行包
// ============================================================================
function buildManifest(baseDir = __dirname) {
  const coreDir = path.join(baseDir, 'core');
  const files = ['daemon.mjs', 'runtime.js', 'theme.css', 'i18n.json'];
  const entries = {};
  for (const name of files) {
    const p = path.join(coreDir, name);
    if (!fs.existsSync(p)) {
      throw new Error(`Missing core file: ${p}`);
    }
    const stat = fs.statSync(p);
    entries[name] = {
      sha256: sha256File(p),
      bytes: stat.size
    };
  }
  const manifest = {
    name: MANIFEST_NAME,
    version: PATCH_VERSION,
    minNodeVersion: '22.0.0',
    minAntigravityVersion: MIN_ANTIGRAVITY_VERSION,
    fullMetricsNodeVersion: '22.13.0',
    distribution: {
      githubRepo: GITHUB_REPO_URL,
      upstreamRepo: UPSTREAM_REPO_URL
    },
    files: entries
  };
  const manifestPath = path.join(coreDir, 'manifest.json');
  const nextRaw = JSON.stringify(manifest, null, 2) + '\n';
  const prevRaw = fs.existsSync(manifestPath) ? fs.readFileSync(manifestPath, 'utf8') : null;
  if (prevRaw !== nextRaw) {
    fs.writeFileSync(manifestPath, nextRaw, 'utf8');
  }
  return manifest;
}

function extractTopChangelogBullets(baseDir, maxItems = 6) {
  for (const rel of ['FORK.md', 'CHANGELOG.md']) {
    const full = path.join(baseDir, rel);
    if (!fs.existsSync(full)) continue;
    try {
      const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
      let inLatestSection = false;
      const bullets = [];
      for (const line of lines) {
        if (/^##\s+/.test(line)) {
          if (inLatestSection) break;
          if (/\d+\.\d+\.\d+/.test(line)) {
            inLatestSection = true;
          }
          continue;
        }
        if (!inLatestSection) continue;
        const m = line.match(/^\s*(?:[-*]|\d+\.)\s+(.+)$/);
        if (m) {
          const clean = m[1]
            .replace(/\*\*/g, '')
            .replace(/`([^`]+)`/g, '$1')
            .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
            .trim();
          if (clean) {
            bullets.push(clean.length > 160 ? clean.slice(0, 157) + '…' : clean);
            if (bullets.length >= maxItems) return bullets;
          }
        }
      }
      if (bullets.length > 0) return bullets;
    } catch {}
  }
  return [];
}

function packAndVerifyDeterministicZip(baseDir, zipPath, entriesToPack, manifest) {
  if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
  const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-pack-'));
  try {
    for (const item of entriesToPack) {
      const dest = path.join(stageDir, ...item.entry.split('/'));
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(item.abs, dest);
      try {
        fs.utimesSync(dest, DETERMINISTIC_ZIP_MTIME, DETERMINISTIC_ZIP_MTIME);
      } catch {}
    }
    const r = spawnSync('zip', ['-q', '-X', zipPath, ...entriesToPack.map((e) => e.entry)], {
      cwd: stageDir,
      stdio: 'inherit'
    });
    if (r.status !== 0) throw new Error(`zip command failed for ${path.basename(zipPath)}`);
  } finally {
    fs.rmSync(stageDir, { recursive: true, force: true });
  }
  // 逐文件校验 zip 内 core/* 的 SHA-256 与字节数与 manifest 完全一致，杜绝脏包发布
  for (const [name, meta] of Object.entries(manifest.files)) {
    const uz = spawnSync('unzip', ['-p', zipPath, `core/${name}`], { maxBuffer: 20 * 1024 * 1024 });
    if (uz.status !== 0) {
      fs.unlinkSync(zipPath);
      throw new Error(`Verification failed: missing core/${name} in ${path.basename(zipPath)}`);
    }
    const actualSha = crypto.createHash('sha256').update(uz.stdout).digest('hex');
    if (actualSha !== meta.sha256 || uz.stdout.length !== meta.bytes) {
      fs.unlinkSync(zipPath);
      throw new Error(
        `Verification failed for core/${name} in ${path.basename(zipPath)}: expected ${meta.sha256} (${meta.bytes}B), got ${actualSha} (${uz.stdout.length}B)`
      );
    }
  }
  return {
    zipPath,
    sha256: sha256File(zipPath),
    bytes: fs.statSync(zipPath).size
  };
}

function buildDistZip(baseDir = __dirname) {
  const manifest = buildManifest(baseDir);
  const distDir = path.join(baseDir, 'dist');
  fs.mkdirSync(distDir, { recursive: true });
  const fullZipName = `${manifest.name}-v${manifest.version}.zip`;
  const coreZipName = `core-update-v${manifest.version}.zip`;
  const zipPath = path.join(distDir, fullZipName);
  const coreZipPath = path.join(distDir, coreZipName);

  const includeItems = [
    'LICENSE',
    'SKILL.md',
    'README.md',
    'FORK.md',
    'CHANGELOG.md',
    'install.mjs',
    '.gitattributes',
    '.gitignore',
    'core',
    'themes',
    'mcp/token-analytics/server.mjs',
    'mcp/token-analytics/engine.mjs',
    'mcp/token-analytics/app.html',
    'scripts/build-themes.mjs',
    'scripts/build-mcp-app.mjs',
    'user',
    'assets'
  ].filter((item) => fs.existsSync(path.join(baseDir, item)));

  const allowedUserFiles = new Set(['config.json', 'custom.css', 'custom.js', 'i18n.override.json']);
  const skipNames = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);
  const collectEntriesFromList = (roots) => {
    const list = [];
    const walk = (relPosix) => {
      const fullPath = path.join(baseDir, ...relPosix.split('/'));
      if (!fs.existsSync(fullPath)) return;
      const st = fs.statSync(fullPath);
      if (st.isDirectory()) {
        for (const child of fs.readdirSync(fullPath).sort()) {
          if (skipNames.has(child)) continue;
          if (relPosix === 'user' && !allowedUserFiles.has(child)) continue;
          walk(`${relPosix}/${child}`);
        }
      } else if (st.isFile()) {
        list.push({ abs: fullPath, entry: relPosix });
      }
    };
    for (const item of roots) walk(item.replace(/\\/g, '/'));
    return list;
  };

  const fullEntries = collectEntriesFromList(includeItems);
  const coreEntries = collectEntriesFromList(
    [
      'LICENSE',
      'install.mjs',
      'core',
      'themes',
      'mcp/token-analytics/server.mjs',
      'mcp/token-analytics/engine.mjs',
      'mcp/token-analytics/app.html'
    ].filter((item) => fs.existsSync(path.join(baseDir, item)))
  );

  const fullPack = packAndVerifyDeterministicZip(baseDir, zipPath, fullEntries, manifest);
  const corePack = packAndVerifyDeterministicZip(baseDir, coreZipPath, coreEntries, manifest);

  const tag = `v${manifest.version}`;
  const latestMeta = {
    name: manifest.name,
    version: manifest.version,
    releasedAt: new Date().toISOString(),
    minNodeVersion: manifest.minNodeVersion,
    minAntigravityVersion: manifest.minAntigravityVersion,
    changelog: extractTopChangelogBullets(baseDir, 6),
    coreUpdateBundle: {
      url: `${GITHUB_REPO_URL}/releases/download/${tag}/${coreZipName}`,
      sha256: corePack.sha256,
      bytes: corePack.bytes
    },
    fullBundle: {
      url: `${GITHUB_REPO_URL}/releases/download/${tag}/${fullZipName}`,
      sha256: fullPack.sha256,
      bytes: fullPack.bytes
    },
    fullReleaseUrl: `${GITHUB_REPO_URL}/releases/tag/${tag}`
  };
  const latestJsonPath = path.join(distDir, 'latest.json');
  fs.writeFileSync(latestJsonPath, JSON.stringify(latestMeta, null, 2) + '\n', 'utf8');

  return {
    zipPath: fullPack.zipPath,
    coreZipPath: corePack.zipPath,
    latestJsonPath,
    version: manifest.version,
    filesVerified: Object.keys(manifest.files).length
  };
}

function verifyCoreIntegrity(baseDir = __dirname) {
  const coreDir = path.join(baseDir, 'core');
  const manifestPath = path.join(coreDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    return { ok: false, reason: 'missing manifest.json', modified: [] };
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const modified = [];
  for (const [name, meta] of Object.entries(manifest.files || {})) {
    const p = path.join(coreDir, name);
    if (!fs.existsSync(p)) {
      modified.push({ file: name, status: 'missing' });
      continue;
    }
    const actualHash = sha256File(p);
    if (actualHash !== meta.sha256) {
      modified.push({ file: name, status: 'modified', expected: meta.sha256, actual: actualHash });
    }
  }
  return { ok: modified.length === 0, manifest, modified };
}

// ============================================================================
// 2. 环境、字体、argv.json 与实时 CDP 窗口检查
// ============================================================================
// Diagnostics only: never start/stop apps or infer CDP readiness from argv.json.
function parseDevToolsPort(raw) {
  const first = String(raw || '').trim().split(/\r?\n/)[0];
  const port = /^\d+$/.test(first) ? Number(first) : 0;
  return Number.isInteger(port) && port > 0 && port <= 65535 ? port : null;
}

function parseMacHostProcesses(output) {
  const hosts = [];
  for (const line of String(output).split('\n')) {
    const match = line.trim().match(/^(\d+)\s+(.+)$/);
    if (!match) continue;
    // Anchor the actual executable, not a shell command mentioning the app.
    const app = match[2].match(/^(.+\/Antigravity( - Insiders)?\.app\/Contents\/MacOS\/Antigravity)(?:\s+(.*))?$/);
    if (!app || !app[1].startsWith('/') || /\s-/.test(app[1].slice(0, app[1].indexOf('/Antigravity')))) continue;
    const argv = app[3] || '';
    if (/(?:^|\s)--(?:type|import)(?:=|\s)|--ms-enable-electron-run-as-node|sidecar_sdk/.test(argv)) continue;
    hosts.push({ pid: Number(match[1]), channel: app[2] ? 'insiders' : 'stable',
      hasCdpFlag: /(?:^|\s)--remote-debugging-port(?:=|\s)\d+(?=\s|$)/.test(argv) });
  }
  return hosts;
}

function probeHostProcesses() {
  // Other platforms deliberately report unknown, rather than an unsafe guess.
  if (process.platform !== 'darwin') return { known: false, processes: [] };
  try {
    const result = spawnSync('/bin/ps', ['-axo', 'pid=,command='], {
      encoding: 'utf8', timeout: 1500, maxBuffer: 4 * 1024 * 1024
    });
    if (result.error || result.status !== 0) return { known: false, processes: [] };
    return { known: true, processes: parseMacHostProcesses(result.stdout) };
  } catch { return { known: false, processes: [] }; }
}

function httpGetLocalJson(port, urlPath, timeoutMs = 450, maxBytes = 0) {
  return new Promise((resolve) => {
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return resolve({ ok: false, statusCode: 0, value: null });
    }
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
        return done({ ok: false, statusCode: res.statusCode || 0, value: null });
      }
      let data = '';
      res.on('error', () => done({ ok: false, statusCode: res.statusCode || 0, value: null }));
      res.on('data', (chunk) => {
        data += chunk;
        if (maxBytes > 0 && data.length > maxBytes) {
          req.destroy();
          done({ ok: false, statusCode: res.statusCode || 0, value: null });
        }
      });
      res.on('end', () => {
        try {
          done({ ok: true, statusCode: res.statusCode || 0, value: JSON.parse(data) });
        } catch {
          done({ ok: false, statusCode: res.statusCode || 0, value: null });
        }
      });
    });
    req.on('error', () => done({ ok: false, statusCode: 0, value: null }));
    req.on('timeout', () => {
      req.destroy();
      done({ ok: false, statusCode: 0, value: null });
    });
  });
}

async function probeCdpEndpoint(port) {
  const res = await httpGetLocalJson(port, '/json/version', 450, 65536);
  if (!res.ok || !res.value || typeof res.value !== 'object' || Array.isArray(res.value)) return false;
  try {
    const value = res.value;
    const url = new URL(value.webSocketDebuggerUrl);
    return (
      typeof value.Browser === 'string' &&
      url.protocol === 'ws:' &&
      ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) &&
      Number(url.port) === port &&
      !url.username &&
      !url.password &&
      url.pathname.startsWith('/devtools/browser/')
    );
  } catch {
    return false;
  }
}

function classifyCdpStatus({ livePort, portFileExists, processKnown, processes }) {
  // This establishes a live CDP endpoint, not an authenticated Antigravity host.
  // Host identity and injection are separately verified by inspectLiveWindow.
  if (livePort) return 'endpoint_reachable';
  if (!processKnown) return portFileExists ? 'stale_port_file_process_unknown' : 'process_unknown';
  if (!processes.length) return portFileExists ? 'stale_port_file_app_not_running' : 'app_not_running';
  if (processes.some(p => p.hasCdpFlag)) return 'flag_present_endpoint_unreachable';
  return 'running_without_cdp_flag';
}

async function detectEnvironment(channel = 'auto') {
  const nodeVer = process.versions.node;
  const [major, minor] = nodeVer.split('.').map((n) => parseInt(n, 10));
  const nodeBasicOk = major >= 22;

  let sqliteAvailable = false;
  try {
    const mod = await import('node:sqlite').catch(() => null);
    sqliteAvailable = !!(mod && typeof mod.DatabaseSync === 'function');
  } catch {
    sqliteAvailable = false;
  }

  const home = os.homedir();
  const fontDirs = [path.join(home, 'Library/Fonts'), '/Library/Fonts'];

  let allFontFiles = [];
  for (const d of fontDirs) {
    try {
      if (fs.existsSync(d)) {
        allFontFiles.push(...fs.readdirSync(d));
      }
    } catch {}
  }

  const hasAnthropicFont = allFontFiles.some((f) => /Anthropic/i.test(f));
  const hasSarasaFont = allFontFiles.some((f) => /Sarasa|更纱/i.test(f));

  const checkSingleChannel = (ch) => {
    const isInsiders = ch === 'insiders';
    const appDirName = isInsiders ? 'Antigravity - Insiders' : 'Antigravity';
    const portFile = path.join(home, 'Library/Application Support', appDirName, 'DevToolsActivePort');
    const appPath = isInsiders ? '/Applications/Antigravity - Insiders.app' : '/Applications/Antigravity.app';
    const portFileExists = fs.existsSync(portFile);
    const appExists = fs.existsSync(appPath);
    return {
      channel: ch,
      appExists,
      portFile,
      portFileExists
    };
  };

  const channels = { stable: checkSingleChannel('stable'), insiders: checkSingleChannel('insiders') };
  const processProbe = probeHostProcesses();
  const selected = channel === 'auto' ? ['stable', 'insiders'] : [channel === 'insiders' ? 'insiders' : 'stable'];
  for (const ch of selected) {
    const info = channels[ch];
    let recordedPort = null;
    try { recordedPort = parseDevToolsPort(fs.readFileSync(info.portFile, 'utf8')); } catch {}
    const candidates = [...new Set([recordedPort, info.appExists ? (ch === 'insiders' ? 9223 : 9222) : null].filter(Boolean))];
    let livePort = null;
    for (const port of candidates) if (await probeCdpEndpoint(port)) { livePort = port; break; }
    const processes = processProbe.processes.filter(p => p.channel === ch);
    Object.assign(info, { recordedPort, livePort, processKnown: processProbe.known, processes });
    info.cdpStatus = classifyCdpStatus(info);
  }
  const chosen = selected.map(ch => channels[ch]);
  const chInfo = chosen.find(info => info.livePort) || chosen.find(info => info.portFileExists) || chosen[0];
  let appVersion = null;
  const envLsVer = String(process.env.ANTIGRAVITY_LS_VERSION || '').match(/(\d+\.\d+\.\d+)/);
  if (envLsVer) {
    appVersion = envLsVer[1];
  } else if (process.platform === 'darwin') {
    const plistApp = channels.stable.appExists
      ? '/Applications/Antigravity.app/Contents/Info.plist'
      : channels.insiders.appExists
        ? '/Applications/Antigravity - Insiders.app/Contents/Info.plist'
        : null;
    if (plistApp && fs.existsSync(plistApp)) {
      const r = spawnSync('/usr/bin/defaults', ['read', plistApp, 'CFBundleShortVersionString'], {
        encoding: 'utf8',
        timeout: 1500
      });
      if (r.status === 0) {
        appVersion = String(r.stdout || '').trim().match(/(\d+\.\d+\.\d+)/)?.[1] || null;
      }
    }
  }

  return {
    nodeVer,
    major,
    minor,
    nodeBasicOk,
    sqliteAvailable,
    tier: sqliteAvailable
      ? 'FULL (>= 22.13, Theme + Fonts + i18n + SQLite Live Metrics)'
      : nodeBasicOk
      ? 'STANDARD (22.0~22.12, Theme + Fonts + i18n; SQLite Metrics gracefully disabled)'
      : 'UNSUPPORTED (< 22.0, requires Node 22+)',
    hasAnthropicFont,
    hasSarasaFont,
    channel,
    appExists: chosen.some(info => info.appExists),
    appVersion,
    portFile: chInfo.portFile,
    portFileExists: chosen.some(info => info.portFileExists),
    cdpStatus: chInfo.cdpStatus,
    cdpGuidance:
      'Antigravity 2.33+ requires --remote-debugging-port=0. When hosted via Sidecar plugin with cdpAutoRelaunch enabled, cold-start/post-update windows without CDP auto-relaunch when idle; or run `node install.mjs relaunch` manually.',
    channels
  };
}

function isAllowedOrigin(urlStr) {
  if (!urlStr || typeof urlStr !== 'string') return false;
  try {
    const url = new URL(urlStr);
    if (url.protocol === 'vscode-file:') return true;
    return ['http:', 'https:'].includes(url.protocol) && ['127.0.0.1', 'localhost'].includes(url.hostname) && !url.username && !url.password;
  } catch { return false; }
}

function fetchTargetsFromPort(port) {
  return httpGetLocalJson(port, '/json/list', 450).then((res) => (res.ok && Array.isArray(res.value) ? res.value : []));
}

async function inspectLiveWindow(portFileOrEnv, fallbackPort = 9222) {
  const candidateFiles = [];
  const candidatePorts = [];

  if (portFileOrEnv && typeof portFileOrEnv === 'object' && portFileOrEnv.channels) {
    if (portFileOrEnv.portFile) candidateFiles.push(portFileOrEnv.portFile);
    if (portFileOrEnv.channel !== 'insiders' && portFileOrEnv.channels.stable?.portFile) candidateFiles.push(portFileOrEnv.channels.stable.portFile);
    if (portFileOrEnv.channel !== 'stable' && portFileOrEnv.channels.insiders?.portFile) candidateFiles.push(portFileOrEnv.channels.insiders.portFile);
    if (portFileOrEnv.channel !== 'insiders' && portFileOrEnv.channels.stable?.appExists !== false) candidatePorts.push(9222);
    if (portFileOrEnv.channel !== 'stable' && portFileOrEnv.channels.insiders?.appExists) candidatePorts.push(9223);
  } else if (typeof portFileOrEnv === 'string' && portFileOrEnv) {
    candidateFiles.push(portFileOrEnv);
    if (fallbackPort > 0) candidatePorts.push(fallbackPort);
  } else if (fallbackPort > 0) {
    candidatePorts.push(fallbackPort);
  }

  let port = null;
  let targets = [];
  const triedPorts = new Set();

  for (const pf of candidateFiles) {
    if (pf && fs.existsSync(pf)) {
      let first = '';
      try { first = fs.readFileSync(pf, 'utf8').trim().split(/\r?\n/)[0]; } catch {}
      const parsed = /^\d+$/.test(first) ? Number(first) : 0;
      if (parsed > 0 && parsed <= 65535 && !triedPorts.has(parsed)) {
        triedPorts.add(parsed);
        const res = await fetchTargetsFromPort(parsed);
        if (res.length > 0) {
          port ||= parsed;
          targets.push(...res.map(target => ({ ...target, diagnosticPort: parsed })));
        }
      }
    }
  }
  {
    for (const fb of candidatePorts) {
      if (fb > 0 && !triedPorts.has(fb)) {
        triedPorts.add(fb);
        const fbTargets = await fetchTargetsFromPort(fb);
        if (fbTargets.length > 0) {
          port ||= fb;
          targets.push(...fbTargets.map(target => ({ ...target, diagnosticPort: fb })));
        }
      }
    }
  }
  if (!port || targets.length === 0) {
    return { reachable: false, reason: 'No active CDP port responded (checked DevToolsActivePort & fallback port 9222)' };
  }

  const pages = targets.filter(
    (t) =>
      t.type === 'page' &&
      t.webSocketDebuggerUrl &&
      !String(t.url || '').startsWith('devtools://') &&
      isAllowedOrigin(t.url) &&
      !String(t.title || '').includes('Launchpad')
  );

  if (pages.length === 0) {
    return { reachable: true, port, pages: 0, reason: 'No active workbench page target' };
  }

  const evaluatePageState = (candidate) =>
    new Promise((resolve) => {
      const ws = new WebSocket(candidate.webSocketDebuggerUrl);
      const timer = setTimeout(() => {
        try {
          ws.close();
        } catch {}
        resolve(null);
      }, 2000);
      ws.addEventListener('open', () => {
        ws.send(
          JSON.stringify({
            id: 1,
            method: 'Runtime.evaluate',
            params: {
              expression: `(() => {
                const extCliPills = typeof document !== 'undefined' && typeof document.querySelectorAll === 'function'
                  ? Array.from(document.querySelectorAll('[data-ag-ext-cli-pill="1"]'))
                  : [];
                const nativePerfSections = typeof document !== 'undefined' && typeof document.querySelectorAll === 'function'
                  ? Array.from(document.querySelectorAll('[data-ag-native-ctx-ext="1"]'))
                  : [];
                return {
                  __isHost: !!(
                    (window.location && window.location.protocol === 'vscode-file:') ||
                    (window.__APP_CONFIG__ && window.__APP_CONFIG__.productName === 'antigravity') ||
                    (window.electronNative && (
                      (typeof window.electronNative.setTitleBarOverlay === 'function' && window.nativeStorage && typeof window.nativeStorage.getItems === 'function') ||
                      (typeof window.electronNative.getZoomLevel === 'function' && window.electronNative.wcvBrowser && typeof window.electronNative.wcvBrowser.setThemeColor === 'function')
                    )) ||
                    (typeof document !== 'undefined' && typeof document.querySelector === 'function' && document.querySelector('link[href*="/jetbox.css"], body[data-agy-theme], body[data-newux-theme], [id="antigravity.agentSidePanelInputBox"]'))
                  ),
                  version: window.__ag_patch_version || null,
                  bodyReady: window.__ag_body_ready === true,
                  hasStyle: !!document.getElementById('ag-custom-fonts'),
                  hasWidgetStyle: !!document.getElementById('ag-ui-widgets'),
                  hasUserStyle: !!document.getElementById('antigravity-user-custom-style'),
                  preset: document.documentElement ? document.documentElement.getAttribute('data-ag-preset') : null,
                  themeMode: document.documentElement ? document.documentElement.getAttribute('data-ag-theme-mode') : null,
                  uiLang: document.documentElement ? document.documentElement.getAttribute('data-ag-lang') : null,
                  pageType: document.documentElement ? document.documentElement.getAttribute('data-ag-page-type') : null,
                  waxSeal: document.documentElement ? document.documentElement.getAttribute('data-ag-wax-seal') : null,
                  dictCount: window.__ag_i18n_dict ? Object.keys(window.__ag_i18n_dict).length : 0,
                  i18nObserverActive: Boolean(window.__ag_i18n_observer),
                  protoSafe: window.__ag_i18n_dict ? Object.getPrototypeOf(window.__ag_i18n_dict) === null : false,
                  ctxPopoverExtReady: window.__ag_ctx_popover_ext_ready === true,
                  nativePerfMounted: nativePerfSections.length > 0,
                  extCliPillCount: extCliPills.length,
                  extCliText: extCliPills[0] ? (extCliPills[0].textContent || null) : null
                };
              })()`,
              returnByValue: true
            }
          })
        );
      });
      ws.addEventListener('message', (ev) => {
        try {
          const msg = JSON.parse(String(ev.data));
          if (msg.id === 1) {
            clearTimeout(timer);
            ws.close();
            resolve(msg.result?.result?.value || null);
          }
        } catch {}
      });
      ws.addEventListener('error', () => {
        clearTimeout(timer);
        resolve(null);
      });
    });

  let selected = null;
  let firstHostCandidate = null;

  for (const candidate of pages) {
    const rawState = await evaluatePageState(candidate);
    if (rawState === null) {
      continue;
    }
    const isHost = rawState.__isHost === true;
    const cleanState = { ...rawState };
    delete cleanState.__isHost;
    if (isHost) {
      if (cleanState.hasStyle === true) {
        selected = { page: candidate, state: cleanState };
        break;
      }
      if (!firstHostCandidate) {
        firstHostCandidate = { page: candidate, state: cleanState };
      }
    }
  }

  if (!selected) {
    selected = firstHostCandidate;
  }
  if (!selected) {
    return { reachable: true, port, pages: 0, reason: 'No active workbench page target' };
  }

  return {
    reachable: true,
    port: selected.page.diagnosticPort || port,
    targetId: selected.page.id,
    title: selected.page.title,
    state: selected.state
  };
}

// ============================================================================
// 3. 子命令实现：doctor / install / verify / rollback / uninstall
// ============================================================================
function extractBaseSemverTuple(verStr) {
  const m = String(verStr || '').match(/v?(\d+)\.(\d+)\.(\d+)/i);
  if (!m) return null;
  return [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10)];
}

function compareSemverTuples(a, b) {
  if (!a || !b) return 0;
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1;
  }
  return 0;
}

function inspectSourceSync(sourceDir, targetDir) {
  if (isSameTargetPath(sourceDir, targetDir)) {
    return { sameDirectory: true, inSync: true, sourceOlder: false, outdatedFiles: [] };
  }
  const srcManifestPath = path.join(sourceDir, 'core', 'manifest.json');
  const dstManifestPath = path.join(targetDir, 'core', 'manifest.json');
  if (!fs.existsSync(srcManifestPath)) return null;
  if (!fs.existsSync(dstManifestPath)) {
    return {
      sourceDir,
      targetDir,
      inSync: false,
      sourceOlder: false,
      reason: 'target_manifest_missing',
      outdatedFiles: ['core/manifest.json']
    };
  }
  try {
    const srcManifest = JSON.parse(fs.readFileSync(srcManifestPath, 'utf8'));
    const dstManifest = JSON.parse(fs.readFileSync(dstManifestPath, 'utf8'));
    const fileNames = new Set([
      ...Object.keys(srcManifest.files || {}),
      ...Object.keys(dstManifest.files || {})
    ]);
    const outdatedFiles = [];
    for (const name of fileNames) {
      const srcFile = path.join(sourceDir, 'core', name);
      const dstFile = path.join(targetDir, 'core', name);
      const srcSha = fs.existsSync(srcFile) ? sha256File(srcFile) : null;
      const dstSha = fs.existsSync(dstFile) ? sha256File(dstFile) : null;
      if (srcSha !== dstSha) {
        outdatedFiles.push(`core/${name}`);
      }
    }
    if (sha256File(srcManifestPath) !== sha256File(dstManifestPath)) {
      outdatedFiles.push('core/manifest.json');
    }
    const srcInstaller = path.join(sourceDir, 'install.mjs');
    const dstInstaller = path.join(targetDir, 'install.mjs');
    if (fs.existsSync(srcInstaller) && fs.existsSync(dstInstaller) && sha256File(srcInstaller) !== sha256File(dstInstaller)) {
      outdatedFiles.push('install.mjs');
    }
    const mcpFiles =
      typeof MCP_TOKEN_ANALYTICS_RUNTIME_FILES !== 'undefined'
        ? MCP_TOKEN_ANALYTICS_RUNTIME_FILES
        : ['app.html', 'engine.mjs', 'server.mjs'];
    if (mcpFiles.every((f) => fs.existsSync(path.join(sourceDir, 'mcp', 'token-analytics', f)))) {
      for (const f of mcpFiles) {
        const srcMcpFile = path.join(sourceDir, 'mcp', 'token-analytics', f);
        const dstMcpFile = path.join(targetDir, 'mcp', 'token-analytics', f);
        if (!fs.existsSync(dstMcpFile) || sha256File(srcMcpFile) !== sha256File(dstMcpFile)) {
          outdatedFiles.push(`mcp/token-analytics/${f}`);
        }
      }
    }
    const verCmp = compareSemverTuples(
      extractBaseSemverTuple(srcManifest.version),
      extractBaseSemverTuple(dstManifest.version)
    );
    const sourceOlder = verCmp < 0;
    return {
      sourceDir,
      targetDir,
      sourceVersion: srcManifest.version || null,
      targetVersion: dstManifest.version || null,
      sourceOlder,
      inSync: outdatedFiles.length === 0,
      outdatedFiles,
      syncHint:
        outdatedFiles.length > 0 && !sourceOlder
          ? `node ${JSON.stringify(path.join(sourceDir, 'install.mjs'))} install`
          : null
    };
  } catch {
    return null;
  }
}

function isThemeStyleExpected(targetDir) {
  const userConfigPath = path.join(targetDir, 'user', 'config.json');
  try {
    if (!fs.existsSync(userConfigPath)) return true;
    const cfg = JSON.parse(fs.readFileSync(userConfigPath, 'utf8').replace(/^\uFEFF/, ''));
    if (!cfg || typeof cfg !== 'object') return true;
    if (cfg.enabled === false) return false;
    const mods = cfg.modules && typeof cfg.modules === 'object' ? cfg.modules : {};
    if (mods.theme === false) return false;
    if (mods.themeColors === false && mods.editorialCss === false) return false;
    return true;
  } catch {
    return true;
  }
}

function evaluateLiveInjectionOk(live, themeExpected = true) {
  if (!live || !live.reachable || !live.state) return false;
  if (live.state.bodyReady !== true || !live.state.version) return false;
  if (themeExpected && live.state.hasStyle !== true) return false;
  return true;
}

function buildDoctorI18nSection(targetDir, integrity, live, isCustomSandboxTarget = false) {
  let installedDictCount = 0;
  try {
    const i18nPath = path.join(targetDir, 'core', 'i18n.json');
    if (fs.existsSync(i18nPath)) {
      const parsed = JSON.parse(fs.readFileSync(i18nPath, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        installedDictCount = Object.keys(parsed).length;
      }
    }
  } catch {}

  let patchEnabled = true;
  let i18nModuleEnabled = true;
  let installedLocale = installedDictCount > 0 ? 'zh-CN' : 'none';
  try {
    const cfgPath = path.join(targetDir, 'user', 'config.json');
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8').replace(/^\uFEFF/, ''));
      if (cfg && typeof cfg === 'object') {
        if (cfg.enabled === false) patchEnabled = false;
        if (cfg.modules && cfg.modules.i18n === false) i18nModuleEnabled = false;
        if (typeof cfg.installedLocale === 'string' && cfg.installedLocale.trim()) {
          installedLocale = cfg.installedLocale.trim();
        }
      }
    }
  } catch {}

  const isEnglishEdition = installedDictCount === 0 || installedLocale === 'none';
  const enabledInConfig = Boolean(patchEnabled && i18nModuleEnabled && !isEnglishEdition);
  const windowReachable = Boolean(live && live.reachable);
  const st = live && live.state ? live.state : null;
  const liveDictCount = st && typeof st.dictCount === 'number' ? st.dictCount : 0;
  const uiLang = st && typeof st.uiLang === 'string' ? st.uiLang : null;
  const runtimeInjected = Boolean(st && st.version);
  const observerActive = Boolean(st && st.i18nObserverActive);
  const loadedInWindow = Boolean(windowReachable && runtimeInjected && liveDictCount > 0);

  let status = 'unknown';
  let warning = null;
  let remediation = null;
  const verifyCmd = `node ${JSON.stringify(path.join(targetDir, 'install.mjs'))} verify`;

  if (isEnglishEdition) {
    status = 'english_edition';
  } else if (!patchEnabled || !i18nModuleEnabled || (runtimeInjected && uiLang === 'en')) {
    status = 'disabled_by_user';
  } else if (isCustomSandboxTarget || !windowReachable) {
    status = 'window_not_running';
  } else if (!runtimeInjected) {
    status = 'daemon_not_injected';
    warning =
      'i18n dictionary is installed and enabled, but the live Antigravity window has no active theme/i18n runtime injection (check background daemon).';
    remediation = verifyCmd;
  } else if (liveDictCount === 0 || !observerActive) {
    status = 'dict_empty_or_observer_stopped';
    warning =
      'Theme runtime is attached, but live i18n dictionary is empty or translation observer is inactive.';
    remediation = verifyCmd;
  } else {
    status = 'active';
  }

  return {
    edition: isEnglishEdition ? 'en-lightweight' : 'zh-CN',
    installed: Boolean(integrity && integrity.ok && installedDictCount > 0),
    installedDictCount,
    enabledInConfig,
    windowReachable,
    loadedInWindow,
    observerActive,
    liveDictCount,
    uiLang,
    status,
    warning,
    remediation
  };
}

async function runDoctor() {
  const channel = getArg('--channel', 'auto');
  const defaultTarget = resolveGlobalInstallDir();
  const targetDir = path.resolve(getArg('--target-dir', resolveDefaultTargetDir()));
  const isCustomSandboxTarget =
    hasFlag('--target-dir') || !isSameTargetPath(targetDir, defaultTarget);
  const env = await detectEnvironment(channel);
  const integrity = verifyCoreIntegrity(targetDir);
  const sourceSync = inspectSourceSync(__dirname, targetDir);
  const live = await inspectLiveWindow(env);
  const themeExpected = isThemeStyleExpected(targetDir);
  const injectionReady = evaluateLiveInjectionOk(live, themeExpected);

  const report = {
    ok: Boolean(env.nodeBasicOk && integrity.ok && injectionReady),
    coreReady: Boolean(env.nodeBasicOk && integrity.ok),
    injectionReady: Boolean(injectionReady),
    node: {
      version: env.nodeVer,
      execPath: process.execPath,
      serviceExecPath: resolveStableNodeExecPath(),
      tier: env.tier
    },
    fonts: {
      anthropicInstalled: env.hasAnthropicFont,
      sarasaInstalled: env.hasSarasaFont,
      downloadUrl: !env.hasAnthropicFont || !env.hasSarasaFont ? GOOGLE_DRIVE_URL : null
    },
    antigravity: {
      channel: env.channel,
      appExists: env.appExists,
      appVersion: env.appVersion,
      portFile: env.portFile,
      portFileExists: env.portFileExists,
      channels: env.channels,
      cdpStatus: env.cdpStatus,
      cdpGuidance: env.cdpGuidance
    },
    hosting: inspectHostingState(targetDir),
    i18n: buildDoctorI18nSection(targetDir, integrity, live, isCustomSandboxTarget),
    coreIntegrity: {
      targetDir,
      clean: integrity.ok,
      modifiedFiles: integrity.modified,
      ...(sourceSync && !sourceSync.sameDirectory ? { sourceSync } : {})
    },
    liveWindow: live
  };

  console.log(JSON.stringify(report, null, 2));
  if (!env.nodeBasicOk) {
    console.error('\n[ERROR] Node.js >= 22.0.0 is required. Current:', env.nodeVer);
    process.exit(1);
  }
}

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const item of fs.readdirSync(src)) {
    const s = path.join(src, item);
    const d = path.join(dest, item);
    const st = fs.statSync(s);
    if (st.isDirectory()) {
      copyDirRecursive(s, d);
    } else {
      fs.copyFileSync(s, d);
    }
  }
}

function checkDaemonPidState(pid) {
  if (!pid || pid <= 0 || pid === process.pid) return 'not_daemon';
  try {
    process.kill(pid, 0);
  } catch (err) {
    return err && err.code === 'EPERM' ? 'uncertain' : 'not_daemon';
  }
  return 'confirmed';
}

function stopRunningDaemonProcesses(opts = {}) {
  const onlyOlderThanMs = Number(opts?.onlyOlderThanMs || 0);
  const tmpDir = os.tmpdir();
  const stopped = [];
  try {
    for (const f of fs.readdirSync(tmpDir)) {
      if (f.startsWith('ag-theme-daemon-') && f.endsWith('.pid')) {
        const pidPath = path.join(tmpDir, f);
        if (onlyOlderThanMs > 0) {
          try {
            const st = fs.statSync(pidPath);
            if (st.mtimeMs > onlyOlderThanMs) continue;
          } catch {
            continue;
          }
        }
        const pid = parseInt(fs.readFileSync(pidPath, 'utf8').trim(), 10);
        const pidState = checkDaemonPidState(pid);
        if (pidState === 'confirmed') {
          try {
            process.kill(pid, 'SIGTERM');
            stopped.push(pid);
          } catch {}
        } else if (pidState === 'uncertain') {
          console.warn(`[Install] Skipping PID file unlink for PID ${pid} (EPERM).`);
          continue;
        }
        try {
          fs.unlinkSync(pidPath);
        } catch {}
      }
    }
  } catch {}
  return stopped;
}

function resolveStableNodeExecPath(execPath = process.execPath, platform = process.platform, home = os.homedir()) {
  if (platform !== 'darwin') return execPath;
  let realExec = '';
  try {
    realExec = fs.realpathSync(execPath);
  } catch {
    return execPath;
  }

  const dynamicCellarCandidates = [];
  for (const probePath of [execPath, realExec]) {
    const m = String(probePath || '').match(/^(.*)\/Cellar\/([^/]+)\/[^/]+\/bin\/(node)$/i);
    if (m) {
      const brewPrefix = m[1];
      const formula = m[2];
      const binName = m[3];
      dynamicCellarCandidates.push(path.join(brewPrefix, 'bin', binName));
      dynamicCellarCandidates.push(path.join(brewPrefix, 'opt', formula, 'bin', binName));
    }
  }

  const envExtra = process.env.AG_STABLE_NODE_CANDIDATES
    ? String(process.env.AG_STABLE_NODE_CANDIDATES)
        .split(path.delimiter)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const staticCandidates = [
    '/opt/homebrew/bin/node',
    '/usr/local/bin/node',
    '/opt/homebrew/opt/node/bin/node',
    '/usr/local/opt/node/bin/node',
    '/opt/homebrew/opt/node@22/bin/node',
    '/opt/homebrew/opt/node@24/bin/node',
    path.join(home, 'Library', 'Application Support', 'fnm', 'aliases', 'default', 'bin', 'node'),
    path.join(home, '.local', 'share', 'fnm', 'aliases', 'default', 'bin', 'node')
  ];

  const seen = new Set();
  for (const cand of [...envExtra, ...dynamicCellarCandidates, ...staticCandidates]) {
    if (!cand || seen.has(cand)) continue;
    seen.add(cand);
    try {
      if (fs.existsSync(cand) && fs.realpathSync(cand) === realExec) {
        return cand;
      }
    } catch {}
  }
  return execPath;
}

function registerSystemService(targetDir, wrapperDaemon) {
  assertMacOsHost('LaunchAgent registration');
  const home = os.homedir();
  const serviceNodeExec = resolveStableNodeExecPath();
  const launchAgentsDir = path.join(home, 'Library', 'LaunchAgents');
  fs.mkdirSync(launchAgentsDir, { recursive: true });
  const existingCustomFontPlist = path.join(launchAgentsDir, 'com.antigravity.customfont.plist');
  const themePlist = path.join(launchAgentsDir, 'com.antigravity.theme.plist');
  const activePlist = fs.existsSync(existingCustomFontPlist) ? existingCustomFontPlist : themePlist;
  const label = path.basename(activePlist, '.plist');

  const plistContent = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>${label}</string>
    <key>ProgramArguments</key>
    <array>
        <string>${serviceNodeExec}</string>
        <string>--disable-warning=ExperimentalWarning</string>
        <string>${wrapperDaemon}</string>
    </array>
    <key>EnvironmentVariables</key>
    <dict>
        <key>PATH</key>
        <string>/opt/homebrew/bin:/usr/local/bin:/Library/Frameworks/Python.framework/Versions/Current/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
    </dict>
    <key>RunAtLoad</key>
    <true/>
    <key>KeepAlive</key>
    <true/>
    <key>StandardOutPath</key>
    <string>/tmp/antigravity-font-daemon.log</string>
    <key>StandardErrorPath</key>
    <string>/tmp/antigravity-font-daemon.err</string>
</dict>
</plist>
`;
  const prevPlist = fs.existsSync(activePlist) ? fs.readFileSync(activePlist, 'utf8') : '';
  const plistChanged = prevPlist !== plistContent;
  if (plistChanged) {
    fs.writeFileSync(activePlist, plistContent, 'utf8');
  }

  const uid = process.getuid ? process.getuid() : 501;
  const domainTarget = `gui/${uid}/${label}`;
  const sleepSync = (ms) => {
    try {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
    } catch {}
  };
  const queryServiceState = () => {
    const r = spawnSync('launchctl', ['print', domainTarget], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const out = String(r.stdout || '');
    return { loaded: r.status === 0, running: r.status === 0 && /\bpid\s*=\s*\d+/i.test(out) };
  };

  let runningNow = false;
  try {
    const initial = queryServiceState();
    if (initial.loaded && !plistChanged) {
      spawnSync('launchctl', ['kickstart', '-k', domainTarget], { stdio: 'ignore' });
    } else {
      if (initial.loaded) {
        spawnSync('launchctl', ['bootout', domainTarget], { stdio: 'ignore' });
        for (let i = 0; i < 20 && queryServiceState().loaded; i++) {
          sleepSync(100);
        }
      }
      for (let i = 0; i < 6; i++) {
        if (!queryServiceState().loaded) {
          const bootRes = spawnSync('launchctl', ['bootstrap', `gui/${uid}`, activePlist], { stdio: 'ignore' });
          if (bootRes.status !== 0 && !queryServiceState().loaded) {
            spawnSync('launchctl', ['load', '-w', activePlist], { stdio: 'ignore' });
          }
        }
        if (queryServiceState().loaded) break;
        sleepSync(120);
      }
      spawnSync('launchctl', ['kickstart', '-k', domainTarget], { stdio: 'ignore' });
    }
    for (let i = 0; i < 5; i++) {
      const st = queryServiceState();
      if (st.running) {
        runningNow = true;
        break;
      }
      sleepSync(60);
    }
    if (!runningNow) runningNow = queryServiceState().running;
  } catch {}
  return { platform: 'darwin', serviceFile: activePlist, label, nodeExec: serviceNodeExec, runningNow };
}

const MCP_TOKEN_ANALYTICS_RUNTIME_FILES = ['app.html', 'engine.mjs', 'server.mjs'];

function resolveSidecarPluginPaths(home = os.homedir()) {
  const pluginDir = path.join(home, '.gemini', 'config', 'plugins', MANIFEST_NAME);
  const sidecarDir = path.join(pluginDir, 'sidecars', 'theme-bridge');
  const mcpDir = path.join(pluginDir, 'mcp');
  const mcpTokenAnalyticsDir = path.join(mcpDir, 'token-analytics');
  return {
    pluginDir,
    pluginJsonPath: path.join(pluginDir, 'plugin.json'),
    themesDir: path.join(pluginDir, 'themes'),
    mcpConfigPath: path.join(pluginDir, 'mcp_config.json'),
    mcpDir,
    mcpTokenAnalyticsDir,
    sidecarDir,
    bridgeScriptPath: path.join(sidecarDir, 'bridge.mjs'),
    sidecarJsonPath: path.join(sidecarDir, 'sidecar.json'),
    sidecarDataDir: path.join(home, '.gemini', 'antigravity', 'sidecar_data', MANIFEST_NAME, 'theme-bridge')
  };
}

function resolveMcpAppNodeCommand(home = os.homedir()) {
  const helperCandidates = [
    '/Applications/Antigravity.app/Contents/Frameworks/Antigravity Helper.app/Contents/MacOS/Antigravity Helper',
    path.join(home, 'Applications', 'Antigravity.app', 'Contents', 'Frameworks', 'Antigravity Helper.app', 'Contents', 'MacOS', 'Antigravity Helper'),
    '/Applications/Antigravity - Insiders.app/Contents/Frameworks/Antigravity - Insiders Helper.app/Contents/MacOS/Antigravity - Insiders Helper',
    '/Applications/Antigravity - Insiders.app/Contents/Frameworks/Antigravity Helper.app/Contents/MacOS/Antigravity Helper',
    path.join(home, 'Applications', 'Antigravity - Insiders.app', 'Contents', 'Frameworks', 'Antigravity - Insiders Helper.app', 'Contents', 'MacOS', 'Antigravity - Insiders Helper'),
    path.join(home, 'Applications', 'Antigravity - Insiders.app', 'Contents', 'Frameworks', 'Antigravity Helper.app', 'Contents', 'MacOS', 'Antigravity Helper')
  ];
  for (const helperPath of helperCandidates) {
    try {
      if (fs.existsSync(helperPath) && fs.statSync(helperPath).isFile()) {
        return { command: helperPath, env: { ELECTRON_RUN_AS_NODE: '1' } };
      }
    } catch {}
  }
  return { command: resolveStableNodeExecPath(process.execPath, process.platform, home), env: null };
}

function syncSidecarPluginMcpApp(targetDir, destMcpDir) {
  const candidates = [
    path.join(targetDir, 'mcp', 'token-analytics'),
    path.join(__dirname, 'mcp', 'token-analytics')
  ];
  const srcMcpDir = candidates.find(
    (dir) =>
      fs.existsSync(dir) &&
      fs.statSync(dir).isDirectory() &&
      MCP_TOKEN_ANALYTICS_RUNTIME_FILES.every((f) => fs.existsSync(path.join(dir, f)))
  );
  if (!srcMcpDir) return [];
  fs.mkdirSync(destMcpDir, { recursive: true });
  const keepSet = new Set(MCP_TOKEN_ANALYTICS_RUNTIME_FILES);
  for (const existing of fs.readdirSync(destMcpDir)) {
    if (!keepSet.has(existing)) {
      try {
        fs.rmSync(path.join(destMcpDir, existing), { recursive: true, force: true });
      } catch {}
    }
  }
  const staged = [];
  for (const file of MCP_TOKEN_ANALYTICS_RUNTIME_FILES) {
    const srcPath = path.join(srcMcpDir, file);
    const st = fs.statSync(srcPath, { throwIfNoEntry: false });
    if (!st || !st.isFile()) continue;
    const content = fs.readFileSync(srcPath);
    const destPath = path.join(destMcpDir, file);
    if (!fs.existsSync(destPath) || !fs.readFileSync(destPath).equals(content)) {
      fs.writeFileSync(destPath, content);
    }
    staged.push(file);
  }
  return staged;
}

function inspectStagedMcpApp(mcpConfigPath, mcpTokenAnalyticsDir) {
  let hasServerConfig = false;
  let command = null;
  try {
    if (fs.existsSync(mcpConfigPath)) {
      const parsed = JSON.parse(fs.readFileSync(mcpConfigPath, 'utf8'));
      const srv = parsed?.mcpServers?.ta;
      if (srv && typeof srv.command === 'string' && Array.isArray(srv.args)) {
        hasServerConfig = true;
        command = srv.command;
      }
    }
  } catch {}
  const files = MCP_TOKEN_ANALYTICS_RUNTIME_FILES.filter((f) => {
    try {
      return fs.statSync(path.join(mcpTokenAnalyticsDir, f), { throwIfNoEntry: false })?.isFile();
    } catch {
      return false;
    }
  });
  return {
    configPath: mcpConfigPath,
    dir: mcpTokenAnalyticsDir,
    serverName: 'ta',
    command,
    files,
    ready: hasServerConfig && files.length === MCP_TOKEN_ANALYTICS_RUNTIME_FILES.length
  };
}

function writeSidecarPluginMcpConfig(paths, home = os.homedir()) {
  const mcpNode = resolveMcpAppNodeCommand(home);
  const serverEntry = {
    command: mcpNode.command,
    args: ['${PLUGIN_ROOT}/mcp/token-analytics/server.mjs', '--data-dir=${PLUGIN_DATA}']
  };
  if (mcpNode.env) {
    serverEntry.env = mcpNode.env;
  }
  const mcpConfigJson =
    JSON.stringify(
      {
        mcpServers: {
          ta: serverEntry
        }
      },
      null,
      2
    ) + '\n';
  if (!fs.existsSync(paths.mcpConfigPath) || fs.readFileSync(paths.mcpConfigPath, 'utf8') !== mcpConfigJson) {
    fs.writeFileSync(paths.mcpConfigPath, mcpConfigJson, 'utf8');
  }
}

function syncSidecarPluginThemes(targetDir, destThemesDir) {
  const candidates = [path.join(targetDir, 'themes'), path.join(__dirname, 'themes')];
  const srcThemesDir = candidates.find(
    (dir) => fs.existsSync(dir) && fs.statSync(dir).isDirectory()
  );
  if (!srcThemesDir) return [];
  const srcFiles = fs
    .readdirSync(srcThemesDir)
    .filter((f) => f.endsWith('.json'))
    .sort();
  if (srcFiles.length === 0) return [];
  fs.mkdirSync(destThemesDir, { recursive: true });
  const keepSet = new Set(srcFiles);
  for (const existing of fs.readdirSync(destThemesDir)) {
    if (existing.endsWith('.json') && !keepSet.has(existing)) {
      try {
        fs.unlinkSync(path.join(destThemesDir, existing));
      } catch {}
    }
  }
  const staged = [];
  for (const file of srcFiles) {
    const srcPath = path.join(srcThemesDir, file);
    const st = fs.statSync(srcPath, { throwIfNoEntry: false });
    if (!st || !st.isFile()) continue;
    const content = fs.readFileSync(srcPath, 'utf8');
    const destPath = path.join(destThemesDir, file);
    if (!fs.existsSync(destPath) || fs.readFileSync(destPath, 'utf8') !== content) {
      fs.writeFileSync(destPath, content, 'utf8');
    }
    staged.push(file);
  }
  return staged;
}

function inspectStagedNativeThemes(themesDir) {
  const items = [];
  try {
    if (fs.existsSync(themesDir) && fs.statSync(themesDir).isDirectory()) {
      for (const file of fs.readdirSync(themesDir).sort()) {
        if (!file.endsWith('.json')) continue;
        const full = path.join(themesDir, file);
        const st = fs.statSync(full, { throwIfNoEntry: false });
        if (!st || !st.isFile() || st.size >= 65536) continue;
        try {
          const parsed = JSON.parse(fs.readFileSync(full, 'utf8'));
          const id = String(parsed?.id || file.replace(/\.json$/i, '')).trim();
          const mode = String(parsed?.mode || '').trim().toLowerCase();
          if (id && (mode === 'light' || mode === 'dark')) {
            items.push({ id, label: String(parsed?.label || id), mode, file });
          }
        } catch {}
      }
    }
  } catch {}
  const modes = Array.from(new Set(items.map((t) => t.mode))).sort();
  return {
    dir: themesDir,
    count: items.length,
    ids: items.map((t) => t.id),
    modes,
    ready: modes.includes('light') && modes.includes('dark')
  };
}

function unregisterLegacyLaunchAgents(home = os.homedir()) {
  const uid = process.getuid ? process.getuid() : 501;
  const launchAgentsDir = path.join(home, 'Library', 'LaunchAgents');
  const removed = [];
  for (const label of ['com.antigravity.customfont', 'com.antigravity.theme']) {
    const plistFile = path.join(launchAgentsDir, `${label}.plist`);
    const hadPlist = fs.existsSync(plistFile);
    try {
      spawnSync('launchctl', ['bootout', `gui/${uid}/${label}`], { stdio: 'ignore' });
    } catch {}
    for (let i = 0; i < 15; i++) {
      const res = spawnSync('launchctl', ['print', `gui/${uid}/${label}`], { stdio: 'ignore' });
      if (res.status !== 0) break;
      try {
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
      } catch {}
    }
    try {
      if (fs.existsSync(plistFile)) {
        fs.unlinkSync(plistFile);
        removed.push(label);
      } else if (hadPlist) {
        removed.push(label);
      }
    } catch {}
  }
  return removed;
}

function registerSidecarPlugin(targetDir, realDaemon, home = os.homedir()) {
  assertMacOsHost('Sidecar plugin registration');
  const paths = resolveSidecarPluginPaths(home);
  fs.mkdirSync(paths.sidecarDir, { recursive: true });

  const pluginJson =
    JSON.stringify(
      {
        name: MANIFEST_NAME,
        version: PATCH_VERSION,
        description:
          'Warm Anthropic parchment theme, Chinese UI localization, live SQLite metrics, Token Analytics MCP App, and in-app hot updater for Antigravity on macOS.',
        repository: GITHUB_REPO_URL
      },
      null,
      2
    ) + '\n';
  if (!fs.existsSync(paths.pluginJsonPath) || fs.readFileSync(paths.pluginJsonPath, 'utf8') !== pluginJson) {
    fs.writeFileSync(paths.pluginJsonPath, pluginJson, 'utf8');
  }

  // Day-0 预适配：同步官方原生 Plugin Themes（themes/*.json 目录约定，不在 plugin.json 中写入 themes 字段）
  const stagedThemes = syncSidecarPluginThemes(targetDir, paths.themesDir);

  // 同步独立 MCP App（Token Analytics & Usage）并写入 mcp_config.json（位于 sidecar.json 原子落盘之前）
  const stagedMcpFiles = syncSidecarPluginMcpApp(targetDir, paths.mcpTokenAnalyticsDir);
  if (stagedMcpFiles.length === MCP_TOKEN_ANALYTICS_RUNTIME_FILES.length) {
    writeSidecarPluginMcpConfig(paths, home);
  }

  // 先落盘入口脚本 bridge.mjs，再原子写入 sidecar.json，防止 AGY 毫秒级热发现时入口文件尚未就绪
  const realDaemonUrl = pathToFileURL(realDaemon).href;
  const bridgeContent = `#!/usr/bin/env node\n// Auto-generated Antigravity plugin sidecar bridge -> ${realDaemon}\nawait import(${JSON.stringify(realDaemonUrl)});\n`;
  if (!fs.existsSync(paths.bridgeScriptPath) || fs.readFileSync(paths.bridgeScriptPath, 'utf8') !== bridgeContent) {
    fs.writeFileSync(paths.bridgeScriptPath, bridgeContent, { encoding: 'utf8', mode: 0o755 });
  }

  const sidecarJson =
    JSON.stringify(
      {
        display_name: 'Parchment Theme Bridge',
        description:
          'Injects Anthropic parchment theme, Chinese UI i18n, live SQLite metrics, and in-app hot updates into Antigravity.',
        command: 'node',
        args: ['bridge.mjs'],
        restart_policy: 'always'
      },
      null,
      2
    ) + '\n';
  const prevSidecarJson = fs.existsSync(paths.sidecarJsonPath) ? fs.readFileSync(paths.sidecarJsonPath, 'utf8') : null;
  if (prevSidecarJson !== sidecarJson) {
    const tmpSidecar = `${paths.sidecarJsonPath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpSidecar, sidecarJson, 'utf8');
    fs.renameSync(tmpSidecar, paths.sidecarJsonPath);
  }

  // 自动退场旧 LaunchAgent，避免双进程争抢 PID 锁
  const removedLegacyLaunchAgents = unregisterLegacyLaunchAgents(home);
  const stoppedLegacyDaemons = stopRunningDaemonProcesses();

  return {
    platform: 'darwin',
    mode: 'sidecar-plugin',
    pluginDir: paths.pluginDir,
    themesDir: paths.themesDir,
    stagedThemes,
    mcpApp: inspectStagedMcpApp(paths.mcpConfigPath, paths.mcpTokenAnalyticsDir),
    stagedMcpFiles,
    sidecarJsonPath: paths.sidecarJsonPath,
    bridgeScriptPath: paths.bridgeScriptPath,
    sidecarLogPath: path.join(paths.sidecarDataDir, 'logs', 'sidecar.log'),
    removedLegacyLaunchAgents,
    stoppedLegacyDaemons
  };
}

function unregisterSidecarPlugin(home = os.homedir()) {
  const paths = resolveSidecarPluginPaths(home);
  let removed = false;
  try {
    if (fs.existsSync(paths.pluginDir)) {
      fs.rmSync(paths.pluginDir, { recursive: true, force: true });
      removed = true;
    }
  } catch {}
  return { removed, pluginDir: paths.pluginDir };
}

function inspectHostingState(targetDir, home = os.homedir()) {
  const paths = resolveSidecarPluginPaths(home);
  const sidecarInstalled =
    fs.existsSync(paths.pluginJsonPath) && fs.existsSync(paths.sidecarJsonPath) && fs.existsSync(paths.bridgeScriptPath);
  const launchAgentsDir = path.join(home, 'Library', 'LaunchAgents');
  const legacyLaunchAgents = ['com.antigravity.customfont', 'com.antigravity.theme'].filter((label) =>
    fs.existsSync(path.join(launchAgentsDir, `${label}.plist`))
  );
  let localSourceRepo = null;
  try {
    const recPath = path.join(targetDir, '.cache', 'source-repo.json');
    if (fs.existsSync(recPath)) {
      const parsed = JSON.parse(fs.readFileSync(recPath, 'utf8'));
      if (typeof parsed?.sourceDir === 'string' && fs.existsSync(parsed.sourceDir)) {
        localSourceRepo = parsed.sourceDir;
      }
    }
  } catch {}
  return {
    mode: sidecarInstalled ? 'sidecar-plugin' : legacyLaunchAgents.length > 0 ? 'launchd-legacy' : 'none',
    sidecarPlugin: {
      installed: sidecarInstalled,
      pluginDir: paths.pluginDir,
      sidecarJsonPath: paths.sidecarJsonPath,
      bridgeScriptPath: paths.bridgeScriptPath,
      logPath: path.join(paths.sidecarDataDir, 'logs', 'sidecar.log'),
      themes: inspectStagedNativeThemes(paths.themesDir),
      mcpApp: inspectStagedMcpApp(paths.mcpConfigPath, paths.mcpTokenAnalyticsDir)
    },
    legacyLaunchAgents,
    localSourceRepo
  };
}

function recordLocalSourceRepo(sourceDir, targetDir) {
  if (isSameTargetPath(sourceDir, targetDir)) return;
  if (!fs.existsSync(path.join(sourceDir, 'core', 'daemon.mjs'))) return;
  try {
    const cacheDir = path.join(targetDir, '.cache');
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.writeFileSync(
      path.join(cacheDir, 'source-repo.json'),
      JSON.stringify({ sourceDir: canonicalPath(sourceDir), recordedAt: new Date().toISOString() }, null, 2) + '\n',
      'utf8'
    );
  } catch {}
}

function resolvePreferredNodeExecForSubprocess() {
  const agyNode = path.join(os.homedir(), 'Library', 'Application Support', 'Antigravity', 'bin', 'agy-node');
  if (process.env.ANTIGRAVITY_NODE_PATH && fs.existsSync(process.env.ANTIGRAVITY_NODE_PATH)) {
    return process.env.ANTIGRAVITY_NODE_PATH;
  }
  if (fs.existsSync(agyNode)) return agyNode;
  return process.execPath;
}

function parseFullSemver(verStr) {
  const s = String(verStr || '').trim().replace(/^v/i, '');
  const m = s.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/);
  if (!m) return null;
  const prerelease = m[4]
    ? m[4]
        .split('.')
        .filter(Boolean)
        .map((id) => (/^\d+$/.test(id) ? { num: true, v: Number(id) } : { num: false, v: id.toLowerCase() }))
    : [];
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), prerelease };
}

function prereleaseLabelRank(str) {
  if (str === 'alpha') return 1;
  if (str === 'beta') return 2;
  if (str === 'rc') return 3;
  if (str === 'eric') return 10;
  return 20;
}

function compareFullSemver(aStr, bStr) {
  const a = parseFullSemver(aStr);
  const b = parseFullSemver(bStr);
  if (!a || !b) return 0;
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  if (a.patch !== b.patch) return a.patch - b.patch;
  const ap = a.prerelease;
  const bp = b.prerelease;
  if (ap.length === 0 && bp.length === 0) return 0;
  if (ap.length === 0) return 1;
  if (bp.length === 0) return -1;
  const len = Math.max(ap.length, bp.length);
  for (let i = 0; i < len; i++) {
    if (i >= ap.length) return -1;
    if (i >= bp.length) return 1;
    const x = ap[i];
    const y = bp[i];
    if (x.num && y.num) {
      if (x.v !== y.v) return x.v - y.v;
    } else if (x.num !== y.num) {
      return x.num ? -1 : 1;
    } else if (x.v !== y.v) {
      const rx = prereleaseLabelRank(x.v);
      const ry = prereleaseLabelRank(y.v);
      if (rx !== ry) return rx - ry;
      return x.v < y.v ? -1 : 1;
    }
  }
  return 0;
}

function semverSatisfiesMin(actualVer, minVer) {
  if (!minVer || !actualVer) return true;
  const a = parseFullSemver(actualVer);
  const b = parseFullSemver(minVer);
  if (!a || !b) return true;
  if (a.major !== b.major) return a.major > b.major;
  if (a.minor !== b.minor) return a.minor > b.minor;
  return a.patch >= b.patch;
}

function isAllowedRemoteUpdateUrl(urlStr, allowLoopbackOrigin = null) {
  try {
    const u = new URL(String(urlStr || '').trim());
    if (allowLoopbackOrigin && u.origin === allowLoopbackOrigin && u.protocol === 'http:') return true;
    return (
      u.protocol === 'https:' &&
      (u.hostname === 'github.com' ||
        u.hostname === 'objects.githubusercontent.com' ||
        u.hostname === 'release-assets.githubusercontent.com') &&
      (u.hostname !== 'github.com' || u.pathname.startsWith('/pumblus/antigravity-parchment-theme/'))
    );
  } catch {
    return false;
  }
}

function withManifestCacheBust(urlStr) {
  try {
    const u = new URL(String(urlStr || '').trim());
    if (u.protocol !== 'https:') return urlStr;
    u.searchParams.set('_cb', String(Math.floor(Date.now() / 60000)));
    return u.toString();
  } catch {
    return urlStr;
  }
}

async function fetchRemoteBuffer(urlStr, { timeoutMs = 15000, maxBytes = 25 * 1024 * 1024, allowLoopbackOrigin = null } = {}) {
  if (!isAllowedRemoteUpdateUrl(urlStr, allowLoopbackOrigin)) {
    return { ok: false, error: `Disallowed update URL: ${urlStr}` };
  }
  if (typeof fetch === 'function') {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    try {
      const res = await fetch(urlStr, {
        method: 'GET',
        redirect: 'follow',
        signal: ac.signal,
        headers: { 'User-Agent': `${MANIFEST_NAME}/${PATCH_VERSION}` }
      });
      if (res.ok && isAllowedRemoteUpdateUrl(res.url || urlStr, allowLoopbackOrigin)) {
        const ab = await res.arrayBuffer();
        const buf = Buffer.from(ab);
        if (buf.length <= maxBytes) return { ok: true, buffer: buf, finalUrl: res.url || urlStr };
        return { ok: false, error: `Response exceeds ${maxBytes} bytes` };
      }
    } catch {} finally {
      clearTimeout(timer);
    }
  }
  const tmpOut = path.join(os.tmpdir(), `ag-dl-${process.pid}-${Date.now()}.bin`);
  try {
    const r = spawnSync(
      '/usr/bin/curl',
      ['-fsSL', '--max-time', String(Math.max(5, Math.ceil(timeoutMs / 1000))), '--max-filesize', String(maxBytes), '-o', tmpOut, urlStr],
      { stdio: 'pipe', timeout: timeoutMs + 2000 }
    );
    if (r.status === 0 && fs.existsSync(tmpOut)) {
      const buf = fs.readFileSync(tmpOut);
      if (buf.length <= maxBytes) return { ok: true, buffer: buf, finalUrl: urlStr };
    }
    return { ok: false, error: String(r.stderr || 'curl download failed').trim().slice(0, 160) };
  } finally {
    try {
      if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
    } catch {}
  }
}

function safeUnzipBundleToDir(zipPath, destDir) {
  const listRes = spawnSync('unzip', ['-Z', '-1', zipPath], { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
  if (listRes.status !== 0) throw new Error('Failed to inspect zip entries');
  const entries = String(listRes.stdout || '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const entry of entries) {
    if (entry.startsWith('/') || entry.includes('\\') || entry.split('/').some((seg) => seg === '..')) {
      throw new Error(`Unsafe path in update archive: ${entry}`);
    }
  }
  const modeRes = spawnSync('unzip', ['-Z', zipPath], { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
  if (modeRes.status === 0) {
    for (const line of String(modeRes.stdout || '').split(/\r?\n/)) {
      if (/^l[rwxst-]{9}\s/i.test(line.trim())) {
        throw new Error('Symlink entry rejected in update archive');
      }
    }
  }
  fs.mkdirSync(destDir, { recursive: true });
  const exRes = spawnSync('unzip', ['-q', '-o', zipPath, '-d', destDir], { stdio: 'pipe', maxBuffer: 4 * 1024 * 1024 });
  if (exRes.status !== 0) {
    throw new Error(`Failed to extract update archive: ${String(exRes.stderr || '').trim().slice(0, 140)}`);
  }
  // 校验解压结果不含越界符号链接
  const verifyNoSymlink = (dir) => {
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name);
      const st = fs.lstatSync(full);
      if (st.isSymbolicLink()) throw new Error(`Symlink found after extract: ${name}`);
      if (st.isDirectory()) verifyNoSymlink(full);
    }
  };
  verifyNoSymlink(destDir);
}

function writeUpgradeResultFile(targetDir, payload) {
  try {
    const cacheDir = path.join(targetDir, '.cache');
    fs.mkdirSync(cacheDir, { recursive: true });
    const file = path.join(cacheDir, 'last-upgrade-result.json');
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2) + '\n', 'utf8');
    fs.renameSync(tmp, file);
  } catch {}
}

function acquireUpgradeLock(targetDir) {
  const cacheDir = path.join(targetDir, '.cache');
  fs.mkdirSync(cacheDir, { recursive: true });
  const lockFile = path.join(cacheDir, 'upgrade.lock');
  if (fs.existsSync(lockFile)) {
    try {
      const prev = JSON.parse(fs.readFileSync(lockFile, 'utf8'));
      const pid = Number(prev?.pid || 0);
      const startedAt = Number(prev?.startedAtMs || 0);
      if (pid > 0 && pid !== process.pid && Date.now() - startedAt < 10 * 60 * 1000) {
        if (checkDaemonPidState(pid) !== 'not_daemon') {
          throw new Error(`Another upgrade is already running (PID ${pid})`);
        }
      }
    } catch (err) {
      if (String(err?.message || '').includes('Another upgrade')) throw err;
    }
  }
  const startedAtMs = Date.now();
  fs.writeFileSync(lockFile, JSON.stringify({ pid: process.pid, startedAtMs, updatedAtMs: startedAtMs, phase: 'staging' }, null, 2) + '\n', 'utf8');
  return {
    lockFile,
    startedAtMs,
    setPhase(phase) {
      try {
        fs.writeFileSync(
          lockFile,
          JSON.stringify({ pid: process.pid, startedAtMs, updatedAtMs: Date.now(), phase }, null, 2) + '\n',
          'utf8'
        );
      } catch {}
    },
    release() {
      try {
        if (fs.existsSync(lockFile)) fs.unlinkSync(lockFile);
      } catch {}
    }
  };
}

function matchesExpectedLiveVersion(liveVersionStr, targetVer) {
  const s = String(liveVersionStr || '').trim();
  const escaped = String(targetVer || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`-v${escaped}-(?:stable|insiders)-[a-f0-9]{8}(?:-disabled)?$`).test(s);
}

async function runUpgrade() {
  const checkOnly = hasFlag('--check') || hasFlag('--dry-run');
  const force = hasFlag('--force');
  const fromLocalRaw = getArg('--from-local', null);
  const manifestUrlOverride = getArg('--manifest-url', null);
  const defaultTarget = resolveGlobalInstallDir();
  const targetDir = path.resolve(getArg('--target-dir', resolveDefaultTargetDir()));
  const isCustomSandboxTarget = hasFlag('--target-dir') && !isSameTargetPath(targetDir, defaultTarget);

  if (!isCustomSandboxTarget) {
    assertMacOsHost('upgrade');
  }
  assertTargetContained(targetDir);

  const targetCore = path.join(targetDir, 'core');
  const currentManifestPath = path.join(targetCore, 'manifest.json');
  if (!fs.existsSync(currentManifestPath)) {
    console.error(`[ERROR] No valid installation found at ${targetDir} (missing core/manifest.json).`);
    process.exit(1);
  }
  const currentManifest = JSON.parse(fs.readFileSync(currentManifestPath, 'utf8'));
  const fromVersion = String(currentManifest.version || '');
  const prevDaemonSha = fs.existsSync(path.join(targetCore, 'daemon.mjs')) ? sha256File(path.join(targetCore, 'daemon.mjs')) : '';

  const stageRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-upgrade-'));
  let lock = null;
  let sourceKind = fromLocalRaw ? 'local-repo' : 'github-release';
  let toVersion = fromVersion;
  let stagedCoreDir = null;
  let stagedInstallerPath = null;
  let stagedThemesDir = null;
  let stagedMcpDir = null;
  let remoteMeta = null;

  try {
    if (fromLocalRaw) {
      const localDir = canonicalPath(fromLocalRaw.startsWith('~/') ? path.join(os.homedir(), fromLocalRaw.slice(2)) : fromLocalRaw);
      if (isSameTargetPath(localDir, targetDir)) {
        throw new Error('Local source directory must differ from target install directory');
      }
      const reqFiles = ['daemon.mjs', 'runtime.js', 'theme.css', 'i18n.json'];
      for (const f of reqFiles) {
        if (!fs.existsSync(path.join(localDir, 'core', f))) {
          throw new Error(`Missing core/${f} in local source repo: ${localDir}`);
        }
      }
      stagedCoreDir = path.join(stageRoot, 'core');
      fs.mkdirSync(stagedCoreDir, { recursive: true });
      const entries = {};
      for (const f of reqFiles) {
        const s = path.join(localDir, 'core', f);
        const d = path.join(stagedCoreDir, f);
        fs.copyFileSync(s, d);
        entries[f] = { sha256: sha256File(d), bytes: fs.statSync(d).size };
      }
      const srcManifest = fs.existsSync(path.join(localDir, 'core', 'manifest.json'))
        ? JSON.parse(fs.readFileSync(path.join(localDir, 'core', 'manifest.json'), 'utf8'))
        : {};
      if (srcManifest.name && !ALLOWED_MANIFEST_NAMES.has(srcManifest.name)) {
        throw new Error(`Local repo package name mismatch: ${srcManifest.name}`);
      }
      toVersion = String(srcManifest.version || fromVersion).replace(/^v/i, '');
      const stagedManifest = {
        name: MANIFEST_NAME,
        version: toVersion,
        minNodeVersion: srcManifest.minNodeVersion || '22.0.0',
        minAntigravityVersion: srcManifest.minAntigravityVersion || MIN_ANTIGRAVITY_VERSION,
        fullMetricsNodeVersion: srcManifest.fullMetricsNodeVersion || '22.13.0',
        distribution: srcManifest.distribution || { githubRepo: GITHUB_REPO_URL, upstreamRepo: UPSTREAM_REPO_URL },
        files: entries
      };
      fs.writeFileSync(path.join(stagedCoreDir, 'manifest.json'), JSON.stringify(stagedManifest, null, 2) + '\n', 'utf8');
      if (fs.existsSync(path.join(localDir, 'install.mjs'))) {
        stagedInstallerPath = path.join(stageRoot, 'install.mjs');
        fs.copyFileSync(path.join(localDir, 'install.mjs'), stagedInstallerPath);
      }
      if (fs.existsSync(path.join(localDir, 'themes')) && fs.statSync(path.join(localDir, 'themes')).isDirectory()) {
        stagedThemesDir = path.join(stageRoot, 'themes');
        syncSidecarPluginThemes(localDir, stagedThemesDir);
      }
      if (MCP_TOKEN_ANALYTICS_RUNTIME_FILES.every((f) => fs.existsSync(path.join(localDir, 'mcp', 'token-analytics', f)))) {
        stagedMcpDir = path.join(stageRoot, 'mcp', 'token-analytics');
        syncSidecarPluginMcpApp(localDir, stagedMcpDir);
      }
      const changedFiles = reqFiles.filter(
        (f) => sha256File(path.join(stagedCoreDir, f)) !== (fs.existsSync(path.join(targetCore, f)) ? sha256File(path.join(targetCore, f)) : '')
      );
      if (
        stagedInstallerPath &&
        fs.existsSync(path.join(targetDir, 'install.mjs')) &&
        sha256File(stagedInstallerPath) !== sha256File(path.join(targetDir, 'install.mjs'))
      ) {
        changedFiles.push('install.mjs');
      }
      if (stagedMcpDir) {
        for (const f of MCP_TOKEN_ANALYTICS_RUNTIME_FILES) {
          const srcMcpFile = path.join(stagedMcpDir, f);
          const dstMcpFile = path.join(targetDir, 'mcp', 'token-analytics', f);
          if (!fs.existsSync(dstMcpFile) || sha256File(srcMcpFile) !== sha256File(dstMcpFile)) {
            changedFiles.push(`mcp/token-analytics/${f}`);
          }
        }
      }
      if (checkOnly) {
        console.log(
          JSON.stringify(
            {
              ok: true,
              source: sourceKind,
              fromVersion,
              toVersion,
              updateAvailable: changedFiles.length > 0 || compareFullSemver(toVersion, fromVersion) > 0,
              changedFiles
            },
            null,
            2
          )
        );
        return;
      }
      if (!force && changedFiles.length === 0 && compareFullSemver(toVersion, fromVersion) <= 0) {
        console.log(JSON.stringify({ ok: true, skipped: true, reason: 'already_in_sync', currentVersion: fromVersion }, null, 2));
        return;
      }
    } else {
      let allowLoopbackOrigin = null;
      const manifestUrl = manifestUrlOverride || OFFICIAL_LATEST_JSON_URL;
      try {
        const u = new URL(manifestUrl);
        if (u.protocol === 'http:' && u.hostname === '127.0.0.1') allowLoopbackOrigin = u.origin;
      } catch {}
      const metaRes = await fetchRemoteBuffer(withManifestCacheBust(manifestUrl), {
        timeoutMs: 8000,
        maxBytes: 256 * 1024,
        allowLoopbackOrigin
      });
      if (!metaRes.ok) {
        throw new Error(`Failed to fetch update metadata: ${metaRes.error}`);
      }
      remoteMeta = JSON.parse(metaRes.buffer.toString('utf8').replace(/^\uFEFF/, ''));
      if (!remoteMeta || typeof remoteMeta !== 'object' || typeof remoteMeta.version !== 'string') {
        throw new Error('Malformed remote latest.json');
      }
      if (remoteMeta.name && String(remoteMeta.name).trim() !== MANIFEST_NAME) {
        throw new Error(`Remote update package name mismatch: expected "${MANIFEST_NAME}", got "${remoteMeta.name}"`);
      }
      toVersion = remoteMeta.version.trim().replace(/^v/i, '');
      const semverNewer = compareFullSemver(toVersion, fromVersion) > 0;
      const hostEnv = isCustomSandboxTarget ? null : await detectEnvironment('auto');
      const hostCompat = semverSatisfiesMin(hostEnv?.appVersion, remoteMeta.minAntigravityVersion);
      const nodeCompat = semverSatisfiesMin(process.versions.node, remoteMeta.minNodeVersion || '22.0.0');
      if (checkOnly) {
        console.log(
          JSON.stringify(
            {
              ok: true,
              source: sourceKind,
              fromVersion,
              toVersion,
              updateAvailable: Boolean(semverNewer && hostCompat && nodeCompat),
              incompatibleHost: Boolean(semverNewer && !hostCompat),
              incompatibleNode: Boolean(semverNewer && !nodeCompat),
              changelog: remoteMeta.changelog || []
            },
            null,
            2
          )
        );
        return;
      }
      if (!force && !semverNewer) {
        console.log(JSON.stringify({ ok: true, skipped: true, reason: 'up_to_date', currentVersion: fromVersion, latestVersion: toVersion }, null, 2));
        return;
      }
      if (!force && !hostCompat) {
        throw new Error(`Antigravity >= ${remoteMeta.minAntigravityVersion} required (current: ${hostEnv?.appVersion || 'unknown'})`);
      }
      if (!force && !nodeCompat) {
        throw new Error(`Node.js >= ${remoteMeta.minNodeVersion} required (current: ${process.versions.node})`);
      }

      const bundleCandidates = [
        remoteMeta.coreUpdateBundle ? { kind: 'coreUpdateBundle', ...remoteMeta.coreUpdateBundle } : null,
        remoteMeta.fullBundle ? { kind: 'fullBundle', ...remoteMeta.fullBundle } : null
      ].filter(Boolean);
      if (bundleCandidates.length === 0) {
        throw new Error('Remote latest.json has no downloadable bundle');
      }

      let lastBundleErr = null;
      for (const cand of bundleCandidates) {
        try {
          const dl = await fetchRemoteBuffer(cand.url, { timeoutMs: 25000, maxBytes: 25 * 1024 * 1024, allowLoopbackOrigin });
          if (!dl.ok) throw new Error(`${cand.kind} download failed: ${dl.error}`);
          const actualSha = crypto.createHash('sha256').update(dl.buffer).digest('hex');
          if (cand.sha256 && actualSha !== String(cand.sha256).toLowerCase()) {
            throw new Error(`${cand.kind} sha256 mismatch: expected ${cand.sha256}, got ${actualSha}`);
          }
          if (Number.isFinite(Number(cand.bytes)) && Number(cand.bytes) > 0 && dl.buffer.length !== Number(cand.bytes)) {
            throw new Error(`${cand.kind} size mismatch: expected ${cand.bytes}, got ${dl.buffer.length}`);
          }
          const zipFile = path.join(stageRoot, `${cand.kind}.zip`);
          const extractDir = path.join(stageRoot, `extract-${cand.kind}`);
          fs.writeFileSync(zipFile, dl.buffer);
          safeUnzipBundleToDir(zipFile, extractDir);
          const candidateCore = path.join(extractDir, 'core');
          if (!isValidCoreBackup(candidateCore)) {
            throw new Error(`${cand.kind} failed core integrity check after extract`);
          }
          const extractedManifest = JSON.parse(fs.readFileSync(path.join(candidateCore, 'manifest.json'), 'utf8'));
          if (extractedManifest.name !== MANIFEST_NAME) {
            throw new Error(`Extracted package name mismatch: ${extractedManifest.name}`);
          }
          stagedCoreDir = candidateCore;
          if (fs.existsSync(path.join(extractDir, 'install.mjs'))) {
            stagedInstallerPath = path.join(extractDir, 'install.mjs');
          }
          if (fs.existsSync(path.join(extractDir, 'themes')) && fs.statSync(path.join(extractDir, 'themes')).isDirectory()) {
            stagedThemesDir = path.join(extractDir, 'themes');
          }
          if (MCP_TOKEN_ANALYTICS_RUNTIME_FILES.every((f) => fs.existsSync(path.join(extractDir, 'mcp', 'token-analytics', f)))) {
            stagedMcpDir = path.join(extractDir, 'mcp', 'token-analytics');
          }
          lastBundleErr = null;
          break;
        } catch (err) {
          lastBundleErr = err;
        }
      }
      if (!stagedCoreDir || lastBundleErr) {
        throw lastBundleErr || new Error('No valid update bundle could be verified');
      }
    }

    if (!isValidCoreBackup(stagedCoreDir)) {
      throw new Error('Staged core directory failed integrity verification');
    }

    lock = acquireUpgradeLock(targetDir);
    lock.setPhase('stage-a-swap');

    // Stage A: 备份当前 core -> backups/ & core.prev，原子替换 core/ 与 install.mjs
    const targetPrev = path.join(targetDir, 'core.prev');
    const backupsDir = path.join(targetDir, 'backups');
    const validOldCore = isValidCoreBackup(targetCore);
    if (fs.existsSync(targetCore)) {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      fs.mkdirSync(backupsDir, { recursive: true });
      const snapContainer = fs.mkdtempSync(path.join(backupsDir, stamp + (validOldCore ? '-core-' : '-invalid-')));
      const snapshot = path.join(snapContainer, 'snapshot');
      fs.cpSync(targetCore, snapshot, { recursive: true, dereference: false, verbatimSymlinks: true });
      if (validOldCore) {
        fs.rmSync(targetPrev, { recursive: true, force: true });
        copyDirRecursive(snapshot, targetPrev);
        if (!isValidCoreBackup(targetPrev)) throw new Error('core.prev backup verification failed');
      }
    }

    const swapTmpCore = path.join(targetDir, `.core-next-${process.pid}`);
    const swapOldCore = path.join(targetDir, `.core-old-${process.pid}`);
    fs.rmSync(swapTmpCore, { recursive: true, force: true });
    fs.rmSync(swapOldCore, { recursive: true, force: true });
    copyDirRecursive(stagedCoreDir, swapTmpCore);
    if (!isValidCoreBackup(swapTmpCore)) throw new Error('Copied staged core failed integrity check');
    if (fs.existsSync(targetCore)) fs.renameSync(targetCore, swapOldCore);
    try {
      fs.renameSync(swapTmpCore, targetCore);
    } catch (swapErr) {
      if (fs.existsSync(swapOldCore)) fs.renameSync(swapOldCore, targetCore);
      throw swapErr;
    }
    fs.rmSync(swapOldCore, { recursive: true, force: true });

    if (stagedInstallerPath && fs.existsSync(stagedInstallerPath)) {
      const tmpInst = path.join(targetDir, `.install.mjs.${process.pid}.tmp`);
      fs.copyFileSync(stagedInstallerPath, tmpInst);
      fs.renameSync(tmpInst, path.join(targetDir, 'install.mjs'));
    }

    if (stagedThemesDir && fs.existsSync(stagedThemesDir)) {
      syncSidecarPluginThemes(path.dirname(stagedThemesDir), path.join(targetDir, 'themes'));
      if (!isCustomSandboxTarget) {
        const hosting = inspectHostingState(targetDir);
        if (hosting.sidecarPlugin.installed) {
          syncSidecarPluginThemes(targetDir, resolveSidecarPluginPaths().themesDir);
        }
      }
    }

    if (stagedMcpDir && fs.existsSync(stagedMcpDir)) {
      syncSidecarPluginMcpApp(path.dirname(path.dirname(stagedMcpDir)), path.join(targetDir, 'mcp', 'token-analytics'));
      if (!isCustomSandboxTarget) {
        const hosting = inspectHostingState(targetDir);
        if (hosting.sidecarPlugin.installed) {
          const paths = resolveSidecarPluginPaths();
          const stagedMcp = syncSidecarPluginMcpApp(targetDir, paths.mcpTokenAnalyticsDir);
          if (stagedMcp.length === MCP_TOKEN_ANALYTICS_RUNTIME_FILES.length) {
            writeSidecarPluginMcpConfig(paths, os.homedir());
          }
          try {
            if (fs.existsSync(paths.pluginJsonPath)) {
              const pObj = JSON.parse(fs.readFileSync(paths.pluginJsonPath, 'utf8'));
              if (pObj && typeof pObj === 'object' && pObj.version !== toVersion) {
                pObj.version = toVersion;
                fs.writeFileSync(paths.pluginJsonPath, JSON.stringify(pObj, null, 2) + '\n', 'utf8');
              }
            }
          } catch {}
        }
      }
    }

    // Stage B: 单次重注并强校验运行中窗口真实版本（若被旧常驻进程覆写则停旧进程并复验一次，仍失败则自动回滚）
    lock.setPhase('stage-b-verify');
    const lockStartedAtMs = lock.startedAtMs;
    const realDaemon = path.join(targetCore, 'daemon.mjs');
    const nodeBin = resolvePreferredNodeExecForSubprocess();
    let liveVerify = { skipped: true, reason: 'custom-target-dir' };
    if (!isCustomSandboxTarget) {
      const runStageBOnceAndVerify = async () => {
        const onceRes = spawnSync(nodeBin, ['--disable-warning=ExperimentalWarning', realDaemon, '--once'], {
          stdio: 'pipe',
          timeout: 25000
        });
        if (onceRes.status !== 0) {
          throw new Error(`Stage A --once injection failed (exit ${onceRes.status}): ${String(onceRes.stderr || '').trim().slice(0, 140)}`);
        }
        const postEnv = await detectEnvironment('auto');
        return inspectLiveWindow(postEnv);
      };

      liveVerify = await runStageBOnceAndVerify();
      if (liveVerify.reachable) {
        let liveVer = liveVerify.state?.version || '';
        let verMatched = matchesExpectedLiveVersion(liveVer, toVersion);
        if (!verMatched || !liveVerify.state?.bodyReady) {
          // 兼容尚未带 upgrade.lock 守卫的旧版守护进程：停掉早于本次升级锁的旧进程后复验一次
          stopRunningDaemonProcesses({ onlyOlderThanMs: lockStartedAtMs });
          await new Promise((resolve) => setTimeout(resolve, 250));
          liveVerify = await runStageBOnceAndVerify();
          liveVer = liveVerify.state?.version || '';
          verMatched = matchesExpectedLiveVersion(liveVer, toVersion);
        }
        if (liveVerify.reachable && (!verMatched || !liveVerify.state?.bodyReady)) {
          throw new Error(`Stage B live window verification failed (expected v${toVersion}, observed "${liveVer}")`);
        }
      }
    }

    const nextDaemonSha = sha256File(realDaemon);
    const daemonChanged = prevDaemonSha !== nextDaemonSha;

    // Stage C: 验收通过后落盘结果并平滑交接（Sidecar 托管仅优雅停止早于本次升级的旧进程由 AGY 自动重拉）
    lock.setPhase('stage-c-handoff');
    const resultPayload = {
      ok: true,
      source: sourceKind,
      fromVersion,
      toVersion,
      daemonChanged,
      completedAt: new Date().toISOString(),
      liveWindow: liveVerify
    };
    writeUpgradeResultFile(targetDir, resultPayload);
    lock.release();
    lock = null;

    if (!isCustomSandboxTarget && daemonChanged) {
      const hosting = inspectHostingState(targetDir);
      if (hosting.mode === 'sidecar-plugin') {
        stopRunningDaemonProcesses({ onlyOlderThanMs: lockStartedAtMs });
      } else if (hosting.mode === 'launchd-legacy') {
        const uid = process.getuid ? process.getuid() : 501;
        try {
          execSync(`launchctl kickstart -k gui/${uid}/com.antigravity.customfont 2>/dev/null || launchctl kickstart -k gui/${uid}/com.antigravity.theme 2>/dev/null || true`);
        } catch {}
      }
    }

    console.log(JSON.stringify(resultPayload, null, 2));
  } catch (err) {
    const errMsg = String(err?.message || err || 'Upgrade failed').slice(0, 200);
    let rolledBack = false;
    if (lock && isValidCoreBackup(path.join(targetDir, 'core.prev'))) {
      try {
        const rollbackArgs = [path.join(targetDir, 'install.mjs'), 'rollback', '--skip-service-restart', '--target-dir', targetDir];
        const rbRes = spawnSync(resolvePreferredNodeExecForSubprocess(), rollbackArgs, { stdio: 'pipe', timeout: 25000 });
        rolledBack = rbRes.status === 0;
      } catch {}
    }
    writeUpgradeResultFile(targetDir, {
      ok: false,
      source: sourceKind,
      fromVersion,
      toVersion,
      rolledBack,
      error: errMsg,
      failedAt: new Date().toISOString()
    });
    if (lock) lock.release();
    if (rolledBack && !isCustomSandboxTarget) {
      const hosting = inspectHostingState(targetDir);
      if (hosting.mode === 'sidecar-plugin') {
        stopRunningDaemonProcesses();
      } else if (hosting.mode === 'launchd-legacy') {
        const uid = process.getuid ? process.getuid() : 501;
        try {
          execSync(`launchctl kickstart -k gui/${uid}/com.antigravity.customfont 2>/dev/null || launchctl kickstart -k gui/${uid}/com.antigravity.theme 2>/dev/null || true`);
        } catch {}
      }
    }
    console.error(JSON.stringify({ ok: false, source: sourceKind, fromVersion, toVersion, rolledBack, error: errMsg }, null, 2));
    process.exit(1);
  } finally {
    fs.rmSync(stageRoot, { recursive: true, force: true });
  }
}

function isMacPidAlive(pid) {
  if (!pid || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return Boolean(err && err.code === 'EPERM');
  }
}

function sleepSyncMs(ms) {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  } catch {}
}

function runRelaunchHandoff() {
  assertMacOsHost('relaunch-handoff');
  const logLines = [];
  const logHandoff = (msg) => {
    logLines.push(`[${new Date().toISOString()}] ${msg}`);
    try {
      const cacheDir = path.join(__dirname, '.cache');
      fs.mkdirSync(cacheDir, { recursive: true });
      fs.writeFileSync(path.join(cacheDir, 'relaunch-handoff.log'), logLines.join('\n') + '\n', 'utf8');
    } catch {}
  };

  const targetPid = Number(getArg('--pid', '0'));
  const appPath = getArg('--app', '');
  const argsB64 = getArg('--args-b64', '');
  const allowedApps = new Set(['/Applications/Antigravity.app', '/Applications/Antigravity - Insiders.app']);
  logHandoff(`start pid=${targetPid} app=${appPath} exec=${process.execPath}`);
  if (!Number.isInteger(targetPid) || targetPid <= 1 || !allowedApps.has(appPath)) {
    logHandoff('abort invalid args');
    process.exit(1);
  }
  let relaunchArgs = ['--remote-debugging-port=0'];
  if (argsB64) {
    try {
      const parsed = JSON.parse(Buffer.from(argsB64, 'base64').toString('utf8'));
      if (Array.isArray(parsed) && parsed.every((a) => typeof a === 'string')) {
        relaunchArgs = parsed;
      }
    } catch {}
  }
  if (!relaunchArgs.some((a) => a.startsWith('--remote-debugging-port'))) {
    relaunchArgs.push('--remote-debugging-port=0');
  }

  // 验证 PID 确为 Antigravity 主进程后再发送 SIGTERM
  const psCheck = spawnSync('/bin/ps', ['-p', String(targetPid), '-o', 'command='], { encoding: 'utf8', timeout: 1500 });
  const cmdLine = String(psCheck.stdout || '').trim();
  if (!cmdLine.includes('/Antigravity.app/Contents/MacOS/Antigravity') && !cmdLine.includes('/Antigravity - Insiders.app/Contents/MacOS/Antigravity')) {
    logHandoff(`abort ps-mismatch status=${psCheck.status} cmd=${cmdLine}`);
    process.exit(0);
  }

  try {
    process.kill(targetPid, 'SIGTERM');
    logHandoff(`sent SIGTERM to pid=${targetPid}`);
  } catch (err) {
    logHandoff(`SIGTERM failed: ${err?.message || err}`);
  }

  let waitedSteps = 0;
  // Antigravity 内置 language_server 优雅关闭超时为 5.0s，这里等待上限设为 12s（150 × 80ms）确保正常退完再接力拉起
  for (let i = 0; i < 150 && isMacPidAlive(targetPid); i++) {
    sleepSyncMs(80);
    waitedSteps = i + 1;
  }
  if (isMacPidAlive(targetPid)) {
    // 若未在 12s 内优雅退出，放弃强制强杀以保护状态安全
    logHandoff(`abort pid=${targetPid} still alive after ${waitedSteps * 80}ms`);
    process.exit(1);
  }
  logHandoff(`pid=${targetPid} exited after ${waitedSteps * 80}ms`);
  // 留短排空窗口释放 SingletonLock
  sleepSyncMs(280);

  // 关键：清除 ELECTRON_RUN_AS_NODE，防止新拉起的 Antigravity 继承 Sidecar 环境变成无窗口 Node 进程
  const cleanEnv = Object.assign({}, process.env);
  delete cleanEnv.ELECTRON_RUN_AS_NODE;
  const openRes = spawnSync('/usr/bin/open', ['-a', appPath, '--args', ...relaunchArgs], {
    env: cleanEnv,
    encoding: 'utf8',
    timeout: 5000
  });
  logHandoff(`open status=${openRes.status} err=${openRes.error?.message || 'none'} stderr=${String(openRes.stderr || '').trim()}`);
}

async function runRelaunch() {
  assertMacOsHost('relaunch');
  const channel = getArg('--channel', 'auto');
  const force = hasFlag('--force');
  const env = await detectEnvironment(channel);
  const selected = channel === 'auto' ? ['stable', 'insiders'] : [channel === 'insiders' ? 'insiders' : 'stable'];
  const targetCh = selected.find((ch) => env.channels[ch]?.processes?.length > 0) || selected.find((ch) => env.channels[ch]?.appExists) || 'stable';
  const chInfo = env.channels[targetCh];
  const appPath = targetCh === 'insiders' ? '/Applications/Antigravity - Insiders.app' : '/Applications/Antigravity.app';
  if (!fs.existsSync(appPath)) {
    console.error(`[ERROR] App not found: ${appPath}`);
    process.exit(1);
  }

  const convDir = path.join(os.homedir(), targetCh === 'insiders' ? '.gemini/antigravity-insiders/conversations' : '.gemini/antigravity/conversations');
  if (!force && fs.existsSync(convDir)) {
    const cutoff = Date.now() - 15000;
    for (const name of fs.readdirSync(convDir)) {
      if (!name.endsWith('-wal')) continue;
      const st = fs.statSync(path.join(convDir, name), { throwIfNoEntry: false });
      if (st && st.size > 0 && st.mtimeMs >= cutoff) {
        console.error(
          JSON.stringify(
            {
              ok: false,
              reason: 'active_conversation_wal',
              hint: 'An Agent conversation updated its WAL within the last 15s. Wait until idle, or pass --force.'
            },
            null,
            2
          )
        );
        process.exit(1);
      }
    }
  }

  const procs = chInfo?.processes || [];
  // 写入按通道隔离的接力冷却锁，确保手动 relaunch 与 Sidecar 自动接力共享状态且保留其他通道/熔断记录
  try {
    const targetDir = path.resolve(getArg('--target-dir', resolveDefaultTargetDir()));
    const cacheDir = path.join(targetDir, '.cache');
    fs.mkdirSync(cacheDir, { recursive: true });
    const guardFile = path.join(cacheDir, 'cdp-relaunch-guard.json');
    const prevGuard = fs.existsSync(guardFile) ? JSON.parse(fs.readFileSync(guardFile, 'utf8')) : {};
    const prevHandled = Array.isArray(prevGuard.handledPids) ? prevGuard.handledPids : [];
    const relaunchNowMs = Date.now();
    const prevByChannel =
      prevGuard && typeof prevGuard.byChannel === 'object' && !Array.isArray(prevGuard.byChannel)
        ? { ...prevGuard.byChannel }
        : {};
    const prevChEntry =
      prevByChannel[targetCh] && typeof prevByChannel[targetCh] === 'object' ? prevByChannel[targetCh] : {};
    prevByChannel[targetCh] = {
      ...prevChEntry,
      lastRelaunchAtMs: relaunchNowMs,
      lastOldPid: procs[0]?.pid || 0,
      cdpConfirmedAtMs: 0,
      reason: 'manual-cli-relaunch'
    };
    fs.writeFileSync(
      guardFile,
      `${JSON.stringify(
        {
          lastRelaunchAtMs: relaunchNowMs,
          lastChannel: targetCh,
          reason: 'manual-cli-relaunch',
          handledPids: Array.from(new Set([...prevHandled.slice(-15), ...procs.map((p) => p.pid)])),
          byChannel: prevByChannel
        },
        null,
        2
      )}\n`,
      'utf8'
    );
  } catch {}

  for (const p of procs) {
    try {
      process.kill(p.pid, 'SIGTERM');
    } catch {}
    for (let i = 0; i < 150 && isMacPidAlive(p.pid); i++) sleepSyncMs(80);
  }
  sleepSyncMs(280);

  const cleanEnv = Object.assign({}, process.env);
  delete cleanEnv.ELECTRON_RUN_AS_NODE;
  spawnSync('/usr/bin/open', ['-a', appPath, '--args', '--remote-debugging-port=0'], {
    env: cleanEnv,
    stdio: 'ignore',
    timeout: 5000
  });
  console.log(JSON.stringify({ ok: true, channel: targetCh, appPath, relaunchedWithCdp: true }, null, 2));
}

async function runInstall() {
  const cliChannel = getArg('--channel', null);
  const channel = cliChannel || 'auto';
  const preset = getArg('--preset', null);
  const defaultTarget = resolveGlobalInstallDir();
  const targetDir = path.resolve(getArg('--target-dir', defaultTarget));
  const isCustomSandboxTarget =
    hasFlag('--target-dir') || !isSameTargetPath(targetDir, defaultTarget);
  if (isCustomSandboxTarget && hasFlag('--register-service')) {
    throw new Error('--register-service is not supported for an isolated --target-dir; omit --target-dir for a global install.');
  }
  if (!isCustomSandboxTarget) {
    assertMacOsHost('install');
  }

  assertTargetContained(targetDir);

  const env = isCustomSandboxTarget
    ? { nodeBasicOk: Number(process.versions.node.split('.')[0]) >= 22, nodeVer: process.versions.node }
    : await detectEnvironment(channel);
  if (!env.nodeBasicOk) {
    console.error(`[ERROR] Node.js >= 22.0.0 is required (current: ${env.nodeVer}).`);
    process.exit(1);
  }

  buildManifest(__dirname);

  const srcCore = path.join(__dirname, 'core');
  const srcUser = path.join(__dirname, 'user');
  const targetCore = path.join(targetDir, 'core');
  const targetPrev = path.join(targetDir, 'core.prev');
  const backupsDir = path.join(targetDir, 'backups');
  const targetUser = path.join(targetDir, 'user');

  let backupCreated = null;
  if (!isSameTargetPath(__dirname, targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });

    // Snapshot every replaced core byte before deletion, including modified/corrupt trees.
    // Invalid snapshots are quarantined and must never displace the last valid core.prev.
    const existingCore = fs.lstatSync(targetCore, { throwIfNoEntry: false });
    const coreNeedsReplacement = !existingCore || snapshotFingerprint(targetCore) !== snapshotFingerprint(srcCore);
    if (existingCore && coreNeedsReplacement) {
      const valid = isValidCoreBackup(targetCore);
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      fs.mkdirSync(backupsDir, { recursive: true });
      const snapshotContainer = fs.mkdtempSync(path.join(backupsDir, stamp + (valid ? '-core-' : '-invalid-')));
      const snapshot = path.join(snapshotContainer, 'snapshot');
      const before = snapshotFingerprint(targetCore);
      fs.cpSync(targetCore, snapshot, { recursive: true, dereference: false, verbatimSymlinks: true });
      if (snapshotFingerprint(snapshot) !== before || snapshotFingerprint(targetCore) !== before) {
        throw new Error(`Core snapshot verification failed; installed core left untouched: ${snapshot}`);
      }
      backupCreated = snapshot;
      const srcManifestPath = path.join(srcCore, 'manifest.json');
      const targetManifestPath = path.join(targetCore, 'manifest.json');
      if (valid && (sha256File(srcManifestPath) !== sha256File(targetManifestPath) || !fs.existsSync(targetPrev))) {
        fs.rmSync(targetPrev, { recursive: true, force: true });
        copyDirRecursive(snapshot, targetPrev);
        if (!isValidCoreBackup(targetPrev)) throw new Error('core.prev copy verification failed; installed core left untouched');
      }
    }

    if (coreNeedsReplacement) {
      fs.rmSync(targetCore, { recursive: true, force: true });
      copyDirRecursive(srcCore, targetCore);
    }

    // Existing user files are never overwritten, even by legacy sync flags.
    const USER_TEMPLATE_FILES = ['config.json', 'custom.css', 'i18n.override.json', 'custom.js'];
    fs.mkdirSync(targetUser, { recursive: true });
    for (const item of USER_TEMPLATE_FILES) {
      const s = path.join(srcUser, item);
      const d = path.join(targetUser, item);
      if (fs.existsSync(s) && !fs.existsSync(d)) {
        fs.copyFileSync(s, d);
      }
    }

    for (const docFile of ['install.mjs', 'SKILL.md', 'README.md', 'FORK.md', 'CHANGELOG.md']) {
      const s = path.join(__dirname, docFile);
      const d = path.join(targetDir, docFile);
      if (fs.existsSync(s)) fs.copyFileSync(s, d);
    }

    // 同步官方原生 Plugin Themes（供 Sidecar 插件目录与 sandbox 验证使用）
    const srcThemes = path.join(__dirname, 'themes');
    if (fs.existsSync(srcThemes) && fs.statSync(srcThemes).isDirectory()) {
      syncSidecarPluginThemes(__dirname, path.join(targetDir, 'themes'));
    }

    // 同步独立 MCP App 运行时产物（供 Sidecar 插件目录与 sandbox 验证使用）
    syncSidecarPluginMcpApp(__dirname, path.join(targetDir, 'mcp', 'token-analytics'));

    // 记录本地源码仓库路径，支持在 AGY 设置界面内一键热同步本地改动
    recordLocalSourceRepo(__dirname, targetDir);
  }

  // 更新 user/config.json（仅在显式传入 CLI 参数或首次初始化时更新对应字段，保留用户自定义）
  const userConfigPath = path.join(targetUser, 'config.json');
  const currentCfg = fs.existsSync(userConfigPath)
    ? JSON.parse(fs.readFileSync(userConfigPath, 'utf8'))
    : {};
  if (typeof currentCfg.enabled !== 'boolean') currentCfg.enabled = true;
  if (cliChannel) {
    currentCfg.channel = cliChannel;
  } else if (!currentCfg.channel) {
    currentCfg.channel = 'auto';
  }
  if (preset) {
    currentCfg.preset = preset;
  } else if (!currentCfg.preset) {
    currentCfg.preset = 'high-contrast';
  }
  // Preserve user selectors and file formatting. Runtime compatibility normalization
  // happens in memory; installing a theme must not discard custom selectors.
  const originalCfg = fs.existsSync(userConfigPath)
    ? fs.readFileSync(userConfigPath, 'utf8')
    : null;
  if (originalCfg === null || ((cliChannel || preset) && JSON.stringify(JSON.parse(originalCfg)) !== JSON.stringify(currentCfg))) {
    fs.writeFileSync(userConfigPath, JSON.stringify(currentCfg, null, 2) + '\n', 'utf8');
  }

  const realDaemon = path.join(targetCore, 'daemon.mjs');
  let argvStatus = { skipped: true, reason: 'custom-target-dir' };
  let serviceInfo = { skipped: true, reason: 'custom-target-dir' };

  if (!isCustomSandboxTarget) {
    const skipServiceRestart = hasFlag('--skip-service-restart');
    const useLegacyLaunchd = hasFlag('--legacy-launchd');
    argvStatus = { skipped: true, reason: 'explicit-launch-opt-in-required', guidance: env.cdpGuidance };

    // 保留兼容包装脚本 ~/.gemini/antigravity/scripts/antigravity-font-daemon.mjs
    const scriptsDir = path.join(os.homedir(), '.gemini', 'antigravity', 'scripts');
    fs.mkdirSync(scriptsDir, { recursive: true });
    const wrapperDaemon = path.join(scriptsDir, 'antigravity-font-daemon.mjs');
    const realDaemonUrl = pathToFileURL(realDaemon).href;
    fs.writeFileSync(
      wrapperDaemon,
      `#!/usr/bin/env node\n// Auto-generated wrapper -> ${realDaemon}\nawait import(${JSON.stringify(realDaemonUrl)});\n`,
      { encoding: 'utf8', mode: 0o755 }
    );

    if (skipServiceRestart) {
      serviceInfo = { skipped: true, reason: 'skip-service-restart' };
    } else if (useLegacyLaunchd) {
      unregisterSidecarPlugin();
      serviceInfo = registerSystemService(targetDir, wrapperDaemon);
    } else {
      // 默认使用 AGY 原生 Plugin Sidecar 托管（免常驻 LaunchAgent、零外部 Node 依赖、随 AGY 自动启停与升级跟随）
      serviceInfo = registerSidecarPlugin(targetDir, realDaemon);
    }

    // 立即执行一次 --once 同步注入
    spawnSync(resolvePreferredNodeExecForSubprocess(), ['--disable-warning=ExperimentalWarning', realDaemon, '--once'], {
      stdio: 'inherit'
    });
  }

  const live = isCustomSandboxTarget ? { skipped: true, reason: 'custom-target-dir' } : await inspectLiveWindow(env);
  console.log(
    '\n[Install Complete]',
    JSON.stringify(
      {
        ok: true,
        targetDir,
        backupCreated,
        argvStatus,
        serviceInfo,
        config: currentCfg,
        liveWindow: live
      },
      null,
      2
    )
  );
}

async function runVerify() {
  const safeMode = hasFlag('--safe-mode');
  const channel = getArg('--channel', 'auto');
  const targetDir = path.resolve(getArg('--target-dir', resolveDefaultTargetDir()));
  const daemonPath = path.join(targetDir, 'core', 'daemon.mjs');

  const daemonArgs = ['--disable-warning=ExperimentalWarning', daemonPath, '--once'];
  if (safeMode) daemonArgs.push('--safe-mode');
  if (channel && channel !== 'auto') daemonArgs.push('--channel', channel);

  spawnSync(process.execPath, daemonArgs, { stdio: 'inherit' });
  const env = await detectEnvironment(channel);
  const live = await inspectLiveWindow(env);
  const themeExpected = isThemeStyleExpected(targetDir);
  const ok = evaluateLiveInjectionOk(live, themeExpected);
  console.log(
    JSON.stringify(
      {
        ok,
        version: live.state?.version || null,
        themeStyle: Boolean(live.state?.hasStyle),
        themeExpected,
        safeMode,
        channel,
        live
      },
      null,
      2
    )
  );
}

// A byte/link inventory also covers malformed manifests, extra files and empty folders.
function snapshotFingerprint(root) {
  const entries = [];
  const walk = (file, relative) => {
    const st = fs.lstatSync(file);
    if (st.isSymbolicLink()) entries.push([relative, 'link', fs.readlinkSync(file)]);
    else if (st.isFile()) entries.push([relative, 'file', st.size, sha256File(file)]);
    else if (st.isDirectory()) {
      entries.push([relative, 'dir']);
      for (const name of fs.readdirSync(file).sort()) walk(path.join(file, name), path.join(relative, name));
    } else throw new Error(`Cannot safely snapshot special core file: ${file}`);
  };
  walk(root, '');
  return JSON.stringify(entries);
}

// Backups must be complete, self-contained core snapshots, never user directories.
function isValidCoreBackup(dir) {
  const required = ['daemon.mjs', 'runtime.js', 'theme.css', 'i18n.json'];
  try {
    if (!fs.lstatSync(dir).isDirectory()) return false;
    const names = fs.readdirSync(dir).sort();
    if (JSON.stringify(names) !== JSON.stringify([...required, 'manifest.json'].sort())) return false;
    for (const name of names) if (!fs.lstatSync(path.join(dir, name)).isFile()) return false;
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
    if (!ALLOWED_MANIFEST_NAMES.has(manifest.name) || typeof manifest.version !== 'string' || !manifest.version) return false;
    if (!manifest.files || JSON.stringify(Object.keys(manifest.files).sort()) !== JSON.stringify(required.slice().sort())) return false;
    return required.every(name => {
      const meta = manifest.files[name];
      const file = path.join(dir, name);
      return meta && Number.isSafeInteger(meta.bytes) && meta.bytes >= 0 &&
        typeof meta.sha256 === 'string' && /^[a-f0-9]{64}$/.test(meta.sha256) &&
        fs.statSync(file).size === meta.bytes && sha256File(file) === meta.sha256;
    });
  } catch { return false; }
}

// Reject nested links escaping the selected target before touching mutable directories.
function assertTargetContained(targetDir) {
  const root = canonicalPath(targetDir);
  for (const part of ['core', 'core.prev', 'backups', 'themes', 'mcp', 'mcp/token-analytics', 'user', 'user/config.json', 'user/custom.css', 'user/custom.js', 'user/i18n.override.json', 'install.mjs', 'SKILL.md', 'README.md', 'FORK.md', 'CHANGELOG.md']) {
    const rel = path.relative(root, canonicalPath(path.join(targetDir, part)));
    if (rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) {
      throw new Error(`Target path escapes selected directory: ${part}`);
    }
  }
}

async function runRollback() {
  const defaultTarget = resolveGlobalInstallDir();
  const targetDir = path.resolve(getArg('--target-dir', resolveDefaultTargetDir()));
  const isCustomSandboxTarget =
    hasFlag('--target-dir') || !isSameTargetPath(targetDir, defaultTarget);
  if (isCustomSandboxTarget && hasFlag('--register-service')) {
    throw new Error('--register-service is not supported for an isolated --target-dir; omit --target-dir for a global install.');
  }
  if (!isCustomSandboxTarget) {
    assertMacOsHost('rollback');
  }
  assertTargetContained(targetDir);
  const targetCore = path.join(targetDir, 'core');
  const targetPrev = path.join(targetDir, 'core.prev');
  const backupsDir = path.join(targetDir, 'backups');

  let restoreSource = null;
  if (isValidCoreBackup(targetPrev)) {
    restoreSource = targetPrev;
  } else if (fs.existsSync(backupsDir)) {
    const candidates = fs.readdirSync(backupsDir).sort().reverse();
    for (const name of candidates) {
      if (name.endsWith('-user') || name.includes('-invalid-')) continue;
      const dir = path.join(backupsDir, name);
      // Retain compatibility with older direct snapshots and new verified containers.
      const candidate = name.includes('-core-') ? path.join(dir, 'snapshot') : dir;
      if (isValidCoreBackup(candidate)) { restoreSource = candidate; break; }
    }
  }

  if (!restoreSource) {
    console.error(`[ERROR] No valid core backup found at ${targetPrev} or ${backupsDir}`);
    process.exit(1);
  }

  const skipServiceRestart = hasFlag('--skip-service-restart');
  // 回滚前若当前 core 支持 --cleanup-only，先清除新增分片样式标签，避免回滚到旧版时残留
  const curDaemon = path.join(targetCore, 'daemon.mjs');
  if (!isCustomSandboxTarget && fs.existsSync(curDaemon)) {
    try {
      spawnSync(resolvePreferredNodeExecForSubprocess(), ['--disable-warning=ExperimentalWarning', curDaemon, '--cleanup-only'], {
        stdio: 'ignore',
        timeout: 10000
      });
    } catch {}
  }

  // Copy and validate before replacing anything. Keep the previous core until rename succeeds.
  const staging = fs.mkdtempSync(path.join(targetDir, '.rollback-'));
  const stagedCore = path.join(staging, 'core');
  const previousCore = path.join(staging, 'previous');
  try {
    copyDirRecursive(restoreSource, stagedCore);
    if (!isValidCoreBackup(stagedCore)) throw new Error('Core backup changed or copy was incomplete');
    const hadCore = fs.existsSync(targetCore);
    if (hadCore) fs.renameSync(targetCore, previousCore);
    try { fs.renameSync(stagedCore, targetCore); }
    catch (err) {
      if (hadCore) fs.renameSync(previousCore, targetCore);
      throw err;
    }
    fs.rmSync(staging, { recursive: true, force: true });
  } catch (err) {
    // Leave staging for recovery if a failed restore also prevented reverting the rename.
    if (!fs.existsSync(previousCore)) fs.rmSync(staging, { recursive: true, force: true });
    throw err;
  }

  // 重启托管服务并立即执行一次 --once 重新注入（沙箱 --target-dir 隔离模式下跳过全局服务干预）
  const realDaemon = path.join(targetCore, 'daemon.mjs');
  if (!isCustomSandboxTarget) {
    if (!skipServiceRestart) {
      const hosting = inspectHostingState(targetDir);
      if (hosting.mode === 'sidecar-plugin') {
        stopRunningDaemonProcesses();
      } else if (hosting.mode === 'launchd-legacy') {
        const uid = process.getuid ? process.getuid() : 501;
        try {
          execSync(`launchctl kickstart -k gui/${uid}/com.antigravity.customfont 2>/dev/null || launchctl kickstart -k gui/${uid}/com.antigravity.theme 2>/dev/null || true`);
        } catch {}
      }
    }
    spawnSync(resolvePreferredNodeExecForSubprocess(), ['--disable-warning=ExperimentalWarning', realDaemon, '--once'], {
      stdio: 'inherit'
    });
  }

  const env = isCustomSandboxTarget ? null : await detectEnvironment('auto');
  const live = isCustomSandboxTarget ? { skipped: true, reason: 'custom-target-dir' } : await inspectLiveWindow(env);
  console.log(
    JSON.stringify(
      {
        ok: true,
        restoredFrom: restoreSource,
        restoredTo: targetCore,
        live
      },
      null,
      2
    )
  );
}

function runInstallFonts() {
  assertMacOsHost('install-fonts');
  const fromDir = getArg('--from', null);
  if (!fromDir || !fs.existsSync(fromDir)) {
    console.error('Usage: node install.mjs install-fonts --from <font-folder-path>');
    process.exit(1);
  }
  const home = os.homedir();
  const destDir = path.join(home, 'Library', 'Fonts');

  fs.mkdirSync(destDir, { recursive: true });
  const installed = [];
  const skippedSamePath = [];

  const walkFonts = (dir) => {
    for (const entry of fs.readdirSync(dir)) {
      const full = path.join(dir, entry);
      const st = fs.statSync(full);
      if (st.isDirectory()) {
        walkFonts(full);
      } else if (/\.(ttf|otf|ttc)$/i.test(entry)) {
        const destPath = path.join(destDir, entry);
        if (isSameTargetPath(full, destPath)) {
          skippedSamePath.push(destPath);
        } else {
          fs.copyFileSync(full, destPath);
          installed.push(destPath);
        }
      }
    }
  };

  walkFonts(path.resolve(fromDir));
  console.log(
    JSON.stringify(
      {
        ok: true,
        platform: process.platform,
        destDir,
        installedCount: installed.length,
        skippedCount: skippedSamePath.length,
        installed,
        skippedSamePath
      },
      null,
      2
    )
  );
}

async function runUninstall() {
  const home = os.homedir();
  const defaultTarget = resolveGlobalInstallDir();
  const targetDir = path.resolve(getArg('--target-dir', resolveDefaultTargetDir()));
  const isCustomSandboxTarget =
    hasFlag('--target-dir') || !isSameTargetPath(targetDir, defaultTarget);
  if (isCustomSandboxTarget && hasFlag('--register-service')) {
    throw new Error('--register-service is not supported for an isolated --target-dir; omit --target-dir for a global install.');
  }
  const userConfigPath = path.join(targetDir, 'user', 'config.json');
  const realDaemon = path.join(targetDir, 'core', 'daemon.mjs');

  if (isCustomSandboxTarget) {
    const localCacheDir = path.join(targetDir, '.cache');
    try {
      if (fs.existsSync(localCacheDir)) fs.rmSync(localCacheDir, { recursive: true, force: true });
    } catch {}
    console.log(`[Uninstall] Cleaned custom sandbox target (${targetDir}); global daemon and services were left untouched.`);
    return;
  }
  assertMacOsHost('uninstall');

  // 1. 先移除 AGY Sidecar 插件与旧版 LaunchAgent，再终止残留进程，消除与还原注入的并发竞态
  unregisterSidecarPlugin(home);
  unregisterLegacyLaunchAgents(home);
  stopRunningDaemonProcesses();
  try {
    const cacheDir = path.join(targetDir, '.cache');
    if (fs.existsSync(cacheDir)) fs.rmSync(cacheDir, { recursive: true, force: true });
  } catch {}

  // 2. 在无后台进程干扰的纯净状态下，执行 --cleanup-only 无损卸除全部样式标签并恢复英文原貌（不改写 user/config.json）
  if (fs.existsSync(realDaemon)) {
    spawnSync(resolvePreferredNodeExecForSubprocess(), ['--disable-warning=ExperimentalWarning', realDaemon, '--cleanup-only'], {
      stdio: 'ignore'
    });
  }
  console.log('[Uninstall] Removed AGY Sidecar plugin & legacy LaunchAgent, stopped daemon, and unloaded live styles. User config in ~/.gemini/antigravity/theme-patch/user/ is preserved.');
}

// ============================================================================
// 4. 路由分发
// ============================================================================
switch (subcommand) {
  case 'build-manifest': {
    const m = buildManifest(__dirname);
    console.log('Built core/manifest.json:', m.version, 'files:', Object.keys(m.files).length);
    break;
  }
  case 'pack': {
    const packed = buildDistZip(__dirname);
    console.log(
      'Packed & verified dist archives:',
      packed.zipPath,
      '|',
      packed.coreZipPath,
      '|',
      packed.latestJsonPath,
      `(verified ${packed.filesVerified} core files)`
    );
    break;
  }
  case 'doctor':
    await runDoctor();
    break;
  case 'install':
    await runInstall();
    break;
  case 'upgrade':
    await runUpgrade();
    break;
  case 'relaunch':
    await runRelaunch();
    break;
  case 'relaunch-handoff':
    runRelaunchHandoff();
    break;
  case 'install-fonts':
    runInstallFonts();
    break;
  case 'verify':
    await runVerify();
    break;
  case 'rollback':
    await runRollback();
    break;
  case 'uninstall':
    await runUninstall();
    break;
  default:
    console.log(`Usage:
  node install.mjs install          [--channel auto|stable|insiders] [--preset high-contrast] [--legacy-launchd]
  node install.mjs upgrade          [--check] [--from-local <repo-dir>] [--manifest-url <url>] [--force]
  node install.mjs relaunch         [--channel auto|stable|insiders] [--force]
  node install.mjs install-fonts    --from <font-folder-path>
  node install.mjs doctor           [--channel auto|stable|insiders]
  node install.mjs verify           [--safe-mode] [--channel auto|stable|insiders]
  node install.mjs rollback         [--skip-service-restart]
  node install.mjs uninstall
  node install.mjs build-manifest
  node install.mjs pack`);
    break;
}

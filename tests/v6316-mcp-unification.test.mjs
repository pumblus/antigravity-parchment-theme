import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execSync, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const installSrc = fs.readFileSync(path.join(ROOT, 'install.mjs'), 'utf8');
const daemonSrc = fs.readFileSync(path.join(ROOT, 'core', 'daemon.mjs'), 'utf8');
const runtimeSrc = fs.readFileSync(path.join(ROOT, 'core', 'runtime.js'), 'utf8');
const themeCss = fs.readFileSync(path.join(ROOT, 'core', 'theme.css'), 'utf8');

function sliceBetween(src, startMarker, endMarker) {
  const s = src.indexOf(startMarker);
  assert.ok(s >= 0, `missing start marker: ${startMarker}`);
  const e = src.indexOf(endMarker, s);
  assert.ok(e > s, `missing end marker: ${endMarker}`);
  return src.slice(s, e);
}

function createFakeCore(coreDir, version, tag = 'test') {
  fs.mkdirSync(coreDir, { recursive: true });
  const files = {
    'daemon.mjs': `console.log("daemon:${tag}:${version}");\n`,
    'runtime.js': `console.log("runtime:${tag}:${version}");\n`,
    'theme.css': `/* css:${tag}:${version} */\n`,
    'i18n.json': JSON.stringify({ _tag: tag, version }, null, 2) + '\n'
  };
  const meta = {};
  for (const [name, content] of Object.entries(files)) {
    const p = path.join(coreDir, name);
    fs.writeFileSync(p, content, 'utf8');
    meta[name] = {
      bytes: Buffer.byteLength(content, 'utf8'),
      sha256: crypto.createHash('sha256').update(content, 'utf8').digest('hex')
    };
  }
  fs.writeFileSync(
    path.join(coreDir, 'manifest.json'),
    JSON.stringify(
      {
        name: 'antigravity-parchment-theme',
        version,
        minNodeVersion: '22.0.0',
        minAntigravityVersion: '2.34.0',
        fullMetricsNodeVersion: '22.13.0',
        files: meta
      },
      null,
      2
    ) + '\n',
    'utf8'
  );
}

function createInstallerVm(t, opts = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-v6316-vm-'));
  const home = path.join(tmp, 'home');
  const fakeTmp = path.join(tmp, 'tmp');
  const target = path.join(tmp, 'target');
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(fakeTmp, { recursive: true });
  fs.mkdirSync(target, { recursive: true });
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  const calls = [];
  const ctx = vm.createContext({
    fs: opts.fs || fs,
    path,
    os: { ...os, homedir: () => home, tmpdir: () => fakeTmp },
    http: {},
    crypto,
    Buffer,
    URL,
    pathToFileURL,
    fileURLToPath,
    console: { log() {}, warn() {}, error() {} },
    Date,
    Set,
    Map,
    Array,
    Number,
    String,
    Math,
    JSON,
    Object,
    Error,
    RegExp,
    Int32Array,
    SharedArrayBuffer,
    Atomics,
    setTimeout,
    clearTimeout,
    process: {
      argv: ['node', 'install.mjs', ...(opts.argv || [])],
      platform: 'darwin',
      execPath: process.execPath,
      versions: process.versions,
      env: opts.env || { PATH: process.env.PATH || '' },
      pid: 99999,
      getuid: () => 501,
      emitWarning() {},
      exit(code) {
        throw new Error(`process.exit(${code})`);
      },
      kill(pid, sig) {
        calls.push(['kill', pid, sig]);
      }
    },
    execSync: opts.execSync || ((cmd, eOpts) => execSync(cmd, eOpts)),
    spawnSync: opts.spawnSync || ((cmd, args, sOpts) => spawnSync(cmd, args, sOpts))
  });

  let code = installSrc
    .replace(/^import .*;\n/gm, '')
    .replace(
      'const __filename = fileURLToPath(import.meta.url);',
      `const __filename = ${JSON.stringify(path.join(opts.sourceDir || ROOT, 'install.mjs'))};`
    );
  code = code.slice(0, code.indexOf('switch (subcommand)'));
  code += `
globalThis.api = {
  PATCH_VERSION,
  MCP_TOKEN_ANALYTICS_RUNTIME_FILES,
  resolveGlobalInstallDir,
  resolveSidecarPluginPaths,
  resolveMcpAppNodeCommand,
  syncSidecarPluginMcpApp,
  inspectStagedMcpApp,
  registerSidecarPlugin,
  unregisterSidecarPlugin,
  inspectHostingState,
  inspectSourceSync,
  assertTargetContained,
  buildDistZip,
  runUpgrade,
  sha256File
};
`;
  vm.runInContext(code, ctx);
  return { tmp, home, fakeTmp, target, calls, ctx, api: ctx.api };
}

test('v6316 static audit: core strips all injected Token Analytics while retaining dual-source updater and resolveUpgradeNodeExecPath', () => {
  assert.equal(installSrc.includes("const PATCH_VERSION = '6.3.16-eric.2';"), true);
  assert.equal(daemonSrc.includes("const BASE_VERSION = '20261214-v6.3.16-eric.2';"), true);
  assert.equal(runtimeSrc.includes("const PATCH_VERSION = boot.version || '20261214-v6.3.16-eric.2';"), true);

  for (const forbidden of [
    '__AG_TOKEN_ANALYTICS_',
    '__agRequestTokenAnalytics',
    '#ag-token-analytics-panel',
    'TA_CACHE_SCHEMA_REV'
  ]) {
    assert.equal(daemonSrc.includes(forbidden), false, `core/daemon.mjs must not contain ${forbidden}`);
    assert.equal(runtimeSrc.includes(forbidden), false, `core/runtime.js must not contain ${forbidden}`);
    assert.equal(themeCss.includes(forbidden), false, `core/theme.css must not contain ${forbidden}`);
  }

  for (const retained of [
    'resolveUpgradeNodeExecPath',
    'inspectLocalSourceRepoState',
    'triggerInPlaceHotUpgradeAsync'
  ]) {
    assert.equal(daemonSrc.includes(retained), true, `core/daemon.mjs must retain updater helper: ${retained}`);
  }
  assert.equal(installSrc.includes('function inspectSourceSync('), true);
  assert.equal(installSrc.includes('async function runUpgrade('), true);
});

test('v6316 unified Sidecar stages mcp/token-analytics + mcp_config.json alongside sidecar.json, passes agy validate, and uninstalls cleanly', (t) => {
  const h = createInstallerVm(t);
  createFakeCore(path.join(h.target, 'core'), h.api.PATCH_VERSION, 'sandbox');
  const realDaemon = path.join(h.target, 'core', 'daemon.mjs');

  const reg = h.api.registerSidecarPlugin(h.target, realDaemon, h.home);
  assert.equal(fs.existsSync(reg.sidecarJsonPath), true);
  assert.equal(fs.existsSync(path.join(reg.pluginDir, 'mcp_config.json')), true);

  const mcpConfig = JSON.parse(fs.readFileSync(path.join(reg.pluginDir, 'mcp_config.json'), 'utf8'));
  const srv = mcpConfig.mcpServers?.ta;
  assert.ok(srv && typeof srv.command === 'string' && Array.isArray(srv.args));
  assert.equal(srv.args.includes('${PLUGIN_ROOT}/mcp/token-analytics/server.mjs'), true);
  assert.equal(srv.args.includes('--data-dir=${PLUGIN_DATA}'), true);

  for (const f of ['app.html', 'engine.mjs', 'server.mjs']) {
    const stagedPath = path.join(reg.pluginDir, 'mcp', 'token-analytics', f);
    assert.equal(fs.existsSync(stagedPath), true, `staged MCP runtime file missing: ${f}`);
    assert.equal(
      h.api.sha256File(stagedPath),
      h.api.sha256File(path.join(ROOT, 'mcp', 'token-analytics', f)),
      `staged ${f} hash must match source`
    );
  }

  const hosting = h.api.inspectHostingState(h.target, h.home);
  assert.equal(hosting.sidecarPlugin.mcpApp.ready, true);
  assert.deepEqual([...hosting.sidecarPlugin.mcpApp.files], ['app.html', 'engine.mjs', 'server.mjs']);

  const agyCheck = spawnSync('which', ['agy'], { encoding: 'utf8' });
  if (agyCheck.status === 0 && agyCheck.stdout.trim()) {
    const valRes = spawnSync('agy', ['plugin', 'validate', reg.pluginDir, '--json'], { encoding: 'utf8' });
    assert.equal(valRes.status, 0, `agy plugin validate failed: ${valRes.stdout}\n${valRes.stderr}`);
    const report = JSON.parse(valRes.stdout);
    const findings = report.findings || [];
    assert.deepEqual(
      findings.filter((f) => f.severity === 'error'),
      []
    );
    for (const w of findings.filter((f) => f.severity === 'warning')) {
      assert.match(w.message, /server "ta": tools with names longer than \d+ characters won't load/);
    }
  }

  const serverSrc = fs.readFileSync(path.join(ROOT, 'mcp', 'token-analytics', 'src', 'server.mjs'), 'utf8');
  const toolNames = [...serverSrc.matchAll(/name:\s*'(open_usage|query_usage|cli_status)'/g)].map((m) => m[1]);
  assert.deepEqual(new Set(toolNames), new Set(['open_usage', 'query_usage', 'cli_status']));
  for (const name of toolNames) {
    assert.ok(`mcp_antigravity-parchment-theme_ta_${name}`.length <= 64);
  }

  h.api.unregisterSidecarPlugin(h.home);
  assert.equal(fs.existsSync(reg.pluginDir), false, 'unregisterSidecarPlugin removes pluginDir');
});

test('v6316 security & Insiders: assertTargetContained rejects mcp/ symlink escape and resolveMcpAppNodeCommand detects Insiders Helper', (t) => {
  const h = createInstallerVm(t);
  const outsideDir = path.join(h.tmp, 'outside-mcp');
  fs.mkdirSync(outsideDir, { recursive: true });
  fs.symlinkSync(outsideDir, path.join(h.target, 'mcp'));
  assert.throws(() => h.api.assertTargetContained(h.target), /escapes selected directory: mcp/);

  const insidersHelper = path.join(
    h.home,
    'Applications',
    'Antigravity - Insiders.app',
    'Contents',
    'Frameworks',
    'Antigravity - Insiders Helper.app',
    'Contents',
    'MacOS',
    'Antigravity - Insiders Helper'
  );
  fs.mkdirSync(path.dirname(insidersHelper), { recursive: true });
  fs.writeFileSync(insidersHelper, '#!/bin/sh\n', 'utf8');

  const maskedFs = Object.create(fs);
  maskedFs.existsSync = (p) => {
    const s = String(p);
    if (s.startsWith('/Applications/Antigravity')) return false;
    return fs.existsSync(p);
  };
  const hMasked = createInstallerVm(t, { fs: maskedFs });
  const resolved = hMasked.api.resolveMcpAppNodeCommand(h.home);
  assert.equal(resolved.command, insidersHelper);
  assert.deepEqual(JSON.parse(JSON.stringify(resolved.env)), { ELECTRON_RUN_AS_NODE: '1' });
});

test('v6316 hot-sync & pack: inspectSourceSync, daemon inspectLocalSourceRepoState, upgrade --from-local, and pack zips all include mcp/token-analytics', async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-v6316-sync-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  const repoDir = path.join(tmp, 'repo');
  const targetDir = path.join(tmp, 'target');
  for (const dir of [repoDir, targetDir]) {
    createFakeCore(path.join(dir, 'core'), '6.3.16-eric.2', 'sync');
    fs.writeFileSync(path.join(dir, 'install.mjs'), '// installer\n', 'utf8');
    fs.mkdirSync(path.join(dir, 'user'), { recursive: true });
    for (const f of ['config.json', 'custom.css', 'custom.js', 'i18n.override.json']) {
      fs.writeFileSync(path.join(dir, 'user', f), '{}\n', 'utf8');
    }
    fs.mkdirSync(path.join(dir, 'themes'), { recursive: true });
    fs.copyFileSync(path.join(ROOT, 'themes', 'parchment-light.json'), path.join(dir, 'themes', 'parchment-light.json'));
    fs.mkdirSync(path.join(dir, 'mcp', 'token-analytics'), { recursive: true });
    for (const f of ['app.html', 'engine.mjs', 'server.mjs']) {
      fs.copyFileSync(path.join(ROOT, 'mcp', 'token-analytics', f), path.join(dir, 'mcp', 'token-analytics', f));
    }
  }
  for (const doc of ['README.md', 'SKILL.md', 'FORK.md', 'CHANGELOG.md', 'LICENSE']) {
    fs.writeFileSync(path.join(repoDir, doc), `doc:${doc}\n`, 'utf8');
  }

  // Mutate mcp/token-analytics/app.html in source repo -> detected by both inspectSourceSync & daemon inspectLocalSourceRepoState
  fs.writeFileSync(path.join(repoDir, 'mcp', 'token-analytics', 'app.html'), '<!doctype html><html>updated-mcp-v2</html>\n', 'utf8');
  fs.writeFileSync(path.join(targetDir, 'user', 'config.json'), JSON.stringify({ updateSourceDir: repoDir }) + '\n', 'utf8');

  // 1) Daemon inspectLocalSourceRepoState
  const dCode =
    sliceBetween(daemonSrc, 'function sha256FileSafe(', 'function readUpdateCacheFromDisk(') +
    '\nfunction readJsonSafe(p, fb) { try { return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : fb; } catch { return fb; } }';
  const dCtx = vm.createContext({
    fs,
    path,
    os,
    crypto,
    ROOT_DIR: targetDir,
    USER_DIR: path.join(targetDir, 'user'),
    SAFE_MODE: false,
    RUN_ONCE: false,
    activeConfig: { updateCheck: { localSourceDir: repoDir } },
    UPDATE_SOURCE_REPO_FILE: path.join(targetDir, '.cache', 'source-repo.json'),
    UPDATE_LOCAL_REPO_TTL_MS: 60_000,
    cachedLocalRepoState: { checkedAt: 0, state: null },
    getInstalledCurrentVersion: () => '6.3.16-eric.1',
    isPatchUpdateNewer: (cur, next) => cur !== next
  });
  vm.runInContext(`${dCode}\nglobalThis.inspectLocalSourceRepoState = inspectLocalSourceRepoState;`, dCtx);
  const daemonState = dCtx.inspectLocalSourceRepoState({ force: true });
  assert.equal(daemonState.available, true);
  assert.equal([...daemonState.changedFiles].includes('mcp/token-analytics/app.html'), true);

  // 2) Installer inspectSourceSync + upgrade --from-local (in sandboxed-home VM global dir) + pack
  createFakeCore(path.join(repoDir, 'core'), '6.3.16-eric.3', 'repo-next');
  const hSync = createInstallerVm(t, {
    sourceDir: repoDir,
    argv: ['upgrade', `--from-local=${repoDir}`, '--force'],
    spawnSync: (cmd, args, opts) => {
      if (cmd === 'unzip' || cmd === 'zip') return spawnSync(cmd, args, opts);
      return { status: 0, stdout: '', stderr: '' };
    },
    execSync: (cmd, opts) => {
      if (String(cmd).startsWith('zip ')) return execSync(cmd, opts);
      return '';
    }
  });
  hSync.ctx.detectEnvironment = async () => ({
    endpoints: [{ channel: 'stable', port: null, portFile: '', active: false }],
    running: false
  });
  hSync.ctx.inspectLiveWindow = async () => ({ reachable: false, state: null });
  hSync.ctx.stopRunningDaemonProcesses = () => [];

  const globalTarget = hSync.api.resolveGlobalInstallDir();
  assert.ok(globalTarget.startsWith(hSync.home + path.sep), 'globalTarget must stay inside sandboxed home');
  fs.cpSync(targetDir, globalTarget, { recursive: true });
  hSync.api.registerSidecarPlugin(globalTarget, path.join(globalTarget, 'core', 'daemon.mjs'), hSync.home);

  const srcSync = hSync.api.inspectSourceSync(repoDir, globalTarget);
  assert.equal(srcSync.inSync, false);
  assert.equal([...srcSync.outdatedFiles].includes('mcp/token-analytics/app.html'), true);

  await hSync.api.runUpgrade();
  assert.equal(
    fs.readFileSync(path.join(globalTarget, 'mcp', 'token-analytics', 'app.html'), 'utf8'),
    '<!doctype html><html>updated-mcp-v2</html>\n'
  );
  const pluginDir = hSync.api.resolveSidecarPluginPaths(hSync.home).pluginDir;
  assert.equal(
    fs.readFileSync(path.join(pluginDir, 'mcp', 'token-analytics', 'app.html'), 'utf8'),
    '<!doctype html><html>updated-mcp-v2</html>\n'
  );
  const pluginJson = JSON.parse(fs.readFileSync(path.join(pluginDir, 'plugin.json'), 'utf8'));
  assert.equal(pluginJson.version, '6.3.16-eric.3');

  const packed = hSync.api.buildDistZip(repoDir);
  const fullList = execSync(`unzip -l ${JSON.stringify(packed.zipPath)}`, { encoding: 'utf8' });
  const coreList = execSync(`unzip -l ${JSON.stringify(packed.coreZipPath)}`, { encoding: 'utf8' });
  for (const f of ['app.html', 'engine.mjs', 'server.mjs']) {
    assert.equal(fullList.includes(`mcp/token-analytics/${f}`), true, `full zip missing mcp/token-analytics/${f}`);
    assert.equal(coreList.includes(`mcp/token-analytics/${f}`), true, `core-update zip missing mcp/token-analytics/${f}`);
  }
});

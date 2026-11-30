import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import http from 'node:http';
import crypto from 'node:crypto';
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { promisify } from 'node:util';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const execFileAsync = promisify(execFile);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const installSrc = fs.readFileSync(path.join(root, 'install.mjs'), 'utf8');
const daemonSrc = fs.readFileSync(path.join(root, 'core/daemon.mjs'), 'utf8');
const runtimeSrc = fs.readFileSync(path.join(root, 'core/runtime.js'), 'utf8');
const cssSrc = fs.readFileSync(path.join(root, 'core/theme.css'), 'utf8');
const i18nRaw = fs.readFileSync(path.join(root, 'core/i18n.json'), 'utf8');
const i18nDict = JSON.parse(i18nRaw);

function sliceBetween(src, startMarker, endMarker) {
  const s = src.indexOf(startMarker);
  assert.ok(s >= 0, `Missing start marker: ${startMarker}`);
  const e = src.indexOf(endMarker, s);
  assert.ok(e > s, `Missing end marker: ${endMarker}`);
  return src.slice(s, e);
}

function createFakeCore(dir, version = '6.1.0-eric.1', label = 'v1') {
  fs.mkdirSync(dir, { recursive: true });
  const files = {};
  const payload = {
    'daemon.mjs': `// fake daemon ${label}\nconsole.log('ok');\n`,
    'runtime.js': `/* fake runtime ${label} */\n`,
    'theme.css': `/* fake css ${label} */\nbody { color: #141413; }\n`,
    'i18n.json': JSON.stringify({ Settings: '设置', Appearance: '外观', _label: label }, null, 2) + '\n'
  };
  for (const [name, content] of Object.entries(payload)) {
    const buf = Buffer.from(content, 'utf8');
    fs.writeFileSync(path.join(dir, name), buf);
    files[name] = { sha256: crypto.createHash('sha256').update(buf).digest('hex'), bytes: buf.length };
  }
  const manifest = {
    name: 'antigravity-parchment-theme',
    version,
    minNodeVersion: '22.0.0',
    minAntigravityVersion: '2.34.0',
    fullMetricsNodeVersion: '22.13.0',
    files
  };
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return manifest;
}

function createInstallerVm(t, opts = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-v612-inst-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const home = path.join(tmp, 'home');
  const src = path.join(tmp, 'src');
  const target = path.join(tmp, 'target');
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(src, { recursive: true });
  fs.mkdirSync(target, { recursive: true });

  const calls = [];
  const ctx = vm.createContext({
    fs: opts.fs || fs,
    path,
    os: { homedir: () => home, tmpdir: () => tmp },
    crypto,
    Buffer,
    URL,
    http,
    pathToFileURL,
    setTimeout,
    clearTimeout,
    Atomics,
    Int32Array,
    SharedArrayBuffer,
    console: { log() {}, warn() {}, error() {} },
    process: {
      argv: ['node', path.join(src, 'install.mjs'), ...(opts.argv || [])],
      platform: 'darwin',
      versions: { node: '24.22.0' },
      execPath: process.execPath,
      pid: 99999,
      env: Object.assign({}, opts.env || {}),
      getuid: () => 501,
      emitWarning() {},
      kill: opts.kill || ((pid, sig) => { calls.push(['kill', pid, sig]); }),
      exit(code) { throw new Error('exit ' + code); }
    },
    execSync: opts.execSync || ((...a) => { calls.push(['execSync', ...a]); return ''; }),
    spawnSync: opts.spawnSync || ((...a) => { calls.push(['spawnSync', ...a]); return { status: 0, stdout: '', stderr: '' }; }),
    spawn: opts.spawn || ((...a) => { calls.push(['spawn', ...a]); return { unref() {} }; })
  });

  let code = installSrc
    .replace(/^import .*;\n/gm, '')
    .replace('const __filename = fileURLToPath(import.meta.url);', `const __filename = ${JSON.stringify(path.join(src, 'install.mjs'))};`);
  code = code.slice(0, code.indexOf('switch (subcommand)'));
  code += `
globalThis.api = {
  registerSidecarPlugin,
  unregisterSidecarPlugin,
  unregisterLegacyLaunchAgents,
  inspectHostingState,
  recordLocalSourceRepo,
  buildDistZip,
  buildManifest,
  compareFullSemver,
  safeUnzipBundleToDir,
  runRelaunchHandoff,
  isValidCoreBackup,
  sha256File
};
globalThis.setArgs = (v) => args.splice(0, args.length, ...v);
`;
  vm.runInContext(code, ctx);
  return { tmp, home, src, target, calls, ctx, api: ctx.api };
}

test('v612 Sidecar Plugin hosting writes bridge before sidecar.json, retires legacy LaunchAgent, and records local source repo', (t) => {
  const opOrder = [];
  const trackedFs = Object.create(fs);
  trackedFs.writeFileSync = (p, data, options) => {
    const base = path.basename(String(p));
    if (base === 'plugin.json' || base === 'bridge.mjs' || base.startsWith('sidecar.json')) {
      opOrder.push(`write:${base.startsWith('sidecar.json') ? 'sidecar.tmp' : base}`);
    }
    return fs.writeFileSync(p, data, options);
  };
  trackedFs.renameSync = (a, b) => {
    if (path.basename(String(b)) === 'sidecar.json') {
      opOrder.push('rename:sidecar.json');
    }
    return fs.renameSync(a, b);
  };

  const h = createInstallerVm(t, {
    fs: trackedFs,
    spawnSync: (cmd, args) => {
      h.calls.push(['spawnSync', cmd, args]);
      return { status: 0, stdout: '', stderr: '' };
    }
  });

  // Pre-seed a legacy LaunchAgent plist to verify automatic retirement
  const launchAgentsDir = path.join(h.home, 'Library/LaunchAgents');
  fs.mkdirSync(launchAgentsDir, { recursive: true });
  const legacyPlist = path.join(launchAgentsDir, 'com.antigravity.theme.plist');
  fs.writeFileSync(legacyPlist, '<plist/>', 'utf8');

  createFakeCore(path.join(h.src, 'core'), '6.1.2-eric.1', 'src');
  const realDaemon = path.join(h.target, 'core/daemon.mjs');
  createFakeCore(path.join(h.target, 'core'), '6.1.2-eric.1', 'target');

  const res = h.api.registerSidecarPlugin(h.target, realDaemon, h.home);
  assert.equal(res.mode, 'sidecar-plugin');
  assert.deepEqual([...res.removedLegacyLaunchAgents], ['com.antigravity.theme']);
  assert.equal(fs.existsSync(legacyPlist), false, 'Legacy plist must be unlinked');

  // Ordering invariant: plugin.json & bridge.mjs must exist BEFORE sidecar.json is atomically renamed into place
  const idxBridge = opOrder.indexOf('write:bridge.mjs');
  const idxPlugin = opOrder.indexOf('write:plugin.json');
  const idxSidecar = opOrder.indexOf('rename:sidecar.json');
  assert.ok(idxPlugin >= 0 && idxBridge >= 0 && idxSidecar > idxBridge && idxSidecar > idxPlugin, `Bad write order: ${opOrder.join(' -> ')}`);

  const sidecarCfg = JSON.parse(fs.readFileSync(res.sidecarJsonPath, 'utf8'));
  assert.equal(sidecarCfg.command, 'node');
  assert.deepEqual(sidecarCfg.args, ['bridge.mjs']);
  assert.equal(sidecarCfg.restart_policy, 'always');

  const bridgeCode = fs.readFileSync(res.bridgeScriptPath, 'utf8');
  assert.ok(bridgeCode.includes(pathToFileURL(realDaemon).href), 'bridge.mjs must import target core/daemon.mjs');

  h.api.recordLocalSourceRepo(h.src, h.target);
  const hosting = h.api.inspectHostingState(h.target, h.home);
  assert.equal(hosting.mode, 'sidecar-plugin');
  assert.equal(hosting.sidecarPlugin.installed, true);
  assert.deepEqual([...hosting.legacyLaunchAgents], []);
  assert.equal(hosting.localSourceRepo, fs.realpathSync(h.src));

  const unreg = h.api.unregisterSidecarPlugin(h.home);
  assert.equal(unreg.removed, true);
  assert.equal(h.api.inspectHostingState(h.target, h.home).mode, 'none');
});

test('v612 deterministic pack emits full zip, core-update zip, and latest.json with bit-stable hashes', (t) => {
  const h = createInstallerVm(t, {
    spawnSync: (cmd, args, opts) => spawnSync(cmd, args, opts)
  });
  const repo = path.join(h.tmp, 'pack-repo');
  createFakeCore(path.join(repo, 'core'), '6.1.3-eric.1', 'pack');
  fs.mkdirSync(path.join(repo, 'user'), { recursive: true });
  for (const f of ['config.json', 'custom.css', 'custom.js', 'i18n.override.json']) {
    fs.writeFileSync(path.join(repo, 'user', f), '{}\n', 'utf8');
  }
  for (const f of ['install.mjs', 'README.md', 'SKILL.md', 'FORK.md', 'CHANGELOG.md', 'LICENSE']) {
    fs.writeFileSync(path.join(repo, f), `doc ${f}\n`, 'utf8');
  }

  const out1 = h.api.buildDistZip(repo);
  assert.equal(fs.existsSync(out1.zipPath), true);
  assert.equal(fs.existsSync(out1.coreZipPath), true);
  assert.equal(fs.existsSync(out1.latestJsonPath), true);

  const latest1 = JSON.parse(fs.readFileSync(out1.latestJsonPath, 'utf8'));
  assert.equal(latest1.name, 'antigravity-parchment-theme');
  assert.equal(latest1.version, '6.1.3-eric.1');
  assert.equal(latest1.coreUpdateBundle.sha256, h.api.sha256File(out1.coreZipPath));
  assert.equal(latest1.fullBundle.sha256, h.api.sha256File(out1.zipPath));
  assert.equal(latest1.coreUpdateBundle.bytes, fs.statSync(out1.coreZipPath).size);
  assert.equal(latest1.fullBundle.bytes, fs.statSync(out1.zipPath).size);

  // Mutate README.md (non-core doc) and mtimes -> core-update zip hash must stay bit-for-bit identical!
  fs.writeFileSync(path.join(repo, 'README.md'), 'modified readme for determinism test\n', 'utf8');
  const futureDate = new Date('2026-12-25T12:00:00Z');
  fs.utimesSync(path.join(repo, 'core/theme.css'), futureDate, futureDate);

  const out2 = h.api.buildDistZip(repo);
  const latest2 = JSON.parse(fs.readFileSync(out2.latestJsonPath, 'utf8'));
  assert.equal(latest2.coreUpdateBundle.sha256, latest1.coreUpdateBundle.sha256, 'core-update zip must be deterministic across mtime/doc changes');
  assert.notEqual(latest2.fullBundle.sha256, latest1.fullBundle.sha256, 'full zip should reflect modified README.md');
});

test('v612 SemVer 2.0 comparator enforces alpha < beta < rc < eric < release in both daemon and installer', (t) => {
  const daemonSemverCode = sliceBetween(daemonSrc, 'function parseUpdateFullSemver(', 'function readActiveUpgradeLock(');
  const dCtx = vm.createContext({});
  vm.runInContext(daemonSemverCode, dCtx);

  const h = createInstallerVm(t);

  const ordered = [
    '6.0.6-eric.1',
    '6.1.2-alpha.1',
    '6.1.2-beta.1',
    '6.1.2-rc.1',
    '6.1.2-rc.2',
    '6.1.2-rc.10',
    '6.1.2-eric.1',
    '6.1.2-eric.2',
    '6.1.2-eric.10',
    '6.1.2',
    '6.1.3-eric.1'
  ];

  for (let i = 0; i < ordered.length; i++) {
    assert.equal(dCtx.compareUpdateFullSemver(ordered[i], ordered[i]), 0);
    assert.equal(h.api.compareFullSemver(ordered[i], ordered[i]), 0);
    for (let j = i + 1; j < ordered.length; j++) {
      assert.ok(dCtx.compareUpdateFullSemver(ordered[i], ordered[j]) < 0, `daemon: ${ordered[i]} < ${ordered[j]}`);
      assert.ok(dCtx.compareUpdateFullSemver(ordered[j], ordered[i]) > 0, `daemon: ${ordered[j]} > ${ordered[i]}`);
      assert.equal(dCtx.isPatchUpdateNewer(ordered[i], ordered[j]), true);
      assert.equal(dCtx.isPatchUpdateNewer(ordered[j], ordered[i]), false);
      assert.ok(h.api.compareFullSemver(ordered[i], ordered[j]) < 0, `installer: ${ordered[i]} < ${ordered[j]}`);
    }
  }
  assert.equal(dCtx.compareUpdateFullSemver('v6.1.2-eric.1+build.42', '6.1.2-eric.1'), 0);
  assert.equal(dCtx.semverSatisfiesMin('2.36.0', '2.34.0'), true);
  assert.equal(dCtx.semverSatisfiesMin('2.33.9', '2.34.0'), false);
});

test('v612 transactional upgrade supports local repo hot-sync, loopback GitHub Releases + fullBundle fallback, and rejects spoofed/zip-slip bundles', async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-v612-upg-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  const targetDir = path.join(tmp, 'installed');
  const localRepo = path.join(tmp, 'local-repo');
  const releaseRepo = path.join(tmp, 'release-repo');

  createFakeCore(path.join(targetDir, 'core'), '6.1.0-eric.1', 'old-610');
  fs.mkdirSync(path.join(targetDir, 'user'), { recursive: true });
  const sentinelConfig = '{\n  "enabled": true,\n  "customSentinel": "keep-exact-bytes"\n}\n';
  fs.writeFileSync(path.join(targetDir, 'user/config.json'), sentinelConfig, 'utf8');
  fs.copyFileSync(path.join(root, 'install.mjs'), path.join(targetDir, 'install.mjs'));

  // 1) Local source repo hot-sync (--from-local)
  createFakeCore(path.join(localRepo, 'core'), '6.1.2-eric.2', 'local-612-2');
  fs.copyFileSync(path.join(root, 'install.mjs'), path.join(localRepo, 'install.mjs'));

  const checkOut = JSON.parse(
    execFileSync(
      process.execPath,
      [path.join(root, 'install.mjs'), 'upgrade', '--from-local', localRepo, '--target-dir', targetDir, '--check'],
      { encoding: 'utf8' }
    )
  );
  assert.equal(checkOut.ok, true);
  assert.equal(checkOut.source, 'local-repo');
  assert.equal(checkOut.updateAvailable, true);
  assert.ok(checkOut.changedFiles.includes('theme.css'));
  assert.ok(checkOut.changedFiles.includes('daemon.mjs'));

  const localRes = JSON.parse(
    execFileSync(
      process.execPath,
      [path.join(root, 'install.mjs'), 'upgrade', '--from-local', localRepo, '--target-dir', targetDir],
      { encoding: 'utf8' }
    )
  );
  assert.equal(localRes.ok, true);
  assert.equal(localRes.source, 'local-repo');
  assert.equal(localRes.toVersion, '6.1.2-eric.2');
  assert.equal(JSON.parse(fs.readFileSync(path.join(targetDir, 'core/manifest.json'), 'utf8')).version, '6.1.2-eric.2');
  assert.equal(JSON.parse(fs.readFileSync(path.join(targetDir, 'core.prev/manifest.json'), 'utf8')).version, '6.1.0-eric.1');
  assert.equal(fs.readFileSync(path.join(targetDir, 'user/config.json'), 'utf8'), sentinelConfig, 'user/config.json must be preserved byte-for-byte');
  const lastResult = JSON.parse(fs.readFileSync(path.join(targetDir, '.cache/last-upgrade-result.json'), 'utf8'));
  assert.equal(lastResult.ok, true);
  assert.equal(lastResult.toVersion, '6.1.2-eric.2');

  // 2) Loopback HTTP GitHub Releases upgrade with corrupt coreUpdateBundle -> auto fallback to fullBundle
  createFakeCore(path.join(releaseRepo, 'core'), '6.2.0-eric.1', 'remote-620');
  fs.mkdirSync(path.join(releaseRepo, 'user'), { recursive: true });
  fs.writeFileSync(path.join(releaseRepo, 'user/config.json'), '{}\n', 'utf8');
  fs.copyFileSync(path.join(root, 'install.mjs'), path.join(releaseRepo, 'install.mjs'));
  for (const doc of ['README.md', 'SKILL.md', 'FORK.md', 'CHANGELOG.md', 'LICENSE']) {
    fs.writeFileSync(path.join(releaseRepo, doc), `rel ${doc}\n`, 'utf8');
  }
  const fullZipPath = path.join(tmp, 'full-620.zip');
  execFileSync('zip', ['-q', '-r', '-X', fullZipPath, 'core', 'user', 'install.mjs', 'README.md'], { cwd: releaseRepo });
  const fullBuf = fs.readFileSync(fullZipPath);
  const fullSha = crypto.createHash('sha256').update(fullBuf).digest('hex');

  let serveMode = 'fallback-full';
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    const origin = `http://127.0.0.1:${server.address().port}`;
    if (u.pathname === '/latest.json') {
      const payload =
        serveMode === 'bad-name'
          ? { name: 'evil-theme-package', version: '6.3.0-eric.1' }
          : {
              name: 'antigravity-parchment-theme',
              version: '6.2.0-eric.1',
              minNodeVersion: '22.0.0',
              minAntigravityVersion: '2.34.0',
              changelog: ['In-app hot update test'],
              coreUpdateBundle: {
                url: `${origin}/core-update-corrupt.zip`,
                sha256: 'a'.repeat(64),
                bytes: 999
              },
              fullBundle: {
                url: `${origin}/full.zip`,
                sha256: fullSha,
                bytes: fullBuf.length
              }
            };
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(payload));
      return;
    }
    if (u.pathname === '/core-update-corrupt.zip') {
      res.writeHead(200, { 'Content-Type': 'application/zip' });
      res.end(Buffer.from('corrupt-bytes'));
      return;
    }
    if (u.pathname === '/full.zip') {
      res.writeHead(200, { 'Content-Type': 'application/zip' });
      res.end(fullBuf);
      return;
    }
    res.writeHead(404);
    res.end('not found');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const { stdout: remoteStdout } = await execFileAsync(
    process.execPath,
    [path.join(root, 'install.mjs'), 'upgrade', '--manifest-url', `${baseUrl}/latest.json`, '--target-dir', targetDir],
    { encoding: 'utf8' }
  );
  const remoteRes = JSON.parse(remoteStdout);
  assert.equal(remoteRes.ok, true);
  assert.equal(remoteRes.toVersion, '6.2.0-eric.1');
  assert.equal(JSON.parse(fs.readFileSync(path.join(targetDir, 'core/manifest.json'), 'utf8')).version, '6.2.0-eric.1');
  assert.equal(fs.readFileSync(path.join(targetDir, 'user/config.json'), 'utf8'), sentinelConfig);

  // 3) Reject package name mismatch
  serveMode = 'bad-name';
  let badNameErr = null;
  try {
    await execFileAsync(
      process.execPath,
      [path.join(root, 'install.mjs'), 'upgrade', '--manifest-url', `${baseUrl}/latest.json`, '--target-dir', targetDir],
      { encoding: 'utf8' }
    );
  } catch (err) {
    badNameErr = err;
  }
  assert.ok(badNameErr && badNameErr.code !== 0, 'Spoofed package name must fail');
  assert.match(String(badNameErr.stderr || ''), /package name mismatch/i);
  assert.equal(JSON.parse(fs.readFileSync(path.join(targetDir, 'core/manifest.json'), 'utf8')).version, '6.2.0-eric.1');

  // 4) Reject zip-slip traversal entry inside safeUnzipBundleToDir
  const h = createInstallerVm(t, {
    spawnSync: (cmd, args) => {
      if (cmd === 'unzip' && args[0] === '-Z' && args[1] === '-1') {
        return { status: 0, stdout: 'core/manifest.json\n../escaped.txt\n', stderr: '' };
      }
      return { status: 0, stdout: '', stderr: '' };
    }
  });
  assert.throws(
    () => h.api.safeUnzipBundleToDir(path.join(tmp, 'evil.zip'), path.join(tmp, 'out')),
    /Unsafe path in update archive/i
  );
});

test('v612 macOS cold-start CDP auto-relaunch guards & handoff ELECTRON_RUN_AS_NODE cleanup', async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-v612-relaunch-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  const cacheDir = path.join(tmp, '.cache');
  const rootDir = path.join(tmp, 'patch-root');
  const convDir = path.join(tmp, 'app-data/conversations');
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.mkdirSync(rootDir, { recursive: true });
  fs.mkdirSync(convDir, { recursive: true });
  fs.writeFileSync(path.join(rootDir, 'install.mjs'), '// stub\n', 'utf8');

  const section55 = sliceBetween(
    daemonSrc,
    '// 5.5 macOS 冷启动/升级重启无 CDP 自动接力',
    '\nconsole.log('
  );

  let fakePsOutput = '';
  const spawned = [];
  const ctx = vm.createContext({
    fs,
    path,
    os: { homedir: () => tmp },
    Buffer,
    process: { execPath: '/fake/agy-node', env: { ELECTRON_RUN_AS_NODE: '1' } },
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
    activeConfig: {
      enabled: true,
      channel: 'auto',
      modules: { cdpAutoRelaunch: true },
      endpoints: [{ channel: 'stable', conversationsDir: convDir }]
    },
    readJsonSafe: (p, fb) => {
      try { return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : fb; } catch { return fb; }
    },
    execFile: (_cmd, _args, _opts, cb) => cb(null, fakePsOutput),
    spawn: (cmd, args, opts) => {
      spawned.push({ cmd, args, opts });
      return { unref() {} };
    }
  });
  vm.runInContext(section55, ctx);

  // Parser unit checks
  assert.equal(ctx.parseMacPsEtimeSec('00:08'), 8);
  assert.equal(ctx.parseMacPsEtimeSec('02:15'), 135);
  assert.equal(ctx.parseMacPsEtimeSec('01:02:03'), 3723);
  assert.equal(ctx.parseMacPsEtimeSec('1-02:03:04'), 93784);
  assert.equal(ctx.parseMacPsEtimeSec('invalid'), Infinity);

  assert.deepEqual(
    [...ctx.splitMacArgvPreservingSimpleFlags('--updated --remote-debugging-port=9222 --new-window "/tmp/my proj"')],
    ['--new-window', '/tmp/my proj']
  );

  const parsedProcs = ctx.parseMacUnflaggedHostProcesses(
    [
      '100 00:05 /Applications/Antigravity.app/Contents/MacOS/Antigravity --updated --new-window',
      '101 00:05 /Applications/Antigravity.app/Contents/Frameworks/Antigravity Helper.app/Contents/MacOS/Antigravity Helper',
      '102 00:05 /Applications/Antigravity.app/Contents/MacOS/Antigravity --type=renderer',
      '103 00:05 /Applications/Antigravity - Insiders.app/Contents/MacOS/Antigravity --remote-debugging-port=0'
    ].join('\n'),
    'auto'
  );
  assert.equal(parsedProcs.length, 2);
  assert.equal(parsedProcs[0].pid, 100);
  assert.equal(parsedProcs[0].hasUpdatedFlag, true);
  assert.equal(parsedProcs[0].hasCdpFlag, false);
  assert.equal(parsedProcs[1].pid, 103);
  assert.equal(parsedProcs[1].hasCdpFlag, true);

  // Guard 1: uptime > 30s without --updated -> must NOT relaunch
  fakePsOutput = '200 00:35 /Applications/Antigravity.app/Contents/MacOS/Antigravity\n';
  assert.equal(await ctx.maybeAutoRelaunchColdStartWithoutCdpAsync(new Set(), { walSampleDelayMs: 60 }), false);
  assert.equal(spawned.length, 0);

  // Guard 2: fresh cold-start (4s) WITH actively growing conversation -wal -> must NOT relaunch
  const walFile = path.join(convDir, 'conv1.db-wal');
  fs.writeFileSync(walFile, 'active-write-1', 'utf8');
  fakePsOutput = '201 00:04 /Applications/Antigravity.app/Contents/MacOS/Antigravity\n';
  const growTimer = setTimeout(() => {
    try { fs.appendFileSync(walFile, '-more-bytes'); } catch {}
  }, 25);
  assert.equal(await ctx.maybeAutoRelaunchColdStartWithoutCdpAsync(new Set(), { walSampleDelayMs: 80 }), false);
  clearTimeout(growTimer);
  assert.equal(spawned.length, 0);

  // Guard 3: static startup-touched non-empty WAL (no growth across sample window) + fresh launch -> SAFE to relaunch & writes 60s cooldown guard
  fakePsOutput = '202 00:18 /Applications/Antigravity.app/Contents/MacOS/Antigravity --updated --new-window\n';
  assert.equal(await ctx.maybeAutoRelaunchColdStartWithoutCdpAsync(new Set(), { walSampleDelayMs: 40 }), true);
  assert.equal(spawned.length, 1);
  assert.ok(spawned[0].args.includes('relaunch-handoff'));
  assert.equal(spawned[0].opts.detached, true);
  const b64Idx = spawned[0].args.indexOf('--args-b64');
  assert.ok(b64Idx >= 0);
  const decodedArgs = JSON.parse(Buffer.from(spawned[0].args[b64Idx + 1], 'base64').toString('utf8'));
  assert.deepEqual(decodedArgs, ['--new-window', '--remote-debugging-port=0']);

  // Guard 4: immediate second cold-start PID blocked by 60s cooldown lock
  fakePsOutput = '203 00:03 /Applications/Antigravity.app/Contents/MacOS/Antigravity\n';
  assert.equal(await ctx.maybeAutoRelaunchColdStartWithoutCdpAsync(new Set(), { walSampleDelayMs: 40 }), false);
  assert.equal(spawned.length, 1);

  // Verify install.mjs runRelaunchHandoff validates PID, sends SIGTERM, strips ELECTRON_RUN_AS_NODE, and opens with --remote-debugging-port=0
  let pidAlive = true;
  const openCalls = [];
  const killCalls = [];
  const handoffArgsB64 = Buffer.from(JSON.stringify(['--new-window']), 'utf8').toString('base64');
  const h = createInstallerVm(t, {
    argv: ['relaunch-handoff', '--pid', '7777', '--app', '/Applications/Antigravity.app', '--args-b64', handoffArgsB64],
    env: { ELECTRON_RUN_AS_NODE: '1', PATH: '/usr/bin:/bin' },
    kill: (pid, sig) => {
      killCalls.push([pid, sig]);
      if (sig === 'SIGTERM') {
        pidAlive = false;
        return;
      }
      if (sig === 0 && !pidAlive) {
        const e = new Error('ESRCH');
        e.code = 'ESRCH';
        throw e;
      }
    },
    spawnSync: (cmd, args, opts) => {
      if (cmd === '/bin/ps') {
        return { status: 0, stdout: '/Applications/Antigravity.app/Contents/MacOS/Antigravity --updated\n', stderr: '' };
      }
      if (cmd === '/usr/bin/open') {
        openCalls.push({ cmd, args, opts });
        return { status: 0, stdout: '', stderr: '' };
      }
      return { status: 0, stdout: '', stderr: '' };
    }
  });
  h.api.runRelaunchHandoff();
  assert.ok(killCalls.some(([pid, sig]) => pid === 7777 && sig === 'SIGTERM'));
  assert.equal(openCalls.length, 1);
  assert.equal(openCalls[0].opts.env.ELECTRON_RUN_AS_NODE, undefined, 'open -a must strip ELECTRON_RUN_AS_NODE');
  assert.ok(openCalls[0].args.includes('--remote-debugging-port=0'));
  assert.ok(openCalls[0].args.includes('--new-window'));
});

test('v612 Blink CSS optimizer unwraps rightmost :is() with identical specificity, keeps @layer base, and strips perfShield blocks', () => {
  const optCode = sliceBetween(daemonSrc, 'function splitCssTopLevel(', 'function rebuildBundleIfNeeded(');
  const ctx = vm.createContext({});
  vm.runInContext(optCode, ctx);

  // Specificity equality check
  assert.deepEqual([...ctx.calcCssSpecificity('#ag-live-metrics-pill')], [1, 0, 0]);
  assert.deepEqual([...ctx.calcCssSpecificity('.ag-live-metrics-pill')], [0, 1, 0]);
  assert.deepEqual([...ctx.calcCssSpecificity('body[data-agy-theme] :is(.a, .b)')], [0, 2, 1]);

  // Same-specificity rightmost :is() unwraps cleanly
  const simpleOpt = ctx.optimizeCssForBlinkBuckets('body .foo :is(.bar, .baz) { color: red; }');
  assert.ok(simpleOpt.includes('body .foo .bar') && simpleOpt.includes('body .foo .baz'));
  assert.ok(!simpleOpt.includes(':is(.bar, .baz)'));

  // Mixed-specificity rightmost :is(#id, .cls) must NOT break specificity
  const mixedInput = 'body :is(#ag-live-metrics-pill, .ag-live-metrics-pill) { display: flex; }';
  const mixedOpt = ctx.optimizeCssForBlinkBuckets(mixedInput);
  assert.ok(mixedOpt.includes('#ag-live-metrics-pill') && mixedOpt.includes('.ag-live-metrics-pill'));

  // Run optimizer on real core/theme.css and verify balanced braces + @layer base intact
  const realOpt = ctx.optimizeCssForBlinkBuckets(cssSrc);
  const opens = (realOpt.match(/\{/g) || []).length;
  const closes = (realOpt.match(/\}/g) || []).length;
  assert.equal(opens, closes, 'Optimized theme.css must have balanced braces');
  assert.ok(realOpt.includes('@layer base'), 'Optimized theme.css must preserve Tailwind v4 @layer base overrides');
  assert.ok(cssSrc.includes('/* __AG_PERF_SHIELD_CSS_START__ */'));
  assert.ok(cssSrc.includes('/* __AG_PERF_SHIELD_CONTAIN_START__ */'));

  // Verify perfShield / perfShieldContain regex stripping removes exact blocks cleanly
  const RE_PERF = /\/\* __AG_PERF_SHIELD_CSS_START__ \*\/[\s\S]*?\/\* __AG_PERF_SHIELD_CSS_END__ \*\//g;
  const RE_CONTAIN = /\/\* __AG_PERF_SHIELD_CONTAIN_START__ \*\/[\s\S]*?\/\* __AG_PERF_SHIELD_CONTAIN_END__ \*\//g;
  const noContain = cssSrc.replace(RE_CONTAIN, '');
  assert.ok(noContain.includes('--ag-aux-slide-duration'), 'Disabling perfShieldContain keeps base perfShield');
  assert.ok(noContain.includes('[data-testid="status-loading-spinner"]'), 'Disabling perfShieldContain keeps spinner isolation');
  assert.ok(!noContain.includes('[data-testid="agent-response"]'), 'Disabling perfShieldContain strips experimental containment rules');
  const noPerf = cssSrc.replace(RE_PERF, '');
  assert.ok(!noPerf.includes('--ag-aux-slide-duration'), 'Disabling perfShield strips full perfShield block');
});

test('v612 i18n expands to 2,397 entries with 2.36.0 dynamic rules, MENU_SCOPED_SHORT_WORDS, and plugin-ui shield', () => {
  const keys = [...i18nRaw.matchAll(/^  ("(?:[^"\\]|\\.)*"):/gm)].map((m) => JSON.parse(m[1]));
  assert.equal(Object.keys(i18nDict).length, 2397);
  assert.equal(keys.length, 2397);
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(new Set(keys.map((k) => k.toLowerCase().replace(/[\u2018\u2019]/g, "'"))).size, keys.length);

  assert.equal(i18nDict['Credentials'], '凭据管理');
  assert.equal(i18nDict['Hide non-admin'], '隐藏非管理员项');
  assert.equal(i18nDict['File'], '文件');
  assert.equal(i18nDict['Zoom'], '缩放');

  // Verify plugin-ui shield selectors exist in DEFAULT_EXCLUDE_I18N
  assert.ok(runtimeSrc.includes('[data-ag-plugin-ui]'));
  assert.ok(runtimeSrc.includes('[data-ag-no-i18n]'));
  assert.ok(runtimeSrc.includes('[data-ag-sb-ui]'));
  assert.ok(runtimeSrc.includes('[data-ag-quota-ui]'));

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
    window: {}
  });
  vm.runInContext(
    lookupCode + '\nglobalThis.api = { computeTextTranslation, resolveAttrTranslation, isMenuScopedShortWordAllowed };',
    ctx
  );

  // Dynamic 2.36.0 rules
  assert.equal(ctx.api.computeTextTranslation('No settings match "proxy"', null), '未找到匹配“proxy”的设置项');
  assert.equal(ctx.api.computeTextTranslation('Hide non-admin (4)', null), '隐藏非管理员项 (4)');
  assert.equal(ctx.api.resolveAttrTranslation('Terminal — restore split view', null), '终端 — 恢复分栏视图');

  const badgeEl = {
    nodeType: 1,
    tagName: 'SPAN',
    closest: (sel) => (sel.includes('aux-pane-floating-composer-comment-badge') ? {} : null)
  };
  assert.equal(ctx.api.computeTextTranslation(' Comments', badgeEl), ' 条评论');
  assert.equal(ctx.api.computeTextTranslation(' Attached', badgeEl), ' 个附件');

  // MENU_SCOPED_SHORT_WORDS: File / Zoom allowed in menu/button, blocked in prose <p>
  const btnEl = {
    nodeType: 1,
    tagName: 'BUTTON',
    matches: (sel) => sel.includes('button'),
    closest: (sel) => (sel.includes('button') ? {} : null)
  };
  const proseEl = {
    nodeType: 1,
    tagName: 'P',
    matches: () => false,
    closest: () => null
  };
  assert.equal(ctx.api.isMenuScopedShortWordAllowed('File', btnEl), true);
  assert.equal(ctx.api.isMenuScopedShortWordAllowed('Zoom', btnEl), true);
  assert.equal(ctx.api.isMenuScopedShortWordAllowed('File', proseEl), false);
  assert.equal(ctx.api.isMenuScopedShortWordAllowed('Zoom', proseEl), false);
  assert.equal(ctx.api.computeTextTranslation('File', btnEl), '文件');
  assert.equal(ctx.api.computeTextTranslation('File', proseEl), null);
});

let browser;
after(async () => {
  await browser?.close();
});

test('v612 runtime real-Chrome DOM: 6-sheet lazy lifecycle, Appearance update row/drawer/local-sync, Settings search exit, plugin-ui shield, and zero-residue teardown', async (t) => {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const execPath =
    process.env.CHROMIUM_PATH ||
    (fs.existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : undefined);
  browser ||= await chromium.launch({ executablePath: execPath, headless: true });

  const page = await browser.newPage();
  t.after(() => page.close());

  const html = `<!doctype html>
<html>
<head>
<style>
@layer base, utilities;
@layer utilities {
  [data-testid="agent-message-bubble"] code { background-color: rgb(255, 0, 255) !important; }
}
</style>
</head>
<body data-agy-theme="default">
  <div data-testid="agent-message-bubble">
    <div class="prose" data-markdown-root="1">
      <p>Inline <code>const x = 1;</code></p>
      <div class="md-code-surface"><pre><code>block</code></pre></div>
    </div>
  </div>
  <div data-ag-plugin-ui="1">
    <span id="plugin-text">Appearance</span>
  </div>
  <div id="regular-ui"><span>Appearance</span></div>

  <div class="settings-modal-container" id="settings-modal">
    <div data-testid="settings-sidebar">
      <input data-testid="settings-search-input" type="text" value="theme" />
      <button type="button" aria-label="Clear search" id="clear-search-btn">X</button>
      <div data-testid="settings-search-results">
        <div role="option" id="search-opt-1">Theme</div>
      </div>
      <div class="overflow-y-auto">
        <div class="group/nav-item">
          <button type="button" data-testid="settings-nav-item-Appearance" class="bg-sidebar-secondary">Appearance</button>
        </div>
      </div>
    </div>
    <div class="settings-body-wrap">
      <div class="overflow-auto">
        <div class="agy-card" id="appearance-card">
          <div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">
            <span>Theme</span>
            <div data-slot="toggle-group">
              <button type="button" aria-label="System">System</button>
              <button type="button" aria-label="Light">Light</button>
              <button type="button" aria-label="Dark">Dark</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;

  await page.route('**/*', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
  await page.addInitScript(() => {
    window.__APP_CONFIG__ = { productName: 'antigravity' };
    window.__ag_sent_update_actions = [];
    window.__agUpdateAction = (raw) => {
      window.__ag_sent_update_actions.push(JSON.parse(raw));
    };
  });
  await page.goto('http://fixture.invalid/');

  const inject = (extra = {}) =>
    page.evaluate(
      runtimeSrc.replace('__AG_BOOT_PAYLOAD__', () =>
        JSON.stringify({
          platform: 'darwin',
          version: '20261129-v6.1.2-eric.1',
          cssText: cssSrc,
          themeMode: 'auto',
          i18nDict,
          modules: {
            metrics: false,
            deadlockHealer: false,
            coldBootHealer: false,
            zoomShortcuts: false,
            perfShield: true,
            updateCheck: true,
            tokenAnalytics: true
          },
          updateStatus: {
            enabled: true,
            currentVersion: '6.1.2-eric.1',
            latestVersion: '6.2.0-eric.1',
            updateAvailable: true,
            dismissed: false,
            checking: false,
            upgrading: false,
            hostingMode: 'sidecar-plugin',
            localSyncAvailable: true,
            localChangedFiles: ['theme.css'],
            localRepoVersion: '6.1.2-eric.2',
            bundleBytes: 245760,
            changelog: ['AGY native Sidecar hosting', 'In-app dual-source hot update'],
            releaseUrl: 'https://github.com/pumblus/antigravity-parchment-theme/releases/latest'
          },
          ...extra
        })
      )
    );

  await inject();
  await page.waitForTimeout(250);

  // 1) 6-sheet lazy lifecycle & perfShield attr & @layer base bubble override
  const state1 = await page.evaluate(() => ({
    version: window.__ag_patch_version,
    perfAttr: document.documentElement.getAttribute('data-ag-perf-shield'),
    sheets: [
      'ag-font-faces',
      'ag-custom-fonts',
      'ag-custom-fonts-dark',
      'ag-ui-widgets',
      'ag-ui-widgets-settings',
      'ag-ui-widgets-ctxmenu'
    ].map((id) => ({ id, exists: !!document.getElementById(id), disabled: document.getElementById(id)?.disabled })),
    bubbleCodeBg: getComputedStyle(document.querySelector('[data-testid="agent-message-bubble"] code')).backgroundColor,
    pluginText: document.getElementById('plugin-text').textContent,
    regularText: document.querySelector('#regular-ui span').textContent,
    hasUpdateRow: !!document.querySelector('[data-ag-patch-update-row="1"]'),
    hasNavDot: !!document.querySelector('[data-testid="settings-nav-item-Appearance"] [data-ag-update-nav-dot="1"]'),
    updateRowText: document.querySelector('[data-ag-patch-update-row="1"]')?.textContent || ''
  }));

  assert.equal(state1.version, '20261129-v6.1.2-eric.1');
  assert.equal(state1.perfAttr, 'on');
  for (const s of state1.sheets) assert.equal(s.exists, true, `Sheet missing: ${s.id}`);
  assert.equal(state1.sheets.find((s) => s.id === 'ag-custom-fonts-dark').disabled, true, 'Dark sheet disabled in light mode');
  assert.equal(state1.sheets.find((s) => s.id === 'ag-ui-widgets-settings').disabled, false, 'Settings sheet active while modal open');
  assert.equal(state1.sheets.find((s) => s.id === 'ag-ui-widgets-ctxmenu').disabled, true, 'Ctxmenu sheet disabled until menu opens');
  assert.notEqual(state1.bubbleCodeBg, 'rgb(255, 0, 255)', 'Parchment bubble code bg must beat @layer base rule');
  assert.equal(state1.pluginText, 'Appearance', '[data-ag-plugin-ui] must be shielded from i18n');
  assert.equal(state1.regularText, '外观界面', 'Regular UI text must translate');
  assert.equal(state1.hasUpdateRow, true, 'Appearance Update Row must mount');
  assert.equal(state1.hasNavDot, true, 'Appearance nav dot must mount');
  assert.match(state1.updateRowText, /6\.2\.0-eric\.1/);
  assert.match(state1.updateRowText, /Sidecar/);

  // 2) Toggle dark mode via live host body.dark class -> MutationObserver flips #ag-custom-fonts-dark to enabled, and removing .dark disables it again
  await page.evaluate(() => document.body.classList.add('dark'));
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.getElementById('ag-custom-fonts-dark')?.disabled), false);
  await page.evaluate(() => document.body.classList.remove('dark'));
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.getElementById('ag-custom-fonts-dark')?.disabled), true);

  // 3) Expand Changelog Drawer + trigger upgrade & upgradeLocal buttons -> __agUpdateAction captures payloads
  await page.evaluate(() => {
    const btns = [...document.querySelectorAll('[data-ag-patch-update-row="1"] button')];
    const clBtn = btns.find((b) => /更新内容|Changelog/.test(b.textContent));
    clBtn?.click();
  });
  await page.waitForTimeout(80);
  const drawerVisible = await page.evaluate(() => {
    const d = document.querySelector('[data-ag-patch-update-drawer="1"]');
    return Boolean(d && !d.hidden && d.textContent.includes('In-app dual-source hot update'));
  });
  assert.equal(drawerVisible, true, 'Changelog drawer must expand with items');

  await page.evaluate(() => {
    const btns = [...document.querySelectorAll('[data-ag-patch-update-row="1"] button')];
    btns.find((b) => /立即热升级|Update now/.test(b.textContent))?.click();
    btns.find((b) => /同步本地仓库|Sync local/.test(b.textContent))?.click();
  });
  const actions = await page.evaluate(() => window.__ag_sent_update_actions);
  assert.ok(actions.some((a) => a.action === 'upgrade'), 'Primary CTA must send upgrade action');
  assert.ok(actions.some((a) => a.action === 'upgradeLocal'), 'Local sync CTA must send upgradeLocal action');

  // 4) Settings top search box exiting Token Analytics tab (while Clear search keeps it active)
  await page.evaluate(() => window.__ag_open_token_analytics_tab?.());
  await page.waitForTimeout(100);
  assert.equal(
    await page.evaluate(() => document.getElementById('settings-modal').getAttribute('data-ag-token-tab-active')),
    '1'
  );
  await page.click('#clear-search-btn');
  await page.waitForTimeout(60);
  assert.equal(
    await page.evaluate(() => document.getElementById('settings-modal').getAttribute('data-ag-token-tab-active')),
    '1',
    'Clear search button must NOT exit Token Analytics tab'
  );
  await page.click('#search-opt-1');
  await page.waitForTimeout(60);
  assert.equal(
    await page.evaluate(() => document.getElementById('settings-modal').getAttribute('data-ag-token-tab-active')),
    null,
    'Clicking settings search option must exit Token Analytics tab'
  );

  // Re-open Token Analytics and verify Enter key inside settings-search-input also exits cleanly
  await page.evaluate(() => window.__ag_open_token_analytics_tab?.());
  await page.waitForTimeout(80);
  await page.focus('[data-testid="settings-search-input"]');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(60);
  assert.equal(
    await page.evaluate(() => document.getElementById('settings-modal').getAttribute('data-ag-token-tab-active')),
    null,
    'Pressing Enter in settings search input must exit Token Analytics tab'
  );

  // 5) Closing settings modal disables #ag-ui-widgets-settings after 220ms delay
  await page.evaluate(() => document.getElementById('settings-modal')?.remove());
  await page.waitForTimeout(350);
  assert.equal(
    await page.evaluate(() => document.getElementById('ag-ui-widgets-settings')?.disabled),
    true,
    'Settings style sheet must auto-disable when settings modal closes'
  );

  // 6) enabled: false zero-residue teardown removes all 6 style tags and perfShield attr
  await inject({ enabled: false });
  await page.waitForTimeout(80);
  const afterTeardown = await page.evaluate(() => ({
    remainingStyleTags: [
      'ag-font-faces',
      'ag-custom-fonts',
      'ag-custom-fonts-dark',
      'ag-ui-widgets',
      'ag-ui-widgets-settings',
      'ag-ui-widgets-ctxmenu'
    ].filter((id) => !!document.getElementById(id)),
    perfAttr: document.documentElement.getAttribute('data-ag-perf-shield'),
    updateRows: document.querySelectorAll('[data-ag-patch-update-row="1"], [data-ag-patch-update-drawer="1"], [data-ag-update-nav-dot="1"]').length
  }));
  assert.deepEqual(afterTeardown.remainingStyleTags, []);
  assert.equal(afterTeardown.perfAttr, null);
  assert.equal(afterTeardown.updateRows, 0);
});

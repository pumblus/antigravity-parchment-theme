import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  BUILTIN_PRESET_LABELS,
  GO_THEME_HEX_RE,
  HEX6_RE,
  MAX_THEME_BYTES,
  SEED_KEYS,
  SYNTAX_KEYS,
  buildThemes,
  validateThemeItem
} from '../scripts/build-themes.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const installSrc = fs.readFileSync(path.join(ROOT, 'install.mjs'), 'utf8');
const daemonSrc = fs.readFileSync(path.join(ROOT, 'core', 'daemon.mjs'), 'utf8');
const themeCss = fs.readFileSync(path.join(ROOT, 'core', 'theme.css'), 'utf8');
const tokensJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'anthropic-design', 'tokens.json'), 'utf8'));

function sliceBetween(src, startMarker, endMarker) {
  const s = src.indexOf(startMarker);
  assert.ok(s >= 0, `missing start marker: ${startMarker}`);
  const e = src.indexOf(endMarker, s);
  assert.ok(e > s, `missing end marker: ${endMarker}`);
  return src.slice(s, e);
}

function createFakeCore(coreDir, version = '6.1.7-eric.1', tag = 'v1') {
  fs.mkdirSync(coreDir, { recursive: true });
  const files = {
    'daemon.mjs': `// fake daemon ${tag}\n`,
    'runtime.js': `// fake runtime ${tag}\n`,
    'theme.css': `/* fake theme ${tag} */\n`,
    'i18n.json': `{"tag":"${tag}"}\n`
  };
  const entries = {};
  for (const [name, content] of Object.entries(files)) {
    const p = path.join(coreDir, name);
    fs.writeFileSync(p, content, 'utf8');
    entries[name] = {
      sha256: crypto.createHash('sha256').update(content).digest('hex'),
      bytes: Buffer.byteLength(content, 'utf8')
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
        files: entries
      },
      null,
      2
    ) + '\n',
    'utf8'
  );
}

function createIsolatedInstallerVm(t, opts = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-pt-inst-'));
  const home = path.join(tmp, 'home');
  const fakeTmp = path.join(tmp, 'tmp');
  const src = path.join(tmp, 'src');
  const target = path.join(tmp, 'target');
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(fakeTmp, { recursive: true });
  fs.mkdirSync(src, { recursive: true });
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
    process: {
      argv: ['node', 'install.mjs', ...(opts.argv || [])],
      platform: 'darwin',
      execPath: '/fake/node',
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
    execSync: opts.execSync || ((...a) => { calls.push(['execSync', ...a]); return ''; }),
    spawnSync: opts.spawnSync || ((...a) => { calls.push(['spawnSync', ...a]); return { status: 0, stdout: '', stderr: '' }; })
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
  registerSidecarPlugin,
  unregisterSidecarPlugin,
  inspectHostingState,
  inspectStagedNativeThemes,
  syncSidecarPluginThemes,
  buildDistZip,
  buildManifest,
  sha256File,
  PATCH_VERSION
};
`;
  vm.runInContext(code, ctx);
  return { tmp, home, fakeTmp, src, target, calls, ctx, api: ctx.api };
}

test('plugin-themes: static themes/*.json comply with 2.37.0 PluginThemeItem schema, hex regex, size limit, and zero preset collisions', (t) => {
  const builtinLower = new Set(BUILTIN_PRESET_LABELS.map((s) => s.toLowerCase()));
  const expected = [
    { file: 'parchment-light.json', id: 'parchment-light', label: 'Anthropic Parchment', mode: 'light' },
    { file: 'parchment-dark.json', id: 'parchment-dark', label: 'Anthropic Slate', mode: 'dark' }
  ];

  const loaded = {};
  for (const spec of expected) {
    const fullPath = path.join(ROOT, 'themes', spec.file);
    assert.equal(fs.existsSync(fullPath), true, `missing ${spec.file}`);
    const raw = fs.readFileSync(fullPath, 'utf8');
    const bytes = Buffer.byteLength(raw, 'utf8');
    assert.ok(bytes > 0 && bytes < MAX_THEME_BYTES, `${spec.file} size (${bytes}B) must be < ${MAX_THEME_BYTES}B`);
    assert.ok(!/#FFFFFF\b/i.test(raw), `${spec.file} must contain zero pure #FFFFFF`);

    const obj = JSON.parse(raw);
    assert.equal(obj.id, spec.id);
    assert.equal(obj.label, spec.label);
    assert.equal(obj.mode, spec.mode);
    assert.equal(builtinLower.has(obj.label.toLowerCase()), false, `${obj.label} must not collide with built-in presets`);
    assert.equal(builtinLower.has(obj.id.toLowerCase()), false, `${obj.id} must not collide with built-in presets`);
    assert.deepEqual(validateThemeItem(obj), [], `${spec.file} must pass validateThemeItem with zero errors`);

    assert.equal(Object.keys(obj.seeds).length, 18);
    assert.deepEqual(Object.keys(obj.seeds).sort(), [...SEED_KEYS].sort());
    for (const [k, v] of Object.entries(obj.seeds)) {
      assert.match(v, GO_THEME_HEX_RE, `${spec.file} seeds.${k} must match Go loader hex regex`);
      if (k === 'homeGlow') {
        assert.equal(v, '#00000000');
      } else {
        assert.match(v, HEX6_RE, `${spec.file} seeds.${k} must be 6-digit uppercase #RRGGBB`);
      }
    }

    assert.equal(Object.keys(obj.syntax).length, 18);
    assert.deepEqual(Object.keys(obj.syntax).sort(), [...SYNTAX_KEYS].sort());
    for (const [k, v] of Object.entries(obj.syntax)) {
      assert.match(v, GO_THEME_HEX_RE, `${spec.file} syntax.${k} must match Go loader hex regex`);
      assert.match(v, HEX6_RE, `${spec.file} syntax.${k} must be 6-digit uppercase #RRGGBB`);
    }

    loaded[spec.mode] = obj;
  }

  // Verify SSOT derivation from anthropic-design/tokens.json
  const tok = (k) => tokensJson.color[k].$value.toUpperCase();
  assert.equal(loaded.light.seeds.background, tok('ivory-light'));
  assert.equal(loaded.light.seeds.foreground, tok('slate-dark'));
  assert.equal(loaded.light.seeds.primary, tok('clay'));
  assert.equal(loaded.light.seeds.sidebar, tok('ivory-medium'));
  assert.equal(loaded.light.seeds.border, tok('stone'));
  assert.equal(loaded.dark.seeds.background, tok('slate-dark'));
  assert.equal(loaded.dark.seeds.foreground, tok('ivory-light'));
  assert.equal(loaded.dark.seeds.primary, tok('clay'));
  assert.equal(loaded.dark.seeds.border, tok('slate-medium'));

  // Verify CLI --check passes with zero drift
  const checkRes = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'build-themes.mjs'), '--check'], {
    cwd: ROOT,
    encoding: 'utf8'
  });
  assert.equal(checkRes.status, 0, `build-themes --check failed: ${checkRes.stderr || checkRes.stdout}`);

  // Verify --check catches drift in an isolated temp workspace
  const driftTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-themes-drift-'));
  t.after(() => fs.rmSync(driftTmp, { recursive: true, force: true }));
  fs.mkdirSync(path.join(driftTmp, 'anthropic-design'), { recursive: true });
  fs.copyFileSync(
    path.join(ROOT, 'anthropic-design', 'tokens.json'),
    path.join(driftTmp, 'anthropic-design', 'tokens.json')
  );
  buildThemes({ rootDir: driftTmp, check: false });
  assert.equal(buildThemes({ rootDir: driftTmp, check: true }).ok, true);
  const driftedPath = path.join(driftTmp, 'themes', 'parchment-light.json');
  fs.writeFileSync(driftedPath, fs.readFileSync(driftedPath, 'utf8').replace('#FAF9F5', '#F9F8F4'), 'utf8');
  const driftCheck = spawnSync(
    process.execPath,
    [path.join(ROOT, 'scripts', 'build-themes.mjs'), '--check', '--root', driftTmp],
    { encoding: 'utf8' }
  );
  assert.notEqual(driftCheck.status, 0, '--check must fail when themes/*.json drifts from generator');
});

test('plugin-themes: sandboxed Sidecar registration stages themes/*.json without plugin.json "themes" key, surfaces doctor state, packs deterministically, and passes agy plugin validate', (t) => {
  const opOrder = [];
  const trackedFs = Object.create(fs);
  trackedFs.writeFileSync = (p, data, options) => {
    const base = path.basename(String(p));
    if (
      base === 'plugin.json' ||
      base === 'bridge.mjs' ||
      base.startsWith('sidecar.json') ||
      base === 'parchment-light.json' ||
      base === 'parchment-dark.json'
    ) {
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

  const h = createIsolatedInstallerVm(t, { fs: trackedFs, sourceDir: ROOT });
  createFakeCore(path.join(h.target, 'core'), h.api.PATCH_VERSION, 'sandbox');
  const realDaemon = path.join(h.target, 'core', 'daemon.mjs');

  const res = h.api.registerSidecarPlugin(h.target, realDaemon, h.home);
  assert.equal(res.mode, 'sidecar-plugin');
  assert.deepEqual([...res.stagedThemes], ['parchment-dark.json', 'parchment-light.json']);

  // Ordering invariant: themes & plugin.json & bridge.mjs must be staged before sidecar.json rename
  const idxSidecar = opOrder.indexOf('rename:sidecar.json');
  assert.ok(opOrder.indexOf('write:parchment-light.json') >= 0 && opOrder.indexOf('write:parchment-light.json') < idxSidecar);
  assert.ok(opOrder.indexOf('write:parchment-dark.json') >= 0 && opOrder.indexOf('write:parchment-dark.json') < idxSidecar);

  // plugin.json must stay strict-clean: version matches package version, NO "themes" key
  const pluginManifest = JSON.parse(fs.readFileSync(path.join(res.pluginDir, 'plugin.json'), 'utf8'));
  assert.equal(pluginManifest.name, 'antigravity-parchment-theme');
  assert.equal(pluginManifest.version, h.api.PATCH_VERSION);
  assert.equal('themes' in pluginManifest, false, 'plugin.json must NOT contain "themes" key');

  // doctor / inspectHostingState surfaces hosting.sidecarPlugin.themes
  const hosting = h.api.inspectHostingState(h.target, h.home);
  assert.equal(hosting.mode, 'sidecar-plugin');
  assert.equal(hosting.sidecarPlugin.themes.count, 2);
  assert.deepEqual([...hosting.sidecarPlugin.themes.ids], ['parchment-dark', 'parchment-light']);
  assert.deepEqual([...hosting.sidecarPlugin.themes.modes], ['dark', 'light']);
  assert.equal(hosting.sidecarPlugin.themes.ready, true);

  // If `agy` CLI is available on PATH, run `agy plugin validate --json` on the sandboxed plugin dir
  // (NOTE: Antigravity 2.40.0 / agy CLI 1.5.30 emits a static prefix-length warning whenever
  // pluginName_serverName exceeds 32 chars — `mcp_antigravity-parchment-theme_ta_` is 35 chars,
  // while our actual tool names <= 11 chars stay well within the 64-char runtime hard limit.)
  const agyCheck = spawnSync('which', ['agy'], { encoding: 'utf8' });
  if (agyCheck.status === 0 && agyCheck.stdout.trim()) {
    const valRes = spawnSync('agy', ['plugin', 'validate', res.pluginDir, '--json'], {
      encoding: 'utf8'
    });
    assert.equal(valRes.status, 0, `agy plugin validate failed: ${valRes.stdout}\n${valRes.stderr}`);
    const report = JSON.parse(valRes.stdout);
    const findings = report.findings || [];
    const errors = findings.filter((f) => f.severity === 'error');
    assert.deepEqual(errors, [], `agy plugin validate reported errors: ${JSON.stringify(errors)}`);
    const warnings = findings.filter((f) => f.severity === 'warning');
    for (const w of warnings) {
      assert.match(
        w.message,
        /server "ta": tools with names longer than \d+ characters won't load/,
        `unexpected agy plugin validate warning: ${JSON.stringify(w)}`
      );
    }
    const serverSrc = fs.readFileSync(path.join(ROOT, 'mcp/token-analytics/src/server.mjs'), 'utf8');
    const toolNames = [...serverSrc.matchAll(/name:\s*'(open_usage|query_usage|cli_status|[a-z0-9_]+)'/g)]
      .map((m) => m[1])
      .filter((n) => n === 'open_usage' || n === 'query_usage' || n === 'cli_status');
    assert.deepEqual(new Set(toolNames), new Set(['open_usage', 'query_usage', 'cli_status']));
    for (const toolName of toolNames) {
      const fullToolName = `mcp_antigravity-parchment-theme_ta_${toolName}`;
      assert.ok(fullToolName.length <= 64, `prefixed MCP tool name exceeds 64 chars: ${fullToolName} (${fullToolName.length})`);
    }
  }

  // Uninstall removes <pluginDir> including themes/
  const unreg = h.api.unregisterSidecarPlugin(h.home);
  assert.equal(unreg.removed, true);
  assert.equal(fs.existsSync(res.themesDir), false);
  const afterUnreg = h.api.inspectHostingState(h.target, h.home);
  assert.equal(afterUnreg.sidecarPlugin.themes.count, 0);
  assert.equal(afterUnreg.sidecarPlugin.themes.ready, false);

  // Sandboxed buildDistZip includes themes/*.json and scripts/build-themes.mjs deterministically
  const packVm = createIsolatedInstallerVm(t, {
    spawnSync: (cmd, args, opts) => spawnSync(cmd, args, opts)
  });
  const repo = path.join(packVm.tmp, 'pack-repo');
  createFakeCore(path.join(repo, 'core'), packVm.api.PATCH_VERSION, 'pack');
  fs.mkdirSync(path.join(repo, 'themes'), { recursive: true });
  fs.mkdirSync(path.join(repo, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(repo, 'user'), { recursive: true });
  for (const f of ['parchment-light.json', 'parchment-dark.json']) {
    fs.copyFileSync(path.join(ROOT, 'themes', f), path.join(repo, 'themes', f));
  }
  fs.copyFileSync(path.join(ROOT, 'scripts', 'build-themes.mjs'), path.join(repo, 'scripts', 'build-themes.mjs'));
  for (const f of ['config.json', 'custom.css', 'custom.js', 'i18n.override.json']) {
    fs.writeFileSync(path.join(repo, 'user', f), '{}\n', 'utf8');
  }
  for (const f of ['install.mjs', 'README.md', 'SKILL.md', 'FORK.md', 'CHANGELOG.md', 'LICENSE']) {
    fs.writeFileSync(path.join(repo, f), `doc ${f}\n`, 'utf8');
  }

  const out1 = packVm.api.buildDistZip(repo);
  const fullListing = spawnSync('unzip', ['-Z1', out1.zipPath], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean);
  const coreListing = spawnSync('unzip', ['-Z1', out1.coreZipPath], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean);
  assert.ok(fullListing.includes('themes/parchment-light.json'));
  assert.ok(fullListing.includes('themes/parchment-dark.json'));
  assert.ok(fullListing.includes('scripts/build-themes.mjs'));
  assert.ok(coreListing.includes('themes/parchment-light.json'));
  assert.ok(coreListing.includes('themes/parchment-dark.json'));

  const out2 = packVm.api.buildDistZip(repo);
  assert.equal(packVm.api.sha256File(out1.zipPath), packVm.api.sha256File(out2.zipPath), 'full zip must be deterministic');
  assert.equal(packVm.api.sha256File(out1.coreZipPath), packVm.api.sha256File(out2.coreZipPath), 'core zip must be deterministic');
});

test('plugin-themes: stripped CSS (modules.theme=false) has ZERO orphan --ag-* references and preserves flat/no-:has()/no-#FFFFFF invariants', () => {
  const marker = '/* __AG_WIDGETS_CSS_START__ */';
  const coreWidgetsMarker = '/* __AG_CORE_WIDGETS_CSS_START__ */';
  const idx = themeCss.indexOf(marker);
  assert.ok(idx > 0, 'missing __AG_WIDGETS_CSS_START__ marker');

  const strippedWidgetsCss = themeCss.slice(idx);
  const defRe = /(--ag-[a-zA-Z0-9_-]+)\s*:/g;
  const refRe = /var\(\s*(--ag-[a-zA-Z0-9_-]+)/g;
  const defsAfter = new Set([...strippedWidgetsCss.matchAll(defRe)].map((m) => m[1]));
  const refsAfter = new Set([...strippedWidgetsCss.matchAll(refRe)].map((m) => m[1]));
  const orphans = [...refsAfter].filter((v) => !defsAfter.has(v)).sort();
  assert.deepEqual(orphans, [], `Found orphan --ag-* CSS variables in stripped widgets CSS: ${orphans.join(', ')}`);

  // Radius defaults must reside inside always-active CORE widgets section so tooltips/settings/ctxmenu all inherit them
  const coreWidgetsCss = strippedWidgetsCss.slice(strippedWidgetsCss.indexOf(coreWidgetsMarker));
  for (const radiusVar of [
    '--ag-radius-menu',
    '--ag-radius-menu-inset',
    '--ag-radius-menu-item',
    '--ag-radius-control'
  ]) {
    assert.match(coreWidgetsCss, new RegExp(`${radiusVar}\\s*:\\s*\\d+px`), `missing ${radiusVar} inside core widgets :root`);
  }

  // Native host bindings for widget dividers & sub-badges (no leak of theme-only vars)
  assert.ok(!strippedWidgetsCss.includes('--ag-composer-tray-divider'), 'widgets CSS must not reference theme-only --ag-composer-tray-divider');
  assert.ok(!strippedWidgetsCss.includes('--ag-theme-sub-bg'), 'widgets CSS must not reference theme-only --ag-theme-sub-bg');
  assert.ok(!strippedWidgetsCss.includes('--ag-theme-sub-fg'), 'widgets CSS must not reference theme-only --ag-theme-sub-fg');
  assert.match(strippedWidgetsCss, /--ag-ctx-sep:\s*var\(--border,\s*#CCCBC8\);/);

  // Hard visual invariants across entire theme.css
  const uncommented = themeCss.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/:has\(/i.test(uncommented), 'theme.css must contain zero :has() selectors');
  assert.ok(!/#FFFFFF\b/i.test(uncommented), 'theme.css must contain zero pure #FFFFFF');
  assert.doesNotMatch(
    uncommented,
    /box-shadow\s*:\s*(?!\s*(?:none\b|inset\s+0\s+0\s+0\s+1px\b|var\(--ag-composer-(?:frame|card)-elev(?:-(?:hover|focus))?\)))/i,
    'theme.css must contain zero non-composer drop-shadow elevations'
  );
  assert.doesNotMatch(
    strippedWidgetsCss.replace(/\/\*[\s\S]*?\*\//g, ''),
    /box-shadow\s*:\s*(?!\s*(?:none|inset\s+0\s+0\s+0\s+1px)\b)/i,
    'widgets CSS must remain strictly flat with zero drop-shadow elevations'
  );
});

test('plugin-themes: daemon runs stripThemeCssIfDisabled before optimizeCssForBlinkBuckets and bypasses optimizer on empty stripped CSS', (t) => {
  // Static ordering check in rebuildBundleIfNeeded
  const rebuildSrc = sliceBetween(daemonSrc, 'function rebuildBundleIfNeeded(', '// 3. 单实例 PID 锁');
  const stripCallIdx = rebuildSrc.indexOf('stripThemeCssIfDisabled(baseCss)');
  const optCallIdx = rebuildSrc.indexOf('optimizeCssForBlinkBuckets(');
  assert.ok(stripCallIdx > 0 && optCallIdx > stripCallIdx, 'stripThemeCssIfDisabled must execute before optimizeCssForBlinkBuckets');

  // Dynamic VM check of rebuildBundleIfNeeded
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-daemon-css-order-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const coreDir = path.join(tmp, 'core');
  const userDir = path.join(tmp, 'user');
  fs.mkdirSync(coreDir, { recursive: true });
  fs.mkdirSync(userDir, { recursive: true });

  fs.writeFileSync(path.join(coreDir, 'runtime.js'), '(function(boot){globalThis.__boot=boot;})(__AG_BOOT_PAYLOAD__);');
  fs.writeFileSync(path.join(coreDir, 'i18n.json'), '{}');
  fs.writeFileSync(
    path.join(coreDir, 'theme.css'),
    '@font-face { font-family: "Test"; }\nbody :is(.a, .b) { color: #141413; }\n/* __AG_WIDGETS_CSS_START__ */\n#ag-live-metrics-pill :is(.x, .y) { display: flex; }\n'
  );
  fs.writeFileSync(
    path.join(userDir, 'config.json'),
    JSON.stringify({ enabled: true, modules: { theme: false } }, null, 2)
  );
  fs.writeFileSync(path.join(userDir, 'custom.css'), '/* comment only */\n');
  fs.writeFileSync(path.join(userDir, 'custom.js'), '// comment only\n');

  const optInputs = [];
  const ctx = vm.createContext({
    fs,
    path,
    crypto,
    Date,
    Set,
    Map,
    Array,
    Number,
    String,
    JSON,
    Object,
    Boolean,
    CORE_DIR: coreDir,
    USER_DIR: userDir,
    SAFE_MODE: false,
    RUN_ONCE: true,
    FORCE_CLEANUP: false,
    CLI_CHANNEL: null,
    BASE_VERSION: '20261202-v6.1.7-eric.1',
    DatabaseSync: null,
    activeConfig: {},
    cachedBundleSig: '',
    cachedInjectScript: '',
    cachedIframeInjectScript: '',
    cachedPatchVersion: '',
    metricsCache: new Map(),
    lastBestEffortPayloadCache: new Map(),
    metricsConfigEpoch: 0,
    getFileMtimeSig: (p) => {
      try {
        const st = fs.statSync(p);
        return `${st.mtimeMs}:${st.size}`;
      } catch {
        return '0:0';
      }
    },
    readTextSafe: (p, fb) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : fb),
    readJsonSafe: (p, fb) => {
      try {
        return JSON.parse(fs.readFileSync(p, 'utf8'));
      } catch {
        return fb;
      }
    },
    readHostThemeMode: () => 'light',
    detectInstalledExternalEditors: () => ({ sig: 'none', publicList: [] }),
    getAmarkPluginBundleState: () => ({ installed: false }),
    getUpdateStatusPreloadSig: () => 'u0',
    getPublicUpdateStatus: () => null,
    readExternalCliStateSnapshot: () => ({ activeCount: 0, workers: [], sig: 'empty' }),
    normalizeOverrideDict: (d) => d || {},
    resolveActiveChannelEndpoints: () => [],
    broadcastUiLangToTargets: () => {},
    optimizeCssForBlinkBuckets: (src) => {
      optInputs.push(src);
      return src;
    }
  });
  const rebuildFnOnly = sliceBetween(daemonSrc, 'function rebuildBundleIfNeeded(', 'rebuildBundleIfNeeded();');
  vm.runInContext(`${rebuildFnOnly}\nglobalThis.rebuild = rebuildBundleIfNeeded;\nglobalThis.getActiveConfig = () => activeConfig;`, ctx);

  // Case 1: modules.theme=false -> optimizer only sees widgets CSS starting at __AG_WIDGETS_CSS_START__
  ctx.rebuild();
  assert.equal(optInputs.length, 1);
  assert.ok(optInputs[0].startsWith('/* __AG_WIDGETS_CSS_START__ */'));
  assert.ok(!optInputs[0].includes('@font-face'), 'stripped theme CSS must never reach optimizeCssForBlinkBuckets');

  // Case 2: modules.theme=false with no widgets section -> optimizer bypassed completely
  optInputs.length = 0;
  fs.writeFileSync(path.join(coreDir, 'theme.css'), '@font-face { font-family: "OnlyTheme"; }\n');
  ctx.cachedBundleSig = '';
  ctx.rebuild();
  assert.equal(optInputs.length, 0, 'empty stripped CSS must bypass optimizeCssForBlinkBuckets');
});

test('plugin-themes: Zero-CDP Idle Gate suppresses cdpAutoRelaunch when all injection modules are off and no effective custom assets exist, while preserving hot-reload and --cleanup-only', async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-zero-cdp-gate-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const rootDir = path.join(tmp, 'root');
  const coreDir = path.join(rootDir, 'core');
  const userDir = path.join(rootDir, 'user');
  const cacheDir = path.join(rootDir, '.cache');
  const convDir = path.join(tmp, 'conversations');
  for (const d of [coreDir, userDir, cacheDir, convDir]) fs.mkdirSync(d, { recursive: true });

  fs.writeFileSync(path.join(rootDir, 'install.mjs'), '// fake\n');
  fs.writeFileSync(path.join(coreDir, 'runtime.js'), '(function(boot){globalThis.__boot=boot;})(__AG_BOOT_PAYLOAD__);');
  fs.writeFileSync(path.join(coreDir, 'i18n.json'), '{}');
  fs.writeFileSync(path.join(coreDir, 'theme.css'), '/* __AG_WIDGETS_CSS_START__ */\n');
  // Seed default comment-only template user/custom.css and user/custom.js
  fs.copyFileSync(path.join(ROOT, 'user', 'custom.css'), path.join(userDir, 'custom.css'));
  fs.copyFileSync(path.join(ROOT, 'user', 'custom.js'), path.join(userDir, 'custom.js'));

  const allOffConfig = {
    enabled: true,
    channel: 'auto',
    modules: {
      theme: false,
      i18n: false,
      metrics: false,
      contextMenu: false,
      tokenAnalytics: false,
      externalCliStatus: false,
      cdpAutoRelaunch: true,
      customCss: true,
      customJs: true
    }
  };
  fs.writeFileSync(path.join(userDir, 'config.json'), JSON.stringify(allOffConfig, null, 2));

  let psProbeCount = 0;
  const spawned = [];
  const rebuildFnOnly = sliceBetween(daemonSrc, 'function rebuildBundleIfNeeded(', 'rebuildBundleIfNeeded();');
  const section55 = sliceBetween(
    daemonSrc,
    '// 5.5 macOS 冷启动/升级重启无 CDP 自动接力',
    'console.log(\n  `[Antigravity Daemon] Started'
  );

  const ctx = vm.createContext({
    fs,
    path,
    os: { homedir: () => tmp, tmpdir: () => tmp },
    crypto,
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
    Object,
    Boolean,
    setTimeout,
    console: { log() {}, warn() {}, error() {} },
    CORE_DIR: coreDir,
    USER_DIR: userDir,
    ROOT_DIR: rootDir,
    CACHE_DIR: cacheDir,
    SAFE_MODE: false,
    RUN_ONCE: false,
    FORCE_CLEANUP: false,
    CLI_CHANNEL: null,
    BASE_VERSION: '20261202-v6.1.7-eric.1',
    DatabaseSync: null,
    activeConfig: {},
    cachedBundleSig: '',
    cachedInjectScript: '',
    cachedIframeInjectScript: '',
    cachedPatchVersion: '',
    metricsCache: new Map(),
    lastBestEffortPayloadCache: new Map(),
    metricsConfigEpoch: 0,
    getFileMtimeSig: (p) => {
      try {
        const st = fs.statSync(p);
        return `${st.mtimeMs}:${st.size}`;
      } catch {
        return '0:0';
      }
    },
    readTextSafe: (p, fb) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : fb),
    readJsonSafe: (p, fb) => {
      try {
        return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : fb;
      } catch {
        return fb;
      }
    },
    readHostThemeMode: () => 'light',
    detectInstalledExternalEditors: () => ({ sig: 'none', publicList: [] }),
    getAmarkPluginBundleState: () => ({ installed: false }),
    getUpdateStatusPreloadSig: () => 'u0',
    getPublicUpdateStatus: () => null,
    readExternalCliStateSnapshot: () => ({ activeCount: 0, workers: [], sig: 'empty' }),
    normalizeOverrideDict: (d) => d || {},
    resolveActiveChannelEndpoints: () => [{ channel: 'stable', conversationsDir: convDir }],
    broadcastUiLangToTargets: () => {},
    optimizeCssForBlinkBuckets: (s) => s,
    execFile: (_cmd, _args, _opts, cb) => {
      psProbeCount += 1;
      cb(null, '501 00:05 /Applications/Antigravity.app/Contents/MacOS/Antigravity\n');
    },
    spawn: (cmd, args, opts) => {
      spawned.push({ cmd, args, opts });
      return { unref() {} };
    }
  });

  vm.runInContext(`${rebuildFnOnly}\n${section55}`, ctx);

  // 1) All 6 injection modules OFF + comment-only default custom.css/custom.js -> Zero-CDP Idle Gate suppresses relaunch
  ctx.rebuildBundleIfNeeded();
  assert.equal(ctx.activeConfig.hasCustomAssets, false, 'comment-only template custom.css/js must count as empty');
  assert.equal(ctx.activeConfig.zeroCdpIdle, true);
  assert.equal(ctx.isZeroCdpIdleGateActive(ctx.activeConfig), true);
  assert.equal(await ctx.maybeAutoRelaunchColdStartWithoutCdpAsync(new Set(), { walSampleDelayMs: 10 }), false);
  assert.equal(psProbeCount, 0, 'Zero-CDP Idle Gate must return before probing host processes');
  assert.equal(spawned.length, 0);

  // 2) Adding real CSS to user/custom.css disables Zero-CDP Idle Gate on hot-reload
  fs.writeFileSync(path.join(userDir, 'custom.css'), 'body { letter-spacing: 0; }\n');
  ctx.cachedBundleSig = '';
  ctx.rebuildBundleIfNeeded();
  assert.equal(ctx.activeConfig.hasCustomAssets, true);
  assert.equal(ctx.activeConfig.zeroCdpIdle, false);
  assert.equal(ctx.isZeroCdpIdleGateActive(ctx.activeConfig), false);

  // 3) Clearing user/custom.css restores Zero-CDP Idle Gate; enabling a single injection module (i18n) re-enables CDP relaunch
  fs.writeFileSync(path.join(userDir, 'custom.css'), '/* empty again */\n');
  ctx.cachedBundleSig = '';
  ctx.rebuildBundleIfNeeded();
  assert.equal(ctx.activeConfig.zeroCdpIdle, true);

  fs.writeFileSync(
    path.join(userDir, 'config.json'),
    JSON.stringify({ ...allOffConfig, modules: { ...allOffConfig.modules, i18n: true } }, null, 2)
  );
  ctx.cachedBundleSig = '';
  ctx.rebuildBundleIfNeeded();
  assert.equal(ctx.activeConfig.zeroCdpIdle, false);
  assert.equal(await ctx.maybeAutoRelaunchColdStartWithoutCdpAsync(new Set(), { walSampleDelayMs: 10 }), true);
  assert.equal(psProbeCount, 1);
  assert.equal(spawned.length, 1);

  // 4) FORCE_CLEANUP (--cleanup-only) keeps zeroCdpIdle=false and never triggers relaunch
  fs.writeFileSync(path.join(userDir, 'config.json'), JSON.stringify(allOffConfig, null, 2));
  ctx.FORCE_CLEANUP = true;
  ctx.cachedBundleSig = '';
  ctx.rebuildBundleIfNeeded();
  assert.equal(ctx.activeConfig.enabled, false);
  assert.equal(ctx.activeConfig.zeroCdpIdle, false);
  assert.equal(ctx.isZeroCdpIdleGateActive(ctx.activeConfig), false);
  assert.equal(await ctx.maybeAutoRelaunchColdStartWithoutCdpAsync(new Set(), { walSampleDelayMs: 10 }), false);
  assert.equal(spawned.length, 1);
});

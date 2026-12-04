import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const cssSrc = fs.readFileSync(path.join(ROOT, 'core/theme.css'), 'utf8');
const runtimeSrc = fs.readFileSync(path.join(ROOT, 'core/runtime.js'), 'utf8');
const daemonSrc = fs.readFileSync(path.join(ROOT, 'core/daemon.mjs'), 'utf8');
const installSrc = fs.readFileSync(path.join(ROOT, 'install.mjs'), 'utf8');

function sliceBetween(src, startMarker, endMarker) {
  const s = src.indexOf(startMarker);
  assert.ok(s >= 0, `Missing start marker: ${startMarker}`);
  const e = src.indexOf(endMarker, s);
  assert.ok(e > s, `Missing end marker: ${endMarker}`);
  return src.slice(s, e);
}

function createFakeCore(coreDir, version = '7.0.0-eric.1', tag = 'v7') {
  fs.mkdirSync(coreDir, { recursive: true });
  const files = {
    'theme.css': `/* css ${tag} */\n`,
    'i18n.json': JSON.stringify({ Settings: `设置-${tag}` }) + '\n',
    'runtime.js': `/* rt ${tag} */\n`,
    'daemon.mjs': `// daemon ${tag}\n`
  };
  const manifestFiles = {};
  for (const [name, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(coreDir, name), content, 'utf8');
    manifestFiles[name] = {
      sha256: crypto.createHash('sha256').update(content).digest('hex'),
      bytes: Buffer.byteLength(content, 'utf8')
    };
  }
  fs.writeFileSync(
    path.join(coreDir, 'manifest.json'),
    JSON.stringify({ name: 'antigravity-parchment-theme', version, files: manifestFiles }, null, 2) + '\n',
    'utf8'
  );
}

function createIsolatedInstallerVm(t, opts = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-v700-inst-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const home = path.join(tmp, 'home');
  const fakeTmp = path.join(tmp, 'tmp');
  const src = opts.sourceDir || path.join(tmp, 'src');
  const target = path.join(tmp, 'target');
  for (const d of [home, fakeTmp, src, target]) fs.mkdirSync(d, { recursive: true });

  const ctx = vm.createContext({
    fs: opts.fs || fs,
    path,
    os: { homedir: () => home, tmpdir: () => fakeTmp, platform: () => 'darwin' },
    http: {},
    crypto,
    URL,
    Buffer,
    Date,
    Atomics,
    SharedArrayBuffer,
    Int32Array,
    Set,
    Map,
    Array,
    Object,
    String,
    Number,
    Boolean,
    JSON,
    Math,
    pathToFileURL,
    console: { log() {}, warn() {}, error() {} },
    process: {
      platform: 'darwin',
      pid: 77777,
      argv: ['node', path.join(src, 'install.mjs'), ...(opts.argv || ['help'])],
      execPath: process.execPath,
      versions: { node: process.versions.node },
      env: Object.assign({}, process.env, { HOME: home }),
      getuid: () => 501,
      emitWarning: () => {},
      kill: () => {
        const err = new Error('ESRCH');
        err.code = 'ESRCH';
        throw err;
      },
      exit: (code) => {
        throw new Error(`process.exit(${code})`);
      }
    },
    execSync: () => '',
    spawnSync: opts.spawnSync || (() => ({ status: 0, stdout: '', stderr: '' }))
  });

  let code = installSrc
    .replace(/^import .*;\n/gm, '')
    .replace('const __filename = fileURLToPath(import.meta.url);', `const __filename = ${JSON.stringify(path.join(src, 'install.mjs'))};`);
  code = code.slice(0, code.indexOf('switch (subcommand)'));
  code += `
globalThis.api = {
  PATCH_VERSION,
  registerSidecarPlugin,
  unregisterSidecarPlugin,
  inspectHostingState,
  buildDistZip,
  sha256File,
  assertTargetContained,
  resolveMcpAppNodeCommand,
  isThemeStyleExpected,
  evaluateLiveInjectionOk
};
`;
  vm.runInContext(code, ctx);
  return { tmp, home, src, target, api: ctx.api };
}

test('v700 static audit: zero Token Analytics/OTA residue, zero :has()/box-shadow/#FFFFFF, macOS-only, shell-free daemon', () => {
  const uncommentedCss = cssSrc.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/:has\(/i.test(uncommentedCss), 'core/theme.css must contain zero :has()');
  assert.doesNotMatch(uncommentedCss, /#ffffff\b/i, 'core/theme.css must contain zero pure #FFFFFF');
  assert.doesNotMatch(
    uncommentedCss,
    /box-shadow\s*:\s*(?!\s*(?:none|inset\s+0\s+0\s+0\s+1px|var\(--ag-composer-(?:frame|card)-(?:hover-|focus-)?shadow\b))/i,
    'core/theme.css must keep zero drop box-shadow outside Plan B composer micro-elevation'
  );
  assert.ok(cssSrc.includes('/* __AG_THEME_COLORS_LIGHT_START__ */'));
  assert.ok(cssSrc.includes('/* __AG_THEME_COLORS_LIGHT_END__ */'));
  assert.ok(cssSrc.includes('/* __AG_THEME_COLORS_DARK_START__ */'));
  assert.ok(cssSrc.includes('/* __AG_THEME_COLORS_DARK_END__ */'));

  for (const forbidden of [
    '#ag-token-analytics-panel',
    '#ag-token-nav-section',
    '#ag-ta-tooltip',
    '#ag-ta-cursor-tip',
    'data-ag-patch-update-row',
    'data-ag-patch-update-drawer',
    'data-ag-update-nav-dot',
    '__AG_TOKEN_ANALYTICS_CSS_START__'
  ]) {
    assert.ok(!cssSrc.includes(forbidden), `core/theme.css must not contain removed marker/selector: ${forbidden}`);
  }

  for (const forbidden of [
    '__AG_TOKEN_ANALYTICS_JS_START__',
    '__agRequestTokenAnalytics',
    '__ag_on_token_analytics',
    '__ag_rerender_token_analytics_lang',
    '__agUpdateAction',
    '__ag_on_update_status',
    'syncAppearanceUpdateRowOnCard',
    'syncSettingsAppearanceUpdateDot',
    'currentUpdateStatus',
    'tokenAnalytics:'
  ]) {
    assert.ok(!runtimeSrc.includes(forbidden), `core/runtime.js must not contain removed symbol: ${forbidden}`);
  }

  for (const forbidden of [
    'TA_MEM_FILE_RE',
    'queryTokenAnalytics',
    'runTokenAnalyticsQuery',
    'tokenAnalyticsDbCache',
    '__agRequestTokenAnalytics',
    '__agUpdateAction',
    'checkForPatchUpdateAsync',
    'triggerInPlaceHotUpgradeAsync',
    'readActiveUpgradeLock',
    'stopStaleDaemonsBeforeStageBVerify',
    'isDiskCoreVersionMismatched',
    'wsl.exe',
    'win32',
    'shell: true',
    'execSync',
    'spawnSync'
  ]) {
    assert.ok(!daemonSrc.includes(forbidden), `core/daemon.mjs must not contain removed/forbidden symbol: ${forbidden}`);
  }

  for (const forbidden of [
    'async function runUpgrade(',
    'function parseFullSemver(',
    'function acquireUpgradeLock(',
    'function safeUnzipBundleToDir(',
    "case 'upgrade':"
  ]) {
    assert.ok(!installSrc.includes(forbidden), `install.mjs must not contain removed OTA upgrade symbol: ${forbidden}`);
  }

  // Zero dead or undefined --ag-* CSS variables across core/theme.css + core/runtime.js
  const definedVars = new Set([...uncommentedCss.matchAll(/(--ag-[\w-]+)\s*:/g)].map((m) => m[1]));
  const usedVars = new Set([...uncommentedCss.matchAll(/var\((--ag-[\w-]+)/g)].map((m) => m[1]));
  const unused = [...definedVars].filter((v) => !uncommentedCss.includes(`var(${v}`) && !runtimeSrc.includes(v));
  const undef = [...usedVars].filter((v) => !definedVars.has(v) && !runtimeSrc.includes(v));
  assert.deepEqual(unused, [], `Unused --ag-* CSS variables: ${unused.join(', ')}`);
  assert.deepEqual(undef, [], `Undefined --ag-* CSS variables: ${undef.join(', ')}`);
});

test('v700 daemon modular split: themeColors=false + editorialCss=true strips palette blocks before optimizer while keeping fonts/editorial CSS & Zero-CDP Idle Gate respects both flags', (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-v700-split-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const rootDir = path.join(tmp, 'root');
  const coreDir = path.join(rootDir, 'core');
  const userDir = path.join(rootDir, 'user');
  const cacheDir = path.join(rootDir, '.cache');
  for (const d of [coreDir, userDir, cacheDir]) fs.mkdirSync(d, { recursive: true });

  fs.writeFileSync(path.join(coreDir, 'runtime.js'), '(function(boot){globalThis.__boot=boot;})(__AG_BOOT_PAYLOAD__);');
  fs.writeFileSync(path.join(coreDir, 'i18n.json'), '{}');
  fs.copyFileSync(path.join(ROOT, 'core/theme.css'), path.join(coreDir, 'theme.css'));
  fs.copyFileSync(path.join(ROOT, 'user/custom.css'), path.join(userDir, 'custom.css'));
  fs.copyFileSync(path.join(ROOT, 'user/custom.js'), path.join(userDir, 'custom.js'));

  const rebuildFnOnly = sliceBetween(daemonSrc, 'function rebuildBundleIfNeeded(', 'rebuildBundleIfNeeded();');
  const idleGateFn = sliceBetween(
    daemonSrc,
    'function isZeroCdpIdleGateActive(',
    'async function maybeAutoRelaunchColdStartWithoutCdpAsync('
  );

  let optimizerInput = '';
  const ctx = vm.createContext({
    fs,
    path,
    os: { homedir: () => tmp, tmpdir: () => tmp },
    crypto,
    Buffer,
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
    CORE_DIR: coreDir,
    USER_DIR: userDir,
    ROOT_DIR: rootDir,
    CACHE_DIR: cacheDir,
    SAFE_MODE: false,
    RUN_ONCE: false,
    FORCE_CLEANUP: false,
    CLI_CHANNEL: null,
    BASE_VERSION: '20261202-v7.0.0-eric.1',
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
    readExternalCliStateSnapshot: () => ({ activeCount: 0, workers: [], sig: 'empty' }),
    normalizeOverrideDict: (d) => d || {},
    resolveActiveChannelEndpoints: () => [],
    broadcastUiLangToTargets: () => {},
    optimizeCssForBlinkBuckets: (s) => {
      optimizerInput = s;
      return s;
    }
  });
  vm.runInContext(`${rebuildFnOnly}\n${idleGateFn}`, ctx);

  const runWithModules = (modules) => {
    fs.writeFileSync(path.join(userDir, 'config.json'), JSON.stringify({ enabled: true, modules }, null, 2));
    ctx.cachedBundleSig = '';
    optimizerInput = '';
    ctx.rebuildBundleIfNeeded();
    const bootCtx = vm.createContext({});
    vm.runInContext(ctx.cachedInjectScript, bootCtx);
    return { boot: bootCtx.__boot, optimizerInput };
  };

  // 1) Hybrid mode: themeColors=false, editorialCss=true (paired with Official Plugin Themes)
  const hybrid = runWithModules({ theme: true, themeColors: false, editorialCss: true });
  assert.ok(hybrid.optimizerInput.includes("@font-face"), 'must preserve Anthropic @font-face in editorialCss mode');
  assert.ok(hybrid.optimizerInput.includes('--font-sans'), 'must preserve PART I typography stack');
  assert.ok(hybrid.optimizerInput.includes('#D97757'), 'must preserve single Clay send CTA in PART I');
  assert.ok(!hybrid.optimizerInput.includes('--ag-composer-card-bg: #FAF9F5'), 'must strip PART II light color palette before optimizer');
  assert.ok(!hybrid.optimizerInput.includes('--background: #141413 !important'), 'must strip PART III dark color palette before optimizer');
  assert.equal(ctx.isZeroCdpIdleGateActive(ctx.activeConfig), false, 'editorialCss=true must keep CDP active');

  // 2) Colors-only mode: themeColors=true, editorialCss=false
  const colorsOnly = runWithModules({ theme: true, themeColors: true, editorialCss: false });
  assert.ok(!colorsOnly.optimizerInput.includes('@font-face'), 'editorialCss=false must strip @font-face');
  assert.ok(colorsOnly.optimizerInput.includes('--ag-composer-card-bg: #FAF9F5'), 'themeColors=true must keep PART II light palette');
  assert.ok(colorsOnly.optimizerInput.includes('--background: #141413 !important'), 'themeColors=true must keep PART III dark palette');

  // 3) Both themeColors=false & editorialCss=false + all other injection modules off -> Zero-CDP Idle Gate active!
  const allOff = runWithModules({
    theme: true,
    themeColors: false,
    editorialCss: false,
    i18n: false,
    metrics: false,
    contextMenu: false,
    externalCliStatus: false
  });
  assert.ok(!allOff.optimizerInput.includes('@font-face'));
  assert.ok(!allOff.optimizerInput.includes('--ag-composer-card-bg: #FAF9F5'));
  assert.equal(ctx.activeConfig.zeroCdpIdle, true);
  assert.equal(ctx.isZeroCdpIdleGateActive(ctx.activeConfig), true);

  // 4) Legacy theme=false disables both themeColors and editorialCss
  const legacyOff = runWithModules({
    theme: false,
    i18n: false,
    metrics: false,
    contextMenu: false,
    externalCliStatus: false
  });
  assert.ok(!legacyOff.optimizerInput.includes('@font-face'));
  assert.ok(!legacyOff.optimizerInput.includes('--ag-composer-card-bg: #FAF9F5'));
  assert.equal(ctx.isZeroCdpIdleGateActive(ctx.activeConfig), true);
});

test('v700 runtime DOM: themeColors=false + editorialCss=true mounts fonts/editorial CSS, omits dark sheet, and skips syncCurtainSurfaceColor', async (t) => {
  const { chromium } = require('playwright');
  const macChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (fs.existsSync(macChrome) ? macChrome : fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    headless: true
  });
  t.after(() => browser.close());

  const page = await browser.newPage();
  t.after(() => page.close());

  await page.route('**/*', (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><html><head><title>Antigravity</title><style>
        :root { --background: #FAF9F5; --foreground: #141413; --card: #F0EEE6; --border: #E3DACC; }
      </style></head><body data-agy-theme="1" class="dark">
        <div id="antigravity.agentSidePanelInputBox"><button data-testid="send-button">Send</button></div>
      </body></html>`
    })
  );
  await page.addInitScript(() => {
    window.__APP_CONFIG__ = { productName: 'antigravity' };
    window.__curtainCalls = [];
    window.electronNative = {
      wcvBrowser: {
        setThemeColor: (hex) => {
          window.__curtainCalls.push(hex);
          return Promise.resolve();
        }
      }
    };
  });
  await page.goto('http://fixture.invalid/');

  await page.evaluate(
    runtimeSrc.replace('__AG_BOOT_PAYLOAD__', () =>
      JSON.stringify({
        platform: 'darwin',
        version: '20261202-v7.0.0-eric.1',
        cssText: cssSrc,
        themeMode: 'dark',
        i18nDict: {},
        modules: {
          theme: true,
          themeColors: false,
          editorialCss: true,
          i18n: false,
          metrics: false,
          quota: false,
          contextMenu: false,
          deadlockHealer: false,
          zoomShortcuts: false
        }
      })
    )
  );
  await page.waitForTimeout(80);

  const st = await page.evaluate(() => ({
    hasFontFaces: !!document.getElementById('ag-font-faces'),
    hasCustomFonts: !!document.getElementById('ag-custom-fonts'),
    hasDarkSheet: !!document.getElementById('ag-custom-fonts-dark'),
    customFontsText: document.getElementById('ag-custom-fonts')?.textContent || '',
    curtainCalls: window.__curtainCalls,
    waxSeal: document.documentElement.getAttribute('data-ag-wax-seal'),
    preset: document.documentElement.getAttribute('data-ag-preset')
  }));

  assert.equal(st.hasFontFaces, true, 'editorialCss=true must mount #ag-font-faces');
  assert.equal(st.hasCustomFonts, true, 'editorialCss=true must mount #ag-custom-fonts');
  assert.equal(st.hasDarkSheet, false, 'themeColors=false must NOT mount #ag-custom-fonts-dark');
  assert.ok(!st.customFontsText.includes('--ag-composer-card-bg: #FAF9F5'), 'themeColors=false must strip light color palette');
  assert.deepEqual(st.curtainCalls, [], 'themeColors=false must NOT write native curtain surface color');
  assert.equal(st.waxSeal, 'on');
  assert.equal(st.preset, 'high-contrast');
});

test('v700 unified plugin: Sidecar registration stages themes + MCP App + mcp_config.json before sidecar.json, passes agy plugin validate --strict, surfaces doctor mcpApp, cleans on uninstall, and packs deterministically', (t) => {
  const opOrder = [];
  const trackedFs = Object.create(fs);
  trackedFs.writeFileSync = (p, data, options) => {
    const base = path.basename(String(p));
    if (
      base === 'plugin.json' ||
      base === 'bridge.mjs' ||
      base === 'mcp_config.json' ||
      base === 'server.mjs' ||
      base === 'engine.mjs' ||
      base === 'app.html' ||
      base.startsWith('sidecar.json')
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
  createFakeCore(path.join(h.target, 'core'), h.api.PATCH_VERSION, 'v7');
  const realDaemon = path.join(h.target, 'core', 'daemon.mjs');

  const res = h.api.registerSidecarPlugin(h.target, realDaemon, h.home);
  assert.equal(res.mode, 'sidecar-plugin');
  assert.deepEqual([...res.stagedThemes], ['parchment-dark.json', 'parchment-light.json']);
  assert.deepEqual([...res.stagedMcpFiles], ['app.html', 'engine.mjs', 'server.mjs']);
  assert.equal(fs.existsSync(res.mcpConfigPath), true);

  // Ordering invariant: MCP App files + mcp_config.json must be written BEFORE atomic sidecar.json rename
  const idxSidecar = opOrder.indexOf('rename:sidecar.json');
  for (const name of ['server.mjs', 'engine.mjs', 'app.html', 'mcp_config.json']) {
    const idx = opOrder.indexOf(`write:${name}`);
    assert.ok(idx >= 0 && idx < idxSidecar, `${name} must be written before sidecar.json rename: ${opOrder.join(' -> ')}`);
  }

  const mcpCfg = JSON.parse(fs.readFileSync(res.mcpConfigPath, 'utf8'));
  const srv = mcpCfg.mcpServers.ta;
  assert.ok(srv && typeof srv.command === 'string' && srv.command.length > 0);
  assert.deepEqual(srv.args, ['${PLUGIN_ROOT}/mcp/token-analytics/server.mjs', '--data-dir=${PLUGIN_DATA}']);

  // doctor / inspectHostingState reports hosting.sidecarPlugin.mcpApp
  const hosting = h.api.inspectHostingState(h.target, h.home);
  assert.equal(hosting.sidecarPlugin.mcpApp.ready, true);
  assert.equal(hosting.sidecarPlugin.mcpApp.serverName, 'ta');
  assert.deepEqual([...hosting.sidecarPlugin.mcpApp.files], ['app.html', 'engine.mjs', 'server.mjs']);

  // Validate full unified plugin dir (plugin.json + themes/ + mcp_config.json + mcp/token-analytics/ + sidecars/) with agy CLI
  const agyCheck = spawnSync('which', ['agy'], { encoding: 'utf8' });
  if (agyCheck.status === 0 && agyCheck.stdout.trim()) {
    const valRes = spawnSync('agy', ['plugin', 'validate', res.pluginDir, '--strict', '--json'], {
      encoding: 'utf8'
    });
    assert.equal(valRes.status, 0, `agy plugin validate failed: ${valRes.stdout}\n${valRes.stderr}`);
    const report = JSON.parse(valRes.stdout);
    assert.equal(report.components?.mcpServers, 1);
    assert.equal(report.components?.sidecars, 1);
    const errsAndWarns = (report.findings || []).filter((f) => f.severity === 'error' || f.severity === 'warning');
    assert.deepEqual(errsAndWarns, [], `Unexpected errors/warnings: ${JSON.stringify(errsAndWarns)}`);
  }

  // Uninstall removes mcp_config.json and mcp/token-analytics/ cleanly
  const unreg = h.api.unregisterSidecarPlugin(h.home);
  assert.equal(unreg.removed, true);
  assert.equal(fs.existsSync(res.mcpConfigPath), false);
  assert.equal(fs.existsSync(res.mcpTokenAnalyticsDir), false);
  const afterUnreg = h.api.inspectHostingState(h.target, h.home);
  assert.equal(afterUnreg.sidecarPlugin.mcpApp.ready, false);

  // Deterministic pack includes mcp/token-analytics runtime files & scripts/build-mcp-app.mjs
  const packVm = createIsolatedInstallerVm(t, {
    spawnSync: (cmd, args, opts) => spawnSync(cmd, args, opts)
  });
  const repo = path.join(packVm.tmp, 'pack-repo');
  createFakeCore(path.join(repo, 'core'), packVm.api.PATCH_VERSION, 'pack-v7');
  fs.mkdirSync(path.join(repo, 'themes'), { recursive: true });
  fs.mkdirSync(path.join(repo, 'mcp/token-analytics'), { recursive: true });
  fs.mkdirSync(path.join(repo, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(repo, 'user'), { recursive: true });
  for (const f of ['parchment-light.json', 'parchment-dark.json']) {
    fs.copyFileSync(path.join(ROOT, 'themes', f), path.join(repo, 'themes', f));
  }
  for (const f of ['app.html', 'engine.mjs', 'server.mjs']) {
    fs.copyFileSync(path.join(ROOT, 'mcp/token-analytics', f), path.join(repo, 'mcp/token-analytics', f));
  }
  fs.copyFileSync(path.join(ROOT, 'scripts/build-themes.mjs'), path.join(repo, 'scripts/build-themes.mjs'));
  fs.copyFileSync(path.join(ROOT, 'scripts/build-mcp-app.mjs'), path.join(repo, 'scripts/build-mcp-app.mjs'));
  for (const f of ['config.json', 'custom.css', 'custom.js', 'i18n.override.json']) {
    fs.writeFileSync(path.join(repo, 'user', f), '{}\n', 'utf8');
  }
  for (const f of ['install.mjs', 'README.md', 'SKILL.md', 'FORK.md', 'CHANGELOG.md', 'LICENSE']) {
    fs.writeFileSync(path.join(repo, f), `doc ${f}\n`, 'utf8');
  }

  const packed = packVm.api.buildDistZip(repo);
  const fullList = spawnSync('unzip', ['-Z', '-1', packed.zipPath], { encoding: 'utf8' }).stdout.trim().split('\n');
  const coreList = spawnSync('unzip', ['-Z', '-1', packed.coreZipPath], { encoding: 'utf8' }).stdout.trim().split('\n');
  for (const rel of ['mcp/token-analytics/server.mjs', 'mcp/token-analytics/engine.mjs', 'mcp/token-analytics/app.html']) {
    assert.ok(fullList.includes(rel), `full zip missing ${rel}`);
    assert.ok(coreList.includes(rel), `core zip missing ${rel}`);
  }
  assert.ok(fullList.includes('scripts/build-mcp-app.mjs'), 'full zip missing scripts/build-mcp-app.mjs');
});

test('v700 security & Insiders host: assertTargetContained rejects mcp/ symlink escape and resolveMcpAppNodeCommand detects Antigravity - Insiders Helper', (t) => {
  // 1) assertTargetContained blocks symlinked mcp and mcp/token-analytics escaping targetDir
  const h = createIsolatedInstallerVm(t, { sourceDir: ROOT });
  const outside = path.join(h.tmp, 'outside-secret');
  fs.mkdirSync(outside, { recursive: true });

  const target1 = path.join(h.tmp, 'target-mcp-escape');
  fs.mkdirSync(target1, { recursive: true });
  fs.symlinkSync(outside, path.join(target1, 'mcp'));
  assert.throws(() => h.api.assertTargetContained(target1), /Target path escapes selected directory: mcp/);

  const target2 = path.join(h.tmp, 'target-mcp-sub-escape');
  fs.mkdirSync(path.join(target2, 'mcp'), { recursive: true });
  fs.symlinkSync(outside, path.join(target2, 'mcp', 'token-analytics'));
  assert.throws(
    () => h.api.assertTargetContained(target2),
    /Target path escapes selected directory: mcp\/token-analytics/
  );

  // 2) resolveMcpAppNodeCommand hits macOS "Antigravity - Insiders.app" Helper (both helper binary names) when Stable is absent
  const insidersOnlyFs = Object.create(fs);
  const fakeInsidersHelper = path.join(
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
  fs.mkdirSync(path.dirname(fakeInsidersHelper), { recursive: true });
  fs.writeFileSync(fakeInsidersHelper, '#!/bin/sh\n', 'utf8');
  insidersOnlyFs.existsSync = (p) => {
    const s = String(p);
    if (s.startsWith('/Applications/Antigravity')) return false;
    return fs.existsSync(p);
  };
  const hInsiders = createIsolatedInstallerVm(t, { fs: insidersOnlyFs, sourceDir: ROOT });
  const resolved = hInsiders.api.resolveMcpAppNodeCommand(h.home);
  assert.equal(resolved.command, fakeInsidersHelper);
  assert.deepEqual({ ...resolved.env }, { ELECTRON_RUN_AS_NODE: '1' });

  // Also test Antigravity - Insiders.app containing standard "Antigravity Helper.app"
  fs.unlinkSync(fakeInsidersHelper);
  const fakeSharedHelper = path.join(
    h.home,
    'Applications',
    'Antigravity - Insiders.app',
    'Contents',
    'Frameworks',
    'Antigravity Helper.app',
    'Contents',
    'MacOS',
    'Antigravity Helper'
  );
  fs.mkdirSync(path.dirname(fakeSharedHelper), { recursive: true });
  fs.writeFileSync(fakeSharedHelper, '#!/bin/sh\n', 'utf8');
  const resolved2 = hInsiders.api.resolveMcpAppNodeCommand(h.home);
  assert.equal(resolved2.command, fakeSharedHelper);
  assert.deepEqual({ ...resolved2.env }, { ELECTRON_RUN_AS_NODE: '1' });

  // 3) doctor/verify ok logic respects modules.theme: false & themeColors/editorialCss both false
  const cfgDir = path.join(h.tmp, 'target-theme-off', 'user');
  fs.mkdirSync(cfgDir, { recursive: true });
  const cfgTarget = path.dirname(cfgDir);
  assert.equal(h.api.isThemeStyleExpected(cfgTarget), true, 'missing config expects theme style');
  fs.writeFileSync(path.join(cfgDir, 'config.json'), JSON.stringify({ enabled: true, modules: { theme: false, i18n: true } }));
  assert.equal(h.api.isThemeStyleExpected(cfgTarget), false, 'modules.theme: false does not expect #ag-custom-fonts');
  assert.equal(
    h.api.evaluateLiveInjectionOk({ reachable: true, state: { bodyReady: true, version: '20261202-v7.0.0-eric.1', hasStyle: false } }, false),
    true,
    'doctor/verify should report ok=true when theme is intentionally disabled and runtime is injected'
  );
  assert.equal(
    h.api.evaluateLiveInjectionOk({ reachable: true, state: { bodyReady: true, version: '20261202-v7.0.0-eric.1', hasStyle: false } }, true),
    false,
    'doctor/verify must still require hasStyle when theme is expected'
  );
  fs.writeFileSync(path.join(cfgDir, 'config.json'), JSON.stringify({ enabled: true, modules: { themeColors: false, editorialCss: true } }));
  assert.equal(h.api.isThemeStyleExpected(cfgTarget), true, 'editorialCss=true still expects #ag-custom-fonts');
  fs.writeFileSync(path.join(cfgDir, 'config.json'), JSON.stringify({ enabled: true, modules: { themeColors: false, editorialCss: false } }));
  assert.equal(h.api.isThemeStyleExpected(cfgTarget), false, 'both themeColors & editorialCss false does not expect #ag-custom-fonts');
});


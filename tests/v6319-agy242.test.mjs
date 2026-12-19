import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  ENGINE_VERSION,
  TA_SLUG_LABELS,
  TA_ENUM_ID_INFO,
  taCanonicalizeGemini4ElementName,
  taParseUserPricingEntries,
  taResolveModelPricing,
  taNormalizeModelLabel,
  taFormatOrchestratorModelLabel
} from '../mcp/token-analytics/engine.mjs';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

const installSrc = fs.readFileSync(path.join(repoRoot, 'install.mjs'), 'utf8');
const runtimeSrc = fs.readFileSync(path.join(repoRoot, 'core', 'runtime.js'), 'utf8');
const themeCss = fs.readFileSync(path.join(repoRoot, 'core', 'theme.css'), 'utf8');
const i18nDict = JSON.parse(fs.readFileSync(path.join(repoRoot, 'core', 'i18n.json'), 'utf8'));

let sharedBrowser = null;
test.after(async () => {
  if (sharedBrowser) {
    await sharedBrowser.close().catch(() => {});
    sharedBrowser = null;
  }
});

test('v6319 engine: Gemini Helium mappings, pricing, and 2.42.0 label canonicalization', () => {
  assert.equal(ENGINE_VERSION, '6.3.19-eric.2');
  assert.equal(TA_SLUG_LABELS['gemini-4-neon-control'], 'Gemini 4 Neon (High)');
  assert.equal(TA_SLUG_LABELS['gemini-helium'], 'Gemini Helium');
  assert.equal(TA_SLUG_LABELS['gemini-helium-tiered-high'], 'Gemini Helium (High)');
  assert.equal(TA_ENUM_ID_INFO[1403]?.label, 'Claude Sonnet 5.5 (Low)');
  assert.equal(TA_ENUM_ID_INFO[1427]?.label, 'Gemini 4 Carbon (High)');
  assert.equal(TA_ENUM_ID_INFO[1537]?.label, 'Orchestrator (Neon)');
  assert.equal(TA_ENUM_ID_INFO[1556]?.label, 'Gemini Helium (High)');
  assert.equal(TA_ENUM_ID_INFO[1557]?.label, 'Gemini Helium (Medium)');

  assert.equal(taCanonicalizeGemini4ElementName('Gemini Carbon (High)'), 'Gemini 4 Carbon (High)');
  assert.equal(taCanonicalizeGemini4ElementName('Gemini Neon (Medium)'), 'Gemini 4 Neon (Medium)');
  assert.equal(taCanonicalizeGemini4ElementName('Gemini Hydrogen (Low)'), 'Gemini 4 Hydrogen (Low)');
  assert.equal(taCanonicalizeGemini4ElementName('Gemini Argon (High)'), 'Gemini 4 Argon (High)');
  assert.equal(taCanonicalizeGemini4ElementName('Gemini Helium (High)'), 'Gemini Helium (High)');

  assert.equal(taNormalizeModelLabel({ label: 'Gemini Neon (High)' }), 'Gemini 4 Neon (High)');
  assert.equal(taNormalizeModelLabel({ enumId: 1556 }), 'Gemini Helium (High)');
  assert.equal(taFormatOrchestratorModelLabel('Gemini Neon (High)'), 'Orchestrator (Neon · High)');
  assert.equal(taFormatOrchestratorModelLabel('Gemini Helium (Medium)'), 'Orchestrator (Helium · Medium)');

  assert.deepEqual(taResolveModelPricing('Gemini Helium (High)', 'Gemini'), {
    in: 1.5,
    cache: 0.075,
    out: 7.5,
    approx: false
  });
  assert.deepEqual(taResolveModelPricing('Orchestrator (Helium · Medium)', 'Gemini'), {
    in: 1.5,
    cache: 0.075,
    out: 7.5,
    approx: true
  });

  const customRules = taParseUserPricingEntries({ 'Gemini Neon': { in: 9, cache: 0.9, out: 90 } });
  assert.equal(taResolveModelPricing('Gemini 4 Neon (High)', 'Gemini', customRules).in, 9);
  assert.equal(taResolveModelPricing('Gemini Neon (High)', 'Gemini', customRules).out, 90);
});

test('v6319 i18n: zero collisions, curated 2.42.0 additions, Worktree/sandbox terms, and bare-word exclusions', () => {
  const keys = Object.keys(i18nDict);
  assert.ok(keys.length >= 5322, `expected >= 5322 keys, got ${keys.length}`);
  const norm = (s) => s.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"');
  const seen = new Map();
  for (const k of keys) {
    const nk = norm(k);
    assert.ok(!seen.has(nk), `collision between "${seen.get(nk)}" and "${k}"`);
    seen.set(nk, k);
    assert.equal(/辅助进程|侧栏|[「」]/.test(i18nDict[k]), false, `forbidden substring in "${k}": ${i18nDict[k]}`);
    assert.equal(/[\u2F00-\u2FDF]/.test(i18nDict[k]), false, `Kangxi radical in "${k}": ${i18nDict[k]}`);
  }
  assert.equal(i18nDict['Failed to create worktree:'], '创建 Worktree 失败：');
  assert.equal(i18nDict['Requesting permission to run (unsandboxed)'], '正在请求沙盒外运行权限：');
  assert.equal(i18nDict['Native audio dictation'], '原生音频听写');
  assert.equal(i18nDict['Pair a new device'], '配对新设备');
  assert.equal(i18nDict['Add custom MCP server'], '添加自定义 MCP 服务器');
  assert.equal(i18nDict['Show subtle winter snow and frost through January 1'], '在 1 月 1 日前显示轻柔的冬日飘雪与霜花效果');

  // Re-scan screenshot & server-pushed Helium/NUX entries
  assert.equal(i18nDict['Floating chat input'], '悬浮对话输入框');
  assert.equal(
    i18nDict['Show a floating input bar at the bottom when the side panel is maximized.'],
    '侧面板最大化时，在底部显示悬浮输入栏。'
  );
  assert.equal(i18nDict['The precursor to Helium for speed and efficiency'], 'Helium 之前的高速高效率前代模型');
  assert.equal(i18nDict['Introducing Gemini Helium'], '全新推出 Gemini Helium');
  assert.equal(
    i18nDict['The next evolution of Gemini models for efficient, fast tasks.'],
    '面向高效率、高速任务的新一代 Gemini 模型。'
  );
  assert.equal(
    i18nDict['Neon that may offload routine steps to Helium. Same Neon-level quality, fewer tokens used.'],
    'Neon 模型，可将常规步骤分流到 Helium 执行。保持 Neon 同等质量，消耗更少 Token。'
  );
  assert.equal(
    i18nDict['Carbon that may offload routine steps to Helium. Same Carbon-level quality, fewer tokens used.'],
    'Carbon 模型，可将常规步骤分流到 Helium 执行。保持 Carbon 同等质量，消耗更少 Token。'
  );

  for (const excluded of ['Agents', 'Finder', 'MCP', 'Hook', 'Light', 'Dark', 'System', 'Apply', 'Primary']) {
    assert.equal(excluded in i18nDict, false, `excluded bare word "${excluded}" must not enter core/i18n.json`);
  }
  assert.equal('Terminal sandbox is not supported on Windows' in i18nDict, false);
});

test('v6319 runtime i18n dynamic rules: 2.42.0 quota, context, retry, zoom, voice, worktree, plugin, browser & boundary safety', () => {
  const sliceBetween = (src, s, e) => {
    const i = src.indexOf(s);
    const j = src.indexOf(e, i);
    assert.ok(i >= 0 && j > i, `markers not found: ${s} -> ${e}`);
    return src.slice(i, j);
  };
  const lookupSrc = sliceBetween(
    runtimeSrc,
    '  const DICT = Object.assign(Object.create(null), boot.i18nDict || {});',
    '  let scanBodyFn = null;'
  );
  const helperSrc =
    sliceBetween(runtimeSrc, '    const RE_HAS_CJK =', '    function translateTextNode(node)') +
    '\n' +
    sliceBetween(runtimeSrc, '    function resolveAttrTranslation(atrim, el)', '    const ATTR_TO_ORIG =');
  const { computeTextTranslation } = vm.runInNewContext(
    `
    const boot = { i18nDict: __dict, i18nOverrideKeys: [] };
    const window = {};
    const IS_SWARM_PLUGIN_FRAME = false;
    const origTextMap = new WeakMap();
    const immutableTextExclCache = new WeakMap();
    const immutableContainerExclCache = new WeakMap();
    const EXCLUDE_SELECTOR = '';
    const TEXT_IMMUTABLE_EXCLUDE_SELECTOR = '';
    const MARKDOWN_ATTR_EXCLUDE_SELECTOR = '';
    const CONTAINER_IMMUTABLE_EXCLUDE_SELECTOR = '';
    const FORM_ATTR_EXCLUDE_SELECTOR = '';
    function isFormAttrTarget() { return false; }
    ${lookupSrc}
    ${helperSrc}
    ({ computeTextTranslation });
    `,
    { __dict: i18nDict }
  );

  const cases = [
    ['Your quota for this model resets at 3:00 PM.', '您的当前模型配额将于 3:00 PM 重置。'],
    ['Your quota for Gemini Helium resets at 18:30.', '您的 Gemini Helium 配额将于 18:30 重置。'],
    ['64.5% of the context window used', '上下文窗口已使用 64.5%'],
    ['Model unavailable, retrying in 12s (attempt 2/5)', '模型暂不可用，12 秒后重试（第 2/5 次尝试）'],
    ['Model unavailable, retrying (attempt 3/5)', '模型暂不可用，正在重试（第 3/5 次尝试）'],
    ['Zoom 125%, reset to fit', '缩放 125%，点击重置为适配大小'],
    ['System default (MacBook Pro Microphone)', '系统默认（MacBook Pro Microphone）'],
    ['Voice mode, 01:23', '语音模式，01:23'],
    ['Select Worktree (Cmd+Shift+W)', '选择 Worktree（Cmd+Shift+W）'],
    ['Select Environment (Cmd+E)', '选择 环境（Cmd+E）'],
    ['Save rule to always allow npm test?', '保存规则以始终允许 npm test？'],
    ['Plugins environment: This computer', '插件环境：This computer'],
    ['Plugins environment: dev-box (Offline)', '插件环境：dev-box（离线）'],
    ['Using browser · Thinking (8s)…', '正在使用浏览器 · 思考中（8s）…'],
    ['Gemini Neon · This computer', 'Gemini Neon · 本机'],
    ['Gemini Neon · This computer · Same conversation', 'Gemini Neon · 本机 · 当前对话'],
    ['Resuming environment to load video.mp4', '正在恢复环境以加载 video.mp4'],
    ['Cache: $0.075 / 1M tokens', '缓存：$0.075 / 100 万 Token'],
    ['Plugin installed: Google Drive', '已安装插件：Google Drive'],
    ['Signed in: GitHub', '已登录：GitHub'],
    ['Adding plugins from Starter Pack', '正在从 Starter Pack 添加插件'],
    ['Allow the Google Drive to read files?', '允许 Google Drive 插件 获取“读取文件”权限吗？'],
    ['Allow the Google Drive plugin to read files?', '允许 Google Drive 插件 获取“读取文件”权限吗？'],
    // Existing quota-reset-switch must still win over simpler named-model rule
    [
      'Your quota for Gemini Neon will reset on 2026-12-20. Switch to another available model to continue.',
      '您的 Gemini Neon 配额将于 2026-12-20 重置，请切换到其他可用模型继续。'
    ]
  ];
  for (const [input, expected] of cases) {
    assert.equal(computeTextTranslation(input, null), expected, `mismatch for "${input}"`);
  }

  // Boundary checks: must NOT match arbitrary prose or code snippets
  const unchanged = [
    'const zoom = 100;',
    'Cache: miss on key foo',
    'Select Worktree is disabled for this session because the directory is dirty',
    'Your quota for something is fine, no reset mentioned here.'
  ];
  for (const s of unchanged) {
    assert.equal(computeTextTranslation(s, null), null, `must not translate "${s}"`);
  }
});

test('v6319 install.mjs: appVersion ignores cli-* env, themeDelivery 4-state diagnostic, and sandbox skips global SKILL.md', () => {
  assert.ok(
    installSrc.includes('/^cli-/i.test(rawEnvLsVer) ? null'),
    'detectEnvironment must ignore cli-* ANTIGRAVITY_LS_VERSION'
  );

  // Extract buildThemeDeliveryDiagnostic & test all 4 states
  const fnMatch = installSrc.match(/function buildThemeDeliveryDiagnostic[\s\S]*?\n\}/);
  assert.ok(fnMatch, 'buildThemeDeliveryDiagnostic must exist');
  const buildThemeDeliveryDiagnostic = vm.runInNewContext(`(${fnMatch[0]})`);

  assert.equal(buildThemeDeliveryDiagnostic({ ready: false }, null, true).status, 'not_installed');
  assert.equal(buildThemeDeliveryDiagnostic({ ready: true }, { reachable: false }, true).status, 'staged_window_offline');
  assert.equal(
    buildThemeDeliveryDiagnostic({ ready: true }, { reachable: true, state: { officialPluginThemeActive: true } }, true).status,
    'official_plugin_active'
  );
  assert.equal(
    buildThemeDeliveryDiagnostic({ ready: true }, { reachable: true, state: { hostPluginThemeCachePresent: false } }, true).activeChannel,
    'cdp-parchment'
  );
  assert.equal(
    buildThemeDeliveryDiagnostic({ ready: true }, { reachable: true, state: { hostPluginThemeCachePresent: false } }, false).activeChannel,
    'native-passthrough'
  );

  // Real CLI doctor run with ANTIGRAVITY_LS_VERSION=cli-1.6.0 on darwin
  const tmpTarget = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-v6319-sandbox-'));
  try {
    const out = execFileSync(process.execPath, [path.join(repoRoot, 'install.mjs'), 'doctor', '--target-dir', tmpTarget], {
      encoding: 'utf8',
      env: { ...process.env, ANTIGRAVITY_LS_VERSION: 'cli-1.6.0' }
    });
    const report = JSON.parse(out);
    if (process.platform === 'darwin' && fs.existsSync('/Applications/Antigravity.app/Contents/Info.plist')) {
      assert.notEqual(report.antigravity.appVersion, '1.6.0', 'must not report cli-1.6.0 as desktop appVersion');
    }
    assert.ok(report.hosting?.sidecarPlugin?.themeDelivery?.status, 'doctor must emit themeDelivery.status');

    // Sandbox install must NOT write to global SKILL.md
    const fakeHome = path.join(tmpTarget, 'home');
    const globalSkill = path.join(fakeHome, '.gemini', 'config', 'skills', 'antigravity-parchment-theme', 'SKILL.md');
    fs.mkdirSync(path.dirname(globalSkill), { recursive: true });
    fs.writeFileSync(globalSkill, 'SENTINEL-UNTOUCHED\n', 'utf8');
    execFileSync(process.execPath, [path.join(repoRoot, 'install.mjs'), 'install', '--target-dir', path.join(tmpTarget, 'dst')], {
      encoding: 'utf8',
      env: { ...process.env, HOME: fakeHome }
    });
    assert.equal(fs.readFileSync(globalSkill, 'utf8'), 'SENTINEL-UNTOUCHED\n');
  } finally {
    fs.rmSync(tmpTarget, { recursive: true, force: true });
  }
});

test('v6319 runtime real Chrome DOM: 2.42.0 settings guard, Voice/H2 scoping, excludeI18n, holiday snow, nativeStorage yield, and ctx.injectStyle', async (t) => {
  const { chromium } = require('playwright');
  const macChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  sharedBrowser ||= await chromium.launch({
    headless: true,
    executablePath:
      process.env.CHROMIUM_PATH ||
      (fs.existsSync(macChrome) ? macChrome : fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
  });
  const page = await sharedBrowser.newPage({ viewport: { width: 1200, height: 800 } });
  t.after(() => page.close());

  await page.route('**/*', (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><html><head></head><body data-agy-theme="default">
        <div role="dialog" class="settings-modal-container">
          <div data-testid="settings-sidebar">
            <div>
              <h2>Preferences</h2>
              <div class="flex flex-col">
                <div class="group"><button data-testid="settings-nav-item-Voice"><span>Voice</span></button></div>
                <div class="group"><button data-testid="settings-nav-item-Appearance"><span>Appearance</span></button></div>
              </div>
            </div>
            <div>
              <h2>Agent</h2>
              <div class="flex flex-col">
                <div class="group"><button data-testid="settings-nav-item-Permissions"><span>Permissions</span></button></div>
              </div>
            </div>
            <div>
              <h2>System</h2>
              <div class="flex flex-col">
                <div class="group"><button data-testid="settings-nav-item-General"><span>General</span></button></div>
              </div>
            </div>
            <div>
              <h2>Workspaces</h2>
              <div class="flex flex-col">
                <div class="group"><button data-testid="settings-nav-item-Browser"><span>Browser</span></button></div>
                <div class="group"><button data-testid="settings-nav-item-Voice"><span>Voice</span></button></div>
                <div class="group"><button data-testid="settings-nav-item-Models"><span>Models</span></button></div>
              </div>
            </div>
          </div>
          <h1>Voice</h1>
          <div data-testid="voice-picker-name">Voice</div>
          <div data-testid="rc-pairing-code">1234567890</div>
          <div data-testid="custom-mcp-server-name">General</div>
          <div data-testid="permission-upload-file-path">Appearance</div>
          <div data-testid="bottom-terminal-panel-title">Browser</div>
        </div>
        <div data-testid="holiday-snow-overlay"><canvas id="snow-canvas"></canvas></div>
      </body></html>`
    })
  );

  await page.addInitScript(() => {
    window.__APP_CONFIG__ = { productName: 'antigravity' };
    const listeners = new Set();
    const store = {
      'jetski.contrast': '1'
    };
    window.__testNativeStore = store;
    window.__emitNativeStore = (changes) => {
      Object.assign(store, changes);
      for (const fn of listeners) fn(changes);
    };
    window.nativeStorage = {
      getItems: async () => ({ ...store }),
      onChanged: (fn) => {
        listeners.add(fn);
        return () => listeners.delete(fn);
      }
    };
  });

  await page.goto('http://fixture.invalid/');

  const bootPayload = {
    version: '20261219-v6.3.19-eric.2',
    platform: 'darwin',
    enabled: true,
    preset: 'high-contrast',
    installedLocale: 'zh-CN',
    cssText: themeCss,
    i18nDict,
    modules: { theme: true, themeColors: true, editorialCss: true, i18n: true, metrics: false, deadlockHealer: false, zoomShortcuts: false }
  };

  await page.evaluate(runtimeSrc.replace('__AG_BOOT_PAYLOAD__', () => JSON.stringify(bootPayload)));
  await page.waitForTimeout(150);

  const domCheck = await page.evaluate(() => {
    const h2s = Array.from(document.querySelectorAll('[data-testid="settings-sidebar"] h2')).map((el) => el.textContent.trim());
    const builtinVoice = document.querySelector('[data-testid="settings-sidebar"] > div:nth-child(1) [data-testid="settings-nav-item-Voice"]').textContent.trim();
    const wsButtons = Array.from(document.querySelectorAll('[data-testid="settings-sidebar"] > div:nth-child(4) button')).map((el) => el.textContent.trim());
    const h1Voice = document.querySelector('h1').textContent.trim();
    const protectedTexts = [
      'voice-picker-name',
      'rc-pairing-code',
      'custom-mcp-server-name',
      'permission-upload-file-path',
      'bottom-terminal-panel-title'
    ].map((tid) => document.querySelector(`[data-testid="${tid}"]`).textContent.trim());
    return { h2s, builtinVoice, wsButtons, h1Voice, protectedTexts };
  });

  assert.deepEqual(domCheck.h2s, ['偏好设置', 'Agent', '系统', '工作区']);
  assert.equal(domCheck.builtinVoice, '语音设置');
  assert.equal(domCheck.h1Voice, '语音设置');
  assert.deepEqual(domCheck.wsButtons, ['Browser', 'Voice', 'Models'], 'user workspace names matching built-ins must stay untranslated');
  assert.deepEqual(domCheck.protectedTexts, ['Voice', '1234567890', 'General', 'Appearance', 'Browser']);

  // Verify holiday snow overlay is whitelisted from PDF dynamic root checks
  assert.ok(runtimeSrc.includes('holiday-snow-overlay'));

  // Test nativeStorage contrast sync + official Plugin Theme yield + restore
  await page.evaluate(() => {
    window.__emitNativeStore({
      'jetski.contrast': '2',
      'jetski.pluginThemePresetCache.v1': JSON.stringify({
        light: { id: 'parchment-light', pluginId: 'antigravity-parchment-theme', name: 'Anthropic Parchment' }
      })
    });
  });
  await page.waitForTimeout(80);
  const yielded = await page.evaluate(() => ({
    contrast: document.documentElement.getAttribute('data-ag-contrast'),
    cachePresent: window.__ag_host_plugin_theme_cache_present,
    active: window.__ag_official_plugin_theme_active,
    colorsYielded: window.__ag_theme_colors_yielded,
    customFontsText: document.getElementById('ag-custom-fonts')?.textContent || '',
    darkDisabled: document.getElementById('ag-custom-fonts-dark')?.disabled
  }));
  assert.equal(yielded.contrast, 'strong');
  assert.equal(yielded.cachePresent, true);
  assert.equal(yielded.active, true);
  assert.equal(yielded.colorsYielded, true);
  assert.equal(yielded.customFontsText.includes('__AG_THEME_COLORS_LIGHT_START__'), false, 'light color tokens must yield');
  assert.equal(yielded.darkDisabled, true);

  // Restore from official theme cache
  await page.evaluate(() => {
    window.__emitNativeStore({
      'jetski.contrast': '1',
      'jetski.pluginThemePresetCache.v1': null
    });
  });
  await page.waitForTimeout(80);
  const restored = await page.evaluate(() => ({
    contrast: document.documentElement.getAttribute('data-ag-contrast'),
    active: window.__ag_official_plugin_theme_active,
    colorsYielded: window.__ag_theme_colors_yielded,
    customFontsHasLightColors: (document.getElementById('ag-custom-fonts')?.textContent || '').includes('__AG_THEME_COLORS_LIGHT_START__')
  }));
  assert.equal(restored.contrast, null);
  assert.equal(restored.active, false);
  assert.equal(restored.colorsYielded, false);
  assert.equal(restored.customFontsHasLightColors, true);

  // Test ctx.injectStyle persistence under modules.theme: false & teardown
  await page.evaluate(
    runtimeSrc.replace('__AG_BOOT_PAYLOAD__', () =>
      JSON.stringify({
        ...bootPayload,
        modules: { ...bootPayload.modules, theme: false, themeColors: false, editorialCss: false }
      })
    )
  );
  await page.waitForTimeout(80);
  const pluginStyleState = await page.evaluate(() => {
    const keepEl = window.__AG_PATCH_CTX__.injectStyle('demo-keep', '.demo-keep { color: red; }', { persistInNative: true });
    const dropEl = window.__AG_PATCH_CTX__.injectStyle('demo-drop', '.demo-drop { color: blue; }', { persistInNative: false });
    return {
      keepDisabled: keepEl.disabled,
      dropDisabled: dropEl.disabled,
      keepId: keepEl.id
    };
  });
  assert.equal(pluginStyleState.keepId, 'ag-plugin-style-demo-keep');
  assert.equal(pluginStyleState.keepDisabled, false, 'persistInNative: true must stay enabled when theme is false');
  assert.equal(pluginStyleState.dropDisabled, true, 'persistInNative: false must disable when theme is false');

  // Full !ENABLED teardown cleans attributes & plugin styles
  await page.evaluate(
    runtimeSrc.replace('__AG_BOOT_PAYLOAD__', () => JSON.stringify({ ...bootPayload, enabled: false }))
  );
  await page.waitForTimeout(50);
  const afterDisable = await page.evaluate(() => ({
    contrast: document.documentElement.getAttribute('data-ag-contrast'),
    pluginStyles: document.querySelectorAll('style[data-ag-plugin-style]').length,
    yielded: window.__ag_theme_colors_yielded
  }));
  assert.equal(afterDisable.contrast, null);
  assert.equal(afterDisable.pluginStyles, 0);
  assert.equal(afterDisable.yielded, false);
});

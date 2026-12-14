import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const cssSrc = fs.readFileSync(path.join(ROOT, 'core/theme.css'), 'utf8');
const runtimeSrc = fs.readFileSync(path.join(ROOT, 'core/runtime.js'), 'utf8');
const daemonSrc = fs.readFileSync(path.join(ROOT, 'core/daemon.mjs'), 'utf8');
const installSrc = fs.readFileSync(path.join(ROOT, 'install.mjs'), 'utf8');
const i18nRaw = fs.readFileSync(path.join(ROOT, 'core/i18n.json'), 'utf8');
const i18nDict = JSON.parse(i18nRaw);

function sliceBetween(src, startMarker, endMarker) {
  const s = src.indexOf(startMarker);
  assert.ok(s >= 0, `missing start marker: ${startMarker}`);
  const e = src.indexOf(endMarker, s);
  assert.ok(e > s, `missing end marker: ${endMarker}`);
  return src.slice(s, e);
}

function buildI18nHarness({ isSwarm = false, overrideDict = {} } = {}) {
  const dictWithOverrides = Object.assign({}, i18nDict, overrideDict);
  const overrideKeys = Object.keys(overrideDict);
  const lookupSrc = sliceBetween(
    runtimeSrc,
    '  const DICT = Object.assign(Object.create(null), boot.i18nDict || {});',
    '  let scanBodyFn = null;'
  );
  const helperSrc =
    sliceBetween(runtimeSrc, '    const RE_HAS_CJK =', '    function translateTextNode(node)') +
    '\n' +
    sliceBetween(runtimeSrc, '    function resolveAttrTranslation(atrim, el)', '    const ATTR_TO_ORIG =');
  const script = `
    const boot = { i18nDict: __dict, i18nOverrideKeys: __overrideKeys };
    const window = {};
    const IS_SWARM_PLUGIN_FRAME = ${isSwarm};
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
    ({ computeTextTranslation, resolveAttrTranslation, dictLookup, hasUserOverrideKey, lookupUserOverride });
  `;
  return vm.runInNewContext(script, { __dict: dictWithOverrides, __overrideKeys: overrideKeys });
}

function mockEl(matchingSelectors = [], tagName = 'SPAN', attrs = {}, extra = {}) {
  const set = new Set(matchingSelectors);
  return {
    nodeType: 1,
    tagName,
    firstChild: extra.firstChild || null,
    textContent: extra.textContent || '',
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
    hasAttribute: (k) => k in attrs,
    closest: (sel) => {
      for (const s of set) {
        if (sel.includes(s)) {
          return {
            tagName,
            firstChild: extra.firstChild || null,
            textContent: extra.textContent || '',
            getAttribute: (k) => attrs[k] || null,
            hasAttribute: (k) => k in attrs
          };
        }
      }
      return null;
    }
  };
}

let sharedBrowser;
after(async () => {
  if (sharedBrowser) await sharedBrowser.close();
});

test('v240 CSS invariants: zero :has()/:nth-*/:empty, Bloom-safe :is() splits, no .pdf-sdk-root font override, .agy-scroll-top flat, themeColors markers paired, zero #FFFFFF', () => {
  const uncommented = cssSrc.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/:has\(/i.test(uncommented), 'theme.css must keep zero :has() selectors');
  assert.ok(!/#FFFFFF\b/i.test(uncommented), 'theme.css must keep zero pure #FFFFFF');

  const widgetsIdx = cssSrc.indexOf('/* __AG_WIDGETS_CSS_START__ */');
  assert.ok(widgetsIdx > 0);
  const themeOnlyCss = cssSrc.slice(0, widgetsIdx).replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/:nth-(?:child|last-child|of-type|last-of-type)\(/i.test(themeOnlyCss), 'THEME_ONLY_CSS must keep zero :nth-*() pseudo-classes');
  assert.ok(!/:empty\b/i.test(themeOnlyCss), 'THEME_ONLY_CSS must keep zero :empty pseudo-classes');

  assert.doesNotMatch(
    themeOnlyCss,
    /\.font-sans\s*,\s*\.pdf-sdk-root/,
    '.pdf-sdk-root must not receive font-variable overrides'
  );
  assert.match(
    uncommented,
    /\.pdf-sdk-root,\s*\.pdf-viewer,\s*\.pdfViewer\s*\{\s*text-shadow:\s*none\s*!important;\s*\}/,
    'PDF viewer root must strip text-shadow without overriding typography'
  );
  assert.match(
    uncommented,
    /\.agy-scroll-top,[\s\S]*?box-shadow:\s*none\s*!important;\s*border:\s*1px solid var\(--border,\s*#CCCBC8\)\s*!important;/,
    '2.40.0 .agy-scroll-top must share flat zero-shadow styling'
  );

  // Split cross-type :is() Bloom-filter killers
  assert.doesNotMatch(
    themeOnlyCss,
    /:is\([^)]*(?:#antigravity|\\\[id=|id=)[^)]*\.surface-composer/,
    'cross-type :is() mixing #id/[id=] with .surface-composer must be split'
  );

  // Paired themeColors light & dark markers + --foreground fallbacks
  for (const m of [
    '/* __AG_THEME_COLORS_LIGHT_START__ */',
    '/* __AG_THEME_COLORS_LIGHT_END__ */',
    '/* __AG_THEME_COLORS_DARK_START__ */',
    '/* __AG_THEME_COLORS_DARK_END__ */'
  ]) {
    assert.ok(cssSrc.includes(m), `missing CSS marker: ${m}`);
  }
  const lStart = cssSrc.indexOf('/* __AG_THEME_COLORS_LIGHT_START__ */');
  const lEnd = cssSrc.indexOf('/* __AG_THEME_COLORS_LIGHT_END__ */');
  const perfStart = cssSrc.indexOf('/* __AG_PERF_SHIELD_CSS_START__ */');
  const dStart = cssSrc.indexOf('/* __AG_THEME_COLORS_DARK_START__ */');
  const dEnd = cssSrc.indexOf('/* __AG_THEME_COLORS_DARK_END__ */');
  const wStart = cssSrc.indexOf('/* __AG_WIDGETS_CSS_START__ */');
  assert.ok(lStart > 0 && lEnd > lStart && lEnd < perfStart, 'light themeColors markers must wrap PART II before perfShield');
  assert.ok(dStart > perfStart && dEnd > dStart && dEnd < wStart, 'dark themeColors markers must wrap PART III before widgets');
  assert.match(cssSrc, /var\(--ag-dialog-title-fg,\s*var\(--foreground,\s*#141413\)\)/);
  assert.match(cssSrc, /var\(--ag-dialog-item-fg,\s*var\(--foreground,\s*#141413\)\)/);
});

test('v240 O(1) PDF subtree isolation: static/dynamic WeakMap split, pdfSentinelObs, zero clientWidth/clientHeight forced layout, flushTranslations pre-filter', () => {
  const pdfSection = sliceBetween(
    runtimeSrc,
    '// 0.9 统一 O(1) 分层缓存 PDF 预览子树识别',
    '// 1. 六段式生命周期冷热分片样式注入'
  );
  assert.match(pdfSection, /pdfSentinelObs/);
  assert.match(pdfSection, /staticPdfCache/);
  assert.match(pdfSection, /staticCheckedSet/);
  assert.match(pdfSection, /dynamicPdfCache/);
  const pdfCodeOnly = pdfSection.replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(pdfCodeOnly, /clientWidth|clientHeight/, 'refreshDynamicPdfRoots must avoid forced layout reads');

  // Verify runtime.js wires isPdfSubtree into i18n, appearance, metrics, and slash composer
  assert.match(runtimeSrc, /FAST_EXCL_TAGS[\s\S]*?'CANVAS'/);
  assert.match(runtimeSrc, /if \(isPdfSubtree\(node\)\) return NodeFilter\.FILTER_REJECT;/);
  assert.match(runtimeSrc, /Filter disconnected & PDF preview nodes BEFORE > 1500 full-body scan fallback/);
  assert.match(runtimeSrc, /if \(ae && isPdfSubtree\(ae\)\)/);

  // Functional DOM test in VM for isPdfSubtree
  const ctx = vm.createContext({
    IS_SWARM_PLUGIN_FRAME: false,
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    window: { __ag_cleanup_fns: [] },
    document: {
      documentElement: {},
      body: {},
      getElementsByTagName: () => [],
      querySelectorAll: () => []
    },
    performance: { now: () => 100 }
  });
  vm.runInContext(pdfSection, ctx);
  const pdfRoot = { nodeType: 1, tagName: 'DIV', isConnected: true, parentElement: null, closest: (s) => (s.includes('.pdf-sdk-root') ? pdfRoot : null) };
  const textSpan = { nodeType: 1, tagName: 'SPAN', isConnected: true, parentElement: pdfRoot, closest: () => pdfRoot };
  const textNode = { nodeType: 3, parentElement: textSpan };
  const chatDiv = { nodeType: 1, tagName: 'DIV', isConnected: true, parentElement: null, closest: () => null, matches: () => false };
  const canvasEl = { nodeType: 1, tagName: 'CANVAS', isConnected: true, parentElement: null };

  assert.equal(ctx.isPdfSubtree(canvasEl), true);
  assert.equal(ctx.isPdfSubtree(textSpan), true);
  assert.equal(ctx.isPdfSubtree(textNode), true);
  assert.equal(ctx.isPdfSubtree(chatDiv), false);
});

test('v240 modules.themeColors & modules.editorialCss split matrix in daemon.mjs, runtime.js, and install.mjs', () => {
  // Check daemon stripThemeCssIfDisabled matrix
  const stripFn = sliceBetween(
    daemonSrc,
    'const RE_STRIP_THEME_COLORS_LIGHT =',
    'let cssPreOpt = stripThemeCssIfDisabled(baseCss);'
  );
  const runStrip = (theme, themeColors, editorialCss) => {
    const c = vm.createContext({
      modules: { theme, themeColors, editorialCss },
      baseCss: cssSrc
    });
    vm.runInContext(
      `const themeColorsEnabled = modules.theme !== false && modules.themeColors !== false;
       const editorialCssEnabled = modules.theme !== false && modules.editorialCss !== false;
       ${stripFn}
       globalThis.out = stripThemeCssIfDisabled(baseCss);`,
      c
    );
    return c.out;
  };

  const full = runStrip(true, true, true);
  assert.ok(full.includes('/* __AG_THEME_RULES_START__ */') && full.includes('/* __AG_THEME_COLORS_LIGHT_START__ */') && full.includes('/* __AG_THEME_COLORS_DARK_START__ */'));

  const editorialOnly = runStrip(true, false, true);
  assert.ok(editorialOnly.includes('/* __AG_THEME_RULES_START__ */'), 'editorialOnly keeps PART 0-I');
  assert.ok(!editorialOnly.includes('--ag-composer-tray-bg: #F0EEE6'), 'editorialOnly strips PART II light colors');
  assert.ok(!editorialOnly.includes('--background: #141413'), 'editorialOnly strips PART III dark colors');
  assert.ok(editorialOnly.includes('/* __AG_WIDGETS_CSS_START__ */'));

  const colorsOnly = runStrip(true, true, false);
  assert.ok(!colorsOnly.includes('@font-face'), 'colorsOnly skips PART 0 font faces');
  assert.ok(colorsOnly.includes('/* __AG_THEME_COLORS_LIGHT_START__ */') && colorsOnly.includes('/* __AG_THEME_COLORS_DARK_START__ */'));

  const bothOff = runStrip(true, false, false);
  assert.ok(!bothOff.includes('/* __AG_THEME_RULES_START__ */') && bothOff.startsWith('/* __AG_WIDGETS_CSS_START__ */'));

  const masterOff = runStrip(false, true, true);
  assert.equal(masterOff, bothOff);

  // Check isZeroCdpIdleGateActive respects themeColors + editorialCss
  const gateFn = sliceBetween(daemonSrc, 'function isZeroCdpIdleGateActive(', '\n\nasync function maybeAutoRelaunchColdStartWithoutCdpAsync');
  const gateCtx = vm.createContext({ FORCE_CLEANUP: false, activeConfig: {} });
  vm.runInContext(gateFn, gateCtx);
  assert.equal(
    gateCtx.isZeroCdpIdleGateActive({
      enabled: true,
      hasCustomAssets: false,
      modules: { theme: true, themeColors: false, editorialCss: false, i18n: false, metrics: false, contextMenu: false, tokenAnalytics: false, externalCliStatus: false }
    }),
    true
  );
  assert.equal(
    gateCtx.isZeroCdpIdleGateActive({
      enabled: true,
      hasCustomAssets: false,
      modules: { theme: true, themeColors: false, editorialCss: true, i18n: false, metrics: false, contextMenu: false, tokenAnalytics: false, externalCliStatus: false }
    }),
    false
  );

  // Check install.mjs isThemeStyleExpected & evaluateLiveInjectionOk
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-v240-theme-exp-'));
  try {
    fs.mkdirSync(path.join(tmpDir, 'user'), { recursive: true });
    const helperCode = sliceBetween(installSrc, 'function isThemeStyleExpected(', 'function buildDoctorI18nSection(');
    const instCtx = vm.createContext({ fs, path });
    vm.runInContext(helperCode, instCtx);

    assert.equal(instCtx.isThemeStyleExpected(tmpDir), true);
    fs.writeFileSync(path.join(tmpDir, 'user/config.json'), JSON.stringify({ enabled: true, modules: { themeColors: false, editorialCss: false } }));
    assert.equal(instCtx.isThemeStyleExpected(tmpDir), false);
    fs.writeFileSync(path.join(tmpDir, 'user/config.json'), JSON.stringify({ enabled: true, modules: { themeColors: false, editorialCss: true } }));
    assert.equal(instCtx.isThemeStyleExpected(tmpDir), true);

    assert.equal(instCtx.evaluateLiveInjectionOk({ reachable: true, state: { bodyReady: true, version: 'v1', hasStyle: false } }, false), true);
    assert.equal(instCtx.evaluateLiveInjectionOk({ reachable: true, state: { bodyReady: true, version: 'v1', hasStyle: false } }, true), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('v240 daemon resolveUpgradeNodeExecPath resolves same-formula Homebrew symlinks, rejects cross-formula hijack, and handles deleted execPaths', () => {
  const nodeFnSrc = sliceBetween(daemonSrc, 'function isRunnableNodeBinary(', '\nfunction triggerInPlaceHotUpgradeAsync(');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-v240-node-'));
  try {
    const brewRoot = path.join(tmp, 'homebrew');
    const cellarNode = path.join(brewRoot, 'Cellar/node/24.0.0/bin/node');
    const cellarOldDeleted = path.join(brewRoot, 'Cellar/node/23.9.0/bin/node');
    const stableBinNode = path.join(brewRoot, 'bin/node');
    const hijackedCellarNode20 = path.join(brewRoot, 'Cellar/node@20/20.11.0/bin/node');
    const kegOptNode22 = path.join(brewRoot, 'opt/node@22/bin/node');
    const cellarNode22 = path.join(brewRoot, 'Cellar/node@22/22.14.0/bin/node');
    const fnmDefault = path.join(tmp, '.fnm/aliases/default/bin/node');
    const fnmOldExec = path.join(tmp, '.fnm/node-versions/v22.0.0/installation/bin/node');
    const nvmV22 = path.join(tmp, '.nvm/versions/node/v22.15.0/bin/node');
    const nvmV24 = path.join(tmp, '.nvm/versions/node/v24.1.0/bin/node');
    const nvmOldDeleted = path.join(tmp, '.nvm/versions/node/v20.0.0/bin/node');

    for (const f of [cellarNode, hijackedCellarNode20, cellarNode22, fnmDefault, nvmV22, nvmV24]) {
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, '#!/bin/sh\n', { mode: 0o755 });
    }
    fs.mkdirSync(path.dirname(stableBinNode), { recursive: true });
    fs.symlinkSync(cellarNode, stableBinNode);
    fs.mkdirSync(path.dirname(kegOptNode22), { recursive: true });
    fs.symlinkSync(cellarNode22, kegOptNode22);

    const c = vm.createContext({ fs, os, path, process: { execPath: cellarNode, platform: 'darwin' } });
    vm.runInContext(nodeFnSrc, c);

    // 1. Homebrew Cellar -> stable symlink inside same formula
    assert.equal(c.resolveUpgradeNodeExecPath({ execPath: cellarOldDeleted, env: {} }), stableBinNode);
    // 2. Keg-only node@22 prefers opt/node@22/bin/node
    assert.equal(c.resolveUpgradeNodeExecPath({ execPath: cellarNode22, env: {} }), kegOptNode22);
    // 3. Cross-formula hijack rejected (brew/bin/node pointing to node@20 while running Cellar/node)
    fs.unlinkSync(stableBinNode);
    fs.symlinkSync(hijackedCellarNode20, stableBinNode);
    const hijackedFs = {
      statSync: (p, opts) => (String(p).startsWith(tmp) ? fs.statSync(p, opts) : null),
      accessSync: (p, m) => fs.accessSync(p, m),
      realpathSync: (p) => fs.realpathSync(p),
      readdirSync: (p) => fs.readdirSync(p)
    };
    assert.equal(
      c.resolveUpgradeNodeExecPath({ execPath: cellarOldDeleted, env: { PATH: '/nonexistent' }, home: tmp, fsApi: hijackedFs }),
      cellarOldDeleted
    );
    // 4. fnm & nvm deleted version fallback
    assert.equal(c.resolveUpgradeNodeExecPath({ execPath: fnmOldExec, env: {}, home: tmp }), fnmDefault);
    assert.equal(c.resolveUpgradeNodeExecPath({ execPath: nvmOldDeleted, env: {}, home: tmp }), nvmV24);
    // 5. ANTIGRAVITY_NODE_PATH override
    assert.equal(c.resolveUpgradeNodeExecPath({ execPath: cellarOldDeleted, env: { ANTIGRAVITY_NODE_PATH: nvmV22 } }), nvmV22);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('v240 onContextMenu yields Shift+Right-Click and PASS_THROUGH_SEL without preventDefault or stopImmediatePropagation', () => {
  const onCtxSrc = sliceBetween(runtimeSrc, 'function onContextMenu(e)', 'function onPointerDown(e)');
  const passSelSrc = sliceBetween(runtimeSrc, 'const PASS_THROUGH_SEL =', 'const EDITABLE_SEL =');

  const runDispatch = ({ shiftKey = false, passSel = null, menuOpen = false } = {}) => {
    let closed = 0;
    let prevented = false;
    let stopped = false;
    let opened = 0;
    const target = {
      closest: (sel) => {
        if (passSel && sel.includes(passSel)) return {};
        return null;
      }
    };
    const c = vm.createContext({
      Element: function Element() {},
      MENU_ID: 'ag-custom-context-menu',
      SUBMENU_ID: 'ag-custom-context-submenu',
      EDITABLE_SEL: '[data-lexical-editor="true"]',
      COMPOSER_SEL: '#antigravity\\.agentSidePanelInputBox',
      CHAT_ZONE_SEL: '[data-testid="conversation-view"]',
      menuEl: menuOpen ? {} : null,
      closeMenu: () => {
        closed += 1;
      },
      openMenu: () => {
        opened += 1;
      },
      contextStrings: () => ({}),
      resolveFileTarget: () => null,
      captureEditableSnapshot: () => ({ selectedText: '' }),
      window: {},
      document: { getSelection: () => null },
      isPdfSubtree: () => false
    });
    c.Element.prototype = Object.getPrototypeOf(target);
    Object.setPrototypeOf(target, c.Element.prototype);
    vm.runInContext(`${passSelSrc}\n${onCtxSrc}`, c);
    c.onContextMenu({
      shiftKey,
      target,
      clientX: 10,
      clientY: 10,
      preventDefault: () => {
        prevented = true;
      },
      stopImmediatePropagation: () => {
        stopped = true;
      }
    });
    return { closed, prevented, stopped, opened };
  };

  for (const sel of ['[data-testid="conversation-list-sidebar"]', '[data-testid="conversation-row-sidebar"]', '.monaco-editor', '.xterm', '.agy-titlebar']) {
    for (const shiftKey of [false, true]) {
      for (const menuOpen of [false, true]) {
        const res = runDispatch({ shiftKey, passSel: sel, menuOpen });
        assert.equal(res.prevented, false);
        assert.equal(res.stopped, false);
        assert.equal(res.opened, 0);
        assert.equal(res.closed, menuOpen ? 1 : 0);
      }
    }
  }
  const shiftPlain = runDispatch({ shiftKey: true, passSel: null, menuOpen: true });
  assert.deepEqual(shiftPlain, { closed: 1, prevented: false, stopped: false, opened: 0 });
});

test('v240 Issue #89/#94 i18n: zero collisions, 2.40.0 entries, 3-segment inline permission buttons, CONTROL_SCOPED_SHORT_WORDS & provisioning-status exclusion', () => {
  const rawKeys = [...i18nRaw.matchAll(/^  ("(?:[^"\\]|\\.)*"):/gm)].map((m) => JSON.parse(m[1]));
  assert.ok(rawKeys.length >= 4400, `expected >= 4400 curated keys, got ${rawKeys.length}`);
  assert.equal(new Set(rawKeys).size, rawKeys.length);
  assert.equal(new Set(rawKeys.map((k) => k.toLowerCase().replace(/[\u2018\u2019]/g, "'"))).size, rawKeys.length);
  assert.equal(Object.values(i18nDict).some((v) => /辅助进程|侧栏|[「」]/.test(v)), false, 'must keep fork terms (Sidecar/侧面板) and curved quotes');
  assert.ok(runtimeSrc.includes('[data-testid="sidebar-agent-row-provisioning-status"]'));

  const { computeTextTranslation: tr, resolveAttrTranslation: trAttr, dictLookup } = buildI18nHarness();
  const plainEl = mockEl([]);

  // 2.40.0 static keys & case fallback lookup
  assert.equal(i18nDict['Side Question Conversation Log'], '支线提问对话记录');
  assert.equal(i18nDict['Collapse Plugins'], '收起插件');
  assert.equal(i18nDict['Expand Plugins'], '展开插件');
  assert.equal(i18nDict['Mute Tab'], '静音标签页');
  assert.equal(i18nDict['Unmute Tab'], '取消静音标签页');
  assert.equal(dictLookup('Scroll to top'), '回到顶部');

  // 3-segment inline-permission-scope-* lossless translation
  const mkScopeBtn = (leadRaw, strongText, tailRaw) => {
    const leadNode = { nodeType: 3, nodeValue: leadRaw, nextSibling: null };
    const btnEl = mockEl(['[data-testid^="inline-permission-scope-"]'], 'BUTTON', {}, {
      firstChild: leadNode,
      textContent: `${leadRaw}${strongText}${tailRaw}`
    });
    return btnEl;
  };
  const btn1 = mkScopeBtn('Yes, save rule for \'', 'git *', "' globally");
  assert.equal(tr('Yes, save rule for \'', btn1, btn1.firstChild), "是，保存 '");
  assert.equal(tr("' globally", btn1, {}), "' 的全局允许规则");

  const btn2 = mkScopeBtn('Yes, allow downloads from', 'github.com', 'in this conversation');
  assert.equal(tr('Yes, allow downloads from', btn2, btn2.firstChild), '是，允许从 ');
  assert.equal(tr('in this conversation', btn2, {}), ' 下载（当前对话）');

  const btn3 = mkScopeBtn("Yes, and always allow '", 'git status', "' in this conversation");
  assert.equal(tr("Yes, and always allow '", btn3, btn3.firstChild), "是，并始终允许 '");
  assert.equal(tr("' in this conversation", btn3, {}), "'（当前对话）");

  // Dynamic permission & status lines
  const permDialogEl = mockEl(['[data-testid="inline-permission-card"]']);
  assert.equal(tr('Trust folders in MyApp?', permDialogEl), '信任 MyApp 中的文件夹吗？');
  assert.equal(tr('Always open custom links without asking', permDialogEl), '始终直接打开 custom 链接（不再询问）');
  assert.equal(tr('Permission: read_file', plainEl), '权限请求：读取文件');
  assert.equal(tr('Managed by the github plugin.', plainEl), '由 github 插件托管。');
  assert.equal(tr('Waiting for approval to run (unsandboxed): rm -rf', plainEl), '等待批准在沙盒外运行：rm -rf');
  assert.equal(tr('Requesting permission to download from https://example.com', plainEl), '正在请求权限以从以下位置下载：https://example.com');
  assert.equal(trAttr('More options for Plugins', plainEl), '插件 的更多选项');
  assert.equal(trAttr('Open Subagent: Research Subagent', plainEl), '打开子 Agent：调研子 Agent');

  // CONTROL_SCOPED_SHORT_WORDS guard
  assert.equal(tr('Conflict', plainEl), null);
  assert.equal(tr('Conflict', mockEl(['[role="dialog"]'])), '冲突');
});

test('v240 install.mjs buildDoctorI18nSection accurately diagnoses all i18n states', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-v240-doc-i18n-'));
  try {
    fs.mkdirSync(path.join(tmp, 'core'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'user'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'core/i18n.json'), JSON.stringify({ Hello: '你好', World: '世界' }));

    const helperCode =
      'function formatCliPathArg(p){return JSON.stringify(p);}\n' +
      sliceBetween(installSrc, 'function buildDoctorI18nSection(', 'async function runDoctor(');
    const ctx = vm.createContext({ fs, path });
    vm.runInContext(helperCode, ctx);

    const okIntegrity = { ok: true };
    assert.equal(
      ctx.buildDoctorI18nSection(tmp, okIntegrity, { reachable: true, state: { version: 'v1', dictCount: 4478, i18nObserverActive: true, uiLang: 'zh-CN' } }, false).status,
      'active'
    );
    assert.equal(
      ctx.buildDoctorI18nSection(tmp, okIntegrity, { reachable: true, state: { version: null } }, false).status,
      'daemon_not_injected'
    );
    assert.equal(
      ctx.buildDoctorI18nSection(tmp, okIntegrity, { reachable: true, state: { version: 'v1', dictCount: 0, i18nObserverActive: false } }, false).status,
      'dict_empty_or_observer_stopped'
    );
    assert.equal(
      ctx.buildDoctorI18nSection(tmp, okIntegrity, { reachable: false }, false).status,
      'window_not_running'
    );

    fs.writeFileSync(path.join(tmp, 'user/config.json'), JSON.stringify({ modules: { i18n: false } }));
    assert.equal(
      ctx.buildDoctorI18nSection(tmp, okIntegrity, { reachable: true, state: { version: 'v1', dictCount: 4478, i18nObserverActive: true } }, false).status,
      'disabled_by_user'
    );

    fs.writeFileSync(path.join(tmp, 'core/i18n.json'), '{}');
    fs.writeFileSync(path.join(tmp, 'user/config.json'), JSON.stringify({ modules: { i18n: true } }));
    assert.equal(
      ctx.buildDoctorI18nSection(tmp, okIntegrity, { reachable: false }, false).status,
      'english_edition'
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('v240 real Chrome DOM: 3-segment inline permission button toggles ZH <-> EN, provisioning-status excluded, .agy-scroll-top flat, Shift+Right-Click yields', async (t) => {
  const { chromium } = require('playwright');
  const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  sharedBrowser ||= await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_PATH || (fs.existsSync(chromePath) ? chromePath : undefined)
  });
  const page = await sharedBrowser.newPage({ viewport: { width: 1200, height: 800 } });
  t.after(() => page.close());

  await page.route('**/*', (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html>
      <html>
        <head><style>:root { --border: #CCCBC8; }</style></head>
        <body data-agy-theme="light">
          <div data-testid="inline-permission-card">
            <button data-testid="inline-permission-scope-0">Yes, save rule for '<strong>git *</strong>' globally</button>
          </div>
          <div data-testid="sidebar-agent-row-provisioning-status">Trust</div>
          <button class="agy-scroll-top" id="scroll-top-btn">Scroll to Top</button>
          <div data-testid="conversation-view" id="chat-zone">Chat body</div>
        </body>
      </html>`
    })
  );
  await page.addInitScript(() => {
    window.__APP_CONFIG__ = { productName: 'antigravity' };
  });
  await page.goto('http://fixture.invalid/');

  const bootPayload = {
    version: '20261214-v6.3.16-eric.2',
    platform: 'darwin',
    enabled: true,
    preset: 'high-contrast',
    installedLocale: 'zh-CN',
    cssText: cssSrc,
    customCss: '',
    themeVars: {},
    i18nDict,
    i18nOverrideKeys: [],
    installedEditors: [],
    selectors: {},
    modules: {
      theme: true,
      themeColors: true,
      editorialCss: true,
      i18n: true,
      metrics: false,
      quota: false,
      tokenAnalytics: false,
      contextMenu: true,
      deadlockHealer: false,
      zoomShortcuts: false
    },
    config: { enabled: true }
  };

  await page.evaluate(runtimeSrc.replace('__AG_BOOT_PAYLOAD__', () => JSON.stringify(bootPayload)));
  await page.waitForTimeout(150);

  const res = await page.evaluate(() => {
    const btn = document.querySelector('[data-testid="inline-permission-scope-0"]');
    const strongRef = btn.querySelector('strong');
    const zhText = btn.innerText;
    window.__ag_set_ui_lang_fn('en', false);
    const enText = btn.innerText;
    window.__ag_set_ui_lang_fn('target', false);
    const zhAgain = btn.innerText;

    // Verify Shift+Right-Click closes open menu and does NOT preventDefault
    const chat = document.getElementById('chat-zone');
    const normalEv = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 50, clientY: 50 });
    chat.dispatchEvent(normalEv);
    const openedMenu = Boolean(document.getElementById('ag-custom-context-menu'));

    const shiftEv = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, shiftKey: true, clientX: 60, clientY: 60 });
    const notCanceled = chat.dispatchEvent(shiftEv);
    const closedAfterShift = !document.getElementById('ag-custom-context-menu');

    return {
      zhText,
      enText,
      zhAgain,
      strongText: strongRef.innerText,
      sameStrong: btn.querySelector('strong') === strongRef,
      provText: document.querySelector('[data-testid="sidebar-agent-row-provisioning-status"]').textContent,
      scrollTopText: document.getElementById('scroll-top-btn').textContent,
      scrollTopShadow: getComputedStyle(document.getElementById('scroll-top-btn')).boxShadow,
      openedMenu,
      shiftNotCanceled: notCanceled,
      closedAfterShift
    };
  });

  assert.equal(res.zhText, "是，保存 'git *' 的全局允许规则");
  assert.equal(res.enText, "Yes, save rule for 'git *' globally");
  assert.equal(res.zhAgain, "是，保存 'git *' 的全局允许规则");
  assert.equal(res.strongText, 'git *');
  assert.equal(res.sameStrong, true);
  assert.equal(res.provText, 'Trust', '2.40.0 provisioning status must stay excluded from i18n');
  assert.equal(res.scrollTopText, '回到顶部');
  assert.equal(res.scrollTopShadow, 'none');
  assert.equal(res.openedMenu, true);
  assert.equal(res.shiftNotCanceled, true, 'Shift+Right-Click must not call preventDefault()');
  assert.equal(res.closedAfterShift, true, 'Shift+Right-Click must close open custom menu');
});

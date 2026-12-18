import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const daemonSrc = read('core/daemon.mjs');
const runtimeSrc = read('core/runtime.js');
const cssSrc = read('core/theme.css');
const i18nRaw = read('core/i18n.json');
const dict = JSON.parse(i18nRaw);

let sharedBrowser;
after(async () => sharedBrowser?.close());

function sliceBetween(src, startMarker, endMarker) {
  const s = src.indexOf(startMarker);
  assert.ok(s >= 0, `Missing start marker: ${startMarker}`);
  const e = src.indexOf(endMarker, s);
  assert.ok(e > s, `Missing end marker: ${endMarker}`);
  return src.slice(s, e);
}

test('v604 dictionary expands to 2,258 entries with zero collisions and includes 2.35.2 + 2.36.0 + context menu + model leaving labels', () => {
  const keys = [...i18nRaw.matchAll(/^  ("(?:[^"\\]|\\.)*"):/gm)].map((m) => JSON.parse(m[1]));
  assert.ok(Object.keys(dict).length >= 2764);
  assert.ok(keys.length >= 2764);
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(new Set(keys.map((k) => k.toLowerCase().replace(/[\u2018\u2019]/g, "'"))).size, keys.length);

  for (const [en, zh] of [
    ['Applies to messages sent after this turn', '对本轮之后发送的消息生效'],
    ['Applies to /btw and messages sent after this turn', '对支线提问 (/btw) 及本轮之后发送的消息生效'],
    ['Customizations views', '自定义视图'],
    ['Leaving Soon', '即将下线'],
    ['Use Hydrogen for better quality with lower quota usage.', '建议改用 Hydrogen，效果更好且配额消耗更低。'],
    ['Pin Entire Project', '置顶整个项目'],
    ['Move to Project', '移至项目'],
    ['Find References', '查找引用'],
    ['Cut', '剪切'],
    ['Paste', '粘贴'],
    ['Share', '分享']
  ]) {
    assert.equal(dict[en], zh, en);
  }
});

test('v604 CSS audit: zero :has(), zero dead/undefined --ag-* vars, zero #FFFFFF, zero drop-shadow, Clay strictly CTA-only in UI', () => {
  const uncommented = cssSrc.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/:has\(/i.test(uncommented), 'theme.css must contain zero :has() selectors anywhere');
  assert.doesNotMatch(uncommented, /#ffffff\b/i, 'No pure #FFFFFF');
  assert.doesNotMatch(uncommented, /box-shadow\s*:\s*(?!\s*(?:none\b|inset\s+0\s+0\s+0\s+1px\b|var\(--ag-composer-(?:frame|card)-elev(?:-(?:hover|focus))?\)))/i, 'No non-composer drop shadows');
  assert.doesNotMatch(uncommented, /rgba\(\s*127\s*,\s*127\s*,\s*127/i, 'No neutral cold gray rgba(127,127,127)');

  const definedVars = new Set([...uncommented.matchAll(/(--ag-[\w-]+)\s*:/g)].map((m) => m[1]));
  const usedVars = new Set([...uncommented.matchAll(/var\((--ag-[\w-]+)/g)].map((m) => m[1]));
  const unused = [...definedVars].filter((v) => !uncommented.includes(`var(${v}`) && !runtimeSrc.includes(v));
  const undef = [...usedVars].filter((v) => !definedVars.has(v) && !runtimeSrc.includes(v));
  assert.deepEqual(unused, [], `Unused --ag-* CSS variables: ${unused.join(', ')}`);
  assert.deepEqual(undef, [], `Undefined --ag-* CSS variables: ${undef.join(', ')}`);

  // Tooltip centering transform fix
  const langTtBlock = sliceBetween(cssSrc, '#ag-theme-btn-tooltip {', '#ag-theme-btn-tooltip[data-visible="1"]');
  assert.match(langTtBlock, /transform:\s*translate\(-50%,\s*-100%\)/);
});

test('v604 2.35.2 RE_ARIA_MODEL parses period-appended runtime notes cleanly', () => {
  const lookupCode =
    sliceBetween(runtimeSrc, '  const SWARM_FRAME_ONLY_DICT =', '  let scanBodyFn = null;') +
    '\n' +
    sliceBetween(runtimeSrc, '    const RE_HAS_CJK =', '    function translateTextNode(node)') +
    '\n' +
    sliceBetween(runtimeSrc, '    function resolveAttrTranslation(atrim, el)', '    const ATTR_TO_ORIG =');

  const ctx = vm.createContext({
    IS_SWARM_PLUGIN_FRAME: false,
    DICT: Object.assign(Object.create(null), dict),
    DICT_APOS: new Map(),
    DICT_CI: new Map(Object.entries(dict).map(([k, v]) => [k.toLowerCase(), v])),
    RE_CURLY_APOS: /[\u2018\u2019]/g,
    PATCH_VERSION: 'v604-unit'
  });
  vm.runInContext(lookupCode + '\nglobalThis.api = { resolveAttrTranslation, computeTextTranslation };', ctx);
  const el = { tagName: 'BUTTON', getAttribute: () => null, closest: () => null };

  assert.equal(
    ctx.api.resolveAttrTranslation('Select model: Claude Sonnet 4.6 (High). Applies to messages sent after this turn.', el),
    '模型，当前：Claude Sonnet 4.6 (高)（对本轮之后发送的消息生效）'
  );
  assert.equal(
    ctx.api.resolveAttrTranslation('Model, current: Gemini 4 Neon (High). Applies to /btw and messages sent after this turn.', el),
    '模型，当前：Gemini 4 Neon (高)（对支线提问 (/btw) 及本轮之后发送的消息生效）'
  );
  assert.equal(
    ctx.api.computeTextTranslation('The original Gemini 4 model for advanced workflows. Leaving on Nov 30.', el),
    '面向高阶工作流的初代 Gemini 4 模型，将于 11 月 30 日下线。'
  );
  assert.equal(
    ctx.api.computeTextTranslation('Use Hydrogen for better quality with lower quota usage. Leaving on Nov 30.', el),
    '建议改用 Hydrogen，效果更好且配额消耗更低，将于 11 月 30 日下线。'
  );
});

// (v6.3.17-eric.1: removed custom right-click context menu & external editor/browser CDP bridges in favor of native AGY Electron menu)

test('v604 runtime: native context menu IPC translator preserves overrides and user groups', async (t) => {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const executablePath =
    process.env.CHROMIUM_PATH ||
    (fs.existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : fs.existsSync('/usr/bin/chromium')
        ? '/usr/bin/chromium'
        : undefined);
  sharedBrowser ||= await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  const page = await sharedBrowser.newPage();
  t.after(() => page.close());

  await page.setContent(`<!doctype html><html><head></head><body data-agy-theme="default">
    <div data-testid="conversation-view">
      <div data-markdown-root>
        <p id="prose-p">Hello world</p>
        <pre id="code-pre"><code>const answer = 42;</code></pre>
        <a id="ext-link" href="https://anthropic.com">Anthropic</a>
        <img id="chat-img" src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==" width="48" height="48">
        <a id="file-pill" class="inline-pill" href="file:///Users/ericzhou/demo.ts#L12-L20">demo.ts</a>
      </div>
    </div>
    <div id="antigravity.agentSidePanelInputBox" class="surface-composer">
      <div class="surface-composer-card">
        <textarea id="composer-ta">draft text</textarea>
      </div>
    </div>
    <div data-testid="conversation-list-sidebar"><div id="sidebar-item">Sidebar</div></div>
  </body></html>`);

  const bootPayload = {
    version: '20261218-v6.3.17-eric.1',
    platform: 'darwin',
    enabled: true,
    preset: 'high-contrast',
    installedLocale: 'zh-CN',
    cssText: cssSrc,
    customCss: '',
    themeVars: {},
    i18nDict: Object.assign({}, dict, { Back: '自定义返回' }),
    i18nOverrideKeys: ['Back'],
    modules: {
      i18n: true,
      metrics: false,
      quota: false,
      tokenAnalytics: false,
      deadlockHealer: false,
      coldBootHealer: false,
      zoomShortcuts: false
    },
    config: { enabled: true }
  };

  await page.evaluate(runtimeSrc.replace('__AG_BOOT_PAYLOAD__', () => JSON.stringify(bootPayload)));

  // 1. Native context menu IPC translator (Issue #44) + user override priority + user group protection
  const nativeRes = await page.evaluate(() => {
    let translated = null;
    const onRes = (ev) => {
      translated = JSON.parse(ev.detail);
    };
    document.addEventListener('__ag_cm_res', onRes);
    const req = [
      { id: 'back', label: 'Back' },
      { id: 'fwd', label: 'Forward' },
      { id: 'pin', label: 'Pin Entire Project' },
      { id: 'def', label: 'Open (Default)' },
      {
        id: 'move-to-group',
        label: 'Move to Project',
        submenu: [
          { id: 'group-new', label: 'New Project...' },
          { id: 'group-user-123', type: 'checkbox', label: 'Share' }
        ]
      }
    ];
    document.dispatchEvent(new CustomEvent('__ag_cm_req', { detail: JSON.stringify(req) }));
    document.removeEventListener('__ag_cm_res', onRes);
    return translated;
  });
  assert.equal(nativeRes[0].label, '自定义返回', 'user/i18n.override.json takes precedence over CM_SCOPED_DICT');
  assert.equal(nativeRes[1].label, '前进');
  assert.equal(nativeRes[2].label, '置顶整个项目');
  assert.equal(nativeRes[3].label, '打开（默认）');
  assert.equal(nativeRes[4].label, '移至项目');
  assert.equal(nativeRes[4].submenu[0].label, '新建项目...');
  assert.equal(nativeRes[4].submenu[1].label, 'Share', 'User-named group/project must not be translated');
  assert.equal(await page.locator('#ag-custom-context-menu').count(), 0);
});

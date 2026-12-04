import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const cssSrc = fs.readFileSync(path.join(ROOT, 'core/theme.css'), 'utf8');
const runtimeSrc = fs.readFileSync(path.join(ROOT, 'core/runtime.js'), 'utf8');
const i18nRaw = fs.readFileSync(path.join(ROOT, 'core/i18n.json'), 'utf8');
const i18nDict = JSON.parse(i18nRaw);

function sliceBetween(src, startMarker, endMarker) {
  const s = src.indexOf(startMarker);
  assert.ok(s >= 0, `missing start marker: ${startMarker}`);
  const e = src.indexOf(endMarker, s);
  assert.ok(e > s, `missing end marker: ${endMarker}`);
  return src.slice(s, e);
}

function buildI18nHarness() {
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
    ({ computeTextTranslation, resolveAttrTranslation, dictLookup });
  `;
  return vm.runInNewContext(script, { __dict: i18nDict });
}

function mockEl(matchingSelectors = [], tagName = 'SPAN', attrs = {}) {
  const set = new Set(matchingSelectors);
  return {
    nodeType: 1,
    tagName,
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
    hasAttribute: (k) => k in attrs,
    closest: (sel) => {
      for (const s of set) {
        if (sel.includes(s)) return { tagName, getAttribute: (k) => attrs[k] || null, hasAttribute: (k) => k in attrs };
      }
      return null;
    }
  };
}

let sharedBrowser;
after(async () => {
  if (sharedBrowser) await sharedBrowser.close();
});

test('v238 static CSS invariants: zero host radius overrides, zero :has(), B-class widget radii preserved', () => {
  const themePart = sliceBetween(cssSrc, '/* __AG_THEME_RULES_START__ */', '/* __AG_WIDGETS_CSS_START__ */').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(themePart, /:has\(/, 'theme CSS must never use :has()');
  assert.doesNotMatch(themePart, /--nux-composer-frame-radius|--nux-composer-radius|--nux-radius-lg|--nux-radius-md|--nux-overlay-inset/, 'host --nux-* radius vars must not be overridden');
  assert.doesNotMatch(themePart, /--ag-radius-/, 'PART I theme layer must not define or apply host --ag-radius-*');
  assert.doesNotMatch(themePart, /corner-shape:\s*superellipse/, 'host superellipse overrides must be removed');
  assert.doesNotMatch(themePart, /:nth-child\(1 of div:not\(\.surface-composer-card\)/, 'brittle beforeCard nth-child tray override must be removed');
  assert.doesNotMatch(themePart, /--ag-seal-chat-focus-border/, 'hard charcoal focus border token must be replaced by Plan B soft elevation');
  assert.match(themePart, /\[data-testid="holiday-frost-dismiss-button"\]\s*\{\s*box-shadow:\s*none\s*!important;/, 'holiday dismiss button keeps flat zero-shadow invariant');
  assert.match(themePart, /body\[data-agy-theme\] \.agy-sidebar-raised[\s\S]*?box-shadow:\s*none\s*!important;/, 'raised sidebar button strips native white inset highlight');
  assert.match(themePart, /body\[data-agy-theme\] \[data-slot="toggle-group"\] > button\[data-pressed\][\s\S]*?box-shadow:\s*none\s*!important;/, 'pressed toggle-group button strips native white inset highlight');

  const widgetsPart = cssSrc.slice(cssSrc.indexOf('/* __AG_CORE_WIDGETS_CSS_START__ */'));
  for (const token of ['--ag-radius-card', '--ag-radius-menu', '--ag-radius-menu-inset', '--ag-radius-menu-item', '--ag-radius-control', '--ag-radius-inline']) {
    assert.ok(widgetsPart.includes(token), `B-class widget token ${token} must remain in PART IV`);
  }
});

test('v238 i18n dictionary: 2,493 entries, zero collisions, all 2.38.0 static strings & effort levels present', () => {
  const rawKeys = [...i18nRaw.matchAll(/^  ("(?:[^"\\]|\\.)*"):/gm)].map((m) => JSON.parse(m[1]));
  assert.equal(rawKeys.length, 2493);
  assert.equal(Object.keys(i18nDict).length, 2493);
  assert.equal(new Set(rawKeys).size, rawKeys.length);
  assert.equal(new Set(rawKeys.map((k) => k.toLowerCase().replace(/[\u2018\u2019]/g, "'"))).size, rawKeys.length);

  const expected = [
    ['Minimal', '最低'],
    ['Send after the current tool call.', '在当前工具调用结束后发送。'],
    ['Hide snow', '隐藏飘雪'],
    ['Hide Seasonal Touches', '隐藏季节彩蛋'],
    ['Hide name and email', '隐藏姓名和邮箱'],
    ['Runs in', '运行于'],
    ['Runs as', '运行身份'],
    ['Same conversation each run', '每次在同一对话中运行'],
    ['New conversation each run', '每次新建对话运行'],
    ['Context Window', '上下文窗口'],
    ['Instructions and tools', '指令与工具'],
    ['Manage', '管理'],
    ['Loading cookies…', '正在加载 Cookie…']
  ];
  for (const [k, v] of expected) {
    assert.equal(i18nDict[k], v, `mismatch for ${k}`);
  }
  assert.ok(i18nDict['Hide your name, email, and profile photo from the greeting, settings, and feedback screens.']);
  assert.ok(i18nDict["Each run continues this automation's latest unarchived conversation, or starts one if there is none."]);
  assert.ok(i18nDict['Compacted since the last response; counts update after the next one.']);
  assert.ok(i18nDict['Clear history, cookies and site data from the built-in browser, or manage cookies for each site.']);
  assert.ok(i18nDict['Cookies, site storage and cache. Signs you out of all sites in the built-in browser and reloads its open tabs.']);
  assert.ok(i18nDict['An agent is using the built-in browser. Clearing its data signs the agent out of sites and may interrupt its task.']);
  assert.ok(i18nDict["Cookies the built-in browser stores for each site. Deleting a site's cookies usually signs you out of it. Other site data (local storage, IndexedDB, cache) is cleared only by Browsing data → Clear."]);
});

test('v238 runtime i18n unit: preserves leading space on model effort, translates High · 1M, context-usage-panel, and 2.38.0 regexes', () => {
  assert.doesNotMatch(runtimeSrc, /RE_PURE_ALPHA/, 'unused RE_PURE_ALPHA must be removed');
  for (const name of ['DEFAULT_EXCLUDE_I18N', 'APPEARANCE_SKIP_SELECTOR', 'METRICS_DOM_SKIP_SEL', 'CONTAINER_IMMUTABLE_EXCLUDE_SELECTOR']) {
    const idx = runtimeSrc.indexOf(name);
    assert.ok(idx > 0, `missing ${name}`);
    const stmt = runtimeSrc.slice(idx, runtimeSrc.indexOf(';', idx));
    assert.ok(stmt.includes('.pdf-sdk-root'), `${name} must include .pdf-sdk-root`);
  }

  const { computeTextTranslation, resolveAttrTranslation } = buildI18nHarness();
  const triggerEl = mockEl(['[data-testid="model-selector-trigger"]', 'button'], 'SPAN');

  // Effort levels with leading space (ModelSelectorButton inline span)
  assert.equal(computeTextTranslation(' High', triggerEl), ' 高');
  assert.equal(computeTextTranslation(' Low', triggerEl), ' 低');
  assert.equal(computeTextTranslation(' Medium', triggerEl), ' 中');
  assert.equal(computeTextTranslation(' Minimal', triggerEl), ' 最低');
  assert.equal(computeTextTranslation(' Extra', triggerEl), ' 超高');
  assert.equal(computeTextTranslation(' XHigh', triggerEl), ' 超高');
  assert.equal(computeTextTranslation(' Max', triggerEl), ' 最高');
  assert.equal(computeTextTranslation(' Extra High', triggerEl), ' 超高');
  assert.equal(computeTextTranslation('High', triggerEl), '高');

  // Combined effort + context window suffix
  assert.equal(computeTextTranslation(' High · 1M', triggerEl), ' 高 · 1M');
  assert.equal(computeTextTranslation(' Minimal · 200k', triggerEl), ' 最低 · 200k');
  assert.equal(computeTextTranslation(' Extra High · 1M', triggerEl), ' 超高 · 1M');

  // Scoped [data-testid="context-usage-panel"] strings
  const ctxPanelEl = mockEl(['[data-testid="context-usage-panel"]']);
  assert.equal(computeTextTranslation('Free', ctxPanelEl), '空闲');
  assert.equal(computeTextTranslation('Free', mockEl([])), null, 'Free outside context-usage-panel must not be translated');
  assert.equal(computeTextTranslation('% used', ctxPanelEl), '% 已使用');
  assert.equal(computeTextTranslation(' of ', ctxPanelEl), ' / ');
  assert.equal(computeTextTranslation(' tokens', ctxPanelEl), ' Token');

  // 2.38.0 dynamic regexes
  assert.equal(computeTextTranslation('Show 200 more (1,450 remaining)'), '展开其余 200 项（剩余 1,450 项）');
  assert.equal(computeTextTranslation('Show 50 more'), '展开其余 50 项');
  assert.equal(computeTextTranslation('Show more (12)'), '查看更多 (12)');

  // Native context indicator aria-labels
  assert.equal(resolveAttrTranslation('Context window 85% full'), '上下文窗口已使用 85%');
  assert.equal(
    resolveAttrTranslation('Context window about 92% full, compacted since the last response'),
    '上下文窗口已使用约 92%，自上次回复后已压缩'
  );
  assert.equal(resolveAttrTranslation('42% of the context window used'), '已使用 42% 上下文窗口');
});

test('v238 runtime real Chrome DOM: holiday snow unoccluded, context indicator warning color preserved, pdf-sdk-root excluded, model effort spacing intact', async (t) => {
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
        <head>
          <style>
            .surface-composer { position: relative; border-radius: 21px; }
            .surface-composer-card { position: relative; z-index: 1; border-radius: 20px; }
            .pointer-events-none.absolute.inset-0 { position: absolute; inset: 0; pointer-events: none; z-index: 2; }
            .text-warning { color: var(--warning) !important; }
            [data-testid="holiday-frost-dismiss-button"] { box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25); opacity: 0.72; color: rgb(12, 34, 56); font-weight: 400; }
            body[data-agy-theme] .agy-sidebar-raised { box-shadow: inset 0 1px 0 #FFFFFF, inset 0 0 0 1px rgb(10 10 12 / 0.07), 0 1px 2px rgb(10 10 12 / 0.06); }
            body[data-agy-theme] .agy-sidebar-raised:hover { box-shadow: inset 0 1px 0 #FFFFFF, inset 0 0 0 1px rgb(10 10 12 / 0.12), 0 1px 3px rgb(10 10 12 / 0.1); }
            body[data-agy-theme] [data-slot="toggle-group"] > button[data-pressed] { box-shadow: inset 0 1px 0 #FFFFFF, 0 1px 2px rgb(10 10 12 / 0.08); }
          </style>
        </head>
        <body data-agy-theme="default">
          <button data-testid="new-conversation-button" class="agy-sidebar-raised">+ New conversation</button>
          <div data-slot="toggle-group">
            <button id="pressed-toggle-btn" data-pressed="">Light</button>
          </div>
          <div id="antigravity.agentSidePanelInputBox" class="surface-composer">
            <div data-testid="holiday-snow-overlay" class="pointer-events-none absolute inset-0 z-[2]">
              <div data-testid="holiday-snow-ridge-hit"></div>
              <button data-testid="holiday-frost-dismiss-button">Hide snow</button>
            </div>
            <div class="surface-composer-card">
              <div aria-hidden="true" data-testid="holiday-frost-overlay" class="pointer-events-none absolute inset-0 -z-[1] overflow-hidden rounded-[inherit]"></div>
              <input id="composer-input" type="text" />
              <div class="agy-composer-footer">
                <div>
                  <button data-testid="model-selector-trigger">
                    <span id="model-label">Gemini 4 Neon<span id="model-effort" class="opacity-70"> High</span></span>
                  </button>
                  <button data-testid="model-selector-trigger" id="model-ctx-btn">
                    <span id="model-ctx-label">Gemini 4 Neon<span id="model-effort-ctx" class="opacity-70"> High · 1M</span></span>
                  </button>
                </div>
                <div>
                  <button data-testid="context-usage-indicator" class="text-warning" aria-label="Context window about 85% full, compacted since the last response">
                    <svg id="ctx-svg" width="16" height="16"><circle cx="8" cy="8" r="6"></circle></svg>
                  </button>
                  <button data-testid="send-button">Send</button>
                </div>
              </div>
            </div>
          </div>
          <div data-testid="context-usage-panel">
            <span id="ctx-title">Context Window</span>
            <span id="ctx-free">Free</span>
            <span id="ctx-pct">85</span><span id="ctx-pct-suffix">% used</span>
          </div>
          <div class="pdf-sdk-root">
            <span id="pdf-text">Settings</span>
            <span id="pdf-high">High</span>
            <span id="pdf-manage">Manage</span>
          </div>
        </body>
      </html>`
    })
  );

  await page.goto('http://fixture.invalid/');
  await page.evaluate(
    runtimeSrc.replace('__AG_BOOT_PAYLOAD__', () =>
      JSON.stringify({
        version: '20261204-v6.1.7-eric.2',
        platform: 'darwin',
        enabled: true,
        preset: 'high-contrast',
        themeMode: 'light',
        cssText: cssSrc,
        i18nDict,
        modules: { theme: true, i18n: true, metrics: false, quota: false, tokenAnalytics: false, contextMenu: false, deadlockHealer: false, zoomShortcuts: false }
      })
    )
  );
  await page.waitForTimeout(150);

  const res = await page.evaluate(() => {
    const snow = getComputedStyle(document.querySelector('[data-testid="holiday-snow-overlay"]'));
    const dismissEl = document.querySelector('[data-testid="holiday-frost-dismiss-button"]');
    const dismiss = getComputedStyle(dismissEl);
    const ctxBtnEl = document.querySelector('[data-testid="context-usage-indicator"]');
    const ctxBtn = getComputedStyle(ctxBtnEl);
    const ctxSvg = getComputedStyle(document.getElementById('ctx-svg'));
    const outer = getComputedStyle(document.querySelector('.surface-composer'));
    const card = getComputedStyle(document.querySelector('.surface-composer-card'));
    return {
      snowBg: snow.backgroundColor,
      snowBorderB: snow.borderBottomWidth,
      dismissShadow: dismiss.boxShadow,
      dismissOpacity: dismiss.opacity,
      dismissWeight: dismiss.fontWeight,
      dismissColor: dismiss.color,
      dismissText: dismissEl.textContent,
      ctxBtnColor: ctxBtn.color,
      ctxSvgColor: ctxSvg.color,
      ctxAria: ctxBtnEl.getAttribute('aria-label'),
      outerBg: outer.backgroundColor,
      outerRadius: outer.borderRadius,
      cardBg: card.backgroundColor,
      cardRadius: card.borderRadius,
      modelText: document.getElementById('model-label').textContent,
      modelCtxText: document.getElementById('model-ctx-label').textContent,
      ctxPanelTitle: document.getElementById('ctx-title').textContent,
      ctxPanelFree: document.getElementById('ctx-free').textContent,
      ctxPanelPctSuffix: document.getElementById('ctx-pct-suffix').textContent,
      pdfTexts: ['pdf-text', 'pdf-high', 'pdf-manage'].map((id) => document.getElementById(id).textContent)
    };
  });

  // 1) Holiday snow layer unoccluded & dismiss button flat without tray override
  assert.equal(res.snowBg, 'rgba(0, 0, 0, 0)', 'holiday-snow-overlay must stay completely transparent');
  assert.equal(res.snowBorderB, '0px', 'holiday-snow-overlay must not get bottom border');
  assert.equal(res.dismissShadow, 'none', 'holiday-frost-dismiss-button must have box-shadow: none');
  assert.equal(res.dismissWeight, '400', 'holiday-frost-dismiss-button must not be hit by composer tray font-weight override');
  assert.equal(res.dismissColor, 'rgb(12, 34, 56)', 'holiday-frost-dismiss-button must not be hit by composer tray color override');
  assert.equal(res.dismissOpacity, '0.72', 'holiday-frost-dismiss-button must not be forced to opacity 1');
  assert.equal(res.dismissText, '隐藏飘雪');

  // 2) Outer frame tray backing + native concentric radii
  assert.equal(res.outerBg, 'rgb(240, 238, 230)', '.surface-composer provides warm tray backing');
  assert.equal(res.outerRadius, '21px', '.surface-composer keeps official 21px radius');
  assert.equal(res.cardBg, 'rgb(250, 249, 245)', '.surface-composer-card keeps parchment card bg');
  assert.equal(res.cardRadius, '20px', '.surface-composer-card keeps official 20px radius');

  // 3) Context usage indicator preserves 80% warning amber color (#9F6B19 -> rgb(159, 107, 25))
  assert.equal(res.ctxBtnColor, 'rgb(159, 107, 25)', 'context-usage-indicator .text-warning must keep light --warning amber');
  assert.equal(res.ctxSvgColor, 'rgb(159, 107, 25)', 'context-usage-indicator child svg must inherit warning amber');
  assert.equal(res.ctxAria, '上下文窗口已使用约 85%，自上次回复后已压缩');

  // 4) Model effort spacing & combined suffix
  assert.equal(res.modelText, 'Gemini 4 Neon 高');
  assert.equal(res.modelCtxText, 'Gemini 4 Neon 高 · 1M');

  // 5) Scoped context-usage-panel
  assert.equal(res.ctxPanelTitle, '上下文窗口');
  assert.equal(res.ctxPanelFree, '空闲');
  assert.equal(res.ctxPanelPctSuffix, '% 已使用');

  // 6) .pdf-sdk-root completely excluded from i18n
  assert.deepEqual(res.pdfTexts, ['Settings', 'High', 'Manage']);

  // 7) Dark mode :hover keeps amber warning color (#D9A441 -> rgb(217, 164, 65)) on context-usage-indicator & native color on Hide snow
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-ag-theme-mode', 'dark');
    document.body.classList.add('dark');
  });
  await page.locator('[data-testid="context-usage-indicator"]').hover();
  const darkCtxHover = await page.evaluate(() => ({
    btn: getComputedStyle(document.querySelector('[data-testid="context-usage-indicator"]')).color,
    svg: getComputedStyle(document.getElementById('ctx-svg')).color
  }));
  assert.equal(darkCtxHover.btn, 'rgb(217, 164, 65)', 'dark mode hovered context-usage-indicator must retain --warning amber');
  assert.equal(darkCtxHover.svg, 'rgb(217, 164, 65)', 'dark mode hovered context-usage-indicator svg must retain --warning amber');
  await page.locator('[data-testid="holiday-frost-dismiss-button"]').hover({ force: true });
  const darkDismissHover = await page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="holiday-frost-dismiss-button"]')).color);
  assert.equal(darkDismissHover, 'rgb(12, 34, 56)', 'dark mode hovered Hide snow button must not be forced to #FAF9F5');

  // 8) Plan B composer elevation (no #3D3D3A hard border, soft elevation shadow without white inset) & flat raised sidebar/toggle buttons (light & dark + hover)
  for (const mode of ['light', 'dark']) {
    await page.evaluate((m) => {
      document.documentElement.setAttribute('data-ag-theme-mode', m);
      document.documentElement.setAttribute('data-ag-wax-seal', 'on');
      document.body.classList.toggle('dark', m === 'dark');
    }, mode);
    await page.locator('#composer-input').focus();
    await page.waitForTimeout(220);
    const compFocus = await page.evaluate(() => {
      const outer = getComputedStyle(document.querySelector('.surface-composer'));
      const card = getComputedStyle(document.querySelector('.surface-composer-card'));
      const newConv = getComputedStyle(document.querySelector('[data-testid="new-conversation-button"]'));
      const pressed = getComputedStyle(document.getElementById('pressed-toggle-btn'));
      return {
        outerBorderW: outer.borderTopWidth,
        outerBorderColor: outer.borderTopColor,
        outerPadTop: outer.paddingTop,
        outerShadow: outer.boxShadow,
        cardShadow: card.boxShadow,
        newConvShadow: newConv.boxShadow,
        newConvBorderW: newConv.borderTopWidth,
        pressedShadow: pressed.boxShadow,
        pressedBorderW: pressed.borderTopWidth
      };
    });
    assert.equal(compFocus.outerBorderW, '0px', `${mode} focused composer uses soft shadow ring, not hard border`);
    assert.notEqual(compFocus.outerBorderColor, 'rgb(61, 61, 58)', `${mode} focused composer must not have #3D3D3A border`);
    assert.equal(compFocus.outerPadTop, '1px', `${mode} composer keeps 1px concentric padding for 21px/20px radii`);
    assert.notEqual(compFocus.outerShadow, 'none', `${mode} focused composer outer frame has Plan B soft elevation`);
    assert.ok(compFocus.outerShadow.includes('0px 0px 0px 4px'), `${mode} composer outer frame keeps 4px outer ring to seat holiday snow ridge at -5px`);
    assert.ok(compFocus.outerShadow.includes('0px 0px 0px 5px'), `${mode} composer outer frame keeps 5px outer hairline ring`);
    assert.notEqual(compFocus.cardShadow, 'none', `${mode} focused composer card has Plan B soft elevation`);
    assert.ok(!/inset/i.test(compFocus.outerShadow), `${mode} composer outer frame must not contain inset white highlight`);
    assert.ok(!/inset/i.test(compFocus.cardShadow), `${mode} composer inner card must not contain inset white highlight`);
    assert.equal(compFocus.newConvShadow, 'none', `${mode} .agy-sidebar-raised strips native white inset highlight`);
    assert.equal(compFocus.newConvBorderW, '1px', `${mode} .agy-sidebar-raised gets clean 1px flat border`);
    assert.equal(compFocus.pressedShadow, 'none', `${mode} pressed toggle-group button strips native white inset highlight`);
    assert.equal(compFocus.pressedBorderW, '1px', `${mode} pressed toggle-group button gets clean 1px flat border`);

    await page.locator('[data-testid="new-conversation-button"]').hover();
    await page.locator('#pressed-toggle-btn').hover();
    const hoverRaised = await page.evaluate(() => ({
      newConvShadow: getComputedStyle(document.querySelector('[data-testid="new-conversation-button"]')).boxShadow,
      pressedShadow: getComputedStyle(document.getElementById('pressed-toggle-btn')).boxShadow
    }));
    assert.equal(hoverRaised.newConvShadow, 'none', `${mode} hovered .agy-sidebar-raised stays flat with zero white highlight`);
    assert.equal(hoverRaised.pressedShadow, 'none', `${mode} hovered pressed toggle button stays flat`);
  }
});

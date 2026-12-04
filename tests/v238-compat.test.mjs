import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const cssSrc = fs.readFileSync(path.join(ROOT, 'core/theme.css'), 'utf8');
const runtimeSrc = fs.readFileSync(path.join(ROOT, 'core/runtime.js'), 'utf8');
const i18nRaw = fs.readFileSync(path.join(ROOT, 'core/i18n.json'), 'utf8');
const i18nDict = JSON.parse(i18nRaw);

let sharedBrowser = null;
after(async () => {
  if (sharedBrowser) await sharedBrowser.close();
});

test('v238 static audit: host radii removed, B-class widget radii preserved, holiday snow & context warning exempted, .pdf-sdk-root excluded, i18n zero-collision', () => {
  const uncommentedCss = cssSrc.replace(/\/\*[\s\S]*?\*\//g, '');

  // Hard visual invariants
  assert.ok(!/:has\(/i.test(uncommentedCss), 'core/theme.css must contain zero :has()');
  assert.doesNotMatch(uncommentedCss, /#ffffff\b/i, 'core/theme.css must contain zero pure #FFFFFF');
  assert.doesNotMatch(
    uncommentedCss,
    /box-shadow\s*:\s*(?!\s*(?:none|inset\s+0\s+0\s+0\s+1px)\b)/i,
    'core/theme.css must contain zero drop box-shadow'
  );

  // Host radius rules removed
  assert.doesNotMatch(uncommentedCss, /--nux-composer-frame-radius\s*:/, 'must not override --nux-composer-frame-radius');
  assert.doesNotMatch(uncommentedCss, /--nux-composer-radius\s*:/, 'must not override --nux-composer-radius');
  assert.doesNotMatch(uncommentedCss, /--nux-radius-lg\s*:/, 'must not override --nux-radius-lg');
  assert.doesNotMatch(uncommentedCss, /--nux-radius-md\s*:/, 'must not override --nux-radius-md');
  assert.doesNotMatch(uncommentedCss, /--nux-overlay-inset\s*:/, 'must not override --nux-overlay-inset');
  assert.doesNotMatch(uncommentedCss, /--ag-radius-composer-outer\s*:/, 'PART I host radius vars removed');
  assert.doesNotMatch(uncommentedCss, /--ag-radius-composer-inner\s*:/, 'PART I host radius vars removed');
  assert.doesNotMatch(uncommentedCss, /nth-child\(1 of div:not\(\.surface-composer-card\)/, 'beforeCard :nth-child tray paint removed');

  // Holiday dismiss button flat rule & holiday-snow exclusions present
  assert.match(uncommentedCss, /\[data-testid="holiday-frost-dismiss-button"\]\s*\{\s*box-shadow:\s*none\s*!important;/);
  assert.match(uncommentedCss, /:not\(:where\(\[data-testid\^="holiday-"\],\s*\.pointer-events-none\.absolute\.inset-0\)\)/);
  assert.match(uncommentedCss, /:not\(\.text-warning\):not\(\[data-testid="context-usage-indicator"\]\)/);

  // Theme color split markers preserved
  assert.ok(cssSrc.includes('/* __AG_THEME_COLORS_LIGHT_START__ */'));
  assert.ok(cssSrc.includes('/* __AG_THEME_COLORS_LIGHT_END__ */'));
  assert.ok(cssSrc.includes('/* __AG_THEME_COLORS_DARK_START__ */'));
  assert.ok(cssSrc.includes('/* __AG_THEME_COLORS_DARK_END__ */'));

  // B-class widget radii preserved
  const widgetsCss = cssSrc.slice(cssSrc.indexOf('/* __AG_WIDGETS_CSS_START__ */'));
  assert.match(widgetsCss, /#ag-live-metrics-tooltip[\s\S]*?border-radius:\s*var\(--ag-radius-card,\s*10px\)/);
  assert.match(widgetsCss, /\.ag-ctx-card[\s\S]*?border-radius:\s*var\(--ag-radius-menu,\s*10px\)/);

  // runtime.js: .pdf-sdk-root in all 4 skip/exclude selectors & RE_PURE_ALPHA removed
  assert.ok(!runtimeSrc.includes('RE_PURE_ALPHA'), 'RE_PURE_ALPHA must be removed');
  const pdfMatches = runtimeSrc.match(/\.pdf-sdk-root/g) || [];
  assert.ok(pdfMatches.length >= 4, `expected .pdf-sdk-root in all 4 selectors, got ${pdfMatches.length}`);

  // i18n.json zero duplicates, zero case-insensitive / curly-quote collisions
  const rawKeys = [...i18nRaw.matchAll(/^\s*"((?:\\.|[^"\\])*)"\s*:/gm)].map((m) => JSON.parse(`"${m[1]}"`));
  assert.equal(rawKeys.length, Object.keys(i18nDict).length, 'core/i18n.json must have zero duplicate keys');
  const seenNorm = new Map();
  for (const k of rawKeys) {
    const norm = k.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');
    assert.ok(!seenNorm.has(norm), `core/i18n.json collision: ${JSON.stringify(k)} vs ${JSON.stringify(seenNorm.get(norm))}`);
    seenNorm.set(norm, k);
  }
  assert.equal(i18nDict['Minimal'], '最低');
  assert.equal(i18nDict['Hide snow'], '隐藏飘雪');
  assert.equal(i18nDict['Send after the current tool call.'], '在当前工具调用结束后发送。');
  assert.equal(i18nDict['Free'], undefined, '"Free" must remain scoped to context-usage-panel, not global dictionary');
});

test('v238 runtime Chrome DOM: holiday snow non-occluding, context-usage warning color, .pdf-sdk-root shield, model effort spacing & 2.38 i18n', async (t) => {
  const { chromium } = require('playwright');
  const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  sharedBrowser ||= await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_PATH || (fs.existsSync(chromePath) ? chromePath : undefined)
  });
  const page = await sharedBrowser.newPage({ viewport: { width: 1280, height: 800 } });
  t.after(() => page.close());

  await page.route('**/*', (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html>
      <html>
        <head>
          <style>
            .surface-composer { border-radius: 21px; }
            .surface-composer-card { border-radius: 20px; }
            .text-warning { color: rgb(217, 164, 65); }
            [data-testid="holiday-frost-dismiss-button"] { color: rgb(30, 64, 175); box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25); opacity: 0.85; }
          </style>
        </head>
        <body data-agy-theme="default">
          <div id="antigravity.agentSidePanelInputBox" class="surface-composer" style="position:relative;width:620px;">
            <div id="snow-overlay" data-testid="holiday-snow-overlay" class="pointer-events-none absolute inset-0 z-[2]">
              <button id="hide-snow-btn" data-testid="holiday-frost-dismiss-button">Hide snow</button>
            </div>
            <div id="queued-bar" class="queued-tray"><span id="queued-label">Send after the current tool call.</span></div>
            <div id="composer-card" class="surface-composer-card">
              <div class="agy-composer-footer" style="display:flex;justify-content:space-between;">
                <div>
                  <button data-testid="model-selector-trigger" id="model-btn-1">
                    <span>Gemini 4 Neon<span class="opacity-70" id="eff-high"> High</span></span>
                  </button>
                  <button data-testid="model-selector-trigger" id="model-btn-2">
                    <span>Gemini 4 Neon<span class="opacity-70" id="eff-min"> Minimal</span></span>
                  </button>
                  <button data-testid="model-selector-trigger" id="model-btn-3">
                    <span>Gemini 4 Neon<span class="opacity-70" id="eff-ctx"> High · 1M</span></span>
                  </button>
                  <button data-testid="model-selector-trigger" id="model-btn-4">
                    <span>Claude Opus<span class="opacity-70" id="eff-xhigh-ctx"> Extra High · 200k</span></span>
                  </button>
                </div>
                <div>
                  <button
                    id="ctx-warn-btn"
                    data-testid="context-usage-indicator"
                    class="text-warning"
                    aria-label="Context window about 82% full, compacted since the last response"
                  >
                    <svg id="ctx-warn-svg" width="14" height="14" style="color:inherit;"><circle r="5" /></svg>
                  </button>
                  <button
                    id="ctx-norm-btn"
                    data-testid="context-usage-indicator"
                    aria-label="85% of the context window used"
                  >
                    <svg width="14" height="14"><circle r="5" /></svg>
                  </button>
                  <button data-testid="send-button">Send</button>
                </div>
              </div>
            </div>
          </div>

          <div data-testid="context-usage-panel" id="ctx-panel">
            <div id="ctx-title">Context Window</div>
            <div id="ctx-inst">Instructions and tools</div>
            <div id="ctx-free">Free</div>
            <div id="ctx-split"><span>42</span><span id="ctx-pct">% used</span><span>120K</span><span id="ctx-of"> of </span><span>1M</span><span id="ctx-toks"> tokens</span></div>
            <div id="ctx-compacted">Compacted since the last response; counts update after the next one.</div>
          </div>

          <div id="outside-free">Free</div>

          <div class="pdf-sdk-root" id="pdf-root">
            <span id="pdf-settings">Settings</span>
            <span id="pdf-manage">Manage</span>
          </div>

          <div id="misc-ui">
            <button id="review-more-rem">Show 200 more (1,240 remaining)</button>
            <button id="review-more-plain">Show 50 more</button>
            <button id="hover-more">Show more (12)</button>
            <span id="seasonal-lbl">Hide Seasonal Touches</span>
            <span id="privacy-lbl">Hide name and email</span>
            <span id="auto-runs-in">Runs in</span>
            <span id="auto-same">Same conversation each run</span>
            <span id="auto-new">New conversation each run</span>
            <span id="browser-manage">Manage</span>
            <span id="browser-loading">Loading cookies…</span>
          </div>
        </body>
      </html>`
    })
  );

  await page.goto('http://127.0.0.1:12345/c/test-238');
  await page.evaluate(
    runtimeSrc.replace('__AG_BOOT_PAYLOAD__', () =>
      JSON.stringify({
        version: '20261204-v7.0.0-eric.2',
        platform: 'darwin',
        enabled: true,
        preset: 'high-contrast',
        cssText: cssSrc,
        i18nDict,
        modules: {
          theme: true,
          themeColors: true,
          editorialCss: true,
          i18n: true,
          metrics: false,
          quota: false,
          contextMenu: false,
          deadlockHealer: false,
          zoomShortcuts: false
        }
      })
    )
  );
  await page.waitForTimeout(150);

  const res = await page.evaluate(() => {
    const cs = (id) => getComputedStyle(document.getElementById(id));
    const txt = (id) => document.getElementById(id).textContent;
    const attr = (id, a) => document.getElementById(id).getAttribute(a);
    return {
      snowBg: cs('snow-overlay').backgroundColor,
      snowBorderB: cs('snow-overlay').borderBottomWidth,
      cardTopLeft: cs('composer-card').borderTopLeftRadius,
      cardTopRight: cs('composer-card').borderTopRightRadius,
      hideSnowShadow: cs('hide-snow-btn').boxShadow,
      hideSnowColor: cs('hide-snow-btn').color,
      hideSnowOpacity: cs('hide-snow-btn').opacity,
      hideSnowText: txt('hide-snow-btn'),
      ctxWarnBtnColor: cs('ctx-warn-btn').color,
      ctxWarnSvgColor: cs('ctx-warn-svg').color,
      ctxWarnAria: attr('ctx-warn-btn', 'aria-label'),
      ctxNormAria: attr('ctx-norm-btn', 'aria-label'),
      pdfSettings: txt('pdf-settings'),
      pdfManage: txt('pdf-manage'),
      browserManage: txt('browser-manage'),
      modelBtn1: txt('model-btn-1').trim(),
      effHigh: txt('eff-high'),
      effMin: txt('eff-min'),
      effCtx: txt('eff-ctx'),
      effXhighCtx: txt('eff-xhigh-ctx'),
      ctxTitle: txt('ctx-title'),
      ctxInst: txt('ctx-inst'),
      ctxFree: txt('ctx-free'),
      ctxSplit: txt('ctx-split'),
      ctxCompacted: txt('ctx-compacted'),
      outsideFree: txt('outside-free'),
      reviewMoreRem: txt('review-more-rem'),
      reviewMorePlain: txt('review-more-plain'),
      hoverMore: txt('hover-more'),
      queuedLabel: txt('queued-label'),
      seasonalLbl: txt('seasonal-lbl'),
      privacyLbl: txt('privacy-lbl'),
      autoRunsIn: txt('auto-runs-in'),
      autoSame: txt('auto-same'),
      autoNew: txt('auto-new'),
      browserLoading: txt('browser-loading')
    };
  });

  // 1. Holiday snow overlay non-occluding + Hide snow button zero-shadow & uncorrupted color/opacity
  assert.equal(res.snowBg, 'rgba(0, 0, 0, 0)', 'holiday-snow-overlay must remain transparent');
  assert.equal(res.snowBorderB, '0px', 'holiday-snow-overlay must not get tray divider border');
  assert.equal(res.cardTopLeft, '20px', 'holiday-snow-overlay must not flatten composer-card top-left corner');
  assert.equal(res.cardTopRight, '20px', 'holiday-snow-overlay must not flatten composer-card top-right corner');
  assert.equal(res.hideSnowShadow, 'none', 'holiday-frost-dismiss-button must have zero box-shadow');
  assert.equal(res.hideSnowColor, 'rgb(30, 64, 175)', 'holiday-frost-dismiss-button must not have color overridden by composer tray rule');
  assert.equal(res.hideSnowOpacity, '0.85', 'holiday-frost-dismiss-button must not have opacity forced to 1');
  assert.equal(res.hideSnowText, '隐藏飘雪');

  // 2. Context usage indicator amber warning color + aria-label translations
  assert.equal(res.ctxWarnBtnColor, 'rgb(217, 164, 65)', 'context-usage-indicator .text-warning button preserves amber warning color');
  assert.equal(res.ctxWarnSvgColor, 'rgb(217, 164, 65)', 'context-usage-indicator .text-warning child SVG preserves amber warning color');
  assert.equal(res.ctxWarnAria, '上下文窗口已占用约 82%（自上次回复后已压缩）');
  assert.equal(res.ctxNormAria, '已使用 85% 的上下文窗口');

  // 3. .pdf-sdk-root i18n shield
  assert.equal(res.pdfSettings, 'Settings', '.pdf-sdk-root text must not be translated');
  assert.equal(res.pdfManage, 'Manage', '.pdf-sdk-root text must not be translated');
  assert.equal(res.browserManage, '管理', 'Manage outside .pdf-sdk-root translates normally');

  // 4. Model effort leading-space preservation & combined " High · 1M"
  assert.equal(res.effHigh, ' 高', 'leading space preserved on single-word effort');
  assert.equal(res.modelBtn1, 'Gemini 4 Neon 高');
  assert.equal(res.effMin, ' 最低');
  assert.equal(res.effCtx, ' 高 · 1M');
  assert.equal(res.effXhighCtx, ' 超高 · 200k');

  // 5. Context usage panel scoped translations & outside protection
  assert.equal(res.ctxTitle, '上下文窗口');
  assert.equal(res.ctxInst, '指令与工具');
  assert.equal(res.ctxFree, '空闲');
  assert.equal(res.ctxSplit, '42% 已用120K / 1M Token');
  assert.equal(res.ctxCompacted, '自上次回复后已压缩，计数将在下次回复后更新。');
  assert.equal(res.outsideFree, 'Free', 'Free outside context-usage-panel must not be translated');

  // 6. 2.38.0 dynamic regexes & core static strings
  assert.equal(res.reviewMoreRem, '再显示 200 项（剩余 1,240 项）');
  assert.equal(res.reviewMorePlain, '再显示 50 项');
  assert.equal(res.hoverMore, '展开更多 (12)');
  assert.equal(res.queuedLabel, '在当前工具调用结束后发送。');
  assert.equal(res.seasonalLbl, '隐藏季节彩蛋');
  assert.equal(res.privacyLbl, '隐藏姓名和邮箱');
  assert.equal(res.autoRunsIn, '运行于');
  assert.equal(res.autoSame, '每次在同一对话中运行');
  assert.equal(res.autoNew, '每次新建对话运行');
  assert.equal(res.browserLoading, '正在加载 Cookie…');

  // 7. Dark mode hover preserves .text-warning & Hide snow button colors
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-ag-theme-mode', 'dark');
    document.body.classList.add('dark');
    const darkStyle = document.getElementById('ag-custom-fonts-dark');
    if (darkStyle && darkStyle.sheet) darkStyle.sheet.disabled = false;
  });
  await page.locator('#ctx-warn-btn').hover();
  const darkHoverCtx = await page.evaluate(() => ({
    btn: getComputedStyle(document.getElementById('ctx-warn-btn')).color,
    svg: getComputedStyle(document.getElementById('ctx-warn-svg')).color
  }));
  assert.equal(darkHoverCtx.btn, 'rgb(217, 164, 65)', 'dark mode hover preserves context-usage-indicator amber warning color');
  assert.equal(darkHoverCtx.svg, 'rgb(217, 164, 65)', 'dark mode hover preserves context-usage-indicator SVG amber warning color');

  await page.locator('#hide-snow-btn').hover();
  const darkHoverSnow = await page.evaluate(() => getComputedStyle(document.getElementById('hide-snow-btn')).color);
  assert.equal(darkHoverSnow, 'rgb(30, 64, 175)', 'dark mode hover does not overwrite Hide snow button color');
});

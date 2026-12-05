import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const cssSrc = read('core/theme.css');
const runtimeSrc = read('core/runtime.js');
const daemonSrc = read('core/daemon.mjs');

function sliceBetween(src, startMarker, endMarker) {
  const s = src.indexOf(startMarker);
  assert.ok(s >= 0, `missing start marker: ${startMarker}`);
  const e = src.indexOf(endMarker, s);
  assert.ok(e > s, `missing end marker: ${endMarker}`);
  return src.slice(s, e);
}

test('native popover performance formatter handles speed, optional total time, cache hit tiers, empty fallback, and EN/ZH labels', () => {
  const perfCode = sliceBetween(
    runtimeSrc,
    '  const NP_RING_CIRCUM =',
    '  // 3.5.2 model-dispatch'
  );
  const ctx = vm.createContext({});
  vm.runInContext(
    `${perfCode}\nglobalThis.api = { normalizePerfData, getCacheHitTone, buildNativePerfSectionHtml };`,
    ctx
  );
  const { normalizePerfData, getCacheHitTone, buildNativePerfSectionHtml } = ctx.api;

  assert.equal(getCacheHitTone(92), 'good');
  assert.equal(getCacheHitTone(80), 'good');
  assert.equal(getCacheHitTone(79), 'warn');
  assert.equal(getCacheHitTone(50), 'warn');
  assert.equal(getCacheHitTone(49), 'crit');
  assert.equal(getCacheHitTone(0), 'crit');

  const norm = normalizePerfData({
    hasData: true,
    perf: { tps: 128.4, ttftSec: 1.2, totalSec: 4.5, cachePct: 86, sessionCachePct: 91 }
  });
  assert.deepEqual({ ...norm }, { tps: 128.4, ttftSec: 1.2, totalSec: 4.5, cachePct: 86, sessionCachePct: 91 });
  assert.equal(normalizePerfData({ hasData: false }), null);

  // Full ZH output
  const zhFull = buildNativePerfSectionHtml(norm, false);
  assert.match(zhFull, /<div class="ag-np-hdr">性能<\/div>/);
  assert.match(zhFull, /生成速度/);
  assert.match(zhFull, /128\.4 tok\/s/);
  assert.match(zhFull, /首字 1\.2s · 耗时 4\.5s/);
  assert.match(zhFull, /缓存命中/);
  assert.match(zhFull, /ag-np-tone-good">86%/);
  assert.match(zhFull, /ag-np-ring-good/);
  assert.match(zhFull, /会话均 91%/);

  // Missing totalSec -> shows only TTFT, no session avg -> omits sub row
  const zhTtftOnly = buildNativePerfSectionHtml(
    { tps: 42.0, ttftSec: 0.8, totalSec: null, cachePct: 62, sessionCachePct: null },
    false
  );
  assert.match(zhTtftOnly, /首字 0\.8s/);
  assert.doesNotMatch(zhTtftOnly, /耗时/);
  assert.match(zhTtftOnly, /ag-np-tone-warn">62%/);
  assert.doesNotMatch(zhTtftOnly, /会话均/);

  // Low cache (<50%) -> crit tone
  const zhCrit = buildNativePerfSectionHtml(
    { tps: 18.5, ttftSec: 2.1, totalSec: 9.0, cachePct: 35, sessionCachePct: 48 },
    false
  );
  assert.match(zhCrit, /ag-np-tone-crit">35%/);
  assert.match(zhCrit, /ag-np-ring-crit/);

  // Empty / no data -> gentle fallback + gray ring + em dash
  const zhEmpty = buildNativePerfSectionHtml(null, false);
  assert.match(zhEmpty, /暂无本轮数据/);
  assert.match(zhEmpty, /ag-np-val--empty">—<\/span>/);
  assert.match(zhEmpty, /ag-np-ring--empty/);
  assert.doesNotMatch(zhEmpty, /ag-np-ring-fill/);

  // English mode
  const enFull = buildNativePerfSectionHtml(norm, true);
  assert.match(enFull, />Performance</);
  assert.match(enFull, />Speed</);
  assert.match(enFull, /TTFT 1\.2s · Total 4\.5s/);
  assert.match(enFull, />Cache hit</);
  assert.match(enFull, /Session avg 91%/);
});

test('native popover CSS & runtime invariants: zero #FFFFFF, zero :has(), zero box-shadow, Fiber quota polling removed, quota defaults false', () => {
  const partIvCss = sliceBetween(
    cssSrc,
    '/* __AG_CORE_WIDGETS_CSS_START__ */',
    '/* __AG_TOKEN_ANALYTICS_CSS_START__ */'
  ).replace(/\/\*[\s\S]*?\*\//g, '');

  assert.ok(!/#FFFFFF\b/i.test(partIvCss), 'PART IV CSS must not contain #FFFFFF');
  assert.ok(!/:has\(/i.test(partIvCss), 'PART IV CSS must not use :has()');
  assert.ok(!/box-shadow\s*:\s*(?!\s*none\b)/i.test(partIvCss), 'PART IV CSS must stay flat without drop shadows');
  assert.ok(partIvCss.includes('[data-ag-ctx-popover-scroll="1"]'), 'must widen context popover scroll height via attribute');
  assert.ok(partIvCss.includes('max-height: min(580px, 78vh)'), 'context popover height should fit all 3 sections without scrolling');
  assert.ok(partIvCss.includes('.ag-native-perf-sec'));
  assert.ok(partIvCss.includes('.ag-ext-cli-pill'));
  assert.ok(partIvCss.includes('#ag-ext-cli-tooltip'));

  assert.doesNotMatch(runtimeSrc, /retrieveUserQuotaSummary|findQuotaService/, 'background React Fiber quota polling must be removed');
  assert.match(daemonSrc, /quota:\s*false/, 'daemon default modules.quota must be false');
});

test('runtime injects Style-1 Performance section into native AGY 2.38.0 context popover (idempotent, tail-anchored, light/dark colors, widened height, multi-pane, EN/ZH, no Fiber calls, clean teardown)', async (t) => {
  const { chromium } = require('playwright');
  const macChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (fs.existsSync(macChrome) ? macChrome : fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    headless: true
  });
  t.after(() => browser.close());

  const cidA = '11111111-2222-4333-8444-555555555551';
  const cidB = '11111111-2222-4333-8444-555555555552';
  const cidC = '11111111-2222-4333-8444-555555555553';

  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  await page.route('**/*', (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><html><head><title>Antigravity</title><style>
        :root {
          --spacing: 0.25rem;
          --text-sm: calc(0.75rem * var(--app-font-scale, 1) + var(--app-mobile-font-offset, 0rem));
          --text-sm--line-height: calc(1 / 0.75);
          --color-green-500: #63984f;
          --color-green-600: #4e7c3d;
          --color-yellow-500: #f0b100;
          --color-yellow-600: #d08700;
          --color-red-500: #de5555;
          --color-red-600: #cb3d3d;
        }
        *, ::before, ::after { box-sizing: border-box; }
        .max-h-96 { max-height: 384px; overflow-y: auto; }
        .w-80 { width: 320px; }
        .w-full { width: 100%; }
        .flex { display: flex; }
        .flex-col { flex-direction: column; }
        .grid { display: grid; }
        .grid-cols-usage { grid-template-columns: minmax(0, 1fr) auto; }
        .items-center { align-items: center; }
        .justify-between { justify-content: space-between; }
        .justify-end { justify-content: flex-end; }
        .gap-px { gap: 1px; }
        .gap-1 { gap: calc(var(--spacing) * 1); }
        .gap-1\\.5 { gap: calc(var(--spacing) * 1.5); }
        .gap-x-3 { column-gap: calc(var(--spacing) * 3); }
        .px-1 { padding-inline: calc(var(--spacing) * 1); }
        .py-2 { padding-block: calc(var(--spacing) * 2); }
        .px-2 { padding-inline: calc(var(--spacing) * 2); }
        .py-1 { padding-block: calc(var(--spacing) * 1); }
        .pb-1 { padding-bottom: calc(var(--spacing) * 1); }
        .p-3 { padding: calc(var(--spacing) * 3); }
        .text-sm { font-size: var(--text-sm); line-height: var(--text-sm--line-height); }
        .font-medium { font-weight: var(--font-weight-medium, 500); }
        .text-muted-foreground { color: var(--muted-foreground); }
        .border-t { border-top-width: 1px; border-top-style: solid; }
        .border-border { border-color: var(--border); }
        .col-span-2 { grid-column: span 2 / span 2; }
        .w-4 { width: calc(var(--spacing) * 4); }
        .h-4 { height: calc(var(--spacing) * 4); }
        .rounded-full { border-radius: 9999px; }
        .stroke-green-500 { stroke: var(--color-green-500); }
        .dark .dark\\:stroke-green-600 { stroke: var(--color-green-600); }
      </style></head><body data-agy-theme="1">
        <section data-pane-id="pane-a" data-testid="conversation-view" data-cascade-id="${cidA}">
          <div id="antigravity.agentSidePanelInputBox" style="width: 560px;">
            <div class="agy-composer-footer" style="display:flex;justify-content:space-between;">
              <div><button type="button" data-testid="model-selector-trigger">Gemini 4 Neon</button></div>
              <div>
                <button type="button" id="ind-a" data-testid="context-usage-indicator">ctxA</button>
                <button type="button" data-testid="send-button">Send</button>
              </div>
            </div>
          </div>
        </section>
        <section data-pane-id="pane-b" data-testid="conversation-view" data-cascade-id="${cidB}">
          <div id="antigravity.agentSidePanelInputBox" style="width: 560px;">
            <div class="agy-composer-footer" style="display:flex;justify-content:space-between;">
              <div><button type="button" data-testid="model-selector-trigger">Claude Opus</button></div>
              <div>
                <button type="button" id="ind-b" data-testid="context-usage-indicator">ctxB</button>
                <button type="button" data-testid="send-button">Send</button>
              </div>
            </div>
          </div>
        </section>
        <section data-pane-id="pane-c" data-testid="conversation-view" data-cascade-id="${cidC}">
          <div id="antigravity.agentSidePanelInputBox" style="width: 560px;">
            <div class="agy-composer-footer" style="display:flex;justify-content:space-between;">
              <div><button type="button" data-testid="model-selector-trigger">Model C</button></div>
              <div>
                <button type="button" id="ind-c" data-testid="context-usage-indicator">ctxC</button>
                <button type="button" data-testid="send-button">Send</button>
              </div>
            </div>
          </div>
        </section>
      </body></html>`
    })
  );

  await page.goto(`http://127.0.0.1:41998/c/${cidA}+${cidB}+${cidC}?focused=${cidB}`);

  // Attach mock Fiber with retrieveUserQuotaSummary to prove it is NEVER invoked even if legacy config has quota: true
  await page.evaluate(() => {
    window.__mockQuotaCalls = 0;
    window.__metricsRequests = [];
    window.__agRequestMetrics = (json) => window.__metricsRequests.push(json);
    const svc = {
      retrieveUserQuotaSummary: async () => {
        window.__mockQuotaCalls += 1;
        return { response: { groups: [] } };
      }
    };
    const btn = document.querySelector('[data-testid="model-selector-trigger"]');
    btn.__reactFiber$test = { return: { memoizedProps: { value: svc } } };

    window.__mountNativePopover = (withQuota = true) => {
      document.getElementById('mock-portal')?.remove();
      const portal = document.createElement('div');
      portal.id = 'mock-portal';
      portal.innerHTML = `<div data-popover-popup="" role="dialog" class="agy-overlay w-80 !p-0">
        <div id="mock-scroll" class="overflow-y-auto overscroll-y-none w-full max-h-96 flex flex-col gap-px scrollbar-none">
          <div data-testid="context-usage-panel" class="flex flex-col gap-2 p-3 text-sm">
            <div>Context Window</div><div>42% used</div>
          </div>
          ${withQuota ? `<div id="mock-quota-wrap" class="border-t border-border px-1 py-2">
            <div data-testid="model-quota-panel" class="flex flex-col">
              <div id="mock-usage-hdr" class="flex items-center justify-between px-2 pb-1 text-sm font-medium text-muted-foreground"><span>用量</span></div>
              <div class="flex flex-col gap-1">
                <div class="flex flex-col gap-px">
                  <div id="mock-usage-row" class="grid grid-cols-usage items-center gap-x-3 px-2 py-1 text-sm">
                    <span id="mock-usage-lbl" class="text-muted-foreground">每周限额</span>
                    <span class="flex items-center justify-end gap-1.5">
                      <span id="mock-usage-val" class="text-muted-foreground">39% 剩余</span>
                      <div id="mock-usage-ring" class="rounded-full flex items-center w-4 h-4">
                        <svg viewBox="0 0 32 32" class="w-4 h-4"><circle data-testid="quota-progress-circle" cx="16" cy="16" r="13" fill="transparent" class="stroke-green-500 dark:stroke-green-600" stroke-width="4"/></svg>
                      </div>
                    </span>
                    <span id="mock-usage-sub" class="col-span-2 text-muted-foreground">2 天 20 小时后重置</span>
                  </div>
                </div>
              </div>
            </div>
          </div>` : ''}
        </div>
      </div>`;
      document.body.appendChild(portal);
    };
  });

  const bootPayload = {
    version: '20261205-v6.1.7-eric.2',
    platform: 'darwin',
    enabled: true,
    preset: 'high-contrast',
    installedLocale: 'zh-CN',
    cssText: cssSrc,
    i18nDict: {},
    // Legacy user/config.json with quota: true must remain tolerated without errors or Fiber calls
    modules: { theme: true, i18n: true, metrics: true, quota: true, externalCliStatus: true, tokenAnalytics: false, deadlockHealer: false, zoomShortcuts: false }
  };

  await page.evaluate(
    ({ src, payload }) => {
      const fn = new Function(src.replace('__AG_BOOT_PAYLOAD__', () => JSON.stringify(payload)));
      fn();
    },
    { src: runtimeSrc, payload: bootPayload }
  );

  // 1) Legacy bottom pill must not exist & zero Fiber quota calls
  assert.equal(await page.locator('#ag-live-metrics-pill, .ag-live-metrics-pill').count(), 0);
  assert.equal(await page.locator('[data-ag-ext-cli-pill="1"]').count(), 0, 'idle external CLI must take 0 DOM');
  assert.equal(await page.evaluate(() => window.__mockQuotaCalls), 0, 'Fiber retrieveUserQuotaSummary must never be called');
  assert.equal(await page.evaluate(() => window.__ag_ctx_popover_ext_ready), true);

  // Seed structured perf metrics for pane A (good >=80%) and pane B (warn 50-79%, no totalSec); pane C has no data
  await page.evaluate(
    ({ a, b }) => {
      window.__ag_render_metrics({
        cascadeId: a,
        hasData: true,
        dbFound: true,
        perf: { tps: 128.4, ttftSec: 1.2, totalSec: 4.5, cachePct: 86, sessionCachePct: 91 }
      });
      window.__ag_render_metrics({
        cascadeId: b,
        hasData: true,
        dbFound: true,
        perf: { tps: 54.0, ttftSec: 0.9, totalSec: null, cachePct: 62, sessionCachePct: null }
      });
    },
    { a: cidA, b: cidB }
  );

  // 2) Click pane A indicator (even though focused query param is B) -> open portal -> verifies multi-pane match, tail position, widened height, light colors
  await page.locator('#ind-a').click();
  await page.evaluate(() => window.__mountNativePopover(true));
  await page.waitForSelector('[data-ag-native-ctx-ext="1"]');

  const stateA = await page.evaluate(() => {
    const scroll = document.getElementById('mock-scroll');
    const sec = scroll.querySelector('[data-ag-native-ctx-ext="1"]');
    const children = Array.from(scroll.children);
    const fill = sec.querySelector('.ag-np-ring-fill');
    const usageRing = document.querySelector('[data-testid="quota-progress-circle"]');
    const pickTypo = (el) => {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        fontFamily: cs.fontFamily,
        fontSize: cs.fontSize,
        lineHeight: cs.lineHeight,
        fontWeight: cs.fontWeight,
        color: cs.color,
        left: Math.round(r.left),
        right: Math.round(r.right)
      };
    };
    return {
      count: document.querySelectorAll('[data-ag-native-ctx-ext="1"]').length,
      isLastChild: children[children.length - 1] === sec,
      indexOfPanel: children.findIndex((c) => c.getAttribute('data-testid') === 'context-usage-panel'),
      indexOfQuota: children.findIndex((c) => c.id === 'mock-quota-wrap'),
      indexOfPerf: children.indexOf(sec),
      scrollAttr: scroll.getAttribute('data-ag-ctx-popover-scroll'),
      scrollMaxHeight: getComputedStyle(scroll).maxHeight,
      noI18n: sec.getAttribute('data-ag-no-i18n'),
      cid: sec.getAttribute('data-ag-cascade-id'),
      text: sec.textContent,
      fillTone: fill?.getAttribute('data-ag-cache-tone'),
      fillStroke: fill ? getComputedStyle(fill).stroke : '',
      usageRingStroke: usageRing ? getComputedStyle(usageRing).stroke : '',
      usageRingRect: document.getElementById('mock-usage-ring').getBoundingClientRect(),
      perfRingRect: sec.querySelector('.ag-np-ring').getBoundingClientRect(),
      usageHdr: pickTypo(document.getElementById('mock-usage-hdr')),
      perfHdr: pickTypo(sec.querySelector('.ag-np-hdr')),
      usageLbl: pickTypo(document.getElementById('mock-usage-lbl')),
      perfLbl: pickTypo(sec.querySelector('[data-ag-np-row="speed"] .ag-np-lbl')),
      perfCacheLbl: pickTypo(sec.querySelector('[data-ag-np-row="cache"] .ag-np-lbl')),
      bodyFgColor: getComputedStyle(document.body).color,
      usageVal: pickTypo(document.getElementById('mock-usage-val')),
      perfSpeedVal: pickTypo(sec.querySelector('[data-ag-np-row="speed"] .ag-np-val')),
      perfCacheVal: pickTypo(sec.querySelector('[data-ag-np-row="cache"] .ag-np-val')),
      usageSub: pickTypo(document.getElementById('mock-usage-sub')),
      perfSub: pickTypo(sec.querySelector('[data-ag-np-row="speed"] .ag-np-sub')),
      boxShadow: getComputedStyle(sec).boxShadow
    };
  });
  assert.equal(stateA.count, 1);
  assert.equal(stateA.isLastChild, true, 'perf section must stay strictly at tail after [Nyd, Blc]');
  assert.ok(stateA.indexOfPanel < stateA.indexOfQuota && stateA.indexOfQuota < stateA.indexOfPerf);
  assert.equal(stateA.scrollAttr, '1');
  assert.equal(stateA.scrollMaxHeight, '580px', 'context popover scroll container max-height widened from 384px');
  assert.equal(stateA.noI18n, '1');
  assert.equal(stateA.cid, cidA);
  assert.match(stateA.text, /性能/);
  assert.match(stateA.text, /生成速度.*128\.4 tok\/s.*首字 1\.2s · 耗时 4\.5s/);
  assert.match(stateA.text, /缓存命中.*86%.*会话均 91%/);
  assert.equal(stateA.fillTone, 'good');
  assert.equal(stateA.fillStroke, 'rgb(99, 152, 79)'); // #63984f matches AGY stroke-green-500
  assert.equal(stateA.fillStroke, stateA.usageRingStroke, 'healthy perf ring stroke must exactly match official quota-progress-circle');
  assert.equal(Math.round(stateA.perfRingRect.width), Math.round(stateA.usageRingRect.width));
  assert.equal(Math.round(stateA.perfRingRect.right), Math.round(stateA.usageRingRect.right), 'perf ring right edge must align vertically with usage ring');
  for (const prop of ['fontFamily', 'fontSize', 'lineHeight', 'fontWeight', 'color', 'left']) {
    assert.equal(stateA.perfHdr[prop], stateA.usageHdr[prop], `header ${prop} must match Usage`);
    assert.equal(stateA.perfSub[prop], stateA.usageSub[prop], `subtext ${prop} must match Resets subtext`);
  }
  for (const prop of ['fontFamily', 'fontSize', 'lineHeight', 'fontWeight', 'left']) {
    assert.equal(stateA.perfLbl[prop], stateA.usageLbl[prop], `speed row label ${prop} must match Usage row`);
    assert.equal(stateA.perfCacheLbl[prop], stateA.usageLbl[prop], `cache row label ${prop} must match Usage row`);
  }
  assert.equal(stateA.perfLbl.color, 'rgb(20, 20, 19)', 'light speed row label must use primary foreground #141413');
  assert.equal(stateA.perfCacheLbl.color, 'rgb(20, 20, 19)', 'light cache row label must use primary foreground #141413');
  assert.equal(stateA.perfLbl.color, stateA.bodyFgColor, 'row label color must match primary foreground');
  for (const prop of ['fontFamily', 'fontSize', 'lineHeight', 'fontWeight', 'color']) {
    assert.equal(stateA.perfSpeedVal[prop], stateA.usageVal[prop], `speed value ${prop} must match Usage value`);
    assert.equal(stateA.perfCacheVal[prop], stateA.usageVal[prop], `healthy cache value ${prop} must stay neutral muted like Usage value`);
  }
  assert.equal(stateA.perfHdr.fontSize, '12px');
  assert.equal(stateA.perfHdr.lineHeight, '16px');
  assert.equal(stateA.boxShadow, 'none');

  // 3) Simulate React asynchronously appending another sibling inside scroll container -> tail observer moves perf back to end without duplicating
  await page.evaluate(() => {
    const scroll = document.getElementById('mock-scroll');
    const asyncReactChild = document.createElement('div');
    asyncReactChild.id = 'async-quota-update';
    scroll.appendChild(asyncReactChild);
  });
  await page.waitForFunction(() => {
    const scroll = document.getElementById('mock-scroll');
    return scroll.lastElementChild?.getAttribute('data-ag-native-ctx-ext') === '1';
  });
  assert.equal(await page.locator('[data-ag-native-ctx-ext="1"]').count(), 1);

  // 4) Close popover, click pane B indicator -> mount new popover -> shows pane B warn tone (62%) and TTFT-only subtext
  await page.evaluate(() => document.getElementById('mock-portal')?.remove());
  await page.locator('#ind-b').click();
  await page.evaluate(() => window.__mountNativePopover(true));
  await page.waitForSelector('[data-ag-native-ctx-ext="1"]');

  const stateB = await page.evaluate(() => {
    const sec = document.querySelector('[data-ag-native-ctx-ext="1"]');
    const fill = sec.querySelector('.ag-np-ring-fill');
    const val = sec.querySelector('[data-ag-np-row="cache"] .ag-np-val');
    return {
      cid: sec.getAttribute('data-ag-cascade-id'),
      text: sec.textContent,
      tone: fill?.getAttribute('data-ag-cache-tone'),
      stroke: fill ? getComputedStyle(fill).stroke : '',
      valColor: val ? getComputedStyle(val).color : ''
    };
  });
  assert.equal(stateB.cid, cidB);
  assert.match(stateB.text, /54\.0 tok\/s/);
  assert.match(stateB.text, /首字 0\.9s/);
  assert.doesNotMatch(stateB.text, /耗时/);
  assert.equal(stateB.tone, 'warn');
  assert.equal(stateB.stroke, 'rgb(240, 177, 0)'); // #f0b100 matches AGY stroke-yellow-500
  assert.equal(stateB.valColor, 'rgb(159, 107, 25)'); // --warning #9F6B19 light warn text

  // 5) Live update to low cache (<50% crit) + Dark Slate theme color verification + EN live switch
  await page.evaluate((b) => {
    document.documentElement.setAttribute('data-ag-theme-mode', 'dark');
    document.body.classList.add('dark');
    window.__ag_render_metrics({
      cascadeId: b,
      hasData: true,
      dbFound: true,
      perf: { tps: 22.3, ttftSec: 1.5, totalSec: 6.2, cachePct: 35, sessionCachePct: 44 }
    });
  }, cidB);

  const darkCrit = await page.evaluate(() => {
    const sec = document.querySelector('[data-ag-native-ctx-ext="1"]');
    const fill = sec.querySelector('.ag-np-ring-fill');
    const val = sec.querySelector('[data-ag-np-row="cache"] .ag-np-val');
    const speedLbl = sec.querySelector('[data-ag-np-row="speed"] .ag-np-lbl');
    const cacheLbl = sec.querySelector('[data-ag-np-row="cache"] .ag-np-lbl');
    return {
      text: sec.textContent,
      tone: fill?.getAttribute('data-ag-cache-tone'),
      stroke: fill ? getComputedStyle(fill).stroke : '',
      valColor: val ? getComputedStyle(val).color : '',
      speedLblColor: speedLbl ? getComputedStyle(speedLbl).color : '',
      cacheLblColor: cacheLbl ? getComputedStyle(cacheLbl).color : ''
    };
  });
  assert.equal(darkCrit.tone, 'crit');
  assert.equal(darkCrit.stroke, 'rgb(203, 61, 61)'); // #cb3d3d matches AGY dark:stroke-red-600
  assert.equal(darkCrit.valColor, 'rgb(217, 96, 85)'); // --error #D96055 dark crit text
  assert.equal(darkCrit.speedLblColor, 'rgb(250, 249, 245)', 'dark speed row label must adapt to primary foreground #FAF9F5');
  assert.equal(darkCrit.cacheLblColor, 'rgb(250, 249, 245)', 'dark cache row label must adapt to primary foreground #FAF9F5');

  await page.evaluate(() => window.__ag_set_host_ui_lang('en'));
  const enText = await page.locator('[data-ag-native-ctx-ext="1"]').textContent();
  assert.match(enText, /Performance/);
  assert.match(enText, /Speed.*22\.3 tok\/s.*TTFT 1\.5s · Total 6\.2s/);
  assert.match(enText, /Cache hit.*35%.*Session avg 44%/);

  // 6) Pane C (no data) -> gentle fallback & gray ring without colored fill
  await page.evaluate(() => {
    window.__ag_set_host_ui_lang('target');
    document.getElementById('mock-portal')?.remove();
  });
  await page.locator('#ind-c').click();
  await page.evaluate(() => window.__mountNativePopover(false));
  await page.waitForSelector('[data-ag-native-ctx-ext="1"]');
  const stateC = await page.evaluate(() => {
    const sec = document.querySelector('[data-ag-native-ctx-ext="1"]');
    return {
      text: sec.textContent,
      hasEmptyRing: !!sec.querySelector('.ag-np-ring--empty'),
      hasColoredFill: !!sec.querySelector('.ag-np-ring-fill')
    };
  });
  assert.match(stateC.text, /暂无本轮数据/);
  assert.equal(stateC.hasEmptyRing, true);
  assert.equal(stateC.hasColoredFill, false);

  // 7) Clean teardown when enabled: false
  await page.evaluate(
    ({ src, payload }) => {
      const fn = new Function(src.replace('__AG_BOOT_PAYLOAD__', () => JSON.stringify(payload)));
      fn();
    },
    { src: runtimeSrc, payload: { ...bootPayload, enabled: false } }
  );
  assert.equal(await page.locator('[data-ag-native-ctx-ext="1"]').count(), 0);
  assert.equal(await page.locator('[data-ag-ctx-popover-scroll="1"]').count(), 0);
  assert.equal(await page.evaluate(() => window.__ag_ctx_popover_ext_ready), false);
  assert.equal(await page.evaluate(() => window.__mockQuotaCalls), 0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { EventEmitter } from 'node:events';
import { chromium } from 'playwright';

const root = path.resolve(new URL('..', import.meta.url).pathname);
const daemonSrc = fs.readFileSync(path.join(root, 'core/daemon.mjs'), 'utf8');
const runtimeSrc = fs.readFileSync(path.join(root, 'core/runtime.js'), 'utf8');
const cssSrc = fs.readFileSync(path.join(root, 'core/theme.css'), 'utf8');
const dict = JSON.parse(fs.readFileSync(path.join(root, 'core/i18n.json'), 'utf8'));

function encodeVarint(n) {
  let v = BigInt(n);
  const out = [];
  do {
    let b = Number(v & 0x7fn);
    v >>= 7n;
    if (v > 0n) b |= 0x80;
    out.push(b);
  } while (v > 0n);
  return Buffer.from(out);
}
function pbVarint(field, val) {
  return Buffer.concat([encodeVarint((field << 3) | 0), encodeVarint(val)]);
}
function pbBytes(field, bufOrStr) {
  const b = Buffer.isBuffer(bufOrStr) ? bufOrStr : Buffer.from(String(bufOrStr), 'utf8');
  return Buffer.concat([encodeVarint((field << 3) | 2), encodeVarint(b.length), b]);
}
function sliceBetween(src, a, b) {
  const i = src.indexOf(a);
  assert.ok(i >= 0, `missing start marker: ${a}`);
  const j = src.indexOf(b, i);
  assert.ok(j > i, `missing end marker: ${b}`);
  return src.slice(i, j);
}

test('v553 CSS adapts 2.34.0 browser holes, file inline-pills, and removes trailing wildcards', () => {
  assert.ok(cssSrc.includes(':not([data-has-three-layer-browser-hole="true"])'));
  assert.ok(cssSrc.includes('[data-main-content-body]:not([data-has-browser-hole="true"])::after'));
  assert.ok(!cssSrc.includes(':not(:has([data-browser-hole="true"]))'));
  assert.ok(cssSrc.includes('[data-uri^="file:"]'));
  assert.ok(cssSrc.includes('.inline-pill:not([data-uri^="file:"]):not([data-uri^="vscode-"])'));

  for (const forbidden of [
    'pre *,',
    '[class*="group/file-title"] *,',
    '.agy-send-button) * {',
    '[class*="opacity-0"] *'
  ]) {
    assert.ok(!cssSrc.includes(forbidden), `unexpected wildcard selector: ${forbidden}`);
  }
});

test('v553 i18n adds 80 entries with unified terminology, ellipsis fallback, effortless model labels, and Quote/Comment context guards', () => {
  assert.ok(Object.keys(dict).length >= 2764);
  assert.equal(dict['Where each worker is, by thread'], '按任务组查看各成员当前位置');
  assert.equal(dict['Cannot promote during Battle Mode — end the battle first'], '对战模式进行中无法转为独立对话，请先结束当前对战');
  assert.equal(
    dict['Neon that may offload routine steps to Hydrogen. Same Neon-level quality, fewer tokens used.'],
    'Neon 模型，可将常规步骤分流到 Hydrogen 执行。保持 Neon 同等质量，消耗更少 Token。'
  );
  assert.equal(dict.Comment, undefined);
  assert.equal(dict.Quote, undefined);

  const lookupCode =
    sliceBetween(runtimeSrc, '  const SWARM_FRAME_ONLY_DICT =', '  let scanBodyFn = null;') +
    '\n' +
    sliceBetween(runtimeSrc, '    const RE_HAS_CJK =', '    function translateTextNode(node)');
  const ctx = vm.createContext({
    IS_SWARM_PLUGIN_FRAME: false,
    DICT: dict,
    DICT_APOS: new Map(),
    DICT_CI: new Map(Object.entries(dict).map(([k, v]) => [k.toLowerCase(), v])),
    RE_CURLY_APOS: /[\u2018\u2019]/g,
    EXCLUDE_SELECTOR: 'code',
    TEXT_IMMUTABLE_EXCLUDE_SELECTOR: 'code',
    MARKDOWN_ATTR_EXCLUDE_SELECTOR: 'code',
    FORM_ATTR_EXCLUDE_SELECTOR: 'code',
    immutableTextExclCache: new WeakMap(),
    immutableContainerExclCache: new WeakMap(),
    isFormAttrTarget: () => false
  });
  vm.runInContext(`${lookupCode}\nglobalThis.api={dictLookup,computeTextTranslation};`, ctx);

  // Ellipsis bidirectional fallback: dict has "...", lookup with "…" succeeds
  assert.equal(ctx.api.dictLookup('Tell the agent what to do instead\u2026'), '告诉 Agent 改用什么方式执行…');
  assert.equal(ctx.api.dictLookup('Tell the agent what to do instead...'), '告诉 Agent 改用什么方式执行…');

  // Unparenthesized 2.34.0 model effort suffix inside selector/button context vs plain text
  const menuEl = { closest: (sel) => (sel.includes('[role="menuitem"]') ? {} : null) };
  const plainEl = { closest: () => null };
  assert.equal(ctx.api.computeTextTranslation('Gemini 4 Neon Extra High', menuEl), 'Gemini 4 Neon · 超高');
  assert.equal(ctx.api.computeTextTranslation('Gemini 4 Neon Extra High', plainEl), null);
  assert.equal(ctx.api.computeTextTranslation('Gemini 4 Neon (High)', plainEl), 'Gemini 4 Neon (高)');

  // Quote & Comment context guard
  const btnEl = { closest: (sel) => (sel.includes('button') ? {} : null) };
  assert.equal(ctx.api.computeTextTranslation('Comment', btnEl), '评论');
  assert.equal(ctx.api.computeTextTranslation('Quote', btnEl), '引用');
  assert.equal(ctx.api.computeTextTranslation('Comment', plainEl), null);
  assert.equal(ctx.api.computeTextTranslation('Quote', plainEl), null);
});

test('v553 daemon skips /json/list on BrowserWatcher fast path and keeps zero injected Token Analytics in core', async () => {
  assert.ok(!cssSrc.includes('#ag-token-analytics-panel'));
  assert.ok(!runtimeSrc.includes('TA_SCENARIO_META') && !runtimeSrc.includes('taComputeViewModel'));

  // BrowserWatcher online fast path skips HTTP /json/list on non-heartbeat ticks
  let listCalls = 0;
  let metricsSyncCalls = 0;
  const http = {
    get(opts, cb) {
      if (opts.path === '/json/list') listCalls += 1;
      const req = new EventEmitter();
      req.destroy = () => {};
      queueMicrotask(() => {
        const res = new EventEmitter();
        res.statusCode = 200;
        res.resume = () => {};
        cb(res);
        res.emit('data', '[]');
        res.emit('end');
      });
      return req;
    }
  };
  class FakeWS {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSED = 3;
    readyState = 1;
    addEventListener() {}
    close() { this.readyState = 3; }
    send() {}
  }

  const daemonSlice = sliceBetween(daemonSrc, 'const attachedTargets =', '\nconsole.log(');
  const ctx = vm.createContext({
    URL,
    http,
    WebSocket: FakeWS,
    activeConfig: {
      enabled: true,
      modules: { metrics: true, cdpEventDiscovery: true },
      allowedOrigins: ['http://localhost', 'plugin://swarm--'],
      endpoints: [{ channel: 'stable', portFile: '/port-stable', fallbackPort: 9222, channelInstalled: true }]
    },
    DatabaseSync: null,
    SAFE_MODE: false,
    RUN_ONCE: false,
    cachedInjectScript: 'PAGE_INJECT',
    cachedIframeInjectScript: 'IFRAME_INJECT',
    cachedPatchVersion: 'v553-test',
    rebuildBundleIfNeeded: () => false,
    console: { log() {}, error() {} },
    Date: { now: () => 900000 },
    fs: { readFileSync: () => '9555\n/devtools/browser/ag\n' },
    setTimeout,
    clearTimeout
  });
  vm.runInContext(`${daemonSlice}\nglobalThis.api={sync,browserWatchers,attachedTargets};`, ctx);

  // Tick 1 is heartbeat (1 % 6 === 1) -> full scan
  await ctx.api.sync();
  assert.equal(listCalls, 1);

  // Re-populate live BrowserWatcher and confirmed page + iframe, then run Tick 2 (non-heartbeat fast path)
  ctx.api.browserWatchers.set('stable:9555', { ws: new FakeWS(), port: 9555, channel: 'stable' });
  ctx.api.attachedTargets.set('p1', {
    ws: new FakeWS(),
    type: 'page',
    hostConfirmed: true,
    endpoint: { channel: 'stable' },
    syncMetricsForSession: async () => { metricsSyncCalls += 1; }
  });
  ctx.api.attachedTargets.set('f1', {
    ws: new FakeWS(),
    type: 'iframe',
    hostConfirmed: true,
    endpoint: { channel: 'stable' },
    send: async () => null,
    syncMetricsForSession: async () => { throw new Error('iframe must not sync metrics'); }
  });
  await ctx.api.sync();
  assert.equal(listCalls, 1, 'non-heartbeat tick skipped /json/list HTTP poll');
  assert.equal(metricsSyncCalls, 1, 'fast path synced confirmed page metrics without touching iframe');
});

test('v553 runtime isolates file inline-pills, translates UI Quote/Comment, and mounts/unmounts Token Analytics tab in Settings modal', async () => {
  const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_PATH || (fs.existsSync(chromePath) ? chromePath : undefined)
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
    await page.setContent(`<!doctype html><html><body data-agy-theme="light">
      <div id="antigravity.agentSidePanelInputBox"></div>
      <div id="content">
        <button class="inline-pill" id="file-pill" data-uri="file:///Users/eric/Quote.ts"><span class="select-text">Quote</span></button>
        <button class="inline-pill" id="ui-pill"><span class="select-text">Quote</span></button>
        <button id="comment-btn">Comment</button>
        <span id="plain-quote">Quote</span>
      </div>
      <div class="settings-modal-backdrop">
        <div class="settings-modal-container" style="width:960px;height:680px;display:flex;">
          <div data-testid="settings-sidebar" style="width:220px;">
            <div class="nav-list">
              <div class="group/nav-item"><button data-testid="settings-nav-item-General" class="bg-sidebar-secondary">General</button></div>
            </div>
          </div>
          <div style="flex:1;position:relative;">
            <div class="overflow-auto" id="native-scroll">Native Settings Content</div>
          </div>
        </div>
      </div>
    </body></html>`);

    const boot = {
      version: '20261121-v5.5.3-eric.1',
      platform: 'darwin',
      enabled: true,
      preset: 'high-contrast',
      cssText: cssSrc,
      customCss: '',
      themeVars: {},
      i18nDict: dict,
      modules: { i18n: true, metrics: false, customCss: false, customJs: false },
      selectors: {},
      config: { enabled: true, preset: 'high-contrast', modules: { i18n: true, metrics: false } },
      customJs: ''
    };
    const injected = runtimeSrc.replace('})(__AG_BOOT_PAYLOAD__);', () => `})(${JSON.stringify(boot)});`);

    await page.evaluate(injected);
    await page.waitForTimeout(80);

    // File inline-pill stays untranslated & mono; UI inline-pill & Comment button translate & stay sans; plain Quote stays untranslated
    const uiCheck = await page.evaluate(() => ({
      fileText: document.querySelector('#file-pill .select-text').textContent,
      fileFont: getComputedStyle(document.querySelector('#file-pill .select-text')).fontFamily,
      uiPillText: document.querySelector('#ui-pill .select-text').textContent,
      uiPillFont: getComputedStyle(document.querySelector('#ui-pill .select-text')).fontFamily,
      commentText: document.querySelector('#comment-btn').textContent,
      plainQuote: document.querySelector('#plain-quote').textContent,
      hasNavBtn: Boolean(document.getElementById('ag-token-nav-btn')),
      hasPanel: Boolean(document.getElementById('ag-token-analytics-panel'))
    }));
    assert.equal(uiCheck.fileText, 'Quote');
    assert.ok(uiCheck.fileFont.includes('Anthropic Mono'), uiCheck.fileFont);
    assert.equal(uiCheck.uiPillText, '引用');
    assert.ok(uiCheck.uiPillFont.includes('Anthropic Sans'), uiCheck.uiPillFont);
    assert.equal(uiCheck.commentText, '评论');
    assert.equal(uiCheck.plainQuote, 'Quote');
    assert.equal(uiCheck.hasNavBtn, false);
    assert.equal(uiCheck.hasPanel, false);
  } finally {
    await browser.close();
  }
});

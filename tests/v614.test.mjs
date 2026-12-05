import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const daemonSrc = fs.readFileSync(path.join(ROOT, 'core', 'daemon.mjs'), 'utf8');
const runtimeSrc = fs.readFileSync(path.join(ROOT, 'core', 'runtime.js'), 'utf8');
const themeCss = fs.readFileSync(path.join(ROOT, 'core', 'theme.css'), 'utf8');

function extractExtCliDaemonReader(envDir) {
  const start = daemonSrc.indexOf('const EXT_CLI_RECENT_WINDOW_MS =');
  const end = daemonSrc.indexOf('function broadcastExternalCliState(');
  assert.ok(start >= 0 && end > start, 'daemon external CLI reader block should exist');
  const snippet = daemonSrc.slice(start, end);
  const ctx = {
    fs,
    os,
    path,
    process: {
      env: { MODEL_DISPATCH_DATA_DIR: envDir },
      kill: process.kill.bind(process)
    },
    Date,
    Number,
    String,
    Array,
    Math,
    getFileMtimeSig(p) {
      try {
        const st = fs.statSync(p);
        return `${st.mtimeMs}:${st.size}`;
      } catch {
        return '0:0';
      }
    },
    readJsonSafe(p, fb) {
      try {
        return JSON.parse(fs.readFileSync(p, 'utf8'));
      } catch {
        return fb;
      }
    }
  };
  vm.createContext(ctx);
  vm.runInContext(`${snippet}\nthis.readExternalCliStateSnapshot = readExternalCliStateSnapshot;`, ctx);
  return ctx.readExternalCliStateSnapshot;
}

function extractExtCliRuntimeHelpers(enabled = true) {
  const start = runtimeSrc.indexOf('const EXT_CLI_ENABLED =');
  const end = runtimeSrc.indexOf('window.__ag_render_ext_cli = function', start);
  assert.ok(start >= 0 && end > start, 'runtime external CLI renderer block should exist');
  const snippet = runtimeSrc.slice(start, end);
  const ctx = {
    IS_SWARM_PLUGIN_FRAME: false,
    MODULES: { metrics: true, externalCliStatus: enabled },
    boot: { externalCliState: null },
    window: {},
    Set,
    Array,
    Number,
    String,
    Math
  };
  vm.createContext(ctx);
  vm.runInContext(
    `${snippet}\nthis.buildExtCliInlineHtml = buildExtCliInlineHtml;\nthis.buildExtCliTooltipHtml = buildExtCliTooltipHtml;\nthis.getExtCliRenderSig = getExtCliRenderSig;`,
    ctx
  );
  return ctx;
}

test('v614 external CLI daemon reader parses live workers, heals dead PIDs, and expires old records', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-extcli-'));
  try {
    const readSnap = extractExtCliDaemonReader(tmpDir);
    assert.equal(readSnap().sig, 'empty');

    const now = Date.now();
    fs.writeFileSync(
      path.join(tmpDir, 'state.json'),
      JSON.stringify({
        version: 1,
        updatedAt: now,
        activeCount: 2,
        workers: [
          {
            sessionId: 'codex_live',
            engine: 'codex',
            model: 'gpt-6.2-astra',
            role: '硬账审计',
            mode: 'read-only',
            status: 'running',
            phase: 'tool',
            lastActivity: 'Running: npm test',
            startedAt: now - 15000,
            updatedAt: now,
            pid: process.pid,
            toolCalls: 3,
            filesChanged: ['core/daemon.mjs'],
            usage: { inputTokens: 1200, cacheReadTokens: 800, outputTokens: 200 }
          },
          {
            sessionId: 'claude_zombie',
            engine: 'claude',
            model: 'claude-opus-5-5',
            role: '红队审查',
            mode: 'read-only',
            status: 'running',
            phase: 'thinking',
            startedAt: now - 10000,
            updatedAt: now - 5000,
            pid: 999999
          },
          {
            sessionId: 'codex_expired',
            engine: 'codex',
            model: 'default',
            role: 'old',
            mode: 'read-only',
            status: 'completed',
            startedAt: now - 700000,
            updatedAt: now - 650000,
            finishedAt: now - 650000
          }
        ]
      })
    );

    const snap = readSnap();
    assert.equal(snap.activeCount, 1);
    assert.equal(snap.workers.length, 2);
    assert.equal(snap.workers[0].sessionId, 'codex_live');
    assert.equal(snap.workers[0].status, 'running');
    assert.equal(snap.workers[0].filesChangedCount, 1);
    assert.equal(snap.workers[1].sessionId, 'claude_zombie');
    assert.equal(snap.workers[1].status, 'failed');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('v614 external CLI pill renderer produces compact badge, hover tooltip, and zero-footprint idle/disabled states', () => {
  const helpers = extractExtCliRuntimeHelpers(true);
  assert.equal(helpers.buildExtCliInlineHtml({ activeCount: 0, workers: [] }), '');
  assert.equal(helpers.buildExtCliTooltipHtml({ activeCount: 0, workers: [] }, false, true), '');

  const runningSnap = {
    activeCount: 2,
    sig: 's1',
    workers: [
      {
        sessionId: 'codex_1',
        engine: 'codex',
        role: '硬账审计',
        mode: 'read-only',
        status: 'running',
        phase: 'tool',
        durationMs: 42000,
        toolCalls: 2,
        filesChangedCount: 1,
        inputTokens: 1500,
        cacheReadTokens: 500,
        outputTokens: 300,
        lastActivity: 'Running: npm test'
      },
      {
        sessionId: 'claude_2',
        engine: 'claude',
        role: '红队审查',
        mode: 'read-only',
        status: 'running',
        phase: 'thinking',
        durationMs: 12000,
        toolCalls: 0,
        filesChangedCount: 0,
        lastActivity: 'Thinking…'
      }
    ]
  };

  const inline = helpers.buildExtCliInlineHtml(runningSnap);
  assert.match(inline, /ag-ext-cli-running/);
  assert.match(inline, />CLI 2</);

  const ttZh = helpers.buildExtCliTooltipHtml(runningSnap, false, true);
  assert.match(ttZh, /外部 CLI 任务/);
  assert.match(ttZh, /2 运行中/);
  assert.match(ttZh, /Codex · 硬账审计/);
  assert.match(ttZh, /执行工具 · 42s · 2工具 · 1文件 · 2\.3K/);

  const ttEn = helpers.buildExtCliTooltipHtml(runningSnap, true, false);
  assert.match(ttEn, /External CLI/);
  assert.match(ttEn, /2 running/);

  const disabledHelpers = extractExtCliRuntimeHelpers(false);
  assert.equal(disabledHelpers.buildExtCliInlineHtml(runningSnap), '');
  assert.equal(disabledHelpers.buildExtCliTooltipHtml(runningSnap, false, true), '');
});

test('v614 upstream fusion removes home data-ag-page-type flip, drops beforeCard tray divider hack, and preserves offline cost pricing + Amark bridge', () => {
  assert.doesNotMatch(themeCss, /html\[data-ag-page-type="home"\]/);
  assert.doesNotMatch(themeCss, /:nth-child\(1 of div:not\(\.surface-composer-card\)/);
  assert.match(themeCss, /#ag-ta-cursor-tip\s*\{/);
  assert.match(themeCss, /\.ag-ext-cli-badge/);
  assert.match(runtimeSrc, /function taResolveModelPricing/);
  assert.match(runtimeSrc, /function showPanelRichTooltip/);
  assert.match(runtimeSrc, /\[data-agy-ext-root\]/);
  assert.match(daemonSrc, /function getAmarkPluginBundleState/);
  assert.match(daemonSrc, /tokenPricing/);
});

test('v614 runtime real Chrome DOM: external CLI badge is decoupled from metrics, takes 0 DOM when idle, appears transiently for active/recent tasks with hover summary, and disappears on expiry', async (t) => {
  const { chromium } = require('playwright');
  const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_PATH || (fs.existsSync(chromePath) ? chromePath : undefined)
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  t.after(() => page.close());

  await page.route('**/*', (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><html><body data-agy-theme="1">
        <div id="antigravity.agentSidePanelInputBox" style="width:640px;margin:280px auto 0;">
          <div class="agy-composer-footer" style="display:flex;justify-content:space-between;align-items:center;">
            <div style="display:flex;align-items:center;gap:6px;"><button data-testid="model-selector-trigger">Gemini 4 Neon</button></div>
            <div><button data-testid="send-button">Send</button></div>
          </div>
        </div>
      </body></html>`
    })
  );
  await page.goto('http://fixture.invalid/');

  const bootPayload = {
    version: '20261205-v6.1.7-eric.2',
    platform: 'darwin',
    enabled: true,
    preset: 'high-contrast',
    installedLocale: 'zh-CN',
    cssText: themeCss,
    i18nDict: {},
    externalCliState: { activeCount: 0, workers: [], sig: 'empty' },
    // Explicitly disable modules.metrics to prove externalCliStatus is decoupled
    modules: { theme: true, i18n: true, metrics: false, quota: false, externalCliStatus: true, tokenAnalytics: false, deadlockHealer: false, zoomShortcuts: false }
  };
  await page.evaluate(
    ({ src, payload }) => {
      const fn = new Function(src.replace('__AG_BOOT_PAYLOAD__', () => JSON.stringify(payload)));
      fn();
    },
    { src: runtimeSrc, payload: bootPayload }
  );

  // 1) Idle: strictly 0 DOM footprint
  assert.equal(await page.locator('[data-ag-ext-cli-pill="1"]').count(), 0);
  assert.equal(await page.locator('#ag-ext-cli-tooltip').count(), 0);
  assert.equal(await page.locator('#ag-live-metrics-pill, .ag-live-metrics-pill').count(), 0);

  // 2) Active tasks arrive -> transient pill mounts + hover tooltip shows up to 4 summaries
  await page.evaluate(() => {
    window.__ag_render_ext_cli({
      activeCount: 2,
      sig: 'run-2',
      workers: [
        { sessionId: 'c1', engine: 'codex', role: '硬账审计', mode: 'read-only', status: 'running', phase: 'tool', durationMs: 35000, toolCalls: 2, filesChangedCount: 1, inputTokens: 1000, cacheReadTokens: 500, outputTokens: 200, lastActivity: 'Running: npm test' },
        { sessionId: 'c2', engine: 'claude', role: '红队审查', mode: 'read-only', status: 'running', phase: 'thinking', durationMs: 12000, toolCalls: 0, filesChangedCount: 0, lastActivity: 'Analyzing diff' }
      ]
    });
  });
  assert.equal(await page.locator('[data-ag-ext-cli-pill="1"]').count(), 1);
  assert.equal(await page.locator('[data-ag-ext-cli-pill="1"]').textContent(), 'CLI 2');

  await page.locator('[data-ag-ext-cli-pill="1"]').hover();
  await page.waitForFunction(() => document.getElementById('ag-ext-cli-tooltip')?.getAttribute('data-visible') === '1');
  const ttInfo = await page.evaluate(() => {
    const tt = document.getElementById('ag-ext-cli-tooltip');
    return { text: tt.textContent, shadow: getComputedStyle(tt).boxShadow };
  });
  assert.match(ttInfo.text, /外部 CLI 任务/);
  assert.match(ttInfo.text, /Codex · 硬账审计/);
  assert.match(ttInfo.text, /Claude · 红队审查/);
  assert.equal(ttInfo.shadow, 'none');

  // 3) Live EN switch updates open external CLI tooltip
  await page.evaluate(() => window.__ag_set_host_ui_lang('en'));
  assert.match(await page.locator('#ag-ext-cli-tooltip').textContent(), /External CLI.*2 running/);

  // 4) Tasks expire / clear -> returns to 0 DOM footprint
  await page.evaluate(() => window.__ag_render_ext_cli({ activeCount: 0, workers: [], sig: 'empty' }));
  assert.equal(await page.locator('[data-ag-ext-cli-pill="1"]').count(), 0);
  assert.equal(await page.locator('#ag-ext-cli-tooltip').count(), 0);
});

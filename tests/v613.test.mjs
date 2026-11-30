import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const runtimeSrc = fs.readFileSync(new URL('../core/runtime.js', import.meta.url), 'utf8');
const cssSrc = fs.readFileSync(new URL('../core/theme.css', import.meta.url), 'utf8');
const i18nDict = JSON.parse(fs.readFileSync(new URL('../core/i18n.json', import.meta.url), 'utf8'));

let browser;
after(async () => {
  await browser?.close();
});

async function launchBrowser() {
  if (browser) return browser;
  const { chromium } = createRequire(import.meta.url)('playwright');
  const candidates = [
    process.env.CHROMIUM_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/chromium'
  ].filter(Boolean);
  const executablePath = candidates.find((p) => fs.existsSync(p));
  browser = await chromium.launch({ executablePath, headless: true });
  return browser;
}

test('v613 static invariants: Base UI close selectors, DOM single-source-of-truth, fast-skip and flex panel', () => {
  assert.match(cssSrc, /#ag-token-analytics-panel\s*\{[^}]*flex:\s*1 1 0%;[^}]*min-height:\s*0;/s);
  assert.match(runtimeSrc, /SETTINGS_OPEN_MODAL_SEL\s*=/);
  assert.match(runtimeSrc, /settingsSurfaceAttrObs/);
  assert.match(runtimeSrc, /function isModalContainerClosed\(/);
  assert.match(runtimeSrc, /function findNavMountTarget\(/);
  assert.match(runtimeSrc, /function findRightContentMountTarget\(/);
  assert.match(runtimeSrc, /function isOwnTokenMutation\(/);
  assert.match(runtimeSrc, /\[data-ag-native-settings-scroll="1"\]/);
  assert.doesNotMatch(runtimeSrc, /if \(tabActive\) modal\.setAttribute\('data-ag-token-tab-active', '1'\)/);
});

test('v613 runtime DOM: Base UI data-closed sleep, DOM single-source-of-truth, and drawer lifecycle', async (t) => {
  const b = await launchBrowser();
  const page = await b.newPage();
  t.after(() => page.close());

  const html = `<!doctype html>
<html>
<head>
  <style>
    .settings-modal-container { width: 820px; height: 560px; display: flex; }
    .settings-modal-container[data-ag-token-tab-active="1"] [data-ag-native-settings-scroll="1"] { display: none; }
  </style>
</head>
<body data-agy-theme="default">
  <div class="settings-modal-backdrop">
    <div class="settings-modal-container" role="dialog">
      <div data-testid="settings-sidebar" style="width: 220px;">
        <div class="overflow-y-auto">
          <div class="group/nav-item">
            <button type="button" data-testid="settings-nav-item-Conversations" class="bg-sidebar-secondary">Conversations</button>
          </div>
          <div class="group/nav-item">
            <button type="button" data-testid="settings-nav-item-Appearance">Appearance</button>
          </div>
          <button type="button" id="sidebar-expand-all" class="hover:underline">Show all</button>
        </div>
      </div>
      <div id="right-host" style="flex: 1; display: flex; flex-direction: column;">
        <div id="native-scroll" class="overflow-auto" style="flex: 1;">
          <div id="conv-details-list">Initial settings content</div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;

  await page.route('**/*', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
  await page.addInitScript(() => {
    window.__APP_CONFIG__ = { productName: 'antigravity' };
    window.__agQueryTokenAnalytics = () => {};
  });
  await page.goto('http://fixture.invalid/');

  const inject = (extra = {}) =>
    page.evaluate(
      runtimeSrc.replace('__AG_BOOT_PAYLOAD__', () =>
        JSON.stringify({
          platform: 'darwin',
          version: '20261130-v6.1.3-eric.1',
          cssText: cssSrc,
          themeMode: 'light',
          i18nDict,
          modules: {
            metrics: false,
            quota: false,
            deadlockHealer: false,
            zoomShortcuts: false,
            updateCheck: true,
            tokenAnalytics: true
          },
          updateStatus: {
            enabled: true,
            currentVersion: '6.1.3-eric.1',
            latestVersion: '6.2.0-eric.1',
            updateAvailable: true,
            dismissed: false
          },
          ...extra
        })
      )
    );

  await inject();
  await page.waitForTimeout(150);

  // 1) Initial mount: settings sheet active, native scroll tagged, click Token Analytics works
  const initial = await page.evaluate(() => {
    const btn = document.getElementById('ag-token-nav-btn');
    btn?.click();
    const modal = document.querySelector('.settings-modal-container');
    const panel = document.getElementById('ag-token-analytics-panel');
    const panelStyle = panel ? getComputedStyle(panel) : null;
    return {
      settingsDisabled: document.getElementById('ag-ui-widgets-settings')?.disabled,
      nativeTagged: document.getElementById('native-scroll')?.getAttribute('data-ag-native-settings-scroll'),
      activeAttr: modal?.getAttribute('data-ag-token-tab-active'),
      panelHidden: panel?.hidden,
      panelFlexGrow: panelStyle?.flexGrow,
      panelMinHeight: panelStyle?.minHeight
    };
  });
  assert.equal(initial.settingsDisabled, false);
  assert.equal(initial.nativeTagged, '1');
  assert.equal(initial.activeAttr, '1');
  assert.equal(initial.panelHidden, false);
  assert.equal(initial.panelFlexGrow, '1');
  assert.equal(initial.panelMinHeight, '0px');

  // 2) Clicking sidebar collapse button (.hover:underline) must NOT exit Token Analytics
  await page.evaluate(() => document.getElementById('sidebar-expand-all')?.click());
  await page.waitForTimeout(60);
  assert.equal(
    await page.evaluate(() => document.querySelector('.settings-modal-container')?.getAttribute('data-ag-token-tab-active')),
    '1'
  );

  // 3) DOM single source of truth: stripping data-ag-token-tab-active + expanding native content must NOT hijack back
  const afterExpand = await page.evaluate(() => {
    const modal = document.querySelector('.settings-modal-container');
    modal.removeAttribute('data-ag-token-tab-active');
    const list = document.getElementById('conv-details-list');
    const extra = document.createElement('div');
    extra.textContent = 'Expanded conversation details';
    list.appendChild(extra);
    window.__ag_sync_token_analytics_fn?.();
    return {
      activeAttr: modal.getAttribute('data-ag-token-tab-active'),
      panelHidden: document.getElementById('ag-token-analytics-panel')?.hidden,
      navBtnActive: document.getElementById('ag-token-nav-btn')?.getAttribute('data-active')
    };
  });
  assert.equal(afterExpand.activeAttr, null);
  assert.equal(afterExpand.panelHidden, true);
  assert.equal(afterExpand.navBtnActive, '0');

  // 4) Base UI resident data-closed: closes Token Analytics and puts #ag-ui-widgets-settings to sleep
  await page.evaluate(() => {
    document.getElementById('ag-token-nav-btn')?.click();
    document.querySelector('.settings-modal-container')?.setAttribute('data-closed', '');
  });
  await page.waitForTimeout(320);
  const afterClose = await page.evaluate(() => ({
    activeAttr: document.querySelector('.settings-modal-container')?.getAttribute('data-ag-token-tab-active'),
    panelHidden: document.getElementById('ag-token-analytics-panel')?.hidden,
    settingsDisabled: document.getElementById('ag-ui-widgets-settings')?.disabled
  }));
  assert.equal(afterClose.activeAttr, null);
  assert.equal(afterClose.panelHidden, true);
  assert.equal(afterClose.settingsDisabled, true);

  // 5) With no settings-button while modal is closed, __ag_open_token_analytics_tab must NOT arm sticky pendingOpenTokenTab
  await page.evaluate(() => {
    window.__ag_open_token_analytics_tab?.();
    document.querySelector('.settings-modal-container')?.removeAttribute('data-closed');
    window.__ag_sync_token_analytics_fn?.();
  });
  await page.waitForTimeout(80);
  assert.equal(
    await page.evaluate(() => document.querySelector('.settings-modal-container')?.getAttribute('data-ag-token-tab-active')),
    null,
    'Reopening modal must not be hijacked when __ag_open_token_analytics_tab had no settings-button'
  );

  // 6) Full-screen drawer mode: mount panel without sidebar, then open drawer and click native nav -> closes drawer
  const drawerResult = await page.evaluate(() => {
    const modal = document.querySelector('.settings-modal-container');
    modal.querySelector('[data-testid="settings-sidebar"]')?.remove();
    window.__ag_open_token_analytics_tab?.();
    const mountedWithoutSidebar =
      modal.getAttribute('data-ag-token-tab-active') === '1' &&
      !document.getElementById('ag-token-analytics-panel')?.hidden &&
      modal.__ag_ta_prev_active_nav === null;

    let drawerCloseClicks = 0;
    const drawer = document.createElement('div');
    drawer.className = 'surface-opaque absolute bg-sidebar';
    drawer.innerHTML =
      '<div><button type="button" id="drawer-close-btn">Close</button></div>' +
      '<div data-testid="settings-sidebar"><div class="overflow-y-auto">' +
      '<div class="group/nav-item"><button type="button" data-testid="settings-nav-item-Conversations">Conversations</button></div>' +
      '</div></div>';
    modal.prepend(drawer);
    drawer.querySelector('#drawer-close-btn').addEventListener('click', () => {
      drawerCloseClicks += 1;
    });
    window.__ag_sync_token_analytics_fn?.();
    const baselineAfterDrawer = modal.__ag_ta_prev_active_nav;
    drawer.querySelector('[data-testid="settings-nav-item-Conversations"]').click();
    return new Promise((resolve) =>
      setTimeout(() => {
        resolve({
          mountedWithoutSidebar,
          baselineAfterDrawer,
          activeAfterNativeClick: modal.getAttribute('data-ag-token-tab-active'),
          drawerCloseClicks
        });
      }, 40)
    );
  });
  assert.equal(drawerResult.mountedWithoutSidebar, true);
  assert.equal(drawerResult.baselineAfterDrawer, '');
  assert.equal(drawerResult.activeAfterNativeClick, null);
  assert.equal(drawerResult.drawerCloseClicks, 1);

  // 7) Token Analytics disabled (appearance-only mode): data-closed still sleeps #ag-ui-widgets-settings
  await inject({
    modules: {
      metrics: false,
      quota: false,
      deadlockHealer: false,
      zoomShortcuts: false,
      updateCheck: true,
      tokenAnalytics: false
    }
  });
  await page.waitForTimeout(80);
  assert.equal(await page.evaluate(() => document.getElementById('ag-ui-widgets-settings')?.disabled), false);
  await page.evaluate(() => document.querySelector('.settings-modal-container')?.setAttribute('data-closed', ''));
  await page.waitForTimeout(320);
  assert.equal(await page.evaluate(() => document.getElementById('ag-ui-widgets-settings')?.disabled), true);
});

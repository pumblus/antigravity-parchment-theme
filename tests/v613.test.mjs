import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const daemonSrc = fs.readFileSync(new URL('../core/daemon.mjs', import.meta.url), 'utf8');
const installSrc = fs.readFileSync(new URL('../install.mjs', import.meta.url), 'utf8');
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

test('v613-eric.2 hot-upgrade race guards: daemon yields during upgrade.lock/version mismatch, Stage B --once clears stale PID, and installer preserves newer Sidecar PID', async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-v613-race-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  // 1) Daemon source invariants: sync() & rebuildBundleIfNeeded() yield on upgrade lock / version mismatch
  assert.match(daemonSrc, /const upgradeYieldActive =[\s\S]*?isDiskCoreVersionMismatched\(\)\);[\s\S]*?if \(!RUN_ONCE && cachedInjectScript && upgradeYieldActive\)/);
  assert.match(daemonSrc, /const upgradeYieldActive =[\s\S]*?isDiskCoreVersionMismatched\(\)\);[\s\S]*?if \(!RUN_ONCE && upgradeYieldActive\) \{\s*return;/);
  assert.match(daemonSrc, /if \(RUN_ONCE\) \{\s*await stopStaleDaemonsBeforeStageBVerify\(\);\s*\}\s*await sync\(\);/);
  assert.match(installSrc, /stopRunningDaemonProcesses\(\{ onlyOlderThanMs: lockStartedAtMs \}\)/);

  // 2) Execute real stopRunningDaemonProcesses({ onlyOlderThanMs }) + acquireUpgradeLock() in isolated VM
  const coreDir = path.join(tmp, 'core');
  const cacheDir = path.join(tmp, '.cache');
  fs.mkdirSync(coreDir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(path.join(coreDir, 'manifest.json'), JSON.stringify({ version: '6.1.4-eric.1' }), 'utf8');

  const pidDir = path.join(tmp, 'pids');
  fs.mkdirSync(pidDir, { recursive: true });
  const oldPidFile = path.join(pidDir, 'ag-theme-daemon-default.pid');
  const newPidFile = path.join(pidDir, 'ag-theme-daemon-stable.pid');
  fs.writeFileSync(oldPidFile, '41001', 'utf8');
  const oldDate = new Date(Date.now() - 10_000);
  fs.utimesSync(oldPidFile, oldDate, oldDate);

  const killed = [];
  const alivePids = new Set([41001, 42002, 99999]);
  const instFnSnippet =
    installSrc.slice(installSrc.indexOf('function checkDaemonPidState('), installSrc.indexOf('function resolveStableNodeExecPath(')) +
    '\n' +
    installSrc.slice(installSrc.indexOf('function acquireUpgradeLock('), installSrc.indexOf('function matchesExpectedLiveVersion('));
  const instCtx = vm.createContext({
    fs,
    path,
    os: { tmpdir: () => pidDir },
    console: { warn() {} },
    process: {
      pid: 99999,
      kill(pid, sig) {
        if (sig === 0) {
          if (!alivePids.has(pid)) {
            const e = new Error('ESRCH');
            e.code = 'ESRCH';
            throw e;
          }
          return;
        }
        killed.push([pid, sig]);
        if (sig === 'SIGTERM') alivePids.delete(pid);
      }
    }
  });
  vm.runInContext(instFnSnippet, instCtx);

  const lock = instCtx.acquireUpgradeLock(tmp);
  const initialStartedAt = lock.startedAtMs;
  await new Promise((r) => setTimeout(r, 15));
  lock.setPhase('stage-b-verify');
  const lockJson = JSON.parse(fs.readFileSync(lock.lockFile, 'utf8'));
  assert.equal(lockJson.startedAtMs, initialStartedAt, 'setPhase must preserve initial startedAtMs');
  assert.equal(lockJson.phase, 'stage-b-verify');

  // Newer PID created after lock acquisition (e.g., Sidecar-restarted new daemon) must NOT be killed
  fs.writeFileSync(newPidFile, '42002', 'utf8');
  const newerDate = new Date(initialStartedAt + 5000);
  fs.utimesSync(newPidFile, newerDate, newerDate);

  const stopped = instCtx.stopRunningDaemonProcesses({ onlyOlderThanMs: initialStartedAt });
  assert.deepEqual([...stopped], [41001]);
  assert.deepEqual(killed, [[41001, 'SIGTERM']]);
  assert.equal(fs.existsSync(oldPidFile), false, 'stale PID file should be removed');
  assert.equal(fs.existsSync(newPidFile), true, 'newer PID file must stay untouched');

  // 3) Execute real daemon helpers: isDiskCoreVersionMismatched & stopStaleDaemonsBeforeStageBVerify
  fs.writeFileSync(oldPidFile, '43003', 'utf8');
  fs.utimesSync(oldPidFile, oldDate, oldDate);
  alivePids.add(43003);
  const daemonKilled = [];
  const daemonSnippet =
    daemonSrc.slice(daemonSrc.indexOf('function getProcessBaseVersion('), daemonSrc.indexOf('function parseUpdateFullSemver(')) +
    '\n' +
    daemonSrc.slice(daemonSrc.indexOf('function readActiveUpgradeLock('), daemonSrc.indexOf('function readActiveDaemonLoopbackUpdateConfig(')) +
    '\n' +
    daemonSrc.slice(daemonSrc.indexOf('function checkDaemonPidState('), daemonSrc.indexOf('const pidKey = CLI_CHANNEL'));
  const stageBHelper = daemonSrc.slice(
    daemonSrc.indexOf('async function stopStaleDaemonsBeforeStageBVerify('),
    daemonSrc.indexOf('// 4. SQLite + Protobuf')
  );
  const daemonCtx = vm.createContext({
    fs,
    path,
    os: { tmpdir: () => pidDir },
    setTimeout,
    BASE_VERSION: '20261130-v6.1.3-eric.2',
    CORE_DIR: coreDir,
    UPDATE_UPGRADE_LOCK_FILE: path.join(cacheDir, 'upgrade.lock'),
    RUN_ONCE: false,
    SAFE_MODE: false,
    FORCE_CLEANUP: false,
    readJsonSafe: (p, fb) => {
      try {
        return JSON.parse(fs.readFileSync(p, 'utf8'));
      } catch {
        return fb;
      }
    },
    process: {
      pid: 88888,
      kill(pid, sig) {
        if (sig === 0) {
          if (!alivePids.has(pid)) {
            const e = new Error('ESRCH');
            e.code = 'ESRCH';
            throw e;
          }
          return;
        }
        daemonKilled.push([pid, sig]);
        if (sig === 'SIGTERM') alivePids.delete(pid);
      }
    }
  });
  vm.runInContext(daemonSnippet + '\n' + stageBHelper, daemonCtx);
  assert.equal(daemonCtx.isDiskCoreVersionMismatched(), true, 'mismatched manifest version must be detected');
  const activeLock = daemonCtx.readActiveUpgradeLock();
  assert.equal(activeLock.active, true);
  assert.equal(activeLock.phase, 'stage-b-verify');
  assert.equal(activeLock.startedAtMs, initialStartedAt);

  daemonCtx.RUN_ONCE = true;
  const stageBStopped = await daemonCtx.stopStaleDaemonsBeforeStageBVerify();
  assert.deepEqual([...stageBStopped], [43003]);
  assert.deepEqual(daemonKilled, [[43003, 'SIGTERM']]);
  assert.equal(fs.existsSync(newPidFile), true, 'Stage B --once must also preserve newer Sidecar PID');
  lock.release();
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

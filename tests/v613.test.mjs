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

test('v613 static invariants: Base UI close selectors and settings surface lifecycle', () => {
  assert.match(runtimeSrc, /SETTINGS_OPEN_MODAL_SEL\s*=/);
  assert.match(runtimeSrc, /settingsSurfaceAttrObs/);
});

test('v613 runtime DOM: Base UI data-closed sleeps #ag-ui-widgets-settings cleanly', async (t) => {
  const b = await launchBrowser();
  const page = await b.newPage();
  t.after(() => page.close());

  const html = `<!doctype html>
<html>
<head>
  <style>
    .settings-modal-container { width: 820px; height: 560px; display: flex; }
  </style>
</head>
<body data-agy-theme="default">
  <div class="settings-modal-backdrop">
    <div class="settings-modal-container" role="dialog">
      <div data-testid="settings-sidebar" style="width: 220px;">
        <div class="overflow-y-auto">
          <div class="group/nav-item">
            <button type="button" data-testid="settings-nav-item-Appearance">Appearance</button>
          </div>
        </div>
      </div>
      <div id="right-host" style="flex: 1; display: flex; flex-direction: column;">
        <div id="native-scroll" class="overflow-auto" style="flex: 1;">Initial settings content</div>
      </div>
    </div>
  </div>
</body>
</html>`;

  await page.route('**/*', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
  await page.addInitScript(() => {
    window.__APP_CONFIG__ = { productName: 'antigravity' };
  });
  await page.goto('http://fixture.invalid/');

  await page.evaluate(
    runtimeSrc.replace('__AG_BOOT_PAYLOAD__', () =>
      JSON.stringify({
        platform: 'darwin',
        version: '20261202-v7.0.0-eric.1',
        cssText: cssSrc,
        themeMode: 'light',
        i18nDict,
        modules: {
          metrics: false,
          quota: false,
          deadlockHealer: false,
          zoomShortcuts: false
        }
      })
    )
  );
  await page.waitForTimeout(80);
  assert.equal(await page.evaluate(() => document.getElementById('ag-ui-widgets-settings')?.disabled), false);
  await page.evaluate(() => document.querySelector('.settings-modal-container')?.setAttribute('data-closed', ''));
  await page.waitForTimeout(320);
  assert.equal(await page.evaluate(() => document.getElementById('ag-ui-widgets-settings')?.disabled), true);
});

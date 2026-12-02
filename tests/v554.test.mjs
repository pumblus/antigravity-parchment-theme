import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = path.resolve(new URL('..', import.meta.url).pathname);
const daemonSrc = fs.readFileSync(path.join(root, 'core/daemon.mjs'), 'utf8');
const cssSrc = fs.readFileSync(path.join(root, 'core/theme.css'), 'utf8');

function sliceBetween(src, a, b) {
  const i = src.indexOf(a);
  assert.ok(i >= 0, `missing start marker: ${a}`);
  const j = src.indexOf(b, i);
  assert.ok(j > i, `missing end marker: ${b}`);
  return src.slice(i, j);
}

test('v554 static checks: composer eliminates :not(:has), daemon stays macOS-only, and sandbox uninstall cleans .cache/', () => {
  const composerBlock = sliceBetween(
    cssSrc,
    '/* 输入框单层 1px 扁平细边几何',
    '/* 显式关闭外框三态模块时固定 1px 石色细边 */'
  ).replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!composerBlock.includes(':has('), 'composer border cascade must not use :has(...)');
  assert.ok(!/#74221a\b/i.test(composerBlock), 'composer border must stay Anthropic flat neutral border');

  for (const forbidden of ['wsl.exe', 'wslSqliteStagingCache', 'inspectWin32WslProbeDemand', 'headHex']) {
    assert.ok(!daemonSrc.includes(forbidden), `daemon must not include ${forbidden}`);
  }

  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-uninstall-v554-'));
  try {
    const sbCache = path.join(sandbox, '.cache');
    fs.mkdirSync(sbCache, { recursive: true });
    fs.writeFileSync(path.join(sbCache, 'token-analytics-index.json'), '{}', 'utf8');
    execFileSync(process.execPath, [path.join(root, 'install.mjs'), 'uninstall', '--target-dir', sandbox], { stdio: 'pipe' });
    assert.equal(fs.existsSync(sbCache), false, 'sandbox uninstall removes .cache/');
  } finally {
    fs.rmSync(sandbox, { recursive: true, force: true });
  }
});

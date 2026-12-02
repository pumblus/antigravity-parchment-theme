#!/usr/bin/env node
/**
 * Deterministic single-file bundler for the Token Analytics & Usage MCP App.
 *
 * Outputs:
 *   1. mcp/token-analytics/app.html    - Self-contained MCP App HTML (< 10 MiB, zero CDN,
 *                                        bundles @modelcontextprotocol/ext-apps + src/app.js + src/app.css)
 *   2. mcp/token-analytics/server.mjs  - Standalone stdio MCP server ESM bundle (bundles
 *                                        @modelcontextprotocol/sdk, keeping node:* and ./engine.mjs external
 *                                        so the plugin runs with zero runtime node_modules)
 *
 * Usage:
 *   node scripts/build-mcp-app.mjs          # build/update artifacts
 *   node scripts/build-mcp-app.mjs --check  # verify zero drift against committed artifacts
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT = path.resolve(__dirname, '..');

export const MAX_APP_HTML_BYTES = 10 * 1024 * 1024; // 10 MiB MCP App limit

export function validateAppCss(cssText) {
  const errors = [];
  const uncommented = String(cssText || '').replace(/\/\*[\s\S]*?\*\//g, '');
  if (/#(?:ffffff|fff)\b/i.test(uncommented)) {
    errors.push('Pure #FFFFFF / #fff is forbidden in Anthropic palette CSS');
  }
  if (/box-shadow\s*:\s*(?!\s*none\b)/i.test(uncommented)) {
    errors.push('Drop box-shadow elevations are forbidden');
  }
  if (/:has\(/i.test(uncommented)) {
    errors.push(':has() selectors are forbidden');
  }
  if (/@import\b|url\(\s*['"]?https?:/i.test(uncommented)) {
    errors.push('External CSS @import or http(s) url() is forbidden (default CSP)');
  }
  return errors;
}

export function validateAppHtml(htmlText) {
  const errors = [];
  const bytes = Buffer.byteLength(htmlText, 'utf8');
  if (bytes === 0) {
    errors.push('Generated app.html is empty');
  } else if (bytes >= MAX_APP_HTML_BYTES) {
    errors.push(`Generated app.html (${bytes}B) exceeds 10 MiB MCP App limit`);
  }
  if (/<script\b[^>]*\bsrc\s*=/i.test(htmlText)) {
    errors.push('External <script src=...> tag is forbidden');
  }
  if (/<link\b[^>]*\bhref\s*=/i.test(htmlText)) {
    errors.push('External <link href=...> tag is forbidden');
  }
  const styleMatches = htmlText.match(/<style\b[^>]*>([\s\S]*?)<\/style>/gi) || [];
  if (styleMatches.length === 0) {
    errors.push('Missing inline <style> block in app.html');
  } else {
    for (const block of styleMatches) {
      const inner = block.replace(/^<style\b[^>]*>/i, '').replace(/<\/style>$/i, '');
      errors.push(...validateAppCss(inner));
    }
  }
  return errors;
}

function escapeInlineScript(jsCode) {
  return jsCode.replace(/<\/(script)/gi, '<\\/$1');
}

function escapeInlineStyle(cssCode) {
  return cssCode.replace(/<\/(style)/gi, '<\\/$1');
}

export async function buildMcpApp({ rootDir = DEFAULT_ROOT, check = false } = {}) {
  const mcpDir = path.join(rootDir, 'mcp', 'token-analytics');
  const srcDir = path.join(mcpDir, 'src');
  const appJsEntry = path.join(srcDir, 'app.js');
  const appCssEntry = path.join(srcDir, 'app.css');
  const serverEntry = path.join(srcDir, 'server.mjs');

  const appHtmlOut = path.join(mcpDir, 'app.html');
  const serverOut = path.join(mcpDir, 'server.mjs');

  // 1. Bundle browser UI JS with @modelcontextprotocol/ext-apps
  const uiBundle = await esbuild.build({
    entryPoints: [appJsEntry],
    bundle: true,
    platform: 'browser',
    target: ['es2022'],
    format: 'iife',
    minify: true,
    legalComments: 'none',
    write: false
  });
  const bundledJs = uiBundle.outputFiles[0].text.trim();

  // 2. Minify CSS cleanly with esbuild while preserving exact color tokens
  const rawCss = fs.readFileSync(appCssEntry, 'utf8');
  const cssErrors = validateAppCss(rawCss);
  if (cssErrors.length > 0) {
    throw new Error(`CSS validation failed:\n- ${cssErrors.join('\n- ')}`);
  }
  const cssTransform = await esbuild.transform(rawCss, {
    loader: 'css',
    minify: true,
    legalComments: 'none'
  });
  const minifiedCss = cssTransform.code.trim();

  // 3. Assemble self-contained single-file HTML
  const appHtml =
    '<!DOCTYPE html>\n' +
    '<html lang="zh-CN">\n' +
    '<head>\n' +
    '<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">\n' +
    '<title>Token Analytics</title>\n' +
    `<style>${escapeInlineStyle(minifiedCss)}</style>\n` +
    '</head>\n' +
    '<body>\n' +
    '<main id="ag-token-analytics-panel" aria-label="Token Analytics"></main>\n' +
    `<script>${escapeInlineScript(bundledJs)}</script>\n` +
    '</body>\n' +
    '</html>\n';

  const htmlErrors = validateAppHtml(appHtml);
  if (htmlErrors.length > 0) {
    throw new Error(`HTML validation failed:\n- ${htmlErrors.join('\n- ')}`);
  }

  // 4. Bundle standalone stdio MCP server with @modelcontextprotocol/sdk
  const serverBundle = await esbuild.build({
    entryPoints: [serverEntry],
    bundle: true,
    platform: 'node',
    target: ['node22'],
    format: 'esm',
    external: ['node:*', './engine.mjs'],
    minify: true,
    legalComments: 'none',
    write: false
  });
  const bundledServer = serverBundle.outputFiles[0].text;

  const outputs = [
    { name: 'mcp/token-analytics/app.html', filePath: appHtmlOut, content: appHtml },
    { name: 'mcp/token-analytics/server.mjs', filePath: serverOut, content: bundledServer }
  ];

  const drifts = [];
  const artifacts = [];
  for (const out of outputs) {
    const bytes = Buffer.byteLength(out.content, 'utf8');
    if (check) {
      const existing = fs.existsSync(out.filePath) ? fs.readFileSync(out.filePath, 'utf8') : null;
      if (existing !== out.content) {
        drifts.push(existing === null ? `missing ${out.name}` : `drifted ${out.name}`);
      }
    } else {
      fs.mkdirSync(path.dirname(out.filePath), { recursive: true });
      const prev = fs.existsSync(out.filePath) ? fs.readFileSync(out.filePath, 'utf8') : null;
      if (prev !== out.content) {
        fs.writeFileSync(out.filePath, out.content, 'utf8');
      }
    }
    artifacts.push({ name: out.name, filePath: out.filePath, bytes });
  }

  return { ok: drifts.length === 0, check, drifts, artifacts };
}

const isDirectRun =
  typeof process.argv[1] === 'string' && path.resolve(process.argv[1]) === __filename;

if (isDirectRun) {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  let rootDir = DEFAULT_ROOT;
  const rootIdx = args.indexOf('--root');
  if (rootIdx >= 0 && args[rootIdx + 1]) {
    rootDir = path.resolve(args[rootIdx + 1]);
  }
  try {
    const res = await buildMcpApp({ rootDir, check });
    if (check && !res.ok) {
      console.error(
        `[build-mcp-app] Drift detected: ${res.drifts.join(', ')}. Run \`npm run build:mcp-app\`.`
      );
      process.exit(1);
    }
    console.log(
      `[build-mcp-app] ${check ? 'Verified' : 'Built'} ${res.artifacts.length} artifacts:`,
      res.artifacts.map((a) => `${a.name} (${(a.bytes / 1024).toFixed(1)} KiB)`).join(', ')
    );
  } catch (err) {
    console.error(`[build-mcp-app] Error: ${err?.message || err}`);
    process.exit(1);
  }
}

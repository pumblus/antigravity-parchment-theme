#!/usr/bin/env node
/**
 * Zero-dependency generator for Antigravity 2.37.0+ native Plugin Themes (exa.cortex_pb.PluginThemeItem).
 * Derives canonical warm parchment / slate-dark palettes from anthropic-design/tokens.json and
 * deterministically emits themes/parchment-light.json and themes/parchment-dark.json.
 *
 * Usage:
 *   node scripts/build-themes.mjs          # generate/update themes/*.json
 *   node scripts/build-themes.mjs --check  # verify zero drift against committed themes/*.json
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT = path.resolve(__dirname, '..');

export const MAX_THEME_BYTES = 65536;
export const GO_THEME_HEX_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
export const HEX6_RE = /^#[0-9A-F]{6}$/;
export const HEX8_RE = /^#[0-9A-F]{8}$/;

export const SEED_KEYS = Object.freeze([
  'background',
  'foreground',
  'primary',
  'primaryForeground',
  'codeForeground',
  'sidebar',
  'sidebarStrong',
  'card',
  'cardStrong',
  'border',
  'borderStrong',
  'cardBorder',
  'cardBorderStrong',
  'homeGlow',
  'link',
  'success',
  'warning',
  'error'
]);

export const SYNTAX_KEYS = Object.freeze([
  'comment',
  'punctuation',
  'property',
  'deleted',
  'inserted',
  'tag',
  'constant',
  'number',
  'string',
  'attrName',
  'builtin',
  'operator',
  'variable',
  'attrValue',
  'keyword',
  'function',
  'className',
  'regex'
]);

// Antigravity 2.37.0 built-in preset labels (light + dark + legacy aliases).
// Plugin themes whose label (or fallback id) matches any of these are silently dropped by main.js g3d()/YBc().
export const BUILTIN_PRESET_LABELS = Object.freeze([
  '',
  'Default',
  'Default Light',
  'Default Dark',
  'Legacy Light',
  'Legacy Dark',
  'Catppuccin',
  'Dracula',
  'Everforest',
  'Gruvbox Material',
  'Monokai',
  'Nord',
  'One Dark Pro',
  'One Light',
  'Solarized Dark',
  'Solarized Light',
  'Tokyo Night',
  'Vesper'
]);

const BUILTIN_PRESET_LOWER = new Set(BUILTIN_PRESET_LABELS.map((s) => s.toLowerCase()));

function readTokenHex(tokens, key) {
  const raw = tokens?.color?.[key]?.$value;
  if (typeof raw !== 'string') {
    throw new Error(`Missing color token "${key}" in anthropic-design/tokens.json`);
  }
  const upper = raw.trim().toUpperCase();
  if (!HEX6_RE.test(upper)) {
    throw new Error(`Invalid 6-digit hex color for token "${key}": ${raw}`);
  }
  if (upper === '#FFFFFF') {
    throw new Error(`Pure #FFFFFF is forbidden in Anthropic palette token "${key}"`);
  }
  return upper;
}

export function buildThemeDefinitions(rootDir = DEFAULT_ROOT) {
  const tokensPath = path.join(rootDir, 'anthropic-design', 'tokens.json');
  const tokens = JSON.parse(fs.readFileSync(tokensPath, 'utf8'));

  const ivoryLight = readTokenHex(tokens, 'ivory-light');   // #FAF9F5
  const ivoryMedium = readTokenHex(tokens, 'ivory-medium'); // #F0EEE6
  const slateDark = readTokenHex(tokens, 'slate-dark');     // #141413
  const slateMedium = readTokenHex(tokens, 'slate-medium'); // #3D3D3A
  const stone = readTokenHex(tokens, 'stone');              // #CCCBC8
  const cloudDark = readTokenHex(tokens, 'cloud-dark');     // #87867F
  const clay = readTokenHex(tokens, 'clay');                // #D97757

  const lightTheme = {
    id: 'parchment-light',
    label: 'Anthropic Parchment',
    mode: 'light',
    seeds: {
      background: ivoryLight,
      foreground: slateDark,
      primary: clay,
      primaryForeground: ivoryLight,
      codeForeground: slateDark,
      sidebar: ivoryMedium,
      sidebarStrong: '#E8E4DA',
      card: ivoryLight,
      cardStrong: ivoryLight,
      border: stone,
      borderStrong: cloudDark,
      cardBorder: stone,
      cardBorderStrong: cloudDark,
      homeGlow: '#00000000',
      link: slateDark,
      success: '#4F7A3E',
      warning: '#9F6B19',
      error: '#B84239'
    },
    syntax: {
      comment: '#7D7B74',
      punctuation: '#66655F',
      property: '#6E5485',
      deleted: '#B84239',
      inserted: '#2F6F4E',
      tag: '#644C7A',
      constant: '#6E5485',
      number: '#8F6118',
      string: '#2F6F4E',
      attrName: '#3A6B5C',
      builtin: '#3A6B5C',
      operator: '#6E583B',
      variable: '#96641A',
      attrValue: '#3B5F7A',
      keyword: '#3B5F7A',
      function: '#B55436',
      className: '#9E472D',
      regex: '#8F6118'
    }
  };

  const darkTheme = {
    id: 'parchment-dark',
    label: 'Anthropic Slate',
    mode: 'dark',
    seeds: {
      background: slateDark,
      foreground: ivoryLight,
      primary: clay,
      primaryForeground: ivoryLight,
      codeForeground: ivoryLight,
      sidebar: '#191917',
      sidebarStrong: slateDark,
      card: '#1F1E1C',
      cardStrong: '#262522',
      border: slateMedium,
      borderStrong: '#5E5D58',
      cardBorder: slateMedium,
      cardBorderStrong: '#5E5D58',
      homeGlow: '#00000000',
      link: ivoryLight,
      success: '#78A562',
      warning: '#D9A441',
      error: '#D96055'
    },
    syntax: {
      comment: cloudDark,
      punctuation: '#A3A199',
      property: '#BDA6D9',
      deleted: '#E07D73',
      inserted: '#8CC5A3',
      tag: '#B39ACF',
      constant: '#BDA6D9',
      number: '#DFBE82',
      string: '#8CC5A3',
      attrName: '#80BBA0',
      builtin: '#80BBA0',
      operator: '#C7B89E',
      variable: '#DFBE82',
      attrValue: '#8CB8D6',
      keyword: '#8CB8D6',
      function: '#E69A80',
      className: '#E0876A',
      regex: '#CFA063'
    }
  };

  return [lightTheme, darkTheme];
}

export function validateThemeItem(theme) {
  const errors = [];
  if (!theme || typeof theme !== 'object' || Array.isArray(theme)) {
    return ['Theme must be a JSON object'];
  }
  if (typeof theme.id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(theme.id)) {
    errors.push(`Invalid theme id: ${JSON.stringify(theme.id)}`);
  }
  if (typeof theme.label !== 'string' || !theme.label.trim()) {
    errors.push(`Missing theme label for ${theme.id}`);
  } else if (BUILTIN_PRESET_LOWER.has(theme.label.trim().toLowerCase())) {
    errors.push(`Theme label "${theme.label}" collides with a 2.37.0 built-in preset`);
  }
  if (theme.mode !== 'light' && theme.mode !== 'dark') {
    errors.push(`Invalid theme mode "${theme.mode}" (expected "light" or "dark")`);
  }

  const seeds = theme.seeds;
  if (!seeds || typeof seeds !== 'object' || Array.isArray(seeds)) {
    errors.push('Missing seeds object');
  } else {
    const actualSeedKeys = Object.keys(seeds);
    for (const k of SEED_KEYS) {
      if (!(k in seeds)) {
        errors.push(`Missing seeds.${k}`);
        continue;
      }
      const val = seeds[k];
      if (typeof val !== 'string' || !GO_THEME_HEX_RE.test(val)) {
        errors.push(`Invalid hex color for seeds.${k}: ${JSON.stringify(val)}`);
      } else if (k === 'homeGlow') {
        if (val.toUpperCase() !== '#00000000') {
          errors.push(`Expected seeds.homeGlow to be "#00000000", got ${JSON.stringify(val)}`);
        }
      } else if (!HEX6_RE.test(val)) {
        errors.push(`Expected 6-digit uppercase #RRGGBB for seeds.${k}, got ${JSON.stringify(val)}`);
      } else if (val.toUpperCase() === '#FFFFFF') {
        errors.push(`Pure #FFFFFF is forbidden for seeds.${k}`);
      }
    }
    for (const k of actualSeedKeys) {
      if (!SEED_KEYS.includes(k)) errors.push(`Unexpected seed key: seeds.${k}`);
    }
  }

  const syntax = theme.syntax;
  if (!syntax || typeof syntax !== 'object' || Array.isArray(syntax)) {
    errors.push('Missing syntax object');
  } else {
    const actualSyntaxKeys = Object.keys(syntax);
    for (const k of SYNTAX_KEYS) {
      if (!(k in syntax)) {
        errors.push(`Missing syntax.${k}`);
        continue;
      }
      const val = syntax[k];
      if (typeof val !== 'string' || !GO_THEME_HEX_RE.test(val) || !HEX6_RE.test(val)) {
        errors.push(`Invalid 6-digit uppercase #RRGGBB for syntax.${k}: ${JSON.stringify(val)}`);
      } else if (val.toUpperCase() === '#FFFFFF') {
        errors.push(`Pure #FFFFFF is forbidden for syntax.${k}`);
      }
    }
    for (const k of actualSyntaxKeys) {
      if (!SYNTAX_KEYS.includes(k)) errors.push(`Unexpected syntax key: syntax.${k}`);
    }
  }

  const serialized = JSON.stringify(theme, null, 2) + '\n';
  const byteLength = Buffer.byteLength(serialized, 'utf8');
  if (byteLength >= MAX_THEME_BYTES) {
    errors.push(`Theme payload (${byteLength}B) exceeds 2.37.0 limit (${MAX_THEME_BYTES}B)`);
  }
  return errors;
}

export function buildThemes({ rootDir = DEFAULT_ROOT, check = false } = {}) {
  const themesDir = path.join(rootDir, 'themes');
  const themes = buildThemeDefinitions(rootDir);
  const results = [];
  const drifts = [];

  for (const theme of themes) {
    const validationErrors = validateThemeItem(theme);
    if (validationErrors.length > 0) {
      throw new Error(`Theme validation failed for ${theme.id}:\n- ${validationErrors.join('\n- ')}`);
    }
    const fileName = `${theme.id}.json`;
    const filePath = path.join(themesDir, fileName);
    const content = JSON.stringify(theme, null, 2) + '\n';
    const bytes = Buffer.byteLength(content, 'utf8');

    if (check) {
      const existing = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : null;
      if (existing !== content) {
        drifts.push(existing === null ? `missing ${fileName}` : `drifted ${fileName}`);
      }
    } else {
      fs.mkdirSync(themesDir, { recursive: true });
      const prev = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : null;
      if (prev !== content) {
        fs.writeFileSync(filePath, content, 'utf8');
      }
    }
    results.push({ id: theme.id, label: theme.label, mode: theme.mode, filePath, bytes });
  }

  return { ok: drifts.length === 0, check, drifts, themes: results };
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
    const out = buildThemes({ rootDir, check });
    if (check && !out.ok) {
      console.error(`[build-themes] Drift detected: ${out.drifts.join(', ')}. Run \`node scripts/build-themes.mjs\`.`);
      process.exit(1);
    }
    console.log(
      `[build-themes] ${check ? 'Verified' : 'Built'} ${out.themes.length} native themes:`,
      out.themes.map((t) => `${t.id} (${t.mode}, ${t.bytes}B)`).join(', ')
    );
  } catch (err) {
    console.error(`[build-themes] Error: ${err?.message || err}`);
    process.exit(1);
  }
}

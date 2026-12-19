# Antigravity Parchment Theme (macOS)

[![Antigravity](https://img.shields.io/badge/Antigravity-2.42.0%20(2.36.0%2B)-D97757.svg)](https://github.com/pumblus/antigravity-parchment-theme)
[![Platform](https://img.shields.io/badge/platform-macOS-lightgrey.svg)](https://github.com/pumblus/antigravity-parchment-theme)
[![Node](https://img.shields.io/badge/node-%3E%3D22.0.0-339933.svg)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

[简体中文](./README.md) | English

A macOS-only lightweight personal fork of [@Anarcadia/chuanban-antigravity-theme-patch](https://github.com/Anarcadia/chuanban-antigravity-theme-patch) (MIT License, manifest version **`6.3.19-eric.2`**) for Google Antigravity on macOS (adapted for **2.41–2.42**, compatible with **2.36.0+**). It provides warm parchment / dark ink themes, full Simplified Chinese localization (including native Electron context menu IPC labels), a single-DB native context-popover Performance section, and a **standalone official Token Analytics MCP App** (`open_usage` / `query_usage`).

![Light parchment UI with winter snowfall, 4px outer bezel ring, and two-column hover card](assets/preview-light-main.png)

## What's Included

- **Warm Parchment / Dark Ink Themes**: Inspired by Anthropic's warm palette, switching automatically with the system or client between light (`#FAF9F5` / `#F0EEE6`) and dark (`#141413` / `#1F1E1C`). Uses a 5-sheet lazy `<style>` split, preserves Antigravity's native concentric corner radii, a native-style 4px outer bezel ring and subtle elevation on the composer, compatibility with winter snowfall and frost effects without obstructing input, removes harsh white highlights and floating widget shadows (including `.agy-scroll-bottom` / `.agy-scroll-top`), and neutralizes sidebar section highlights. Supports split `modules.themeColors` / `modules.editorialCss` controls, or set `"theme": false` to keep the official theme.
- **5,322 Chinese Translations & `[EN | 中文]` Toggle**: Covers Antigravity 2.41–2.42 UI, preferences, approval states, tool argument toggles, text direction, side-question `Topic:` & subagent `Message <name>`, built-in skill descriptions (zero-`:has()` two-line `/` slash menu wrapping), Swarm panel, and native context menu IPC labels; protects user-named settings sidebar workspaces/projects, forked-banner parent titles, the PDF viewer (true O(1) subtree isolation with holiday-snow sentinel guard), and community plugins from mis-translation while keeping `user/i18n.override.json` highest precedence; switch back to English anytime under Settings → Appearance.
- **Native Context Popover Performance Section & Standalone MCP App Token Analytics**: Appends a single-DB read-only local SQLite Performance section (`tok/s`, TTFT, and cache hit rate, filtering cloned parent rows in forked conversations) inside Antigravity's native context popover (no bottom-bar pill or background quota/lineage scanners); Token Analytics runs inside the unified plugin's standalone official MCP App (`mcp/token-analytics/` + `mcp_config.json`, `TA_CACHE_SCHEMA_REV = 8`, exposing `open_usage` and `query_usage`) with `All / App / CLI` scope switching, multi-date union filtering, `step_type=23` compaction billing, `/btw` deduplication, cold/hot disk cache, `Gemini Helium` + 2.42.0 label canonicalization, and Gemini 4 reference API rates.
- **Non-Invasive Mounting & CLI Upgrades**: Does not modify the `.asar` bundle. Hosted exclusively via Antigravity's native Plugin Sidecar alongside staged `themes/` and `mcp/token-analytics/`, falls back cleanly to Antigravity's native context menu while translating native IPC menu labels, keeps personal overrides in `~/.gemini/antigravity/theme-patch/user/` (preserved across upgrades, hot-reloaded in ~2.5s), and updates cleanly via `node install.mjs upgrade` / `--from-local`.

## More Previews

### Dark Ink Workbench & Flat Context Menu
![Dark ink workbench and flat context menu](assets/preview-dark-menu.png)

### Settings → Token Usage Analytics
![Settings token usage analytics panel](assets/preview-settings-analytics.png)

### Settings → Appearance (`[EN | 中文]` Toggle & In-App Updates)
![Settings appearance controls with EN/ZH toggle and in-app updates](assets/preview-appearance-controls.png)

## Installation & Maintenance

### Prerequisites

- **Platform & Runtime**: macOS with Google Antigravity `2.36.0+` (adapted for `2.41–2.42`). Running the installer requires Node.js `>= 22.0.0`; once installed, the native Antigravity Sidecar reuses the client's bundled Node `24.x`.
- **Fonts**: Proprietary fonts are not bundled in this repository. If `Anthropic Sans` / `Anthropic Serif` / `Anthropic Mono` are installed locally, they are enabled automatically; otherwise the UI falls back to `PingFang SC` and system fonts.

### Option 1: Install via an AI Agent

Ask your AI agent to read [`SKILL.md`](SKILL.md) and run `node install.mjs doctor` → `node install.mjs install` → `node install.mjs verify`.

### Option 2: Manual CLI Install

```bash
git clone https://github.com/pumblus/antigravity-parchment-theme.git
cd antigravity-parchment-theme
node install.mjs install
node install.mjs verify
```

### Common Commands

```bash
node install.mjs doctor          # Check environment, integrity, and Sidecar status
node install.mjs upgrade --check # Check for updates
node install.mjs upgrade         # Hot-update core files (preserves user/)
node install.mjs relaunch        # Restart Antigravity to reattach
node install.mjs rollback        # Roll back to the previous valid backup
node install.mjs uninstall       # Remove patch and Sidecar registration (keeps user/)
```

## Configuration (`user/config.json`)

User settings live in `~/.gemini/antigravity/theme-patch/user/config.json`, hot-reload in ~2.5s after saving, and are preserved across upgrades:

```json
{
  "metricsMode": "compact",
  "modules": {
    "theme": true,
    "i18n": true,
    "metrics": true
  }
}
```

- `"theme": false`: Disable visual and font overrides to keep the official Antigravity theme.
- `"i18n": false`: Disable Chinese localization (or toggle `[EN | 中文]` under Settings → Appearance).
- `"metrics": false`: Disable the read-only local SQLite Performance section inside the native context popover.

See [`SKILL.md`](SKILL.md) for all options and `custom.css` / `custom.js` / `i18n.override.json` overrides.

## Compliance & Boundaries

- This patch does not modify `.asar` bundles or binary signatures, provides no proxy or traffic interception, and never reads or exports account credentials.
- It is an unofficial frontend shell patch with read-only local SQLite analytics (background React Fiber quota polling is retired; quota is handled by Antigravity 2.39.0's native indicator), and remains in a gray area under commercial software Terms of Service (ToS).
- Not affiliated with Google or Anthropic. Use at your own risk; for zero risk, use only official marketplace plugins or MCP Apps, or run `node install.mjs uninstall` anytime to restore cleanly.

## Credits & Docs

- Thanks to [@Anarcadia](https://github.com/Anarcadia) and contributors to [`chuanban-antigravity-theme-patch`](https://github.com/Anarcadia/chuanban-antigravity-theme-patch). Windows, WSL, and Linux users should use the upstream repository directly.
- Docs: [Setup & Configuration (`SKILL.md`)](SKILL.md) · [Fork Diffs (`FORK.md`)](FORK.md) · [Changelog (`CHANGELOG.md`)](CHANGELOG.md)
- License: [MIT License](LICENSE)

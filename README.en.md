# Antigravity Parchment Theme (macOS)

[![Antigravity](https://img.shields.io/badge/Antigravity-2.40.0%20(2.36.0%2B)-D97757.svg)](https://github.com/pumblus/antigravity-parchment-theme)
[![Platform](https://img.shields.io/badge/platform-macOS-lightgrey.svg)](https://github.com/pumblus/antigravity-parchment-theme)
[![Node](https://img.shields.io/badge/node-%3E%3D22.0.0-339933.svg)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

[简体中文](./README.md) | English

A macOS-only personal fork of [@Anarcadia/chuanban-antigravity-theme-patch](https://github.com/Anarcadia/chuanban-antigravity-theme-patch) (MIT License, manifest version **`6.3.16-eric.2`**; continues on `6.3.16-eric.x` until Antigravity enables `enable-plugin-themes` for `v7`) for Google Antigravity on macOS (adapted for **2.40.0**, compatible with **2.36.0+**). It provides warm parchment / dark ink themes, full Simplified Chinese localization, a native context-popover Performance section, a **standalone official Token Analytics MCP App** (migrated out of Settings/CDP injection with `All / App / CLI` & multi-date filtering), and a flat context menu.

![Light parchment UI with winter snowfall, 4px outer bezel ring, and two-column hover card](assets/preview-light-main.png)

## What's Included

- **Warm Parchment / Dark Ink Themes**: Inspired by Anthropic's warm palette, switching automatically with the system or client between light (`#FAF9F5` / `#F0EEE6`) and dark (`#141413` / `#1F1E1C`). Preserves Antigravity 2.40.0's native concentric corner radii, a native-style 4px outer bezel ring and subtle elevation on the composer, compatibility with winter snowfall and frost effects without obstructing input, removes harsh white highlights and floating widget shadows (including `.agy-scroll-bottom` / `.agy-scroll-top`), and neutralizes sidebar section highlights. Supports split `modules.themeColors` / `modules.editorialCss` controls, or set `"theme": false` to keep the official theme while using the remaining features.
- **4,478 Chinese Translations & `[EN | 中文]` Toggle**: Covers the Antigravity 2.40.0 main UI, project settings subtitles, three-segment inline permission cards, local conversation forking, inbox snooze/wake, built-in skill descriptions (with zero-`:has()` two-line `/` slash menu wrapping), Swarm panel, and native context menu; protects forked-banner parent titles, the PDF viewer (true O(1) subtree isolation), and community plugins from mis-translation while keeping `user/i18n.override.json` highest precedence; switch back to English anytime under Settings → Appearance.
- **Native Context Popover Performance Section, External CLI Status & Standalone MCP App Token Analytics**: Appends a read-only local SQLite Performance section (`tok/s`, TTFT, and cache hit rate, filtering cloned parent rows in forked conversations) inside Antigravity 2.39.0/2.40.0's native context popover (background React Fiber quota polling retired); displays an idle-zero-footprint badge for active local `model-dispatch` external CLI tasks; migrates Token Analytics out of Settings modal & CDP injection into the unified plugin's standalone official MCP App (`mcp/token-analytics/` + `mcp_config.json`, `TA_CACHE_SCHEMA_REV = 8`), preserving `All / App / CLI` scope switching, multi-date union filtering, `step_type=23` compaction billing, `/btw` deduplication, cold/hot disk cache, and Gemini 4 (2026-12-01) reference API rates.
- **Flat Context Menu & External IDE Bridge**: One-click code block copy, open code files at exact line numbers in your local IDE, and open `.html` / `.pdf` / `.svg` files in a browser. Hold `Shift + Right-Click` to open the native menu anytime.
- **Non-Invasive Mounting & Dual-Source Hot Updater**: Does not modify the `.asar` bundle. Runs via Antigravity's native Plugin Sidecar alongside staged `themes/` and `mcp/token-analytics/`, retains the in-app dual-source updater (GitHub Releases + `--from-local` with MCP App sync), and keeps personal overrides in `~/.gemini/antigravity/theme-patch/user/` (preserved across upgrades, hot-reloaded in ~2.5s).

## More Previews

### Dark Ink Workbench & Flat Context Menu
![Dark ink workbench and flat context menu](assets/preview-dark-menu.png)

### Settings → Token Usage Analytics
![Settings token usage analytics panel](assets/preview-settings-analytics.png)

### Settings → Appearance (`[EN | 中文]` Toggle & In-App Updates)
![Settings appearance controls with EN/ZH toggle and in-app updates](assets/preview-appearance-controls.png)

## Installation & Maintenance

### Prerequisites

- **Platform & Runtime**: macOS with Google Antigravity `2.36.0+` (adapted for `2.40.0`). Running the installer requires Node.js `>= 22.0.0`; once installed, the native Antigravity Sidecar reuses the client's bundled Node `24.x`.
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
    "metrics": true,
    "quota": false,
    "contextMenu": true
  }
}
```

- `"theme": false`: Disable visual and font overrides to keep the official Antigravity theme.
- `"i18n": false`: Disable Chinese localization (or toggle `[EN | 中文]` under Settings → Appearance).
- `"metrics": false`: Disable the read-only local SQLite Performance section inside the native context popover (`quota` background polling is disabled by default; quota is served by Antigravity's native indicator).
- `"contextMenu": false`: Disable the custom context menu and restore the native one.

See [`SKILL.md`](SKILL.md) for all options and `custom.css` / `custom.js` / `i18n.override.json` overrides.

## Compliance & Boundaries

- This patch does not modify `.asar` bundles or binary signatures, provides no proxy or traffic interception, and never reads or exports account credentials.
- It is an unofficial frontend shell patch with read-only local SQLite analytics (background React Fiber quota polling is retired; quota is handled by Antigravity 2.39.0's native indicator), and remains in a gray area under commercial software Terms of Service (ToS).
- Not affiliated with Google or Anthropic. Use at your own risk; for zero risk, use only official marketplace plugins or MCP Apps, or run `node install.mjs uninstall` anytime to restore cleanly.

## Credits & Docs

- Thanks to [@Anarcadia](https://github.com/Anarcadia) and contributors to [`chuanban-antigravity-theme-patch`](https://github.com/Anarcadia/chuanban-antigravity-theme-patch). Windows, WSL, and Linux users should use the upstream repository directly.
- Docs: [Setup & Configuration (`SKILL.md`)](SKILL.md) · [Fork Diffs (`FORK.md`)](FORK.md) · [Changelog (`CHANGELOG.md`)](CHANGELOG.md)
- License: [MIT License](LICENSE)

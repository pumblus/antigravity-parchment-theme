# Antigravity Parchment Theme (macOS)

[![Antigravity](https://img.shields.io/badge/Antigravity-2.38.0%20(2.36.0%2B)-D97757.svg)](https://github.com/pumblus/antigravity-parchment-theme)
[![Platform](https://img.shields.io/badge/platform-macOS-lightgrey.svg)](https://github.com/pumblus/antigravity-parchment-theme)
[![Node](https://img.shields.io/badge/node-%3E%3D22.0.0-339933.svg)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

[简体中文](./README.md) | English

A macOS-only personal fork of [@Anarcadia/chuanban-antigravity-theme-patch](https://github.com/Anarcadia/chuanban-antigravity-theme-patch) (MIT License) for Google Antigravity on macOS (adapted for **2.38.0**, compatible with **2.36.0+**). It provides warm parchment / dark ink themes, Simplified Chinese localization, live metrics and quota display, local token analytics, and a flat context menu.

![Light parchment UI with 2.38.0 winter snowfall, 4px outer bezel ring, and two-column quota hover card](assets/preview-light-main.png)

## What's Included

- **Warm Parchment / Dark Ink Themes**: Inspired by Anthropic's warm palette, switching automatically with the system or client between light (`#FAF9F5` / `#F0EEE6`) and dark (`#141413` / `#1F1E1C`). Preserves Antigravity 2.38.0's native concentric corner radii, a native-style 4px outer bezel ring and subtle elevation on the composer, compatibility with the 2.38.0 winter snowfall and frost effects without obstructing input, and removes the harsh white highlight on top of sidebar buttons. Set `"theme": false` in config to keep the official theme while using the remaining features.
- **2,493 Chinese Translations & `[EN | 中文]` Toggle**: Covers the Antigravity 2.38.0 main UI, Swarm panel, and native context menu; fixes spacing between model names and reasoning levels (e.g., `Gemini 4 Neon 高`); excludes the sidebar PDF viewer to prevent mis-translation and lag; switch back to English anytime under Settings → Appearance.
- **Live Metrics, Quota Pill & Local Token Analytics**: Displays generation speed (`tok/s`), time to first token (`TTFT`), sub-agent summary, and `5h / weekly` quota remaining in the composer footer, with a hover card showing two-column breakdowns and reset timers (compatible with 2.38.0's native context icon and ≥80% warning state). Includes a read-only local SQLite token usage and reference cost panel in Settings.
- **Flat Context Menu & External IDE Bridge**: One-click code block copy, open code files at exact line numbers in your local IDE, and open `.html` / `.pdf` / `.svg` files in a browser. Hold `Shift + Right-Click` to open the native menu anytime.
- **Non-Invasive Mounting & Hot Reload**: Does not modify the `.asar` bundle. Runs via Antigravity's native Plugin Sidecar so it starts and stops with the app, supports in-app updates and local repo sync, and keeps personal overrides in `~/.gemini/antigravity/theme-patch/user/` (preserved across upgrades, hot-reloaded in ~2.5s).

## More Previews

### Dark Ink Workbench & Flat Context Menu
![Dark ink workbench and flat context menu](assets/preview-dark-menu.png)

### Settings → Token Usage Analytics
![Settings token usage analytics panel](assets/preview-settings-analytics.png)

### Settings → Appearance (`[EN | 中文]` Toggle & In-App Updates)
![Settings appearance controls with EN/ZH toggle and in-app updates](assets/preview-appearance-controls.png)

## Installation & Maintenance

### Prerequisites

- **Platform & Runtime**: macOS with Google Antigravity `2.36.0+` (adapted for `2.38.0`). Running the installer requires Node.js `>= 22.0.0`; once installed, the native Antigravity Sidecar reuses the client's bundled Node `24.x`.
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
    "quota": true,
    "contextMenu": true
  }
}
```

- `"theme": false`: Disable visual and font overrides to keep the official Antigravity theme.
- `"i18n": false`: Disable Chinese localization (or toggle `[EN | 中文]` under Settings → Appearance).
- `"quota": false`: Disable footer quota queries and display.
- `"contextMenu": false`: Disable the custom context menu and restore the native one.
- `"metricsMode": "full"`: Switch footer metrics from compact mode to full text labels.

See [`SKILL.md`](SKILL.md) for all options and `custom.css` / `custom.js` / `i18n.override.json` overrides.

## Compliance & Boundaries

- This patch does not modify `.asar` bundles or binary signatures, provides no proxy or traffic interception, and never reads or exports account credentials.
- It is an unofficial frontend shell patch and remains in a gray area under commercial software Terms of Service (ToS).
- The footer quota feature (`modules.quota`, enabled by default) calls the client's built-in quota endpoint. Conservative users can set `"quota": false` in `user/config.json` to stay strictly local and read-only, or use the upstream repository without the quota module.
- Not affiliated with Google or Anthropic. Use at your own risk.

## Credits & Docs

- Thanks to [@Anarcadia](https://github.com/Anarcadia) and contributors to [`chuanban-antigravity-theme-patch`](https://github.com/Anarcadia/chuanban-antigravity-theme-patch). Windows, WSL, and Linux users should use the upstream repository directly.
- Docs: [Setup & Configuration (`SKILL.md`)](SKILL.md) · [Fork Diffs (`FORK.md`)](FORK.md) · [Changelog (`CHANGELOG.md`)](CHANGELOG.md)
- License: [MIT License](LICENSE)

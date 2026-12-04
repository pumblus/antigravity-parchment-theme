# Repo Development Conventions

Consult when editing `core/theme.css`, `core/runtime.js`, `core/daemon.mjs`, `core/i18n.json`, or selectively fusing commits from `upstream` (`Anarcadia/chuanban-antigravity-theme-patch`).

## Scope & Selective Upstream Fusion

This fork is strictly **macOS-only** and intentionally excludes:
- Windows, WSL2, and Linux code paths (registry/HKCR probes, WSL UNC staging, cross-OS installers).
- Upstream `v6.1.0` Morandi skins (`meadow`, `forest-night`), 5/7-slot theme switchers, and Google Sans Flex.
- `--sync-user` overwriting, automated commercial font mirror downloads, `coldBootHealer` hard reloads, and external Chinese title scripts.

When fusing upstream commits, port macOS-applicable fixes/features selectively and record both included and excluded items in [FORK.md](../../FORK.md).

## Visual & CSS Invariants

Follow [anthropic-design/DESIGN.md](../../anthropic-design/DESIGN.md):
- **Palette:** warm parchment light (`#FAF9F5` / `#F0EEE6` / `#E3DACC`, `#141413` text, `1px solid #CCCBC8`) and Slate Dark (`#141413` / `#191917` / `#1F1E1C`, `#FAF9F5` text, `1px solid #3D3D3A`).
- **Hard bans & geometry invariants:** zero pure `#FFFFFF`, zero `:has()` selectors in `core/theme.css` and `core/runtime.js`, and zero `inset #FFFFFF` cold-white highlights anywhere (including native `.agy-sidebar-raised` / `[data-slot="toggle-group"] > button[data-pressed]`). Except for the composer's 4px outer bezel ring and subtle elevation variables (`--ag-composer-frame-elev*` / `--ag-composer-card-elev*`), all other regions and widgets strictly keep zero `box-shadow` elevations. Delegate all host UI border radii to Antigravity 2.38.0's native `--nux-*` concentric radius system; only own injected widgets (tooltips, pills, Token Analytics, custom context menu) retain B-class `--ag-radius-*` radii.
- **Accent discipline:** reserve Clay `#D97757` (hover `#C6613F`) for primary send CTAs and token-analytics heatmap scales.
- **6-sheet lazy lifecycle & theme toggle:** preserve the 6-sheet `<style>` split and clean teardown when `modules.theme: false`, `enabled: false`, or `--cleanup-only` runs.

## i18n Dictionary Invariants

- Keep `core/i18n.json` free of duplicates, case-insensitive collisions, and straight/curly quote collisions.
- Keep code editors, diff lines (`.view-lines`, `.code-line`), user identifiers/titles, and community plugin containers (`[data-ag-plugin-ui]`, `[data-ag-no-i18n]`, `[data-ag-sb-ui]`, `[data-ag-quota-ui]`) excluded from translation.
- Preserve `user/i18n.override.json` as highest precedence across DOM translation and context menus.

## Manifest & Release Hygiene

- Every modification under `core/` requires `node install.mjs build-manifest` before committing or testing integrity.
- When bumping a fork release (`<upstream>-eric.<n>`), keep `core/manifest.json`, `SKILL.md`, `README.md`, `FORK.md`, and `CHANGELOG.md` aligned and verify `node install.mjs pack`.

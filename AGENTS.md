# Antigravity Parchment Theme (Developer Guide)

macOS-only personal fork (`antigravity-parchment-theme`) of `Anarcadia/chuanban-antigravity-theme-patch` providing an Anthropic parchment/slate-dark theme, Chinese i18n, context-popover performance metrics, standalone Token Analytics MCP App (`mcp/token-analytics/`), and AGY native Plugin Sidecar hosting for Antigravity 2.41–2.42 (compatible with 2.36.0+).

Role split: this `AGENTS.md` governs developing and maintaining the repo (`core/*`, `mcp/token-analytics/*`, `themes/*`, `install.mjs`, `tests/`); for end-user installation or `user/` customization, follow [SKILL.md](SKILL.md). Shared engineering skills and domain docs live in `../dev-home/`.

## Toolchain & Verification

- **Runtime & package manager:** `npm`, Node >= 22 (SQLite metrics and MCP token analytics require Node >= 22.13.0).
- **MCP App bundle regeneration:** after any edit to `mcp/token-analytics/src/*`, run `npm run build:mcp-app` (`node scripts/build-mcp-app.mjs`) so bundled `app.html` and `server.mjs` stay in sync (`--check` verifies drift).
- **Manifest regeneration:** after any edit to `core/*`, run `node install.mjs build-manifest` so `core/manifest.json` SHA-256 hashes stay in sync (integrity checks and tests fail otherwise).
- **Completion checks:** run `npm run check` (syntax), `npm run test:unit` (fast offline suite), and `npm test` (full suite including Playwright DOM tests).
- **Deterministic release bundles:** run `node install.mjs pack` to generate `dist/` zips (including `core/`, `themes/`, and `mcp/token-analytics/`) and `dist/latest.json`.

## Context Pointers

- **Visual/CSS invariants, i18n zero-collision rules, & excluded upstream scope** → read [docs/agents/conventions.md](docs/agents/conventions.md) and [anthropic-design/DESIGN.md](anthropic-design/DESIGN.md).
- **Per-release upstream fusion diffs & verification history** → read [FORK.md](FORK.md).
- **End-user deployment, `doctor`/`verify`, & `user/` overrides** → read [SKILL.md](SKILL.md).
- **ADR & domain conventions** → read `../dev-home/docs/domain.md`.

## Guardrails

- Sandbox all test/dry-run CLI invocations with `--target-dir <tmp>` and omit `--register-service`; ask the user before running host-affecting `install`, `upgrade`, `relaunch`, or `uninstall`.
- Keep Antigravity binaries (`.asar`), `argv.json`, app shortcuts, and existing `user/` files untouched (no `--sync-user`, no `coldBootHealer`, no unsolicited `Page.reload`).
- Keep `execFile` bridges shell-free (avoid `spawnSync`/`execSync`/`shell: true`).

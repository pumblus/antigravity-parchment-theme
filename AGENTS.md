# Antigravity Parchment Theme (Developer Guide)

macOS-only personal fork (`antigravity-parchment-theme`) of `Anarcadia/chuanban-antigravity-theme-patch` providing an Anthropic parchment/slate-dark theme, Chinese i18n, metrics/quota UI, and AGY native Plugin Sidecar hosting for Antigravity 2.38.0 (compatible with 2.36.0+).

Role split: this `AGENTS.md` governs developing and maintaining the repo (`core/*`, `install.mjs`, `tests/`); for end-user installation or `user/` customization, follow [SKILL.md](SKILL.md). Shared engineering skills and tracker/domain docs live in `../dev-home/`.

## Toolchain & Verification

- **Runtime & package manager:** `npm`, Node >= 22 (SQLite metrics and token analytics require Node >= 22.13.0).
- **Manifest regeneration:** after any edit to `core/*`, run `node install.mjs build-manifest` so `core/manifest.json` SHA-256 hashes stay in sync (integrity checks and tests fail otherwise).
- **Completion checks:** run `npm run check` (syntax), `npm run test:unit` (fast offline suite), and `npm test` (full suite including Playwright DOM tests).
- **Deterministic release bundles:** run `node install.mjs pack` to generate `dist/` zips and `dist/latest.json`.

## Context Pointers

- **Visual/CSS invariants, i18n zero-collision rules, & excluded upstream scope** → read [docs/agents/conventions.md](docs/agents/conventions.md) and [anthropic-design/DESIGN.md](anthropic-design/DESIGN.md).
- **Per-release upstream fusion diffs & verification history** → read [FORK.md](FORK.md).
- **End-user deployment, `doctor`/`verify`, & `user/` overrides** → read [SKILL.md](SKILL.md).
- **GitHub issues, triage labels, & ADR conventions** → read `../dev-home/docs/issue-tracker.md`, `../dev-home/docs/triage-labels.md`, and `../dev-home/docs/domain.md`.

## Guardrails

- Sandbox all test/dry-run CLI invocations with `--target-dir <tmp>` and omit `--register-service`; ask the user before running host-affecting `install`, `upgrade`, `relaunch`, or `uninstall`.
- Keep Antigravity binaries (`.asar`), `argv.json`, app shortcuts, and existing `user/` files untouched (no `--sync-user`, no `coldBootHealer`, no unsolicited `Page.reload`).
- Keep `execFile` bridges shell-free (avoid `spawnSync`/`execSync`/`shell: true`).

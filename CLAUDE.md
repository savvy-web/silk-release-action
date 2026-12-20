# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Repository Overview

Private repository (`@savvy-web/silk-release-action`) holding the release action itself plus shared composite actions, reusable workflows, GitHub Projects automation, and internal GitHub tooling.

## Knowledge bundle (okf)

`okf/` is this repository's OKF knowledge bundle — decisions, conventions, gotchas, interfaces, limitations, modules, and runbooks, each one concept per file. `okf/index.md` is the entry point; start there. Load the concept that covers the subsystem you're touching rather than searching the tree cold:

- Architecture, entry points, the layer graph, phase steps: `okf/modules/release-action.md`
- OIDC/token auth, publishability rules, GitHub Packages: `okf/decisions/oidc-first-authentication.md`, `okf/decisions/never-set-github-token.md`, `okf/decisions/silk-publishability-rules.md`, `okf/limitations/github-packages-needs-workflow-token.md`
- SBOM/NTIA metadata: `okf/interfaces/sbom-config.md`
- Test strategy, layers-not-mocks, placement, characterization tests: `okf/modules/test-harness.md`, `okf/conventions/effect-service-doubles.md`, `okf/conventions/test-placement.md`, `okf/conventions/it-effect-vs-plain-it.md`, `okf/glossary/characterization-test.md`
- Output schema v2 shape and versioning: `okf/interfaces/release-output.md`, `okf/decisions/versioned-output-schema.md`
- Action inputs/outputs contract: `okf/interfaces/action-inputs.md`

**Phase-2 degradation — partly fixed, still partly live. Read before touching it.** The fixed publish-validation crash path and the load-bearing rule (a degraded step contributes a **finding**, never flips a boolean) are `okf/decisions/degraded-steps-contribute-findings.md`. What still degrades silently — and what a green run does not actually prove — is `okf/gotchas/phase-2-silent-degradation.md`. The `CHARACTERIZATION` test convention and how to count the cases correctly is `okf/glossary/characterization-test.md`. Load all three before changing a `steps/*` failure posture, or you will "fix" a test that is deliberately pinning a bug ([issue #216](https://github.com/savvy-web/silk-release-action/issues/216)).

### Vendored reference repos (`.repos/`)

One read-only submodule, managed via `savvy repos` (config in `.repos/config.json`, wiring in `.gitmodules`). Consult it before assuming an API shape; do not edit it. `node_modules` wins on any disagreement.

- `.repos/effect` — `Effect-TS/effect`, submodule pinned to the tag `effect@4.2.1`, matching the installed `effect` `4.2.1`. The `effected` catalog serves the Effect family at exact versions, so the lockfile's resolution is the version that counts: re-pin whenever the lockfile's `effect` moves, not only on a minor bump; if the two ever disagree, check `node_modules/effect/package.json` before trusting the submodule (sparse: `packages/effect`, `packages/vitest`, `migration`, `ai-docs`, `LLMS.md`, `MIGRATION.md`). Since rc.118 the former `effect/unstable/*` modules live at the top level (`effect/process`, `effect/http`, …; source under `packages/effect/src/<x>/`), and `effect/Encoding` is split into `effect/encoding/*`. The authority on what v4 exports, the v3→v4 migration notes, and the `@effect/vitest` reference. Services/tags live in `Context.ts` — there is no `ServiceMap.ts`. Note the rc line: the standalone `effect/SchemaError` module is gone; `SchemaError` is exported from `effect/Schema`. Since 4.1.0 the root `Crypto` module is gone: hashing, signing and randomness are `effect/crypto` services (`Digest`, `Signature`, `SecureRandom`, …), `NodeServices` carries none of them, and `@effect/platform-node`'s `NodeCrypto` supplies the Node layers.

(`.repos/effect-smol` and `.repos/effected` are gone — v4 development moved back to the main Effect monorepo, and the effected pin was dropped in 880cb45. For the `@effected/*` kit's surface, consult `node_modules` or the sibling checkout at `../../spencerbeggs/effected`.)

## Silk Release Action

TypeScript-based GitHub Action for automated release management with changesets. Entry points: `pre.ts`, `main.ts`, `post.ts`.

**Source layout.** `main.ts` is a 19-line entry guard only; composition lives in `src/program.ts` (read inputs → detect phase → six-arm switch) and the layer graph in `src/layers/`. Phase bodies are one module each under `src/steps/`. Also: `src/release/` (publish, releases, validation, reporting, publishability, `resolve-targets.ts`), `src/schema/` (`inputs.ts` and `outputs.ts` are the single decode/declare points, plus the output schema and projections), `src/utils/` (including `release-kind.ts`), `src/types/`, `src/changelog/` (bundled changelog workers). JSON Schema artifacts, all **versioned** under `schemas/<version>/`: `output.json` (the `result` document), `input.json` (the `.github/silk-release.json` shape) and `sbom-template.json` (the `sbom-config` input / `SILK_RELEASE_SBOM_TEMPLATE` document on its own, sharing the input's `sbom` section), `schemas/6.0/` today — kept under a version label so a newer schema can't silently move underneath a fixed path. Beside them sits a SchemaStore-shaped catalog: the `input` entry declares `catalog` (`fileMatch` `**/.github/silk-release.json` and `.jsonc`, the two spellings the loader reads), so the CLI writes this config's slice `schemas/catalogs/silk-release-action.json` and the merged `schemas/catalog.json` (the url-sorted union of every slice in `schemas/catalogs/`); the output payloads and the SBOM template have no file to match and declare none. `defineSchemastore` requires `name` — the slice's base name — since `@effected/schemastore` 0.17. The CLI writes one array item per line and Biome collapses short arrays, so run `pnpm lint:fix` after a `schema:build` that wrote anything; `schema:check` compares parsed content, so the formatted files stay `unchanged`. Both are generated by `effected schema` (the `@effected/plugin` tool that replaced `@effected/schemastore-cli`) from `lib/scripts/schemastore.config.ts`, which the scripts pass to the CLI explicitly (`src/` is action source only); it declares the three Effect Schema sources and derives every path and `$id` from `outputDir` + each entry's `hosted` identity — nothing is spelled by hand. The identities are three `HostedSchema` values built once in `src/schema/silk-release-config.ts` (`OutputSchemaIdentity` / `InputSchemaIdentity` / `SbomTemplateSchemaIdentity`, via `HostedSchema.github({ repo, path: "schemas", name, versions: OUTPUT_SCHEMA_VERSIONS, current: OUTPUT_SCHEMA_VERSION })`); `SCHEMA_URL`, `INPUT_SCHEMA_URL` and `SBOM_TEMPLATE_SCHEMA_URL` are their `$id` getters and the config receives the same values, so the URL a payload carries and the `$id` the CLI writes are one derivation. Every object is generated closed by the library's default (`@effected/schemastore` 0.12; the old `JSON_SCHEMA_OPTIONS` pin is gone), and `pnpm schema:check` — run before vitest by `ci:test` — is the whole guard; there is no separate derivation test, since the URL and the `$id` are one value. `@effected/schemastore` is therefore a runtime `dependency` (the bundle tree-shakes everything but `HostedSchema`; `ajv` does not land in `dist`). `pnpm schema:build` writes; `pnpm schema:check` is the same walk with no writes and fails when a build would write (stale artifact) or refuse (gate failure, or drift at a `published: true` label). The label is `published: false` today, so a contract change regenerates `6.0` in place; the schema label is independent of the action's version (`6.0` iterates freely ahead of the action's 6.0.0 release). Once a label is published, drift is answered by bumping `OUTPUT_SCHEMA_VERSION` and keeping the old label in `OUTPUT_SCHEMA_VERSIONS` as a frozen file; the CLI's pre-flight refuses to run if a frozen file's `$id` is absent or wrong. (The `5.x` labels shipped under the older `silk-release-action.<name>` file names and were not carried forward.) `--force` (sugar for `--drift=allow`) rewrites a published document in place — only to repair unparseable text. Runbook: `okf/runbooks/bump-output-schema-version.md`.

**Output schema shape (label `6.0`; the in-band `schemaVersion` field is gone).** The unit is the **workspace**, not the package: `publish.workspaces`/`validation.workspaces` are maps keyed by workspace name (plus an `order` array), each carrying `kind` (`github-only` | `github-with-packages`, from `utils/release-kind.ts`), `success`, `outcome`, `summary`, and a `packages` array. `status`/`noop`/`succeeded`/`hasFailures` are gone from every phase, replaced by `success` + `outcome` + `summary` + `failure` + `totals`. The publish phase's output discriminator is `phase: "publish"` — the `phase` *input* still accepts `publishing`; don't conflate the two. Details: `okf/interfaces/release-output.md`.

**Three-phase workflow:**

1. **Phase 1 (Branch Management)** - Push to `main` triggers changeset detection, creates/updates `changeset-release/main` branch and release PR. Versioning runs in-process (zero-install) via the bundled silk-engine `ReleasePlanner` — no consumer `ci:version` script, no `version-command` input
2. **Phase 2 (Validation)** - Push to release branch triggers build validation, publish dry-runs, release notes preview, and sticky comment updates
3. **Phase 3 (Publishing)** - Merge of release PR triggers multi-registry publishing, GitHub releases, and SBOM/attestation generation

**Snapshot phase** — explicit-only, never auto-detected. Set `phase: snapshot` plus `snapshot-tag` to publish unreleased versions as `<next>-<tag>-<datetime>` prereleases under a non-latest dist-tag: no commit, tag, GitHub release, release PR, or SBOM. Decision: `okf/decisions/snapshot-phase.md`.

For full architecture, module dependency graph, and per-module documentation: `okf/modules/release-action.md`

### Action Inputs

| Input | Required | Default | Description |
| ----- | -------- | ------- | ----------- |
| `app-client-id` | Yes | - | GitHub App client ID |
| `app-private-key` | Yes | - | GitHub App private key (PEM) |
| `github-token` | No | `""` | `secrets.GITHUB_TOKEN`; **required for GitHub Packages** (see below) |
| `release-branch` | No | `changeset-release/main` | Release branch name |
| `target-branch` | No | `main` | Target branch for release PR |
| `auto-merge` | No | `""` | Enable auto-merge on the release PR: `merge`, `squash`, `rebase`, or empty to disable |
| `dry-run` | No | `false` | Dry-run mode |
| `phase` | No | `""` | Explicitly set phase (skips auto-detection) |
| `snapshot-tag` | No | `""` | Dist-tag for `phase: snapshot` (required with it; `latest` refused). Publishes already-published packages as `<next>-<tag>-<datetime>` prereleases; never commits, tags or releases |
| `npm-token` | No | `""` | NPM token (OIDC fallback or first-time publish) |
| `strict-warnings` | No | `false` | Escalate warnings to failures (blocks auto-merge) |
| `sbom-config` | No | `""` | SBOM metadata JSON (schema-validated) |
| `custom-registries` | No | `""` | Custom registry auth (one per line): `<url>_authToken=<token>`, or for keyless pnpr publishing the pair `<url>_pnprWorkload=<audience>` + `<url>_authToken=<release-reader>` (the token becomes read-only; needs `id-token: write`) |
| `on-build` | No | `""` | Command run after the validation build; a non-zero exit fails Phase 2. Gate only — exit code is read, stderr is not; must not mutate the repo. Skipped in dry-run along with the build it gates; unset is a total no-op |
| `registry-confirm-timeout` | No | `180` | Seconds to wait after publishing for each npm version to resolve on its registry; `0` skips. Never fails the run — an unresolved version is reported as `held`. GitHub Packages and custom registries are probed too, with their read credential (a pnpr workload registry's paired reader), under a 20s ceiling capped by this value (no publish hold there); no credential or a 401/403 is `skipped`, never `held`. On npm the probe is anonymous and npm answers 404 for a private package read without credentials, so a private npm package reports `held` at the ceiling on every run unless `npm-token` is passed — pass it, or set `0` |

### Authentication Model

| Registry | Method | Notes |
| -------- | ------ | ----- |
| **npm** | OIDC | Trusted publishing; use `npm-token` for first publish or OIDC fallback |
| **JSR** | OIDC | Trusted publishing, no token needed |
| **GitHub Packages** | `github-token` input | **Required.** Pass `secrets.GITHUB_TOKEN` with `permissions: packages: write` |
| **Custom registries** | `custom-registries` input | Format: `https://registry.example.com/_authToken=<TOKEN>` |
| **pnpr (workload OIDC)** | `custom-registries` `_pnprWorkload` line | `pnpr_workload_<OIDC token>` minted per target right before the PUT (audience `https://registry.savvyweb.systems`, needs `id-token: write`); the paired `_authToken=<release-reader>` on the same `/npm/~savvy/` URL does every read. Auth record `workload-oidc (custom-registries)`. With `provenance: true` a pinned pnpm signs the upload and a signing failure fails the target, never retried unsigned: `okf/decisions/provenance-publish-client.md` |

**Never drop `github-token`.** A GitHub App installation token — including the one this action provisions — cannot access GitHub Packages at all; the sole exception is the default Actions token, which is what `github-token` carries. Omit the input and every Packages publish fails. `custom-registries` is not a substitute. `pre.ts` persists it to `GithubPackagesTokenState` and masks it.

**Removed inputs.** `skip-token-revoke` (an opt-out of cleaning up a live secret, buying nothing the one-hour expiry did not) and `pr-title-prefix` (never reached a real title — every branch that names packages or a version builds its own `release: …` string). Full list and rationale: `okf/decisions/removed-inputs.md`.

For full integration details and token plumbing: `okf/decisions/oidc-first-authentication.md`, `okf/decisions/never-set-github-token.md`.

### Integration Testing

Use `savvy-web/silk-integration` to test from feature branches:

1. Make changes and run tests: `pnpm ci:test`
2. Build: `pnpm build` (updates `dist/main.js`)
3. Push to feature branch
4. Trigger: `gh workflow run release.yml --repo savvy-web/silk-integration --ref main`
5. Watch: `gh run list --repo savvy-web/silk-integration --limit 1`

Full procedure: `okf/runbooks/integration-testing.md`.

### Dogfooding First-Party Dependencies

We author nearly every runtime dependency, so a bug or missing API can be fixed in its own repo and dogfooded here before publishing — the action is a **bundled** artifact, so a linked local build is baked into the committed `dist` the integration repo runs.

**For the link/override mechanisms, the full procedure, and the installed dependency line:**
→ `@./CLAUDE.dogfooding.md`

Load before linking a local library build, when a duplicate copy shows up in the bundle, or to check which dependency version a behaviour comes from. **Currently no link or override is active.** When one is, an override on a sibling repo's build must also be `injected` — otherwise a second `effect` instance enters the process and the failures are runtime, not type errors. `@savvy-web/github-action-effects` is **dead** — replaced wholesale by the `@effected/*` kit in [#191](https://github.com/savvy-web/silk-release-action/pull/191).

## Development & Release Cycle

### The `dev` branch convention

All in-progress feature work lands on a long-lived **`dev`** branch, never directly on `main`. `main` always reflects the last released state. Convention: `okf/conventions/dev-branch-flow.md`.

The shared release workflow at `savvy-web/.github/.github/workflows/release.yml` has a matching **`dev` branch**. Consumer repos pin their calling workflow to it (`uses: savvy-web/.github/.github/workflows/release.yml@dev`) so they exercise in-progress workflow changes before they reach `main`. The end-to-end test repo `savvy-web/silk-integration` pins `@dev`; **this repo's own `release.yml` pins `@main`** — the action under development is already the thing being tested here, and pinning the caller to `@dev` too would make a failed run ambiguous between the two. (See [Integration Testing](#integration-testing) and the dogfooding procedure above — Spencer initiates the integration runs.)

### Flow: `dev` → `main` → release

1. Feature work accumulates on `dev`; merge it into `main` when ready.
2. The push to `main` triggers **Phase 1** — changeset detection creates/updates `changeset-release/main` and the release PR.
3. Pushes to the release branch trigger **Phase 2** validation (build, publish dry-runs, release-notes preview, sticky comment).
4. Merging the release PR triggers **Phase 3** — publishing, Git tags, and a published GitHub release.
5. The push to `main` that merged the release PR fires `branch-sync.yml` (below), which closes the loop by evening `dev` out with `main`.

### `branch-sync.yml` — branch-pair housekeeping

Replaces the former `release-sync.yml`. Three concerns, three jobs, all running as the App bot so pushes bypass protection without recursing:

- **`promote`** — a `pnpm/config-deps` merge into `dev` opens or refreshes the `dev` → `main` PR with auto-merge.
- **`sync-dev`** — **any push to `main`** evens `dev` out with it. It keys off *`main` moving*, not off a release being published: a push to `main` that produces no release (a dependency promotion with no changeset) still has to even the branches out, and the old release-triggered form missed exactly that case. Merging `changeset-release/main` is itself a push to `main`, so the release path stays covered.
- **`major-tag`** — a published release moves the **`v<major>`** alias tag to the released commit.

`dev` is **force-reset only when git proves by patch-id that it holds nothing `main` lacks** — the unconditional hard reset the predecessor performed is gone. A `dev` that is genuinely ahead is preparing a release: it gets rebased, and if the rebase conflicts nothing is touched at all.

## Common Commands

### Linting and Formatting

```bash
pnpm lint              # Biome checks (no auto-fix)
pnpm lint:fix          # Biome with safe auto-fix
pnpm lint:fix:unsafe   # Biome with unsafe fixes
pnpm lint:md           # Markdown linting
pnpm lint:md:fix       # Markdown auto-fix
```

### Type Checking

```bash
pnpm typecheck         # turbo run types:check (cached)
pnpm types:check       # effect-tsgo tsc --noEmit directly, no cache
```

`effect-tsgo tsc --noEmit` is the checker: the TypeScript 7 compiler with the Effect language service (`@effect/tsgo`), served by the `effected` catalog as an exact pair with `typescript`. `tsconfig.json` extends `@effected/plugin/tsconfig/effect.json` after the action preset for the kit's rule profile. An Effect error fails the typecheck; warnings do not. Silence a deliberate one with `// @effect-diagnostics-next-line <rule>:off` plus a reason (`@ts-expect-error` does not reach Effect rules). Never run `effect-tsgo patch` or `setup`: both rewrite `node_modules`. Turbo wraps it as the `types:check` task for caching.

### Testing

```bash
pnpm test                              # Run all tests
pnpm test:watch                        # Watch mode
pnpm test:coverage                     # With coverage report
pnpm check:collection                  # Collection gate only
pnpm ci:test                           # The gate, then the suite with coverage
```

`ci:test` runs `scripts/check-test-collection.mjs` **before** vitest. A `*.test.ts` the runner's project discovery skips does not run, does not fail and does not appear in any report — the suite stays green over tests that never ran, and `--pass-with-no-tests` means collecting *nothing* also exits 0. The script asks vitest what it actually collected (`vitest list --json`) and diffs that against what is on disk, so it catches an exclusion rule nobody has learned about yet. `__test__/test-placement.test.ts` covers the same ground from the other side, against a known list of sanctioned directories.

`vitest.config.ts` states its one project and its tags explicitly (vitest-agent plugin 7 removed `AgentPlugin.discover()`): a new test file is collected only if it matches the project's `include`, and a file gets the `int`/`e2e` timeout only if it carries a `@module-tag` comment. Prefer the vitest-agent MCP `run_tests` tool with a `files` array to run specific files.

### Git Workflow

```bash
pnpm ci:version        # savvy changeset version && biome format --write . (this repo's own versioning)
```

### Pre-commit Hooks

Husky with lint-staged processes staged files on commit:

- `package.json` sorted and formatted with Biome
- TypeScript/JavaScript checked with Biome
- Markdown linted with `markdownlint-cli2`
- Shell scripts have executable bits removed
- YAML formatted with Prettier, validated with `yaml-lint`
- TypeScript changes trigger `tsc --noEmit`

Hooks skip in CI (`GITHUB_ACTIONS=1`) and during rebase/squash (except final commit).

## Code Quality Standards

### Biome Configuration

Strict rules enforced (see `biome.json`):

- Tabs, width 2 | Line width 120
- Lexicographic import ordering
- Forced `.js` extensions in imports
- Separated type imports (`separatedType` style)
- `node:` protocol required for Node.js imports
- Prefer `interface` over `type` for object shapes (Biome `useConsistentTypeDefinitions` rewrites `type X = {…}` to `interface`); use `type` for unions and aliases
- Explicit types required for exports (except tests/scripts)
- No import cycles | No unused variables (`ignoreRestSiblings: true`)

### TypeScript Configuration

- Module: ESNext with bundler resolution | Target: ES2022 | Strict mode
- `resolveJsonModule` enabled | tests import Vitest APIs explicitly (`import { describe, it, expect } from "vitest"`) — globals are not enabled

### Markdown Linting

Use `markdownlint-cli2` with config at `lib/configs/.markdownlint-cli2.jsonc`. Excludes `node_modules` and `dist`.

### Commit Messages

Conventional Commits format enforced via commitlint (`@commitlint/config-conventional`, 300 char body). PR titles and commit messages validated in CI.

## File Naming Conventions

- Lowercase filenames preferred
- Always use explicit `.js` extensions in imports
- `.jsonc` for JSON with comments
- `.ts` for source, `.test.ts` for tests

## Shared Actions and Workflows

**There is no `.github/actions/` directory.** The canon's `persistLocal` slot — which would emit a `.github/actions/local` composite for an `act` smoke loop — is **deliberately disabled** in `effected.toml` (`[action.persistLocal] enabled = false`): we do not run `act` locally, and committing a second copy of the bundle only adds weight to every checkout of the action. `act-test.yml` was removed with it rather than left pointing at a build that is never produced. Re-enabling `persistLocal` is a decision to start using `act`, not a default to restore. Decision: `okf/decisions/no-local-composite-action.md`.

Workflows in `.github/workflows/`:

| Workflow | Purpose |
| -------- | ------- |
| `release.yml` | This repo's own release; calls the shared workflow at `savvy-web/.github` pinned `@main` |
| `branch-sync.yml` | `dev`/`main` branch-pair housekeeping (above) |
| `silk-update.yml` | Config-dependency updates onto `pnpm/config-deps` (scheduled trigger currently commented out; `workflow_dispatch` only) |
| `claude.yml` | @claude mentions |
| `project-listener.yml` | Reusable; adds items to GitHub Projects |
| `dco.yml` | Developer Certificate of Origin sign-off check |

This repository uses the **simple release workflow** (private repo, no NPM packages).

## Project Structure

`src/` (see [Source layout](#silk-release-action) above and `src/CLAUDE.md`), `__test__/` (all tests — singular, see `__test__/CLAUDE.md`), `okf/` (the knowledge bundle — see [Knowledge bundle (okf)](#knowledge-bundle-okf) above), `.claude/{plans,skills}/`, `.github/{workflows,instructions,scripts,ISSUE_TEMPLATE}/`, `lib/{configs,scripts,turbo}/`, `scripts/`, `types/`, `docs/`, `schemas/`, `.changeset/`, `.husky/`, and root configs (`biome.json`, `tsconfig.json`, `turbo.json`, `vitest.config.ts`, `action.yml`, `effected.toml`).

## Adding New Workflows/Actions

### TypeScript Actions (Preferred)

Write action logic in TypeScript for type safety and testability. A new composite or TypeScript action gets its own `.github/actions/<action-name>/` directory with an `action.yml`; no such directory exists today (see [Shared Actions and Workflows](#shared-actions-and-workflows)).

### Reusable Workflows

Create in `.github/workflows/` with `workflow_call` trigger. Document required secrets and inputs.

**Path syntax:**

- **Within this repository:** `./.github/workflows/...`
- **From other repositories:** `savvy-web/silk-release-action/.github/workflows/...@main`

## Turborepo Configuration

- Strict environment mode | Global passthrough: `GITHUB_ACTIONS`, `CI`
- Three tasks, all cached: **`types:check`** (`effect-tsgo tsc --noEmit`, no dependencies), **`schema:build`** (`effected schema build` → `schemas/**`, `dependsOn: ["types:check"]`) and **`build:prod`** (`effected action build` → `dist/**`, `dependsOn: ["types:check", "schema:build"]`). The action's build config is the `[action]` table in `effected.toml` (`[action.entries]` pre/main/post, `[action.entries.workers]` for the two changelog bundles, `[action.build]`, `[action.persistLocal]`); there is no `action.config.ts` and no separate `validate` script — validation runs inside the build, which also import-checks every bundle in a fresh Node
- `types:check`'s `inputs` must mirror the `include` of the tsconfig `tsc` actually resolves (`@effected/plugin/tsconfig/action.json`), which covers root, `src/**`, `lib/**` and `__test__/**` in `.ts`/`.mts`/`.cts`, plus `types/**/*.d.ts`. When they drifted apart, a test-only change hit a cached FULL TURBO and reported a green typecheck without running one. `turbo.json` no longer carries a comment about it; the gotcha is the record. Keep the two lists in step. Gotcha: `okf/gotchas/turbo-typecheck-cache-inputs.md`.

## Environment Variables

Strict environment mode in Turbo. Declare new env vars in `turbo.json` under `globalPassThroughEnv` or task-specific `env`.

## Claude Code tooling

**There is no `.claude/commands/` directory.** Repo-specific commands were replaced by plugin skills and agents: the **silk** plugin (`/silk:*` skills, the `savvy-mcp` tools, `changeset-manager`/`turborepo`/`tsdoctor` agents), the **effected** plugin (the Effect v4 and GitHub-Actions skill suites plus the `action-engineer`, `effect-developer`, `effect-reviewer` and `effect-migrator` agents), **okfit** (the `okf/` knowledge bundle above), and **vitest-agent**. `pnpm claude` launches Claude Code with the local effected plugin directory linked (`--plugin-dir=../../spencerbeggs/effected/plugins/claude-code`), so plugin changes are dogfooded before release.

`.claude/` holds `plans/`, `skills/effected-construct-index`, `cache/` and `dogfood/`.

## GitHub App Configuration

Use GitHub App tokens (not PATs) for workflows.

**Required App permissions:**

- Repository: Actions (read), Checks (read/write), Contents (read/write), Issues (read/write), Pull Requests (read/write)
- Organization: Projects (read/write)

**Required secrets:**

| Secret | Purpose |
| ------ | ------- |
| `APP_CLIENT_ID` | GitHub App client ID (maps to `app-client-id` input) |
| `APP_PRIVATE_KEY` | GitHub App private key PEM (maps to `app-private-key` input) |
| `CLAUDE_CODE_OAUTH_TOKEN` | Claude Code integration |
| `CLAUDE_REVIEW_PAT` | User context operations (thread resolution) |
| `NPM_TOKEN` | NPM publishing (standard workflow only) |

## Important Notes

1. Never commit secrets (`.env` and credentials excluded from git)
2. Shell scripts are not executable (`chmod -x` enforced via lint-staged)
3. Biome is authoritative for all formatting decisions
4. Use changesets for package version management
5. GitHub App tokens preferred over PATs
6. GraphQL required for ProjectsV2 (REST only supports legacy Projects)
7. Track active work in GitHub issues

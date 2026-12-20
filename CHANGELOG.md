# @savvy-web/silk-release-action

## 5.13.0

### Features

#### Signed releases to a keyless registry

- A target on a pnpr workload registry (a `_pnprWorkload` line in `custom-registries`) that declares `provenance: true` now publishes with signed provenance. The action runs a pinned pnpm for that upload. Before this, the target published without provenance and the run only warned.

- If signing fails, the target fails and nothing is uploaded. Provenance cannot be added to a version later, so the action never retries without it. Re-run the job to publish the version

- A package whose `publishConfig` names a registry is refused, because pnpm would publish to that registry instead

- Targets on the public npm registry, GitHub Packages and custom registries with only an `_authToken` publish as before

### Bug Fixes

- Phase 1 accepts the changelog id `@savvy-web/silk/changelog`, which silk 6 writes to `.changeset/config.json`
- A failed git command logs what git printed, not only its exit code [#617][#617]

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @savvy-web/silk-effects | dependency | removed | 15.0.4 | — |
| @savvy-web/silk-engine | dependency | added | — | 6.0.2 |

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#617]: https://github.com/savvy-web/silk-release-action/pull/617

## 5.12.12

### Bug Fixes

- A check run that cannot be completed no longer fails the phase. Phase 1 (Create Release Branch, Update Release Branch, Check Release Branch), Phase 2 (Release Validation Summary, Build Validation, Link Issues from Commits) and the close-issues step now log a warning naming the check and carry on. The check run is left in progress and keeps its link. Before this fix, a `PATCH …check-runs/{id} failed (404)` sent right after the run was created failed the whole job, even though the release work had already succeeded. The bundled `@effected/github` also retries that 404 now, so the warning should be rare. Closes #563.

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/changesets | dependency | updated | ^0.17.0 | ^0.17.2 |
| @effected/git | dependency | updated | ^0.44.0 | ^0.45.0 |
| @effected/github-actions | dependency | updated | ^0.40.3 | ^0.42.0 |
| @effected/npm | dependency | updated | ^0.38.0 | ^0.38.1 |
| @effected/package-json | dependency | updated | ^0.35.3 | ^0.35.4 |
| @effected/sbom | dependency | updated | ^0.23.0 | ^0.23.1 |
| @effected/schemastore | dependency | updated | ^0.37.3 | ^0.37.4 |
| @effected/workspaces | dependency | updated | ^0.52.0 | ^0.52.2 |
| @savvy-web/silk-effects | dependency | updated | ^15.0.3 | ^15.0.4 |

[#613][#613]

### Maintenance

- The `phase`, `on-build` and `snapshot-tag` inputs are read with the kit's trimmed input reader. A value of only whitespace still counts as unset.
- GitHub context reads now ask only for the fields each step uses, so a missing unrelated runner variable can no longer fail them. [#613][#613]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#613]: https://github.com/savvy-web/silk-release-action/pull/613

## 5.12.11

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effect/platform-node | dependency | updated | 4.2.0 | 4.2.1 |
| @effected/changesets | dependency | updated | ^0.14.0 | ^0.17.0 |
| @effected/commands | dependency | updated | ^0.23.0 | ^0.26.0 |
| @effected/git | dependency | updated | ^0.40.0 | ^0.44.0 |
| @effected/github | dependency | updated | ^0.36.0 | ^0.38.0 |
| @effected/github-actions | dependency | updated | ^0.39.0 | ^0.40.3 |
| @effected/jsonc | dependency | updated | ^0.26.0 | ^0.27.0 |
| @effected/markdown | dependency | updated | ^0.36.0 | ^0.38.0 |
| @effected/npm | dependency | updated | ^0.36.0 | ^0.38.0 |
| @effected/package-json | dependency | updated | ^0.34.0 | ^0.35.3 |
| @effected/sbom | dependency | updated | ^0.22.0 | ^0.23.0 |
| @effected/schemastore | dependency | updated | ^0.36.0 | ^0.37.3 |
| @effected/semver | dependency | updated | ^0.25.0 | ^0.26.0 |
| @effected/workspaces | dependency | updated | ^0.50.0 | ^0.52.0 |
| @effected/yaml | dependency | updated | ^0.32.0 | ^0.34.0 |
| @savvy-web/silk-effects | dependency | updated | ^15.0.0 | ^15.0.3 |
| effect | dependency | updated | 4.2.0 | 4.2.1 |

[#610][#610]

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#610]: https://github.com/savvy-web/silk-release-action/pull/610

## 5.12.10

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/changesets | dependency | updated | ^0.14.0 | ^0.15.0 |
| @effected/commands | dependency | updated | ^0.23.0 | ^0.25.0 |
| @effected/git | dependency | updated | ^0.40.0 | ^0.42.0 |
| @effected/github | dependency | updated | ^0.36.0 | ^0.38.0 |
| @effected/github-actions | dependency | updated | ^0.39.0 | ^0.40.1 |
| @effected/jsonc | dependency | updated | ^0.26.0 | ^0.27.0 |
| @effected/markdown | dependency | updated | ^0.36.0 | ^0.37.0 |
| @effected/npm | dependency | updated | ^0.36.0 | ^0.37.1 |
| @effected/package-json | dependency | updated | ^0.34.0 | ^0.35.1 |
| @effected/sbom | dependency | updated | ^0.22.0 | ^0.23.0 |
| @effected/schemastore | dependency | updated | ^0.36.0 | ^0.37.1 |
| @effected/semver | dependency | updated | ^0.25.0 | ^0.26.0 |
| @effected/workspaces | dependency | updated | ^0.50.0 | ^0.51.1 |
| @effected/yaml | dependency | updated | ^0.32.0 | ^0.33.0 |
| @savvy-web/silk-effects | dependency | updated | ^15.0.0 | ^15.0.1 |

[#607][#607]

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#607]: https://github.com/savvy-web/silk-release-action/pull/607

## 5.12.9

### Bug Fixes

- Restores pull request links and author credits in the changelog lines Phase 1 writes. Since 5.12.0 every line was written without them, and each commit lookup logged `Could not fetch GitHub info for commit … no GitHub client configured` while the run stayed green.
- The bundled changelog worker now builds its own GitHub client from the App token Phase 1 already provides; no workflow change is needed.

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effect/platform-node | dependency | updated | 4.1.5 | 4.2.0 |
| @effected/changesets | dependency | updated | ^0.6.2 | ^0.14.0 |
| @effected/commands | dependency | updated | ^0.22.0 | ^0.23.0 |
| @effected/git | dependency | updated | ^0.34.0 | ^0.40.0 |
| @effected/github | dependency | updated | ^0.34.0 | ^0.36.0 |
| @effected/github-actions | dependency | updated | ^0.37.0 | ^0.39.0 |
| @effected/github-references | dependency | updated | ^0.15.0 | ^0.16.0 |
| @effected/jsonc | dependency | updated | ^0.25.0 | ^0.26.0 |
| @effected/markdown | dependency | updated | ^0.29.0 | ^0.36.0 |
| @effected/npm | dependency | updated | ^0.35.1 | ^0.36.0 |
| @effected/package-json | dependency | updated | ^0.32.2 | ^0.34.0 |
| @effected/sbom | dependency | updated | ^0.21.0 | ^0.22.0 |
| @effected/schemastore | dependency | updated | ^0.33.1 | ^0.36.0 |
| @effected/semver | dependency | updated | ^0.24.0 | ^0.25.0 |
| @effected/workspaces | dependency | updated | ^0.49.0 | ^0.50.0 |
| @effected/yaml | dependency | updated | ^0.30.0 | ^0.32.0 |
| @savvy-web/silk-effects | dependency | updated | ^14.0.1 | ^15.0.0 |
| effect | dependency | updated | 4.1.5 | 4.2.0 |

### Maintenance

- Moves the bundled action onto Effect 4.2 and the matching `@effected` kit release; release behaviour and the action's inputs and outputs are unchanged
- Type checking now runs the Effect language service (`effect-tsgo`) with the kit's rule profile

## 5.12.8

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @savvy-web/silk-effects | dependency | updated | ^14.0.3 | ^14.1.0 |

## 5.12.7

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effect/platform-node | dependency | updated | 4.1.5 | 4.1.7 |
| @effected/changesets | dependency | updated | ^0.6.2 | ^0.13.0 |
| @effected/git | dependency | updated | ^0.34.0 | ^0.37.0 |
| @effected/github | dependency | updated | ^0.34.0 | ^0.34.1 |
| @effected/github-actions | dependency | updated | ^0.37.0 | ^0.38.8 |
| @effected/markdown | dependency | updated | ^0.29.0 | ^0.35.0 |
| @effected/package-json | dependency | updated | ^0.32.2 | ^0.33.3 |
| @effected/sbom | dependency | updated | ^0.21.0 | ^0.21.1 |
| @effected/schemastore | dependency | updated | ^0.33.1 | ^0.35.1 |
| @effected/workspaces | dependency | updated | ^0.49.0 | ^0.49.7 |
| @effected/yaml | dependency | updated | ^0.30.0 | ^0.31.0 |
| @savvy-web/silk-effects | dependency | updated | ^14.0.1 | ^14.0.3 |
| effect | dependency | updated | 4.1.5 | 4.1.7 |

## 5.12.6

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effect/platform-node | dependency | updated | 4.1.5 | 4.1.7 |
| @effected/changesets | dependency | updated | ^0.7.0 | ^0.9.0 |
| @effected/github-actions | dependency | updated | ^0.38.1 | ^0.38.4 |
| @effected/markdown | dependency | updated | ^0.30.0 | ^0.32.0 |
| @effected/package-json | dependency | updated | ^0.32.2 | ^0.32.3 |
| @effected/schemastore | dependency | updated | ^0.33.1 | ^0.33.2 |
| @effected/workspaces | dependency | updated | ^0.49.1 | ^0.49.3 |
| @effected/yaml | dependency | updated | ^0.30.0 | ^0.31.0 |
| @savvy-web/silk-effects | dependency | updated | ^14.0.2 | ^14.0.3 |
| effect | dependency | updated | 4.1.5 | 4.1.7 |

## 5.12.5

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @savvy-web/silk-effects | dependency | updated | ^14.0.1 | ^14.0.2 |

## 5.12.4

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/changesets | dependency | updated | ^0.6.2 | ^0.7.0 |
| @effected/github | dependency | updated | ^0.34.0 | ^0.34.1 |
| @effected/github-actions | dependency | updated | ^0.37.0 | ^0.38.1 |
| @effected/markdown | dependency | updated | ^0.29.0 | ^0.30.0 |
| @effected/workspaces | dependency | updated | ^0.49.0 | ^0.49.1 |

## 5.12.3

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/github-actions | dependency | updated | ^0.36.1 | ^0.37.0 |
| @savvy-web/silk-effects | dependency | updated | ^14.0.0 | ^14.0.1 |

## 5.12.2

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effect/platform-node | dependency | updated | 4.1.4 | 4.1.5 |
| @effected/changesets | dependency | updated | ^0.6.1 | ^0.6.2 |
| @effected/git | dependency | updated | ^0.32.0 | ^0.34.0 |
| @effected/github | dependency | updated | ^0.33.0 | ^0.34.0 |
| @effected/github-actions | dependency | updated | ^0.35.0 | ^0.36.1 |
| @effected/workspaces | dependency | updated | ^0.48.1 | ^0.49.0 |
| @savvy-web/silk-effects | dependency | updated | ^13.0.1 | ^14.0.0 |
| effect | dependency | updated | 4.1.4 | 4.1.5 |

### Maintenance

- The runner log now uses the kit's step log. Each phase opens with a bold `ActionLogger.phase` heading. Each unit of work is an `ActionLogger.step` that folds its output on success under one result line, `✓ <name> · <duration>`, or `⚠` when it logged a warning. On failure it prints the output unfolded under `✗`. That covers issue linking, build validation, the per-package validate, publish and release units, Build & SBOM, registry confirmation, the validation check and the snapshot version and build. The validation check's result line now carries its conclusion. Inputs, outputs, the result schema and every step's failure behaviour are unchanged.

## 5.12.1

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/changesets | dependency | updated | ^0.6.0 | ^0.6.1 |
| @effected/github | dependency | updated | ^0.32.1 | ^0.33.0 |
| @effected/github-actions | dependency | updated | ^0.34.0 | ^0.35.0 |
| @effected/npm | dependency | updated | ^0.35.0 | ^0.35.1 |
| @effected/workspaces | dependency | updated | ^0.48.0 | ^0.48.1 |
| @savvy-web/silk-effects | dependency | updated | ^13.0.0 | ^13.0.1 |

## 5.12.0

### Breaking Changes

- Yarn is no longer a supported package manager. The action supports npm, pnpm and bun. On a repository that uses yarn (it has a `yarn.lock`, or a `packageManager` or `devEngines.packageManager` field that names yarn), every phase now fails at package-manager detection with `UnsupportedPackageManagerError`. Before this change it ran yarn for the Phase 2 build. Detection now refuses the repository instead of falling back to npm, because running npm against a yarn tree would build, pack and publish with the wrong package manager. A repository with no package-manager signal still falls back to npm, as before.

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effect/platform-node | dependency | updated | 4.1.3 | 4.1.4 |
| @effected/changesets | dependency | updated | ^0.4.1 | ^0.6.0 |
| @effected/commands | dependency | updated | ^0.21.0 | ^0.22.0 |
| @effected/github-actions | dependency | updated | ^0.33.1 | ^0.34.0 |
| @effected/npm | dependency | updated | ^0.34.0 | ^0.35.0 |
| @effected/package-json | dependency | updated | ^0.32.1 | ^0.32.2 |
| @effected/schemastore | dependency | updated | ^0.32.0 | ^0.33.1 |
| @effected/workspaces | dependency | updated | ^0.46.0 | ^0.48.0 |
| @savvy-web/silk-effects | dependency | updated | ^12.1.1 | ^13.0.0 |
| effect | dependency | updated | 4.1.3 | 4.1.4 |

## 5.11.3

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @savvy-web/silk-effects | dependency | updated | ^12.0.0 | ^12.1.1 |

## 5.11.2

### Bug Fixes

- Completing a check run right after creating it no longer fails Phase 1 or Phase 2 when GitHub briefly answers 404 for the new run. The completing request now retries the 404 three times over 1.75s, so a check such as Release Validation Summary or Create Release Branch is no longer left stuck in progress. Refs #563.

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/changesets | dependency | updated | ^0.4.0 | ^0.4.1 |
| @effected/github | dependency | updated | ^0.32.0 | ^0.32.1 |
| @effected/github-actions | dependency | updated | ^0.33.0 | ^0.33.1 |
| @effected/npm | dependency | updated | ^0.33.0 | ^0.34.0 |
| @effected/package-json | dependency | updated | ^0.32.0 | ^0.32.1 |
| @effected/workspaces | dependency | updated | ^0.45.0 | ^0.46.0 |

## 5.11.1

### Bug Fixes

- Phase 1 now fails before committing to the release branch when the version step left a changeset in `.changeset/` that names a package it just released. The changeset would otherwise be committed into the release PR and release the same package again on the next run. The commit step also logs how many changed paths and deletions it commits. Closes #558
- The SBOM pointer for the `…meta.tgz` documentation bundle is written into `meta/bundle.json`, which is the manifest `effected package build` emits. A package built with the older bundler still gets its pointer in `meta/tsdoctor.json` when that is the only manifest present
- Snapshot publishing reads a package that the registry knows but that lists no versions as never published, rather than failing the target [#559][#559]

### Build System

- The action now builds with `effected action build` from `@effected/plugin`, configured by the `[action]` table in `effected.toml`; the deprecated `@savvy-web/github-action-builder` and its `action.config.ts` are gone
- The committed bundles are 11–16% smaller and keep the same `dist/` file names, so `action.yml` is unchanged
- The changelog modules are still bundled as `dist/changelog-silk.js` and `dist/changelog-default.js`, and Phase 1 still loads them with a native `import()` [#559][#559]

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effect/platform-node | dependency | updated | ~4.1.2 | 4.1.3 |
| @effected/commands | dependency | updated | ^0.20.0 | ^0.21.0 |
| @effected/git | dependency | updated | ^0.30.0 | ^0.32.0 |
| @effected/github | dependency | updated | ^0.28.0 | ^0.32.0 |
| @effected/github-actions | dependency | updated | ^0.31.0 | ^0.33.0 |
| @effected/github-references | dependency | updated | ^0.14.0 | ^0.15.0 |
| @effected/jsonc | dependency | updated | ^0.23.0 | ^0.25.0 |
| @effected/markdown | dependency | updated | ^0.26.0 | ^0.29.0 |
| @effected/npm | dependency | updated | ^0.30.0 | ^0.33.0 |
| @effected/package-json | dependency | updated | ^0.29.0 | ^0.32.0 |
| @effected/sbom | dependency | updated | ^0.20.0 | ^0.21.0 |
| @effected/schemastore | dependency | updated | ^0.29.0 | ^0.32.0 |
| @effected/semver | dependency | updated | ^0.21.0 | ^0.24.0 |
| @effected/workspaces | dependency | updated | ^0.42.0 | ^0.45.0 |
| @effected/yaml | dependency | updated | ^0.28.0 | ^0.30.0 |
| @savvy-web/silk-effects | dependency | updated | ^11.0.1 | ^12.0.0 |
| effect | dependency | updated | ~4.1.2 | 4.1.3 |
| @effected/changesets | dependency | added | — | ^0.4.0 |

[#559][#559]

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#559]: https://github.com/savvy-web/silk-release-action/pull/559

## 5.11.0

### Features

- Each publish target's `auth` in the output gains `observed`: what npm reports it authenticated with (`oidc-exchange`, `configured-credential` or `unknown`), or `null` when no upload landed. `method` still records what the action set up.
- The per-target log line now says when trusted publishing was offered but npm used the configured token, or when npm's log could not confirm the exchange.

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/github | dependency | updated | ^0.28.0 | ^0.29.0 |
| @effected/github-actions | dependency | updated | ^0.31.0 | ^0.32.0 |
| @effected/jsonc | dependency | updated | ^0.23.0 | ^0.24.0 |
| @effected/markdown | dependency | updated | ^0.26.0 | ^0.27.0 |
| @effected/npm | dependency | updated | ^0.30.0 | ^0.30.1 |
| @effected/package-json | dependency | updated | ^0.29.0 | ^0.30.0 |
| @effected/sbom | dependency | updated | ^0.20.0 | ^0.20.1 |
| @effected/schemastore | dependency | updated | ^0.29.0 | ^0.30.0 |
| @effected/semver | dependency | updated | ^0.21.0 | ^0.22.0 |
| @effected/workspaces | dependency | updated | ^0.42.0 | ^0.43.0 |
| @effected/yaml | dependency | updated | ^0.28.0 | ^0.29.0 |

[#556][#556]

### Maintenance

- Log groups now use the kit's nesting-aware `ActionLogger.group` and `heading`, replacing the local wrapper. Log output keeps the same shape.
- The App JWT is now signed through the `Signature` service the action runtime provides, replacing the separately wired layer in the pre and post steps.
- Schema generation moved from the retired `schemastore` CLI to `effected schema`. [#556][#556]

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#556]: https://github.com/savvy-web/silk-release-action/pull/556

## 5.10.6

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @savvy-web/silk-effects | dependency | updated | ^11.0.0 | ^11.0.1 |

[#554][#554]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#554]: https://github.com/savvy-web/silk-release-action/pull/554

## 5.10.5

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effect/platform-node | dependency | updated | ~4.1.1 | ~4.1.2 |
| @effected/commands | dependency | updated | ^0.19.0 | ^0.20.0 |
| @effected/git | dependency | updated | ^0.29.0 | ^0.30.0 |
| @effected/github | dependency | updated | ^0.27.0 | ^0.28.0 |
| @effected/github-actions | dependency | updated | ^0.30.0 | ^0.31.0 |
| @effected/github-references | dependency | updated | ^0.13.0 | ^0.14.0 |
| @effected/jsonc | dependency | updated | ^0.22.0 | ^0.23.0 |
| @effected/markdown | dependency | updated | ^0.25.0 | ^0.26.0 |
| @effected/npm | dependency | updated | ^0.29.0 | ^0.30.0 |
| @effected/package-json | dependency | updated | ^0.28.0 | ^0.29.0 |
| @effected/sbom | dependency | updated | ^0.19.0 | ^0.20.0 |
| @effected/schemastore | dependency | updated | ^0.28.0 | ^0.29.0 |
| @effected/semver | dependency | updated | ^0.20.0 | ^0.21.0 |
| @effected/workspaces | dependency | updated | ^0.41.0 | ^0.42.0 |
| @effected/yaml | dependency | updated | ^0.27.0 | ^0.28.0 |
| effect | dependency | updated | ~4.1.1 | ~4.1.2 |

[#551][#551]

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#551]: https://github.com/savvy-web/silk-release-action/pull/551

## 5.10.4

### Bug Fixes

- Phase 3 with `dry-run: true` no longer publishes. Every registry target is packed and probed, then recorded as a `dry-run` skip: nothing is uploaded and no GitHub attestation is signed. In the `result` output a rehearsed package reports the `published` outcome it would have had, under the document's `dryRun: true`, the same way a dry-run release already reported `id: 0`. Before this, a dry run uploaded every tarball for real ([#459][#459])
- Issue linking on the release branch stops at the last merged release PR again, instead of walking the target branch's whole history. The release-PR lookup now asks GitHub for merge commits and filters to the release branch server-side. The merge-commit fallback in phase detection, which could never match, is fixed the same way ([#548][#548])

### Refactoring

- pnpr workload publishing mints its credential through the kit's `ActionsRegistryCredential.workload`. The OIDC token is never declassified inside the action, both the bare and the prefixed value are masked before the npmrc write, and the credential is the publish-only type no registry read accepts. The minted value, audience and failure messages are unchanged ([#534][#534]) [#549][#549]

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effect/platform-node | dependency | updated | ^4.0.6 | ~4.1.1 |
| @effected/commands | dependency | updated | ^0.17.0 | ^0.19.0 |
| @effected/git | dependency | updated | ^0.26.0 | ^0.29.0 |
| @effected/github | dependency | updated | ^0.25.1 | ^0.27.0 |
| @effected/github-actions | dependency | updated | ^0.28.2 | ^0.30.0 |
| @effected/github-references | dependency | updated | ^0.11.0 | ^0.13.0 |
| @effected/jsonc | dependency | updated | ^0.20.1 | ^0.22.0 |
| @effected/markdown | dependency | updated | ^0.23.0 | ^0.25.0 |
| @effected/npm | dependency | updated | ^0.27.1 | ^0.29.0 |
| @effected/package-json | dependency | updated | ^0.26.1 | ^0.28.0 |
| @effected/sbom | dependency | updated | ^0.17.0 | ^0.19.0 |
| @effected/schemastore | dependency | updated | ^0.26.3 | ^0.28.0 |
| @effected/semver | dependency | updated | ^0.18.0 | ^0.20.0 |
| @effected/workspaces | dependency | updated | ^0.39.1 | ^0.41.0 |
| @effected/yaml | dependency | updated | ^0.25.1 | ^0.27.0 |
| @savvy-web/silk-effects | dependency | updated | ^10.2.0 | ^11.0.0 |
| effect | dependency | updated | ^4.0.6 | ~4.1.1 |

[#549][#549]

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#459]: https://github.com/savvy-web/silk-release-action/issues/459

[#534]: https://github.com/savvy-web/silk-release-action/issues/534

[#548]: https://github.com/savvy-web/silk-release-action/issues/548

[#549]: https://github.com/savvy-web/silk-release-action/pull/549

## 5.10.3

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effect/platform-node | dependency | updated | ^4.0.6 | ^4.0.7 |
| @effected/commands | dependency | updated | ^0.17.0 | ^0.18.0 |
| @effected/git | dependency | updated | ^0.26.0 | ^0.27.0 |
| @effected/github | dependency | updated | ^0.25.1 | ^0.26.0 |
| @effected/github-actions | dependency | updated | ^0.28.2 | ^0.29.0 |
| @effected/github-references | dependency | updated | ^0.11.0 | ^0.12.0 |
| @effected/jsonc | dependency | updated | ^0.20.1 | ^0.21.0 |
| @effected/markdown | dependency | updated | ^0.23.0 | ^0.24.0 |
| @effected/npm | dependency | updated | ^0.27.1 | ^0.28.0 |
| @effected/package-json | dependency | updated | ^0.26.1 | ^0.27.0 |
| @effected/sbom | dependency | updated | ^0.17.0 | ^0.18.0 |
| @effected/schemastore | dependency | updated | ^0.26.3 | ^0.27.0 |
| @effected/semver | dependency | updated | ^0.18.0 | ^0.19.0 |
| @effected/workspaces | dependency | updated | ^0.39.1 | ^0.40.0 |
| @effected/yaml | dependency | updated | ^0.25.1 | ^0.26.0 |
| @savvy-web/silk-effects | dependency | updated | ^10.2.0 | ^10.2.1 |
| effect | dependency | updated | ^4.0.6 | ^4.0.7 |

[#546][#546]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#546]: https://github.com/savvy-web/silk-release-action/pull/546

## 5.10.2

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/commands | dependency | updated | ^0.16.0 | ^0.17.0 |
| @effected/git | dependency | updated | ^0.25.1 | ^0.26.0 |
| @effected/github-actions | dependency | updated | ^0.28.1 | ^0.28.2 |
| @effected/jsonc | dependency | updated | ^0.20.0 | ^0.20.1 |
| @effected/npm | dependency | updated | ^0.27.0 | ^0.27.1 |
| @effected/package-json | dependency | updated | ^0.26.0 | ^0.26.1 |
| @effected/schemastore | dependency | updated | ^0.26.2 | ^0.26.3 |
| @effected/workspaces | dependency | updated | ^0.39.0 | ^0.39.1 |
| @savvy-web/silk-effects | dependency | updated | ^10.1.0 | ^10.2.0 |

[#543][#543]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#543]: https://github.com/savvy-web/silk-release-action/pull/543

## 5.10.1

### Refactoring

- Both release-commit paths now read the working tree with `Git.status(cwd, { untrackedFiles: "all" })`, which lists a directory of only untracked files (pre mode's `.changeset/pre/`) file by file. The local `expandUntrackedDirectories` workaround is deleted. The release commit's contents are unchanged. Closes #531
- Ported to the breaking `@effected/*` 0.x releases: `MarkdownDocument` lookups return `Option`, `SemVer` comparisons are instance methods, and the OIDC issuer now requires `ActionOutputs`, which the action runtime provides. Every OIDC token the action mints is now masked in the log when it is issued. [#537][#537]

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/commands | dependency | updated | ^0.15.0 | ^0.16.0 |
| @effected/git | dependency | updated | ^0.24.0 | ^0.25.1 |
| @effected/github | dependency | updated | ^0.23.0 | ^0.25.1 |
| @effected/github-actions | dependency | updated | ^0.25.0 | ^0.28.1 |
| @effected/jsonc | dependency | updated | ^0.19.0 | ^0.20.0 |
| @effected/markdown | dependency | updated | ^0.20.0 | ^0.23.0 |
| @effected/npm | dependency | updated | ^0.25.0 | ^0.27.0 |
| @effected/package-json | dependency | updated | ^0.24.1 | ^0.26.0 |
| @effected/sbom | dependency | updated | ^0.15.0 | ^0.17.0 |
| @effected/schemastore | dependency | updated | ^0.25.0 | ^0.26.2 |
| @effected/semver | dependency | updated | ^0.15.0 | ^0.18.0 |
| @effected/workspaces | dependency | updated | ^0.36.1 | ^0.39.0 |
| @effected/yaml | dependency | updated | ^0.23.0 | ^0.25.1 |
| @savvy-web/silk-effects | dependency | updated | ^9.6.0 | ^10.1.0 |

[#537][#537]

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#537]: https://github.com/savvy-web/silk-release-action/pull/537

## 5.10.0

### Features

#### Keyless publishing to pnpr with a workload credential

- A `custom-registries` registry can now publish with a credential the action mints from the job's GitHub Actions OIDC token, so no standing publish secret is needed. Give one URL two lines, in either order:

```text
https://registry.savvyweb.systems/npm/~savvy/_pnprWorkload=https://registry.savvyweb.systems
https://registry.savvyweb.systems/npm/~savvy/_authToken=<release-reader>
```

- `_pnprWorkload=<audience>` carries no secret. Right before each upload the action mints `pnpr_workload_<OIDC token>` for that audience, masks it, writes it as the npmrc's only token for the URL, and publishes with token auth, with no retry and no fallback. The job needs `permissions: id-token: write`.
- The `_authToken` on the same URL becomes the read credential. The action uses it for the integrity probe, the snapshot never-published probe and post-publish confirmation, and never sends the minted credential on its own reads.
- `npm publish` itself fetches the package's metadata with the npmrc token before uploading, so pnpr receives and refuses the minted credential on that one request. npm catches the refusal and uploads anyway. The only checks lost are npm's own, which the action's integrity probe and explicit `--tag` already cover.
- Workload publishes run npm with `--fetch-retries=0`, so a pnpr 5xx surfaces in seconds instead of after npm's roughly 140 seconds of retries. Other registries keep npm's retries.
- The output's `auth.method` gains `workload-oidc` (credential `custom-registries`), and the per-target log line reads `auth: workload-oidc (custom-registries)`.
- A `_pnprWorkload` line with no paired `_authToken` fails that target as `no-read-credential`, naming the line to add, before any read or upload. Phase 2 reports the same misconfiguration as a Publish Validation error.
- A mint failure fails only that target and names `permissions: id-token: write`.
- Two `_pnprWorkload` lines for one URL, a non-http(s) audience, or a `_pnprWorkload` line on registry.npmjs.org or GitHub Packages fail the input decode with the line number.

### Bug Fixes

- A custom registry's 401/403 read hint now names the registry's full declared URL, path included, instead of a host-only `_authToken` line that would have keyed a different registry.
- The publish tally names targets that were already on the registry, for example `Published 13/13 registry target(s) (3 already on the registry)`, so it no longer reads as contradicting the closing line's upload count. [#535][#535]

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#535]: https://github.com/savvy-web/silk-release-action/pull/535

## 5.9.0

### Features

#### Per-target release filter

- A `publishConfig.targets` entry can declare `releases: "stable" | "prerelease" | "all"`. A target whose channel excludes the version being released is skipped as `filtered-by-releases`. Nothing is packed or uploaded for it, and the rest of the workspace still publishes. Phase 2 dry-runs only the targets that receive the version.

- Every publish now passes an explicit dist-tag: `latest` for a stable version, the prerelease channel (for example `beta`) otherwise. A prerelease no longer lands on `latest`.

- A `releases` value outside the three channels is a hard stop for that workspace, never a guess. Phase 3 fails only that workspace, and Phase 2 records an error finding.

- A `dist/prod/targets.json` written by a bundler older than the field keeps the channel declared in `package.json`.

#### Registry confirmation beyond npm

- `registry-confirm-timeout` now also confirms GitHub Packages and custom registries, reading each with the credential its publish used. They get a 20-second ceiling, since they have no publish-time hold. Each result reports one of these outcomes:

- `confirmed`

- `held`

- `skipped` with a reason:

  - `read-denied` (401/403)
  - `no-read-credential`
  - `not-probed` (JSR)

#### A fuller `result` output

- The `result` output now reports, for each registry publication:

- the `publishConfig.targets` key and `releases` channel

- the dist-tag used

- how the upload authenticated: `auth` with `method`, `credential` and any `fallback`, describing what the action set up

- why a confirmation was skipped

- npm's own provenance URL beside the GitHub attestation

- For each workspace it now reports:

- its release-filtered targets under `skipped`

- `releaseType`, `baseVersion` and `bumpType`, which now also reports `graduation` (leaving pre mode) and `prerelease` (a step inside it); validation's `bumpType` uses the same derivation

- whether the GitHub release is a prerelease

#### Clearer run log

- **Flat log groups.** Phase banners are header lines instead of groups that swallowed their contents, because GitHub Actions cannot nest groups.
- **Per-target publish lines.** Each line shows the target key, the host, the outcome, the dist-tag and the auth method with its credential source.
- **One vocabulary.** The summaries say "workspace" for the versioned unit and "registry target" for each upload.
- **Visible confirmation.** A confirmation line always states what was confirmed, held or skipped, and why.
- **Explained failures.** Auth-setup failures name the input that supplies the credential, a trusted-publishing fallback names its likely cause, and a 401/403 from a custom registry says a read credential is needed.

### Bug Fixes

- Phase 1 no longer fails in changesets pre mode with `FileSystem.readFile (.changeset/pre/)`. `changeset version` moves each consumed changeset into a new, untracked `.changeset/pre/` directory, which `git status` reports as a single directory entry; the release commit now carries the files inside it.
- Custom registries now publish with token auth from the first attempt. Trusted publishing exists only on registry.npmjs.org; offering the OIDC environment elsewhere cost a failed exchange, and npm then quietly fell back to the token.
- A release-filtered target is no longer counted as published, and the closing summary counts only uploads, not packages already on the registry.
- A release-filtered npm target is no longer polled for availability, which used to wait out the full ceiling and log a false "held" warning. [#530][#530]

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effect/platform-node | dependency | updated | ^4.0.5 | ^4.0.6 |
| @effected/commands | dependency | updated | ^0.14.0 | ^0.15.0 |
| @effected/git | dependency | updated | ^0.23.0 | ^0.24.0 |
| @effected/github | dependency | updated | ^0.21.0 | ^0.23.0 |
| @effected/github-actions | dependency | updated | ^0.23.1 | ^0.25.0 |
| @effected/github-references | dependency | updated | ^0.10.0 | ^0.11.0 |
| @effected/jsonc | dependency | updated | ^0.18.0 | ^0.19.0 |
| @effected/markdown | dependency | updated | ^0.19.0 | ^0.20.0 |
| @effected/npm | dependency | updated | ^0.23.0 | ^0.25.0 |
| @effected/package-json | dependency | updated | ^0.23.0 | ^0.24.1 |
| @effected/sbom | dependency | updated | ^0.13.0 | ^0.15.0 |
| @effected/schemastore | dependency | updated | ^0.24.0 | ^0.25.0 |
| @effected/semver | dependency | updated | ^0.14.0 | ^0.15.0 |
| @effected/workspaces | dependency | updated | ^0.35.0 | ^0.36.1 |
| @effected/yaml | dependency | updated | ^0.22.0 | ^0.23.0 |
| @savvy-web/silk-effects | dependency | updated | ^9.5.5 | ^9.6.0 |
| effect | dependency | updated | ^4.0.5 | ^4.0.6 |

[#530][#530]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#530]: https://github.com/savvy-web/silk-release-action/pull/530

## 5.8.1

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/github-actions | dependency | updated | ^0.23.0 | ^0.23.1 |
| @effected/markdown | dependency | updated | ^0.18.0 | ^0.19.0 |
| @savvy-web/silk-effects | dependency | updated | ^9.5.4 | ^9.5.5 |

[#526][#526]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#526]: https://github.com/savvy-web/silk-release-action/pull/526

## 5.8.0

### Bug Fixes

#### Shared release tags in the publish `result`

- When several github-only workspaces share one release tag (the single tag strategy), each workspace now maps to the shared tag and reports `released`. Previously every one of them was reported `failed` with `tag: null` and `release: null` (#520)
- A package whose name is a prefix of another (`@s/app` and `@s/app-web`) is no longer associated with the other package's shared release

#### Tighter JSON Schemas (label `6.0`)

- Counts, sizes and durations in the output schema are non-negative integers; the release PR number must be at least 1 and the release id is a non-negative integer (`0` in dry-run)
- `copyright.startYear` in the input schema is bounded to 1970 through 2100

#### Stricter SBOM config validation

- The SBOM config (`.github/silk-release.json`, the `sbom-config` input and `SILK_RELEASE_SBOM_TEMPLATE`) now rejects values it used to accept:

- empty supplier, publisher, holder or contact names

- `documentationUrl` and `supplier.url` values that are not `http` or `https` URLs

- contact emails without text on both sides of the `@`

- A config that decoded before can now fail to load. Fix the offending value, or remove the field, before upgrading. [#521][#521]

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effect/platform-node | dependency | updated | ^4.0.2 | ^4.0.5 |
| @effected/commands | dependency | updated | ^0.11.0 | ^0.14.0 |
| @effected/git | dependency | updated | ^0.20.0 | ^0.23.0 |
| @effected/github | dependency | updated | ^0.17.0 | ^0.21.0 |
| @effected/github-actions | dependency | updated | ^0.20.3 | ^0.23.0 |
| @effected/github-references | dependency | updated | ^0.7.0 | ^0.10.0 |
| @effected/jsonc | dependency | updated | ^0.15.1 | ^0.18.0 |
| @effected/markdown | dependency | updated | ^0.15.1 | ^0.18.0 |
| @effected/npm | dependency | updated | ^0.20.0 | ^0.23.0 |
| @effected/package-json | dependency | updated | ^0.20.1 | ^0.23.0 |
| @effected/sbom | dependency | updated | ^0.10.1 | ^0.13.0 |
| @effected/schemastore | dependency | updated | ^0.21.4 | ^0.24.0 |
| @effected/semver | dependency | updated | ^0.11.0 | ^0.14.0 |
| @effected/workspaces | dependency | updated | ^0.32.0 | ^0.35.0 |
| @effected/yaml | dependency | updated | ^0.19.1 | ^0.22.0 |
| @savvy-web/silk-effects | dependency | updated | ^9.5.0 | ^9.5.4 |
| effect | dependency | updated | ^4.0.2 | ^4.0.5 |

[#521][#521]

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#521]: https://github.com/savvy-web/silk-release-action/pull/521

## 5.7.10

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/github | dependency | updated | ^0.16.0 | ^0.17.0 |
| @effected/github-actions | dependency | updated | ^0.20.2 | ^0.20.3 |

[#516][#516]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#516]: https://github.com/savvy-web/silk-release-action/pull/516

## 5.7.9

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/github | dependency | updated | ^0.15.1 | ^0.16.0 |
| @effected/github-actions | dependency | updated | ^0.20.1 | ^0.20.2 |
| @effected/schemastore | dependency | updated | ^0.21.3 | ^0.21.4 |

[#512][#512]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#512]: https://github.com/savvy-web/silk-release-action/pull/512

## 5.7.8

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/schemastore | dependency | updated | ^0.21.2 | ^0.21.3 |

[#507][#507]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#507]: https://github.com/savvy-web/silk-release-action/pull/507

## 5.7.7

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effect/platform-node | dependency | updated | ^4.0.1 | ^4.0.2 |
| @effected/github-actions | dependency | updated | ^0.20.0 | ^0.20.1 |
| @effected/package-json | dependency | updated | ^0.20.0 | ^0.20.1 |
| @effected/sbom | dependency | updated | ^0.10.0 | ^0.10.1 |
| @effected/schemastore | dependency | updated | ^0.21.1 | ^0.21.2 |
| @savvy-web/silk-effects | dependency | updated | ^9.4.1 | ^9.5.0 |
| effect | dependency | updated | ^4.0.1 | ^4.0.2 |

[#504][#504]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#504]: https://github.com/savvy-web/silk-release-action/pull/504

## 5.7.6

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effect/platform-node | dependency | updated | ^4.0.0 | ^4.0.1 |
| @effected/github | dependency | updated | ^0.15.0 | ^0.15.1 |
| @effected/jsonc | dependency | updated | ^0.15.0 | ^0.15.1 |
| @effected/markdown | dependency | updated | ^0.15.0 | ^0.15.1 |
| @effected/schemastore | dependency | updated | ^0.20.0 | ^0.21.1 |
| @effected/workspaces | dependency | updated | ^0.31.0 | ^0.32.0 |
| @effected/yaml | dependency | updated | ^0.19.0 | ^0.19.1 |
| @savvy-web/silk-effects | dependency | updated | ^9.4.0 | ^9.4.1 |
| effect | dependency | updated | ^4.0.0 | ^4.0.1 |

[#499][#499]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#499]: https://github.com/savvy-web/silk-release-action/pull/499

## 5.7.5

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/schemastore | dependency | updated | ^0.18.0 | ^0.20.0 |

[#491][#491]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#491]: https://github.com/savvy-web/silk-release-action/pull/491

## 5.7.4

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effect/platform-node | dependency | updated | 4.0.0-rc.118 | ^4.0.0 |
| @effected/commands | dependency | updated | ^0.10.0 | ^0.11.0 |
| @effected/git | dependency | updated | ^0.18.1 | ^0.20.0 |
| @effected/github | dependency | updated | ^0.14.0 | ^0.15.0 |
| @effected/github-actions | dependency | updated | ^0.19.0 | ^0.20.0 |
| @effected/github-references | dependency | updated | ^0.6.0 | ^0.7.0 |
| @effected/jsonc | dependency | updated | ^0.14.0 | ^0.15.0 |
| @effected/markdown | dependency | updated | ^0.14.0 | ^0.15.0 |
| @effected/npm | dependency | updated | ^0.19.0 | ^0.20.0 |
| @effected/package-json | dependency | updated | ^0.19.1 | ^0.20.0 |
| @effected/sbom | dependency | updated | ^0.9.1 | ^0.10.0 |
| @effected/schemastore | dependency | updated | ^0.17.0 | ^0.18.0 |
| @effected/semver | dependency | updated | ^0.10.1 | ^0.11.0 |
| @effected/workspaces | dependency | updated | ^0.30.1 | ^0.31.0 |
| @effected/yaml | dependency | updated | ^0.18.0 | ^0.19.0 |
| @savvy-web/silk-effects | dependency | updated | ^9.2.2 | ^9.4.0 |
| effect | dependency | updated | 4.0.0-rc.118 | ^4.0.0 |

[#488][#488]

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#488]: https://github.com/savvy-web/silk-release-action/pull/488

## 5.7.3

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/workspaces | dependency | updated | ^0.30.2 | ^0.30.3 |
| @savvy-web/silk-effects | dependency | updated | ^9.3.0 | ^9.3.1 |

[#484][#484]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#484]: https://github.com/savvy-web/silk-release-action/pull/484

## 5.7.2

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/git | dependency | updated | ^0.18.1 | ^0.19.0 |
| @effected/github-actions | dependency | updated | ^0.19.0 | ^0.19.1 |
| @effected/workspaces | dependency | updated | ^0.30.1 | ^0.30.2 |
| @savvy-web/silk-effects | dependency | updated | ^9.2.2 | ^9.3.0 |

[#477][#477]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#477]: https://github.com/savvy-web/silk-release-action/pull/477

## 5.7.1

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/github-actions | dependency | updated | ^0.18.1 | ^0.19.0 |

[#471][#471]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#471]: https://github.com/savvy-web/silk-release-action/pull/471

## 5.7.0

### Features

#### SchemaStore catalog for the repository config

- The action now publishes a SchemaStore-shaped catalog beside its JSON Schema documents, at `schemas/catalog.json`. Its entry associates `.github/silk-release.json` and `.github/silk-release.jsonc` with the versioned `input` schema. An editor or schema tool that reads the catalog can offer completion and validation for that file without a `$schema` reference.

- The entry's `url` points at the current label (`schemas/6.0/input.json`), and its `versions` map lists every advertised label.

- The output payloads and the SBOM template carry their `$schema` URL as before. They have no file convention, so the catalog has no entry for them. [#468][#468]

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/schemastore | dependency | updated | ^0.16.0 | ^0.17.0 |

[#468][#468]

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#468]: https://github.com/savvy-web/silk-release-action/pull/468

## 5.6.1

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effect/platform-node | dependency | updated | 4.0.0-rc.117 | 4.0.0-rc.118 |
| @effected/commands | dependency | updated | ^0.9.0 | ^0.10.0 |
| @effected/git | dependency | updated | ^0.17.0 | ^0.18.1 |
| @effected/github | dependency | updated | ^0.13.0 | ^0.14.0 |
| @effected/github-actions | dependency | updated | ^0.17.0 | ^0.18.1 |
| @effected/github-references | dependency | updated | ^0.5.0 | ^0.6.0 |
| @effected/jsonc | dependency | updated | ^0.13.0 | ^0.14.0 |
| @effected/markdown | dependency | updated | ^0.12.1 | ^0.14.0 |
| @effected/npm | dependency | updated | ^0.17.0 | ^0.19.0 |
| @effected/package-json | dependency | updated | ^0.18.0 | ^0.19.1 |
| @effected/sbom | dependency | updated | ^0.8.1 | ^0.9.1 |
| @effected/schemastore | dependency | updated | ^0.15.2 | ^0.16.0 |
| @effected/semver | dependency | updated | ^0.9.0 | ^0.10.1 |
| @effected/workspaces | dependency | updated | ^0.28.0 | ^0.30.1 |
| @effected/yaml | dependency | updated | ^0.17.0 | ^0.18.0 |
| @savvy-web/silk-effects | dependency | updated | ^9.2.0 | ^9.2.2 |
| effect | dependency | updated | 4.0.0-rc.117 | 4.0.0-rc.118 |

[#464][#464]

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#464]: https://github.com/savvy-web/silk-release-action/pull/464

## 5.6.0

### Features

#### An explicit-only `snapshot` phase

- `phase: snapshot`, paired with a new `snapshot-tag` input, publishes
  already-published packages as prerelease versions under a non-`latest`
  dist-tag, without waiting for a real release. Useful for pulling an
  in-progress change into a consumer's CI before it ships.

```yaml
- uses: savvy-web/silk-release-action@v5
  with:
    phase: snapshot
    snapshot-tag: next
    app-client-id: ${{ vars.APP_CLIENT_ID }}
    app-private-key: ${{ secrets.APP_PRIVATE_KEY }}
    github-token: ${{ secrets.GITHUB_TOKEN }}
    npm-token: ${{ secrets.NPM_TOKEN }}
```

- `snapshot` is never auto-detected — it only runs when a workflow sets
  `phase: snapshot` explicitly. It refuses to run on the release branch, the
  target branch, or any non-branch ref (a tag or PR ref).

- Versions are calculated the same way Phase 1 calculates them, but as
  `<next>-<snapshot-tag>-<datetime>` prereleases (e.g.
  `1.4.0-next-20260927051500`) computed only in the job's working tree —
  nothing is committed or pushed. Publishing reuses the same target-resolution
  and publish machinery as Phase 3, and every upload goes out under the
  `snapshot-tag` dist-tag instead of `latest`.

- A package the registry has never published is **skipped**, not published —
  claiming `latest` on a first publish under a non-latest tag would be wrong,
  and a first publish belongs to a real release. A registry error other than
  "package not found" fails the run rather than being treated as
  never-published.

- No git tag, GitHub release, release PR, issue-closing, SBOM, or GitHub
  attestation is produced for a snapshot run (npm provenance still applies
  wherever a target already configures it). `dry-run` packs each package and
  reads the registry without uploading.

- A snapshot run's `result` output carries a new `phase: "snapshot"` variant,
  and the job summary includes a ready-to-paste `overrides:` block for pinning
  the exact published versions — pin those versions, not the tag, since a
  partial or re-run snapshot is not a stable set. When a published package
  depends on a sibling that was bumped but not published, the run warns and
  the summary lists the dangling pin; the run's outcome is unchanged.

### Bug Fixes

- The `result` and `phase` output descriptions in `action.yml` now point at
  the current `schemas/6.0/` output schema instead of a stale `5.2` URL [#460][#460]

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#460]: https://github.com/savvy-web/silk-release-action/pull/460

## 5.5.8

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @savvy-web/silk-effects | dependency | updated | ^9.1.2 | ^9.1.3 |

[#453][#453]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#453]: https://github.com/savvy-web/silk-release-action/pull/453

## 5.5.7

### Bug Fixes

- A re-run of the publishing phase now recovers an existing GitHub release only when GitHub reports it as a duplicate. Other release-creation failures are reported as-is instead of triggering a lookup by tag. [#450][#450]

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/pnpm-plugin-effect | config | updated | 0.10.0 | 0.11.1 |
| @effected/github | dependency | updated | 0.12.0 | 0.13.0 |
| @effected/github-actions | dependency | updated | 0.16.0 | 0.16.1 |
| @effected/markdown | dependency | updated | 0.12.0 | 0.12.1 |
| @effected/schemastore | dependency | updated | 0.15.0 | 0.15.1 |
| @effected/workspaces | dependency | updated | 0.25.0 | 0.26.0 |
| @effected/schemastore-cli | devDependency | updated | 0.15.0 | 0.15.1 |

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#450]: https://github.com/savvy-web/silk-release-action/pull/450

## 5.5.6

### Bug Fixes

- Fixed Phase 3 recovery runs failing when the GitHub releases already exist. GitHub answers a duplicate release with a `422` that the GitHub client classified as a rejection rather than "already exists", so each existing release was reported as an error. The action now looks up the release by tag and reuses it. If no release is found, it reports the original error. [#447][#447]

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#447]: https://github.com/savvy-web/silk-release-action/pull/447

## 5.5.5

### Bug Fixes

- Fixed registry publishing failing with `EBADDEVENGINES` in repositories that declare `devEngines.packageManager` as pnpm. npm checks the project's `devEngines` before every command, so `npm publish` run from the repository root rejected the pnpm declaration, including `onFail: "download"`. Publishing now runs npm with its local prefix set to `<RUNNER_TEMP>/silk-npm-prefix`, outside the repository. [#445][#445]

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#445]: https://github.com/savvy-web/silk-release-action/pull/445

## 5.5.4

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effect/platform-node | dependency | updated | 4.0.0-rc.116 | 4.0.0-rc.117 |
| @effected/commands | dependency | updated | ^0.8.0 | ^0.9.0 |
| @effected/git | dependency | updated | ^0.16.0 | ^0.17.0 |
| @effected/github | dependency | updated | ^0.11.0 | ^0.12.0 |
| @effected/github-actions | dependency | updated | ^0.15.0 | ^0.16.0 |
| @effected/github-references | dependency | updated | ^0.4.0 | ^0.5.0 |
| @effected/jsonc | dependency | updated | ^0.12.0 | ^0.13.0 |
| @effected/markdown | dependency | updated | ^0.11.0 | ^0.12.0 |
| @effected/npm | dependency | updated | ^0.15.0 | ^0.16.0 |
| @effected/package-json | dependency | updated | ^0.16.0 | ^0.17.0 |
| @effected/sbom | dependency | updated | ^0.7.0 | ^0.8.0 |
| @effected/schemastore | dependency | updated | ^0.14.0 | ^0.15.0 |
| @effected/semver | dependency | updated | ^0.8.0 | ^0.9.0 |
| @effected/workspaces | dependency | updated | ^0.24.1 | ^0.25.0 |
| @effected/yaml | dependency | updated | ^0.16.0 | ^0.17.0 |
| @savvy-web/silk-effects | dependency | updated | ^9.1.1 | ^9.1.2 |
| effect | dependency | updated | 4.0.0-rc.116 | 4.0.0-rc.117 |

[#440][#440]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#440]: https://github.com/savvy-web/silk-release-action/pull/440

## 5.5.3

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/github-actions | dependency | updated | ^0.14.0 | ^0.15.0 |
| @effected/workspaces | dependency | updated | ^0.24.0 | ^0.24.1 |
| @savvy-web/silk-effects | dependency | updated | ^9.1.0 | ^9.1.1 |

[#437][#437]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#437]: https://github.com/savvy-web/silk-release-action/pull/437

## 5.5.2

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effect/platform-node | dependency | updated | 4.0.0-rc.115 | 4.0.0-rc.116 |
| @effected/commands | dependency | updated | ^0.7.2 | ^0.8.0 |
| @effected/git | dependency | updated | ^0.15.2 | ^0.16.0 |
| @effected/github | dependency | updated | ^0.10.2 | ^0.11.0 |
| @effected/github-actions | dependency | updated | ^0.13.4 | ^0.14.0 |
| @effected/github-references | dependency | updated | ^0.3.1 | ^0.4.0 |
| @effected/jsonc | dependency | updated | ^0.11.1 | ^0.12.0 |
| @effected/markdown | dependency | updated | ^0.10.1 | ^0.11.0 |
| @effected/npm | dependency | updated | ^0.14.2 | ^0.15.0 |
| @effected/package-json | dependency | updated | ^0.15.1 | ^0.16.0 |
| @effected/sbom | dependency | updated | ^0.6.2 | ^0.7.0 |
| @effected/schemastore | dependency | updated | ^0.13.1 | ^0.14.0 |
| @effected/semver | dependency | updated | ^0.7.1 | ^0.8.0 |
| @effected/workspaces | dependency | updated | ^0.22.1 | ^0.24.0 |
| @effected/yaml | dependency | updated | ^0.15.2 | ^0.16.0 |
| @savvy-web/silk-effects | dependency | updated | ^9.0.1 | ^9.1.0 |
| effect | dependency | updated | 4.0.0-rc.115 | 4.0.0-rc.116 |

[#430][#430]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#430]: https://github.com/savvy-web/silk-release-action/pull/430

## 5.5.1

### Bug Fixes

- Every `npm pack` and `npm publish` the action runs now goes through `pnpm dlx npm@12` instead of `npm@11`, on a kit that decodes both the npm 11 and npm 12 `pack --json` shapes. npm 12.0.0 changed `pack --json` from an array to an object keyed by package name; with `@effected/npm@0.14.1` that made every publish fail with `PublishError kind:"output"` even though the tarball was written, and would have hit the moment a runner's npm moved to 12 ([#424][#424]). npm 12.0.2 also restores the bundled `sigstore` that 12.0.0 shipped without, so the other reason for holding at 11 is gone.

- `npm@12.0.2` requires Node `^22.22.2 || ^24.15.0 || >=26.0.0`; the pin moved on Node 26.9.0. Lowering the runtime floor below 24.15 produces an `npm warn cli … does not support Node.js` on every call — a warning, not a failure

### Tests

- Added a suite that drives the real `PackagePublish` service with the pinned executor over `pack --json` output recorded from the actual npm 11.19.1 and 12.0.2 binaries, so the pin and the installed `@effected/npm` are proven to decode each other without a network fetch in CI [#425][#425]

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/pnpm-plugin-effect | config | updated | 0.8.14 | 0.8.15 |
| @effected/github-actions | dependency | updated | 0.13.3 | 0.13.4 |
| @effected/npm | dependency | updated | 0.14.1 | 0.14.2 |

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#424]: https://github.com/savvy-web/silk-release-action/issues/424

[#425]: https://github.com/savvy-web/silk-release-action/pull/425

## 5.5.0

### Features

#### Post-publish registry availability confirmation

- New `registry-confirm-timeout` input (seconds, default `180`, `0` disables). After Phase 3 publishes and tags, the action polls each published npm package's exact `name@version` on its registry until it resolves or the ceiling elapses — npm's publish-time malware scan can hold a version back for a few minutes after a successful publish, and a downstream dispatch fired immediately can land inside that window.

- Per package: `available: boolean` and `availability: { status: "confirmed" | "held" | "skipped", waitedMs }`

- Totals: `packagesConfirmed`, `packagesHeld`; `summary` appends `· N package(s) held by the registry` when any package is held

- A hold never fails the run or changes `success`/`outcome` — the package is published, just not yet resolvable. Gate a follow-on dispatch on `totals.packagesHeld === 0` if it needs the registry to actually be serving the version

#### Publish output: workspace path, tag SHA, and package URLs

- `publish.workspaces[name].path` — the repo-relative workspace directory
- `publish.workspaces[name].tag.sha` — now the SHA from the tag-creation call itself, empty only on dry-run or when the tag could be neither created nor resolved
- `publish.workspaces[name].packages[].url` — the human-facing package page (npmjs.com, jsr.io, or the GitHub Packages page; `null` for a custom registry)
- `publish.workspaces[name].packages[].tarballUrl` — the registry's own tarball download URL, read back by the confirmation probe; `null` when not confirmed or not probed

### Bug Fixes

- Phase-2 build validation now reads diagnostics from both stdout and stderr, so a build failure with output only on stdout reports its actual annotations and error summary instead of the bare `Build failed`. The exit code alone remains the pass/fail verdict — no substring match on the word "error" is ever consulted. [#422][#422]

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#422]: https://github.com/savvy-web/silk-release-action/pull/422

## 5.4.8

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @savvy-web/silk-effects | dependency | updated | ^8.2.1 | ^9.0.1 |

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

## 5.4.7

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/commands | dependency | updated | ^0.7.1 | ^0.7.2 |
| @effected/git | dependency | updated | ^0.15.1 | ^0.15.2 |
| @effected/github | dependency | updated | ^0.10.1 | ^0.10.2 |
| @effected/github-actions | dependency | updated | ^0.13.2 | ^0.13.3 |
| @effected/github-references | dependency | updated | ^0.3.0 | ^0.3.1 |
| @effected/jsonc | dependency | updated | ^0.11.0 | ^0.11.1 |
| @effected/markdown | dependency | updated | ^0.10.0 | ^0.10.1 |
| @effected/npm | dependency | updated | ^0.14.0 | ^0.14.1 |
| @effected/package-json | dependency | updated | ^0.15.0 | ^0.15.1 |
| @effected/sbom | dependency | updated | ^0.6.1 | ^0.6.2 |
| @effected/schemastore | dependency | updated | ^0.13.0 | ^0.13.1 |
| @effected/semver | dependency | updated | ^0.7.0 | ^0.7.1 |
| @effected/workspaces | dependency | updated | ^0.22.0 | ^0.22.1 |
| @effected/yaml | dependency | updated | ^0.15.1 | ^0.15.2 |

[#416][#416]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#416]: https://github.com/savvy-web/silk-release-action/pull/416

## 5.4.6

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @savvy-web/silk-effects | dependency | updated | ^8.2.0 | ^8.2.1 |

[#413][#413]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#413]: https://github.com/savvy-web/silk-release-action/pull/413

## 5.4.5

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @savvy-web/silk-effects | dependency | updated | ^8.1.0 | ^8.2.0 |

[#410][#410]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#410]: https://github.com/savvy-web/silk-release-action/pull/410

## 5.4.4

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/github-actions | dependency | updated | ^0.13.1 | ^0.13.2 |

[#407][#407]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#407]: https://github.com/savvy-web/silk-release-action/pull/407

## 5.4.3

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/github-actions | dependency | updated | ^0.13.0 | ^0.13.1 |

[#404][#404]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#404]: https://github.com/savvy-web/silk-release-action/pull/404

## 5.4.2

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/schemastore | dependency | updated | ^0.12.0 | ^0.13.0 |
| @savvy-web/silk-effects | dependency | updated | ^8.0.5 | ^8.1.0 |

[#400][#400]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#400]: https://github.com/savvy-web/silk-release-action/pull/400

## 5.4.1

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @savvy-web/silk-effects | dependency | updated | ^8.0.4 | ^8.0.5 |

[#395][#395]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#395]: https://github.com/savvy-web/silk-release-action/pull/395

## 5.4.0

### Breaking Changes

#### Output schema label `6.0`: new URLs, `schemaVersion` removed

- The `result` output's `$schema` now points at `https://raw.githubusercontent.com/savvy-web/silk-release-action/main/schemas/6.0/output.json`. The version directory carries the label and the file names are bare — `output.json`, `input.json`, `sbom-template.json` — instead of `silk-release-action.output-5.2.json`. The `5.x` documents were removed rather than frozen; nothing consumed them under those names.

- The in-band `schemaVersion: "2"` field is gone from every phase's output. The version is the one in the `$schema` URL; branch on that instead:

```yaml
- run: echo "$RESULT" | jq -r '."$schema"'
  env:
    RESULT: ${{ steps.release.outputs.result }}
```

- The input config's `$schema` moves too: point `.github/silk-release.json` at `https://raw.githubusercontent.com/savvy-web/silk-release-action/main/schemas/6.0/input.json`. The schema label is independent of the action's version and iterates in place until the next major release.

### Features

#### The structured result in the log and the job summary

- The post phase prints the encoded `result` JSON in full and appends it to the job summary as a `### JSON output` block with a fenced JSON code block, so the document a later step reads from `steps.<id>.outputs.result` is readable without one — and after every other step's own output. The collapsed `Structured result output` log group at emit time is gone in favour of this.

#### SBOM template schema

- A third document, `schemas/6.0/sbom-template.json`, describes the `sbom-config` action input and the `SILK_RELEASE_SBOM_TEMPLATE` variable on their own: `{ "$schema": …, "sbom": { … } }` with `sbom` required. Its `sbom` section is generated from the same source as the input schema's, so a stored template can name its own schema without the two drifting.

### Tests

- `__test__/schemastore-config.test.ts` is removed: `pnpm schema:check` (run before vitest by `ci:test`) owns document drift, frozen-file identity and the ajv gate, and the identity-to-config agreement holds by construction [#391][#391]

### Build System

- `action.config.ts` no longer stubs `@cyclonedx/cyclonedx-library`'s optional plugins (the library is not in the tree); it stubs `supports-color` and `kerberos` instead, the two optional requires on the Azure blob path, so the bundle builds with zero warnings

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/schemastore | devDependency | removed | 0.11.0 | — |
| @effected/pnpm-plugin-effect | config | updated | 0.8.8 | 0.8.9 |
| @effected/schemastore-cli | devDependency | updated | 0.11.0 | 0.12.0 |
| @effected/schemastore | dependency | added | — | 0.12.0 |

- `@effected/schemastore` moves from a dev dependency to a runtime dependency: the action builds its schema identities with `HostedSchema` at startup, so the `$schema` URL it emits and the `$id` the CLI writes are one value. `ajv` no longer lands in the production tree — the validator engine moved into `@effected/schemastore-cli`.

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#391]: https://github.com/savvy-web/silk-release-action/pull/391

## 5.3.0

### Features

#### Output schema 5.2 and the schemastore CLI

- The `result` output's `$schema` now points at `https://raw.githubusercontent.com/savvy-web/silk-release-action/main/schemas/5.2/silk-release-action.output-5.2.json`. The document itself is unchanged apart from its `$id`; the label moved because the schema is regenerated in place by `@effected/schemastore-cli` while it is unpublished, and `5.0.0` was never consumed anywhere. The input schema (`SilkReleaseConfig`, referenced from `.github/silk-release.json` for editor completion) moves from the repository root to the same versioned layout, `schemas/5.2/silk-release-action.input-5.2.json`, and its `$id` moves with it: point `$schema` at `https://raw.githubusercontent.com/savvy-web/silk-release-action/main/schemas/5.2/silk-release-action.input-5.2.json`. Both labels come from one constant, `OUTPUT_SCHEMA_VERSION`.

#### The structured result is logged

- Every phase now prints the encoded `result` JSON, pretty-printed inside a collapsed `Structured result output` log group, at the moment it is set — the same document a later step reads from `steps.<id>.outputs.result`, visible without one.

### Build System

- Both JSON Schema artifacts are generated by `@effected/schemastore-cli` from `lib/scripts/schemastore.config.ts`, which derives every path and `$id` from one `outputDir`/`baseUrl` pair. `pnpm schema:build` writes; `pnpm schema:check` is the no-write CI gate and now runs as part of `ci:test`. `pnpm generate-schema`, `lib/scripts/generate-schema.ts` and its flags are gone.
- `__test__/schemastore-config.test.ts` replaces the drift test: content drift is the CLI's job, the test pins `SCHEMA_URL`/`INPUT_SCHEMA_URL` to the config-derived `$id`s. [#389][#389]

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/schemastore-cli | devDependency | added | — | 0.11.0 |

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#389]: https://github.com/savvy-web/silk-release-action/pull/389

## 5.2.6

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @savvy-web/silk-effects | dependency | updated | ^8.0.2 | ^8.0.4 |

[#386][#386]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#386]: https://github.com/savvy-web/silk-release-action/pull/386

## 5.2.5

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/commands | dependency | updated | ^0.7.0 | ^0.7.1 |

[#383][#383]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#383]: https://github.com/savvy-web/silk-release-action/pull/383

## 5.2.4

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/github-actions | dependency | updated | ^0.12.0 | ^0.13.0 |
| @effected/sbom | dependency | updated | ^0.6.0 | ^0.6.1 |
| @effected/workspaces | dependency | updated | ^0.21.1 | ^0.22.0 |
| @savvy-web/silk-effects | dependency | updated | ^8.0.1 | ^8.0.2 |

[#379][#379]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#379]: https://github.com/savvy-web/silk-release-action/pull/379

## 5.2.3

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/pnpm-plugin-effect | config | updated | 0.7.6 | 0.8.3 |
| @savvy-web/pnpm-plugin-silk | config | updated | 0.34.3 | 0.37.0 |
| @savvy-web/silk-effects | dependency | updated | ^7.5.2 | ^8.0.1 |
| @savvy-web/github-action-builder | devDependency | updated | ^2.3.4 | ^2.3.6 |
| @savvy-web/silk | devDependency | updated | ^3.15.2 | ^4.0.1 |
| @vitest-agent/plugin | devDependency | updated | ^3.0.2 | ^4.0.0 |
| @okfit/plugin | devDependency | added | — | ^0.3.3 |

### Other

- `effect` moves to `4.0.0-rc.115` through the `@effected` catalog; `Config.mapOrFail` became `Config.mapEffect` on the rc line
- The JSON Schema generator pins `onExcessProperty: "error"` so the published documents stay closed after rc.113 flipped core's default open — the committed schemas are unchanged
- The vendored `.repos/effect` reference is repinned to `effect@4.0.0-rc.115` [#375][#375]

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#375]: https://github.com/savvy-web/silk-release-action/pull/375

## 5.2.2

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/git | dependency | updated | ^0.12.0 | ^0.14.0 |
| @effected/workspaces | dependency | updated | ^0.20.1 | ^0.20.3 |
| @savvy-web/silk-effects | dependency | updated | ^7.5.1 | ^7.5.2 |

[#371][#371]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#371]: https://github.com/savvy-web/silk-release-action/pull/371

## 5.2.1

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @savvy-web/silk-effects | dependency | updated | ^7.3.2 | ^7.5.1 |

[#366][#366]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#366]: https://github.com/savvy-web/silk-release-action/pull/366

## 5.2.0

### Features

- Every numeric field in the `result` output is now declared as a JSON `integer`. All 31 of them — counts, byte sizes, the release PR number and the GitHub release id — previously lowered to a union of `number` and the string sentinels `"Infinity"`, `"-Infinity"` and `"NaN"`, because Effect's default number codec round-trips non-finite values as strings. The action never emitted those values, so no payload changes shape, but the published schema is now accurate and the 34 `title`/`description` annotations the union was swallowing are present again. No field was added, removed or retyped: `schemaVersion` remains `"2"` and the document stays at `schemas/5.0.0/`.
- `pnpm generate-schema` gains two flags. `--check` (alias `--dry-run`) reports what a run would write and writes nothing; `--allow-contract-change` (alias `--force`) writes through the published-version contract gate after a warning, for a schema version that has not shipped yet. The gate itself now comes from `@effected/schemastore`'s `contractChanges` policy rather than a hand-rolled preflight, and names the version it suggests bumping to when it refuses.

### Bug Fixes

- A workspace that declares no `version` is handled rather than assumed away. Publishability is decided by `publishConfig`, so a version-less private package or monorepo root is an ordinary shape. Such a package is now skipped during released-package detection instead of being treated as brand new and released without a version, and a release PR title or commit body renders it as its bare name instead of the literal `name@undefined`.

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/pnpm-plugin-effect | config | updated | 0.6.17 | 0.7.1 |
| @savvy-web/pnpm-plugin-silk | config | updated | 0.31.2 | 0.34.1 |
| @vitest-agent/plugin | devDependency | updated | ^2.5.4 | ^3.0.1 |
| pnpm | packageManager | updated | 11.25.0 | 11.26.0 |

- The two config-dependency bumps move the catalog: `effect` `4.0.0-rc.109` to `4.0.0-rc.112`, `@savvy-web/silk-effects` to `7.5.1`, `@effected/workspaces` to `0.20.1` and `@effected/schemastore` to `0.6.0`. [#363][#363]

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#363]: https://github.com/savvy-web/silk-release-action/pull/363

## 5.1.1

### Maintenance

- Removed the hand-written `.github/silk-release.schema.json`, which had drifted from the generated `silk-release-action.input.schema.json` (its `SBOMMetadataConfig`/`SBOMContact` definitions no longer matched the generated `SbomConfig`/`SbomContact`). `.github/silk-release.example.json` now points its `$schema` at the generated document, which describes the same wire format — no runtime decoding changes. If your own `.github/silk-release.json` references the old raw-GitHub URL for editor completion, repoint it at `silk-release-action.input.schema.json`.
- Removed `.github/workflows/act-test.yml`, which exercised `.github/actions/local` — a path this action's `persistLocal: { enabled: false }` setting never produces.
- Removed a duplicate, empty `src/types/global.d.ts` left over alongside the root `types/global.d.ts`. [#361][#361]

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#361]: https://github.com/savvy-web/silk-release-action/pull/361

## 5.1.0

### Features

- The `…<group>.meta.tgz` doc bundle now records an `sbom` pointer in `meta/tsdoctor.json` (`{ "path": "<unscoped>.sbom.json", "format": "cyclonedx-json" }`) beside the copied SBOM, so tsdoctor's fetcher can locate it without guessing the file name. An existing manifest keeps its other fields; a missing one is created as `{ "spec": 1, "sbom": … }`. [#357][#357]

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @savvy-web/silk-effects | dependency | updated | ^7.3.1 | ^7.3.2 |

[#357][#357]

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#357]: https://github.com/savvy-web/silk-release-action/pull/357

## 5.0.6

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @savvy-web/silk-effects | dependency | updated | ^7.3.0 | ^7.3.1 |

[#355][#355]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#355]: https://github.com/savvy-web/silk-release-action/pull/355

## 5.0.5

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/github-actions | dependency | updated | ^0.10.1 | ^0.10.2 |
| @effected/markdown | dependency | updated | ^0.7.0 | ^0.8.0 |

[#352][#352]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#352]: https://github.com/savvy-web/silk-release-action/pull/352

## 5.0.4

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @savvy-web/silk-effects | dependency | updated | ^7.2.0 | ^7.3.0 |

[#349][#349]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#349]: https://github.com/savvy-web/silk-release-action/pull/349

## 5.0.3

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @savvy-web/silk-effects | dependency | updated | ^7.1.4 | ^7.2.0 |

[#342][#342]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#342]: https://github.com/savvy-web/silk-release-action/pull/342

## 5.0.2

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @savvy-web/silk-effects | dependency | updated | ^7.1.3 | ^7.1.4 |

[#339][#339]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#339]: https://github.com/savvy-web/silk-release-action/pull/339

## 5.0.1

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/jsonc | dependency | updated | ^0.8.0 | ^0.8.1 |

[#336][#336]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#336]: https://github.com/savvy-web/silk-release-action/pull/336

## 5.0.0

### Breaking Changes

#### The structured output is workspace-centric (`schemaVersion: "2"`)

- All three phases' `result` output was package-centric with a workspace facade, joined by nullable string keys. The unit is now the **workspace** — the thing a changeset names, that gets a version, a git tag and a GitHub release. `publish.workspaces` and `validation.workspaces` are maps **keyed by workspace name**, each with an `order` array preserving the dependency-first sequence a JSON object cannot. Each workspace carries `kind` (`"github-only"` \| `"github-with-packages"`), `success`, `outcome`, `summary`, and a `packages` array — one entry per (package, registry) publication, the unit both a publish and a validation dry-run actually produce. A package carries the registry it targets, plus the build metadata (`directory`, sizes, `sbom`) that rides on it, since several publications can share one tarball packed once. A `github-only` workspace has `packages: []`. The publish phase's discriminator is `phase: "publish"`, not `"publishing"` (the `phase` *input* vocabulary is unchanged).

#### `status`, `noop`, `succeeded` and `hasFailures` are replaced by `success` + `outcome`

- These overlapping fields are gone from every phase and every level (`deriveStatus` and `ReleaseFlags` are gone with them) in favour of two orthogonal fields: `success` is the boolean gate, `outcome` is the taxonomy. A recovered publish and a fresh upload are both `success: true`, told apart by `outcome` — so a consumer filtering on `success` keeps working when a new outcome member is added. `summary`, `failure` and `totals` sit alongside at the phase level; a `summary` also sits on each workspace. Every summary is derived from the structured fields beside it and never authored independently, so the prose on the wire cannot drift from the data.

- Each phase has its own outcome enum, because the interesting states differ:

- **Branch management:** `nothing-to-release`, `branch-created`, `branch-updated`, `branch-unchanged`, `conflicted`.

- **Validation (phase):** `validated`, `nothing-to-release`, `build-failed`, `checks-failed`. **Validation (workspace):** `validated`, `nothing-to-validate`, `skipped`, `partial`, `failed`.

- **Publish (phase):** `released`, `nothing-to-release`, `partial`, `failed`, `blocked`. **Publish (workspace):** `published`, `recovered`, `failed`, `blocked`.

- `nothing-to-release`/`nothing-to-validate` cover the previous `noop` — an empty run, or a `github-only` workspace, is a success because nothing failed, not an absence of one. A package's `success` + `outcome` pair (renamed from `ready` + `status`) works the same way on both phases even though the outcome *values* differ, since a dry-run probe and an upload have genuinely different outcomes.

- The scalar `status` action output now carries the phase's own outcome label rather than one of four shared ones, and `succeeded` mirrors `success`.

#### The output schema is versioned at `schemas/5.0.0/`

- The emitted document moved from `silk-release-action.output.schema.json` at the repo root to `schemas/5.0.0/silk-release-action-5.0.0.json`, and `$schema` in every payload points at the new path, so an emitted payload keeps resolving to the shape it was written against instead of silently re-pointing at a newer contract.

### Features

#### An aborted publish now reports what it was going to do

- Publish-target resolution moved ahead of the build and SBOM gate, so every workspace's `kind` is known before the first step that can fail. A run that dies mid-build now emits the full workspace map with each entry `outcome: "blocked"` — never attempted, deliberately not `failed`, because the workspace did nothing wrong — plus a `failure` object recording **where** (`stage`) and **why** (`reason`). This is the first time a build error reaches the output at all.

#### `pnpm generate-schema` refuses to break a published schema

- It now checks the diff against the currently published version before writing anything. A `contract`-level change (which includes `default`, `examples`, `readOnly` and `writeOnly`, since consumers act on them even though the JSON Schema spec calls them annotations) against an already-published version fails the run, names every affected document, and says to bump — writing nothing, so the published file is never clobbered on the way to reporting that it would have been.

#### Phase 1 resolves the publish-target shape before the build

- The release plan's `Targets` column used to read `pending` for every package. Publishability is declared in `package.json`, so what a package publishes to is knowable before anything builds — only *how many* targets are ready needs the build. The column now renders `N target(s)`, or `🏷️ GitHub release only` for a package that publishes nowhere.

### Bug Fixes

- A wave of private tracking packages reported `npm: ✅` and `GitHub Packages: ✅` in the Publish Validation check, because both readiness flags were "nothing failed" booleans that started `true`. Each registry now renders `— none` when the wave has no target for it.
- The Build & SBOM gate generated an SBOM for every detected package, including packages with no publish target — writing a document into the package directory and attaching it to nothing, since release-asset upload is per-target. Such packages are now skipped and named in `sbomSkipped`, distinct from `sbomFailures`.
- The release PR title read `release: 31 packages` for a wave of two private tracking packages, because detection's publishable-package fallback claimed the entire publishable set was releasing when narrowing found nothing. Detection now runs over every workspace package with no fallback. A later widening of that basis then re-broke shared-scope stripping by pulling in changeset-ignored workspaces; the scope basis is now the release-eligible set specifically.
- Phase 2 reported `0 check(s) passed` for five passing checks, because the totals counted the human-readable `outcome` sentence instead of `status`. `checksPassed`, `checksFailed` and a new `checksWarning` now read `status` and sum to the number of checks.
- A validation run with nothing to validate reported `succeeded: false`. It is now `success: true` with `outcome: "nothing-to-release"` — nothing failed, so nothing is reported as failing. [#333][#333]

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#333]: https://github.com/savvy-web/silk-release-action/pull/333

## 4.6.14

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @savvy-web/silk-effects | dependency | updated | ^7.1.2 | ^7.1.3 |

[#323][#323]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#323]: https://github.com/savvy-web/silk-release-action/pull/323

## 4.6.13

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/package-json | dependency | updated | ^0.12.0 | ^0.13.0 |
| @effected/sbom | dependency | updated | ^0.4.3 | ^0.4.4 |
| @effected/workspaces | dependency | updated | ^0.18.2 | ^0.18.3 |

[#320][#320]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#320]: https://github.com/savvy-web/silk-release-action/pull/320

## 4.6.12

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/npm | dependency | updated | ^0.12.0 | ^0.12.1 |

[#313][#313]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#313]: https://github.com/savvy-web/silk-release-action/pull/313

## 4.6.11

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/github-actions | dependency | updated | ^0.10.0 | ^0.10.1 |
| @effected/jsonc | dependency | updated | ^0.7.0 | ^0.8.0 |
| @effected/markdown | dependency | updated | ^0.6.3 | ^0.7.0 |
| @effected/package-json | dependency | updated | ^0.11.0 | ^0.12.0 |
| @effected/sbom | dependency | updated | ^0.4.2 | ^0.4.3 |
| @effected/workspaces | dependency | updated | ^0.18.1 | ^0.18.2 |
| @effected/yaml | dependency | updated | ^0.11.0 | ^0.12.0 |
| @savvy-web/silk-effects | dependency | updated | ^7.1.1 | ^7.1.2 |

[#310][#310]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#310]: https://github.com/savvy-web/silk-release-action/pull/310

## 4.6.10

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/sbom | dependency | updated | ^0.4.1 | ^0.4.2 |
| @effected/workspaces | dependency | updated | ^0.18.0 | ^0.18.1 |
| @savvy-web/silk-effects | dependency | updated | ^7.1.0 | ^7.1.1 |

[#306][#306]

### Thanks

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#306]: https://github.com/savvy-web/silk-release-action/pull/306

## 4.6.9

### Refactoring

- Adopt `registryShortLabel`, `registryDisplayName` and `registryHost` from `@effected/npm` (effected#196) and delete the local `src/utils/registry-label.ts`. The kit carries this repo's vocabulary verbatim — `npm`/`github`/`jsr` short labels, `npm`/`GitHub Packages`/`JSR` display names, hostname fallback for a custom registry — so log-tree rows, publish summaries and report prose render identically to before.
- `__test__/registry-label.test.ts` now targets `@effected/npm` and serves as an adoption guard against upstream string drift. [#302][#302]

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @effected/git | dependency | updated | ^0.9.0 | ^0.10.0 |
| @effected/github | dependency | updated | ^0.7.0 | ^0.8.0 |
| @effected/github-actions | dependency | updated | ^0.9.2 | ^0.10.0 |
| @effected/npm | dependency | updated | ^0.11.1 | ^0.12.0 |
| @effected/package-json | dependency | updated | ^0.10.2 | ^0.11.0 |
| @savvy-web/silk | devDependency | updated | ^3.10.0 | ^3.10.1 |
| @vitest-agent/plugin | devDependency | updated | ^2.4.6 | ^2.4.7 |

[#302][#302]

### Thanks

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#302]: https://github.com/savvy-web/silk-release-action/pull/302

## 4.6.8

### Refactoring

- Source the bundled vanilla changesets changelog generator from silk-effects'
  `Changesets.vanillaChangelogFunctions` re-export instead of depending on
  `@changesets/changelog-git` directly. The action now carries a single
  changesets vendor surface — the same one backing the silk generator — and
  `@changesets/changelog-git` is no longer a direct dependency.

### Dependencies

- Adopts the Silk changesets wave. `@savvy-web/silk-effects` moves to a `^7.1.0`
  floor because `Changesets.vanillaChangelogFunctions` does not exist in `7.0.1`;
  the `@effected/*` bumps ride the `@effected/pnpm-plugin-effect` config-dependency
  pin, which is the kit's single version surface.

  | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @changesets/changelog-git | dependency | removed | 1.0.0 | — |  |
  | @effected/markdown | dependency | updated | ^0.6.2 | ^0.6.3 |  |
  | @effected/pnpm-plugin-effect | config | updated | 0.6.3 | 0.6.4 |  |
  | @effected/workspaces | dependency | updated | ^0.17.2 | ^0.18.0 |  |
  | @savvy-web/silk | dependency | updated | ^3.10.0 | ^3.10.1 |  |
  | @savvy-web/silk-effects | dependency | updated | ^7.0.1 | ^7.1.0 | [#297][#297] Thanks [@spencerbeggs](https://github.com/spencerbeggs)! |

[#297]: https://github.com/savvy-web/silk-release-action/pull/297

## 4.6.7

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @effected/markdown | dependency | updated | ^0.6.1 | ^0.6.2 |  |
  | @effected/workspaces | dependency | updated | ^0.17.1 | ^0.17.2 |  |
  | @effected/yaml | dependency | updated | ^0.10.0 | ^0.11.0 |  |
  | @savvy-web/silk-effects | dependency | updated | ^7.0.0 | ^7.0.1 | [#295][#295] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

[#295]: https://github.com/savvy-web/silk-release-action/pull/295

## 4.6.6

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @effected/markdown | dependency | updated | ^0.6.0 | ^0.6.1 | [#292][#292] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

[#292]: https://github.com/savvy-web/silk-release-action/pull/292

## 4.6.5

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @effected/workspaces | dependency | updated | ^0.17.0 | ^0.17.1 |  |
  | @savvy-web/silk-effects | dependency | updated | ^5.9.3 | ^7.0.0 | [#289][#289] Thanks [@spencerbeggs](https://github.com/spencerbeggs)! |

[#289]: https://github.com/savvy-web/silk-release-action/pull/289

## 4.6.4

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @effected/workspaces | dependency | updated | ^0.17.0 | ^0.17.1 | [#287][#287] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

[#287]: https://github.com/savvy-web/silk-release-action/pull/287

## 4.6.3

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @effected/workspaces | dependency | updated | ^0.16.0 | ^0.17.0 | [#278][#278] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

[#278]: https://github.com/savvy-web/silk-release-action/pull/278

## 4.6.2

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @effected/npm | dependency | updated | ^0.11.0 | ^0.11.1 |  |
  | @effected/workspaces | dependency | updated | ^0.15.1 | ^0.16.0 | [#273][#273] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

[#273]: https://github.com/savvy-web/silk-release-action/pull/273

## 4.6.1

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @effected/github-actions | dependency | updated | ^0.9.1 | ^0.9.2 |  |
  | @effected/workspaces | dependency | updated | ^0.14.2 | ^0.15.1 | [#270][#270] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

[#270]: https://github.com/savvy-web/silk-release-action/pull/270

## 4.6.0

### Bug Fixes

- ### A failed publish build now shows you why it failed
  When the publishing phase's Build & SBOM step failed, the job log carried only the exit summary — the group opened and went straight to the error annotation, and the compiler diagnostics appeared in no log at all. Root-causing a failed release meant reproducing the build out of band.

  The captured output is now re-emitted on failure. Both streams go out, because the producing tool decides which one it uses: turbo puts task output on stdout under `--output-logs=full`, while a bare compiler writes diagnostics to stderr. The failure annotation also falls back to the stdout tail when stderr is empty, replacing the bare `ci:build failed —` that a stdout-only tool used to produce.
  ### Comma-separated closing references link every issue, not just the first
  `Closes #247, #248 and #251` in a commit body linked only #247 — the rest of the list was silently dropped from the release. Closing references are now read with the list dialect from `@effected/github-references`, which reads the whole list, accepts the colon-tolerant `Closes: #5` spelling GitHub itself accepts, and ignores non-closing keywords such as `Refs`.
  ### Re-running the close-issues stage recovers a comment that never landed
  An issue whose close succeeded while its follow-up comment failed ended closed with no comment, and a re-run could not repair it: the already-closed check skipped the issue before reaching the comment.

  An already-closed linked issue is now skipped only when GitHub does not attribute its closure to the release pull request being processed. One that this release closed falls through to the comment, which is marker-guarded and therefore a no-op on an ordinary re-run. Attribution that cannot be established still skips — a courtesy comment is worth less than the false claim that posting unconditionally would put on issues closed manually or by an earlier release.

### Refactoring

- ### Managed sections moved onto the kit's region engine
  The release PR body and its sticky comments no longer scan and splice their own marker regions; `ManagedDocument` from `@effected/github-actions` owns the region grammar.

  Behaviour visible to a reader of the release PR:
  - The section provenance stamp moved from an HTML comment inside the content into region metadata, so the rendered body carries one less line of machinery per section.
  - Refreshing the staleness banners now rewrites only the banner regions, leaving every section's content and stamp byte-identical — previously a write re-rendered every section in order to refresh its banner.
  - The write-ordering guard picked up two refinements: a blank run id orders lexically rather than as zero, and write times compare as instants, so two offset spellings of the same moment order correctly.

  Existing release PRs and sticky comments migrate on the first write. The conversion carries each section's title, body and stamp across rather than stripping the old markers, so a release in flight keeps every result it had; it is idempotent, and a legacy region whose stamp cannot be read is left exactly where it is rather than removed. [#264][#264]

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @changesets/changelog-git | dependency | updated | 1.0.0-next.8 | 1.0.0 |  |
  | @effect/platform-node | dependency | updated | 4.0.0-beta.107 | 4.0.0-rc.109 |  |
  | @effected/commands | dependency | updated | ^0.4.0 | ^0.5.0 |  |
  | @effected/git | dependency | updated | ^0.8.0 | ^0.9.0 |  |
  | @effected/github | dependency | updated | ^0.4.3 | ^0.7.0 |  |
  | @effected/github-actions | dependency | updated | ^0.7.0 | ^0.9.1 |  |
  | @effected/jsonc | dependency | updated | ^0.6.0 | ^0.7.0 |  |
  | @effected/markdown | dependency | updated | ^0.5.1 | ^0.6.0 |  |
  | @effected/npm | dependency | updated | ^0.9.0 | ^0.11.0 |  |
  | @effected/package-json | dependency | updated | ^0.9.0 | ^0.10.2 |  |
  | @effected/sbom | dependency | updated | ^0.3.1 | ^0.4.1 |  |
  | @effected/semver | dependency | updated | ^0.4.0 | ^0.5.0 |  |
  | @effected/workspaces | dependency | updated | ^0.13.0 | ^0.14.2 |  |
  | @effected/yaml | dependency | updated | ^0.8.0 | ^0.10.0 |  |
  | @savvy-web/silk-effects | dependency | updated | ^5.9.0 | ^5.9.3 |  |
  | effect | dependency | updated | 4.0.0-beta.107 | 4.0.0-rc.109 |  |
  | @effected/github-references | dependency | added | — | ^0.1.0 | [#264][#264] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

### Patch Changes

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#264]: https://github.com/savvy-web/silk-release-action/pull/264

## 4.5.2

### Bug Fixes

- The "Closed by release PR #N merge." comment posted on a linked issue during Phase 3 publishing is now written through the kit's `commentOnce`, keyed by a hidden marker scoped to the release PR. A re-run of the publishing phase can no longer post the comment twice, even in the partial-failure window between closing the issue and commenting on it — the close-before-comment ordering is retained as a second line of defense, not replaced.

### Refactoring

- Closing-keyword reference parsing (`closes/fixes/resolves #N` in commit messages) now uses the shared `harvestIssueReferences` grammar from `@effected/github` instead of a local regular expression. Behavior is unchanged. [#257][#257]

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @changesets/changelog-git | dependency | updated | 1.0.0-next.8 | 1.0.0 |  |
  | @effect/platform-node | dependency | updated | 4.0.0-beta.107 | 4.0.0-rc.109 |  |
  | @effected/commands | dependency | updated | ^0.4.0 | ^0.5.0 |  |
  | @effected/git | dependency | updated | ^0.8.0 | ^0.9.0 |  |
  | @effected/github | dependency | updated | ^0.4.3 | ^0.6.0 |  |
  | @effected/github-actions | dependency | updated | ^0.7.0 | ^0.9.0 |  |
  | @effected/jsonc | dependency | updated | ^0.6.0 | ^0.7.0 |  |
  | @effected/markdown | dependency | updated | ^0.5.1 | ^0.6.0 |  |
  | @effected/npm | dependency | updated | ^0.9.0 | ^0.10.0 |  |
  | @effected/package-json | dependency | updated | ^0.9.0 | ^0.10.0 |  |
  | @effected/sbom | dependency | updated | ^0.3.1 | ^0.4.0 |  |
  | @effected/semver | dependency | updated | ^0.4.0 | ^0.5.0 |  |
  | @effected/workspaces | dependency | updated | ^0.13.0 | ^0.14.0 |  |
  | @effected/yaml | dependency | updated | ^0.8.0 | ^0.10.0 |  |
  | @savvy-web/silk-effects | dependency | updated | ^5.9.0 | ^5.9.2 |  |
  | effect | dependency | updated | 4.0.0-beta.107 | 4.0.0-rc.109 | [#257][#257] Thanks [@spencerbeggs](https://github.com/spencerbeggs)! |

### Patch Changes

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#257]: https://github.com/savvy-web/silk-release-action/pull/257

## 4.5.1

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @effected/markdown | dependency | updated | ^0.5.1 | ^0.5.2 |  |
  | @effected/workspaces | dependency | updated | ^0.13.0 | ^0.13.1 |  |
  | @effected/yaml | dependency | updated | ^0.8.0 | ^0.9.0 |  |
  | @savvy-web/silk-effects | dependency | updated | ^5.9.0 | ^5.9.1 | [#255][#255] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

[#255]: https://github.com/savvy-web/silk-release-action/pull/255

## 4.5.0

### Bug Fixes

- ### A crashed publish validation now fails the release PR instead of reporting ✅ 5/5
  When Phase 2's `runValidation` threw, the release PR reported **`Release validation: ✅ 5/5 checks passed`** — with no publish dry-run, no SBOM check and no release-notes preview having run ([#216][#216]). The only trace was a single warning in the job log, and `strict-warnings` did not help, because there was no warning to escalate.

  The crash degraded into the same quiet result the build-failed path uses. That baseline is correct *there* — a failed build already raises its own finding, and `deriveCheckConclusion`'s build-failed cascade already reports every downstream row red. But the cascade is gated on the build having failed, so on a crash, where the build genuinely **passed**, nothing fired and nothing spoke.

  A crash now returns a distinct result carrying an `error` finding for each check it took down — `Publish Validation`, `Release Notes Preview` and `SBOM Preview` — so those rows report red and the check runs conclude `failure`. The crash message travels with the findings, so the reason is visible on the release PR rather than only in the job log. The three summary lines say `did not run (crashed)` instead of printing a ✅ derived from an unset default.

  Two things deliberately unchanged:
  - **The shared baseline keeps `publishOk: true`.** Flipping it would have fixed this path and broken the other one, double-counting the build failure on every failed-build run. The fix adds a finding instead, because findings are the only input the verdict reads.
  - **A defect still kills the phase.** `Effect.catch` was not widened to `catchCause` — that remains the one path where a broken validation fails the run outright, rather than being routed into a degraded result.

  Only the crash path changed. A build-failed run, and a validation that runs and passes or fails normally, all behave exactly as before.

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @effected/github | dependency | updated | ^0.4.2 | ^0.4.3 |  |
  | @savvy-web/silk-effects | dependency | updated | ^5.8.1 | ^5.9.0 | [#250][#250] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

### Maintenance

- ### The characterization tests for this path now assert the fix
  The suite carried `CHARACTERIZATION` tests that pinned the green-on-crash behaviour deliberately, written to fail when the fix landed. They did, and were converted to assert the true behaviour per their own instructions rather than deleted.

  One block in `validation-checks.test.ts` had been exercising the quiet baseline together with a passing build — a combination that is now unreachable in production — so it was re-pointed at the real crash result. A new test pins that the fix does not touch `Build Validation` or `Link Issues from Commits`, which degrade on their own terms.

  Both directions are mutation-verified: removing the findings turns four tests red, and removing the crash log branch turns one red.

  **The remaining Phase-2 degradation paths are still live** and still pinned: a crashed issue-linking step, a check run that could not be created, a failed comment write, and a failed pull-request lookup. `CLAUDE.md` and the design docs now say which path is fixed and which are not, rather than describing the whole family as an open defect. [#250][#250]

### Patch Changes

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#216]: https://github.com/savvy-web/silk-release-action/issues/216

[#250]: https://github.com/savvy-web/silk-release-action/pull/250

## 4.4.1

### Bug Fixes

- ### Octokit deprecation warnings no longer clutter the Phase-3 log
  Every issue closed during publishing emitted a deprecation warning into the workflow log, interleaved with the `✓ Closed issue #N` lines — a release closing four issues carried four of them (#190).

  The cause was never the route. Octokit sends no `X-GitHub-Api-Version` header, so every request rode GitHub's deprecated `2022-11-28` calendar default. `@effected/github` 0.4.2 pins `2026-03-10` on `GitHubIssue`'s four REST calls, so the warnings stop.

  Adoption only — no code changed on our side for this.

* ### Already-closed issues are no longer re-linked and re-closed by the release PR
  The release PR's managed region classified linked issues with `state !== "closed"`. But `GitHubIssue.linkedIssues` is a **GraphQL** query (`closingIssuesReferences`), and GraphQL returns the enum spelling `CLOSED` — uppercase, and not normalised by the kit.

  So a closed issue arrived as `"CLOSED"`, failed the lowercase comparison, and was treated as open: it got a bare `Closes #N` line in the PR description and an entry in the region's `owned="…"` attribute. Merging the release PR then **closed an issue the release had deliberately dropped**, which is the exact outcome the `owned` attribute exists to prevent.

  Only issues reaching the action through the GraphQL linked-issues path were affected, which is all of them on the release PR. Nothing failed and nothing warned.

  Fixed by adopting the shared implementation, whose `LinkedIssueRef.isClosed` classifies every casing.

- ### 60 test cases that were never running now run
  Five suites under `__test__/unit/utils/` were silently excluded from every test run (#237). The vitest-agent project discovery drops any directory named `utils`, and its pattern had widened to match that name at **any** depth rather than only at the top level — so `__test__/unit/utils/` began matching and its suites stopped being collected. Nothing failed and nothing warned; the run simply reported a smaller total.

  The directory is renamed to `__test__/unit/utilities/`, restoring **60 cases** across `turbo-summary` (31), `count-changesets` (14), `group-id` (8), `npm-cache` (4) and `sort-releases-topologically` (3). The suite total goes 792 → 852 across 56 → 61 files.

  No product code changed. These tests cover changeset counting, group-id derivation, npm cache behaviour, topological release ordering and turbo summary parsing, none of which was being verified.

* ### The PR-body contract now has one implementation instead of two
  `src/utils/pr-body.ts` is deleted; the marker vocabulary, managed-region upsert, summary and reference carry-through, and the `owned="…"` attribute now come from `PrBody` in `@savvy-web/silk-effects` (#209).

  The contract's whole purpose is that independent writers agree on it, so a second copy here — with `silk-update-action` doing substantially similar work — was the wrong shape. The local module's own header had anticipated the move.

  Call sites use `PrBody.ManagedPrBody` (`build`, `upsert`, `extractSummary`, `extractReferences`) and `PrBody.Markers`. `__test__/pr-body.test.ts` shrinks from an exhaustive suite to a contract smoke test over the properties the call sites depend on; the exhaustive suite moved upstream with the implementation. The empirically verified linking rule — GitHub links an issue only from a bare `Closes #N` outside every fence, confirmed against real pull requests rather than inferred from documentation — is kept here, since it is the reason the assertion exists at all.

  `utils/managed-sections.ts` and `utils/write-sections.ts` are unchanged: the sticky-comment surface was out of scope.
  ### Dependencies
  - `@savvy-web/silk-effects` `^5.7.2` → `^5.8.1` [#246][#246]

- ### Two guards so this cannot recur silently
  - `__test__/test-placement.test.ts` now rejects a `*.test.ts` under an excluded directory **name at any depth**, rather than checking one hardcoded top-level prefix — the narrowness is precisely why the widened pattern slipped past it
  - `scripts/check-test-collection.mjs` (`pnpm check:collection`, and now the first step of `pnpm ci:test`) compares test files on disk against what `vitest list` reports collecting and fails on any gap. It hardcodes no directory names, so it catches an exclusion rule that nobody has learned about yet

  Both are mutation-verified: renaming the directory back turns each red.

  `__test__/unit/utilities/custom-registries.test.ts` moves to its mirrored home from the flat path it was parked at to dodge this bug.
  ### Corrected the collection map in `__test__/CLAUDE.md`
  The map asserted that `__test__/unit/utils/` collected. That was probe-verified on 2026-08-05 and false by 2026-08-14 — nine days in which a document intended to prevent this exact mistake was instead endorsing it. It now records the any-depth rule, carries its verification date, and notes that `pnpm test` runs with `--pass-with-no-tests`, so collecting zero suites also exits 0. [#246][#246]

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @effected/git | dependency | updated | ^0.7.0 | ^0.8.0 |  |
  | @effected/package-json | dependency | updated | ^0.8.0 | ^0.9.0 |  |
  | @effected/sbom | dependency | updated | ^0.3.0 | ^0.3.1 |  |
  | @effected/workspaces | dependency | updated | ^0.12.0 | ^0.13.0 | [#246][#246] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

### Maintenance

- ### `Secret.forProcessEnv` replaces `forSigning` at the one process-env bridge
  `@effected/github-actions` 0.7.0 adds a member named for exactly what the `withGithubTokenEnv` bridge in `native-version.ts` does: declassify a token bound for the **ambient** environment, as distinct from a child's environment (`forChildEnv`), a runner file (`forRunnerFile`), or a value that stays in-process (`forSigning`). Masking behaviour and signature are identical, so this is a rename at the call site plus honest audit vocabulary (#208).

  The kit still declines to mutate `process.env` itself, so the assignment and the restore arm remain ours — which is the documented division for this member, and what `Effect.acquireUseRelease` here already implements.

  `Secret.forSigning` correctly survives at the custom-registry site in `publish.ts`: that token is written to the npmrc in-process and never enters an environment.
  ### Dependencies
  - `@effected/github` `^0.4.1` → `^0.4.2`
  - `@effected/github-actions` `^0.6.1` → `^0.7.0` [#246][#246]

### Patch Changes

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#246]: https://github.com/savvy-web/silk-release-action/pull/246

## 4.4.0

### Features

- ### Custom registry publishing restored
  The `custom-registries` input works again. It had been a silent no-op since v0.2.3 — the implementation was deleted in #90 while the manifest and docs kept advertising it (#215). Each configured line now authenticates its registry during Phase-3 publishing:
  ```yaml
  custom-registries: |
    https://registry.example.com/_authToken=${{ secrets.CUSTOM_NPM_TOKEN }}
  ```
  - Each token is masked in the workflow log before use and written to the npmrc `npm publish` reads — it is never exported into the process environment
  - The configured token takes precedence over the URL-derived environment-variable fallback (`REGISTRY_EXAMPLE_COM_TOKEN`), which remains supported
  - A malformed line now **fails the run** with a message naming the line, instead of being silently ignored:
    - `_auth=<base64>` (basic auth) is no longer supported — supply a bearer token as `_authToken=<token>`
    - a bare registry URL is rejected — the GitHub App token fallback was removed, so every custom registry needs an explicit token
    - duplicate lines for one registry are rejected [#239][#239]

### Bug Fixes

- Release-PR section stamps are now validated when read back: a stamp whose state is not one of the known six is dropped instead of rendering a garbled value as "Up to date". An unreadable region no longer blocks a fresh write, so it recovers on the next run.
- Phase 2's sticky-comment stamp carries the same commit sha the validation run resolved, instead of a second `GITHUB_SHA` read whose `""` fallback could stamp an empty sha.
- The `result` output schema's changeset-packages description no longer references an `explicit` field that does not exist; dependency-only bumps are identified by `changesetCount: 0`.

### Documentation

- Completed TSDoc (`@param`/`@returns`) on exported release and PR-body helpers, and reattached the doc comment that had drifted off `resolveReleasePrTitle`.
- De-duplicated the `github-token` input description so the REQUIRED-for-GitHub-Packages sentence leads.

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @savvy-web/silk-effects | dependency | updated | ^5.7.1 | ^5.7.2 | [#239][#239] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

### Maintenance

- Explicit types on exported declarations (`makeAppLayer`, `MainLive`, PR-body markers, and friends); `AutoMergeMethod` is now derived from its schema instead of restating the literals.
- Exported `ValidatedPackage`, the parameter type of `toValidatedReleaseRows`.
- Token-auth publish retries now say provenance is disabled for the retry attempt; empty-registry display naming is explicit; loop-invariant SBOM options are computed once. [#239][#239]

### Patch Changes

Thanks to [@savvy-web-bot](https://github.com/apps/savvy-web-bot) for their contributions!

[#239]: https://github.com/savvy-web/silk-release-action/pull/239

## 4.3.4

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @effected/workspaces | dependency | updated | ^0.11.2 | ^0.12.0 |  |
  | @savvy-web/silk-effects | dependency | updated | ^5.7.0 | ^5.7.1 | [#232][#232] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

[#232]: https://github.com/savvy-web/silk-release-action/pull/232

## 4.3.3

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @effected/github | dependency | updated | ^0.3.0 | ^0.4.1 |  |
  | @effected/github-actions | dependency | updated | ^0.6.0 | ^0.6.1 | [#229][#229] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

[#229]: https://github.com/savvy-web/silk-release-action/pull/229

## 4.3.2

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @effected/markdown | dependency | updated | ^0.5.0 | ^0.5.1 |  |
  | @effected/workspaces | dependency | updated | ^0.11.1 | ^0.11.2 |  |
  | @effected/yaml | dependency | updated | ^0.7.0 | ^0.8.0 |  |
  | @savvy-web/silk-effects | dependency | updated | ^5.6.0 | ^5.7.0 | [#226][#226] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

[#226]: https://github.com/savvy-web/silk-release-action/pull/226

## 4.3.1

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @savvy-web/silk-effects | dependency | updated | ^5.5.2 | ^5.6.0 | [#223][#223] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

[#223]: https://github.com/savvy-web/silk-release-action/pull/223

## 4.3.0

### Bug Fixes

- Numeric output fields in the published output JSON Schema (`releasePr.number`, `changesets.count`, `changesetCount`, `packageCount`, `componentCount`, `packedBytes`, `unpackedBytes`, `fileCount`, `totalTargets`, `readyTargets`, and release `id`) no longer accept the strings `"NaN"`, `"Infinity"`, or `"-Infinity"` as valid values. Those values were never legitimately produced by this action; the schema now correctly reflects that only real numbers are possible.
- Restored the `title`/`description` documentation on those same fields in the generated schema. The annotations had been silently dropped as a side effect of an internal Effect upgrade. [#219][#219]

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @effect/platform-node | dependency | updated | 4.0.0-beta.101 | 4.0.0-beta.107 |  |
  | @effected/commands | dependency | updated | ^0.3.1 | ^0.4.0 |  |
  | @effected/git | dependency | updated | ^0.6.0 | ^0.7.0 |  |
  | @effected/github | dependency | updated | ^0.2.3 | ^0.3.0 |  |
  | @effected/github-actions | dependency | updated | ^0.5.1 | ^0.6.0 |  |
  | @effected/jsonc | dependency | updated | ^0.5.2 | ^0.6.0 |  |
  | @effected/markdown | dependency | updated | ^0.4.2 | ^0.5.0 |  |
  | @effected/npm | dependency | updated | ^0.8.3 | ^0.9.0 |  |
  | @effected/package-json | dependency | updated | ^0.7.3 | ^0.8.0 |  |
  | @effected/sbom | dependency | updated | ^0.2.3 | ^0.3.0 |  |
  | @effected/semver | dependency | updated | ^0.3.2 | ^0.4.0 |  |
  | @effected/workspaces | dependency | updated | ^0.10.2 | ^0.11.1 |  |
  | @effected/yaml | dependency | updated | ^0.6.1 | ^0.7.0 |  |
  | @savvy-web/silk-effects | dependency | updated | ^5.5.0 | ^5.5.2 |  |
  | effect | dependency | updated | 4.0.0-beta.101 | 4.0.0-beta.107 | [#219][#219] Thanks [@spencerbeggs](https://github.com/spencerbeggs)! |

### Patch Changes

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#219]: https://github.com/savvy-web/silk-release-action/pull/219

## 4.2.0

### Features

- Package-manager detection now also consults `devEngines.packageManager`, which corepack treats as authoritative over the top-level `packageManager` field. Previously the lockfile-based probe could disagree with corepack about which manager owned the workspace.
- `dlx` now detects the workspace's package manager instead of always assuming pnpm. In an npm workspace it uses npm's prefix instead of invoking a `pnpm dlx` that isn't there; outside any workspace it now fails with a typed error instead of shelling out to a launcher that doesn't exist.

### Bug Fixes

- An unrecognized `phase` input now fails typed, naming the accepted values. Previously an invalid value was cast unchecked, missed every switch arm, fell through to a no-op default, and **silently skipped the entire release on a green job.**
- Three outputs are renamed to match the manifest's kebab-case convention: `closed_issues_count` → `closed-issues-count`, `failed_issues_count` → `failed-issues-count`, `closed_issues` → `closed-issues`. All three were previously written but never declared in `action.yml`, so no documented output contract covered the old names.
- Removed a leftover unmasked plaintext token write to the process environment; its only consumer had already been deleted, so the token was being exposed to every subsequent operation for no purpose.
- Under CI, the test suite no longer runs the action itself as an import side effect.

### Documentation

- `custom-registries` is now explicitly labelled NOT WIRED UP in `action.yml` and the docs — it has been a silent no-op since v0.2.3, tracked in [#215][#215]. [#217][#217]

### Minor Changes

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#215]: https://github.com/savvy-web/silk-release-action/issues/215

[#217]: https://github.com/savvy-web/silk-release-action/pull/217

## 4.1.1

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @effected/github | dependency | updated | ^0.2.2 | ^0.2.3 |  |
  | @effected/github-actions | dependency | updated | ^0.4.1 | ^0.5.1 |  |
  | @effected/npm | dependency | updated | ^0.8.1 | ^0.8.2 |  |
  | @effected/package-json | dependency | updated | ^0.7.2 | ^0.7.3 |  |
  | @effected/sbom | dependency | updated | ^0.2.2 | ^0.2.3 |  |
  | @effected/semver | dependency | updated | ^0.3.1 | ^0.3.2 |  |
  | @effected/workspaces | dependency | updated | ^0.9.4 | ^0.9.5 |  |
  | @savvy-web/silk-effects | dependency | updated | ^5.2.0 | ^5.3.0 | [#213][#213] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

[#213]: https://github.com/savvy-web/silk-release-action/pull/213

## 4.1.0

### Features

- ### Marker-delimited closing references in the release PR body
  Delimit the release PR's closing references with `silk-release:references` markers

  The bare `Closes #N` lines are now wrapped in a marker pair, making the region addressable by agents the way the summary region already was. A reference an agent adds for an issue the release never detected survives regeneration instead of being deleted on the next push.

  The opening marker carries an `owned` attribute listing the ids the action itself emitted. Without it, an id absent from `linkedIssues` is ambiguous — it could be an agent's addition or a reference the action emitted before it stopped tracking that issue — and preserving both would re-link, and on merge auto-close, an issue the release deliberately dropped. [#210][#210]

### Minor Changes

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#210]: https://github.com/savvy-web/silk-release-action/pull/210

## 4.0.4

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @effected/commands | dependency | updated | ^0.2.0 | ^0.2.1 |  |
  | @effected/git | dependency | updated | ^0.5.1 | ^0.5.2 |  |
  | @effected/github | dependency | updated | ^0.2.1 | ^0.2.2 |  |
  | @effected/github-actions | dependency | updated | ^0.4.0 | ^0.4.1 |  |
  | @effected/jsonc | dependency | updated | ^0.5.1 | ^0.5.2 |  |
  | @effected/markdown | dependency | updated | ^0.4.1 | ^0.4.2 |  |
  | @effected/npm | dependency | updated | ^0.8.0 | ^0.8.1 |  |
  | @effected/package-json | dependency | updated | ^0.7.1 | ^0.7.2 |  |
  | @effected/sbom | dependency | updated | ^0.2.1 | ^0.2.2 |  |
  | @effected/semver | dependency | updated | ^0.3.0 | ^0.3.1 |  |
  | @effected/workspaces | dependency | updated | ^0.9.3 | ^0.9.4 |  |
  | @effected/yaml | dependency | updated | ^0.6.0 | ^0.6.1 | [#206][#206] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

[#206]: https://github.com/savvy-web/silk-release-action/pull/206

## 4.0.3

### Refactoring

- Adopted `@savvy-web/silk-effects` 5.2.0's service-owned layer statics, replacing the removed standalone `*Live` exports with `static readonly layer` on each service class (`ChangesetConfig.layer`, `ChangesetConfigReader.layer`, `Changesets.ReleasePlanner.layer`, `Changesets.ConfigInspector.layer`, `SilkPublishability.layer` / `.layerAdaptive`). Layer composition, provided services, and runtime behavior are unchanged.
- Adapted to `@changesets/types` 7.0.0-next.8's discriminated `ComprehensiveRelease` union, where the `"none"` arm's `oldVersion`/`newVersion` are optional. The internal release-plan projection now models bumped and unbumped packages as distinct shapes; the reported release plan output is unchanged. [#199][#199]

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @changesets/changelog-git | dependency | updated | ^1.0.0-next.6 | 1.0.0-next.8 |  |
  | @effected/github | dependency | updated | 0.2.0 | 0.2.1 |  |
  | @effected/github-actions | dependency | updated | 0.2.0 | 0.4.0 |  |
  | @effected/markdown | dependency | updated | 0.4.0 | 0.4.1 |  |
  | @effected/npm | dependency | updated | 0.6.0 | 0.8.0 |  |
  | @effected/package-json | dependency | updated | \~0.6.1 | \~0.7.1 |  |
  | @effected/sbom | dependency | updated | 0.2.0 | 0.2.1 |  |
  | @effected/semver | dependency | updated | 0.2.1 | 0.3.0 |  |
  | @effected/workspaces | dependency | updated | ^0.9.1 | ^0.9.3 |  |
  | @effected/yaml | dependency | updated | \~0.6.0 | ^0.6.0 |  |
  | @savvy-web/silk-effects | dependency | updated | ^5.1.1 | ^5.2.0 | [#199][#199] Thanks [@spencerbeggs](https://github.com/spencerbeggs)! |

### Patch Changes

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#199]: https://github.com/savvy-web/silk-release-action/pull/199

## 4.0.2

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @effected/package-json | dependency | updated | \~0.6.0 | \~0.6.1 |  |
  | @effected/workspaces | dependency | updated | ^0.9.0 | ^0.9.1 |  |
  | @savvy-web/silk-effects | dependency | updated | ^5.0.1 | ^5.1.1 | [#197][#197] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

[#197]: https://github.com/savvy-web/silk-release-action/pull/197

## 4.0.1

### Bug Fixes

- Restores the npm cache redirect for GitHub-hosted macOS runners, lost when npm execution moved onto `@effected/npm` in the v4 rebuild. macOS runner images ship a partially root-owned `~/.npm/_cacache`, which made every `npm pack` / `npm publish` / `npm view` call hard-fail with `EACCES` (errno -13, exit 243, "Your cache folder contains root-owned files") before doing any work — including a live Phase 3 publish that failed all 11 targets.
  - `ensureNpmCacheEnv()` runs as the first statement in `main.ts`, setting `npm_config_cache` to a runner-writable directory (`<RUNNER_TEMP ?? os.tmpdir()>/silk-npm-cache`) whenever it isn't already set, so every spawned npm process — `pnpm dlx npm@11` pack/publish/view and Phase 2 dry-runs — inherits the redirect through the environment
  - An explicitly configured `npm_config_cache` is always respected and left untouched [#194][#194]

### Patch Changes

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#194]: https://github.com/savvy-web/silk-release-action/pull/194

## 4.0.0

### Breaking Changes

- The action is rebuilt on the `@effected` kit, and its `action.yml` input surface changes:
  two inputs are removed, one is added, and one becomes required in practice. Outputs are
  unchanged. Several runtime behaviours differ as well.
  ### Removed inputs: `skip-token-revoke` and `pr-title-prefix`
  `skip-token-revoke` was an opt-out of cleaning up a live credential, buying nothing the
  one-hour token expiry did not already provide while leaving a usable token in the runner for
  whatever ran next. **Revocation is now unconditional.**

  `pr-title-prefix` never reached a real title. Every branch that names packages or a version
  builds its own `release: …` string, so the input only worded two fallbacks that both mean
  "nothing is releasing" — a state in which Phase 1 closes the pull request and deletes the
  branch anyway. That fallback now reads `release: pending`, so every title the action emits
  carries one prefix.

  A workflow still passing either input gets GitHub's `Unexpected input(s)` **warning**, not a
  failure, so nothing breaks at the point of upgrade.
  ### `github-token` is required for GitHub Packages, not optional
  The input remains optional in `action.yml`, but any workflow publishing to GitHub Packages
  must pass it. **GitHub App tokens cannot access GitHub Packages at all** — the sole exception
  being the default GitHub Actions token, itself a special kind of App token — so the App
  installation token this action provisions is not a fallback, whatever permissions it carries.

  Without it, every GitHub Packages target now fails immediately with the missing input named,
  before any authentication or publish is attempted. Previously the same condition surfaced as a
  403 on the registry integrity probe, which reads as a package-permissions problem rather than a
  missing input.
  ### Validation fails on an unreadable target ref
  Phase 2 previously read each package's version with one `git show <target>:<pkg>/package.json`
  per package. A bad or unreadable ref made every package look brand-new, so the entire
  workspace reported as releasing. Version comparison now reads a single workspace snapshot at
  the target ref, and a failure to read it **fails validation** instead of silently reporting a
  full-workspace release.
  ### Successful steps now emit their full log transcript
  The predecessor's step lifecycle discarded a step's buffered output on success and spilled it
  only on failure, which kept a green release run to roughly one line per step. The kit's
  buffering flushes on every exit path, success included. **Green runs are substantially more
  verbose.** Nothing is lost — this is additional output, not different output.
  ### A concurrent branch write is now a visible conflict
  The release-branch ref move was a single forced update. It is now a forced reset followed by
  an unforced commit, so another writer landing between the two produces a **visible conflict**
  rather than being silently overwritten.
  ### Build validation always invokes the build script through `run`
  Phase 2 previously invoked the build script as `pnpm ci:build` for pnpm and yarn but
  `npm run ci:build` for npm and bun — an inconsistency inherited from the shell pipeline this
  replaced. All four package managers now go through `run`. The two forms are equivalent for
  pnpm and yarn, so no workflow changes, but a build script named the same as a package-manager
  subcommand no longer resolves differently between managers.
  ### `biome` present but failing is no longer treated as absent
  The formatting step probed for `biome` by running `biome --version` and reading *any* failure
  as "not installed", which conflated a missing binary with one that ran and errored. Presence
  is now determined by whether the process spawns at all, so a `biome` that exists and exits
  non-zero surfaces a genuine format failure instead of silently skipping formatting.
  ### Transient-failure retry is broader
  Retry classification during versioning widens from 5 error codes to 11 — adding
  `ECONNABORTED`, `ECONNREFUSED`, `EHOSTUNREACH`, `ENETUNREACH`, `EPIPE` and `socket hang up` —
  and comparison becomes case-insensitive. Both widen the set of failures that are retried.

### Features

- ### Phase 1 reports the full release plan, with versions
  `branchManagement.changesets.packages` now describes every package the release will version,
  read from the release plan rather than from the changeset files. Each entry gains:
  - `oldVersion` and `newVersion` — the version transition, known before the release runs
  - `changesetCount` — how many changeset files name the package

  **A package released only because a dependency moved now appears**, with `changesetCount: 0`.
  Such a package is versioned and gets a CHANGELOG entry but has no changeset of its own, so it
  was previously invisible in this output. `count` continues to report the number of changeset
  **files**, which is not the length of `packages` — one file may name several packages, and two
  files may name the same one.
  ### Opt-in auto-merge for the release pull request
  A new `auto-merge` input takes `merge`, `squash` or `rebase`, or empty to disable. It is **off
  by default**: enabling auto-merge on a release pull request means the next green check publishes
  packages, which is a decision about a repository's release posture rather than one this action
  should make on a consumer's behalf. Requires branch protection with required status checks.

  An unrecognised value **fails** rather than quietly disabling — a workflow that writes
  `auto-merge: sqush` wants auto-merge, and treating the typo as "off" leaves the release pull
  request open indefinitely looking like a defect in the action. A repository that rejects
  auto-merge only warns, because the release itself has already succeeded and the pull request
  remains there to be merged by hand.
  ### The release plan is posted to the pull request as soon as it is known
  Phase 1 now comments a "what will be released" table on the release pull request, listing every
  package the release will version with its current and next version, its bump, and how many
  changeset files named it. Publish readiness is shown as pending until validation runs, rather
  than left blank or assumed — a blank cell is indistinguishable from "no targets".

  Validation then completes the same table in place, filling the readiness column with how many
  registry targets are ready per package. A package that publishes nothing reports "no targets"
  rather than "0/0 ready", and a target skipped because an identical version was already published
  counts as neither ready nor failed.

  The comment is a marker-delimited section stamped with the commit it describes, so a reader can
  tell whether it still reflects the branch, and a later phase can update its own section without
  disturbing this one. When the pull request already exists, the section is marked in-progress
  before the branch work starts and reaches a terminal state on every exit — including a crash or
  a cancellation, which previously would have left a stale result looking current.

### Bug Fixes

- ### A failed publish reported a successful run
  `ActionOutputs.setFailed` emits the error annotation and deliberately does not set the exit
  code — that is the runtime's job, decided by whether the effect fails. Both Phase 3 abort paths
  annotated and then **returned**, so the effect succeeded and the step, job and workflow run all
  reported success.

  A release that published to some registries and not others, created no GitHub release, and
  logged `Publishing failed` was therefore **green**. Anyone reading the run status — including
  automation — saw a clean release. Both paths now fail with a typed error after annotating.
  ### The release window was bounded by the highest version tag, not the last release
  The commit walk that collects linked issues asked for the newest version-shaped tag. Across a
  monorepo those version lines are not comparable: `@scope/a@5.0.25` outranks `@scope/b@2.3.7`
  numerically while being several releases older. The boundary therefore landed on whichever
  package happened to hold the highest version anywhere in the repository.

  Worse, it was **stuck**. Nothing advanced it until some package out-bumped that version, so each
  release walked a range one release longer than the last and re-harvested issues that earlier
  releases had already closed. The boundary is now the merge commit of the most recently merged
  release pull request, which means "everything after this is unreleased" regardless of how
  packages are versioned or tags named.
  ### Issue collection disagreed with itself depending on whether the pull request existed
  Two independent collectors were in play. Creating the release pull request walked every commit
  in the range; updating an existing one scanned only **changeset commits** — for each pending
  changeset file, the single commit that added it.

  The narrower scope silently lost two cases: an issue attached to a pull request by hand
  contributed nothing unless that same commit also added a changeset, and a squash merge whose
  message dropped the closing reference could not be recovered from its merge point. The two
  paths also disagreed in the open: one release pull request reported four linked issues in its
  check and two in its description.

  Both paths now share one walk — close keywords from commit bodies, plus `closingIssuesReferences`
  from each merge commit's pull request — and issues attached to the release pull request itself
  are included, since they are closed on merge regardless and were otherwise absent from both the
  description and the check.
  ### Already-closed issues were re-announced by later releases
  An earlier release's merge commit is a legitimate merge commit, and its pull request still
  reports the issues it closed. Those issues were collected again, so a release could claim to
  close work that had already shipped. Closed issues are now dropped from the walk, so the check
  run, the pull request description and the branch links describe the same set.
  ### Phase 1 reported zero changesets while cutting a release
  The branch-management phase asked for a changeset *preview*, which renders each package's
  changelog entry and therefore resolves the configured changelog module. Phase 1 runs before
  dependencies are installed, so there was nothing to resolve it from and the read died inside
  module resolution — silently, because the failure was swallowed into an empty result. The
  report then read zero changesets immediately after five packages had been versioned. The phase
  now reads the release *plan*, which describes the same release without rendering changelogs.
  ### Releases could be published from a closed, unmerged pull request
  Phase detection tested a pull request's merge state with an idiom that was always true under
  the new merge-timestamp type. Every **closed-but-unmerged** release PR was read as merged,
  which selected the publishing phase — cutting a release from a PR that was closed without
  merging.
  ### Release notes could be taken from another package
  When a package's version had no section in its own changelog, the search fell back to the
  repository-root changelog. The fallback could not miss, so a package whose version was absent
  from the root changelog was attached the **newest root entry** — another package's release
  notes, published on its GitHub release.

  The fallback was also appended for **every** package, including ones whose own path resolved
  fine and simply had no changelog yet — a first release, or a package changesets wrote no notes
  for. In a monorepo whose root changelog happens to carry a heading for the same version string,
  that package's release notes silently became the root's, which reads more authoritative than
  the generic `Released version <x>` default it displaced. The root changelog is now consulted
  only when the package's own path could not be resolved at all.
  ### A transient `git status` failure destroyed a live release
  If `git status` failed while updating the release branch, the empty output was read as "no
  changes", which **closed the release pull request and deleted the remote release branch**, then
  reported a successful run. A non-zero exit is now a failure.
  ### Attestations could assert that a filename was a SHA-256
  When a publish target carried no tarball digest, the in-toto subject fell back to the file name
  and the digest was passed through unvalidated. The result was a signed, uploaded attestation
  claiming a file name was a SHA-256 hash. Digests are now validated, and a target without one is
  skipped rather than attested.
  ### `pkg@v1.0.0` tags were dropped from latest-tag selection
  Tag version extraction did not strip the leading `v` after the `@` separator, so the version
  failed to parse and the tag was silently ignored. This affects the **unscoped per-package tag
  shape this action itself creates**, so in an unscoped monorepo the latest-release lookup could
  return an older tag or none — shifting the commit range searched for linked issues.
  ### Every generated SBOM reported an NTIA element as missing
  `metadata.timestamp` was never set, so **every** SBOM the action produced failed NTIA element 7
  (timestamp) regardless of configuration. It is now set at generation time.
  ### Findings tables were corrupted by unescaped pipes
  Markdown tables were assembled by joining cells with `|` and escaping nothing. Any cell
  containing a pipe — the findings table renders **raw npm stderr**, and version ranges such as
  `>=1 || <2` are routine — shifted every column after it and added phantom columns. Cell content
  is now escaped.
  ### Linked issues carried an empty URL and node id
  Issues discovered by message reference only were recorded with `""` for both `url` and node id.
  The empty node id was also passed to the branch-linking mutation.
  ### The release pull request was closed mid-run and never recreated
  Updating the release branch reset it to the target head and only then committed the version
  changes. For the seconds between those two writes the pull request's head was identical to its
  base, and GitHub closes a pull request whose diff becomes empty. The branch ended up correct
  and the run reported success, but the release pull request was gone — taking its review
  history, subscribers and sticky comment with it. The commit is now built first and the branch
  reference moves once, straight to the finished commit, so the empty-diff state never exists.
  ### The release pull request body went stale when a release had no linked issues
  The managed region of the body was only refreshed when at least one linked issue was found. A
  release without linked issues kept whatever the region held from an earlier run, so it could
  describe versions that had since moved. The region now refreshes whenever there is a pull
  request.
  ### A closed release pull request was revived but not brought up to date
  Reopening used a snapshot of pull-request state taken at the start of the run, and the title
  refresh was skipped for any pull request that had been closed. A revived pull request kept a
  title naming an earlier version. State is now read fresh, a merged pull request is never
  reopened, and the title refreshes regardless.
  ### A failed changeset preview was reported as zero changesets
  The phase summary counted changesets through a fallback that turned any preview failure into an
  empty result, so "nothing to release" and "the preview broke" were indistinguishable in the
  log. A preview failure is now named at error level.
  ### Every GitHub link pointed at github.com on GitHub Enterprise
  Nine link builders hard-coded the `github.com` host, so from an Enterprise instance the release
  pull request URL, the validation check's pull-request row, issue and commit links, the run link
  in the pull request body, GitHub Packages pages, and **the URL reported for every GitHub
  release** all pointed at the public site. Links are now built against `GITHUB_SERVER_URL`,
  defaulting to `https://github.com` where it is unset — which is the github.com case, since only
  Enterprise sets the variable.
  ### The versioning retry reset the wrong working tree
  Phase 1's native versioning takes a directory, and both its config gate and `planner.apply`
  operate on it. The reset-then-retry path that runs after a transient failure did not: its
  `git checkout -- .` and `git clean -fd` ran in the **ambient process working directory**. Where
  those differed, the retry deleted untracked files somewhere unrelated — `git clean -fd` is
  destructive — and then re-applied onto a release tree that was still half-applied, which is the
  corruption the reset exists to prevent. Both commands now run in the directory they were given.
  ### An unwritable package directory blocked an otherwise-successful release
  Writing a package's SBOM to disk is documented as non-fatal, and the warning it emits says only
  that the release asset will be skipped. The result it returned disagreed: an SBOM write failure
  was folded into the same `ok` flag the publish phase treats as a fail-fast gate. A package
  directory that could not be written therefore **aborted Phase 3 entirely and failed the
  workflow** for a release whose build had succeeded. `ok` now reports only whether the build
  succeeded; a failed SBOM write names the package and costs it its SBOM asset, nothing more.
  ### Retrying release-PR creation could open a duplicate or fail outright
  Creating the release pull request was retried once on failure, but creation is not idempotent.
  If the first attempt reached GitHub and only the response was lost, the retry either opened a
  second release pull request or was rejected with a 422 — turning a transient network blip into
  a hard failure of the whole stage. The retry now re-lists open pull requests on the release head
  first and adopts an existing one, creating again only when there genuinely is none.
  ### Concurrent comment-section writes could publish over each other
  The section queue folds updates into one comment body, and three callers can reach that write:
  the batching fiber when its window elapses, an on-demand flush, and the scope finalizer. The
  write is a read-modify-write over the whole comment with nothing serialising it, so two
  overlapping runs both read the same body and the second overwrote the first's sections — the
  staleness the queue exists to prevent. Writes are now serialised, and the finalizer interrupts
  the batching fiber before its final drain so the last write is the complete one.
  ### Prerelease versions were reported as patch bumps
  Phase 2 recovers each package's bump from its version transition, parsing `major.minor.patch`
  by splitting on `.`. A prerelease or build suffix breaks that: `2.0.0-rc.1` splits to a third
  element of `0-rc`, which is not a number, so the unparseable-version guard fired and a **major**
  transition rendered as `patch`. Every prerelease understated its severity. The numeric core is
  now parsed before the suffix.
  ### The same release reported two different ready counts
  The publish totals line counted every target that had not failed as ready, while the release
  table counted only targets whose status was actually `ready`. A release with any skipped target
  therefore showed two different `n/m targets ready` figures in two adjacent sections of the same
  comment. Both now count the same thing.
  ### Scoped release tags produced broken links
  Per-package tags are scoped — `@scope/pkg@1.0.0` — and were embedded in release URLs
  unencoded. GitHub's own canonical URL for such a release encodes the `@` while keeping the `/`
  a real path separator (`/releases/tag/%40scope/pkg%401.0.0`). Tags are now encoded per path
  segment, matching what GitHub itself publishes; unscoped tags are unaffected.

### Performance

- Phase 2 version comparison replaces one `git show` per package, run at unbounded
  concurrency, with a single cached workspace snapshot read at the target ref.

### Refactoring

- Phase 2 no longer resolves, decrypts or writes **any** publish credential. It previously
  resolved an npm token and a GitHub Packages token and wrote one to an `.npmrc` in order to
  run `npm pack --dry-run`, which never contacts a registry. Phase 3 publishing is unchanged.
- Roughly 1,400 lines of hand-rolled capability were deleted in favour of kit constructs —
  NTIA validation, SBOM metadata inference, changelog section extraction, changeset counting,
  check-summary truncation, registry classification, semver tag selection and GraphQL documents
  for linked issues, cross-reference lookup and issue commenting.
- Dead code removed: an unreachable repository-type detector and its helpers, and a
  Promise-shaped bridge whose only caller had already migrated.

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | :-- | :-- | :-- | :-- | :-- | --- |
  | @effected/commands | dependency | added | — | 0.2.0 |  |
  | @effected/git | dependency | added | — | 0.5.1 |  |
  | @effected/github | dependency | added | — | 0.2.0 |  |
  | @effected/github-actions | dependency | added | — | 0.2.0 |  |
  | @effected/markdown | dependency | added | — | 0.4.0 |  |
  | @effected/npm | dependency | added | — | 0.6.0 |  |
  | @effected/package-json | dependency | added | — | \~0.6.0 |  |
  | @effected/sbom | dependency | added | — | 0.2.0 |  |
  | @effected/semver | dependency | added | — | 0.2.1 |  |
  | @effected/workspaces | dependency | updated | ^0.8.0 | ^0.9.0 |  |
  | @effected/yaml | dependency | added | — | \~0.6.0 |  |
  | @savvy-web/github-action-effects | dependency | removed | ^3.1.0 | — |  |
  | @savvy-web/silk-effects | dependency | updated | ^4.2.6 | ^5.0.1 |  |
  | @savvy-web/github-action-builder | devDependency | updated | ^2.0.6 | ^2.1.0 |  |
  | @savvy-web/silk | devDependency | updated | ^3.2.3 | ^3.2.5 | [#191][#191] Thanks [@spencerbeggs](https://github.com/spencerbeggs)! |

[#191]: https://github.com/savvy-web/silk-release-action/pull/191

## 3.2.5

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @effected/workspaces | dependency | updated | ^0.6.2 | ^0.8.0 |  |
  | @savvy-web/github-action-effects | dependency | updated | ^3.0.5 | ^3.1.0 |  |
  | @savvy-web/silk-effects | dependency | updated | ^4.2.4 | ^4.2.6 | [#188][#188] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

[#188]: https://github.com/savvy-web/silk-release-action/pull/188

## 3.2.4

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @effect/platform-node | dependency | updated | 4.0.0-beta.99 | 4.0.0-beta.101 |  |
  | @effected/jsonc | dependency | updated | ^0.5.0 | ^0.5.1 |  |
  | @effected/workspaces | dependency | updated | ^0.6.1 | ^0.6.2 |  |
  | @savvy-web/github-action-effects | dependency | updated | ^3.0.4 | ^3.0.5 |  |
  | @savvy-web/silk-effects | dependency | updated | ^4.2.3 | ^4.2.4 |  |
  | effect | dependency | updated | 4.0.0-beta.99 | 4.0.0-beta.101 | [#185][#185] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

[#185]: https://github.com/savvy-web/silk-release-action/pull/185

## 3.2.3

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @effected/workspaces | dependency | updated | ^0.6.0 | ^0.6.1 |  |
  | @savvy-web/silk-effects | dependency | updated | ^4.2.1 | ^4.2.3 | [#180][#180] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

[#180]: https://github.com/savvy-web/silk-release-action/pull/180

## 3.2.2

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @savvy-web/github-action-effects | dependency | updated | ^3.0.1 | ^3.0.4 |  |
  | @savvy-web/silk-effects | dependency | updated | ^4.0.1 | ^4.2.1 | [#177][#177] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

[#177]: https://github.com/savvy-web/silk-release-action/pull/177

## 3.2.1

### Bug Fixes

- Adapt to `@effected/workspaces` 0.6.0 breaking changes: `findWorkspaceRootSync` is now path-first (`findWorkspaceRootSync(cwd, options)`), and `WorkspacePackage` requires a `workspaceRoot` field. Also bumps `@effected/jsonc` to 0.5.0 and pnpm to 11.15.1. [#174][#174]

### Patch Changes

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#174]: https://github.com/savvy-web/silk-release-action/pull/174

## 3.2.0

### Refactoring

- Migrates the action's internals from Effect v3 to Effect v4 (`4.0.0-beta.98`) and the `@effected` kit. The `action.yml` inputs and outputs, the three-phase workflow, and the action's runtime behavior are unchanged — this is an internal library and API migration.
  - Schemas, service layers, and error handling ported to the Effect v4 API surface — `Schema.Literals`/`Schema.Union` array forms, `Effect.result`, `Effect.catch`, class-based services, and the single `NodeServices.layer` Node platform layer.
  - Workspace introspection moved from `workspaces-effect` to `@effected/workspaces`; topological release ordering now runs on the pure `DependencyGraph` value instead of the removed `TopologicalSorter` service.
  - JSONC config parsing moved to `@effected/jsonc`.

  ### Regenerated JSON Schema files
  The two SchemaStore documents (`silk-release-action.input.schema.json`, `silk-release-action.output.schema.json`) are now generated from the Effect schemas via Effect core's `JsonSchema` module, replacing `json-schema-effect`. They remain valid Draft-07, but the document root is now a `$ref` into `$defs` rather than an inlined body. This only affects editors and tools that consume these advisory schemas for completion/validation; it is not part of the `action.yml` contract.

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | :-- | :-- | :-- | :-- | :-- | --- |
  | effect | dependency | updated | 3.22.0 | 4.0.0-beta.98 |  |
  | @effect/platform-node | dependency | updated | 0.107.0 | 4.0.0-beta.98 |  |
  | @effect/platform | dependency | removed | 0.96.3 | — |  |
  | @effected/workspaces | dependency | added | — | ^0.3.1 |  |
  | @effected/jsonc | dependency | added | — | ^0.2.0 |  |
  | workspaces-effect | dependency | removed | ^2.1.0 | — |  |
  | json-schema-effect | dependency | removed | ^0.3.0 | — |  |
  | jsonc-parser | dependency | removed | ^3.3.1 | — |  |
  | @savvy-web/github-action-effects | dependency | updated | ^2.4.0 | ^3.0.1 |  |
  | @savvy-web/silk-effects | dependency | updated | ^3.3.1 | ^4.0.1 |  |
  | @savvy-web/github-action-builder | devDependency | updated | ^1.1.2 | ^2.0.2 |  |
  | @savvy-web/silk | devDependency | updated | ^2.4.4 | ^3.0.2 |  |
  | @vitest-agent/plugin | devDependency | updated | ^1.1.9 | ^2.0.0 | [#170][#170] Thanks [@spencerbeggs](https://github.com/spencerbeggs)! |

[#170]: https://github.com/savvy-web/silk-release-action/pull/170

## 3.1.5

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @savvy-web/silk-effects | dependency | updated | ^3.3.0 | ^3.3.1 |  |
  | workspaces-effect | dependency | updated | ^2.0.3 | ^2.1.0 | [#166][#166] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

[#166]: https://github.com/savvy-web/silk-release-action/pull/166

## 3.1.4

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @savvy-web/silk-effects | dependency | updated | ^3.2.5 | ^3.3.0 | [#163][#163] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

[#163]: https://github.com/savvy-web/silk-release-action/pull/163

## 3.1.3

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @savvy-web/silk-effects | dependency | updated | ^3.2.3 | ^3.2.5 | [#160][#160] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

[#160]: https://github.com/savvy-web/silk-release-action/pull/160

## 3.1.2

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @savvy-web/silk-effects | dependency | updated | ^3.2.2 | ^3.2.3 | Thanks [@spencerbeggs](https://github.com/spencerbeggs)! |

## 3.1.1

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | --- | --- | --- | --- | --- | --- |
  | @savvy-web/silk-effects | dependency | updated | ^3.2.1 | ^3.2.2 | [#157][#157] Thanks [@savvy-web-bot](https://github.com/apps/savvy-web-bot)! |

[#157]: https://github.com/savvy-web/silk-release-action/pull/157

## 3.1.0

### Features

- ### Fix publishing under npm 12 and block unpublishable artifacts in Phase 2
  Every publish began failing with `npm pack returned empty result` once npm 12.0.0 took the `latest` dist-tag on 2026-07-08. The action's npm executor (`pnpm dlx npm`) resolved npm unpinned, and npm 12 changed `pack --json` from an array of entries to an object keyed by package name. Phase-2 sticky comments showed the same bug as a package size of zero files.

  Picked up by raising `@savvy-web/github-action-effects` to `^2.4.0`:
  - The dlx-fetched npm is pinned to `npm@11`, and `pack --json` is read in both the npm 11 array form and the npm 12 name-keyed object form. The pin stays on 11 because npm 12.0.0's `publish` throws `MODULE_NOT_FOUND: sigstore` (npm/cli#9722). A package literally named `error` is distinguished from npm's `{ error: … }` failure envelope by shape.
  - `pack` and `dryRun` refuse a manifest carrying `catalog:` or `workspace:` specifiers, and refuse a tarball with zero files.

  Picked up by raising `@savvy-web/silk-effects` to `^3.2.0`, and surfaced here:
  - Phase-2 validation records an **error** finding when a package's resolved publish directory is not one of the directories bound by its `dist/prod/targets.json`. The check fails and auto-merge is blocked, instead of packing a dev build. Remaining packages still validate and report.

  Refs #143, #144. [#151][#151]

### Minor Changes

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#151]: https://github.com/savvy-web/silk-release-action/pull/151

## 3.0.2

### Bug Fixes

- ### `versionFiles`-managed JSON documents are no longer reformatted by a version bump
  Phase-1 native versioning previously round-tripped every changesets `versionFiles` target through `JSON.parse`/`JSON.stringify`, so bumping a version rewrote the whole document — inline arrays exploded to one element per line and any formatting outside the serializer's style was lost (visible as large spurious diffs on files like `.claude-plugin/plugin.json` in release PRs). The bundled `@savvy-web/silk-effects` 3.0.3 rewrites these files in place with minimal jsonc edits: a version bump now produces a one-line diff and the rest of the document survives byte-for-byte. JSONC documents (comments, trailing commas) are supported, and a wildcard-free JSONPath whose leaf property does not exist yet is inserted using the document's detected indentation. No Biome pass or dependency install is needed to keep formatting intact, so this works in the zero-install Phase 1.
  ### Dependencies
  The bundle ships `@savvy-web/silk-effects` 3.0.3, `@savvy-web/github-action-effects` 2.3.7, and a single deduped `jsonc-effect` 0.3.1. [#147][#147]

### Patch Changes

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#147]: https://github.com/savvy-web/silk-release-action/pull/147

## 3.0.1

### Bug Fixes

- ### Silk-mode detection recognizes the `@savvy-web/changelog` changelog id
  Repos whose `.changeset/config.json` declares the canonical `@savvy-web/changelog` changelog adapter (what the current `savvy init` writes) were decoded as plain vanilla-changesets workspaces, so publishability detection fell through to `publishConfig.directory` and Phase 3 packed the **dev target** (`dist/dev/pkg`) instead of the prod byte groups (`dist/prod/<group>/pkg`). Dev manifests intentionally keep `catalog:`/`workspace:` specifiers unresolved, so affected packages shipped uninstallable manifests to npm (`yaml-effect@0.7.1` was published this way). Only the two legacy changelog ids (`@savvy-web/changesets`, `@savvy-web/silk/changesets`) were recognized.

  The bundled `@savvy-web/silk-effects` (3.0.1 and later) adds `@savvy-web/changelog` to the Silk changelog markers, so these repos are detected as Silk workspaces again: prod target groups, per-target renames, provenance, and group-keyed SBOM assets all apply. Fixes #143.
  ### Dependencies
  The bundle ships the refreshed first-party dependency set: `@savvy-web/silk-effects` 3.0.2, `@savvy-web/github-action-effects` 2.3.6, `workspaces-effect` 2.0.2, and `yaml-effect` 0.7.2 (the corrected prod artifact; 0.7.1 is deprecated on npm). The build now uses `@savvy-web/github-action-builder` 1.1.1. [#145][#145]

### Patch Changes

Thanks to [@spencerbeggs](https://github.com/spencerbeggs) for their contributions!

[#145]: https://github.com/savvy-web/silk-release-action/pull/145

## 3.0.0

### Breaking Changes

- ### `version-command` input removed
  Phase 1 (release-branch management) no longer shells out to a consumer `ci:version` script. The `version-command` input is gone from `action.yml`, `.github/actions/release/action.yml`, `.github/actions/local/action.yml`, and the docs.

  **Migration:** delete any `version-command:` line from your workflow. Versioning is now applied natively — see below. If you relied on a custom version command for anything other than running `changeset version`, that behavior is no longer supported.
  ```diff
   - uses: savvy-web/silk-release-action@v3
     with:
       app-client-id: ${{ vars.APP_CLIENT_ID }}
       app-private-key: ${{ secrets.APP_PRIVATE_KEY }}
  -    version-command: "pnpm changeset version"
  ```

### Features

- ### Native changeset versioning — no `node_modules` required
  Phase 1 now applies pending changesets in-process using the bundled `@savvy-web/silk-effects` v3 `ReleasePlanner` — the same engine `savvy changeset version` runs — instead of invoking a package-manager script in the consumer's checkout. This means Phase 1 branch-management jobs no longer need a full dependency install to run.

  The consumer's configured `.changeset/config.json` `changelog` id is mapped onto an action-shipped ESM module, so no consumer `node_modules` is read for changelog generation either:

  | Configured changelog id | Bundled module |
  | --- | --- |
  | `@savvy-web/changelog`, `@savvy-web/silk/changesets/changelog`, `@savvy-web/changesets/changelog` | `dist/changelog-silk.js` |
  | `@changesets/cli/changelog` | `dist/changelog-default.js` |

  An unrecognized changelog id fails with a typed error naming the supported ids.

  Transient network failures during the changelog's GitHub-info fetch retry once, after resetting the working tree; the `GITHUB_TOKEN` used for that fetch always comes from the App token, taking precedence over any ambient `GITHUB_TOKEN` already set in the job, and the ambient value is restored once the fetch completes.
  ### Conditional post-version formatting
  When the repo has a `biome.json(c)` at its root, Phase 1 now runs `biome format --write .` after applying versions — replacing the `&& biome format` tail of the removed `ci:version` script. Phase 1 logs a warning and continues, rather than failing the phase, when the standalone `biome` binary isn't on `PATH`, or when the config extends a shareable preset (e.g. `@savvy-web/silk/biome`) that can't be resolved without an installed `node_modules`. Any other non-zero format exit still fails the phase.

### Dependencies

- | Dependency | Type | Action | From | To |  |
  | :-- | :-- | :-- | :-- | :-- | --- |
  | @savvy-web/silk-effects | dependency | updated | ^2.1.0 | ^3.0.0 |  |
  | @savvy-web/github-action-builder | devDependency | updated | ^1.0.3 | ^1.1.0 |  |
  | @changesets/changelog-git | devDependency | added | — | ^1.0.0-next.6 | [#139][#139] Thanks [@spencerbeggs](https://github.com/spencerbeggs)! |

[#139]: https://github.com/savvy-web/silk-release-action/pull/139

## 2.2.4

### Dependencies

| Dependency | Type | Action | From | To |
| --- | --- | --- | --- | --- |
| @savvy-web/github-action-effects | dependency | updated | ^2.3.3 | ^2.3.5 |
| @savvy-web/silk-effects | dependency | updated | ^1.5.2 | ^2.1.0 |
| json-schema-effect | dependency | updated | ^0.2.4 | ^0.3.0 |
| workspaces-effect | dependency | updated | ^1.2.0 | ^2.0.1 |

## 2.2.3

### Bug Fixes

- [`997e402`](https://github.com/savvy-web/silk-release-action/commit/997e402b0d68facf503afd62dda6e536f3d4b96b) Explicitly declare `@types/node` version.

## 2.2.2

### Dependencies

- [`a7df8b4`](https://github.com/savvy-web/silk-release-action/commit/a7df8b4d34cedc93b412ae007897f35a2505e441) \| Dependency \| Type \| Action \| From \| To \|
  \| :------------------------------- \| :------------ \| :------ \| :----- \| :----- \|
  \| @savvy-web/github-action-effects \| dependency \| updated \| ^2.3.2 \| ^2.3.3 \|
  \| @savvy-web/silk-effects \| dependency \| updated \| ^1.5.1 \| ^1.5.2 \|
  \| @savvy-web/github-action-builder \| devDependency \| updated \| ^0.8.0 \| ^1.0.1 \|
  \| @savvy-web/silk \| devDependency \| updated \| ^1.3.4 \| ^1.3.5 \|

## 2.2.1

### Bug Fixes

- [`fccd229`](https://github.com/savvy-web/silk-release-action/commit/fccd229118ed87f9eb81e53ea4d4a6b07beaf02b) Phase 3 GitHub releases and git tags are now created in the same topological (dependency-first) order as registry publishing. Previously, releases and tags were created in alphabetical workspace order while publishing ran dependency-first, so in multi-package repos the GitHub releases could appear out of order relative to the publish sequence.

### Dependencies

- | [`fccd229`](https://github.com/savvy-web/silk-release-action/commit/fccd229118ed87f9eb81e53ea4d4a6b07beaf02b) | Dependency | Type | Action | From | To |
  | :-- | :-- | :-- | :-- | :-- | --- |
  | @savvy-web/github-action-effects | dependency | updated | ^2.3.0 | ^2.3.2 |  |
  | @savvy-web/silk-effects | dependency | updated | ^1.5.0 | ^1.5.1 |  |
  | @savvy-web/silk | devDependency | updated | ^1.3.3 | ^1.3.4 |  |

## 2.2.0

### Features

- [`22e682d`](https://github.com/savvy-web/silk-release-action/commit/22e682d2d9178b16bc3accf4b0d7dea703765f29) Add a Turbo Cache diagnostics section to build validation. Detection now also recognizes the TURBO_RUN_SUMMARY environment variable in addition to the --summarize flag, all .turbo/runs summaries in a job are aggregated, and a collapsed Turbo Cache section (totals, REMOTE/LOCAL/MISS breakdown, per-task detail) is added to the build-validation summary. The concise console marker is unchanged. The feature is non-fatal.

## 2.1.1

### Bug Fixes

- [`df15068`](https://github.com/savvy-web/silk-release-action/commit/df15068b6da0b9a1ef23aa2a5a25720bb85f5aea) ### Pre-publish dry-runs no longer fail on the runner's npm cache

Phase-2 validation dry-runs were failing with `npm error code EACCES` ("Your cache folder contains root-owned files") on GitHub's macOS runners, where `~/.npm/_cacache` is partially root-owned and current npm refuses to use it. The dry-run now passes its `packageManager` through to `PackagePublish.dryRun`, which (via the updated `@savvy-web/github-action-effects`) runs npm against a runner-writable cache and dispatches through the same npm executor as the live publish. A dry-run therefore validates against the exact npm the publish will run instead of the runner's bundled one.

- [`df15068`](https://github.com/savvy-web/silk-release-action/commit/df15068b6da0b9a1ef23aa2a5a25720bb85f5aea) ### Pre-publish validation logs render as a per-package tree

Phase-2 validation previously emitted two flat, separate log groups per package-build (`Dry-run · <pkg> · <group>` and `SBOM · <pkg> · <group>`). It now renders one collapsible group per package-build — `Validate · <pkg>@<version>` — containing a `📦 pack` step (dry-run sizing), per-registry `⬆ <registry> · ready/not-ready` rows, and a `📄 sbom` step, capped by a summary line (`N ready · <size> · SBOM ok`). This mirrors the Phase-3 publish tree, so the two phases read consistently. The `ValidationReport` data is unchanged — only the log presentation.

- [`df15068`](https://github.com/savvy-web/silk-release-action/commit/df15068b6da0b9a1ef23aa2a5a25720bb85f5aea) ### Pre-publish validation now processes packages in dependency order

Phase-2 dry-run and SBOM steps ran in workspace glob order (alphabetical) because they iterated `WorkspaceDiscovery.listPackages()` directly, which does not sort by dependencies. Validation now orders released packages through `TopologicalSorter.sortSubset` — the same service the Phase-3 publish already uses — so a package is validated after the workspace dependencies it builds on, and the dry-run/SBOM log matches publish order. A cyclic graph falls back to discovery order rather than aborting validation.

## 2.1.0

### Features

- [`bfedcee`](https://github.com/savvy-web/silk-release-action/commit/bfedceec5756b206f3bcd90a371de098ec8c99a7) ### Rich publish-phase log tree

The Phase-3 publish group renders an icon-led tree per build group: `📦 pack`, one `⬆ <registry>` row per target, and `🔏 provenance` / `📄 sbom` rows carrying their attestation URLs. Absolute paths and zero-count tallies are gone, and an attestation row appears only when its URL exists.

### Bug Fixes

- [`bfedcee`](https://github.com/savvy-web/silk-release-action/commit/bfedceec5756b206f3bcd90a371de098ec8c99a7) The GitHub Packages link in a release's publish summary now uses the repository owner (`/orgs/<owner>/…`) instead of the literal `orgs/unknown`.

### npm-native provenance is captured and surfaced

npm's own trusted-publishing provenance URL — the Sigstore transparency-log entry npm prints when a tarball publishes with provenance — is parsed from the publish output and shown both in the log tree and in the release summary's Provenance column, alongside the action's own SLSA provenance, GitHub attestation, and SBOM links.

## 2.0.1

### Dependencies

- | [`c8b6976`](https://github.com/savvy-web/silk-release-action/commit/c8b69769055cea520f204389d04c7d7436f7d25e) | Dependency | Type | Action | From | To |
  | :-- | :-- | :-- | :-- | :-- | --- |
  | @savvy-web/github-action-effects | dependency | updated | ^2.1.3 | ^2.1.4 |  |
  | @savvy-web/silk-effects | dependency | updated | ^1.0.0 | ^1.1.0 |  |
  | json-schema-effect | dependency | updated | ^0.2.1 | ^0.2.2 |  |
  | @savvy-web/github-action-builder | devDependency | updated | ^0.7.6 | ^0.7.8 |  |
  | @savvy-web/silk | devDependency | updated | ^0.4.0 | ^0.4.2 |  |
  | @savvy-web/vitest | devDependency | updated | ^1.4.0 | ^1.5.0 |  |

* | [`f67fc7b`](https://github.com/savvy-web/silk-release-action/commit/f67fc7ba86fa29a0df01d65a6ef97cdf8c3eb9b0) | Dependency | Type | Action | From | To |
  | :-- | :-- | :-- | :-- | :-- | --- |
  | @effect/platform-node | dependency | updated | ^0.106.0 | ^0.107.0 |  |
  | effect | dependency | updated | ^3.21.2 | ^3.21.3 |  |
  | @savvy-web/silk-effects | dependency | updated | ^1.1.0 | ^1.2.0 |  |
  | json-schema-effect | dependency | updated | ^0.2.2 | ^0.2.4 |  |
  | @savvy-web/github-action-builder | devDependency | updated | ^0.7.8 | ^0.7.9 |  |
  | @savvy-web/silk | devDependency | updated | ^0.4.2 | ^1.1.0 |  |

## 2.0.0

### Breaking Changes

- [`c153bda`](https://github.com/savvy-web/silk-release-action/commit/c153bdad48f0fb9d71c385a4cafd71a86b066e7c) ### Adopts the `@savvy-web/bundler` per-byte-group prod layout

Publish and release now resolve targets from each package's `dist/prod/targets.json`
binding and operate on `dist/prod/<group>/pkg` — the byte-variant group layout the
new bundler emits — instead of a single publish directory. This requires
`@savvy-web/silk-effects` `^1.0.0` (Record-map `publishConfig.targets`,
binding-driven target resolution; the legacy array form is gone) and
`@savvy-web/github-action-effects` `^2.1.3`. `npm: true` + `github: true` collapse
into one tarball deployed to both registries.

### Features

- [`c153bda`](https://github.com/savvy-web/silk-release-action/commit/c153bdad48f0fb9d71c385a4cafd71a86b066e7c) ### Group `meta.tgz` doc bundle

Each byte-group now ships an unattested `…<group>.meta.tgz` release asset bundling
the bundler's `meta/` folder (`<unscoped>.api.json` + `tsconfig.json` +
`package.json`) plus the generated SBOM, for documentation builders. API-reference
docs are now read from the bundler's `meta/` folder rather than the publish dir.

### Bug Fixes

- [`c153bda`](https://github.com/savvy-web/silk-release-action/commit/c153bdad48f0fb9d71c385a4cafd71a86b066e7c) Cap all check-run summaries at GitHub's 65535-**byte** limit (UTF-8 bytes, not
  characters) so Phase-2 checks (build validation and publish dry-run) no longer
  fail with a 422 on large monorepos.
- Restore per-build packed/unpacked/file-count sizes in the validation output
  (sized via `npm pack --dry-run --json`).
- Label Phase-2 dry-run and SBOM steps by byte-group id rather than the now-uniform
  `pkg` directory basename.
- Surface npm's actual publish error (e.g. `ENEEDAUTH`, `E404`) in failures instead
  of an opaque exit code, and log the resolved auth-token key and target `.npmrc`
  (never the token) for auth debugging.

### Group-keyed release-asset names

Release assets are now keyed by byte-group: `<name>-<version>.<group>.tgz`, plus a
new `<name>-<version>.<group>.meta.tgz` and `<name>-<version>.<group>.sbom.json`.
This replaces the previous directory-prefix naming. Workflows that consume release
assets by exact filename must update.

### Release notes removed from the structured output

The per-package `releaseNotes` field of the `result` action output is now optional
and is omitted from the serialized payload — the full CHANGELOG content is rendered
in the dedicated Release Notes Preview check instead. Consumers that read release
notes out of `result` must read them from the release body or the preview check.

### Reliable token-auth publishing

GitHub Packages and first-time npm publishes now authenticate with the configured
registry token instead of failing on npm's auto-attempted OIDC trusted-publishing
exchange (which GitHub Packages does not support and an unconfigured npm package
cannot bootstrap). The npm public registry still prefers trusted publishing and
falls back to token auth when a package has no trusted publisher configured yet.

## 1.2.8

### Dependencies

- | [`78e04a0`](https://github.com/savvy-web/silk-release-action/commit/78e04a0a51dc60f60c30ecaa233e8a504a6f3226) | Dependency | Type | Action | From | To |
  | :-- | :-- | :-- | :-- | :-- | --- |
  | @savvy-web/github-action-effects | dependency | updated | ^2.0.2 | ^2.1.1 |  |
  | @savvy-web/silk-effects | dependency | updated | ^0.6.0 | ^0.6.1 |  |

## 1.2.7

### Bug Fixes

- [`a02daac`](https://github.com/savvy-web/silk-release-action/commit/a02daac5afc5dd2bde8da03287b21538f592fc5b) Phase 3 now detects every released package even when a release commit changes more than 300 files. The commit-diff fallback previously used the GitHub compare endpoint, which caps a squash-merged (single-commit) comparison at its first 300 changed files — silently dropping packages whose `package.json` sorted past that limit. Detection now reads the merge commit's full file list via the paginated `changedFiles` API.

* `detectFromCommit` reads changed files via `GitHubCommit.changedFiles` instead of `compare`, so packages are no longer missed in large releases

### Other

- [`a02daac`](https://github.com/savvy-web/silk-release-action/commit/a02daac5afc5dd2bde8da03287b21538f592fc5b) Upgrade to `@savvy-web/silk` dependency system.

## 1.2.6

### Other

- [`418105f`](https://github.com/savvy-web/silk-release-action/commit/418105fe272a1457190f992669d475d097407b63) Upgrade to `@savvy-web/silk` standards

## 1.2.4

### Bug Fixes

- [`e74bbd7`](https://github.com/savvy-web/silk-release-action/commit/e74bbd76524fc2dd1c46a6c01edd8b3b91836abb) When Phase 1 runs on a push to `main` and `changeset version` produces no changes (no pending changesets), the action previously attempted to open or update a release PR against an identical branch, causing GitHub to reject it with `Validation Failed: No commits between main and changeset-release/main`. The run would fail.

The action now detects the no-op case in the update flow and treats it the same as the existing create-flow cleanup: it closes any open release PR and deletes the release branch, then finishes with a neutral status rather than an error.

## 1.2.3

### Bug Fixes

- [`4c7a937`](https://github.com/savvy-web/silk-release-action/commit/4c7a93772d98afdbdff9da5aab01926bc77bd088) Eliminates noisy `[@octokit/request] "GET .../attestations/sha256%3A..." is deprecated` warnings that appeared twice per published package during Phase 3. The warnings fired on the attestation idempotency probe (`Attest.listForSubject`) because the request ran under Octokit's default GitHub API version, whose attestations response shape GitHub has deprecated. The probe now pins `X-GitHub-Api-Version: 2026-03-10`. Attestation creation, linking, and idempotency behavior are unchanged — only the console noise is gone.

### Dependencies

- | [`4c7a937`](https://github.com/savvy-web/silk-release-action/commit/4c7a93772d98afdbdff9da5aab01926bc77bd088) | Dependency | Type | Action | From | To |
  | :-- | :-- | :-- | :-- | :-- | --- |
  | @savvy-web/github-action-effects | dependency | updated | 2.0.1 | 2.0.2 |  |

## 1.2.2

### Dependencies

- | [`8f82f18`](https://github.com/savvy-web/silk-release-action/commit/8f82f181211b29a35fd955afb0a068bfd7bd4ccf) | Dependency | Type | Action | From | To |
  | :-- | :-- | :-- | :-- | :-- | --- |
  | @savvy-web/github-action-effects | dependency | updated | ^2.0.0 | ^2.0.1 |  |
  | @savvy-web/silk-effects | dependency | updated | ^0.4.1 | ^0.5.0 |  |
  | @savvy-web/commitlint | devDependency | updated | ^0.9.1 | ^0.10.0 |  |
  | @savvy-web/lint-staged | devDependency | updated | ^1.1.0 | ^1.2.0 |  |

## 1.2.1

### Bug Fixes

- [`15f9a76`](https://github.com/savvy-web/silk-release-action/commit/15f9a7695bdc6198e308244c2181b8510964379c) Fix release PR titles and version-bump commits showing the previous version (e.g. `release: 0.20.5` for a release that publishes `0.20.6`). Phase 1 now refreshes workspace discovery after `changeset version` runs, so the title and commit report the version that will actually be released rather than a pre-bump snapshot cached by `WorkspaceDiscovery`.

## 1.2.0

### Bug Fixes

- [`a72d920`](https://github.com/savvy-web/silk-release-action/commit/a72d92008a4f3a95f7e9334bbb1ec02990cc1e98) Resolve `publishConfig.targets` regardless of the `private` flag. A public source package (`private: false`) that declared explicit multi-registry targets was short-circuited to a single default target at `publishConfig.directory` (the private `dist/dev` artifact), which the private-build filter then dropped — misclassifying the package as version-only. Publishability now derives from the declared targets first.
- Honor the changeset `ignore` list across validation and publishing. Ignored example packages that carry `publishConfig.targets` (e.g. `@libraries/*`, `@rspress/*`) are now fully excluded from releases — no publish target, no version-only row, no tag.

### Refactoring

- [`a72d920`](https://github.com/savvy-web/silk-release-action/commit/a72d92008a4f3a95f7e9334bbb1ec02990cc1e98) Consolidate all publishability detection onto a single ignore-aware `PublishabilityDetector` layer. `ChangesetConfig` is now the single source of changeset-config truth (`mode`, `versionPrivate`, `ignorePatterns`, `isIgnored`, `fixed`), and the synchronous reimplementation of the silk rules in `release-summary-helpers.ts` has been removed in favor of an Effect-based `listPublishablePackages`.
- Extract the silk publishability + changeset-ignore detection into the shared `@savvy-web/silk-effects` (`^0.4.0`) library and consume it here, so the rules live in one place across the Silk tooling instead of being duplicated per repo.

## 1.1.0

### Features

- [`0a6d748`](https://github.com/savvy-web/silk-release-action/commit/0a6d74805df8629b41194e604575b7fa15168030) Rebranded the package and action to `@savvy-web/silk-release-action`. Workflows consume the action by repository path (`uses: savvy-web/silk-release-action@…`) and keep working through GitHub's repo redirect; action inputs and outputs are unchanged.
- Release PR titles and the release-branch commit subject now reflect the packages that will release: `release: <version>` for a single releasable package or a fixed group sharing one version, or `release: name@version, …` for repos that release packages on independent versions. A shared npm scope is omitted, and a long list collapses to `release: <count> packages`. The commit body lists each releasing package with its full scoped name.

### Bug Fixes

- [`0a6d748`](https://github.com/savvy-web/silk-release-action/commit/0a6d74805df8629b41194e604575b7fa15168030) Multi-workspace repositories with a single publishable package now title the release PR `release: <version>` instead of falling back to the `chore: release` prefix.
- Packages excluded via the changeset `ignore` list are no longer counted when detecting what can release, so example and fixture packages no longer skew the release title or tag strategy.
- Removed the decorative icons from the `Publish Validation`, `Release Notes Preview`, and `SBOM Preview` check-run names so all non-dry-run check titles render consistently.

### Dependencies

- | [`0a6d748`](https://github.com/savvy-web/silk-release-action/commit/0a6d74805df8629b41194e604575b7fa15168030) | Dependency | Type | Action | From | To |
  | :-- | :-- | :-- | :-- | :-- | --- |
  | @savvy-web/github-action-effects | dependency | updated | ^1.2.0 | ^2.0.0 |  |

## 1.0.0

### Breaking Changes

- [`0f91109`](https://github.com/savvy-web/silk-release-action/commit/0f91109f5866c58fe02cb00c6412e7eda9d3f7c4) Action inputs renamed: `app-id` → `app-client-id`, `private-key` → `app-private-key`. Update your workflow `with:` blocks accordingly.
- Action outputs restructured: \~22 ad-hoc outputs replaced by a schema-defined `result` JSON output plus five scalar convenience outputs (`phase`, `status`, `succeeded`, `package-count`, `release-pr-number`). Callers reading removed output names receive empty strings. The output schema is published as `silk-release-action.output.schema.json`.

### Features

- [`0f91109`](https://github.com/savvy-web/silk-release-action/commit/0f91109f5866c58fe02cb00c6412e7eda9d3f7c4) **`strict-warnings` input** (boolean, default `false`) — escalates warning-level findings to check failures, allowing teams to enforce zero-warnings policies.
- **`result` output** carries machine-readable release outcome across all three phases with three orthogonal flags (`noop`, `succeeded`, `hasFailures`) and a phase-specific payload block.
- **Self-recovering publish chain** — if a registry publish fails mid-run, a re-run detects already-published packages and marks them `skipped-identical (recovery)`, then completes the remaining registries without duplicating work.
- **Step-buffered publish logging** — each package/registry step emits `✅ pack …: 122 kB · 10 files` on success or `❌ … : publish-failed` on failure. Failures are reported honestly; a failed step no longer shows a success marker.
- **Redesigned Phase-2 validation comment** — the sticky PR comment now shows a what-will-be-released table, a findings table, and an SBOM preview. Degraded states are rendered when the build fails or no packages have version diffs.
- **Input JSON Schema** (`silk-release-action.input.schema.json`) — full annotations, invariants, and examples for all action inputs.
- **Output JSON Schema** (`silk-release-action.output.schema.json`) — replaces the previous single-file schema; `$id` resolves to the canonical raw-content URL on `main`.
- SLSA Provenance v1 and CycloneDX SBOM attestations generated for every publish run and linked to org packages via the artifact-metadata storage-record API.
- Release-branch commits include a DCO `Signed-off-by` trailer via the App bot identity.
- SBOM workspace-dep resolution covers all workspace packages, fixing `npm install` 404s for non-released sibling dependencies.
- OIDC publish now routes through `pnpm dlx npm` to avoid incompatibilities with the npm 10.x bundled in Node 24.

### Bug Fixes

- [`0f91109`](https://github.com/savvy-web/silk-release-action/commit/0f91109f5866c58fe02cb00c6412e7eda9d3f7c4) **Single-root-workspace detection** — single-package repositories (no `packages/` glob) are now correctly detected as publishable rather than classified as monorepos with zero packages.
- **`sbom-config` input parsing** — the input is now read via the Actions config provider, preventing the hyphen-to-underscore env key mangling that caused SBOM metadata to be silently ignored.
- **SBOM attestation content** — attestations now attest the real SBOM document; previously the attested content was an empty dependency list.
- **Attestation deduplication** — one attestation is created per build directory; re-runs reuse existing attestations rather than creating duplicates.
- **SBOM and API-doc icons** in the publish summary now link to the correct artifact URLs.
- Publishing is idempotent: re-runs correctly skip already-published packages across all registries.
- Token plumbing is explicit: `process.env.GITHUB_TOKEN` is never written; each subsystem uses the correct token.

## 0.2.3

### Bug Fixes

- [`87d48fd`](https://github.com/savvy-web/silk-release-action/commit/87d48fdaad7e02a9585ee0f86f9150955201a4e9) Fix merge base checkout failure in Phase 2 validation by using `git checkout --force` and removing `silent: true` to surface git errors in logs

## 0.2.2

### Dependencies

- [`93e6efc`](https://github.com/savvy-web/silk-release-action/commit/93e6efc5b44b3e3ed7852da40076b6b66dbe0dc4) @savvy-web/changesets: ^0.3.0 → ^0.4.1
- @savvy-web/commitlint: ^0.3.4 → ^0.4.0
- @savvy-web/github-action-builder: ^0.1.4 → ^0.2.0
- @savvy-web/lint-staged: ^0.4.6 → ^0.5.0
- @savvy-web/vitest: ^0.1.0 → ^0.2.0

## 0.2.1

### Bug Fixes

- [`6ee65c1`](https://github.com/savvy-web/silk-release-action/commit/6ee65c159141a591bf70388043b03423cd24e4d9) Staged publish flow with diagnostic logging to prevent half-publishes and improve debuggability.

* Add diagnostic `debug()` logging to built package.json name resolution in both pre-validation and publish loops, making it visible in CI debug logs when the source name is used as fallback
* Implement staged pack-then-publish with abort gate: if any ready target fails to pack, the entire package is aborted before any publishing occurs, preventing partial registry state
* Add stderr capture and warning-level logging to `packAndComputeDigest` for actionable diagnostics when `npm pack` fails
* Elevate pack failure logging from `debug()` to `warning()` with stderr content, exit code, and specific failure reason

## 0.2.0

### Bug Fixes

- [`9be311c`](https://github.com/savvy-web/silk-release-action/commit/9be311c1216b5bb4aa4c66562f80addc0bbafcc4) Use per-target built package name for registry version checks and SBOM validation.

When a package publishes to multiple registries with different names (e.g., `my-pkg` for npm vs `@scope/my-pkg` for GitHub Packages), the release action now reads the built `package.json` in each target's directory to resolve the authoritative package name. This fixes incorrect version existence checks on registries where the published name differs from the source name, and removes the spurious "Package name mismatch" warning during Phase 2 pre-validation.

## 0.1.4

### Bug Fixes

- [`047f85e`](https://github.com/savvy-web/silk-release-action/commit/047f85eb59f1ab19569c3229d6f03aa16efdc7f3) Support @savvy-web/vitest
- Fix circular dependencies from @savvy-web/github-action-builder

## 0.1.3

### Features

- [`eb6a7a7`](https://github.com/savvy-web/silk-release-action/commit/eb6a7a7f65c973e63bbf884c1d7ea3715eab4215) Support for @savvy-web/changesets

## 0.1.2

### Patch Changes

- 7aff0ea: Fix branch management: create new PR when reopen fails after branch recreation, and update PR title with version for single-package repos on subsequent changesets.

## 0.1.1

### Patch Changes

- e3e60b8: Update dependencies:

  **Dependencies:**
  - @savvy-web/commitlint: ^0.3.1 → ^0.3.2
  - @savvy-web/github-action-builder: ^0.1.0 → ^0.1.2
  - @savvy-web/lint-staged: ^0.3.1 → ^0.4.0

## 0.1.0

### Minor Changes

- 9ac5f46: Add configurable supplier metadata for NTIA-compliant SBOMs

  This feature introduces a layered configuration system for SBOM metadata that:
  - Auto-infers metadata from package.json (author, repository, bugs, homepage)
  - Accepts explicit configuration from `.github/silk-release.json`
  - Supports fallback to `SILK_RELEASE_SBOM_TEMPLATE` environment variable
  - Merges inferred and configured values (config wins on conflicts)
  - Detects copyright start year from npm registry or configuration
  - Validates against NTIA minimum elements for SBOM compliance

  Configuration lookup order:
  1. `.github/silk-release.json` in your repository
  2. `SILK_RELEASE_SBOM_TEMPLATE` environment variable (from repo or org variable)

  New configuration options:
  - `sbom.supplier`: Company name, URL, and contact information
  - `sbom.copyright`: Holder name and optional start year
  - `sbom.publisher`: Publisher name for the component
  - `sbom.documentationUrl`: Documentation URL override

  The SBOM preview in validation now includes:
  - NTIA compliance status per package (7 required fields)
  - License summary
  - External references (VCS, issue tracker, documentation)
  - Actionable suggestions for missing compliance fields

  A JSON Schema is provided for IDE autocomplete support. Reference it in your config:
  ```json
  {
    "$schema": "https://raw.githubusercontent.com/savvy-web/silk-release-action/main/.github/silk-release.schema.json"
  }
  ```
  Fixes #28

### Patch Changes

- bf71211: Standardizes dependencies with @savvy-web/pnpm-plugin-silk

## 1.3.5

### Patch Changes

- 8ec59b0: fix(release): prevent duplicate tag creation in simple release workflow

  Fixed an issue where tags were created at the wrong commit when release PRs were merged. The workflow now skips `changeset publish` for single-private-package repos and uses manual tag creation to ensure tags are created at the correct release commit.

  **Changes:**

  - Added "Determine publish command" step to use no-op for single-private-packages
  - Manual tag creation now only runs when `published == 'true'`
  - Prevents `changeset publish` from creating tags that conflict with manual creation

  **Impact:**

  - Tags will now be created at the release commit (e.g., "chore: release X.X.X")
  - Eliminates duplicate tag errors when release PRs are merged
  - Fixes tag positioning being one commit behind

- 8ec59b0: Added comprehensive Copilot instructions document to guide AI coding agents working in this repository. This enhances developer experience when using GitHub Copilot and similar tools.

  **Changes:**

  - Added `.github/copilot-instructions.md` with detailed repository overview, workflows, and coding standards
  - Added `.github/instructions/.markdownlint.json` to configure Markdown linting for instructions directory
  - Provides context about shared GitHub Actions, reusable workflows, and automation tools

  **Impact:**

  - Improves AI-assisted development with better repository context
  - Standardizes guidance for coding agents across the codebase
  - Complements existing CLAUDE.md with Copilot-specific documentation

## 1.3.4

### Patch Changes

- c5260a8: Fix duplicate tag creation by enabling tag fetching in release workflow

  **Problem:** The release workflow was creating duplicate tags and failing on subsequent runs because tags weren't being fetched during checkout. When the workflow ran a second time (e.g., after a tag push), the `git rev-parse "$VERSION"` check couldn't detect existing tags, causing the workflow to attempt tag creation again.

  **Root Cause:** The `actions/checkout` step in the setup-release action had `fetch-tags: false` (the default), preventing the tag existence check from working correctly.

  **Solution:** Added `fetch-tags: true` to the checkout step in `.github/actions/setup-release/action.yml` to ensure tags are available for existence checks.

  **Impact:** The workflow now correctly skips tag creation when a tag already exists, preventing errors from duplicate tag attempts and allowing safe re-runs of the release workflow.

## 1.3.3

### Patch Changes

- 742a10e: Extract version-specific sections from CHANGELOG for GitHub releases

  GitHub releases now include only the relevant version section from CHANGELOG.md instead of the entire changelog history. The workflow parses the CHANGELOG structure and extracts content between the current version's `## {version}` heading and the next version heading.

  **Changes:**
  - Updated manual tag creation step in `release-simple.yml` to extract version-specific CHANGELOG section using awk
  - Fixed duplicate heading issue by skipping the version heading line in output
  - Added validation for empty changelog sections with fallback message
  - Documented expected CHANGELOG format (changesets-generated with `## version` headings)
  - Awk field-based matching handles whitespace variations robustly
  - GitHub releases now show clean, focused release notes for each version
  - Prevents changelog bloat in release descriptions

  **Edge Cases Handled:**
  - Empty changelog sections: Provides fallback message "No release notes found for this version"
  - Missing version sections: Handled gracefully with validation check
  - Works with standard changesets-generated CHANGELOG format

  **Example:** For version 1.3.2, the release notes will contain only the "## 1.3.2" section, not the full changelog history.

## 1.3.2

### Patch Changes

- b237263: Fix release workflow to create simple semver tags and properly publish releases

  **Root Causes:**
  1. The `check-changesets` job was preventing publish from running after release PR merges
  2. Needed simple semver tags (`1.3.2`) instead of scoped package tags (`@savvy-web/silk-release-action@1.3.2`)
  3. Manual tag creation was always running, even for multi-package repos where it shouldn't

  **Changes:**
  - Removed `check-changesets` job from both reusable workflows (changesets handles detection internally)
  - Updated `release-simple.yml` to use `pnpm changeset publish`
  - Updated `package.json` `ci:publish` script to run `changeset publish`
  - Fixed `setup-release` action to use full GitHub URL for node action reference
  - Added checkout steps before using local composite actions
  - Added required permissions to main release workflow
  - **Added repository type detection** in `setup-release` action:
    - Detects single-package private repos that need manual tag creation
    - Reads `packageManager` field from root `package.json` to determine which package manager to use
    - Uses package manager's native workspace list commands (e.g., `pnpm ls -r`, `npm query`, `yarn workspaces list`)
    - Checks root `package.json` for `"private": true`
    - Validates `.changeset/config.json` privatePackages settings
    - Outputs `is-single-private-package` flag for conditional tag creation
    - Outputs detected `package-manager` name for use in changeset commands
  - **Made changeset commands package-manager-aware**:
    - Dynamically constructs publish commands based on detected package manager
    - pnpm: `pnpm exec changeset publish`
    - npm: `npx changeset publish`
    - yarn: `yarn exec changeset publish`
    - bun: `bunx changeset publish`
  - **Made GitHub release creation conditional**:
    - Single-package private repos: `create-github-releases: false` (creates simple semver tags manually)
    - Multi-package repos: `create-github-releases: true` (lets changesets create releases per package)
  - **Updated manual tag creation step** to only run for single-package private repos

  **How It Works Now:**
  1. **When changesets exist:** Creates release PR with version bumps
  2. **When release PR merges:**
     - Changesets detects version changes and runs publish
     - Changesets creates scoped tag (`@savvy-web/silk-release-action@1.3.2`)
     - Workflow creates simple tag (`1.3.2`) and GitHub release with CHANGELOG content

## 1.3.1

### Patch Changes

- a9e963e: Fix release workflow to properly create GitHub releases and tags

  **Root Cause:**
  The `check-changesets` job was preventing the publish step from running when release PRs were merged, because changesets are consumed (deleted) during versioning. The changesets action internally handles detecting release PR merges by checking for version changes.

  **Changes:**
  - Removed `check-changesets` job and its condition from both reusable workflows
  - Updated `release-simple.yml` to use `pnpm changeset publish` as the publish command
  - Updated `package.json` `ci:publish` script to run `changeset publish`
  - Fixed `setup-release` action to use full GitHub URL for node action reference
  - Added initial checkout steps to both reusable workflows before using local composite actions
  - Added `contents: write` and `pull-requests: write` permissions to main release workflow

  **How It Works Now:**
  1. **When changesets exist:** Creates release PR with version bumps
  2. **When release PR merges:** Detects version changes, runs publish command, creates tags and GitHub releases

  **Technical Details:**
  For private packages, `changeset publish` creates the git tag and triggers GitHub release creation without attempting NPM publication.

## 1.3.1

### Patch Changes

- 64fff0b: Fix release workflow to properly create GitHub releases and tags

  The release workflow now runs `changeset publish` instead of a no-op echo command. This ensures that git tags are created and GitHub releases are generated with CHANGELOG content, even for private packages that don't publish to NPM.

  **Changes:**
  - Updated `release-simple.yml` to use `pnpm changeset publish` as the publish command
  - Updated `package.json` `ci:publish` script to run `changeset publish`
  - Fixed `setup-release` action to use full GitHub URL for node action reference
  - Added initial checkout steps to both reusable workflows before using local composite actions
  - Added `contents: write` and `pull-requests: write` permissions to main release workflow

  **Technical Details:**
  The `createGithubReleases` feature in the changesets action only works when `changeset publish` actually executes. For private packages, `changeset publish` creates the git tag and triggers GitHub release creation without attempting NPM publication.

## 1.3.0

### Minor Changes

- 4a79d88: Refactor release workflow into modular shared actions and reusable workflows

  **New Shared Actions:**
  - `setup-release` - Centralized release environment setup (GitHub App token, checkout, Node.js)
  - `check-changesets` - Lightweight changeset detection with count outputs
  - `run-changesets` - Configurable changesets execution with version detection

  **New Reusable Workflows:**
  - `release-standard.yml` - Multi-package releases with NPM publishing
    - Defaults to dry-run mode for safety
    - Explicit opt-in required for production publishing
    - Clear warning banners for dry-run vs production mode
  - `release-simple.yml` - Single-package releases with GitHub releases only
    - Perfect for private repos and GitHub Actions
    - No NPM publishing

  **Breaking Changes:**
  - Simplified `release.yml` to use new `release-simple.yml` reusable workflow
  - All workflows and actions now use local paths (`./.github/...`) instead of full GitHub URLs
  - Other repositories calling these workflows should use full URLs (`savvy-web/silk-release-action/.github/workflows/...@main`)

## 1.2.0

### Minor Changes

- 7b2c72f: ## New Biome Setup Action

  Introduces a new standalone composite action (`.github/actions/biome`) that automatically detects and installs the Biome version from your repository's configuration file. The Node.js setup action now uses this Biome action automatically.
  - Detects `biome.jsonc` or `biome.json` (prefers `.jsonc`)
  - Parses the `$schema` field to extract the version (e.g., `https://biomejs.dev/schemas/2.3.14/schema.json` → `2.3.14`)
  - Optional `version` input to override auto-detection and specify version explicitly
  - Falls back to `latest` with a warning if no config file or version is found
  - Can be used independently: `uses: savvy-web/silk-release-action/.github/actions/biome@main`
  - Outputs detected version and config file for downstream steps
  - Comprehensive README documentation with examples and troubleshooting

  ### Workflow Updates
  - Node.js setup action automatically runs Biome setup after dependencies install
  - Removes duplicate Biome setup steps from `release.yml` and `validate.yml` workflows

## 1.1.0

### Minor Changes

- 556da74: # Adds workflow to sync standard labels to repositories with workflow:standard property

  Adds a new workflow_dispatch workflow that syncs standard workflow labels to repositories with the custom property `workflow:standard`.
  ## Key features
  - Loads standard labels from `.github/labels.json` configuration file
  - Queries organization for repositories with `workflow:standard` custom property
  - Creates missing standard labels on target repositories
  - Updates existing labels to match standard definitions
  - Preserves custom labels that are not in the standard definitions (by default)
  - **Optional custom label removal** for enforcing strict standardization
  - **Dry-run mode** for previewing changes without applying them
  - **Rate limiting** with automatic monitoring and throttling
  - **Enhanced label comparison** detecting name casing, color, and description differences
  - **Error accumulation** tracking partial failures per repository
  - Detailed per-repository statistics and comprehensive job summaries

  ## Standard labels included
  The workflow includes 18 standard labels covering common workflow needs: `ai`, `automated`, `bug`, `breaking`, `ci`, `dependencies`, `docs`, `duplicate`, `enhancement`, `good first issue`, `help wanted`, `invalid`, `performance`, `question`, `refactor`, `security`, `test`, and `wontfix`.

## 1.0.0

### Major Changes

- 115f8fe: # Enhance Node.js setup action with improved caching and reliability

  Simplifies the Node.js setup composite action with dedicated package manager steps, integrated Turbo cache support, and more robust version detection. Key improvements include:
  - Fix node version file detection to prevent parameter conflicts
  - Enable pnpm standalone mode for improved reliability
  - Add comprehensive documentation with usage examples and troubleshooting guides

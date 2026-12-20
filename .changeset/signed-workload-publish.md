---
"@savvy-web/silk-release-action": minor
---

## Features

### Signed releases to a keyless registry

A target on a pnpr workload registry (a `_pnprWorkload` line in `custom-registries`) that declares `provenance: true` now publishes with signed provenance. The action runs a pinned pnpm for that upload. Before this, the target published without provenance and the run only warned.

* If signing fails, the target fails and nothing is uploaded. Provenance cannot be added to a version later, so the action never retries without it. Re-run the job to publish the version
* A package whose `publishConfig` names a registry is refused, because pnpm would publish to that registry instead
* Targets on the public npm registry, GitHub Packages and custom registries with only an `_authToken` publish as before

## Bug Fixes

* Phase 1 accepts the changelog id `@savvy-web/silk/changelog`, which silk 6 writes to `.changeset/config.json`
* A failed git command logs what git printed, not only its exit code

## Dependencies

| Dependency | Type | Action | From | To |
| :--- | :--- | :--- | :--- | :--- |
| @savvy-web/silk-effects | dependency | removed | 15.0.4 | — |
| @savvy-web/silk-engine | dependency | added | — | 6.0.1 |

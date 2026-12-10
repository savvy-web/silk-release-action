---
"@savvy-web/silk-release-action": patch
---

## Bug Fixes

* A check run that cannot be completed no longer fails the phase. Phase 1 (Create Release Branch, Update Release Branch, Check Release Branch), Phase 2 (Release Validation Summary, Build Validation, Link Issues from Commits) and the close-issues step now log a warning naming the check and carry on. The check run is left in progress and keeps its link. Before this fix, a `PATCH …check-runs/{id} failed (404)` sent right after the run was created failed the whole job, even though the release work had already succeeded. The bundled `@effected/github` also retries that 404 now, so the warning should be rare. Closes #563.

## Maintenance

* The `phase`, `on-build` and `snapshot-tag` inputs are read with the kit's trimmed input reader. A value of only whitespace still counts as unset.
* GitHub context reads now ask only for the fields each step uses, so a missing unrelated runner variable can no longer fail them.

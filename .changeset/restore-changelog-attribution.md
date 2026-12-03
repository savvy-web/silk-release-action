---
"@savvy-web/silk-release-action": patch
---

## Bug Fixes

* Restores pull request links and author credits in the changelog lines Phase 1 writes. Since 5.12.0 every line was written without them, and each commit lookup logged `Could not fetch GitHub info for commit … no GitHub client configured` while the run stayed green.
* The bundled changelog worker now builds its own GitHub client from the App token Phase 1 already provides; no workflow change is needed.

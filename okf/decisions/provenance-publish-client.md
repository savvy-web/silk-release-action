---
type: Decision
title: Sign uploads to a pnpr workload registry through a pinned pnpm, not npm
description: A pnpr workload target that declares provenance is published by PackagePublish.publishWithProvenance, which runs the pinned pnpm@12.30.1 in a private directory, because pnpr refuses npm's provenance bundle; a signing failure fails the target with no unsigned retry.
status: draft
tags:
  - release
  - security
  - deps
  - compat
sources:
  - id: publish
    resource: ../../src/release/publish.ts
  - id: publish-test
    resource: ../../__test__/unit/release/publish.test.ts
  - id: pnpm-19273
    resource: https://github.com/pnpm/pnpm/issues/19273
generated:
  by: okfit/claude-code
  at: 2026-12-20T04:27:27Z
x-okfit-integrity:
  generated:
    body: dc83442c511425ab
---

# Sign uploads to a pnpr workload registry through a pinned pnpm, not npm

## Context

[OIDC-first publishing](oidc-first-authentication.md) gives a pnpr workload
registry a credential the action mints for one upload. Provenance is a
separate matter. npm signs only for registry.npmjs.org, so a workload
target that declared `provenance: true` used to publish unsigned, and the
run only warned.

npm also cannot sign for pnpr. It declares the length of the provenance
attachment in characters and pnpr counts bytes, so pnpr 0.1.0-alpha.24
refuses npm's bundle (pnpm/pnpm#19273).[^pnpm-19273] That is why the action
signs these uploads with pnpm.

## Decision

A target takes the signed path when both hold: its registry has a
`_pnprWorkload` line in `custom-registries`, and the target declares
`provenance: true`.[^publish] `publishDirectoryGroup` then calls
`PackagePublish.publishWithProvenance` instead of `publishTarball`, with
the credential minted for that upload and `pnpmSpec: PNPM_PUBLISH_SPEC`,
which is `pnpm@12.30.1`.

- **A private directory and npmrc.** The kit publishes from an empty
  temporary directory with an npmrc of its own holding only that
  credential, and shuts out the user npmrc, pnpm's global config and any
  project `.npmrc`. The action does not call `setupAuth` for this target,
  so the job's own npmrc never holds the workload credential. The kit
  refuses, before anything is uploaded, a package whose `publishConfig`
  names a registry, because pnpm would publish there instead.
- **A pinned pnpm.** The spec is pinned in the action rather than taken
  from the job. A consumer pins its own pnpm, and that can be older than
  the kit's floor (`PackagePublish.provenancePnpmFloor`, 12.30.1); a pnpm
  below the floor fails the target before any upload.
- **No unsigned retry.** If signing fails, the target fails. The action
  never publishes the version without provenance, because provenance
  cannot be added to a published version later. Re-running the job
  publishes it. The token-auth retry that npm targets get does not apply
  to a workload target in any case.
- **Everything else is unchanged.** A workload target without provenance
  still publishes through npm, with `--fetch-retries=0` and the credential
  written by `setupAuth`. Public npm, GitHub Packages and custom registries
  with only an `_authToken` publish as before. A custom registry with a
  static token that declares provenance still warns and publishes without
  it; the warning is no longer raised for a workload registry.

pnpm reports no auth path, so the run's `auth.observed` is null for a signed
publish, and `attestations.npmProvenanceUrl` holds the URL pnpm printed. A
null URL does not mean the upload is unsigned: the client may have printed
none. See [the result document](../interfaces/release-output.md).

Not yet shown: a real signed publish from GitHub Actions. The branch is
covered by unit tests against a recording `PackagePublish` double;[^publish-test]
this decision stays a draft until a run on a pnpr registry confirms it.

## Alternatives rejected

**Keep publishing the target through npm.** npm's bundle is refused by pnpr
for the length mismatch above, so every signed attempt would fail.
Dropping `--provenance` to get the upload through is the unsigned publish
this decision exists to avoid.

**Retry unsigned when signing fails.** Turns a failure that a re-run fixes
into a release that can never carry provenance.

**Use the job's own pnpm.** Its version belongs to the consumer and can be
below the kit's floor, so the same workflow would sign or fail depending on
which pnpm the repository pinned.

## Consequences

The workload credential of a signed target lives only in the kit's
temporary npmrc for the one publish. The action carries a second pinned
package-manager version (`pnpm@12.30.1` beside `npm@12`), and that pin must
stay at or above the kit's floor.

[^publish]: `../../src/release/publish.ts`
[^publish-test]: `../../__test__/unit/release/publish.test.ts`
[^pnpm-19273]: <https://github.com/pnpm/pnpm/issues/19273>

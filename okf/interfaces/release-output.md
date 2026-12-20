---
type: Interface
title: The `result` output document
description: "The phase-discriminated JSON document the action emits as the `result` output, and the version contract it carries."
x-okfit-kind: wire
resource: ../../src/schema/release-output.ts
tags: [release, compat]
sources:
  - id: release-output-ts
    resource: ../../src/schema/release-output.ts
  - id: projections-ts
    resource: ../../src/schema/projections.ts
  - id: schema-6-0
    resource: ../../schemas/6.0/output.json
generated:
  by: okfit/claude-code
  at: 2026-12-20T04:27:27Z
x-okfit-integrity:
  generated:
    body: 5ddc8dd7eb081a67
---

# The `result` output document

`ReleaseOutput` is a `Schema.Union` of three phase structs, discriminated by
a `phase` literal, and it is the single source of truth for the wire
contract: the committed, version-labelled JSON Schema document at
`schemas/<version>/output.json` is generated from
it.[^release-output-ts] A consumer decoding the `result` output against that
committed document is decoding against the same shape the action itself
encodes with — there is no second, hand-maintained copy of the contract to
drift from the first.

## Identity: `$schema` and `$id`

Every emitted document carries a `$schema` field equal to the hosted
`SCHEMA_URL`, which points at the versioned document under
`schemas/<version>/` — currently
`https://raw.githubusercontent.com/savvy-web/silk-release-action/main/schemas/6.0/output.json`.[^release-output-ts]
That same URL is the committed document's own `$id`.[^schema-6-0] The
version is **in the URL**, deliberately: an unversioned URL would silently
re-point an old payload at whatever contract the URL happens to resolve to
next, long after that payload was written. The URL is the only version
marker: the in-band `schemaVersion: "2"` field the `5.x` labels carried was
redundant with it and is gone as of label `6.0`. The label moves only on a
breaking JSON-shape change — a removed or renamed field, or a changed type;
additive fields regenerate the current label in place while it is
unpublished. The schema label is independent of the action's version (`6.0`
iterates ahead of the action's 6.0.0). The full runbook for bumping it is
`../runbooks/bump-output-schema-version.md`, and the decision behind keeping
the schema versioned under its own path rather than one root file is
`../decisions/versioned-output-schema.md`.

## The phase union

`ReleaseOutput` discriminates on `phase` into `BranchManagementOutput`
(`phase: "branch-management"`), `ValidationOutput` (`phase: "validation"`),
`PublishOutput` (`phase: "publish"`), and `SnapshotOutput`
(`phase: "snapshot"`).[^release-output-ts] Every variant shares the same
top-level fields — `$schema`, `phase`, `success`, `outcome`, `summary`,
`dryRun`, `failure`, `totals` — plus a phase-specific payload
(`branchManagement`, `validation`, `publish`, or the snapshot fields below).

`SnapshotOutput` carries `tag` (the dist-tag the run published under) plus
three top-level lists — `published`, `skipped`, `failed` — rather than a
nested payload key, because the snapshot unit is the **publication** (one
package published to one registry), not the workspace: nothing is tagged or
released at the workspace level for a workspace-level object to describe.
Each `published` entry carries the exact prerelease version to pin
(`1.4.0-next-20260927051500`) — the tag moves with every run, so pinning
the tag instead of the version is a bug waiting to happen. `outcome` draws
from its own vocabulary: `published` (at least one version landed, none
failed), `rehearsed` (a dry run — the `skipped` entries with reason
`dry-run` are what would have published), `skipped` (versions were computed
but every package was skipped — never published on that registry, or no
registry target — a SUCCESS), `nothing-to-snapshot` (no pending
changesets — a SUCCESS), `partial` (some versions published and at least
one failed — the published ones ARE on the registry, so pin them exactly),
`failed` (publications were attempted and none landed), and `blocked` (the
run stopped before publishing; see `failure`). See
`../decisions/snapshot-phase.md`.

`success` and `outcome` are orthogonal by design, and this is the whole
point of the v2 shape: `success` is the one boolean a consumer should gate
on — true when the phase completed with nothing failed, including a run that
had nothing to do — and `outcome` is the taxonomy of *what specifically
happened*, drawn from a per-phase enum. A filter written against `success`
keeps working when a new `outcome` member is added later; a filter against
the old four-flag set (`status`/`noop`/`succeeded`/`hasFailures`) could not
make that promise, because those four had already drifted from their own
documentation by the time v2 replaced them. `summary` is one sentence
derived from the structured fields beside it and never authored
independently, so it cannot say something the data does not. `failure` is
null unless the phase failed, and names both the stage it stopped at and the
reason; it is never duplicated onto individual workspace or package entries,
which report only that they were blocked.

## The workspace is the unit, not the package

Both `publish.workspaces` and `validation.workspaces` are maps keyed by
workspace name, each carrying a parallel `order` array so a consumer
recovers the sequence a JSON object's keys cannot guarantee.[^release-output-ts]
Every workspace entry carries `kind`: `github-only` (resolved no publish
target — a version bump, a git tag, and a GitHub release; the steady state
for a private tracking package, not a degraded case) or
`github-with-packages` (resolved at least one publish target). `kind` is
classified once, from `../../src/utils/release-kind.js`, and both phases
report it in the same vocabulary so one word means one thing across the
whole run — see `../glossary/github-only.md`.

Beneath a workspace, `packages` is an array with **one entry per (package,
registry) pair**, not one entry per package — a workspace publishing the
same version to three registries produces three entries, and they may not
all share a name.[^release-output-ts] Validation's `ValidationPackage` and
publish's `PublishedPackage` describe the same unit deliberately: validation
dry-runs exactly what publish uploads, so one entry in
`validation.workspaces[name].packages` corresponds to one entry in
`publish.workspaces[name].packages`, and both carry a `registry` field typed
as the shared `PublishRegistry` struct (`name`, `type`, `url`) so a consumer
never has to reconcile two different registry shapes across the two
phases.[^release-output-ts]

## `releaseNotes` is absent from the emitted payload

The validation phase's internal `ValidationWorkspace` type carries an
optional `releaseNotes` field, and the schema declares it, but it is
populated only in-memory for the Release Notes Preview check and stripped
before the `result` output is serialized — the full CHANGELOG content is
rendered in the dedicated check row instead of being duplicated into the
JSON payload or the check-run summary's embedded JSON block, where it would
dominate the size and risk the check-summary byte cap.[^release-output-ts] A
consumer reading `result` for the extracted release notes will not find them
there by design; they are rendered, not carried.

## Publish-phase package and workspace fields (#402, #301)

`PublishWorkspace.path` is a **publish-phase-only** field: the repo-relative
directory of the workspace (`packages/foo`, or `.` for a single-package
repository). `ValidationWorkspace` carries no equivalent field — its plan
has no directory to report — so a consumer must not expect `path` on a
validation-phase workspace entry.[^release-output-ts]

`PublishTag.sha` is populated from the tag-creation call itself — `headSha`
on a fresh create or an idempotent recovery, the existing tag's sha on a
diverged recovery — and is an empty string on a dry-run, when the tag could
be neither created nor resolved, when no package was associated with the tag
(so it was never processed), or when `runReleases` failed outright before any
tag was processed; it is never `null`, so a consumer reading `.tag.sha` always
gets a string.[^release-output-ts]

`PublishedPackage.url` and `PublishedPackage.tarballUrl` are two different
things that a `null` for npm used to conflate into one field. `url` is the
human-facing package page — `npmjs.com/package/<name>/v/<version>` for npm,
`jsr.io/<name>@<version>` for JSR, the repository's GitHub Packages page for
`github-packages`, and `null` for a custom registry, since an npm-protocol
registry has no standard web page for a version and a guessed link may not
exist; the endpoint itself is `registry.url`. `tarballUrl` is the registry's own download URL for
the tarball, read back by the post-publish confirmation probe (below); it is
`null` whenever that probe did not confirm the version before the run
finished, or when the registry is not probed at all
(JSR).[^release-output-ts]

## Post-publish registry confirmation (#301)

A `200` from the publish call is not the same as the version being
installable: npm's publish-time malware scan can hold a newly published
version back from the registry for minutes, occasionally much longer. The
`confirm-availability` step (Phase 3, after `runReleases` and before
`emitPublishing`) polls the exact `name@version` of every successful
target on an npm-protocol registry — the public npm registry, GitHub
Packages and custom registries — until it resolves or its ceiling elapses;
a hold **never** changes `success` or `outcome` on the package or the
workspace — the package *is* published, only not yet
resolvable.[^release-output-ts] See
[npm-publish-hold](../gotchas/npm-publish-hold.md).

npm gets the full `registry-confirm-timeout` ceiling, because the wait there
is for a scan hold to elapse. GitHub Packages and custom registries have no
known hold, so for them confirmation proves the version is installable at
all; they get a 20-second ceiling, capped by `registry-confirm-timeout`, and
a `held` there means the version was not installable when checked. Each
registry is read with the credential its publish used: `npm-token`,
`github-token`, or that registry's `custom-registries` token. Only the
public npm registry is ever read anonymously.

Per package, `available: boolean` is true only when
`availability.status === "confirmed"`, and `availability` carries the status
(`confirmed` | `held` | `skipped`), `waitedMs`, and a `reason` that is null
unless the status is `skipped`: `disabled` (a ceiling of `0`), `dry-run`,
`not-probed` (JSR, which has no npm-protocol read), `no-read-credential` (a
GitHub Packages or custom target with no credential to read it with — never
probed anonymously), `read-denied` (the registry answered the read 401 or
403, which is not a hold and says nothing about whether the version landed),
`not-published` (the package failed or was blocked, so there is nothing to
confirm), or `not-reached` (it published, but the phase stopped before the
probe ran).[^release-output-ts] A dry-run reports `dry-run` even when the
ceiling is also `0`. `skipped` therefore means "no verdict", not strictly
"no read": a `read-denied` entry carries the `waitedMs` its refused read
took.

At the top level, `PublishTotals` gains `packagesConfirmed` and
`packagesHeld`, counted across every probed registry, not only npm; when `packagesHeld > 0`, the phase's `summary` appends
`· N registry target(s) held by the registry` (the prose says "workspace" for the released unit and "registry target" for one upload; the `packages*` JSON keys are unchanged). A consumer wiring a follow-on
dispatch (for example the shared release workflow's `packages-released`
trigger) should gate on `totals.packagesHeld === 0`, not on
`success`.[^release-output-ts]

## Per-target and per-workspace explanation

Each `PublishedPackage` also says how it was published:[^release-output-ts]

- `target` — the `publishConfig.targets` declaration it came from: `id` (the
  key, null for a package published through the `access`/`private`
  fallbacks) and `releases` (`all` | `stable` | `prerelease`). Null when the
  workspace's targets could not be resolved, so no declaration was matched.
- `distTag` — the dist-tag the upload used (`latest`, `beta`, …). Null unless
  the outcome is `published`; a `recovered` package uploaded nothing.
- `auth` — `{ method, credential, fallback, observed }`, non-null whenever the action
  invoked `npm publish` for the target, including a refused upload, and null
  when it never did. `method` describes what the **action** set up, not what
  npm did: `token` when the Actions OIDC environment was stripped (always for
  GitHub Packages) or never present, `trusted-publishing` when it was passed
  through, `workload-oidc` when a pnpr `_pnprWorkload` registry was published
  with a `pnpr_workload_<jwt>` credential the action minted from the job's
  OIDC token (`credential` is then `custom-registries`, and there is never a
  fallback). `observed` is what npm did, read from its own log on positive
  evidence: `oidc-exchange`, `configured-credential`, or `unknown` when npm
  printed no marker, and null when no upload landed. It is also null for a
  signed publish: a `_pnprWorkload` target that declares provenance is
  uploaded by a pinned pnpm, which reports no auth path, so `method` is still
  `workload-oidc` and `observed` carries nothing (see [Sign uploads to a pnpr
  workload registry through a pinned pnpm](../decisions/provenance-publish-client.md)). A `trusted-publishing` upload with
  `configured-credential` used the npmrc token.
  `credential` names the input that supplied the npmrc token
  (`github-token`, `npm-token`, `custom-registries`, or `registry-env` for the
  `<HOST>_TOKEN` environment fallback). `fallback` is set when the first
  attempt failed and the action retried once with token auth and provenance
  off; `from` is how that first attempt was set up. The method enum may
  grow further, so treat an unknown value as opaque.
- `attestations.provenanceUrl` is the **action's** SLSA provenance, a GitHub
  artifact attestation shared by every registry its build published to. The
  provenance the upload itself signed is the separate
  `attestations.npmProvenanceUrl`: the Sigstore entry npm prints for the
  public npm registry with provenance on, or the URL pnpm prints for a
  `_pnprWorkload` registry that declares provenance. The field keeps its name.
  It is null for every other registry and when nothing
  was uploaded, and also when the client printed no URL, so a null does not
  mean the upload is unsigned.
  `attestations.githubAttestationUrl` is always null — both GitHub
  attestations already have their own fields — and stays only so existing
  readers do not break.

Each `PublishWorkspace` adds:

- `skipped` — declared targets that deliberately received nothing at this
  version, each `{ name, registry, target, reason }` with `reason:
  "filtered-by-releases"`, the literal the snapshot phase's `skipped` list
  uses. A filtered target is never a `packages` entry, so without this list a
  partly filtered workspace read the same as one that never declared the
  target.
- `releaseType` (`stable` | `prerelease`) and `distTag`, the channel dist-tag
  the version resolves to.
- `baseVersion` — the version the base commit recorded, already read during
  detection, so it costs no extra I/O; null when unreadable — and
  `bumpType` (`major` | `minor` | `patch` | `graduation` | `prerelease` |
  `unknown`). `graduation` is a prerelease leaving pre mode for its own stable
  version (`3.0.5-beta.0` → `3.0.5`); `prerelease` is a step inside pre mode
  on the same core; entering pre mode reads as the core bump (`3.0.4` →
  `3.0.5-beta.0` is `patch`). `unknown` means a version would not parse or did
  not advance. Validation's `bumpType` uses the same derivation plus `new`;
  publish has no `new`, because publish detection only sees manifests that
  already existed.
- `release.prerelease` — the flag GitHub has on record for the release.

## Every numeric field is an integer

All numeric fields across the union — component counts, byte sizes, file
counts, tag SHAs excluded — are declared as integers, never bare
`Schema.Number`, and none is negative: counts, sizes and durations are
`Schema.Natural` (`minimum: 0`), the release PR `number` is at least 1, and
a release `id` is `0` only in dry-run. No output field has an upper
cap.[^release-output-ts] `Schema.Number` is a lossless JSON codec
that round-trips `Infinity`/`NaN` as string sentinels, so it lowers to a JSON
Schema `anyOf` including those literal strings instead of a plain
`{"type":"integer"}` — a shape a consumer's JSON Schema validator would
reject or mis-type against. The convention this generalizes to is
`../conventions/schema-numeric-fields.md`.

[^release-output-ts]: `../../src/schema/release-output.ts`
[^schema-6-0]: `../../schemas/6.0/output.json`

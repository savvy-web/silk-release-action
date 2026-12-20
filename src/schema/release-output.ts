/**
 * The release action's structured JSON output contract.
 *
 * @remarks
 * `ReleaseOutput` is a `Schema.Union` of four phase structs, discriminated by
 * the `phase` literal. It is the single source of truth: the committed,
 * **version-labelled** document at `schemas/<version>/output.json`
 * (`schemas/6.0/output.json` today) is generated from it,
 * and `main.ts` emits a Schema-encoded instance as the `result` action output.
 * There is no unversioned `output.schema.json`; the label
 * is what keeps an emitted payload's `$schema` resolving to the shape it was
 * written against.
 *
 * Field order matters — `setJson` serialises in declaration order, so `$schema`
 * is declared first in every phase struct.
 */

import { Schema } from "effect";
import { OutputSchemaIdentity } from "./silk-release-config.js";

/**
 * Hosted JSON Schema URL; the emitted `result` carries this as `$schema`.
 *
 * @remarks
 * **Versioned, and it has to stay that way.** Every payload the action emits
 * carries this URL, so it must keep resolving to the shape that payload was
 * written against long after the schema has moved on. An unversioned URL would
 * silently re-point old payloads at a newer contract.
 *
 * The `$id` of `OutputSchemaIdentity`'s current document — the same value
 * `lib/scripts/schemastore.config.ts` writes as the document's `$id`, so the
 * two cannot disagree. When SchemaStore hosts the document, this becomes its
 * `schemastore.org` URL and the raw GitHub path stays as the fallback origin.
 */
export const SCHEMA_URL: string = OutputSchemaIdentity.$id;

// --- shared top-level field annotations ----------------------------------

/**
 * Reusable annotated `$schema` field — the URL of the hosted JSON Schema
 * the `result` output conforms to.
 *
 * `SCHEMA_URL` is a `string` (a `HostedSchema` getter, not a literal), so the
 * decoded `$schema` is typed `string`; the union discriminates on `phase`, and
 * runtime decoding still rejects any other URL.
 */
const annotatedSchemaUrlField = Schema.Literal(SCHEMA_URL).annotate({
	title: "JSON Schema URL",
	description:
		"URL of the hosted JSON Schema this output conforms to. Editors and json-schema-aware consumers use this for hover docs and validation.",
});

/**
 * The boolean gate every phase carries.
 *
 * @remarks
 * Deliberately paired with a per-phase `outcome` enum rather than standing
 * alone. `success` answers "did this work?"; `outcome` answers "what
 * specifically happened?". Keeping them separate means a consumer filtering on
 * `success` keeps working when a new outcome member is added — which is what
 * the old four-field flag set (`status`, `noop`, `succeeded`, `hasFailures`)
 * could not offer, because answering either question meant recombining
 * several booleans whose definitions had already drifted from their docs.
 */
const annotatedSuccessField = Schema.Boolean.annotate({
	title: "Succeeded",
	description:
		"The one boolean a consumer should gate on. True when the phase completed with nothing failed — including a run that had nothing to do, which is a success because nothing failed. Read `outcome` for what specifically happened.",
});

/** The derived one-line account every phase carries. */
const annotatedSummaryField = Schema.String.annotate({
	title: "Summary",
	description:
		"One human-readable sentence describing the run. Derived from the structured fields beside it and never authored independently, so the prose cannot drift from the data.",
});

const annotatedDryRunField = Schema.Boolean.annotate({
	title: "Dry run",
	description:
		"True when the action ran with `dry-run: true`. Phase 3 publishes nothing in dry-run mode; Phases 1 and 2 still observe and report, but mutations (branch updates, PR creation/updating) are suppressed.",
});

// --- branch-management phase ---------------------------------------------

const BranchManagementPayload = Schema.Struct({
	releaseBranch: Schema.Struct({
		name: Schema.String.annotate({
			title: "Release branch name",
			description: "The git branch name the release PR targets and changeset versioning lands on.",
			examples: ["changeset-release/main"],
		}),
		existed: Schema.Boolean.annotate({
			title: "Branch existed",
			description: "True when the release branch already existed before this run; false when it was just created.",
		}),
		created: Schema.Boolean.annotate({
			title: "Branch created",
			description: "True when this run created the release branch.",
		}),
		updated: Schema.Boolean.annotate({
			title: "Branch updated",
			description: "True when this run pushed new commits to the release branch (changeset version bumps, etc.).",
		}),
		hasConflicts: Schema.Boolean.annotate({
			title: "Has conflicts",
			description:
				"True when the release branch could not be cleanly fast-forwarded over the target branch and a merge conflict was detected. When true, the release branch needs manual conflict resolution before subsequent runs can complete; the action will keep failing on this branch until the conflict is resolved.",
		}),
	}).annotate({
		identifier: "BranchManagementReleaseBranch",
		title: "Release branch state",
		description:
			"The state of the release branch after Phase 1 — whether it existed, was created/updated, and any conflicts.",
	}),
	releasePr: Schema.NullOr(
		Schema.Struct({
			number: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)).annotate({
				title: "Release PR number",
				description: "The GitHub PR number for the release PR.",
			}),
			url: Schema.String.annotate({
				title: "Release PR URL",
				description: "The HTML URL of the release PR on GitHub.",
				examples: ["https://github.com/owner/repo/pull/123"],
			}),
			action: Schema.Literals(["created", "updated"]).annotate({
				title: "Release PR action",
				description: "Whether this run created the release PR or updated an existing one.",
			}),
		}).annotate({
			identifier: "BranchManagementReleasePr",
			title: "Release PR state",
			description:
				"The release PR's number, URL, and the action this run took on it. Null when no PR was created (no changesets to release).",
		}),
	),
	changesets: Schema.Struct({
		count: Schema.Natural.annotate({
			title: "Changeset count",
			description:
				"The number of changeset **files** observed in the `.changeset/` directory. Not the length of `packages`: one file may name several packages, and two files may name the same one, so the two numbers diverge in both directions.",
		}),
		packages: Schema.Array(
			Schema.Struct({
				name: Schema.String.annotate({
					title: "Package name",
					description: "The npm package name this release covers.",
				}),
				bumpType: Schema.Literals(["major", "minor", "patch"]).annotate({
					identifier: "ChangesetsBumpType",
					title: "Changeset bump type",
					description:
						"The bump the release plan applies to this package: `major`, `minor`, or `patch`. The validation phase emits an extended set under `ValidationBumpType` that adds `new` and `unknown`.",
				}),
				changesetCount: Schema.Natural.annotate({
					title: "Changesets naming this package",
					description:
						"How many changeset files name this package. **Zero means the package releases only because a dependency did** — it still gets a version bump and a CHANGELOG entry, but no changeset asked for it, so it is invisible to a count of changeset files. Renders as the `—` in a release table's changeset column.",
				}),
				oldVersion: Schema.String.annotate({
					title: "Current version",
					description:
						"The package's version before this release, as recorded in its `package.json` on the target branch.",
				}),
				newVersion: Schema.String.annotate({
					title: "Next version",
					description:
						"The version this release will publish, after applying `bumpType`. Known in Phase 1 because it comes from the release plan rather than from the changeset files.",
				}),
			}).annotate({
				identifier: "BranchManagementChangesetPackage",
				title: "Changeset package",
				description: "One package the release plan covers, with its bump and whether a changeset asked for it.",
			}),
		).annotate({
			title: "Changeset packages",
			description:
				'Every package this release will version, from the release plan — including packages bumped only because a dependency moved, which `changesetCount: 0` identifies. Empty array when there is nothing to release; the phase reports `outcome: "nothing-to-release"` in that case, which is a success — nothing failed.',
		}),
	}).annotate({
		identifier: "BranchManagementChangesets",
		title: "Changesets observed",
		description:
			"What this run will release — the number of changeset files, and every package the release plan versions with its bump and whether a changeset named it explicitly.",
	}),
}).annotate({
	identifier: "BranchManagementPayload",
	title: "Branch Management payload",
	description:
		"Phase 1 outcome — the release-branch ensure/create result, the release PR (created or updated, null when no changesets), and the changesets observed in `.changeset/` with their derived per-package bumps.",
});

export const BranchManagementOutput = Schema.Struct({
	$schema: annotatedSchemaUrlField,
	phase: Schema.Literal("branch-management").annotate({
		title: "Phase discriminator",
		description: "`branch-management` identifies this as a Phase 1 output.",
	}),
	success: annotatedSuccessField,
	outcome: Schema.Literals([
		"nothing-to-release",
		"branch-created",
		"branch-updated",
		"branch-unchanged",
		"conflicted",
	]).annotate({
		identifier: "BranchManagementOutcome",
		title: "Phase outcome",
		description:
			"`nothing-to-release` — no changesets were found, so no branch or PR work was needed. A SUCCESS: nothing failed. `branch-created` — the release branch and its PR were created. `branch-updated` — an existing release branch and PR were brought up to date. `branch-unchanged` — the release branch already matched the plan and needed no push. `conflicted` — the release branch could not be updated because the merge conflicted; the only failing outcome for this phase.",
	}),
	summary: annotatedSummaryField,
	dryRun: annotatedDryRunField,
	failure: Schema.NullOr(
		Schema.Struct({
			stage: Schema.Literals(["plan", "branch", "pull-request"]).annotate({
				identifier: "BranchManagementFailureStage",
				title: "Failure stage",
				description:
					"WHEN the phase failed. `plan` — the release plan could not be read; `branch` — the release branch could not be created or updated (a merge conflict is the usual cause); `pull-request` — the release PR could not be opened or updated.",
			}),
			reason: Schema.String.annotate({
				title: "Failure reason",
				description: "WHAT went wrong, as a single-line summary.",
			}),
		}).annotate({ identifier: "BranchManagementFailure", title: "Failure" }),
	).annotate({
		title: "Failure",
		description: "Why and where the phase failed. Null when `success` is true.",
	}),
	totals: Schema.Struct({
		changesetFiles: Schema.Natural.annotate({
			title: "Changeset files",
			description:
				"Changeset files observed in `.changeset/`. NOT the workspace count — one file may name several workspaces, and two files may name the same one, so the two diverge in both directions.",
		}),
		workspaces: Schema.Natural.annotate({
			title: "Workspaces",
			description:
				"Workspaces the release plan versions. Includes those pulled in only because a dependency moved, which name no changeset of their own.",
		}),
	}).annotate({
		identifier: "BranchManagementTotals",
		title: "Totals",
		description: "Aggregate counts, so a consumer does not have to reduce the changeset list.",
	}),
	branchManagement: BranchManagementPayload,
}).annotate({
	identifier: "BranchManagementOutput",
	title: "Branch Management output (Phase 1)",
	description:
		"The structured `result` output emitted when the action runs in the branch-management phase (Phase 1). Triggered by a push to the target branch; ensures/creates the release branch and the release PR.",
	examples: [
		{
			$schema: SCHEMA_URL,
			phase: "branch-management",
			success: true,
			outcome: "branch-created",
			summary: "1 changeset file · 1 workspace to version · release PR created",
			failure: null,
			totals: { changesetFiles: 1, workspaces: 1 },
			dryRun: false,
			branchManagement: {
				releaseBranch: {
					name: "changeset-release/main",
					existed: true,
					created: false,
					updated: true,
					hasConflicts: false,
				},
				releasePr: {
					number: 42,
					url: "https://github.com/savvy-web/example-repo/pull/42",
					action: "updated",
				},
				changesets: {
					count: 1,
					packages: [
						{
							name: "@savvy-web/example",
							bumpType: "minor",
							changesetCount: 1,
							oldVersion: "1.4.0",
							newVersion: "1.5.0",
						},
						{
							name: "@savvy-web/example-consumer",
							bumpType: "patch",
							changesetCount: 0,
							oldVersion: "2.0.3",
							newVersion: "2.0.4",
						},
					],
				},
			},
		},
	],
});
export type BranchManagementOutput = Schema.Schema.Type<typeof BranchManagementOutput>;

// --- validation phase ----------------------------------------------------

/** The build-validation step's per-row checks table outcome. */
const ValidationCheck = Schema.Struct({
	name: Schema.String.annotate({
		title: "Check name",
		description:
			"Row label for the Validation Checks table. Canonical five-row set today: 'Build Validation', 'Link Issues', 'Publish Validation', 'Release Notes Preview', 'SBOM Preview'.",
		examples: ["Build Validation", "Link Issues", "Publish Validation", "Release Notes Preview", "SBOM Preview"],
	}),
	status: Schema.Literals(["pass", "warning", "error"]).annotate({
		title: "Check status",
		description:
			"`pass` — the check passed; `warning` — the check raised a non-blocking warning; `error` — the check failed and blocks the release.",
	}),
	outcome: Schema.String.annotate({
		title: "Outcome message",
		description: "Short human-readable summary of the check's outcome (e.g. counts, registry names, error class).",
	}),
	url: Schema.NullOr(
		Schema.String.annotate({
			title: "Check URL",
			description:
				"URL pointing to detail for this check (a check-run URL or external report). Null when no URL applies.",
		}),
	),
}).annotate({
	identifier: "ValidationCheck",
	title: "Validation check row",
	description:
		"One row of the five-row Validation Checks table shown in the release PR comment and the unified check-run summary.",
});

/** A non-pass outcome — the package / build directory it concerns. */
const ValidationFindingScope = Schema.Struct({
	package: Schema.NullOr(
		Schema.String.annotate({
			title: "Package name",
			description:
				"The npm package name the finding concerns. When non-null, equals the `name` of an entry in `publish.packages[]`. When null, the finding is global to the validation run rather than tied to a specific package.",
		}),
	),
	directory: Schema.NullOr(
		Schema.String.annotate({
			title: "Build directory",
			description:
				"The build output directory the finding concerns, package-relative. When non-null, equals the `directory` of an entry in the owning package's `builds[]`. When null, the finding concerns the package as a whole rather than a specific build.",
			examples: ["dist/npm", "dist/jsr"],
		}),
	),
}).annotate({
	identifier: "ValidationFindingScope",
	title: "Validation finding scope",
	description:
		"What a non-pass finding concerns: which package and which of its build directories. `package` is null for global findings; `directory` is null for findings not tied to a specific build directory.",
});

/** Every non-pass validation outcome, projected for the comment / consumers. */
const ValidationFinding = Schema.Struct({
	severity: Schema.Literals(["error", "warning"]).annotate({
		title: "Finding severity",
		description:
			"`error` — fails the validation phase; the release PR is blocked from merging until resolved. `warning` — advisory only and does not block the release; the comment surfaces it for the author to read.",
	}),
	check: Schema.String.annotate({
		title: "Owning check",
		description:
			"The validation check that produced this finding (e.g. `Build Validation`, `Publish Validation`). Equal to the `name` of an entry in `checks[]`. Consumers can group findings under their owning check by joining on this value.",
	}),
	scope: Schema.NullOr(ValidationFindingScope),
	message: Schema.String.annotate({
		title: "Finding message",
		description: "Human-readable description of the finding, suitable for direct display in the release PR comment.",
	}),
}).annotate({
	identifier: "ValidationFinding",
	title: "Validation finding",
	description:
		"Every non-pass validation outcome — `error` fails the check and blocks the release; `warning` is advisory. Findings are projected for the release PR comment and for downstream consumers of the `result` output.",
});

/** The SBOM preview for one build directory. */
/**
 * How a registry is classified.
 *
 * @remarks
 * Shared by BOTH the validation and publish phases, deliberately. Validation
 * dry-runs exactly what publish will upload, so the two describe the same
 * publications and must not describe them differently — one definition is what
 * makes that structural rather than a convention someone has to maintain.
 */
const PublishRegistry = Schema.Struct({
	name: Schema.String.annotate({
		title: "Registry display name",
		description: "Human-readable registry name, e.g. `npm`, `GitHub Packages`, or the host of a custom registry.",
		examples: ["npm", "GitHub Packages", "JSR"],
	}),
	type: Schema.Literals(["npm", "github-packages", "jsr", "custom"]).annotate({
		title: "Registry type",
		description:
			"`npm` — the public npm registry; `github-packages` — GitHub Packages; `jsr` — the JSR registry; `custom` — any other registry configured through the `custom-registries` input. A custom registry usually speaks the npm protocol, but is reported as `custom` rather than `npm` so it is never mistaken for the public registry.",
	}),
	url: Schema.String.annotate({
		title: "Registry URL",
		description: "The registry endpoint this package was published to.",
		examples: ["https://registry.npmjs.org/", "https://npm.pkg.github.com/"],
	}),
}).annotate({
	identifier: "PublishRegistry",
	title: "Registry",
	description: "The registry a package was published to, classified and named.",
});

const ValidationBuildSbom = Schema.Struct({
	componentCount: Schema.Natural.annotate({
		title: "Component count",
		description:
			"Number of components (direct + transitive dependencies) in the BOM. 0 is legitimate for a dependency-free package.",
	}),
	ntiaCompliant: Schema.Boolean.annotate({
		title: "NTIA compliant",
		description:
			"True when the BOM satisfies every NTIA minimum-elements field. False when at least one field is missing — see `missingNtiaFields`.",
	}),
	missingNtiaFields: Schema.Array(Schema.String).annotate({
		title: "Missing NTIA fields",
		description: "Names of the NTIA minimum-elements fields the BOM is missing. Empty when `ntiaCompliant` is true.",
		examples: [["Supplier Name", "Author"], ["Timestamp"]],
	}),
}).annotate({
	identifier: "ValidationBuildSbom",
	title: "SBOM preview",
	description:
		"Per-build SBOM preview: component count, NTIA minimum-elements compliance, and the list of missing NTIA fields when not compliant.",
});

/** A single registry target under a build — its per-registry publish readiness. */
/**
 * One package a workspace would publish, to one registry.
 *
 * @remarks
 * **The same unit the publish phase reports**, deliberately: validation
 * dry-runs exactly what publish uploads, so one entry here corresponds to one
 * entry in `publish.workspaces[name].packages`. A workspace publishing the
 * same version to three registries produces three entries in both phases, and
 * they may not all share a name.
 *
 * The build metadata (`directory`, sizes, `sbom`) rides on the package rather
 * than on a `builds` array above it. Several packages sharing one output
 * directory share those values — the tarball is packed once and reused — so
 * grouping by `directory` for display is a rendering concern, not a reason to
 * shape the wire data around it. The previous `builds[].targets[]` nesting had
 * to be flattened by every consumer before it could be compared with what
 * publish reported.
 */
const ValidationPackage = Schema.Struct({
	name: Schema.String.annotate({
		title: "Published package name",
		description:
			"The package name as it would be published. NOT necessarily the workspace's own name — a workspace may publish under a different name per target.",
	}),
	version: Schema.String.annotate({
		title: "Version",
		description: "The version this publication would carry.",
	}),
	registry: PublishRegistry,
	success: Schema.Boolean.annotate({
		title: "Succeeded",
		description:
			"The boolean gate, true only for `outcome: ready`. Named to match the publish phase's package entry, so one filter works across both.",
	}),
	outcome: Schema.Literals(["ready", "skipped", "failed"]).annotate({
		identifier: "ValidationPackageOutcome",
		title: "Outcome",
		description:
			"`ready` — the dry-run publish probe succeeded; `skipped` — the target was intentionally not probed (unconfigured, or filtered out); `failed` — the probe failed and this publication would not land; see `error`. The VALUES differ from the publish phase's (`published`/`recovered`/`failed`/`blocked`) because a probe and an upload have different outcomes — but the field pair is the same, so `success` gates both.",
	}),
	error: Schema.NullOr(
		Schema.String.annotate({
			title: "Error message",
			description: "Why the dry-run failed. Non-null only when `outcome` is `failed`.",
		}),
	),
	access: Schema.Literals(["public", "restricted"]).annotate({
		title: "Access level",
		description:
			"`public` — would publish publicly; `restricted` — would publish privately (scoped, restricted access).",
	}),
	provenance: Schema.Boolean.annotate({
		title: "Provenance",
		description: "True when this target supports and would emit npm OIDC sigstore provenance attestations.",
	}),
	directory: Schema.String.annotate({
		title: "Build directory",
		description:
			"Package-relative path to the output directory this publication packs from. Packages sharing a directory share one tarball, packed once.",
		examples: ["dist/npm", "dist/jsr"],
	}),
	packedBytes: Schema.NullOr(
		Schema.Natural.annotate({
			title: "Packed size (bytes)",
			description: "Size of the packed tarball. Null when the dry-run did not report it.",
		}),
	),
	unpackedBytes: Schema.NullOr(
		Schema.Natural.annotate({
			title: "Unpacked size (bytes)",
			description: "Size of the unpacked contents. Null when the dry-run did not report it.",
		}),
	),
	fileCount: Schema.NullOr(
		Schema.Natural.annotate({
			title: "File count",
			description: "Files in the packed tarball. Null when the dry-run did not report it.",
		}),
	),
	sbom: Schema.NullOr(ValidationBuildSbom).annotate({
		title: "SBOM preview",
		description: "The SBOM that would be generated for this build. Null when generation failed or none applies.",
	}),
}).annotate({
	identifier: "ValidationPackage",
	title: "Package to publish",
	description:
		"One package a workspace would publish to one registry, mirroring the publish phase's per-package entry so the two phases describe the same publications the same way.",
});

/**
 * The CHANGELOG.md section extracted for the new version.
 *
 * @remarks
 * Discriminated by `status`. The validation phase reads each released
 * package's `CHANGELOG.md` (already populated by `changeset version`) and
 * locates the section for the new version. The shape mirrors the
 * `ReleaseNotesExtraction` type in `utils/extract-release-notes.ts` so the
 * pure extractor and the schema-encoded output share one wire format.
 */
const ValidationReleaseNotes = Schema.Union([
	Schema.Struct({
		status: Schema.Literal("found").annotate({
			title: "Found",
			description: "The CHANGELOG.md was found and the section for the new version was successfully extracted.",
		}),
		content: Schema.String.annotate({
			title: "Release notes content",
			description: "The extracted Markdown content of the CHANGELOG.md section for the new version.",
		}),
	}).annotate({
		identifier: "ReleaseNotesFound",
		title: "Release notes found",
		description: "The CHANGELOG.md exists and the section for the new version was located and extracted.",
	}),
	Schema.Struct({
		status: Schema.Literal("no-changelog").annotate({
			title: "No CHANGELOG.md",
			description: "The package has no CHANGELOG.md file — no release notes can be extracted.",
		}),
	}).annotate({
		identifier: "ReleaseNotesNoChangelog",
		title: "Release notes — no CHANGELOG.md",
		description:
			"The package has no CHANGELOG.md file. This is non-fatal; the GitHub release is created with the version-bump summary instead.",
	}),
	Schema.Struct({
		status: Schema.Literal("version-not-found").annotate({
			title: "Version not found",
			description: "The CHANGELOG.md exists but no section for the new version was found.",
		}),
		reason: Schema.String.annotate({
			title: "Reason",
			description:
				"Human-readable explanation of why the version section was not located (e.g. parser couldn't find a matching heading).",
		}),
	}).annotate({
		identifier: "ReleaseNotesVersionNotFound",
		title: "Release notes — version not found",
		description: "The CHANGELOG.md exists but no section for the new version was found.",
	}),
	Schema.Struct({
		status: Schema.Literal("error").annotate({
			title: "Error",
			description: "An error occurred while attempting to read or parse the CHANGELOG.md.",
		}),
		message: Schema.String.annotate({
			title: "Error message",
			description: "The error message from the failed read/parse operation.",
		}),
	}).annotate({
		identifier: "ReleaseNotesError",
		title: "Release notes — error",
		description:
			"An error occurred while attempting to read or parse the CHANGELOG.md. Non-fatal — the release still proceeds; the GitHub Release body falls back to an auto-generated bump summary.",
	}),
]).annotate({
	identifier: "ValidationReleaseNotes",
	title: "Release notes extraction",
	description:
		"Discriminated outcome of reading the package's CHANGELOG.md (already populated by `changeset version`) and locating the section for the new version: `found`, `no-changelog`, `version-not-found`, or `error`.",
});

/** One workspace being released, and the builds it produces. */
const ValidationWorkspace = Schema.Struct({
	version: Schema.String.annotate({
		title: "New version",
		description: "The new semver version this release would publish.",
		examples: ["1.2.3", "0.4.0-beta.1"],
	}),
	baseVersion: Schema.NullOr(
		Schema.String.annotate({
			title: "Base version",
			description: "The previously published version this release is bumped from. Null when this is the first publish.",
		}),
	),
	bumpType: Schema.Literals(["major", "minor", "patch", "graduation", "prerelease", "new", "unknown"]).annotate({
		identifier: "ValidationBumpType",
		title: "Bump type",
		description:
			"The validation phase's package bump type, derived by diffing the release-branch version against the target-branch version. A superset of `ChangesetsBumpType` (Phase 1 declared bumps): `major`/`minor`/`patch` when the `major.minor.patch` core advanced (entering pre mode, `3.0.4` → `3.0.5-beta.0`, is a `patch`); `graduation` for a prerelease leaving pre mode for its own stable version (`3.0.5-beta.0` → `3.0.5`); `prerelease` for a step inside pre mode on the same core (`-beta.0` → `-beta.1`); `new` when no prior published version exists on the target branch; `unknown` when a version does not parse or the version did not advance.",
	}),
	changesetCount: Schema.NullOr(
		Schema.Natural.annotate({
			title: "Changeset count",
			description: "Number of changesets contributing to this package's bump. Null when unknown.",
		}),
	),
	success: Schema.Boolean.annotate({
		title: "Succeeded",
		description:
			"True when every publication this workspace would make passed its dry-run probe. True by construction for a `github-only` workspace, which makes none. Named to match the publish phase's workspace entry.",
	}),
	outcome: Schema.Literals(["validated", "nothing-to-validate", "skipped", "partial", "failed"]).annotate({
		identifier: "ValidationWorkspaceOutcome",
		title: "Workspace outcome",
		description:
			"`validated` — every publication passed its dry-run probe. `nothing-to-validate` — a `github-only` workspace, or one whose every registry target excludes this version through its `releases` channel: it publishes nowhere, so there is nothing to probe, and this is the complete, correct outcome rather than an absence of one. `skipped` — every publication was intentionally not probed. `partial` — some passed and at least one failed. `failed` — probes ran and none passed. Mirrors the publish phase's workspace `outcome` field; the VALUES differ because a dry-run probe and an upload have different results.",
	}),
	summary: Schema.String.annotate({
		title: "Summary",
		description:
			"One human-readable sentence describing this workspace's validation. Derived from the fields beside it and never authored independently, so it cannot drift from them — the same contract the publish phase's workspace `summary` carries.",
		examples: ["No registry target — nothing to validate; releases on GitHub only."],
	}),
	kind: Schema.Literals(["github-only", "github-with-packages"]).annotate({
		identifier: "ValidationWorkspaceKind",
		title: "Workspace kind",
		description:
			"The same vocabulary the publish phase reports, so one word means one thing across the whole run. `github-only` — the workspace resolved no publish target; its release is a version bump, a git tag and a GitHub release. This is the steady state for a private tracking package, not a degraded `github-with-packages`. `github-with-packages` — it resolved at least one publish target (including one the `releases` filter drops for this version). Replaces the old `versionOnly` boolean, which named the same fact in a vocabulary the publish phase did not share.",
	}),
	packages: Schema.Array(ValidationPackage).annotate({
		title: "Packages to publish",
		description:
			"One entry per (package, registry) publication this workspace would make — the same unit and shape the publish phase reports, so the two can be compared directly. **Always an empty array for a `github-only` workspace**, and never null. Replaces the `builds[].targets[]` nesting, which every consumer had to flatten before it could line up with what publish reported.",
	}),
	// Optional in the machine-readable output: the full CHANGELOG content is rendered in the
	// dedicated Release Notes Preview check, not duplicated into the `result` payload / the
	// embedded JSON block (where it otherwise dominates the size and can exceed the
	// check-summary byte limit). Populated in-memory for the preview check, stripped before
	// serialization.
	releaseNotes: Schema.optional(ValidationReleaseNotes),
}).annotate({
	identifier: "ValidationWorkspace",
	title: "Released workspace",
	description:
		"A workspace being released this run, with its bump type, kind, builds, per-target readiness, and the extracted release notes. Keyed by workspace name in `validation.workspaces`, so the name is the key rather than a field.",
});

const ValidationPayload = Schema.Struct({
	// The action's build-validation step (renamed from `builds` to free that
	// name for the per-package build directories below).
	buildValidation: Schema.Struct({
		passed: Schema.Boolean.annotate({
			title: "Build validation passed",
			description: "True when every released package built successfully.",
		}),
		packageCount: Schema.Natural.annotate({
			title: "Package count",
			description: "Number of packages built and validated.",
		}),
	}).annotate({
		identifier: "ValidationBuildValidation",
		title: "Build validation summary",
		description: "Summary of the build-validation step: whether every package built, and how many were built.",
	}),
	checks: Schema.Array(ValidationCheck).annotate({
		title: "Validation checks",
		description:
			"The five-row Validation Checks table — one entry per validation step run this phase. Canonical names: 'Build Validation', 'Link Issues', 'Publish Validation', 'Release Notes Preview', 'SBOM Preview'.",
	}),
	// `findings` split in two. The severity was already on every entry, but a
	// consumer wanting only the blocking ones had to filter, and the two
	// severities mean genuinely different things: an error fails the run, a
	// warning does not (unless `strict-warnings`). Two arrays make that
	// discriminable without a predicate, in jq and by eye.
	errors: Schema.Array(ValidationFinding).annotate({
		title: "Error findings",
		description:
			"Findings of `error` severity — any of these makes `success` false. Empty array when the run was clean; never null. Preserves the order the checks ran in.",
	}),
	warnings: Schema.Array(ValidationFinding).annotate({
		title: "Warning findings",
		description:
			"Findings of `warning` severity. These do NOT make `success` false unless the run set `strict-warnings`. Empty array when the run was clean; never null.",
	}),
	order: Schema.Array(Schema.String).annotate({
		title: "Workspace order",
		description:
			"Workspace names in the order they were validated. A JSON object has no guaranteed key order, so this preserves the sequence `workspaces` alone would lose — the same reason the publish phase carries `publish.order`.",
	}),
	workspaces: Schema.Record(Schema.String, ValidationWorkspace).annotate({
		title: "Workspaces",
		description:
			"Every workspace with a version difference against the target branch, keyed by workspace name — so a consumer looks one up directly rather than scanning an array. Empty object only when nothing had a version difference; a wave of only `github-only` workspaces still populates this, each with empty `builds`.",
	}),
	checkRun: Schema.NullOr(
		Schema.Struct({
			url: Schema.String.annotate({
				title: "Check-run URL",
				description: "The HTML URL of the unified Release Validation Summary check-run.",
				examples: ["https://github.com/owner/repo/runs/123456789"],
			}),
			conclusion: Schema.Literals([
				"success",
				"failure",
				"neutral",
				"cancelled",
				"skipped",
				"timed_out",
				"action_required",
			]).annotate({
				title: "Check-run conclusion",
				description:
					"The GitHub check-run conclusion enum: `success`, `failure`, `neutral`, `cancelled`, `skipped`, `timed_out`, or `action_required`.",
			}),
		}).annotate({
			identifier: "ValidationCheckRun",
			title: "Validation check-run",
			description:
				"The unified Release Validation Summary check-run produced by the validation phase. Null when no check-run was created.",
		}),
	),
}).annotate({
	identifier: "ValidationPayload",
	title: "Validation payload",
	description:
		"Phase 2 outcome — the build-validation result, the Validation Checks table, every non-pass finding, the build-centric publish preview (per-package, per-build, per-target readiness), and the unified Release Validation Summary check-run URL.",
});

export const ValidationOutput = Schema.Struct({
	$schema: annotatedSchemaUrlField,
	phase: Schema.Literal("validation").annotate({
		title: "Phase discriminator",
		description: "`validation` identifies this as a Phase 2 output.",
	}),
	success: annotatedSuccessField,
	outcome: Schema.Literals(["validated", "nothing-to-release", "build-failed", "checks-failed"]).annotate({
		identifier: "ValidationOutcome",
		title: "Phase outcome",
		description:
			"`validated` — every build passed and no check raised an error finding. `nothing-to-release` — no workspace had a version difference against the target branch, so there was nothing to validate; a SUCCESS, because nothing failed. It usually means the release already merged, or Phase 1 did not commit the expected bumps, and a warning-severity finding is emitted alongside it. `build-failed` — a build failed, so the publish dry-runs never ran and their check rows report the cascade rather than a result of their own. `checks-failed` — builds passed but at least one check produced an error finding.",
	}),
	summary: annotatedSummaryField,
	dryRun: annotatedDryRunField,
	failure: Schema.NullOr(
		Schema.Struct({
			stage: Schema.Literals(["build", "publish-validation", "sbom", "release-notes"]).annotate({
				identifier: "ValidationFailureStage",
				title: "Failure stage",
				description:
					"WHEN validation failed. `build` — a workspace build failed, which cascades to every downstream check; `publish-validation` — a publish dry-run failed or could not be completed; `sbom` — SBOM generation or its NTIA check failed; `release-notes` — the release-notes preview could not be produced.",
			}),
			reason: Schema.String.annotate({
				title: "Failure reason",
				description: "WHAT went wrong, as a single-line summary.",
			}),
		}).annotate({ identifier: "ValidationFailure", title: "Failure" }),
	).annotate({
		title: "Failure",
		description: "Why and where validation failed. Null when `success` is true.",
	}),
	totals: Schema.Struct({
		workspaces: Schema.Natural.annotate({
			title: "Workspaces",
			description: "Workspaces with a version difference against the target branch.",
		}),
		githubOnly: Schema.Natural.annotate({
			title: "GitHub-only workspaces",
			description:
				"Workspaces that resolved no publish target — versioned, tagged and released, publishing to no registry. Zero builds is their steady state, not a failure.",
		}),
		githubWithPackages: Schema.Natural.annotate({
			title: "Registry-publishing workspaces",
			description: "Workspaces that resolved at least one publish target.",
		}),
		checksPassed: Schema.Natural.annotate({
			title: "Checks passed",
			description: "Validation checks whose status is `pass`.",
		}),
		checksWarning: Schema.Natural.annotate({
			title: "Checks with warnings",
			description:
				"Validation checks whose status is `warning` — neither passed nor failed. Carried so the three counts sum to the number of checks; folding warnings into either bucket loses them.",
		}),
		checksFailed: Schema.Natural.annotate({
			title: "Checks failed",
			description: "Validation checks whose status is `error`.",
		}),
		errorFindings: Schema.Natural.annotate({
			title: "Error findings",
			description: "Findings of `error` severity. Any of these makes `success` false.",
		}),
		warningFindings: Schema.Natural.annotate({
			title: "Warning findings",
			description:
				"Findings of `warning` severity. These do NOT make `success` false unless the run set `strict-warnings`.",
		}),
	}).annotate({
		identifier: "ValidationTotals",
		title: "Totals",
		description: "Aggregate counts, so a consumer does not have to reduce the package, check and finding arrays.",
	}),
	validation: ValidationPayload,
}).annotate({
	identifier: "ValidationOutput",
	title: "Validation output (Phase 2)",
	description:
		"The structured `result` output emitted when the action runs in the validation phase (Phase 2). Triggered by a push to the release branch; runs build validation, publish dry-runs, release-notes extraction, and emits the unified Release Validation Summary check-run.",
	examples: [
		{
			$schema: SCHEMA_URL,
			phase: "validation",
			success: true,
			outcome: "validated",
			summary: "1 workspace validated · builds passed · 0 error findings",
			failure: null,
			totals: {
				workspaces: 1,
				githubOnly: 0,
				githubWithPackages: 1,
				checksPassed: 5,
				checksWarning: 0,
				checksFailed: 0,
				errorFindings: 0,
				warningFindings: 0,
			},
			dryRun: false,
			validation: {
				buildValidation: { passed: true, packageCount: 1 },
				checks: [
					{ name: "Build Validation", status: "pass", outcome: "1/1 package(s) built", url: null },
					{
						name: "Link Issues",
						status: "pass",
						outcome: "Linked 2 issue(s)",
						url: "https://github.com/savvy-web/example-repo/runs/123",
					},
					{
						name: "Publish Validation",
						status: "pass",
						outcome: "2/2 target(s) ready",
						url: "https://github.com/savvy-web/example-repo/runs/123",
					},
					{
						name: "Release Notes Preview",
						status: "pass",
						outcome: "Found release notes for 1 package(s)",
						url: "https://github.com/savvy-web/example-repo/runs/123",
					},
					{
						name: "SBOM Preview",
						status: "pass",
						outcome: "1/1 SBOM(s) NTIA-compliant",
						url: "https://github.com/savvy-web/example-repo/runs/123",
					},
				],
				errors: [],
				warnings: [],
				order: ["@savvy-web/example"],
				workspaces: {
					"@savvy-web/example": {
						version: "1.2.0",
						baseVersion: "1.1.0",
						bumpType: "minor",
						changesetCount: 1,
						success: true,
						outcome: "validated",
						summary: "2 registry target(s) ready to publish.",
						kind: "github-with-packages",
						packages: [
							{
								name: "@savvy-web/example",
								version: "1.2.0",
								registry: { name: "npm", type: "npm", url: "https://registry.npmjs.org/" },
								success: true,
								outcome: "ready",
								error: null,
								access: "public",
								provenance: true,
								directory: "dist/npm",
								packedBytes: 716,
								unpackedBytes: 2300,
								fileCount: 5,
								sbom: { componentCount: 3, ntiaCompliant: true, missingNtiaFields: [] },
							},
							{
								name: "@savvy-web/example",
								version: "1.2.0",
								registry: { name: "GitHub Packages", type: "github-packages", url: "https://npm.pkg.github.com/" },
								success: true,
								outcome: "ready",
								error: null,
								access: "public",
								provenance: false,
								// Same directory as the entry above: one tarball, packed once,
								// published to two registries.
								directory: "dist/npm",
								packedBytes: 716,
								unpackedBytes: 2300,
								fileCount: 5,
								sbom: { componentCount: 3, ntiaCompliant: true, missingNtiaFields: [] },
							},
						],
						releaseNotes: {
							status: "found",
							content: "### Minor Changes\n\n- Added the springLaunch API.",
						},
					},
				},
				checkRun: {
					url: "https://github.com/savvy-web/example-repo/runs/124",
					conclusion: "success",
				},
			},
		},
	],
});
export type ValidationOutput = Schema.Schema.Type<typeof ValidationOutput>;

// --- publishing phase ----------------------------------------------------

/**
 * Per-target digest pair recorded when the orchestrator made a recovery
 * decision against the target's registry. Carries the local pack digest
 * and the digest the registry already has so consumers can render
 * "recovered after partial publish" without re-deriving the state.
 */

// --- Phase 3 (publish) — schema v2 ------------------------------------------
//
// The unit this phase acts on is a WORKSPACE, not a package. A workspace is
// the thing a changeset names, the thing that gets a version, a git tag and a
// GitHub release. Some workspaces additionally publish one or more *packages*
// to one or more registries; some publish none at all. Modelling packages as
// the top level could not express either end of that: a private tracking
// workspace has no package, and one workspace can publish the same version
// under several names to several registries.
//
// Two orthogonal fields describe every outcome, at every level:
//   `success` — the boolean gate. Did this work?
//   `outcome` — the taxonomy. WHAT happened, specifically?
// A recovered publish and a fresh upload are both `success: true` and are
// told apart by `outcome`. Keeping them separate means a consumer filtering
// on `success` keeps working when a new `outcome` member is added.

const PublishRecoveryDigests = Schema.Struct({
	localDigest: Schema.String.annotate({
		title: "Local digest",
		description:
			"Integrity digest of the locally-packed tarball, in npm's `dist.integrity` format (`sha512-<base64>`) — what this run would have uploaded.",
	}),
	remoteDigest: Schema.String.annotate({
		title: "Remote digest",
		description:
			"Integrity digest the registry already had on file for this version, in npm's `dist.integrity` format. Equal to `localDigest` on a `recovered` outcome; different on a digest-mismatch `failed` outcome.",
	}),
}).annotate({
	identifier: "PublishRecoveryDigests",
	title: "Recovery digest pair",
	description:
		"The digest comparison behind a recovery decision. Present when the orchestrator probed the registry — on `recovered` and on a digest-mismatch `failed`; null when the publish went straight to upload.",
});

/** Which `publishConfig.targets` declaration a publication came from. */
const PublishTargetRef = Schema.Struct({
	id: Schema.NullOr(Schema.String).annotate({
		title: "Target key",
		description:
			"The `publishConfig.targets` key this publication was declared under (e.g. `npm`, `github`). Null for a package that publishes through the `access`/`private` fallbacks, which declare no keyed targets.",
		examples: ["npm", "github"],
	}),
	releases: Schema.Literals(["all", "stable", "prerelease"]).annotate({
		identifier: "PublishTargetReleases",
		title: "Release channel",
		description:
			"The target's declared `releases` channel: `all` takes every version (the default when undeclared), `stable` only versions without a prerelease suffix, `prerelease` only versions with one.",
	}),
}).annotate({
	identifier: "PublishTargetRef",
	title: "Target declaration",
	description: "The `publishConfig.targets` entry a publication was resolved from: its key and its release channel.",
});

const PublishAuthMethod = Schema.Literals(["token", "trusted-publishing", "workload-oidc"]).annotate({
	identifier: "PublishAuthMethod",
	title: "Auth method",
	description:
		"How the action set npm up to authenticate — what the action DID; `observed` is what npm reports. `token` — the Actions OIDC environment was stripped (always, for GitHub Packages and custom registries — trusted publishing exists only on registry.npmjs.org) or the runner never exposed it (no `id-token: write`), so npm could authenticate only with the npmrc token, if any. `trusted-publishing` — the OIDC environment was passed through, so npm was free to attempt its trusted-publishing exchange. npm does not say which path it took, so a `trusted-publishing` upload with a non-null `credential` may have authenticated with that token instead. `workload-oidc` — a pnpr workload registry (a `_pnprWorkload` line in `custom-registries`): the action minted a `pnpr_workload_<jwt>` credential from the job's GitHub Actions OIDC token (`id-token: write`), wrote it as the npmrc's only token for that registry and stripped the OIDC environment, so that minted credential authenticated the upload; `credential` is `custom-registries`, and there is never a fallback. More methods may be added; treat an unknown value as opaque.",
});

const PublishAuth = Schema.Struct({
	method: PublishAuthMethod,
	credential: Schema.NullOr(
		Schema.Literals(["github-token", "npm-token", "custom-registries", "registry-env"]).annotate({
			identifier: "PublishAuthCredential",
			title: "Credential source",
			description:
				"Which input supplied the registry token the action wrote to the npmrc: `github-token` (GitHub Packages), `npm-token` (the public npm registry), `custom-registries` (an `_authToken` line, or the credential minted for a `_pnprWorkload` line when `method` is `workload-oidc`), or `registry-env` (the `<HOST>_TOKEN` environment fallback for a custom registry). Null when no token was written.",
		}),
	).annotate({
		title: "Credential source",
		description:
			"Where the npmrc token came from. Null when none was written — a tokenless trusted-publishing attempt.",
	}),
	fallback: Schema.NullOr(
		Schema.Struct({
			from: PublishAuthMethod,
			reason: Schema.String.annotate({
				title: "Why the first attempt failed",
				description: "npm's failure for the first attempt, as reported. Prose, not a contract.",
			}),
		}).annotate({
			identifier: "PublishAuthFallback",
			title: "Token fallback",
			description:
				"The first attempt failed and the action retried once with token auth and provenance off. `from` is how the first attempt was set up — `trusted-publishing` in the designed case (a package with no trusted publisher configured yet).",
		}),
	).annotate({
		title: "Token fallback",
		description: "Set when the token retry ran; null when the first attempt's result stands.",
	}),
	observed: Schema.NullOr(
		Schema.Literals(["oidc-exchange", "configured-credential", "unknown"]).annotate({
			identifier: "PublishAuthObserved",
			title: "Observed auth path",
			description:
				"What npm's own log says authenticated the upload: `oidc-exchange` (the trusted-publishing exchange succeeded), `configured-credential` (the npmrc credential), or `unknown` (npm printed no marker). Read on positive evidence only.",
		}),
	).annotate({
		title: "Observed auth path",
		description:
			"What npm reports it used. Null when no upload landed, and for an upload signed through pnpm, which reports no path.",
	}),
}).annotate({
	identifier: "PublishAuth",
	title: "Publish authentication",
	description: "How the upload to this registry was authenticated, as far as the action can know.",
});

/** One package, published (or not) to one registry. */
const PublishedPackage = Schema.Struct({
	name: Schema.String.annotate({
		title: "Published package name",
		description:
			"The package name as published. This is the name on the tarball, which is NOT necessarily the workspace's own name — a workspace may publish under a different name per target.",
	}),
	version: Schema.String.annotate({
		title: "Published version",
		description: "The semver version published to this registry.",
	}),
	success: Schema.Boolean.annotate({
		title: "Succeeded",
		description:
			"True when this version is on this registry as a result of this run — whether newly uploaded (`published`) or confirmed already present at an identical digest (`recovered`). False for `failed` and `blocked`.",
	}),
	outcome: Schema.Literals(["published", "recovered", "failed", "blocked"]).annotate({
		identifier: "PublishedPackageOutcome",
		title: "Package outcome",
		description:
			"`published` — new bytes were uploaded to this registry; `recovered` — the version was already present with an identical tarball digest, so nothing was re-uploaded and the run treated it as done; `failed` — the upload was attempted and did not land (see `error`); `blocked` — the upload was never attempted because the phase aborted first (see the phase-level `failure`). Under `dryRun: true` nothing is uploaded: `published` is the upload this run would have made.",
	}),
	registry: PublishRegistry,
	target: Schema.NullOr(PublishTargetRef).annotate({
		title: "Target declaration",
		description:
			"The `publishConfig.targets` key and release channel this publication was declared with. Null when the workspace's targets could not be resolved (a `dist/prod/targets.json` binding miss or an unknown `releases` value), so no declaration was matched.",
	}),
	distTag: Schema.NullOr(Schema.String).annotate({
		title: "Dist-tag",
		description:
			"The dist-tag this upload was published under — the target's channel tag (`latest` for a stable version, the first prerelease identifier such as `beta` otherwise). Null when nothing was uploaded (`recovered`, `failed`, `blocked`).",
		examples: ["latest", "beta"],
	}),
	auth: Schema.NullOr(PublishAuth).annotate({
		title: "Authentication",
		description:
			"How the action authenticated `npm publish` for this registry. Present whenever an upload was attempted — on a `published` package and on a `failed` one whose upload was refused. Null when no upload was attempted: `recovered`, `blocked`, or a failure before the upload (pack, probe, missing token, digest mismatch).",
	}),
	url: Schema.NullOr(
		Schema.String.annotate({
			title: "Package URL",
			description:
				"Web page for this package version — npmjs.com, jsr.io or the repository's GitHub Packages page. Null for a custom registry: an npm-protocol registry has no standard web page for a version, and guessing one would publish a link that may not exist. The registry endpoint is `registry.url`; the tarball, when confirmed, is `tarballUrl`.",
		}),
	),
	tarballUrl: Schema.NullOr(
		Schema.String.annotate({
			title: "Tarball URL",
			description:
				"The registry's own download URL for this version's tarball, read back from the registry after publishing. Null when the version was not confirmed on the registry before the run finished (see `availability`), or when the registry is not probed.",
			examples: ["https://registry.npmjs.org/@savvy-web/foo/-/foo-1.2.0.tgz"],
		}),
	),
	available: Schema.Boolean.annotate({
		title: "Available",
		description:
			"True when this exact version was confirmed resolvable on its registry before the run finished. Orthogonal to `success`: a package can be `success: true` (the upload landed) and `available: false` (the registry has not started serving it yet, or the probe was skipped). Read `availability.status` for which.",
	}),
	availability: Schema.Struct({
		status: Schema.Literals(["confirmed", "held", "skipped"]).annotate({
			identifier: "PackageAvailabilityStatus",
			title: "Availability status",
			description:
				"`confirmed` — the exact `name@version` resolved on the registry within the ceiling. `held` — the publish succeeded but the version was not resolvable when the ceiling elapsed. On npm the ceiling is `registry-confirm-timeout`, and npm holds new versions during publish-time malware scanning, usually for under three minutes and occasionally much longer. GitHub Packages and custom registries have no such hold, so they get a short ceiling (20s, capped by `registry-confirm-timeout`), and there `held` means the version was not installable when checked. A held package IS published; downstream installs may need to retry. `skipped` — no verdict: either the target was not probed, or the registry refused the read; `reason` says which.",
		}),
		waitedMs: Schema.Natural.annotate({
			title: "Wait (ms)",
			description:
				"Milliseconds spent probing this version. 0 when it was not probed; a `read-denied` skip carries the time the refused read took.",
		}),
		reason: Schema.NullOr(
			Schema.Literals([
				"disabled",
				"dry-run",
				"not-probed",
				"no-read-credential",
				"read-denied",
				"not-published",
				"not-reached",
			]).annotate({
				identifier: "PackageAvailabilitySkipReason",
				title: "Skip reason",
				description:
					"`disabled` — `registry-confirm-timeout` is 0. `dry-run` — the run uploaded nothing to confirm. `not-probed` — the registry has no npm-protocol read to probe (JSR). `no-read-credential` — a GitHub Packages or custom-registry target the action holds no read credential for (`github-token`, or that registry's `custom-registries` entry); it is never read anonymously, because an anonymous read there is refused rather than answered. `read-denied` — the registry answered the confirmation read 401 or 403: the credential cannot read the package, which says nothing about whether it landed. `not-published` — this package did not publish, so there is nothing to confirm. `not-reached` — it published, but the phase stopped before the confirmation step ran.",
			}),
		).annotate({
			title: "Skip reason",
			description: "Why the probe was skipped. Null unless `status` is `skipped`.",
		}),
	}).annotate({
		identifier: "PackageAvailability",
		title: "Registry availability",
		description:
			"Whether — and how long it took until — the registry actually served this version after the publish call returned.",
	}),
	error: Schema.NullOr(
		Schema.String.annotate({
			title: "Error message",
			description: "Why the publish failed. Non-null only when `outcome` is `failed`.",
		}),
	),
	recovery: Schema.NullOr(PublishRecoveryDigests).annotate({
		title: "Recovery digests",
		description: "The digest pair behind a `recovered` outcome or a digest-mismatch `failed`. Null otherwise.",
	}),
	tarballDigest: Schema.NullOr(
		Schema.String.annotate({
			title: "Tarball digest",
			description: "Integrity hash of the published tarball as `sha512-<base64>`. Null when nothing was uploaded.",
			examples: ["sha512-Vb1g8tXp4l8a9bC..."],
		}),
	),
	attestations: Schema.Struct({
		provenanceUrl: Schema.NullOr(Schema.String).annotate({
			title: "Provenance attestation URL",
			description:
				"The action's own SLSA provenance over this tarball, stored as a GitHub artifact attestation (`gh attestation verify`). Written once per build directory and shared by every registry that build published to, so it appears on GitHub Packages and custom-registry entries too. Null when no target in the build requested provenance, or the attestation could not be written. Distinct from `npmProvenanceUrl`.",
		}),
		npmProvenanceUrl: Schema.NullOr(Schema.String).annotate({
			title: "npm provenance URL",
			description:
				"The provenance signed by the publish itself: the Sigstore transparency-log entry npm prints for the public npm registry, or pnpm for a pnpr workload registry. Null for every other registry, for a provenance-off publish (including the token fallback, which disables it), when nothing was uploaded, and when the client printed no URL, which does not mean the upload is unsigned.",
		}),
		sbomUrl: Schema.NullOr(Schema.String).annotate({
			title: "SBOM attestation URL",
			description:
				"The CycloneDX SBOM attestation over this tarball, stored as a GitHub artifact attestation. Null when none was emitted.",
		}),
		githubAttestationUrl: Schema.NullOr(Schema.String).annotate({
			title: "GitHub attestation URL (unused)",
			description:
				"Always null. Both GitHub artifact attestations this action writes have their own fields — `provenanceUrl` and `sbomUrl` — so this field never had a distinct value to carry. Kept so existing readers do not break; do not read it.",
		}),
		provenanceRecovered: Schema.NullOr(Schema.Boolean).annotate({
			title: "Provenance attestation recovered",
			description:
				"True when a provenance attestation already existed for this tarball's sha256 and was reused. False when one was written this run. Null when no attestation step ran.",
		}),
		sbomRecovered: Schema.NullOr(Schema.Boolean).annotate({
			title: "SBOM attestation recovered",
			description:
				"True when an SBOM attestation already existed for this tarball's sha256 and was reused. False when one was written this run. Null when no SBOM attestation ran.",
		}),
	}).annotate({
		identifier: "PublishedPackageAttestations",
		title: "Attestations",
		description: "Supply-chain anchors over this published tarball.",
	}),
}).annotate({
	identifier: "PublishedPackage",
	title: "Published package",
	description:
		"One package published to one registry. A workspace publishing the same version to three registries produces three entries here, and they may not all share a name.",
});

const PublishReleaseAsset = Schema.Struct({
	name: Schema.String.annotate({ title: "Asset name", description: "File name of the release asset." }),
	url: Schema.String.annotate({ title: "Download URL", description: "Browser download URL for the asset." }),
	size: Schema.Natural.annotate({ title: "Size", description: "Asset size in bytes." }),
}).annotate({
	identifier: "PublishReleaseAsset",
	title: "Release asset",
	description: "A file attached to the GitHub release — a tarball, an SBOM, or an API report.",
});

const PublishTag = Schema.Struct({
	name: Schema.String.annotate({
		title: "Tag name",
		description: "The git tag created for this workspace.",
		examples: ["@effected/claude-code-plugin@0.14.0", "1.2.0"],
	}),
	sha: Schema.String.annotate({
		title: "Tag SHA",
		description:
			"Commit SHA the tag points at, taken from the tag-creation call itself. Empty string on a dry-run; when the tag could be neither created nor resolved; when no package was associated with the tag, so it was never processed; or when the releases step failed outright before any tag was processed. Never null, so a consumer reading `.tag.sha` always gets a string.",
	}),
}).annotate({
	identifier: "PublishTag",
	title: "Git tag",
	description: "The git tag cut for a workspace's release.",
});

const PublishRelease = Schema.Struct({
	id: Schema.Natural.annotate({
		title: "Release ID",
		description: "GitHub's numeric release id. 0 in dry-run, where no release is created.",
	}),
	url: Schema.String.annotate({ title: "Release URL", description: "Web URL of the GitHub release." }),
	prerelease: Schema.Boolean.annotate({
		title: "Prerelease",
		description:
			"Whether GitHub marks the release a prerelease. The action creates a release for a version with a prerelease suffix as one; a release recovered from an earlier run reports the flag GitHub has on record.",
	}),
	assets: Schema.Array(PublishReleaseAsset).annotate({
		title: "Release assets",
		description: "Files attached to the release. Empty array when none were uploaded — never null.",
	}),
}).annotate({
	identifier: "PublishRelease",
	title: "GitHub release",
	description:
		"The GitHub release created for a workspace. The git tag is a SIBLING of this object, not a child: tags and releases are created by separate operations, so a tag can exist while release creation failed. Nesting the tag here would lose it in exactly that case.",
});

/** A declared registry target that deliberately received nothing at this version. */
const PublishSkippedTarget = Schema.Struct({
	name: Schema.String.annotate({
		title: "Package name",
		description: "The package name this target would have published under — the name on the tarball.",
	}),
	registry: PublishRegistry,
	target: PublishTargetRef,
	reason: Schema.Literals(["filtered-by-releases"]).annotate({
		identifier: "PublishSkippedTargetReason",
		title: "Skip reason",
		description:
			"`filtered-by-releases` — the target's `releases` channel excludes this version (a `stable` target at a prerelease, or a `prerelease` target at a stable version), so nothing was packed or uploaded for it. Not a failure. The same literal the snapshot phase's `skipped[].reason` uses.",
	}),
}).annotate({
	identifier: "PublishSkippedTarget",
	title: "Skipped target",
	description: "A declared registry target this workspace deliberately did not publish to at this version.",
});

/** One workspace's release. */
const PublishWorkspace = Schema.Struct({
	version: Schema.String.annotate({
		title: "Released version",
		description: "The version this workspace was bumped to and released at.",
	}),
	baseVersion: Schema.NullOr(Schema.String).annotate({
		title: "Base version",
		description:
			"The version the release's base commit recorded — the merged release PR's base, or HEAD's first parent. Null when it could not be read.",
	}),
	bumpType: Schema.Literals(["major", "minor", "patch", "graduation", "prerelease", "unknown"]).annotate({
		identifier: "PublishWorkspaceBumpType",
		title: "Bump type",
		description:
			"The semver bump from `baseVersion` to `version`: `major`/`minor`/`patch` when the `major.minor.patch` core advanced (entering pre mode, `3.0.4` → `3.0.5-beta.0`, is a `patch`); `graduation` for a prerelease leaving pre mode for its own stable version (`3.0.5-beta.0` → `3.0.5`); `prerelease` for a step inside pre mode on the same core (`-beta.0` → `-beta.1`); `unknown` when the base version is null, a version does not parse, or the version did not advance. Unlike validation's `bumpType` there is no `new`: the publish phase only detects workspaces whose existing manifest changed.",
	}),
	releaseType: Schema.Literals(["stable", "prerelease"]).annotate({
		identifier: "PublishWorkspaceReleaseType",
		title: "Release type",
		description:
			"`prerelease` when `version` carries a SemVer prerelease suffix (`1.2.0-beta.0`); `stable` otherwise. Decides which `releases` channels receive the version.",
	}),
	distTag: Schema.String.annotate({
		title: "Release channel dist-tag",
		description:
			"The dist-tag this version resolves to: `latest` for a stable version, the first prerelease identifier otherwise (`beta` for `2.0.0-beta.3`), or `next` when that identifier cannot be a dist-tag. Each `packages[].distTag` is what an upload actually used.",
		examples: ["latest", "beta", "next"],
	}),
	path: Schema.String.annotate({
		title: "Workspace path",
		description: "Repo-relative directory of the workspace, e.g. `packages/foo`. `.` for a single-package repository.",
		examples: ["packages/foo"],
	}),
	kind: Schema.Literals(["github-only", "github-with-packages"]).annotate({
		identifier: "PublishWorkspaceKind",
		title: "Workspace kind",
		description:
			"What this workspace is *designed* to do, resolved before any publishing is attempted so it stays meaningful on an aborted run. `github-only` — it publishes to no registry; its release is a version bump, a git tag and a GitHub release. This is the steady state for a private tracking workspace and is NOT a degraded `github-with-packages`. `github-with-packages` — it resolved at least one publish target and is expected to put packages on a registry.",
	}),
	success: Schema.Boolean.annotate({
		title: "Succeeded",
		description:
			"True when this workspace's release completed as intended — every package that should have landed did (whether uploaded or recovered), and the tag and GitHub release were created. False for `partial`, `failed` and `blocked`.",
	}),
	outcome: Schema.Literals(["released", "published", "recovered", "partial", "failed", "blocked"]).annotate({
		identifier: "PublishWorkspaceOutcome",
		title: "Workspace outcome",
		description:
			"`released` — the workspace was tagged and released and nothing was uploaded because nothing was meant to be: it is `github-only`, or it declares registry targets and every one excludes this version through its `releases` channel (`filtered-by-releases`). `published` — every package landed on its registry. `recovered` — every package was already present at an identical digest, so nothing was re-uploaded. `partial` — some packages landed and at least one failed. `failed` — the workspace was attempted and nothing landed. `blocked` — the workspace was never attempted because the phase aborted first; see the phase-level `failure`.",
	}),
	summary: Schema.String.annotate({
		title: "Summary",
		description:
			"One human-readable sentence describing this workspace's release. Derived from the structured fields on this object and never authored independently, so it cannot drift from them.",
		examples: ["Tagged and released on GitHub; no registry target."],
	}),
	packages: Schema.Array(PublishedPackage).annotate({
		title: "Published packages",
		description:
			"One entry per (package, registry) publication. Always an empty array — never null — for a `github-only` workspace, and for any workspace whose publishing never ran. A target the release filter excluded is not a publication; it is listed under `skipped`.",
	}),
	skipped: Schema.Array(PublishSkippedTarget).annotate({
		title: "Skipped targets",
		description:
			"Declared registry targets that deliberately received nothing at this version, with why. Empty — never null — when every declared target took the version, or none was declared.",
	}),
	tag: Schema.NullOr(PublishTag).annotate({
		title: "Git tag",
		description:
			"The git tag cut for this workspace. Null when no tag was created — the phase aborted before tagging, or tag creation itself failed. Deliberately a sibling of `release` rather than nested inside it: tagging and release creation are separate steps, and a tag can land while the release does not.",
	}),
	release: Schema.NullOr(PublishRelease).annotate({
		title: "GitHub release",
		description:
			"The GitHub release created for this workspace. Null when none was created — either the phase aborted before releases ran (`outcome: blocked`) or release creation itself failed. Null therefore means *not present*, distinct from an empty `packages` array which means *none were meant to exist*.",
	}),
}).annotate({
	identifier: "PublishWorkspace",
	title: "Workspace release",
	description:
		"Everything that happened to one workspace: what it is, whether it worked, the packages it put on registries, and the GitHub release it produced.",
});

const PublishFailure = Schema.Struct({
	stage: Schema.Literals(["detect", "build", "sbom", "publish", "tags", "releases", "linked-issues"]).annotate({
		identifier: "PublishFailureStage",
		title: "Failure stage",
		description:
			"WHEN the phase stopped or degraded, named by the step that failed. `detect` — released packages could not be determined; `build` — the `ci:build` gate failed, so nothing was packed; `sbom` — an SBOM could not be written (non-fatal; the release loses an asset); `publish` — at least one registry upload failed; `tags` — a git tag could not be created; `releases` — a GitHub release could not be created or updated; `linked-issues` — the post-release issue housekeeping failed. `build` and `detect` abort before any workspace is attempted, so every workspace is `blocked`.",
	}),
	reason: Schema.String.annotate({
		title: "Failure reason",
		description:
			"WHAT went wrong, as a single-line summary. For `build` this is the compiler or task diagnostic; the full transcript is in the job log, not here.",
	}),
	blockedWorkspaces: Schema.Array(Schema.String).annotate({
		title: "Blocked workspaces",
		description:
			"Names of workspaces that were never attempted because of this failure — the same set that carry `outcome: blocked`. Empty array when the failure happened after every workspace had been attempted.",
	}),
}).annotate({
	identifier: "PublishFailure",
	title: "Failure",
	description:
		"Why the phase did not complete cleanly, and where it stopped. Null on a clean run. This is the only place the abort reason appears — it is not duplicated onto individual workspaces, which report only that they were `blocked`.",
});

const PublishTotals = Schema.Struct({
	workspaces: Schema.Natural.annotate({
		title: "Workspaces",
		description: "Total workspaces released this run. Zero only when the run had nothing to release.",
	}),
	githubOnly: Schema.Natural.annotate({
		title: "GitHub-only workspaces",
		description: "Workspaces of kind `github-only` — tagged and released, publishing to no registry.",
	}),
	githubWithPackages: Schema.Natural.annotate({
		title: "Registry-publishing workspaces",
		description: "Workspaces of kind `github-with-packages` — those that resolved at least one publish target.",
	}),
	blocked: Schema.Natural.annotate({
		title: "Blocked workspaces",
		description: "Workspaces never attempted because the phase aborted. Zero on a clean run.",
	}),
	packagesResolved: Schema.Natural.annotate({
		title: "Packages resolved",
		description:
			"Package publications that were *intended* — one per (package, registry) pair resolved before publishing began. Compare with `packagesPublished` to see how much of the intent was realised.",
	}),
	packagesPublished: Schema.Natural.annotate({
		title: "Packages published",
		description: "Publications whose bytes were newly uploaded this run.",
	}),
	packagesRecovered: Schema.Natural.annotate({
		title: "Packages recovered",
		description: "Publications already present at an identical digest, so nothing was re-uploaded.",
	}),
	packagesFailed: Schema.Natural.annotate({
		title: "Packages failed",
		description: "Publications that were attempted and did not land.",
	}),
	packagesConfirmed: Schema.Natural.annotate({
		title: "Packages confirmed",
		description: "Publications confirmed resolvable on their registry before the run finished.",
	}),
	packagesHeld: Schema.Natural.annotate({
		title: "Packages held",
		description:
			"Publications that succeeded but were not yet resolvable at the ceiling. Non-zero means a downstream install may hit `No matching version` for a few minutes; gate follow-on dispatches on this, not on `success`.",
	}),
	tagsCreated: Schema.Natural.annotate({ title: "Tags created", description: "Git tags cut this run." }),
	releasesCreated: Schema.Natural.annotate({
		title: "Releases created",
		description: "GitHub releases created this run.",
	}),
}).annotate({
	identifier: "PublishTotals",
	title: "Totals",
	description:
		"Aggregate counts, so no consumer has to reduce the workspace map to answer a question about scale. Every number here is derivable from `publish.workspaces`; it is duplicated deliberately.",
});

const PublishPayload = Schema.Struct({
	order: Schema.Array(Schema.String).annotate({
		title: "Publish order",
		description:
			"Workspace names in the dependency-first order they were processed. A JSON object has no guaranteed key order, so this preserves the topological sequence that `workspaces` alone would lose.",
	}),
	workspaces: Schema.Record(Schema.String, PublishWorkspace).annotate({
		title: "Workspaces",
		description:
			"Every workspace in this release, keyed by workspace name — so a consumer looks one up directly rather than scanning an array. Populated even on an aborted run, where entries carry `outcome: blocked`.",
	}),
}).annotate({
	identifier: "PublishPayload",
	title: "Publish payload",
	description: "The per-workspace detail of the publish phase.",
});

/** The Phase 3 (publish) output. */
export const PublishOutput = Schema.Struct({
	$schema: annotatedSchemaUrlField,
	phase: Schema.Literal("publish").annotate({
		title: "Phase discriminator",
		description: "`publish` identifies this as a Phase 3 output.",
	}),
	success: Schema.Boolean.annotate({
		title: "Succeeded",
		description:
			"The one boolean a consumer should gate on. True when the phase completed with nothing failed — including a run that had nothing to release, and a run whose every workspace was `github-only`. False when anything failed or the phase aborted. Read `outcome` for what specifically happened.",
	}),
	outcome: Schema.Literals(["released", "nothing-to-release", "partial", "failed", "blocked"]).annotate({
		identifier: "PublishOutcome",
		title: "Phase outcome",
		description:
			"`released` — every workspace completed. `nothing-to-release` — no workspace had a version difference against the target branch; the only genuinely empty run, and a SUCCESS, because nothing failed. `partial` — some workspaces completed and at least one did not. `failed` — workspaces were attempted and none completed. `blocked` — the phase aborted before any workspace was attempted; see `failure` for the stage and reason.",
	}),
	summary: Schema.String.annotate({
		title: "Summary",
		description:
			"One human-readable sentence describing the whole run. Derived from `totals` and never authored independently, so it always agrees with the structured counts. A workspace is the unit that is released; a registry target is one upload to one registry. When `totals.packagesHeld` is non-zero the line ends with ` · N registry target(s) held by the registry`.",
		examples: [
			"2 workspace(s) released · 0 registry target(s) published · 2 GitHub release(s) created",
			"1 workspace(s) released · 2 registry target(s) published · 1 GitHub release(s) created · 1 registry target(s) held by the registry",
		],
	}),
	dryRun: annotatedDryRunField,
	failure: Schema.NullOr(PublishFailure).annotate({
		title: "Failure",
		description: "Why and where the phase failed. Null when `success` is true.",
	}),
	totals: PublishTotals,
	publish: PublishPayload,
}).annotate({
	identifier: "PublishOutput",
	title: "Publish output (Phase 3)",
	description:
		"The structured `result` output emitted when the action runs in the publish phase (Phase 3). Triggered by the merge of the release PR; publishes each workspace's packages to every configured registry, generates SBOM and provenance attestations, and creates git tags and GitHub releases.",
});

/** The Phase 3 (publish) output type. */
export type PublishOutput = Schema.Schema.Type<typeof PublishOutput>;

// --- snapshot phase ------------------------------------------------------
//
// An explicit-only phase: unreleased versions published under a non-latest
// dist-tag so a downstream can pin them from the registry. The unit here IS
// the package publication, not the workspace: nothing is tagged or released
// on GitHub, so there is no workspace-level artifact to report.

const SnapshotPublishedPackage = Schema.Struct({
	name: Schema.String.annotate({
		title: "Package name",
		description: "The name on the tarball: the target's published name, which is not necessarily the workspace's.",
	}),
	version: Schema.String.annotate({
		title: "Snapshot version",
		description:
			"The exact prerelease version published, e.g. `1.4.0-next-20260927051500`. Pin THIS; the dist-tag moves with every snapshot run.",
	}),
	registry: PublishRegistry,
	directory: Schema.String.annotate({
		title: "Packed directory",
		description: "Repo-relative directory the tarball was packed from (the target's built output).",
	}),
	tag: Schema.String.annotate({
		title: "Dist-tag",
		description: "The dist-tag this version was published under: always the run's snapshot tag, never `latest`.",
	}),
}).annotate({
	identifier: "SnapshotPublishedPackage",
	title: "Published snapshot",
	description: "One package version published to one registry under the snapshot dist-tag.",
});

const SnapshotSkippedPackage = Schema.Struct({
	name: Schema.String.annotate({ title: "Package name", description: "The skipped package or publication name." }),
	version: Schema.String.annotate({
		title: "Snapshot version",
		description: "The snapshot version the package was bumped to in the job's working tree.",
	}),
	reason: Schema.Literals(["never-published", "no-publish-target", "dry-run", "filtered-by-releases"]).annotate({
		identifier: "SnapshotSkipReason",
		title: "Skip reason",
		description:
			"`never-published` — the registry has never seen this package; a first publish under a non-latest tag would also claim `latest`, so it is left to the real release. `no-publish-target` — the workspace publishes to no registry (a github-only workspace). `dry-run` — the run rehearsed; this version would have been published. `filtered-by-releases` — the target's `releases` channel excludes this snapshot version, so nothing was packed or uploaded for it.",
	}),
}).annotate({
	identifier: "SnapshotSkippedPackage",
	title: "Skipped snapshot",
	description: "A versioned package that was deliberately not published, with why.",
});

const SnapshotFailedPackage = Schema.Struct({
	name: Schema.String.annotate({ title: "Package name", description: "The publication that failed." }),
	version: Schema.String.annotate({ title: "Snapshot version", description: "The version that did not land." }),
	registry: PublishRegistry,
	error: Schema.String.annotate({ title: "Error message", description: "Why this publication failed." }),
}).annotate({
	identifier: "SnapshotFailedPackage",
	title: "Failed snapshot",
	description:
		"A publication that was attempted (or refused by a guard) and did not land. Its presence makes `success` false.",
});

/** The snapshot-phase output. */
export const SnapshotOutput = Schema.Struct({
	$schema: annotatedSchemaUrlField,
	phase: Schema.Literal("snapshot").annotate({
		title: "Phase discriminator",
		description: "`snapshot` identifies this as a snapshot-publish output.",
	}),
	success: annotatedSuccessField,
	outcome: Schema.Literals([
		"published",
		"rehearsed",
		"skipped",
		"nothing-to-snapshot",
		"partial",
		"failed",
		"blocked",
	]).annotate({
		identifier: "SnapshotOutcome",
		title: "Phase outcome",
		description:
			"`published` — at least one version was published and none failed. `rehearsed` — a dry run; the `skipped` entries with reason `dry-run` are what would have been published. `skipped` — versions were computed but every package was skipped (never published, or no registry target); a SUCCESS. `nothing-to-snapshot` — no pending changesets; a SUCCESS. `partial` — some versions published and at least one failed; the published ones ARE on the registry, so pin them exactly. `failed` — publications were attempted and none landed. `blocked` — the run stopped before publishing; see `failure`.",
	}),
	summary: annotatedSummaryField,
	dryRun: annotatedDryRunField,
	failure: Schema.NullOr(
		Schema.Struct({
			stage: Schema.Literals(["refused", "version", "build", "publish"]).annotate({
				identifier: "SnapshotFailureStage",
				title: "Failure stage",
				description:
					"`refused` — a guard refused the run (no `snapshot-tag`, or a ref that is not a feature branch). `version` — the snapshot versioning failed (for example, changesets pre mode). `build` — `ci:build` failed, so nothing was packed. `publish` — at least one publication failed; others may have landed.",
			}),
			reason: Schema.String.annotate({
				title: "Failure reason",
				description: "WHAT went wrong, as a single-line summary.",
			}),
		}).annotate({ identifier: "SnapshotFailure", title: "Failure" }),
	).annotate({ title: "Failure", description: "Why and where the phase failed. Null when `success` is true." }),
	totals: Schema.Struct({
		workspaces: Schema.Natural.annotate({
			title: "Workspaces versioned",
			description: "Workspaces the snapshot bump versioned.",
		}),
		published: Schema.Natural.annotate({ title: "Published", description: "Entries in `published`." }),
		skipped: Schema.Natural.annotate({ title: "Skipped", description: "Entries in `skipped`." }),
		failed: Schema.Natural.annotate({ title: "Failed", description: "Entries in `failed`." }),
	}).annotate({
		identifier: "SnapshotTotals",
		title: "Totals",
		description: "Aggregate counts over the three lists.",
	}),
	tag: Schema.String.annotate({ title: "Snapshot tag", description: "The dist-tag this run published under." }),
	published: Schema.Array(SnapshotPublishedPackage).annotate({
		title: "Published",
		description:
			"Every version this run put on a registry, in dependency-first order. Render a pnpm `overrides:` block from `name` and `version`.",
	}),
	skipped: Schema.Array(SnapshotSkippedPackage).annotate({
		title: "Skipped",
		description: "Every versioned package this run deliberately did not publish.",
	}),
	failed: Schema.Array(SnapshotFailedPackage).annotate({
		title: "Failed",
		description: "Every publication that did not land.",
	}),
}).annotate({
	identifier: "SnapshotOutput",
	title: "Snapshot output",
	description:
		"The structured `result` output emitted when the action runs with `phase: snapshot` (explicit only, never auto-detected). Versions pending changesets as `<next>-<tag>-<datetime>` prereleases in the job's working tree (never committed), builds, and publishes every already-published package under the snapshot dist-tag. No git tag, GitHub release, release PR, SBOM or GitHub attestation.",
});

/** The snapshot-phase output type. */
export type SnapshotOutput = Schema.Schema.Type<typeof SnapshotOutput>;

// --- the union -----------------------------------------------------------

/** The phase-discriminated release output contract. */
export const ReleaseOutput = Schema.Union([
	BranchManagementOutput,
	ValidationOutput,
	PublishOutput,
	SnapshotOutput,
]).annotate({
	identifier: "ReleaseOutput",
	title: "Silk Release Action output",
	description:
		"The phase-discriminated release output contract. Use `phase` to discriminate to the right variant: `branch-management`, `validation`, `publish` or `snapshot`. Every variant carries the same shared top-level fields — `$schema`, `phase`, `success`, `outcome`, `summary`, `dryRun`, `failure`, `totals` — plus a phase-specific payload. **`success` and `outcome` are orthogonal, and that is the point.** `success` is the boolean gate a consumer should filter on; `outcome` is the taxonomy saying what specifically happened, drawn from a per-phase enum. Keeping them separate means a filter written against `success` keeps working when a new `outcome` member is added. A run that had nothing to do is a SUCCESS — nothing failed — and says so through its outcome (`nothing-to-release`) rather than through a separate flag. `summary` is one human-readable sentence derived from the structured fields beside it, never authored independently, so it cannot drift from them. `failure` is null unless the phase failed, and names both the stage it stopped at and why. This replaced the v1 contract's four overlapping signals (`status`, `noop`, `succeeded`, `hasFailures`), whose definitions had already drifted from their own documentation.",
});
export type ReleaseOutput = Schema.Schema.Type<typeof ReleaseOutput>;

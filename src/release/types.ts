/**
 * Stable type home for publish-chain result shapes consumed by the schema
 * projection layer and the Effect orchestration in `src/release/`.
 *
 * @remarks
 * These types were originally co-located with their producing modules
 * (`publish-packages.ts`, `create-github-releases.ts`,
 * `generate-publish-summary.ts`). They are gathered here so the projection
 * layer (`src/schema/projections.ts`) and future Effect-based orchestration
 * can share them without importing from implementation modules.
 */

import type { PublishAuthPath } from "@effected/npm";
import type { ReleaseChannel } from "@savvy-web/silk-engine";
import type { AlreadyPublishedReason, ResolvedTarget } from "../types/publish-config.js";
import type { ReleaseKind } from "../utils/release-kind.js";

/**
 * How the action set up npm to authenticate one upload.
 *
 * @remarks
 * Describes what the action DID, not what npm did. `"token"` — the Actions
 * OIDC environment was absent or stripped (`tokenAuth: true`), so npm could
 * only authenticate with the npmrc token, if any. `"trusted-publishing"` — the
 * OIDC environment was present and passed through, so npm was free to attempt
 * its trusted-publishing exchange. Only registry.npmjs.org targets are ever
 * offered the environment; every other registry is token-only from the first
 * attempt. {@link PublishAuth.observed} says which path npm took.
 * `"workload-oidc"` — a pnpr workload registry
 * (`_pnprWorkload` in `custom-registries`, OPS-143): the action minted a
 * `pnpr_workload_<jwt>` credential from the job's GitHub Actions OIDC token,
 * wrote it as the npmrc's only token for that registry and stripped the OIDC
 * environment, so the minted credential is the one that authenticated the
 * PUT. Its `credential` is `"custom-registries"`, the input that asked for it.
 *
 * @public
 */
export type PublishAuthMethod = "token" | "trusted-publishing" | "workload-oidc";

/**
 * Where the registry token the action wrote to the npmrc came from.
 *
 * @remarks
 * `registry-env` is the undocumented `<HOST>_TOKEN` environment fallback
 * `pickToken` keeps for custom registries.
 *
 * @public
 */
export type PublishCredentialSource = "github-token" | "npm-token" | "custom-registries" | "registry-env";

/**
 * The auth the action set up for one target's `npm publish` call(s).
 *
 * @public
 */
export interface PublishAuth {
	/** How the FINAL attempt was set up; see {@link PublishAuthMethod}. */
	readonly method: PublishAuthMethod;
	/** Where the npmrc token came from, or `null` when none was written. */
	readonly credential: PublishCredentialSource | null;
	/**
	 * Set when the first attempt failed and the action retried once with token
	 * auth and provenance off. `from` is how the first attempt was set up —
	 * `"trusted-publishing"` in the designed case (a package with no trusted
	 * publisher yet); `"token"` when the runner exposed no OIDC environment, so
	 * the retry repeated token auth without provenance.
	 */
	readonly fallback: { readonly from: PublishAuthMethod; readonly reason: string } | null;
	/**
	 * What npm reports it authenticated the landed upload with, or `null` when no
	 * upload landed. `method` is what the action offered; this is what npm did, so
	 * `"trusted-publishing"` with `"configured-credential"` means npm declined the
	 * exchange and used the npmrc token. Also `null` for a signed publish, which
	 * runs through pnpm and reports no path.
	 */
	readonly observed: PublishAuthPath | null;
}

/**
 * Which `publishConfig.targets` declaration a target came from.
 *
 * @public
 */
export interface TargetRef {
	/** The `publishConfig.targets` key, or `null` for an unkeyed (`access`/`private` fallback) target. */
	readonly id: string | null;
	/** The target's declared `releases` channel, `"all"` when undeclared. */
	readonly releases: ReleaseChannel;
}

/**
 * Result for a single target publish
 *
 * @public
 */
export interface TargetPublishResult {
	target: ResolvedTarget;
	success: boolean;
	/**
	 * Explicit per-target publish status — the canonical three-way decision
	 * recorded by the orchestrator. `success` (the boolean) is derived from
	 * this for backwards compatibility: `published` and `skipped` map to
	 * `success: true`; `failed` maps to `success: false`. New code should
	 * read `status` directly.
	 */
	status?: "published" | "skipped" | "failed" | undefined;
	/**
	 * Per-target skip reason. Lifted onto the target level so a fully-
	 * recovered run can report which targets were recovered (the package-
	 * level `PublishPackage.skipReason` only fires when every target was
	 * skipped). `never-published` and `dry-run` occur only in snapshot mode.
	 * `filtered-by-releases` marks a target whose `releases` channel excludes this
	 * version (a `releases: "stable"` target at a prerelease): nothing was packed
	 * and no registry was contacted, and it is a success, not a failure.
	 */
	skipReason?: "already-published-identical" | "never-published" | "dry-run" | "filtered-by-releases" | undefined;
	/**
	 * Pair of digests when the orchestrator made a recovery decision — both
	 * `status: "skipped"` with `skipReason: "already-published-identical"`
	 * (local matches what the registry already has) and the fatal
	 * `status: "failed"` integrity-mismatch outcome (local differs from
	 * what the registry has).
	 */
	recovery?:
		| {
				readonly localDigest: string;
				readonly remoteDigest: string;
		  }
		| undefined;
	attestationUrl?: string | undefined;
	/**
	 * The URL of the provenance signed by the publish itself — the Sigstore
	 * transparency-log entry npm prints for the npm public registry, or pnpm for
	 * a pnpr workload registry. Distinct from {@link attestationUrl} (the
	 * action's own SLSA provenance attestation): GitHub Packages targets carry
	 * only the latter. Absent for every other registry, for provenance-disabled
	 * publishes, and when the client printed no URL, which does not mean the
	 * upload is unsigned.
	 */
	npmProvenanceUrl?: string | undefined;
	error?: string | undefined;
	/** Full stdout from publish command */
	stdout?: string | undefined;
	/** Full stderr from publish command */
	stderr?: string | undefined;
	/** Exit code from publish command */
	exitCode?: number | undefined;
	/** True if version was already published - not an error, just skipped */
	alreadyPublished?: boolean | undefined;
	/** Reason for already published state */
	alreadyPublishedReason?: AlreadyPublishedReason | undefined;
	/** Path to the tarball that was published */
	tarballPath?: string | undefined;
	/** SHA-256 digest of the published tarball (format: "sha256:hex") */
	tarballDigest?: string | undefined;
	/** Path to the SBOM JSON file for this target */
	sbomPath?: string | undefined;
	/** URL to SBOM attestation for this target */
	sbomAttestationUrl?: string | undefined;
	/** Packed (tarball) size in bytes reported by the publish dry-run */
	packedSize?: number | undefined;
	/** Unpacked size in bytes reported by the publish dry-run */
	unpackedSize?: number | undefined;
	/** Number of files in the tarball reported by the publish dry-run */
	fileCount?: number | undefined;
	/**
	 * Recovery state for the per-build attestation step.
	 *
	 * @remarks
	 * Populated when the publish orchestrator probed the GitHub
	 * attestation store with `Attest.listForSubject` before writing,
	 * and on a per-attestation-kind basis:
	 *
	 *  - `provenance: true` — a SLSA provenance attestation already
	 *    existed for this tarball's `sha256` and the orchestrator
	 *    reused the existing URL instead of writing a fresh one.
	 *  - `sbom: true` — same, but for the CycloneDX SBOM attestation.
	 *  - `false` (either field) — the attestation was newly written
	 *    this run.
	 *
	 * Absent when no attestation step ran (every target in the group
	 * had `provenance: false`). The schema projection layer turns
	 * `undefined` into `null` for the two `*AttestationRecovered`
	 * fields on `PublishTarget`.
	 */
	recovered?:
		| {
				readonly provenance: boolean;
				readonly sbom: boolean;
		  }
		| undefined;
	/**
	 * The `publishConfig.targets` declaration this target resolved from.
	 *
	 * @remarks
	 * Absent when the workspace's targets could not be resolved safely (a
	 * `targets.json` binding miss or an unknown `releases` value) — the
	 * declaration was never matched, so naming a key would be a guess.
	 */
	targetRef?: TargetRef | undefined;
	/**
	 * How the upload authenticated. Present whenever the action invoked
	 * `npm publish` for this target — on a landed upload and on one that
	 * failed — and absent when nothing was uploaded (a recovery, a release
	 * filter, a snapshot skip, or a failure before the upload).
	 */
	auth?: PublishAuth | undefined;
}

/**
 * Result for a package publish
 *
 * @public
 */
export interface PackagePublishResult {
	name: string;
	version: string;
	targets: TargetPublishResult[];
	/** URL to GitHub attestation (SLSA provenance) */
	githubAttestationUrl?: string | undefined;
	/** Version on the target branch; `null` for a brand-new package */
	baseVersion?: string | null | undefined;
	/** Number of changesets attributed to this package on the target branch */
	changesetCount?: number | undefined;
}

/**
 * Result of the publish packages operation
 *
 * @public
 */
export interface PublishPackagesResult {
	/** Whether all packages published successfully */
	success: boolean;
	/** Results for each package */
	packages: PackagePublishResult[];
	/** Total packages attempted */
	totalPackages: number;
	/** Packages that succeeded */
	successfulPackages: number;
	/** Total targets attempted */
	totalTargets: number;
	/** Targets that succeeded */
	successfulTargets: number;
	/** Build error if build failed */
	buildError?: string;
	/** Build stdout output */
	buildOutput?: string;
	/** Pre-validation details when pre-validation fails */
	preValidationDetails?: PreValidationDetails;
}

/**
 * The package / build directory a {@link ValidationFinding} concerns.
 *
 * @remarks
 * A repo-wide finding (e.g. a build failure) carries `null`. A package-scoped
 * finding sets `package` and leaves `directory` `null`. A build-scoped finding
 * (e.g. an SBOM issue for one build directory) sets both.
 *
 * @public
 */
export interface ValidationFindingScope {
	/** The package the finding concerns, or `null` for a repo-wide finding. */
	readonly package: string | null;
	/** The build directory the finding concerns, or `null` when not build-scoped. */
	readonly directory: string | null;
}

/**
 * A non-pass outcome from a validation check.
 *
 * @remarks
 * Findings are additive to the existing boolean `ValidationReport` fields.
 * An `error` finding fails the check (check-run conclusion `failure`); a
 * `warning` is advisory — the release PR remains mergeable.
 *
 * @public
 */
export interface ValidationFinding {
	/** `"error"` fails the check; `"warning"` is advisory (release still proceeds). */
	readonly severity: "error" | "warning";
	/** The check that produced it, e.g. `"Publish Validation"`, `"SBOM Preview"`. */
	readonly check: string;
	/** The package / build directory it concerns; `null` for repo-wide findings. */
	readonly scope: ValidationFindingScope | null;
	/** Human-readable detail. */
	readonly message: string;
}

/**
 * The SBOM preview computed once per build directory.
 *
 * @public
 */
export interface BuildSbom {
	/** Number of components (direct runtime dependencies) in the BOM. */
	readonly componentCount: number;
	/** Whether the BOM satisfies all seven NTIA minimum elements. */
	readonly ntiaCompliant: boolean;
	/** Names of the NTIA minimum elements the BOM is missing. */
	readonly missingNtiaFields: ReadonlyArray<string>;
}

/**
 * A single registry target under a build — its per-registry publish readiness.
 *
 * @public
 */
export interface BuildTargetResult {
	/**
	 * The package name as it will be published to this target.
	 *
	 * @remarks
	 * NOT necessarily the workspace's own name — `PublishTarget.name` is the
	 * name on the tarball, and a workspace may publish under a different name
	 * per target. Carried for the same reason the publish path's `TargetSpec`
	 * carries it: the two phases describe the same publications, so validation
	 * has to be able to name what publish will.
	 */
	readonly name: string;
	/** Registry URL the target publishes to. */
	readonly registry: string;
	/** Per-registry publish readiness. */
	readonly status: "ready" | "skipped" | "failed";
	/** npm access level. */
	readonly access: "public" | "restricted";
	/** Whether provenance attestation is enabled for this target. */
	readonly provenance: boolean;
	/** Failure detail when `status` is `"failed"`. */
	readonly error?: string | undefined;
}

/**
 * A build — one per unique target directory of a released package.
 *
 * @remarks
 * Each build packs once (one tarball → one set of sizes) and generates one
 * SBOM; it then publishes to N registry {@link BuildTargetResult | targets}
 * that share the directory.
 *
 * @public
 */
export interface PackageBuildResult {
	/** Package-relative build directory (e.g. `dist/npm`). */
	readonly directory: string;
	/** Packed tarball size in bytes, or `null` when the dry-run did not report it. */
	readonly packedBytes: number | null;
	/** Unpacked size in bytes, or `null` when the dry-run did not report it. */
	readonly unpackedBytes: number | null;
	/** File count in the tarball, or `null` when the dry-run did not report it. */
	readonly fileCount: number | null;
	/** SBOM preview for this build, or `null` when generation failed. */
	readonly sbom: BuildSbom | null;
	/** Registry targets that publish this build. */
	readonly targets: ReadonlyArray<BuildTargetResult>;
}

/**
 * A released package and its builds — the build-centric validation result.
 *
 * @remarks
 * The Phase-2 validation path uses this in place of {@link PackagePublishResult}
 * (which the Phase-3 publish path shares and must not be restructured).
 *
 * @public
 */
export interface ValidationPackageResult {
	/** Package name. */
	readonly name: string;
	/** Version being released. */
	readonly version: string;
	/** Version on the target branch; `null` for a brand-new package. */
	readonly baseVersion: string | null;
	/** Number of changesets attributed to this package, or `null` when unknown. */
	readonly changesetCount: number | null;
	/** Builds — one per unique target directory. Empty for a version-only package. */
	readonly builds: ReadonlyArray<PackageBuildResult>;
	/**
	 * Declared registry targets the per-target `releases` filter dropped for
	 * this version. Absent is zero. A package with no builds and a non-zero
	 * count is NOT version-only: it declares a registry, it just publishes
	 * nowhere at this version.
	 */
	readonly releaseFilteredTargets?: number;
	/**
	 * The extracted `CHANGELOG.md` section for the new version, or a
	 * discriminated "why nothing was extracted" status.
	 *
	 * @remarks
	 * Computed during `runValidation` by reading the package's `CHANGELOG.md`
	 * (already written by `changeset version` on the release branch) and
	 * locating the heading for {@link ValidationPackageResult.version}.
	 * Rendered on the Release Notes Preview check-run page; also surfaced on
	 * the canonical `ValidationOutput` so downstream consumers can post the
	 * extracted notes wherever they like.
	 */
	readonly releaseNotes: import("../utils/extract-release-notes.js").ReleaseNotesExtraction;
}

/**
 * Pre-detected release information for publishing
 *
 * @public
 */
export interface PreDetectedRelease {
	/** Package name */
	name: string;
	/** New version to publish */
	version: string;
	/** Path to the package directory */
	path: string;
}

/**
 * Information about a created release
 *
 * @public
 */
export interface ReleaseInfo {
	/** Release tag name */
	tag: string;
	/** Release URL */
	url: string;
	/** Release ID */
	id: number;
	/** Uploaded assets */
	assets: AssetInfo[];
	/** Whether GitHub marks the release a prerelease (as recorded; computed on a dry-run). */
	prerelease: boolean;
}

/**
 * Information about an uploaded asset
 *
 * @public
 */
export interface AssetInfo {
	/** Asset name */
	name: string;
	/** Download URL */
	downloadUrl: string;
	/** Asset size in bytes */
	size: number;
	/** Attestation URL if attestation was created */
	attestationUrl?: string | undefined;
	/** Registry this tarball was published to (if multi-target) */
	registry?: string | undefined;
}

/**
 * Pre-validation status for a single target
 *
 * @public
 */
export type PreValidationStatus =
	| "ready" // Can publish - version doesn't exist
	| "skip" // Version exists with identical content - safe to skip
	| "error"; // Auth error, network error, or content mismatch

/**
 * Pre-validation result for a single target
 *
 * @public
 */
export interface PreValidationTarget {
	/** Target registry display name */
	registryName: string;
	/** Target protocol (npm, jsr) */
	protocol: string;
	/** Package name */
	packageName: string;
	/** Package version */
	version: string;
	/** Validation status */
	status: PreValidationStatus;
	/** Error message if status is 'error' */
	error?: string | undefined;
	/** Local tarball shasum */
	localIntegrity?: string | undefined;
	/** Remote tarball shasum */
	remoteIntegrity?: string | undefined;
	/** Original registry URL */
	registryUrl?: string | null | undefined;
}

/**
 * Full pre-validation result
 *
 * @public
 */
export interface PreValidationDetails {
	/** All validated targets */
	targets: PreValidationTarget[];
	/** Targets ready to publish */
	readyTargets: PreValidationTarget[];
	/** Targets that would be skipped */
	skipTargets: PreValidationTarget[];
	/** Targets with errors */
	errorTargets: PreValidationTarget[];
}

export type { TagInfo } from "../utils/determine-tag-strategy.js";

/**
 * One workspace as planned, resolved BEFORE any publishing is attempted.
 *
 * @remarks
 * The plan is what makes an aborted run reportable. `kind` and the intended
 * publication count are known once targets resolve, which now happens ahead of
 * the build gate — so a run that dies at `ci:build` can still say which
 * workspaces were in flight and what each was going to do. Driving the output
 * off `publishResult.packages` alone could not: that array is empty on an
 * abort, which is why the old output lost the wave's membership entirely.
 *
 * @public
 */
export interface PublishWorkspacePlan {
	readonly name: string;
	readonly version: string;
	readonly kind: ReleaseKind;
	/** Intended (package, registry) publications resolved before publishing began. */
	readonly resolvedPackages: number;
	/** Repo-relative workspace directory, e.g. `packages/foo`. */
	readonly path: string;
	/**
	 * The version the release's base commit recorded, or `null` when detection
	 * could not read it. Absent is `null`.
	 */
	readonly baseVersion?: string | null | undefined;
}

/**
 * Whether a (registry, name, version) target's tarball was confirmed present
 * on the registry before the run finished checking.
 *
 * @remarks
 * `"confirmed"` means the probe found the tarball and read back its URL.
 * `"held"` means the probe ran but the registry had not yet surfaced the
 * version by the time the run gave up waiting — npm's publish-time scan, or,
 * on a registry with no hold, a version that has not become installable.
 * `"skipped"` means there is no verdict either way: either no probe ran, or
 * the registry refused the read (`read-denied`). The reason says which.
 *
 * @public
 */
export type AvailabilityStatus = "confirmed" | "held" | "skipped";

/**
 * Why a target's availability is `"skipped"`.
 *
 * @remarks
 * `disabled` — `registry-confirm-timeout` is `0`. `dry-run` — the run made no
 * uploads to confirm. `not-probed` — the registry has no npm-protocol read to
 * probe (JSR). `no-read-credential` — GitHub Packages or a custom registry,
 * and the action holds no credential to read it with; it is never read
 * anonymously, because an anonymous miss there is a 401, not a hold.
 * `read-denied` — the registry answered the read 401 or 403: the credential
 * cannot read the package, which says nothing about whether it landed.
 * `not-published` — the target did not publish, so there is nothing to
 * confirm. `not-reached` — the target published but the phase stopped before
 * the confirmation step ran.
 *
 * @public
 */
export type AvailabilitySkipReason =
	| "disabled"
	| "dry-run"
	| "not-probed"
	| "no-read-credential"
	| "read-denied"
	| "not-published"
	| "not-reached";

/**
 * The result of probing a registry for one published (registry, name,
 * version) target, keyed by {@link availabilityKey}.
 *
 * @public
 */
export interface TargetAvailability {
	readonly status: AvailabilityStatus;
	readonly waitedMs: number;
	/** Registry tarball URL from the confirmation probe; null unless `confirmed`. */
	readonly tarball: string | null;
	/** Why the probe was skipped; null unless `status` is `"skipped"`. */
	readonly reason: AvailabilitySkipReason | null;
}

/**
 * The map key for a {@link TargetAvailability} entry.
 *
 * @remarks
 * `registry` is `null` for JSR — normalised to the literal `"jsr"` segment so
 * a JSR target and an npm target named identically cannot collide.
 *
 * @param registry - The target's registry URL, or `null` for JSR.
 * @param name - The package name as published to this target.
 * @param version - The published version.
 * @returns The map key.
 *
 * @public
 */
export const availabilityKey = (registry: string | null, name: string, version: string): string =>
	`${registry ?? "jsr"}|${name}@${version}`;

/** Where the publish phase stopped, and why. */
export interface PublishFailureInput {
	readonly stage: "detect" | "build" | "sbom" | "publish" | "tags" | "releases" | "linked-issues";
	readonly reason: string;
}

// Phase-3 publish orchestrator.
//
// Detects released packages from a merged PR or commit diff, resolves publish
// targets via `PublishabilityDetector`, orders them topologically, builds the
// workspace, and publishes each package to each configured registry —
// accumulating errors per package so one failure does not abort the batch.

import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, relative } from "node:path";
import { Run } from "@effected/commands";
import type { GitHubError, Repo } from "@effected/github";
import { Attestation, GitHubCommit, GitHubContent, PullRequest } from "@effected/github";
import type { OidcTokenIssuer } from "@effected/github-actions";
import {
	ActionEnvironment,
	ActionInput,
	ActionLogger,
	ActionOutputs,
	ActionState,
	ActionsRegistryCredential,
	Secret,
} from "@effected/github-actions";
import type { PublishCredential, RegistryCredential } from "@effected/npm";
import { NpmExecutor, NpmRegistry, PackagePublish, classifyRegistry, registryHost } from "@effected/npm";
import type { SigstoreSigner } from "@effected/sbom";
import { CYCLONEDX_BOM_PREDICATE, Sbom, SbomMetadataSource, SlsaProvenance } from "@effected/sbom";
import type { PublishabilityDetector } from "@effected/workspaces";
import { WorkspaceDiscovery, WorkspacePackage } from "@effected/workspaces";
import type { PublishTargetBindingError, ReleaseChannelError } from "@savvy-web/silk-engine";
import type { FileSystem } from "effect";
import { Config, Effect, Option, Redacted, String as Str } from "effect";
import type { ChildProcessSpawner } from "effect/process";
import { ChildProcess } from "effect/process";
import { GithubPackagesTokenState, STATE_KEYS } from "../state.js";
import type { CustomRegistryAuth } from "../utils/custom-registries.js";
import { getGroupId } from "../utils/group-id.js";
import { npmPrefixDir } from "../utils/npm-cache.js";
import { releaseKindLabel, releaseKindOf, tallyReleaseKinds } from "../utils/release-kind.js";
import { sortReleasesTopologically } from "../utils/sort-releases-topologically.js";
import { attestSubject, buildProvenancePredicate } from "./attest-helpers.js";
import { ChangesetConfig } from "./changeset-config.js";
import { humanizeSize } from "./report.js";
import type { TargetSpec } from "./resolve-targets.js";
import {
	findCustomRegistry,
	resolvePublishTargetSpecs,
	resolveRegistryToken,
	workloadReadGap,
} from "./resolve-targets.js";
import type { TargetLineInput } from "./target-line.js";
import { credentialInputHint, fallbackCause, formatTargetLine, readFailureHint } from "./target-line.js";
import type {
	PackagePublishResult,
	PublishAuth,
	PublishPackagesResult,
	PublishWorkspacePlan,
	TargetPublishResult,
	TargetRef,
} from "./types.js";

// ─── Public interfaces ────────────────────────────────────────────────────────

/**
 * Input arguments for the Phase-3 publish flow ({@link detectReleases},
 * {@link runBuildAndSbom}, {@link runPublishTargets}).
 *
 * @public
 */
export interface PublishInputArgs {
	readonly packageManager: string;
	readonly targetBranch: string;
	readonly dryRun: boolean;
	readonly mergedReleasePRNumber: number | undefined;
}

/**
 * Snapshot-mode publishing, for the `snapshot` phase.
 *
 * @remarks
 * **Absent means Phase 3, unchanged byte for byte:** no `tag` key on the
 * upload (npm applies its own `latest`), no never-published probe, no
 * built-version check, and attestations as before. Present, it adds exactly
 * five things:
 *
 * 1. `tag` on every upload, including the token-auth retry.
 * 2. A never-published probe per target, using that target's credential.
 *    `[]` skips (`never-published`), because a first publish under a
 *    non-latest tag would also claim `latest`. A read error fails the target.
 * 3. A built-version check: the packed `version` must equal the applied
 *    snapshot version.
 * 4. No GitHub attestation. The provenance the publish itself signs (npm's, or
 *    pnpm's for a workload registry) is the only one.
 * 5. `dryRun`: pack and probe, then record `skipped`/`dry-run` instead of
 *    uploading.
 *
 * @public
 */
export interface SnapshotPublishOptions {
	/** The dist-tag every target publishes under. `latest` is refused at decode. */
	readonly tag: string;
	/** Rehearse: pack and read the registry, never upload. */
	readonly dryRun: boolean;
}

// ─── Internal types ───────────────────────────────────────────────────────────

/**
 * A detected release (name + version + source path).
 *
 * @public
 */
export interface DetectedRelease {
	readonly name: string;
	readonly version: string;
	readonly path: string;
	/**
	 * The version the base commit's `package.json` recorded — read anyway to
	 * decide whether the manifest changed, so carrying it costs no I/O. `null`
	 * when the base manifest could not be read; absent (snapshot detection,
	 * fixtures) is the same as `null`.
	 */
	readonly baseVersion?: string | null | undefined;
}

/** Resolved target shape used internally (subset of the legacy ResolvedTarget). */
/**
 * Which `npm` every pack and publish in this phase runs through.
 *
 * @remarks
 * **Pinned deliberately, and the pin is load-bearing.** OIDC trusted publishing
 * needs npm ≥ 11.5.1 and GitHub-hosted runners ship whatever their Node image
 * bundles (10.x on Node 22/24 images, 11.x on Node 26), so the runner's ambient
 * npm cannot be relied on to publish this way at all. `NpmExecutor.dlx`
 * resolves through the project's `LocalExec` launcher — `pnpm dlx npm@12`
 * here — and **fails typed** when no launcher is provided rather than
 * degrading to the ambient npm, which is the whole point: a silent downgrade
 * would reintroduce the OIDC failure invisibly.
 *
 * The line is `npm@12` (a major, not `latest`): npm 12.0.0 changed
 * `pack --json` from an array to a name-keyed object and shipped without its
 * bundled `sigstore` (npm/cli#9722); both are behind us — `@effected/npm`
 * ≥ 0.14.2 decodes both `pack --json` shapes, and 12.0.2 bundles `sigstore`
 * again. `npm@12.0.2`'s `engines.node` is `^22.22.2 || ^24.15.0 || >=26.0.0`;
 * the pin was moved with `devEngines.runtime` on Node 26.9.0, and lowering
 * that floor below 24.15 buys an `npm warn cli` on every call.
 *
 * This replaces the predecessor's `packageManager` option, which was repeated
 * on five method signatures to express this one thing.
 *
 * Exported so `__test__/unit/release/npm-pin-pack.test.ts` can drive the real
 * `PackagePublish.layer` with this executor over output recorded from the
 * pinned npm, proving the pin and the installed `@effected/npm` decode each
 * other — the two are independently versioned, and this is the only place
 * they meet.
 *
 * @internal
 */
export const NPM_EXECUTOR: NpmExecutor = NpmExecutor.dlx("npm@12");

/**
 * The pnpm that publishes with provenance to a pnpr workload registry.
 *
 * @remarks
 * Pinned rather than taken from the job: a consumer pins its own pnpm, which
 * can be older than the kit's `PackagePublish.provenancePnpmFloor`.
 *
 * @internal
 */
export const PNPM_PUBLISH_SPEC = "pnpm@12.30.1";

/**
 * The executor `npm publish <tarball>` runs through: {@link NPM_EXECUTOR}
 * with npm's local prefix moved off the consumer's repository.
 *
 * @remarks
 * npm 11 and 12 check the local project's `devEngines` before **every**
 * command, not only the `run`/install commands whose static
 * `checkDevEngines` flag says they should: `lib/npm.js` tests the instance's
 * `checkDevEngines` *method*, which is always truthy. A pnpm workspace that
 * declares `devEngines.packageManager: { name: "pnpm" }` therefore fails
 * every publish with `EBADDEVENGINES` ("Invalid name "pnpm" does not match
 * "npm""), and `onFail: "download"` does not help — npm treats it as
 * `error`. `publishTarball` sets no working directory, so it inherited the
 * repository root and hit exactly that; `pack` already escaped it by running
 * in the built package directory.
 *
 * `--prefix` is the only thing that moves npm's local prefix without moving
 * the child's working directory (npm reads `prefix` from the CLI alone for
 * this; `npm_config_prefix` does not reach it). The directory need not exist:
 * npm reads no `package.json` there, finds no `devEngines`, and creates
 * nothing. What is given up is the repository's project-level `.npmrc` —
 * nothing here reads it: auth goes to the user npmrc {@link userNpmrcPath}
 * names, the registry is passed as `--registry`, and the tarball path is
 * absolute. `--force` would also skip the check, but it additionally drops
 * publish's prerelease-tag and "`latest` never moves backwards" guards.
 *
 * Deliberately not applied to `pack`/`dryRun`: they run with `cwd` set to the
 * package directory and pack `.`, which a relocated prefix must not disturb.
 *
 * @param prefixDir - The directory npm should treat as its local prefix.
 * @returns A copy of {@link NPM_EXECUTOR} that appends `--prefix <prefixDir>`.
 *
 * @internal
 */
export const npmPublishExecutor = (prefixDir: string): NpmExecutor =>
	NPM_EXECUTOR.withExtraArgs(["--prefix", prefixDir]);

/**
 * The `.npmrc` `setupAuth` writes to and `npm publish` reads from.
 *
 * @remarks
 * The kit made this caller-supplied on purpose: resolving `~` needs
 * `node:os`, which a boundary package should not import. So the resolution
 * lives here, at the edge, and reproduces the predecessor's rule exactly —
 * `NPM_CONFIG_USERCONFIG` wins when set, because npm itself honours it and a
 * CI image that sets it would otherwise have the token written to a file npm
 * never reads.
 *
 * @param env - The environment to consult; injectable so a test never depends
 *   on the ambient `process.env`.
 * @returns The `.npmrc` path npm will actually read.
 *
 * @internal
 */
export const userNpmrcPath = (env: Readonly<Record<string, string | undefined>> = process.env): string => {
	const configured = env.NPM_CONFIG_USERCONFIG;
	return configured !== undefined && configured !== "" ? configured : join(homedir(), ".npmrc");
};

// ─── Internal helpers ─────────────────────────────────────────────────────────

/**
 * Infer the semver bump type from old/new version strings.
 *
 * @param oldVersion - The previous version string (e.g. `1.2.3`).
 * @param newVersion - The new version string (e.g. `1.3.0`).
 * @returns The bump type, or `"unknown"` when either version is not a
 *   three-part semver string or carries a non-numeric part (e.g. a
 *   pre-release suffix like `1.2.0-alpha.1`).
 *
 * @public
 */
export function inferBumpType(oldVersion: string, newVersion: string): "major" | "minor" | "patch" | "unknown" {
	const oldParts = oldVersion.split(".").map(Number);
	const newParts = newVersion.split(".").map(Number);
	if (oldParts.length < 3 || newParts.length < 3 || [...oldParts, ...newParts].some(Number.isNaN)) {
		return "unknown";
	}
	if ((newParts[0] ?? 0) > (oldParts[0] ?? 0)) return "major";
	if (newParts[0] === oldParts[0] && (newParts[1] ?? 0) > (oldParts[1] ?? 0)) return "minor";
	return "patch";
}

/**
 * Read a package's version out of a `package.json` on disk.
 *
 * Returns `undefined` when the file is absent or undecodable — both mean
 * "nothing to compare", which the callers treat as "not a release".
 */
const readLocalManifest = (path: string): { name?: string; version?: string } | undefined => {
	if (!existsSync(path)) return undefined;
	try {
		return JSON.parse(readFileSync(path, "utf-8")) as { name?: string; version?: string };
	} catch {
		return undefined;
	}
};

/**
 * The version recorded in a `package.json` at a git ref, or `null` when there
 * is none to read (no ref, no file, an unreadable or version-less manifest).
 */
const versionAtRef = (
	content: GitHubContent["Service"],
	path: string,
	ref: string,
): Effect.Effect<string | null, never, Repo> => {
	if (ref === "") return Effect.succeed(null);
	return content.getFileOption(path, { ref }).pipe(
		Effect.map((maybe) =>
			Option.match(maybe, {
				onNone: () => null,
				onSome: (text) => {
					try {
						return (JSON.parse(text) as { version?: string }).version ?? null;
					} catch {
						return null;
					}
				},
			}),
		),
		Effect.catch(() => Effect.succeed(null)),
	);
};

/**
 * Turn a changed `package.json` path plus its base version into a release, if it is one.
 *
 * @remarks
 * An unreadable base compares as `"0.0.0"` — the release decision is unchanged
 * from when `versionAtRef` substituted that sentinel itself — but the release
 * carries `baseVersion: null`, so the output never reports an invented base.
 */
const releaseFor = (filename: string, baseVersion: string | null): DetectedRelease | undefined => {
	const fullPath = join(process.cwd(), filename);
	const current = readLocalManifest(fullPath);
	if (current === undefined) return undefined;

	const newVersion = current.version ?? "0.0.0";
	if ((baseVersion ?? "0.0.0") === newVersion) return undefined;

	const packageDir = dirname(filename);
	return {
		name: current.name ?? packageDir,
		version: newVersion,
		path: packageDir === "." ? process.cwd() : join(process.cwd(), packageDir),
		baseVersion,
	};
};

// ─── Detection helpers ────────────────────────────────────────────────────────

/**
 * Detect released packages from the merged PR's file diff.
 *
 * @remarks
 * Entirely on the resource surface. Two raw `GitHubClient` routes used to live
 * here because `PullRequest.listFiles` projected every file down to its path
 * (dropping `status`) and `PullRequestInfo` carried `base` as a branch **name**
 * rather than the base commit sha. Both are now first-class:
 * `listFiles` answers a full `CommitFile`, and `PullRequestInfo.baseSha` is a
 * required field.
 */
const detectFromPR = (
	prNumber: number,
): Effect.Effect<ReadonlyArray<DetectedRelease>, never, GitHubContent | PullRequest | Repo> =>
	Effect.gen(function* () {
		const content = yield* GitHubContent;
		const pullRequests = yield* PullRequest;

		const files = yield* pullRequests.listFiles(prNumber).pipe(Effect.catch(() => Effect.succeed([])));

		// Filter to package.json files that were modified
		const modifiedPkgJsonFiles = files.filter(
			(f) => f.path.endsWith("package.json") && (f.status === "modified" || f.status === "changed"),
		);

		// Also include the root package.json if modified
		const rootPkgJson = files.find((f) => f.path === "package.json" && f.status === "modified");
		const allPkgJsonFiles = rootPkgJson
			? [rootPkgJson, ...modifiedPkgJsonFiles.filter((f) => f.path !== "package.json")]
			: modifiedPkgJsonFiles;

		if (allPkgJsonFiles.length === 0) return [];

		// `baseSha` — the commit the pull request branches from — read off the
		// record rather than a route. An unreadable PR degrades to `""`, which
		// `versionAtRef` treats as "no base version", exactly as before.
		const baseSha = yield* pullRequests.get(prNumber).pipe(
			Effect.map((pr) => pr.baseSha),
			Effect.catch(() => Effect.succeed("")),
		);
		const releases: DetectedRelease[] = [];

		for (const file of allPkgJsonFiles) {
			const oldVersion = yield* versionAtRef(content, file.path, baseSha);
			const release = releaseFor(file.path, oldVersion);
			if (release === undefined) continue;
			yield* Effect.logDebug(
				`  ${release.name}: ${oldVersion ?? "0.0.0"} → ${release.version} (${inferBumpType(oldVersion ?? "0.0.0", release.version)})`,
			);
			releases.push(release);
		}

		return releases;
	}).pipe(Effect.catch(() => Effect.succeed([] as ReadonlyArray<DetectedRelease>)));

/**
 * Detect released packages by comparing HEAD with its first parent.
 *
 * @remarks
 * The changed-file list comes from `GitHubCommit.changedFiles`, which
 * paginates **by file** — the compare endpoint paginates by commit and is
 * therefore permanently capped at 300 files for a one-commit comparison, which
 * would silently drop packages whose `package.json` sorts past #300. That
 * constraint is recorded in the kit's own `compare` docstring.
 *
 * The first parent comes off `CommitSummary.parents`, a required field. It used
 * to need a raw route; the kit's own remark on the field is that "which
 * commit(s) did this come from" never needs one.
 */
const detectFromCommit = (): Effect.Effect<
	ReadonlyArray<DetectedRelease>,
	never,
	ActionEnvironment | GitHubCommit | GitHubContent | Repo
> =>
	Effect.gen(function* () {
		const commits = yield* GitHubCommit;
		const content = yield* GitHubContent;
		const environment = yield* ActionEnvironment;

		const sha = Option.getOrElse(yield* environment.getOptional("GITHUB_SHA"), () => "");
		if (sha === "") return [];

		// A root commit has no parents and an unreadable commit degrades to none;
		// both mean "nothing to diff against", which is the existing early return.
		const baseSha = yield* commits.get(sha).pipe(
			Effect.map((commit) => commit.parents[0] ?? ""),
			Effect.catch(() => Effect.succeed("")),
		);
		if (baseSha === "") return [];

		const changedFiles = yield* commits.changedFiles(sha).pipe(Effect.catch(() => Effect.succeed([])));

		const modifiedPkgJsonFiles = changedFiles.filter(
			(f) => f.path.endsWith("package.json") && (f.status === "modified" || f.status === "changed"),
		);

		if (modifiedPkgJsonFiles.length === 0) return [];

		const releases: DetectedRelease[] = [];

		for (const file of modifiedPkgJsonFiles) {
			const oldVersion = yield* versionAtRef(content, file.path, baseSha);
			const release = releaseFor(file.path, oldVersion);
			if (release !== undefined) releases.push(release);
		}

		return releases;
	}).pipe(Effect.catch(() => Effect.succeed([] as ReadonlyArray<DetectedRelease>)));

// ─── Per-target publish ───────────────────────────────────────────────────────

/** Build the legacy `ResolvedTarget` shape we carry on every `TargetPublishResult`. */
const toLegacyTarget = (target: TargetSpec, protocol: "npm" | "jsr" = "npm", tag = "latest") => ({
	name: target.name,
	protocol,
	registry: target.registry,
	directory: target.directory,
	access: target.access,
	provenance: target.provenance,
	// The dist-tag this target published (or would publish) under: the
	// snapshot tag, else the target's own channel tag.
	tag,
	tokenEnv: null,
});

/** The `publishConfig.targets` declaration a spec resolved from. */
const refOf = (target: TargetSpec): TargetRef => ({ id: target.id, releases: target.releases });

/** Outcome of running attestations for a freshly-published target. */
interface AttestationsOutcome {
	readonly attestationUrl: string | undefined;
	readonly sbomAttestationUrl: string | undefined;
	/**
	 * `true` when the provenance attestation already existed for the
	 * tarball's `sha256` and the orchestrator reused the URL instead
	 * of writing a fresh one. `false` when a new attestation was
	 * written this run.
	 */
	readonly provenanceRecovered: boolean;
	/** Same as {@link provenanceRecovered}, but for the SBOM attestation. */
	readonly sbomRecovered: boolean;
}

/** Every service the attestation and publish helpers resolve. */
type PublishServices =
	| ActionEnvironment
	| ActionLogger
	| ActionOutputs
	| Attestation
	| NpmRegistry
	| OidcTokenIssuer
	| PackagePublish
	| Repo
	| SigstoreSigner;

/**
 * Read the on-disk SBOM document written by the Build & SBOM step.
 *
 * @remarks
 * Returns `null` when the file does not exist or fails to parse — the
 * SBOM-attestation path then falls back to a minimal generated BOM, so a
 * malformed file never fails the publish run.
 */
const readSbomDocument = (sbomPath: string | null): Record<string, unknown> | null => {
	if (sbomPath === null) return null;
	try {
		if (!existsSync(sbomPath)) return null;
		const text = readFileSync(sbomPath, "utf-8");
		const parsed: unknown = JSON.parse(text);
		if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return null;
		return parsed as Record<string, unknown>;
	} catch {
		return null;
	}
};

/**
 * Run provenance + SBOM attestations ONCE for the build directory's tarball.
 *
 * @remarks
 * The same attestation URLs apply to every target in the group that ended
 * successfully (published or skipped-identical). Prior to this contract the
 * orchestrator fired attestation per-target — that produced N provenance +
 * N SBOM records for a package with N registry targets even though the
 * tarball is byte-identical across them. Hoisting the call out of the
 * per-target loop collapses the count to one of each per build directory.
 *
 * Fires on BOTH the `published` and `skipped-identical` branches. On a
 * recovery skip the original publish from a prior run may have failed
 * BEFORE the attestation step, leaving the package on the registry with no
 * GitHub artifact attestation. Re-running attestation with the same subject
 * digest is idempotent at the registry — duplicates either return the
 * existing URL or no-op cleanly — so it is safe to run on every successful
 * publish state and dangerous to skip.
 *
 * `subjectSha256` MUST be the sha256-hex of the tarball. `PackedTarball` also
 * carries `integrity`, which is npm's `sha512-<base64>`; the two are a
 * different algorithm **and** a different encoding, and the GitHub attestation
 * API rejects the latter. The kit's own docstring warns that comparing them
 * "silently fails".
 *
 * `provenance` is derived by the caller from the group: any target in the
 * group with `provenance: true` enables attestation for the whole group.
 */
const runAttestationsForBuild = (
	packageName: string,
	version: string,
	provenance: boolean,
	subjectSha256: string,
	sbomPath: string | null,
): Effect.Effect<AttestationsOutcome, never, PublishServices> =>
	Effect.gen(function* () {
		if (!provenance) {
			return {
				attestationUrl: undefined,
				sbomAttestationUrl: undefined,
				provenanceRecovered: false,
				sbomRecovered: false,
			} satisfies AttestationsOutcome;
		}

		const attestation = yield* Attestation;
		const subjectName = `pkg:npm/${packageName}@${version}`;

		/** 404 and 422 both mean "none" inside `listForSubject`; a read failure means "try a fresh write". */
		const existingFor = (predicateType: string) =>
			attestation.listForSubject(subjectSha256, { predicateType }).pipe(
				Effect.catch((e: GitHubError) =>
					Effect.gen(function* () {
						yield* Effect.logDebug(
							`[attest] ${predicateType}: listForSubject failed for ${subjectSha256}, will attempt fresh write: ${e.message}`,
						);
						return [];
					}),
				),
			);

		// ── Provenance: skip-on-presence ───────────────────────────────────
		let attestationUrl: string | undefined;
		let provenanceRecovered = false;

		const existingProvenance = yield* existingFor(SlsaProvenance.predicateType);

		if (existingProvenance.length > 0) {
			const existing = existingProvenance[0];
			if (existing !== undefined) {
				yield* Effect.logDebug(
					`[attest] provenance: reusing existing attestation for ${subjectSha256} → ${existing.url}`,
				);
				attestationUrl = existing.url;
				provenanceRecovered = true;
			}
		} else {
			const predicate = yield* buildProvenancePredicate();
			if (predicate !== null) {
				yield* Effect.logDebug(`[attest] provenance: writing new attestation for ${subjectSha256}`);
				attestationUrl = yield* attestSubject({
					name: subjectName,
					sha256: subjectSha256,
					predicateType: SlsaProvenance.predicateType,
					predicate,
				}).pipe(
					Effect.catch((e) =>
						Effect.gen(function* () {
							yield* Effect.logWarning(`Provenance attestation failed for ${packageName}@${version}: ${e.message}`);
							return undefined;
						}),
					),
				);
			} else {
				yield* Effect.logWarning(
					`Skipping provenance attestation for ${packageName}@${version}: could not obtain OIDC claims`,
				);
			}
		}

		// ── SBOM: skip-on-presence + real BOM document ────────────────────
		let sbomAttestationUrl: string | undefined;
		let sbomRecovered = false;

		const existingSbom = yield* existingFor(CYCLONEDX_BOM_PREDICATE);

		if (existingSbom.length > 0) {
			const existing = existingSbom[0];
			if (existing !== undefined) {
				yield* Effect.logDebug(`[attest] SBOM: reusing existing attestation for ${subjectSha256} → ${existing.url}`);
				sbomAttestationUrl = existing.url;
				sbomRecovered = true;
			}
		} else {
			// Prefer the Build & SBOM document on disk — it carries supplier
			// metadata, components and licences. The generated fallback is a
			// component-less BOM naming only the package itself, which is what the
			// predecessor's `dependencies: []` branch produced.
			const onDisk = readSbomDocument(sbomPath);
			if (onDisk === null && sbomPath !== null) {
				yield* Effect.logDebug(
					`[attest] SBOM: failed to read ${sbomPath} for ${packageName}@${version}; falling back to a minimal BOM`,
				);
			}
			const predicate =
				onDisk ??
				Sbom.generate({
					root: SbomMetadataSource.componentFor({ name: packageName, version }),
					components: [],
				});

			yield* Effect.logDebug(`[attest] SBOM: writing new attestation for ${subjectSha256}`);
			sbomAttestationUrl = yield* attestSubject({
				name: subjectName,
				sha256: subjectSha256,
				predicateType: CYCLONEDX_BOM_PREDICATE,
				predicate,
			}).pipe(
				Effect.catch((e) =>
					Effect.gen(function* () {
						yield* Effect.logWarning(`SBOM attestation failed for ${packageName}@${version}: ${e.message}`);
						return undefined;
					}),
				),
			);
		}

		return {
			attestationUrl,
			sbomAttestationUrl,
			provenanceRecovered,
			sbomRecovered,
		} satisfies AttestationsOutcome;
	});

/** The bearer prefix pnpr expects on a workload credential. */
const PNPR_WORKLOAD_PREFIX = "pnpr_workload_";

/**
 * Publish a single package to every target in one build-directory group —
 * the self-recovering, pack-once flow.
 *
 * Decision tree per group:
 *  1. **Pack once.** `PackagePublish.pack(directory)` writes the tarball and
 *     reports both digests.
 *  2. **Per-target probe + decision.** For each target, read the published
 *     version off **the target's own registry** and branch:
 *     - absent — set up auth (when a token is available) and `publishTarball`
 *       the bytes from step 1. Record `status: "published"`.
 *     - present with the same integrity — already there with the same content.
 *       Record `status: "skipped"` with `skipReason:
 *       "already-published-identical"` and the `recovery` digest pair.
 *     - present and different, **or either integrity missing** — the version is
 *       occupied and identity cannot be proven. Record `status: "failed"`.
 *  3. **Attest once per build.** Provenance + SBOM attestation runs ONCE for
 *     the build directory's tarball after every target has been probed.
 *
 * A pnpr workload registry (`_pnprWorkload` in `custom-registries`, OPS-143)
 * takes a different credential path: every read uses the paired `_authToken`
 * reader, nothing is written to the npmrc before the reads, and the publish
 * credential is minted — `pnpr_workload_<jwt>` from the kit's
 * `ActionsRegistryCredential.workload`, both spellings masked, written by
 * `setupAuth` as the publish-only `workload` arm (a target that declares
 * provenance skips the npmrc: `publishWithProvenance` keeps its own) — only
 * after the probe says the version is absent, immediately before the PUT.
 * A workload entry with no reader fails before any read; a mint or npmrc
 * failure fails that target only, with no fallback to the reader token.
 *
 * JSR targets are skipped with a warning — they require a separate publish
 * path that is outside this orchestrator's scope.
 */
const publishDirectoryGroup = (
	packageName: string,
	version: string,
	directory: string,
	targetsInGroup: ReadonlyArray<TargetSpec>,
	npmToken: string | null,
	ghPkgsToken: string | null,
	customTokens: ReadonlyMap<string, string>,
	customRegistries: ReadonlyArray<CustomRegistryAuth>,
	npmrcPath: string,
	publishExecutor: NpmExecutor,
	sbomPath: string | null,
	snapshot: SnapshotPublishOptions | undefined,
	// Rehearse: pack and probe, never upload or attest. Phase 3's `dry-run`
	// and a snapshot's own `dryRun` both arrive here (issue #459).
	dryRun: boolean,
): Effect.Effect<ReadonlyArray<TargetPublishResult>, never, PublishServices> =>
	Effect.gen(function* () {
		const publishSvc = yield* PackagePublish;
		const registrySvc = yield* NpmRegistry;
		// Per target: each target carries the dist-tag its channel resolves to
		// (`latest` for a final version, `beta`/`rc`/… for a prerelease). A
		// snapshot tag still wins — it exists precisely so an unreleased version
		// never claims `latest`.
		const tagFor = (t: TargetSpec): string => snapshot?.tag ?? t.distTag;
		// Every result names the legacy target AND the declaration it came from.
		const base = (t: TargetSpec) => ({ target: toLegacyTarget(t, "npm", tagFor(t)), targetRef: refOf(t) });
		// Whether npm can attempt trusted publishing at all: it needs BOTH Actions
		// OIDC request variables, which exist only under `id-token: write`. Without
		// them a `tokenAuth: false` publish can authenticate only with the npmrc
		// token, so the auth record says `token`, not `trusted-publishing`.
		const environment = yield* ActionEnvironment;
		const oidcOffered =
			Option.isSome(yield* environment.getOptional("ACTIONS_ID_TOKEN_REQUEST_URL")) &&
			Option.isSome(yield* environment.getOptional("ACTIONS_ID_TOKEN_REQUEST_TOKEN"));
		let neverPublishedCount = 0;
		let dryRunCount = 0;

		// JSR targets are not handled here — split them off so the npm flow
		// is uncluttered. Each JSR target records a skipped result.
		const jsrTargets: TargetSpec[] = [];
		const npmTargets: TargetSpec[] = [];
		for (const t of targetsInGroup) {
			(classifyRegistry(t.registry) === "jsr" ? jsrTargets : npmTargets).push(t);
		}

		const results: TargetPublishResult[] = [];

		// Provenance exists for registry.npmjs.org (npm signs) and for a pnpr
		// workload registry (pnpm signs). A CUSTOM registry with a static token
		// that declares `provenance: true` publishes without it, and nothing else
		// says so. GitHub Packages is deliberately silent:
		// its provenance defaults to true and has always been ignored, so a
		// warning there would fire on every run for a declaration nobody made.
		for (const t of npmTargets) {
			const keyless = findCustomRegistry(t.registry, customRegistries)?.workload !== undefined;
			if (t.provenance && classifyRegistry(t.registry) === "custom" && !keyless) {
				yield* Effect.logWarning(
					`[publish] ${registryHost(t.registry)}: provenance is declared for ${packageName}, but only registry.npmjs.org and ` +
						`a pnpr workload registry support it — this target publishes without it`,
				);
			}
		}

		for (const t of jsrTargets) {
			yield* Effect.logWarning(
				`runPublishTargets: skipping JSR target for ${packageName}@${version} — JSR publishing is not yet supported in this orchestrator`,
			);
			results.push({
				target: toLegacyTarget(t, "jsr", tagFor(t)),
				targetRef: refOf(t),
				success: true,
				status: "skipped",
			});
		}

		if (npmTargets.length === 0) {
			yield* Effect.logInfo("  ✅ 0 published, 0 skipped-identical, 0 mismatch (JSR-only)");
			return results;
		}

		// ── Pack stage — once per directory ───────────────────────────────────
		yield* Effect.logDebug(`[publish] ${packageName}: packing ${directory}`);
		const packOutcome = yield* publishSvc.pack(directory, { executor: NPM_EXECUTOR }).pipe(
			Effect.map((result) => ({ ok: true as const, result })),
			Effect.catch((e) => Effect.succeed({ ok: false as const, error: e.message })),
		);

		if (!packOutcome.ok) {
			// Pack failed — every target in the group is recorded failed; no
			// publish attempts are made.
			yield* Effect.logError(`[publish] ${packageName}: pack ${directory} failed — ${packOutcome.error}`);
			for (const t of npmTargets) {
				results.push({
					...base(t),
					success: false,
					status: "failed",
					error: packOutcome.error,
				});
			}
			yield* Effect.logWarning(`  ❌ pack failed — ${npmTargets.length} registry target(s) marked failed`);
			return results;
		}

		const packResult = packOutcome.result;
		const localIntegrity = packResult.integrity;

		// ── Snapshot guard: the built bytes must carry the applied version ─────
		// The version was bumped in the working tree and then built. A package
		// whose build did not pick up the bump would publish a different
		// version than the one reported, so fail every target loudly.
		if (snapshot !== undefined && packResult.version !== version) {
			const reason =
				`built package version ${packResult.version} in ${directory} does not match the snapshot version ` +
				`${version} — the build did not pick up the snapshot bump`;
			yield* Effect.logError(`[publish] ${packageName}: ${reason}`);
			for (const t of npmTargets) {
				results.push({ ...base(t), success: false, status: "failed", error: reason });
			}
			return results;
		}
		yield* Effect.logInfo(
			`  📦 pack: ${packResult.packedSize !== undefined ? humanizeSize(packResult.packedSize) : "sized"} · ${
				packResult.fileCount ?? "?"
			} files · ${packResult.sha256Hex.slice(0, 32)}…`,
		);

		// ── Per-target decision stage ─────────────────────────────────────────
		let publishedCount = 0;
		let skippedIdenticalCount = 0;
		let mismatchCount = 0;
		let failedCount = 0;

		const digestFields = {
			tarballPath: packResult.tarballPath,
			tarballDigest: `sha256:${packResult.sha256Hex}`,
			...(packResult.packedSize !== undefined ? { packedSize: packResult.packedSize } : {}),
			...(packResult.unpackedSize !== undefined ? { unpackedSize: packResult.unpackedSize } : {}),
			...(packResult.fileCount !== undefined ? { fileCount: packResult.fileCount } : {}),
		};

		for (const t of npmTargets) {
			// One line shape for every outcome — see `release/target-line.ts`.
			const line = (outcome: string, extra: Pick<TargetLineInput, "tag" | "auth"> = {}): string =>
				formatTargetLine({ id: t.id, registry: t.registry, outcome, ...extra });
			yield* Effect.logDebug(`[publish] ${packageName} ${directory} → ${t.registry}`);

			// A pnpr workload registry (OPS-143): the publish credential is minted
			// later, right before the PUT, and the paired `_authToken` is the READ
			// credential only. pnpr refuses a workload credential on any read, so
			// a workload entry with no reader cannot get past the integrity probe —
			// fail it here, naming the missing line, instead of as an opaque 401.
			const workloadEntry = findCustomRegistry(t.registry, customRegistries);
			const workload = workloadEntry?.workload ?? null;
			const readGap = workload !== null ? workloadReadGap(t.registry, customRegistries) : null;
			if (readGap !== null) {
				yield* Effect.logError(`[publish] ${t.registry}: cannot publish ${packResult.name} — ${readGap}`);
				yield* Effect.logWarning(line("no-read-credential"));
				results.push({ ...base(t), success: false, status: "failed", error: readGap, ...digestFields });
				failedCount++;
				continue;
			}

			// Auth is set up before the probe, unchanged from the predecessor.
			// The reason has changed: the probe is now an HTTP read that takes its
			// own token, so it no longer needs an npmrc. The ordering is kept
			// anyway because reordering the authentication sequence of a publish
			// pipeline buys tidiness and risks a failure mode discovered in
			// production. Whether the setup can move after the probe is on the
			// post-migration list. A workload registry resolves no token here: its
			// `registry-env` fallback must not stand in for the minted credential.
			const resolvedToken =
				workload === null ? resolveRegistryToken(t.registry, npmToken, ghPkgsToken, customTokens) : null;
			const token = resolvedToken?.token ?? null;

			// Name the missing credential instead of letting it surface as a 403.
			//
			// GitHub Packages needs the workflow's own `secrets.GITHUB_TOKEN`, passed
			// as the `github-token` input.
			//
			// The App installation token is **not** a substitute and never can be:
			// GitHub App tokens are not supported for accessing GitHub Packages,
			// the one exception being the default GitHub Actions token, which is a
			// special kind of App token. Permissions are irrelevant — on
			// `savvy-web/systems` run 30228332922 the same token that resolved the
			// App identity and revoked itself against `api.github.com` was rejected
			// 403 by `npm.pkg.github.com` while holding `packages:write`.
			//
			// Without this, the symptom is four identical "integrity probe failed —
			// status 403" lines that read like a permissions problem on the packages
			// rather than a missing input.
			if (workload === null && token === null && classifyRegistry(t.registry) === "github-packages") {
				const reason =
					"no github-token input — GitHub Packages requires the workflow's secrets.GITHUB_TOKEN. " +
					"GitHub App tokens cannot access GitHub Packages at all, so the App installation token " +
					"this action provisions is not a fallback";
				yield* Effect.logError(`[publish] ${t.registry}: cannot publish ${packResult.name} — ${reason}`);
				yield* Effect.logWarning(line("no-token"));
				results.push({
					...base(t),
					success: false,
					status: "failed",
					error: reason,
					...digestFields,
				});
				failedCount++;
				continue;
			}

			// Bearer on this path: every token that reaches here is an `_authToken`
			// value. The basic (`_auth`) arm exists for the `custom-registries`
			// line shape this action does not yet re-accept — see the
			// `BASIC_AUTH_LINE` rejection in `utils/custom-registries.ts`.
			//
			// One credential, both calls, on purpose: `setupAuth` writes the npmrc
			// key and the probe picks its HTTP scheme from the same value, so the
			// read and the publish cannot authenticate differently against one
			// registry.
			//
			// The exception is a workload registry: its reads carry the reader
			// (still `Redacted`, never declassified) and nothing is written to the
			// npmrc until the minted credential is, right before the PUT — so no
			// read can pick the workload credential up, and the npmrc never holds
			// the reader for that registry.
			const redactedToken = token === null ? null : Redacted.make(token);
			const credential: RegistryCredential | null =
				workload !== null && workloadEntry?.token !== undefined
					? { kind: "token", token: workloadEntry.token }
					: redactedToken === null
						? null
						: { kind: "token", token: redactedToken };
			if (workload === null && credential !== null && resolvedToken !== null) {
				// Name the input that supplies this credential: without it the
				// publish below fails with npm's raw auth error and nothing points
				// back at the workflow configuration.
				yield* publishSvc
					.setupAuth({ registry: t.registry, credential, npmrcPath })
					.pipe(
						Effect.catch((e) =>
							Effect.logWarning(
								`setupAuth failed for ${t.registry}: ${e.message} — the credential comes from ` +
									`${credentialInputHint(resolvedToken.source, t.registry)}; check it, since the publish below ` +
									"runs without it written to the npmrc",
							),
						),
					);
			}

			// ── Snapshot: never-published probe, with THIS target's credential ──
			// `versions` answers `None` for an HTTP 404 and `Some([])` for a
			// package the registry knows that lists no versions (fully
			// unpublished); both are "never published". Any other failure fails
			// the target, because treating an unreadable registry as "never
			// published" silently skips packages that exist. npm also answers 404
			// to an ANONYMOUS read of a private package, so `None` on a restricted
			// target probed without a credential fails too.
			if (snapshot !== undefined) {
				const known = yield* Effect.result(
					registrySvc.versions(packResult.name, {
						registry: t.registry,
						...(credential !== null ? { credential } : {}),
					}),
				);
				if (known._tag === "Failure") {
					const hint = readFailureHint(t.registry, known.failure, { workload: workload !== null });
					const reason =
						`registry lookup failed — ${known.failure.message}${hint !== null ? ` — ${hint}` : ""}; ` +
						'a snapshot never reads an unreadable registry as "never published"';
					yield* Effect.logError(`[publish] ${t.registry}: ${packResult.name} — ${reason}`);
					yield* Effect.logWarning(line("lookup-failed"));
					results.push({ ...base(t), success: false, status: "failed", error: reason, ...digestFields });
					failedCount += 1;
					continue;
				}
				const listed = known.success;
				if (Option.isNone(listed) || listed.value.length === 0) {
					if (Option.isNone(listed) && credential === null && t.access === "restricted") {
						const reason =
							"the registry answered 404 to an anonymous read of a restricted package, which is indistinguishable " +
							"from a private package the probe cannot see; pass npm-token so the never-published check can authenticate";
						yield* Effect.logError(`[publish] ${t.registry}: ${packResult.name} — ${reason}`);
						yield* Effect.logWarning(line("unverifiable"));
						results.push({ ...base(t), success: false, status: "failed", error: reason, ...digestFields });
						failedCount += 1;
						continue;
					}
					yield* Effect.logWarning(
						`[publish] ${packResult.name} has never been published to ${t.registry}; skipped — a first publish ` +
							`under a non-latest tag would also claim latest, so it belongs to the real release`,
					);
					yield* Effect.logInfo(line("skipped (never published)"));
					results.push({
						...base(t),
						success: true,
						status: "skipped",
						skipReason: "never-published",
						...digestFields,
					});
					neverPublishedCount += 1;
					continue;
				}
			}

			const probe = yield* registrySvc
				.version(packResult.name, packResult.version, {
					registry: t.registry,
					...(credential !== null ? { credential } : {}),
				})
				.pipe(
					Effect.map((value) => ({ ok: true as const, value })),
					// Explain the one read failure an operator can fix from the
					// workflow — a custom registry refusing an unauthenticated or
					// under-scoped read — from the typed status, not the message.
					Effect.catch((e) => {
						const hint = readFailureHint(t.registry, e, { workload: workload !== null });
						return Effect.succeed({ ok: false as const, error: hint !== null ? `${e.message} — ${hint}` : e.message });
					}),
				);

			if (!probe.ok) {
				yield* Effect.logError(
					`[publish] ${t.registry}: integrity probe for ${packResult.name}@${packResult.version} failed — ${probe.error}`,
				);
				yield* Effect.logWarning(line("probe-failed"));
				results.push({
					...base(t),
					success: false,
					status: "failed",
					error: probe.error,
					...digestFields,
				});
				failedCount += 1;
				continue;
			}

			if (Option.isNone(probe.value)) {
				if (dryRun) {
					yield* Effect.logInfo(
						line(`dry-run — would publish ${packResult.name}@${packResult.version}`, { tag: tagFor(t) }),
					);
					results.push({ ...base(t), success: true, status: "skipped", skipReason: "dry-run", ...digestFields });
					dryRunCount += 1;
					continue;
				}
				// Not on registry → publish the pre-packed tarball.
				yield* Effect.logDebug(
					`[publish] ${t.registry}: ${packResult.name}@${packResult.version} not on registry; publishing tarball`,
				);

				// Trusted publishing exists only on registry.npmjs.org, but npm 11.5+
				// attempts the `/-/npm/v1/oidc/token/exchange` POST against ANY registry
				// whenever the Actions OIDC env is present (even without --provenance).
				// GitHub Packages 404s it and ignores the configured _authToken; a custom
				// registry (pnpr) 404s it and npm quietly falls back to the token — so
				// offering the env there buys a wasted round trip and a record claiming
				// trusted publishing for an upload the token authenticated. Every
				// non-npm registry publishes with token auth (OIDC env stripped) from the
				// first attempt.
				const tokenOnly = workload !== null || classifyRegistry(t.registry) !== "npm";

				// ── pnpr workload: mint, mask, write — immediately before the PUT ──
				// Once per target, after every read, so the minted credential exists
				// for exactly the one request pnpr accepts it for. No fallback: pnpr
				// answers the reader token's PUT with 403, so substituting it would
				// only trade a clear failure for an opaque one.
				let signingCredential: PublishCredential | null = null;
				if (workload !== null) {
					// The kit mints the job's OIDC token for the audience, masks it,
					// prefixes it inside `@effected/npm` (the JWT is never declassified
					// here) and masks the prefixed value — both masks land before the
					// npmrc write. The result is the publish-only `workload` arm, which no
					// registry read accepts (#534, effected#1064).
					const minted = yield* Effect.result(
						ActionsRegistryCredential.workload({ audience: workload.audience, prefix: PNPR_WORKLOAD_PREFIX }),
					);
					if (minted._tag === "Failure") {
						const reason =
							`could not mint the pnpr workload credential for audience ${workload.audience} — ` +
							`${minted.failure.message}; the publishing job needs \`permissions: id-token: write\``;
						yield* Effect.logError(`[publish] ${t.registry}: cannot publish ${packResult.name} — ${reason}`);
						yield* Effect.logWarning(line("mint-failed"));
						results.push({ ...base(t), success: false, status: "failed", error: reason, ...digestFields });
						failedCount += 1;
						continue;
					}
					if (t.provenance) {
						// The signed publish writes the credential to a private npmrc of
						// its own, so the job's file never holds it.
						signingCredential = minted.success;
					} else {
						const written = yield* Effect.result(
							publishSvc.setupAuth({
								registry: t.registry,
								credential: minted.success,
								npmrcPath,
							}),
						);
						if (written._tag === "Failure") {
							const reason = `could not write the pnpr workload credential to the npmrc — ${written.failure.message}`;
							yield* Effect.logError(`[publish] ${t.registry}: cannot publish ${packResult.name} — ${reason}`);
							yield* Effect.logWarning(line("publish-failed", { tag: tagFor(t) }));
							results.push({ ...base(t), success: false, status: "failed", error: reason, ...digestFields });
							failedCount += 1;
							continue;
						}
					}
				}

				// What the action set up; `observed` joins it once an upload lands (see
				// `PublishAuth`). Stripping the OIDC env, or a runner that
				// never exposed it, leaves only the token; a workload registry's
				// npmrc holds only the minted credential.
				const firstMethod: PublishAuth["method"] =
					workload !== null ? "workload-oidc" : tokenOnly || !oidcOffered ? "token" : "trusted-publishing";
				let auth: PublishAuth = {
					method: firstMethod,
					credential: workload !== null ? "custom-registries" : (resolvedToken?.source ?? null),
					fallback: null,
					observed: null,
				};
				// npm retries a 5xx twice (10s, then 60s), on its own pre-publish
				// packument GET and again on the PUT: about 140s per target before a
				// failure surfaces, which reads as a hung run. A workload credential
				// is minted fresh and pnpr's 5xx on it (e.g. "OIDC provider
				// unavailable") does not clear within a run, so the workload publish
				// fails fast (a signed one runs through pnpm, which does not retry). Other registries keep npm's retries. `withExtraArgs`
				// replaces rather than appends, so the run-wide flags are carried.
				const executor =
					workload !== null
						? publishExecutor.withExtraArgs([...(publishExecutor.extraArgs ?? []), "--fetch-retries=0"])
						: publishExecutor;
				// npm cannot sign for pnpr: it declares the bundle's length in
				// characters and pnpr counts bytes (pnpm/pnpm#19273), so a workload
				// target that declares provenance goes through pnpm. Provenance cannot
				// be added to a version later, so a failure here fails the target and
				// is never retried unsigned.
				let publishOutcome = yield* signingCredential !== null
					? publishSvc
							.publishWithProvenance(packResult.tarballPath, {
								registry: t.registry,
								credential: signingCredential,
								tag: tagFor(t),
								access: t.access,
								pnpmSpec: PNPM_PUBLISH_SPEC,
							})
							.pipe(
								// `observed` is npm's report of how it authenticated; pnpm makes none.
								Effect.map((r) => ({ ok: true as const, provenanceUrl: r.provenanceUrl, observed: null })),
								Effect.catch((e) => Effect.succeed({ ok: false as const, error: e.message })),
							)
					: publishSvc
							.publishTarball(packResult.tarballPath, {
								registry: t.registry,
								access: t.access,
								provenance: t.provenance,
								tokenAuth: tokenOnly,
								executor,
								tag: tagFor(t),
							})
							.pipe(
								Effect.map((r) => ({ ok: true as const, provenanceUrl: r.provenanceUrl, observed: r.auth })),
								Effect.catch((e) => Effect.succeed({ ok: false as const, error: e.message })),
							);

				// Token-auth fallback for the npm registry. Trusted publishing (the OIDC
				// path npm auto-takes) cannot bootstrap a package that has no trusted
				// publisher configured yet — the exchange 404s ("package not found"). When
				// it fails and a token is available, retry once with classic token auth
				// (OIDC env stripped). Once the package exists and trusted publishing is
				// configured, the first attempt succeeds and this retry never fires.
				if (!publishOutcome.ok && !tokenOnly && workload === null && redactedToken !== null) {
					auth = { ...auth, method: "token", fallback: { from: firstMethod, reason: publishOutcome.error } };
					const firstLabel = firstMethod === "trusted-publishing" ? "trusted-publishing" : "token";
					yield* Effect.logWarning(
						`[publish] ${t.registry}: ${firstLabel} publish failed for ${packResult.name}@${packResult.version} ` +
							`(${publishOutcome.error}); ${fallbackCause(firstMethod, packResult.name, t.registry)}`,
					);
					publishOutcome = yield* publishSvc
						.publishTarball(packResult.tarballPath, {
							registry: t.registry,
							access: t.access,
							provenance: false,
							tokenAuth: true,
							executor: publishExecutor,
							tag: tagFor(t),
						})
						.pipe(
							Effect.map((r) => ({ ok: true as const, provenanceUrl: r.provenanceUrl, observed: r.auth })),
							Effect.catch((e) => Effect.succeed({ ok: false as const, error: e.message })),
						);
				}

				if (!publishOutcome.ok) {
					const attempt = signingCredential !== null ? "signed publish through pnpm" : "publishTarball";
					yield* Effect.logError(
						`[publish] ${t.registry}: ${attempt} failed for ${packResult.name}@${packResult.version} — ${publishOutcome.error}`,
					);
					yield* Effect.logWarning(line("publish-failed", { tag: tagFor(t), auth }));
					results.push({
						...base(t),
						success: false,
						status: "failed",
						error: publishOutcome.error,
						auth,
						...digestFields,
					});
					failedCount += 1;
					continue;
				}

				auth = { ...auth, observed: publishOutcome.observed };
				yield* Effect.logInfo(line("published", { tag: tagFor(t), auth }));
				results.push({
					...base(t),
					success: true,
					status: "published",
					auth,
					...digestFields,
					// A plain optional field. It was briefly an `Option`, where a
					// `!== undefined` check would have been ALWAYS TRUE and stamped the
					// Option object into a `string` slot; that shape is gone, so the
					// straightforward check is the correct one again.
					...(publishOutcome.provenanceUrl !== undefined ? { npmProvenanceUrl: publishOutcome.provenanceUrl } : {}),
				});
				publishedCount += 1;
				continue;
			}

			const remoteIntegrity = probe.value.value.integrity;
			if (localIntegrity !== undefined && remoteIntegrity !== undefined && remoteIntegrity === localIntegrity) {
				// Recovery skip — already on registry with identical bytes.
				yield* Effect.logDebug(
					`[publish] ${t.registry}: ${packResult.name}@${packResult.version} already published with identical integrity (digest=${remoteIntegrity}); recovery skip`,
				);
				yield* Effect.logInfo(line("skipped-identical (recovery)"));
				results.push({
					...base(t),
					success: true,
					status: "skipped",
					skipReason: "already-published-identical",
					alreadyPublished: true,
					alreadyPublishedReason: "identical",
					recovery: { localDigest: localIntegrity, remoteDigest: remoteIntegrity },
					...digestFields,
				});
				skippedIdenticalCount += 1;
				continue;
			}

			// The version is occupied and identity cannot be established — either
			// the digests differ, or one side did not report one. Both are fatal for
			// this target: publishing over it would fail, and calling it "identical"
			// without proof would be a lie. Naming which side is missing is what
			// makes the log actionable.
			const localLabel = localIntegrity ?? "<not reported by npm pack>";
			const remoteLabel = remoteIntegrity ?? "<not reported by the registry>";
			yield* Effect.logError(
				`[publish] ${t.registry}: integrity MISMATCH for ${packResult.name}@${packResult.version} (local=${localLabel}, remote=${remoteLabel}); fatal`,
			);
			yield* Effect.logWarning(line("failed-mismatch"));
			results.push({
				...base(t),
				success: false,
				status: "failed",
				error: `integrity mismatch — local ${localLabel} ≠ remote ${remoteLabel}`,
				alreadyPublished: true,
				alreadyPublishedReason: "different",
				recovery: { localDigest: localLabel, remoteDigest: remoteLabel },
				...digestFields,
			});
			mismatchCount += 1;
		}

		// ── One attestation per build directory, shared across successful targets.
		//
		// The tarball is byte-identical for every target in this group, so a
		// single provenance + SBOM attestation pair applies to all of them.
		// Provenance opts in at the package level — if any target in the group
		// requested provenance the whole group attests; if none did, we skip.
		// Failed-mismatch results do not receive the URLs.
		const anySuccess = results.some((r) => r.status === "published" || r.status === "skipped");
		const groupProvenance = npmTargets.some((t) => t.provenance);
		let attestations: AttestationsOutcome = {
			attestationUrl: undefined,
			sbomAttestationUrl: undefined,
			provenanceRecovered: false,
			sbomRecovered: false,
		};
		let attestationsRan = false;
		// Snapshot mode writes no GitHub attestation; npm's own provenance (if
		// the target requested it) is the only one. A dry run writes none either:
		// its results are `skipped`, which counts as success above, so without
		// the guard a rehearsal would sign and upload a real attestation for a
		// tarball no registry received (issue #459).
		if (anySuccess && groupProvenance && snapshot === undefined && !dryRun) {
			attestations = yield* runAttestationsForBuild(
				packageName,
				version,
				groupProvenance,
				packResult.sha256Hex,
				sbomPath,
			);
			attestationsRan = true;
		}

		// Emit the attestation rows beneath the publish targets — one per real URL,
		// never an empty row. The provenance the publish itself signed (npm's, or pnpm's
		// for a workload registry, captured per target) and the action's own attestation are distinct
		// anchors over the same artifact, so both render when present.
		const nativeProvenance = new Map<string, string>();
		for (const { npmProvenanceUrl, target } of results) {
			if (npmProvenanceUrl === undefined) continue;
			const registry = target.registry ?? "";
			nativeProvenance.set(
				npmProvenanceUrl,
				classifyRegistry(registry) === "custom" ? registryHost(registry) : "npm native",
			);
		}
		for (const [url, label] of nativeProvenance) {
			yield* Effect.logInfo(`  🔏 provenance: ${url} (${label})`);
		}
		if (attestations.attestationUrl !== undefined) {
			const reused = attestations.provenanceRecovered ? " — reused" : "";
			yield* Effect.logInfo(`  🔏 provenance: ${attestations.attestationUrl} (action)${reused}`);
		}
		if (attestations.sbomAttestationUrl !== undefined) {
			const reused = attestations.sbomRecovered ? " — reused" : "";
			yield* Effect.logInfo(`  📄 sbom: ${attestations.sbomAttestationUrl}${reused}`);
		}

		// Attach the shared URLs (and the per-package sbomPath, threaded in from
		// runBuildAndSbom) to every successful target's result. `recovered`
		// surfaces only when the per-build attestation step actually ran —
		// undefined when groupProvenance was false (no attestation attempted).
		const enrichedResults = results.map((r) =>
			r.status === "published" || r.status === "skipped"
				? {
						...r,
						attestationUrl: attestations.attestationUrl,
						sbomAttestationUrl: attestations.sbomAttestationUrl,
						...(sbomPath !== null ? { sbomPath } : {}),
						...(attestationsRan
							? {
									recovered: {
										provenance: attestations.provenanceRecovered,
										sbom: attestations.sbomRecovered,
									},
								}
							: {}),
					}
				: r,
		);

		// Render the group's tally honestly: when any target failed to publish or
		// hit a fatal integrity mismatch, the group did not fully succeed. Only
		// non-zero counts appear, so a clean run reads `2 targets published`
		// rather than burying the signal under three zero columns.
		const counts: string[] = [];
		if (publishedCount > 0) counts.push(`${publishedCount} published`);
		if (skippedIdenticalCount > 0) counts.push(`${skippedIdenticalCount} skipped-identical`);
		if (mismatchCount > 0) counts.push(`${mismatchCount} mismatch`);
		if (failedCount > 0) counts.push(`${failedCount} failed`);
		if (neverPublishedCount > 0) counts.push(`${neverPublishedCount} never-published`);
		if (dryRunCount > 0) counts.push(`${dryRunCount} dry-run`);
		const attestNote: string[] = [];
		if (nativeProvenance.size > 0 || attestations.attestationUrl !== undefined) attestNote.push("provenance");
		if (attestations.sbomAttestationUrl !== undefined) attestNote.push("SBOM");
		const summaryParts = [counts.length > 0 ? counts.join(", ") : "no targets"];
		if (attestNote.length > 0) summaryParts.push(attestNote.join(" + "));
		const groupSummary = summaryParts.join(" · ");
		if (mismatchCount > 0 || failedCount > 0) {
			yield* Effect.logWarning(`  ❌ ${groupSummary}`);
		} else {
			yield* Effect.logInfo(`  ✅ ${groupSummary}`);
		}
		return enrichedResults;
	});

// ─── detectReleases ────────────────────────────────────────────────────────────

/**
 * Detect the released / in-scope packages for a publish run — Step 1 of the
 * Phase-3 flow.
 *
 * Prefers the merged-PR file diff; falls back to the commit diff when a PR
 * number is absent or the PR diff yields nothing. Never fails — detection
 * errors yield an empty array.
 *
 * @public
 */
export const detectReleases = (
	args: PublishInputArgs,
): Effect.Effect<
	ReadonlyArray<DetectedRelease>,
	never,
	ActionEnvironment | ChangesetConfig | GitHubCommit | GitHubContent | PullRequest | Repo
> =>
	// No `ActionLogger.step`: this emits one line, and a step holding a single line
	// only adds a fold to click through.
	Effect.gen(function* () {
		let detected: ReadonlyArray<DetectedRelease>;

		if (args.mergedReleasePRNumber !== undefined) {
			yield* Effect.logDebug(`detectReleases: detecting from PR #${args.mergedReleasePRNumber}`);
			detected = yield* detectFromPR(args.mergedReleasePRNumber);
			if (detected.length === 0) {
				yield* Effect.logDebug("detectReleases: PR detection returned nothing, falling back to commit diff");
				detected = yield* detectFromCommit();
			}
		} else {
			yield* Effect.logDebug("detectReleases: detecting from commit diff");
			detected = yield* detectFromCommit();
		}

		yield* Effect.logDebug(`detectReleases: ${detected.length} package(s) detected`);

		// Drop packages whose names match the changeset ignore list so they
		// are fully excluded from Phase-3 publishing, not just from the Phase-1
		// changeset analysis.
		const config = yield* ChangesetConfig;
		const root = process.cwd();
		const kept: DetectedRelease[] = [];
		for (const d of detected) {
			if (yield* config.isIgnored(d.name, root)) continue;
			kept.push(d);
		}
		yield* Effect.logDebug(`detectReleases: ${kept.length} package(s) in scope after ignore filter`);
		yield* Effect.logInfo(`✅ ${kept.length} workspace(s) to release`);
		return kept;
	});

/**
 * Resolve a detected release's `WorkspacePackage`, synthesising a minimal one
 * when discovery cannot find it.
 *
 * @remarks
 * Discovery misses a package that the release removed from the workspace (a
 * deleted monorepo member is the usual case). Both the Build & SBOM gate and
 * the publish step need a `WorkspacePackage` and both had the same eight-line
 * fallback inline; sharing it keeps the synthesised shape identical, which
 * matters because the two now feed the same target resolver.
 *
 * @internal
 */
const resolveWorkspacePackage = (
	discovery: WorkspaceDiscovery["Service"],
	rel: DetectedRelease,
): Effect.Effect<WorkspacePackage> =>
	discovery.getPackage(rel.name).pipe(
		Effect.catch(() =>
			Effect.succeed(
				WorkspacePackage.make({
					name: rel.name,
					version: rel.version,
					path: rel.path,
					packageJsonPath: join(rel.path, "package.json"),
					relativePath: "",
					workspaceRoot: process.cwd(),
				}),
			),
		),
	);

/**
 * Resolve every detected workspace's publish plan, before anything is built.
 *
 * @remarks
 * **Deliberately ahead of the Build &amp; SBOM gate.** Target resolution reads
 * package manifests and nothing else, so it is cheap and cannot fail the run —
 * which means it can happen before the first thing that CAN. Doing it here is
 * what lets an aborted phase still report which workspaces were in flight and
 * what each was going to do. Resolving inside the publish step instead left an
 * aborted run with an empty package list and no way to say what it had
 * intended.
 *
 * The `kind` this produces therefore describes INTENT, not result, and stays
 * correct no matter where the phase later stops.
 *
 * @param detected - The released workspaces, in dependency-first order.
 * @returns One plan entry per workspace, order preserved.
 *
 * @public
 */
export const planWorkspaces = (
	detected: ReadonlyArray<DetectedRelease>,
): Effect.Effect<
	ReadonlyArray<PublishWorkspacePlan>,
	never,
	PublishabilityDetector | WorkspaceDiscovery | FileSystem.FileSystem
> =>
	Effect.gen(function* () {
		const discovery = yield* WorkspaceDiscovery;
		const plan: PublishWorkspacePlan[] = [];
		for (const rel of detected) {
			const wsPkg = yield* resolveWorkspacePackage(discovery, rel);
			const resolved = yield* resolvePublishTargetSpecs(wsPkg, rel.version);
			// INTENT, not result: a target the release filter dropped for this
			// version is still a declared registry target, so a workspace whose
			// targets were ALL filtered stays `github-with-packages`.
			const declared = resolved.targets.length + resolved.releaseFiltered.length;
			plan.push({
				name: rel.name,
				version: rel.version,
				kind: releaseKindOf(declared),
				resolvedPackages: declared,
				// `DetectedRelease.path` stays absolute (SBOM and pack read from it);
				// the wire contract is repo-relative, with the root itself as ".".
				path: relative(process.cwd(), rel.path) || ".",
				baseVersion: rel.baseVersion ?? null,
			});
		}
		return plan;
	});

// ─── runBuildAndSbom ───────────────────────────────────────────────────────────

/**
 * Re-emit a failed build's captured streams so its diagnostics reach the log.
 *
 * @remarks
 * Issue #262. `Run.collect` buffers both streams and the old failure path
 * emitted neither, so a release that failed on a `tsc --noEmit` diagnostic
 * reported only the exit summary — root-causing it meant reproducing the build
 * out of band. Both streams go out because the producing tool decides which one
 * it uses: turbo puts task output on stdout under `--output-logs=full`, while a
 * bare compiler puts diagnostics on stderr.
 *
 * Written with `process.*.write` rather than `Effect.log*` deliberately: the
 * transcript is already formatted (turbo's own grouping and colour), and a
 * per-line log prefix would destroy that. Empty streams write nothing, so a
 * failure with no captured output adds no noise.
 *
 * @internal
 */
const emitBuildTranscript = (stdout: string, stderr: string): Effect.Effect<void> =>
	Effect.sync(() => {
		if (stdout !== "") process.stdout.write(stdout.endsWith("\n") ? stdout : `${stdout}\n`);
		if (stderr !== "") process.stderr.write(stderr.endsWith("\n") ? stderr : `${stderr}\n`);
	});

/**
 * The short failure text carried in {@link BuildSbomResult.buildError}.
 *
 * @remarks
 * This value becomes a **single-line** `::error::` annotation and a field on the
 * publish result, so it stays a summary — the full transcript is
 * {@link emitBuildTranscript}'s job. `stderr` is preferred because that is where
 * a runner reports how the command died; stdout is the fallback for the case
 * that motivated issue #262, where a tool writes everything to stdout and an
 * empty stderr produced the useless bare annotation `ci:build failed —`.
 *
 * @internal
 */
const buildErrorSummary = (stdout: string, stderr: string): string => {
	if (Str.hasNonWhitespace(stderr)) return stderr;
	const tail = stdout.trim();
	if (tail === "") return "ci:build exited non-zero with no captured output";
	const lines = tail.split("\n");
	return lines.length > BUILD_ERROR_SUMMARY_LINES ? lines.slice(-BUILD_ERROR_SUMMARY_LINES).join("\n") : tail;
};

/** How much of a stdout-only failure the summary keeps. See {@link buildErrorSummary}. */
const BUILD_ERROR_SUMMARY_LINES = 20;

/**
 * Result of {@link runCiBuild}.
 *
 * @public
 */
export interface CiBuildResult {
	/** True when `ci:build` exited 0. The verdict is the exit code alone. */
	readonly ok: boolean;
	/** One-line failure summary (see {@link buildErrorSummary}); absent on success. */
	readonly error?: string | undefined;
}

/**
 * Run the workspace's `ci:build` script once.
 *
 * @remarks
 * The build half of {@link runBuildAndSbom}, extracted so the snapshot phase
 * builds exactly as Phase 3 does, with the same argv, the same exit-code
 * verdict and the same failure transcript (issue #262), without generating
 * an SBOM. Never fails: a non-zero exit is a result, and so is a process
 * that could not be spawned at all.
 *
 * @param packageManager - The detected package manager, for the argv.
 * @returns Whether the build succeeded, plus a summary when it did not.
 *
 * @public
 */
export const runCiBuild = (
	packageManager: string,
): Effect.Effect<CiBuildResult, never, ChildProcessSpawner.ChildProcessSpawner> =>
	Effect.gen(function* () {
		const buildArgs = packageManager === "npm" ? ["run", "ci:build"] : ["ci:build"];
		yield* Effect.logDebug(`runCiBuild: ${packageManager} ${buildArgs.join(" ")}`);

		// `Run.collect` treats a non-zero exit as a RESULT, not a failure. The
		// error channel fires only when the process could not be run at all.
		const buildOutcome = yield* Effect.result(Run.collect(ChildProcess.make(packageManager, buildArgs)));
		const build =
			buildOutcome._tag === "Success"
				? {
						success: buildOutcome.success.exitCode === 0,
						error: buildOutcome.success.stderr,
						output: buildOutcome.success.stdout,
					}
				: { success: false, error: buildOutcome.failure.message, output: "" };

		if (build.success) {
			yield* Effect.logDebug(build.output);
			yield* Effect.logInfo("  ✅ ci:build succeeded");
			return { ok: true } satisfies CiBuildResult;
		}
		// Failure is exactly when the captured output is the product (issue
		// #262): turbo writes task diagnostics to STDOUT, so both streams go out.
		yield* emitBuildTranscript(build.output, build.error);
		yield* Effect.logError(`ci:build failed — ${build.error}`);
		return { ok: false, error: buildErrorSummary(build.output, build.error) } satisfies CiBuildResult;
	});

/**
 * Result of {@link runBuildAndSbom} — the Phase-3 Build & SBOM gate.
 *
 * @public
 */
export interface BuildSbomResult {
	/**
	 * True when `ci:build` succeeded.
	 *
	 * @remarks
	 * The caller's fail-fast gate. Deliberately NOT affected by
	 * {@link BuildSbomResult.sbomFailures} — a failed SBOM write costs the
	 * release its SBOM asset, not the release itself.
	 */
	readonly ok: boolean;
	/**
	 * A short summary of why `ci:build` failed — see {@link buildErrorSummary}.
	 *
	 * @remarks
	 * **Not the transcript.** It is rendered as a one-line annotation, so the
	 * captured stdout/stderr go to the job log instead (issue #262).
	 */
	readonly buildError?: string;
	/** Names of packages whose SBOM generation failed. */
	readonly sbomFailures: ReadonlyArray<string>;
	/**
	 * Names of packages for which no SBOM was generated **by design** — they
	 * resolved no publish targets, so they are `github-release` kind.
	 *
	 * @remarks
	 * Distinct from {@link BuildSbomResult.sbomFailures} in the way that
	 * matters: a skip is the correct outcome, a failure is not. Carried on the
	 * result rather than only logged so a caller can say "0 SBOMs, 2 skipped"
	 * instead of leaving a reader to infer why the count is zero.
	 */
	readonly sbomSkipped: ReadonlyArray<string>;
	/** Number of in-scope packages. */
	readonly packageCount: number;
	/**
	 * Per-package on-disk path of the saved CycloneDX SBOM JSON. The release
	 * step uploads this file as a release asset; absent entries indicate the
	 * SBOM was generated but not saved to disk (saving failed non-fatally).
	 * Keyed by package name.
	 */
	readonly sbomPaths: ReadonlyMap<string, string>;
}

/**
 * Build all in-scope packages and generate each one's SBOM — Step 3 of the
 * Phase-3 flow and its fail-fast gate.
 *
 * @remarks
 * Runs `ci:build` once, then assembles a BOM per package. The caller must
 * abort the phase (skip publish and releases) when `ok` is `false`.
 *
 * **`sbomFailures` can now only be populated by a failed disk write.**
 * `Sbom.generate` and `Sbom.toJson` are **total** — assembling and serializing
 * an owned model over validated values has nothing to fail at — so the
 * predecessor's `SbomError` generation channel is gone along with the package
 * that raised it. `Sbom.write` is the one fallible member, and it stays
 * non-fatal exactly as the predecessor's `save` did — so a write failure names
 * the package in `sbomFailures` and leaves `ok` **true**. Only a failed
 * `ci:build` sets `ok` to `false`.
 *
 * @public
 */
export const runBuildAndSbom = (
	detected: ReadonlyArray<DetectedRelease>,
	args: PublishInputArgs,
): Effect.Effect<
	BuildSbomResult,
	never,
	| ActionLogger
	| ChildProcessSpawner.ChildProcessSpawner
	| FileSystem.FileSystem
	| PublishabilityDetector
	| WorkspaceDiscovery
> =>
	Effect.gen(function* () {
		const discovery = yield* WorkspaceDiscovery;

		return yield* (yield* ActionLogger).step(
			"Build & SBOM",
			Effect.gen(function* () {
				// ── Build (ci:build, once) ─────────────────────────────────────────
				const build = yield* runCiBuild(args.packageManager);
				if (!build.ok) {
					yield* Effect.logWarning("  ❌ aborted — build failed");
					return {
						ok: false,
						buildError: build.error ?? "ci:build failed",
						sbomFailures: [],
						sbomSkipped: [],
						packageCount: detected.length,
						sbomPaths: new Map<string, string>(),
					} satisfies BuildSbomResult;
				}

				// ── SBOM generation (per package) ──────────────────────────────────
				const sbomFailures: string[] = [];
				const sbomSkipped: string[] = [];
				const sbomFiltered: string[] = [];
				const sbomPaths = new Map<string, string>();

				for (const rel of detected) {
					const wsPkg = yield* resolveWorkspacePackage(discovery, rel);

					// An SBOM describes a distributed artifact. A package that resolves
					// no publish targets has none — no tarball is packed, and the
					// release-asset upload is per-target, so the document written here
					// was never attached to anything. Generating it anyway cost a stray
					// `<unscoped>.sbom.json` in the package directory and a log line
					// announcing an artifact that went nowhere.
					//
					// Resolved through the SAME function the publish step uses, so the
					// set of packages skipped here is exactly the set that publishes
					// nothing.
					const resolved = yield* resolvePublishTargetSpecs(wsPkg, rel.version);
					if (resolved.targets.length === 0) {
						sbomSkipped.push(rel.name);
						// Two different reasons for the same empty list. A workspace that
						// declares a registry whose every target excludes this version is
						// NOT "GitHub release only" — it is still `github-with-packages`,
						// it just publishes nothing at this version.
						const filtered = resolved.releaseFiltered.length > 0;
						if (filtered) sbomFiltered.push(rel.name);
						const why = filtered
							? `every target excluded by releases for ${rel.version}`
							: releaseKindLabel("github-only");
						yield* Effect.logInfo(`  \u{1F3F7}\uFE0F sbom · ${rel.name}: skipped — ${why}, no artifact to describe`);
						continue;
					}

					// Save the SBOM under the package's own directory as
					// <unscoped>.sbom.json — the same naming convention runReleases
					// uploads with, and per-package because the SBOM describes the
					// package, not a particular registry target.
					const sbomDestPath = join(wsPkg.path, `${wsPkg.unscopedName}.sbom.json`);

					yield* Effect.logDebug(`runBuildAndSbom: generating SBOM for ${rel.name}@${rel.version}`);
					const document = Sbom.generate({
						root: SbomMetadataSource.componentFor({ name: rel.name, version: rel.version }),
						components: Object.entries(wsPkg.dependencies).map(([name, specifier]) =>
							SbomMetadataSource.componentFor({ name, version: specifier }),
						),
					});
					yield* Effect.logDebug(`generated CycloneDX BOM:\n${Sbom.toJson(document)}`);

					// Persist to disk so runReleases can attach the SBOM as a release
					// asset. Write failures are non-fatal — a warning, and no asset to
					// upload — but they ARE the only thing that can put a package in
					// `sbomFailures` now.
					const written = yield* Effect.result(Sbom.write(document, sbomDestPath));
					if (written._tag === "Success") {
						sbomPaths.set(rel.name, sbomDestPath);
						yield* Effect.logInfo(`  📄 sbom · ${rel.name}: ${document.components.length} component(s)`);
					} else {
						sbomFailures.push(rel.name);
						yield* Effect.logWarning(
							`  📄 sbom · ${rel.name}: write failed at ${sbomDestPath} — ${written.failure.message}; release asset will be skipped`,
						);
					}
				}

				// Name both kinds in the one line a reader actually sees. A wave of
				// only tracking packages otherwise closed on `2 package(s) ready`
				// with no hint that nothing was packed.
				// A fully release-filtered workspace is still `github-with-packages`,
				// so it is named on its own rather than folded into the GitHub-only
				// count it would otherwise inflate.
				const kinds = tallyReleaseKinds(
					detected
						.filter((rel) => !sbomFiltered.includes(rel.name))
						.map((rel) => (sbomSkipped.includes(rel.name) ? 0 : 1)),
				);
				yield* Effect.logInfo(
					`  ✅ ${detected.length} workspace(s) ready — ${kinds.registry} registry, ` +
						`${kinds.githubRelease} ${releaseKindLabel("github-only")}` +
						(sbomFiltered.length > 0 ? `, ${sbomFiltered.length} excluded by releases` : ""),
				);
				// `ok: true` — an SBOM WRITE failure is not a release-blocking event.
				//
				// This used to be `sbomFailures.length === 0`, which contradicted both
				// the remark on this function and the warning above it ("release asset
				// will be skipped"): `runPublishing` treats `!ok` as a fail-fast gate,
				// so an unwritable package directory aborted Phase 3 entirely and
				// failed the workflow for a release whose build had succeeded.
				//
				// `ok` now means what the field says it means — `ci:build` succeeded —
				// and `sbomFailures` is informational, naming the packages that will
				// have no SBOM asset attached.
				return {
					ok: true,
					sbomFailures,
					sbomSkipped,
					packageCount: detected.length,
					sbomPaths,
				} satisfies BuildSbomResult;
			}),
		);
	});

// ─── runPublishTargets ─────────────────────────────────────────────────────────

/**
 * Resolve publish targets for the detected packages, order them
 * topologically, and publish each to its registries — Step 4 of the Phase-3
 * flow.
 *
 * @remarks
 * Accumulates per-package / per-target errors into the returned
 * `PublishPackagesResult` (one failure does not abort the batch). The build
 * and detection that `runPublish` previously did internally are now Steps 3
 * and 1, performed by {@link runBuildAndSbom} and {@link detectReleases}.
 *
 * @public
 */
export const runPublishTargets = (
	detected: ReadonlyArray<DetectedRelease>,
	// `PublishInputArgs` is gone from this signature. Its only contribution was
	// `packageManager`, threaded down to pick the npm executor — a decision the
	// kit moved onto `NpmExecutor` (see `NPM_EXECUTOR` above), which is a
	// constant of this module rather than an input. `normalize-package-manager`
	// died with it; this was its last consumer.
	// Per-package on-disk path of the saved SBOM JSON. Populated by
	// `runBuildAndSbom` and threaded through so `publishDirectoryGroup` can
	// stamp it onto every successful target's result for the release-asset
	// upload step in `runReleases`. Absent entries omit the field — no SBOM
	// means no SBOM asset.
	sbomPaths: ReadonlyMap<string, string> = new Map(),
	// The parsed `custom-registries` input, handed down from the decoded
	// `Inputs` record by `steps/publishing.ts` — the wiring whose absence was
	// issue #215. Tokens stay `Redacted` until the declassification below.
	customRegistries: ReadonlyArray<CustomRegistryAuth> = [],
	// Snapshot mode (the `snapshot` phase). Absent for Phase 3, which is then
	// unchanged — see `SnapshotPublishOptions`.
	snapshot?: SnapshotPublishOptions,
	// Phase 3's `dry-run` (issue #459): pack and probe every target, record it
	// `skipped`/`dry-run`, and never upload or attest. A snapshot carries its
	// own `dryRun`; either one rehearses.
	options: { readonly dryRun?: boolean } = {},
): Effect.Effect<
	PublishPackagesResult,
	Config.ConfigError,
	PublishServices | ActionState | PublishabilityDetector | WorkspaceDiscovery | FileSystem.FileSystem
> =>
	Effect.gen(function* () {
		const discovery = yield* WorkspaceDiscovery;
		const state = yield* ActionState;
		const outputs = yield* ActionOutputs;

		// ── Resolve registry tokens once ───────────────────────────────────────
		// Masked here rather than inside `setupAuth`: the kit's `setupAuth` takes
		// a `Redacted` and states that masking in the CI log is the caller's job.
		// Once at resolution, not once per target — masking is idempotent, but a
		// workflow command per call is noise.
		// `ActionInput.string` treats an absent input AND an empty one as missing
		// data — the runner writes `""` for an unsupplied input — so `Config.option`
		// already yields `none` for both. The `!== ""` guard is therefore belt-and-
		// braces rather than load-bearing; kept because it costs nothing and states
		// the intent at the call site.
		const npmTokenOpt = yield* ActionInput.string("npm-token").pipe(Config.option);
		const npmToken: string | null = Option.isSome(npmTokenOpt) && npmTokenOpt.value !== "" ? npmTokenOpt.value : null;
		if (npmToken !== null) yield* outputs.setSecret(npmToken);

		const ghPkgsTokenOpt = yield* state
			.getOptional(STATE_KEYS.githubPackagesToken, GithubPackagesTokenState)
			.pipe(Effect.catch(() => Effect.succeed(Option.none<GithubPackagesTokenState>())));
		const ghPkgsToken: string | null =
			Option.isSome(ghPkgsTokenOpt) && ghPkgsTokenOpt.value.token !== "" ? ghPkgsTokenOpt.value.token : null;
		if (ghPkgsToken !== null) yield* outputs.setSecret(ghPkgsToken);

		// Custom-registry tokens, declassified ONCE, through the `Secret` seam —
		// `forSigning` masks before returning plaintext, so each token is
		// registered with the runner's log filter before any plaintext copy
		// exists in this scope (the same mask-at-resolution rule the two tokens
		// above follow via `setSecret`). No process-environment bridge: the
		// value reaches npm only through `PackagePublish.setupAuth`'s npmrc
		// write, keyed for `resolveRegistryToken` by the parse-normalized registry URL.
		//
		// A pnpr workload entry (OPS-143) is not declassified at all: its
		// `_authToken` is the read credential, and reads take the `Redacted`
		// value, so it is only masked. Leaving it out of `customTokens` is what
		// keeps it out of every npmrc — the workload credential minted per
		// target is the only token written for that registry.
		const customTokens = new Map<string, string>();
		for (const entry of customRegistries) {
			if (entry.token === undefined) continue;
			if (entry.workload !== undefined) {
				yield* Secret.mask(entry.token);
				continue;
			}
			customTokens.set(entry.registry, yield* Secret.forSigning(entry.token));
		}

		// Resolved through `ActionEnvironment` rather than `userNpmrcPath()`'s
		// ambient-`process.env` default, so a test layer controls the answer.
		// `getOptional` treats empty as absent, exactly as the helper does.
		const environment = yield* ActionEnvironment;
		const userconfig = yield* environment.getOptional("NPM_CONFIG_USERCONFIG");
		const npmrcPath = userNpmrcPath(Option.isSome(userconfig) ? { NPM_CONFIG_USERCONFIG: userconfig.value } : {});
		const runnerTemp = yield* environment.getOptional("RUNNER_TEMP");
		const publishExecutor = npmPublishExecutor(
			npmPrefixDir(Option.isSome(runnerTemp) ? { RUNNER_TEMP: runnerTemp.value } : {}),
		);

		if (detected.length === 0) {
			return {
				success: true,
				packages: [],
				totalPackages: 0,
				successfulPackages: 0,
				totalTargets: 0,
				successfulTargets: 0,
			} satisfies PublishPackagesResult;
		}

		// ── Resolve publish targets ────────────────────────────────────────────
		yield* Effect.logDebug("runPublishTargets: resolving publish targets");

		interface PkgEntry {
			readonly version: string;
			readonly targets: ReadonlyArray<TargetSpec>;
			readonly releaseFiltered: ReadonlyArray<TargetSpec>;
			/** Set when the targets cannot be resolved safely (unbound directory, unknown channel). */
			readonly targetError?: PublishTargetBindingError | ReleaseChannelError;
			readonly declared: ReadonlyArray<TargetSpec>;
		}
		const targetsByPackage = new Map<string, PkgEntry>();

		for (const rel of detected) {
			const wsPkg = yield* resolveWorkspacePackage(discovery, rel);

			// One call, shared with the Build & SBOM gate. Detection, the JSR
			// filter and the private-built-`package.json` filter all live in
			// `resolvePublishTargetSpecs` so Step 3 and Step 4 cannot disagree
			// about which packages are registry packages — the disagreement that
			// had Step 3 writing an SBOM for a package Step 4 then published
			// nowhere.
			const resolved = yield* resolvePublishTargetSpecs(wsPkg, rel.version);

			for (const registry of resolved.jsrSkipped) {
				yield* Effect.logWarning(
					`runPublishTargets: skipping JSR target ${registry} for ${rel.name} — JSR publishing is not yet supported`,
				);
			}
			for (const directory of resolved.privateSkipped) {
				yield* Effect.logInfo(`⏭ ${rel.name} · ${basename(directory)} — package.json is private, not a publish target`);
			}

			for (const t of resolved.releaseFiltered) {
				yield* Effect.logInfo(
					`⏭ ${rel.name} · ${t.id !== null ? `${t.id} · ` : ""}${registryHost(t.registry)} — releases: ${t.releases} excludes ${rel.version}`,
				);
			}

			if (resolved.targetError !== undefined) {
				yield* Effect.logError(resolved.targetError.message);
			}

			targetsByPackage.set(rel.name, {
				version: rel.version,
				targets: resolved.targets,
				releaseFiltered: resolved.releaseFiltered,
				declared: resolved.declared,
				...(resolved.targetError !== undefined ? { targetError: resolved.targetError } : {}),
			});

			// Name the kind, not just the count. `0 target(s)` alone reads as a
			// resolution failure; `GitHub release only` says it is the design.
			yield* Effect.logDebug(
				`runPublishTargets: ${rel.name}@${rel.version}: ${resolved.targets.length} target(s) ` +
					`(${releaseKindLabel(releaseKindOf(resolved.targets.length))})` +
					(resolved.jsrSkipped.length > 0 ? ` (${resolved.jsrSkipped.length} JSR skipped)` : "") +
					(resolved.privateSkipped.length > 0 ? ` (${resolved.privateSkipped.length} private skipped)` : ""),
			);
		}

		// ── Topological ordering ───────────────────────────────────────────────
		yield* Effect.logDebug("runPublishTargets: sorting packages topologically");

		// Dependency-first order via the shared helper (keeps only the released
		// packages, falls back to detection order on a cyclic graph). The Phase-3
		// orchestrator already sorts `detected`, so this is idempotent here.
		const sortedNames = yield* sortReleasesTopologically(detected.map((r) => r.name));

		// ── Publish each package (accumulate errors) ───────────────────────────
		const totalTargets = [...targetsByPackage.values()].reduce((sum, p) => sum + p.targets.length, 0);
		yield* Effect.logDebug(
			`runPublishTargets: publishing ${sortedNames.length} package(s), ${totalTargets} total target(s)`,
		);

		// `Effect.partition` is the accumulator: it runs every element and returns
		// `[successes, failures]` (Effect 4.0.0 order; the release candidates
		// returned the reverse). It never fails, so one package's failure cannot
		// abort the batch. It also loses item attribution, which
		// `Effect.mapError` restores by naming the package inside the failing
		// branch.
		const [successes, failures] = yield* Effect.partition(sortedNames, (name) =>
			Effect.gen(function* () {
				const pkgEntry = targetsByPackage.get(name);
				if (pkgEntry === undefined) {
					yield* Effect.logWarning(`runPublishTargets: no target info for ${name}, skipping`);
					return null;
				}

				const { version, targets, releaseFiltered, targetError, declared } = pkgEntry;
				yield* Effect.logDebug(`runPublishTargets: publishing ${name}@${version}`);

				// The targets could not be resolved safely: the built bytes are not the
				// release artifact (detection picked a directory `dist/prod/targets.json`
				// does not bind), or a target declares an unknown `releases` channel.
				// Nothing for this workspace may publish, but only THIS workspace fails:
				// the error is recorded per declared target and the batch carries on.
				if (targetError !== undefined) {
					return {
						name,
						version,
						targets: declared.map((t) => ({
							target: toLegacyTarget(t, "npm", t.distTag),
							success: false,
							status: "failed",
							error: targetError.message,
						})),
					} satisfies PackagePublishResult;
				}

				// A target whose `releases` channel excludes this version is a
				// SUCCESSFUL skip: no pack, no registry call, no failure.
				const filteredResults: TargetPublishResult[] = releaseFiltered.map((t) => ({
					target: toLegacyTarget(t, "npm", t.distTag),
					targetRef: refOf(t),
					success: true,
					status: "skipped",
					skipReason: "filtered-by-releases",
				}));

				if (targets.length === 0) {
					yield* Effect.logDebug(
						filteredResults.length > 0
							? `runPublishTargets: ${name} has ${filteredResults.length} target(s), none receive ${version}`
							: `runPublishTargets: ${name} has no publish targets (version-only)`,
					);
					return { name, version, targets: filteredResults } satisfies PackagePublishResult;
				}

				// Group targets by build directory so each unique directory packs
				// once and the resulting tarball is reused across every target
				// sharing it (pack-once / publish-tarball flow).
				const groups = new Map<string, TargetSpec[]>();
				for (const t of targets) {
					const arr = groups.get(t.directory);
					if (arr === undefined) groups.set(t.directory, [t]);
					else arr.push(t);
				}

				const targetResults: TargetPublishResult[] = [];
				const sbomPathForPackage = sbomPaths.get(name) ?? null;

				for (const [directory, groupTargets] of groups) {
					// Single-group packages (the common npm+github-collapsed case) read
					// `Publish · @scope/pkg@1.2.3`; only a package split across distinct
					// byte-groups disambiguates with the group id (e.g. `· github`).
					const groupSuffix = groups.size > 1 ? ` · ${getGroupId(directory)}` : "";
					const groupResults = yield* (yield* ActionLogger).step(
						`Publish · ${name}@${version}${groupSuffix}`,
						publishDirectoryGroup(
							name,
							version,
							directory,
							groupTargets,
							npmToken,
							ghPkgsToken,
							customTokens,
							customRegistries,
							npmrcPath,
							publishExecutor,
							sbomPathForPackage,
							snapshot,
							snapshot?.dryRun === true || options.dryRun === true,
						),
					);
					targetResults.push(...groupResults);
				}

				return { name, version, targets: [...targetResults, ...filteredResults] } satisfies PackagePublishResult;
			}).pipe(Effect.mapError((error: never) => ({ item: name, error }))),
		);

		// ── Assemble PublishPackagesResult ─────────────────────────────────────
		const packages: PackagePublishResult[] = [];
		let successfulPackages = 0;
		let successfulTargets = 0;

		for (const result of successes) {
			if (result === null) continue;
			packages.push(result);
			// A target counts as successful for the abort check when it
			// either published (`status: "published"`) or recovered
			// (`status: "skipped"` with `skipReason: "already-published-identical"`).
			// `success: true` already covers both branches; failed targets are
			// `success: false`.
			const allTargetsOk = result.targets.length === 0 || result.targets.every((t) => t.success);
			if (allTargetsOk) {
				successfulPackages++;
			}
			// A release-filtered target is `success: true` but was never attempted;
			// `totalTargets` leaves it out, so the tally must too, or it reads "2/1".
			successfulTargets += result.targets.filter((t) => t.success && t.skipReason !== "filtered-by-releases").length;
		}

		// UNREACHABLE TODAY, and kept on purpose. `publishDirectoryGroup` catches
		// every failure into a `status: "failed"` result, so the partitioned `E` is
		// `never` and this loop cannot run — which was equally true of the
		// predecessor's `ErrorAccumulator` branch; no test ever exercised it. It
		// stays as the landing site for the moment any step inside stops catching,
		// because deleting it would turn that future failure into an abort of the
		// whole batch instead of one package's failed entry. `String(error)` rather
		// than an `instanceof` narrowing, because `never` has no prototype to test.
		for (const { item: name, error } of failures) {
			const message = String(error);
			yield* Effect.logError(`runPublishTargets: publishing ${name} failed — ${message}`);
			const version = targetsByPackage.get(name)?.version ?? "unknown";
			packages.push({
				name,
				version,
				targets: [
					{
						target: {
							// The workspace name is the best available answer here: this is
							// the synthetic target for a package whose publish threw before
							// any real target result existed, so no per-target name was ever
							// resolved.
							name,
							protocol: "npm" as const,
							registry: null,
							directory: "",
							access: "restricted" as const,
							provenance: false,
							tag: snapshot?.tag ?? "latest",
							tokenEnv: null,
						},
						success: false,
						error: message,
					},
				],
			});
		}

		const allSuccess = successfulPackages === targetsByPackage.size;

		return {
			success: allSuccess,
			packages,
			totalPackages: targetsByPackage.size,
			successfulPackages,
			totalTargets,
			successfulTargets,
		} satisfies PublishPackagesResult;
	});

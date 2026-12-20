/**
 * Unit tests for the Phase-3 publish flow.
 *
 * Covers the three functions that replaced the former `runPublish`:
 *
 *  - `detectReleases`    — detection from a merged PR / commit diff.
 *  - `runBuildAndSbom`   — the build-and-SBOM gate.
 *  - `runPublishTargets` — target resolution, topo-sort, and publishing.
 *
 * Everything is provided through kit test seams; no real filesystem (except
 * temp files), registry, subprocess, GitHub API or Sigstore traffic is
 * exercised. Unstubbed kit members **die** rather than answering, so a test
 * that goes red because something was never scripted is a finding.
 */

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NodeServices } from "@effect/platform-node";
import { describe, expect, it, vi } from "@effect/vitest";
import { ScriptedSpawner } from "@effected/commands";
import type { AttestationShape } from "@effected/github";
import {
	Attestation,
	AttestationListEntry,
	AttestationRecord,
	CommitFile,
	CommitSummary,
	GitHubCommit,
	GitHubContent,
	PullRequest,
	PullRequestInfo,
	Repo,
	RepoRef,
} from "@effected/github";
import {
	ActionEnvironment,
	ActionInput,
	ActionLogger,
	ActionOutputs,
	ActionState,
	OidcTokenError,
	OidcTokenIssuer,
} from "@effected/github-actions";
import { MemoryFileSystem } from "@effected/memfs";
import type {
	PackagePublishShape,
	ProvenancePublishOptions,
	PublishAuthPath,
	PublishOptions,
	RegistryTarget,
} from "@effected/npm";
import { NpmRegistry, PackagePublish, PackedTarball, PublishError, RegistryReadError } from "@effected/npm";
import { SIGSTORE_BUNDLE_V0_3_MEDIA_TYPE, SigstoreBundle, SigstoreSigner } from "@effected/sbom";
import { PublishTarget, PublishabilityDetector, WorkspaceDiscovery, WorkspacePackage } from "@effected/workspaces";
import { SilkPublishability } from "@savvy-web/silk-engine";
import { ConfigProvider, Effect, Layer, Logger, Option, Redacted } from "effect";
import { ChangesetConfig } from "../../../src/release/changeset-config.js";
import type { BuildSbomResult, DetectedRelease, PublishInputArgs } from "../../../src/release/publish.js";
import {
	PNPM_PUBLISH_SPEC,
	detectReleases,
	planWorkspaces,
	runBuildAndSbom,
	runCiBuild,
	runPublishTargets,
	userNpmrcPath,
} from "../../../src/release/publish.js";
import type { PublishPackagesResult } from "../../../src/release/types.js";
import type { CustomRegistryAuth } from "../../../src/utils/custom-registries.js";
import { matchesIgnorePattern } from "../../../src/utils/detect-repo-type.js";

// ─── Test helpers ─────────────────────────────────────────────────────────────

/**
 * Run an async effect-based operation with the process cwd temporarily changed.
 *
 * Restores the cwd even if the promise rejects.
 */
async function runInCwd<T>(cwd: string, fn: () => Promise<T>): Promise<T> {
	const savedCwd = process.cwd();
	process.chdir(cwd);
	try {
		return await fn();
	} finally {
		process.chdir(savedCwd);
	}
}

/** Build a minimal WorkspacePackage for tests. */
const makeWsPkg = (name: string, version = "1.0.0", path = `/tmp/test/${name}`): WorkspacePackage =>
	WorkspacePackage.make({
		name,
		version,
		path,
		packageJsonPath: `${path}/package.json`,
		relativePath: name,
		workspaceRoot: "/tmp/test",
	});

/** Build a minimal npm PublishTarget. */
const makeNpmTarget = (name: string, directory = "/tmp/dist"): PublishTarget =>
	new PublishTarget({
		name,
		registry: "https://registry.npmjs.org/",
		directory,
		access: "public",
		provenance: false,
	});

/** Build a `DetectedRelease` for tests (the decoupled detection result). */
const makeDetected = (name: string, version = "1.0.0", path = `/tmp/test/${name}`): DetectedRelease => ({
	name,
	version,
	path,
});

/** Build a WorkspaceDiscovery test layer returning the given packages. */
const makeWorkspaceDiscoveryLayer = (packages: WorkspacePackage[]): Layer.Layer<WorkspaceDiscovery> =>
	Layer.succeed(WorkspaceDiscovery, {
		info: () => Effect.die(new Error("info() not stubbed")),
		listPackages: () => Effect.succeed(packages as ReadonlyArray<WorkspacePackage>),
		getPackage: (name: string) => {
			const found = packages.find((p) => p.name === name);
			if (!found) return Effect.die(new Error(`Package not found: ${name}`));
			return Effect.succeed(found);
		},
		importerMap: () =>
			Effect.succeed(new Map(packages.map((p) => [p.relativePath, p])) as ReadonlyMap<string, WorkspacePackage>),
		resolveFile: () => Effect.succeed(Option.none()),
		resolveFiles: () => Effect.succeed([] as ReadonlyArray<WorkspacePackage>),
		refresh: () => Effect.void,
		infoIn: () => Effect.die(new Error("infoIn() not stubbed")),
		listPackagesIn: () => Effect.die(new Error("listPackagesIn() not stubbed")),
		refreshIn: () => Effect.void,
	});

/** Build a PublishabilityDetector test layer returning targets per package name. */
const makePublishabilityLayer = (targetsByName: Map<string, PublishTarget[]>): Layer.Layer<PublishabilityDetector> =>
	Layer.succeed(PublishabilityDetector, {
		detect: (pkg: WorkspacePackage) =>
			Effect.succeed((targetsByName.get(pkg.name) ?? []) as ReadonlyArray<PublishTarget>),
	});

const repoLayer = Layer.succeed(Repo, RepoRef.make({ owner: "test-owner", repo: "test-repo" }));

/** A minimal merged release PR. `headSha`/`baseSha` are required fields. */
const prInfo = (number: number, baseSha: string): PullRequestInfo =>
	PullRequestInfo.make({
		number,
		nodeId: `PR_node_${number}`,
		url: `https://github.com/test-owner/test-repo/pull/${number}`,
		title: `Release PR #${number}`,
		state: "closed",
		head: "changeset-release/main",
		headSha: "head-sha-abc",
		base: "main",
		baseSha,
		draft: false,
		merged: true,
		mergedAt: Option.none(),
		mergeCommitSha: "merge-sha",
	});

/**
 * A `GitHubContent` double answering base-branch file text, keyed by
 * `` `${ref}:${path}` ``.
 */
const makeContentLayer = (files: ReadonlyMap<string, string>): Layer.Layer<GitHubContent> =>
	GitHubContent.layerTest({
		getFileOption: (path, options) => {
			const found = files.get(`${options?.ref ?? ""}:${path}`);
			return Effect.succeed(found === undefined ? Option.none() : Option.some(found));
		},
	});

/**
 * Build test layers that simulate `detectFromPR` responses.
 *
 * @remarks
 * Entirely on `PullRequest` now. This helper used to drive
 * `GitHubClient.layerFixture` against two raw routes, because `listFiles`
 * dropped each file's `status` and `PullRequestInfo` had no base sha. Both are
 * first-class fields, so the double is the resource service.
 */
const makeLayerForPR = (
	prNumber: number,
	packages: Array<{ name: string; newVersion: string; oldVersion: string; filename: string }>,
): { layer: Layer.Layer<GitHubCommit | GitHubContent | PullRequest | Repo>; tmpCwd: string } => {
	const tmpCwd = join(tmpdir(), `silk-publish-test-${prNumber}-${Date.now()}`);
	mkdirSync(tmpCwd, { recursive: true });

	const baseSha = "base-sha-abc";
	const contentFiles = new Map<string, string>();

	const files = packages.map((pkg) => {
		const dir = join(tmpCwd, ...pkg.filename.split("/").slice(0, -1));
		mkdirSync(dir, { recursive: true });
		writeFileSync(join(tmpCwd, pkg.filename), JSON.stringify({ name: pkg.name, version: pkg.newVersion }));
		contentFiles.set(`${baseSha}:${pkg.filename}`, JSON.stringify({ name: pkg.name, version: pkg.oldVersion }));
		return CommitFile.make({ path: pkg.filename, status: "modified", additions: 1, deletions: 1 });
	});

	return {
		layer: Layer.mergeAll(
			PullRequest.layerTest({
				listFiles: () => Effect.succeed(files),
				get: () => Effect.succeed(prInfo(prNumber, baseSha)),
			}),
			makeContentLayer(contentFiles),
			// `detectReleases` falls back to `detectFromCommit` when the PR path
			// detects nothing, so `GitHubCommit.get` IS reached. It answers a ROOT
			// commit — no parents — which is the honest "nothing to diff against"
			// and makes the fallback return empty rather than inventing a base.
			// `changedFiles` is left unstubbed on purpose: reaching it would mean
			// the early return did not fire, and that should die loudly.
			GitHubCommit.layerTest({
				get: (ref) =>
					Effect.succeed(
						CommitSummary.make({
							sha: ref,
							message: "root",
							author: "Test Author",
							url: `https://github.com/test-owner/test-repo/commit/${ref}`,
							parents: [],
						}),
					),
			}),
			repoLayer,
		),
		tmpCwd,
	};
};

/**
 * Build test layers that simulate `detectFromCommit` responses.
 *
 * @remarks
 * `changedFiles` comes from `GitHubCommit` (which paginates by file); the
 * parent sha comes from a typed route, because `CommitSummary` has no
 * `parents`.
 */
const makeLayerForCommit = (
	sha: string,
	baseSha: string,
	pkg: { name: string; newVersion: string; oldVersion: string; filename: string },
): { layer: Layer.Layer<GitHubCommit | GitHubContent | PullRequest | Repo>; tmpCwd: string } => {
	const tmpCwd = join(tmpdir(), `silk-publish-commit-test-${sha}-${Date.now()}`);
	const dir = join(tmpCwd, ...pkg.filename.split("/").slice(0, -1));
	mkdirSync(dir, { recursive: true });
	writeFileSync(join(tmpCwd, pkg.filename), JSON.stringify({ name: pkg.name, version: pkg.newVersion }));

	const contentFiles = new Map([
		[`${baseSha}:${pkg.filename}`, JSON.stringify({ name: pkg.name, version: pkg.oldVersion })],
	]);

	return {
		layer: Layer.mergeAll(
			GitHubCommit.layerTest({
				// `parents` is a required field on `CommitSummary` now, and its first
				// entry is the base the diff is taken against. This used to need a raw
				// `GET /repos/{owner}/{repo}/commits/{ref}` route.
				get: (ref) =>
					Effect.succeed(
						CommitSummary.make({
							sha: ref,
							message: "chore: release",
							author: "Test Author",
							url: `https://github.com/test-owner/test-repo/commit/${ref}`,
							parents: [baseSha],
						}),
					),
				changedFiles: () =>
					Effect.succeed([CommitFile.make({ path: pkg.filename, status: "modified", additions: 1, deletions: 1 })]),
			}),
			makeContentLayer(contentFiles),
			// The commit path passes `mergedReleasePRNumber: undefined`, so
			// `detectFromPR` is never invoked — a double whose members all die is
			// the correct stand-in, and a call would be the finding.
			PullRequest.layerTest(),
			repoLayer,
		),
		tmpCwd,
	};
};

// ─── Shared "always-on" base layers ──────────────────────────────────────────

const loggerLayer = ActionLogger.layerSilent;
// ActionState carrying a GitHub Packages token.
//
// Not empty, deliberately. The fixtures below publish to
// `https://npm.pkg.github.com/`, and a GitHub Packages target with no token is
// not a state production can reach — OIDC covers npm and JSR, never GitHub
// Packages, which needs the workflow's `secrets.GITHUB_TOKEN` via the
// `github-token` input. An empty state here modelled an impossible case and let
// the missing-credential guard go unexercised by every test that used it.
const actionStateLayer = ActionState.layerTest({
	getOptional: () => Effect.succeed(Option.some({ token: "ghp-fixture-token" })) as never,
});
// Empty ConfigProvider — `npm-token` is absent, Config.option returns None (OIDC path).
const configProviderLayer = ConfigProvider.layer(ConfigProvider.fromUnknown({}));
// Default ChangesetConfig stub: no packages ignored (isIgnored always false).
const changesetConfigDefaultLayer = Layer.succeed(ChangesetConfig, {
	mode: () => Effect.succeed("silk" as const),
	versionPrivate: () => Effect.succeed(false),
	ignorePatterns: () => Effect.succeed([]),
	isIgnored: (_name: string) => Effect.succeed(false),
	fixed: () => Effect.succeed([]),
	refresh: () => Effect.void,
});
const environmentLayer = ActionEnvironment.layerTest();
const outputsLayer = ActionOutputs.layerTest({ setSecret: () => Effect.void });

/**
 * `OidcTokenIssuer` whose `claims` FAILS.
 *
 * @remarks
 * The provenance attestation is best-effort: without `permissions: id-token:
 * write` the exchange cannot happen and the run must still publish. Most tests
 * here take that branch, which is what makes the SBOM-attestation counts below
 * the honest measurement of "did the per-build helper run once".
 */
const oidcUnavailableLayer = OidcTokenIssuer.layerTest({
	claims: () => Effect.fail(new OidcTokenError({ reason: "unavailable" })),
});

/** A `SigstoreSigner` whose `sign` succeeds with a placeholder bundle. */
const sigstoreLayer = SigstoreSigner.layerTest({
	sign: () =>
		Effect.succeed(
			SigstoreBundle.make({
				mediaType: SIGSTORE_BUNDLE_V0_3_MEDIA_TYPE,
				verificationMaterial: {},
				dsseEnvelope: { payload: "", payloadType: "application/vnd.in-toto+json", signatures: [] },
			}),
		),
});

/** Records every attestation upload and list, and answers from a seed. */
const makeAttestationLayer = (
	seeded: ReadonlyArray<{ predicateType: string; url: string }> = [],
): {
	uploads: unknown[];
	listed: Array<{ sha256: string; predicateType: string | undefined }>;
	layer: Layer.Layer<Attestation>;
} => {
	const uploads: unknown[] = [];
	const listed: Array<{ sha256: string; predicateType: string | undefined }> = [];
	const overrides: AttestationShape = {
		upload: (bundle) => {
			uploads.push(bundle);
			return Effect.succeed(
				AttestationRecord.make({
					id: uploads.length,
					url: `https://github.com/test-owner/test-repo/attestations/${uploads.length}`,
				}),
			);
		},
		listForSubject: (sha256, options) => {
			listed.push({ sha256, predicateType: options?.predicateType });
			return Effect.succeed(
				seeded
					.filter((s) => options?.predicateType === undefined || s.predicateType === options.predicateType)
					.map((s) => AttestationListEntry.make({ url: s.url, predicateType: s.predicateType })),
			);
		},
	};
	return { uploads, listed, layer: Attestation.layerTest(overrides) };
};

// ─── Pack fixtures ────────────────────────────────────────────────────────────

const PACK_NAME = "@test/pkg";
const PACK_VERSION = "1.0.0";
const PACK_INTEGRITY = "sha512-AAAA";
/** 64 hex chars — the subject digest every attestation probe uses. */
const SUBJECT_SHA = "abc123abc123abc123abc123abc123abc123abc123abc123abc123abc123abc1";

const makePackResult = (integrity: string | undefined = PACK_INTEGRITY): PackedTarball =>
	PackedTarball.make({
		tarballPath: "/tmp/test/pkg-1.0.0.tgz",
		name: PACK_NAME,
		version: PACK_VERSION,
		sha256Hex: SUBJECT_SHA,
		packedSize: 1234,
		unpackedSize: 4321,
		fileCount: 7,
		...(integrity !== undefined ? { integrity } : {}),
	} as Parameters<typeof PackedTarball.make>[0]);

/** A recording `PackagePublish` double. */
const makePackagePublishLayer = (
	options: {
		readonly packResult?: PackedTarball;
		readonly packFails?: string;
		readonly provenanceUrl?: string;
		/** The auth path npm reports for an upload. Defaults to `unknown`. */
		readonly authPath?: PublishAuthPath;
		/** The Sigstore log URL a signed pnpm publish reports. */
		readonly signedUrl?: string;
		/** Makes every signed publish fail with this `PublishError`. */
		readonly signedError?: PublishError;
		/** A shared ordered log; `setupAuth:<registry>` and `publish:<registry>` are appended. */
		readonly events?: string[];
	} = {},
) => {
	const packCalls: string[] = [];
	const publishTarballCalls: Array<{ tarballPath: string; options: PublishOptions }> = [];
	const signedCalls: Array<{ tarballPath: string; options: ProvenancePublishOptions }> = [];
	// `kind` is recorded alongside the value: the credential's arm picks BOTH the
	// npmrc key and the probe's HTTP scheme, so a publish that wrote the right
	// secret under the wrong spelling would authenticate as nobody. This action
	// issues the bearer arm for tokens and the publish-only `workload` arm for a
	// pnpr workload credential — asserting the arm is what makes a silent switch
	// to `_auth` (or a workload credential typed as a plain token) fail here.
	const setupAuthCalls: Array<{ registry: string; npmrcPath: string; kind: string; token: string }> = [];

	const shape: PackagePublishShape = {
		setupAuth: (input) => {
			options.events?.push(`setupAuth:${input.registry}`);
			setupAuthCalls.push({
				registry: input.registry,
				npmrcPath: input.npmrcPath,
				kind: input.credential.kind,
				token: Redacted.value(input.credential.kind === "basic" ? input.credential.encoded : input.credential.token),
			});
			return Effect.void;
		},
		pack: (packageDir) => {
			packCalls.push(packageDir);
			return options.packFails !== undefined
				? Effect.fail(new PublishError({ kind: "pack", subject: packageDir, output: options.packFails }))
				: Effect.succeed(options.packResult ?? makePackResult());
		},
		publishTarball: (tarballPath, publishOptions) => {
			options.events?.push(`publish:${publishOptions.registry}`);
			publishTarballCalls.push({ tarballPath, options: publishOptions });
			const auth = options.authPath ?? "unknown";
			return Effect.succeed(
				options.provenanceUrl === undefined ? { auth } : { auth, provenanceUrl: options.provenanceUrl },
			);
		},
		publishWithProvenance: (tarballPath, publishOptions) => {
			options.events?.push(`sign:${publishOptions.registry}`);
			signedCalls.push({ tarballPath, options: publishOptions });
			if (options.signedError !== undefined) return Effect.fail(options.signedError);
			return Effect.succeed({
				pnpmVersion: PackagePublish.provenancePnpmFloor,
				...(options.signedUrl !== undefined ? { provenanceUrl: options.signedUrl } : {}),
			});
		},
		dryRun: () => Effect.die(new Error("dryRun is not part of the Phase-3 flow")),
	};

	return { packCalls, publishTarballCalls, setupAuthCalls, signedCalls, layer: PackagePublish.layerTest(shape) };
};

/** A registry seeded with a published version, or empty. */
const makeRegistryLayer = (published?: { integrity?: string }): Layer.Layer<NpmRegistry> =>
	NpmRegistry.layerSeeded({
		registries:
			published === undefined
				? {}
				: {
						"https://registry.npmjs.org/": {
							[PACK_NAME]: {
								[PACK_VERSION]: published.integrity === undefined ? {} : { integrity: published.integrity },
							},
						},
					},
	});

/** The full layer set `runPublishTargets` needs, with the varying pieces injected. */
const makeBaseLayers = (
	pubLayer: Layer.Layer<PackagePublish>,
	npmLayer: Layer.Layer<NpmRegistry>,
	wsPkg: WorkspacePackage,
	targets: PublishTarget[],
	attestationLayer: Layer.Layer<Attestation> = makeAttestationLayer().layer,
	logger: Layer.Layer<ActionLogger> = loggerLayer,
	overrides: {
		readonly oidc?: Layer.Layer<OidcTokenIssuer>;
		readonly outputs?: Layer.Layer<ActionOutputs>;
	} = {},
) =>
	Layer.mergeAll(
		// `resolvePublishTargetSpecs` reads `package.json` / `targets.json` through
		// `FileSystem`; an empty volume means no binding and no keyed declarations,
		// so the stub detector's targets all receive every version.
		MemoryFileSystem.layer,
		logger,
		actionStateLayer,
		configProviderLayer,
		environmentLayer,
		overrides.outputs ?? outputsLayer,
		repoLayer,
		pubLayer,
		npmLayer,
		attestationLayer,
		overrides.oidc ?? oidcUnavailableLayer,
		sigstoreLayer,
		makeWorkspaceDiscoveryLayer([wsPkg]),
		makePublishabilityLayer(new Map([[wsPkg.name, targets]])),
	);

// ─── userNpmrcPath ────────────────────────────────────────────────────────────

describe("userNpmrcPath", () => {
	// This is the file `npm publish` reads. A wrong value fails at the worst
	// possible moment with an unhelpful error, so it is pinned rather than
	// assumed. `npmrcPath` became caller-supplied when the kit moved `node:os`
	// out of the boundary package.
	it("honours NPM_CONFIG_USERCONFIG when the runner sets one", () => {
		expect(userNpmrcPath({ NPM_CONFIG_USERCONFIG: "/ci/custom/.npmrc" })).toBe("/ci/custom/.npmrc");
	});

	it("falls back to the user home .npmrc when the variable is absent", () => {
		expect(userNpmrcPath({})).toMatch(/[\\/]\.npmrc$/);
	});

	it("treats an empty NPM_CONFIG_USERCONFIG as absent", () => {
		expect(userNpmrcPath({ NPM_CONFIG_USERCONFIG: "" })).toMatch(/[\\/]\.npmrc$/);
	});
});

// ─── detectReleases ───────────────────────────────────────────────────────────

describe("detectReleases", () => {
	const detectionLayers = (ghLayer: Layer.Layer<GitHubCommit | GitHubContent | PullRequest | Repo>) =>
		Layer.mergeAll(ghLayer, loggerLayer, environmentLayer, changesetConfigDefaultLayer);

	describe("detection via the commit diff (detectFromCommit)", () => {
		it("detects packages from the commit's modified package.json files", async () => {
			const sha = "headsha-commit";
			const baseSha = "parentsha-commit";
			const { layer: ghLayer, tmpCwd } = makeLayerForCommit(sha, baseSha, {
				name: "@test/commit-pkg",
				newVersion: "3.0.0",
				oldVersion: "2.0.0",
				filename: "packages/commit-pkg/package.json",
			});

			const args: PublishInputArgs = {
				packageManager: "pnpm",
				targetBranch: "main",
				dryRun: false,
				mergedReleasePRNumber: undefined,
			};

			const detected = await runInCwd(tmpCwd, () =>
				Effect.runPromise(
					detectReleases(args).pipe(
						Effect.provide(detectionLayers(ghLayer)),
						Effect.provide(ActionEnvironment.layerTest({ GITHUB_SHA: sha })),
					),
				),
			);

			expect(detected).toHaveLength(1);
			expect(detected[0]?.name).toBe("@test/commit-pkg");
			expect(detected[0]?.version).toBe("3.0.0");
			expect(detected[0]?.path.endsWith(join("packages", "commit-pkg"))).toBe(true);
			// The version the first parent recorded — the release's base.
			expect(detected[0]?.baseVersion).toBe("2.0.0");
		});

		it("does not detect a package when old and new versions are identical", async () => {
			// The base `package.json` version EQUALS the on-disk current version.
			// This is the only scenario that proves the base-version read is
			// consulted — an unseeded content layer would fall back to "0.0.0" and
			// (wrongly) detect a release.
			const sha = "headsha-commit-noop";
			const baseSha = "parentsha-commit-noop";
			const { layer: ghLayer, tmpCwd } = makeLayerForCommit(sha, baseSha, {
				name: "@test/commit-pkg",
				newVersion: "3.0.0",
				oldVersion: "3.0.0",
				filename: "packages/commit-pkg/package.json",
			});

			const args: PublishInputArgs = {
				packageManager: "pnpm",
				targetBranch: "main",
				dryRun: false,
				mergedReleasePRNumber: undefined,
			};

			const detected = await runInCwd(tmpCwd, () =>
				Effect.runPromise(
					detectReleases(args).pipe(
						Effect.provide(detectionLayers(ghLayer)),
						Effect.provide(ActionEnvironment.layerTest({ GITHUB_SHA: sha })),
					),
				),
			);

			expect(detected).toHaveLength(0);
		});
	});

	describe("detection via the merged PR (detectFromPR)", () => {
		it("detects packages from a merged PR", async () => {
			const { layer: ghLayer, tmpCwd } = makeLayerForPR(42, [
				{
					name: "@test/pr-pkg",
					newVersion: "2.0.0",
					oldVersion: "1.0.0",
					filename: "packages/pr-pkg/package.json",
				},
			]);

			const args: PublishInputArgs = {
				packageManager: "pnpm",
				targetBranch: "main",
				dryRun: false,
				mergedReleasePRNumber: 42,
			};

			const detected = await runInCwd(tmpCwd, () =>
				Effect.runPromise(detectReleases(args).pipe(Effect.provide(detectionLayers(ghLayer)))),
			);

			expect(detected).toHaveLength(1);
			expect(detected[0]?.name).toBe("@test/pr-pkg");
			expect(detected[0]?.version).toBe("2.0.0");
			expect(detected[0]?.baseVersion).toBe("1.0.0");
		});

		it("does not detect a package when old and new versions are identical", async () => {
			const { layer: ghLayer, tmpCwd } = makeLayerForPR(43, [
				{
					name: "@test/pr-pkg",
					newVersion: "2.0.0",
					oldVersion: "2.0.0",
					filename: "packages/pr-pkg/package.json",
				},
			]);

			const args: PublishInputArgs = {
				packageManager: "pnpm",
				targetBranch: "main",
				dryRun: false,
				mergedReleasePRNumber: 43,
			};

			const detected = await runInCwd(tmpCwd, () =>
				Effect.runPromise(detectReleases(args).pipe(Effect.provide(detectionLayers(ghLayer)))),
			);

			expect(detected).toHaveLength(0);
		});
	});

	describe("changeset-ignored packages are excluded from detection result", () => {
		it("detectReleases drops packages matching the changeset ignore list", async () => {
			const { layer: ghLayer, tmpCwd } = makeLayerForPR(44, [
				{
					name: "@test/kept",
					newVersion: "2.0.0",
					oldVersion: "1.0.0",
					filename: "packages/kept/package.json",
				},
				{
					name: "@test/ignored",
					newVersion: "2.0.0",
					oldVersion: "1.0.0",
					filename: "packages/ignored/package.json",
				},
			]);

			const ignoringConfig = Layer.succeed(ChangesetConfig, {
				mode: () => Effect.succeed("silk" as const),
				versionPrivate: () => Effect.succeed(false),
				ignorePatterns: () => Effect.succeed(["@test/ignored"]),
				isIgnored: (name: string) => Effect.succeed(matchesIgnorePattern(name, "@test/ignored")),
				fixed: () => Effect.succeed([]),
				refresh: () => Effect.void,
			});

			const args: PublishInputArgs = {
				packageManager: "pnpm",
				targetBranch: "main",
				dryRun: false,
				mergedReleasePRNumber: 44,
			};

			const detected = await runInCwd(tmpCwd, () =>
				Effect.runPromise(
					detectReleases(args).pipe(
						Effect.provide(Layer.mergeAll(ghLayer, loggerLayer, environmentLayer, ignoringConfig)),
					),
				),
			);

			expect(detected.map((d) => d.name)).toEqual(["@test/kept"]);
		});
	});
});

// ─── runBuildAndSbom ──────────────────────────────────────────────────────────

describe("planWorkspaces", () => {
	// `DetectedRelease.path` is absolute (SBOM and pack read from it); the wire
	// value is the repo-relative path the schema promises.
	it.effect("reports a package directory relative to the repository root", () =>
		Effect.gen(function* () {
			const cwd = process.cwd();
			const absolute = join(cwd, "packages", "foo");
			const pkg = makeWsPkg("@test/foo", "1.0.0", absolute);
			const plan = yield* planWorkspaces([makeDetected("@test/foo", "1.0.0", absolute)]).pipe(
				Effect.provide(
					Layer.mergeAll(
						MemoryFileSystem.layer,
						makeWorkspaceDiscoveryLayer([pkg]),
						makePublishabilityLayer(new Map([[pkg.name, [makeNpmTarget(pkg.name, absolute)]]])),
					),
				),
			);
			expect(plan).toHaveLength(1);
			expect(plan[0]?.path).toBe(join("packages", "foo"));
		}),
	);

	it.effect("carries the detected base version onto the plan, and null when detection had none", () =>
		Effect.gen(function* () {
			const a = makeWsPkg("@test/a", "1.1.0", "/ws/a");
			const b = makeWsPkg("@test/b", "1.0.0", "/ws/b");
			const plan = yield* planWorkspaces([
				{ ...makeDetected(a.name, "1.1.0", a.path), baseVersion: "1.0.0" },
				makeDetected(b.name, "1.0.0", b.path),
			]).pipe(
				Effect.provide(
					Layer.mergeAll(
						MemoryFileSystem.layer,
						makeWorkspaceDiscoveryLayer([a, b]),
						makePublishabilityLayer(new Map()),
					),
				),
			);
			expect(plan.map((p) => p.baseVersion)).toEqual(["1.0.0", null]);
		}),
	);

	it.effect("reports the repository root itself as '.'", () =>
		Effect.gen(function* () {
			const cwd = process.cwd();
			const pkg = makeWsPkg("@test/root", "1.0.0", cwd);
			const plan = yield* planWorkspaces([makeDetected("@test/root", "1.0.0", cwd)]).pipe(
				Effect.provide(
					Layer.mergeAll(
						MemoryFileSystem.layer,
						makeWorkspaceDiscoveryLayer([pkg]),
						makePublishabilityLayer(new Map([[pkg.name, [makeNpmTarget(pkg.name, cwd)]]])),
					),
				),
			);
			expect(plan[0]?.path).toBe(".");
		}),
	);

	// `kind` is INTENT: a workspace that declares a registry target keeps
	// `github-with-packages` even when the release filter drops that target for
	// this version.
	it.effect("keeps github-with-packages when every declared target is release-filtered", () =>
		Effect.gen(function* () {
			const pkg = makeWsPkg("@test/stable-only", "1.0.0-beta.1", "/ws/stable-only");
			const plan = yield* planWorkspaces([makeDetected(pkg.name, "1.0.0-beta.1", pkg.path)]).pipe(
				Effect.provide(
					Layer.mergeAll(
						makeWorkspaceDiscoveryLayer([pkg]),
						SilkPublishability.layer.pipe(
							Layer.provideMerge(
								MemoryFileSystem.layerWith({
									"/ws/stable-only/package.json": MemoryFileSystem.file(
										JSON.stringify({
											name: pkg.name,
											private: true,
											publishConfig: { access: "public", targets: { npm: { releases: "stable" } } },
										}),
									),
								}),
							),
						),
					),
				),
			);

			expect(plan[0]?.kind).toBe("github-with-packages");
			expect(plan[0]?.resolvedPackages).toBe(1);
		}),
	);
});

describe("runBuildAndSbom", () => {
	const buildArgs: PublishInputArgs = {
		packageManager: "pnpm",
		targetBranch: "main",
		dryRun: false,
		mergedReleasePRNumber: undefined,
	};

	/** A spawner whose `pnpm ci:build` exits with the given code. */
	const buildSpawner = (exit: number, stderr = "") =>
		ScriptedSpawner.make((command) =>
			command === "pnpm" ? { exit, stdout: "build ok", stderr } : ScriptedSpawner.notFound(command),
		).layer;

	describe("build step", () => {
		it.effect("returns buildError and ok: false when ci:build fails", () =>
			Effect.gen(function* () {
				const pkg = makeWsPkg("@test/build-fail", "1.0.0");
				const detected: DetectedRelease[] = [makeDetected("@test/build-fail", "1.0.0", pkg.path)];

				// `NodeServices.layer` provides `FileSystem` for `Sbom.write` — and ALSO
				// a real `ChildProcessSpawner`. The scripted spawner is merged LAST so
				// it wins; merged first, the suite silently shells out to a real
				// `pnpm ci:build` (3.5s per test, and a green that proves nothing).
				const layers = Layer.mergeAll(
					loggerLayer,
					NodeServices.layer,
					makeWorkspaceDiscoveryLayer([pkg]),
					makePublishabilityLayer(new Map([[pkg.name, [makeNpmTarget(pkg.name)]]])),
					buildSpawner(1, "Build failed: compile error"),
				);

				const result: BuildSbomResult = yield* runBuildAndSbom(detected, buildArgs).pipe(Effect.provide(layers));

				expect(result.ok).toBe(false);
				expect(result.buildError).toMatch(/Build failed/);
				expect(result.sbomFailures).toHaveLength(0);
				expect(result.packageCount).toBe(1);
			}),
		);

		// Issue #262. `Run.collect` buffers both streams; the failure path used to
		// discard them and log `stderr` alone, so the compiler diagnostics turbo
		// writes to STDOUT under `--output-logs=full` appeared in no log at all.
		describe("failure diagnostics (issue #262)", () => {
			/** A spawner whose `pnpm ci:build` fails with the given captured streams. */
			const failingSpawner = (stdout: string, stderr: string) =>
				ScriptedSpawner.make((command) =>
					command === "pnpm" ? { exit: 1, stdout, stderr } : ScriptedSpawner.notFound(command),
				).layer;

			const runFailingBuild = (
				stdout: string,
				stderr: string,
			): Effect.Effect<{ result: BuildSbomResult; stdoutWrites: string; stderrWrites: string }> =>
				Effect.gen(function* () {
					const pkg = makeWsPkg("@test/diagnostics", "1.0.0");
					const detected: DetectedRelease[] = [makeDetected("@test/diagnostics", "1.0.0", pkg.path)];

					const stdoutWrites: string[] = [];
					const stderrWrites: string[] = [];
					const outSpy = vi.spyOn(process.stdout, "write").mockImplementation((chunk: unknown) => {
						stdoutWrites.push(String(chunk));
						return true;
					});
					const errSpy = vi.spyOn(process.stderr, "write").mockImplementation((chunk: unknown) => {
						stderrWrites.push(String(chunk));
						return true;
					});

					const layers = Layer.mergeAll(
						loggerLayer,
						NodeServices.layer,
						makeWorkspaceDiscoveryLayer([pkg]),
						makePublishabilityLayer(new Map([[pkg.name, [makeNpmTarget(pkg.name)]]])),
						failingSpawner(stdout, stderr),
					);

					const result = yield* runBuildAndSbom(detected, buildArgs).pipe(
						Effect.provide(layers),
						Effect.ensuring(
							Effect.sync(() => {
								outSpy.mockRestore();
								errSpy.mockRestore();
							}),
						),
					);

					return { result, stdoutWrites: stdoutWrites.join(""), stderrWrites: stderrWrites.join("") };
				});

			it.effect("re-emits the captured stdout diagnostics that stderr does not carry", () =>
				Effect.gen(function* () {
					// The shape from the ticket: turbo echoes the command to stderr and
					// puts the actual `tsc --noEmit` diagnostics on stdout.
					const diagnostics = "src/index.ts(4,7): error TS2322: Type 'string' is not assignable to type 'number'.";
					const { stdoutWrites } = yield* runFailingBuild(
						`@effected/package-json#types:check\n${diagnostics}\n`,
						'$ CI="true" turbo run build:dev build:prod\ncommand finished (1)\n',
					);

					expect(stdoutWrites).toContain(diagnostics);
				}),
			);

			it.effect("re-emits the captured stderr as well", () =>
				Effect.gen(function* () {
					const { stderrWrites } = yield* runFailingBuild("", "ENOENT: no such file or directory\n");

					expect(stderrWrites).toContain("ENOENT: no such file or directory");
				}),
			);

			it.effect("writes nothing when the failed build captured no output at all", () =>
				Effect.gen(function* () {
					const { stdoutWrites, stderrWrites } = yield* runFailingBuild("", "");

					expect(stdoutWrites).toBe("");
					expect(stderrWrites).toBe("");
				}),
			);

			it.effect("falls back to the stdout tail when stderr is empty, rather than a bare annotation", () =>
				Effect.gen(function* () {
					const { result } = yield* runFailingBuild("error TS2322: not assignable\n", "");

					// Pre-fix this was `""` — the annotation read `ci:build failed —`
					// with nothing after it, which is the useless surface #262 reports.
					expect(result.buildError).toContain("error TS2322: not assignable");
				}),
			);

			it.effect("caps the stdout fallback at the last 20 lines", () =>
				Effect.gen(function* () {
					const stdout = Array.from({ length: 50 }, (_, i) => `line-${i}`).join("\n");
					const { result } = yield* runFailingBuild(stdout, "");

					expect(result.buildError?.split("\n")).toHaveLength(20);
					expect(result.buildError).toContain("line-49");
					expect(result.buildError).not.toContain("line-29");
				}),
			);

			it.effect("still reports a reason when the build failed with no output on either stream", () =>
				Effect.gen(function* () {
					const { result } = yield* runFailingBuild("", "");

					expect(result.ok).toBe(false);
					expect(result.buildError).toBe("ci:build exited non-zero with no captured output");
				}),
			);
		});
	});

	describe("happy path", () => {
		it.effect("returns ok: true with no SBOM failures when build and every SBOM write succeed", () =>
			Effect.gen(function* () {
				// Real temp dirs so `Sbom.write` succeeds and `sbomPaths` populates.
				const tmpRoot = join(tmpdir(), `silk-sbom-save-test-${Date.now()}`);
				const pkgAPath = join(tmpRoot, "sbom-a");
				const pkgBPath = join(tmpRoot, "sbom-b");
				mkdirSync(pkgAPath, { recursive: true });
				mkdirSync(pkgBPath, { recursive: true });

				const pkgA = makeWsPkg("@test/sbom-a", "1.0.0", pkgAPath);
				const pkgB = makeWsPkg("@test/sbom-b", "2.0.0", pkgBPath);
				const detected: DetectedRelease[] = [
					makeDetected("@test/sbom-a", "1.0.0", pkgA.path),
					makeDetected("@test/sbom-b", "2.0.0", pkgB.path),
				];

				const layers = Layer.mergeAll(
					loggerLayer,
					NodeServices.layer,
					makeWorkspaceDiscoveryLayer([pkgA, pkgB]),
					makePublishabilityLayer(
						new Map([
							[pkgA.name, [makeNpmTarget(pkgA.name, pkgA.path)]],
							[pkgB.name, [makeNpmTarget(pkgB.name, pkgB.path)]],
						]),
					),
					buildSpawner(0),
				);

				const result: BuildSbomResult = yield* runBuildAndSbom(detected, buildArgs).pipe(Effect.provide(layers));

				expect(result.ok).toBe(true);
				expect(result.sbomFailures).toHaveLength(0);
				expect(result.buildError).toBeUndefined();
				expect(result.packageCount).toBe(detected.length);
				expect(result.sbomPaths.get("@test/sbom-a")).toBe(join(pkgAPath, "sbom-a.sbom.json"));
				expect(result.sbomPaths.get("@test/sbom-b")).toBe(join(pkgBPath, "sbom-b.sbom.json"));
			}),
		);

		// A package that resolves no publish targets is `github-release` kind: it
		// is versioned, tagged and released on GitHub, and nothing is uploaded.
		// An SBOM describes a distributed artifact, and there is none — the
		// release-asset upload is per-TARGET, so any document written for such a
		// package was never attached to anything. It must be skipped, and the
		// skip must be reported rather than left to look like a zero count.
		it.effect("skips the SBOM for a package with no publish targets and names it in sbomSkipped", () =>
			Effect.gen(function* () {
				const tmpRoot = join(tmpdir(), `silk-sbom-kind-test-${Date.now()}`);
				const registryPath = join(tmpRoot, "registry-pkg");
				const trackingPath = join(tmpRoot, "tracking-pkg");
				mkdirSync(registryPath, { recursive: true });
				mkdirSync(trackingPath, { recursive: true });

				const registryPkg = makeWsPkg("@test/registry-pkg", "1.0.0", registryPath);
				const trackingPkg = makeWsPkg("@test/tracking-pkg", "0.1.0", trackingPath);
				const detected: DetectedRelease[] = [
					makeDetected("@test/registry-pkg", "1.0.0", registryPkg.path),
					makeDetected("@test/tracking-pkg", "0.1.0", trackingPkg.path),
				];

				const layers = Layer.mergeAll(
					loggerLayer,
					NodeServices.layer,
					makeWorkspaceDiscoveryLayer([registryPkg, trackingPkg]),
					// The tracking package is absent from the map, so `detect` returns
					// an empty array — exactly what a private package with no
					// `publishConfig` produces in production.
					makePublishabilityLayer(new Map([[registryPkg.name, [makeNpmTarget(registryPkg.name, registryPkg.path)]]])),
					buildSpawner(0),
				);

				const result: BuildSbomResult = yield* runBuildAndSbom(detected, buildArgs).pipe(Effect.provide(layers));

				// The build gate is unaffected: a release-only package is not a failure.
				expect(result.ok).toBe(true);
				expect(result.sbomFailures).toHaveLength(0);

				// The registry package still gets its SBOM...
				expect(result.sbomPaths.get("@test/registry-pkg")).toBe(join(registryPath, "registry-pkg.sbom.json"));
				// ...and the tracking package gets none, reported as a SKIP rather
				// than a failure — the distinction the caller renders.
				expect(result.sbomSkipped).toEqual(["@test/tracking-pkg"]);
				expect(result.sbomPaths.has("@test/tracking-pkg")).toBe(false);
				// Nothing was written to disk for it either.
				expect(existsSync(join(trackingPath, "tracking-pkg.sbom.json"))).toBe(false);
			}),
		);

		// Every declared target excludes this version (`releases: "stable"` at a
		// prerelease). The workspace still DECLARES a registry, but nothing will be
		// packed or uploaded, so there is no artifact for an SBOM to describe.
		it.effect("skips the SBOM for a workspace whose every target is release-filtered", () =>
			Effect.gen(function* () {
				const tmpRoot = join(tmpdir(), `silk-sbom-filtered-test-${Date.now()}`);
				const pkgPath = join(tmpRoot, "stable-only");
				mkdirSync(pkgPath, { recursive: true });
				writeFileSync(
					join(pkgPath, "package.json"),
					JSON.stringify({
						name: "@test/stable-only",
						version: "1.0.0-beta.1",
						private: true,
						publishConfig: { access: "public", targets: { npm: { releases: "stable" } } },
					}),
				);
				const pkg = makeWsPkg("@test/stable-only", "1.0.0-beta.1", pkgPath);
				const detected: DetectedRelease[] = [makeDetected(pkg.name, "1.0.0-beta.1", pkg.path)];

				const layers = Layer.mergeAll(
					// `layerTest`, not `loggerLayer`: `layerSilent` also installs an empty
					// `Logger.layer`, which would swallow the capture below.
					ActionLogger.layerTest(),
					makeWorkspaceDiscoveryLayer([pkg]),
					SilkPublishability.layer.pipe(Layer.provideMerge(NodeServices.layer)),
					buildSpawner(0),
				);

				const logged: string[] = [];
				const capture = Logger.make<unknown, void>(({ message }) => {
					logged.push(Array.isArray(message) ? message.join(" ") : String(message));
				});
				const result: BuildSbomResult = yield* runBuildAndSbom(detected, buildArgs).pipe(
					Effect.provide(layers),
					Effect.provide(Logger.layer([capture])),
				);

				// The log names WHY: a filtered workspace is not "GitHub release only".
				const skipLine = logged.find((l) => l.includes("sbom · @test/stable-only"));
				expect(skipLine).toMatch(/every target excluded by releases/);
				expect(skipLine).not.toMatch(/GitHub release only/);
				// The closing tally names it separately instead of counting it GitHub-only.
				const tally = logged.find((l) => l.includes("workspace(s) ready"));
				expect(tally).toContain("0 registry, 0 GitHub release only, 1 excluded by releases");
				expect(result.ok).toBe(true);
				expect(result.sbomSkipped).toEqual(["@test/stable-only"]);
				expect(result.sbomPaths.has("@test/stable-only")).toBe(false);
				expect(existsSync(join(pkgPath, "stable-only.sbom.json"))).toBe(false);
			}),
		);

		it.effect("keeps ok: true and only lists the package when the SBOM WRITE fails", () =>
			Effect.gen(function* () {
				// The predecessor's test failed `Sbom.generate`. That is no longer
				// expressible: `Sbom.generate` and `Sbom.toJson` are **total**, and
				// `SbomError` does not exist. `Sbom.write` is the one fallible member —
				// it does not create parent directories, so a package whose path does
				// not exist is the genuine remaining failure mode, and this proves it
				// reaches `sbomFailures`.
				const tmpRoot = join(tmpdir(), `silk-sbom-write-fail-${Date.now()}`);
				const goodPath = join(tmpRoot, "sbom-good");
				mkdirSync(goodPath, { recursive: true });
				const badPath = join(tmpRoot, "does", "not", "exist");

				const pkgGood = makeWsPkg("@test/sbom-good", "1.0.0", goodPath);
				const pkgBad = makeWsPkg("@test/sbom-bad", "1.0.0", badPath);
				const detected: DetectedRelease[] = [
					makeDetected("@test/sbom-good", "1.0.0", pkgGood.path),
					makeDetected("@test/sbom-bad", "1.0.0", pkgBad.path),
				];

				const layers = Layer.mergeAll(
					loggerLayer,
					NodeServices.layer,
					makeWorkspaceDiscoveryLayer([pkgGood, pkgBad]),
					makePublishabilityLayer(
						new Map([
							[pkgGood.name, [makeNpmTarget(pkgGood.name, pkgGood.path)]],
							[pkgBad.name, [makeNpmTarget(pkgBad.name, pkgBad.path)]],
						]),
					),
					buildSpawner(0),
				);

				const result: BuildSbomResult = yield* runBuildAndSbom(detected, buildArgs).pipe(Effect.provide(layers));

				// `ok` stays TRUE. This is the load-bearing half of the assertion:
				// `runPublishing` treats `!ok` as a fail-fast gate that aborts Phase 3
				// and fails the workflow with `PublishError`. Folding an SBOM write
				// failure into `ok` meant an unwritable package directory blocked a
				// release whose build had succeeded — contradicting both this function's
				// own remark ("stays non-fatal") and its warning ("release asset will be
				// skipped"). The write failure costs the release its SBOM asset, nothing
				// more.
				expect(result.ok).toBe(true);
				expect(result.sbomFailures).toEqual(["@test/sbom-bad"]);
				expect(result.buildError).toBeUndefined();
				expect(result.packageCount).toBe(detected.length);
				// The good package still wrote its SBOM — one failure does not abort.
				expect(result.sbomPaths.get("@test/sbom-good")).toBe(join(goodPath, "sbom-good.sbom.json"));
				// ...and the failing package has no asset path, which is how the release
				// step knows to skip it.
				expect(result.sbomPaths.has("@test/sbom-bad")).toBe(false);
			}),
		);
	});
});

describe("runCiBuild", () => {
	it.effect("runs `pnpm ci:build` once and reports ok on exit 0, generating nothing else", () =>
		Effect.gen(function* () {
			const spawner = ScriptedSpawner.make((command) =>
				command === "pnpm" ? { exit: 0, stdout: "built", stderr: "" } : ScriptedSpawner.notFound(command),
			);
			const result = yield* runCiBuild("pnpm").pipe(Effect.provide(Layer.merge(loggerLayer, spawner.layer)));

			expect(result).toEqual({ ok: true });
			expect(spawner.spawns.map((s) => [s.command, ...s.args])).toEqual([["pnpm", "ci:build"]]);
		}),
	);

	it.effect("uses `npm run ci:build` under npm", () =>
		Effect.gen(function* () {
			const spawner = ScriptedSpawner.make((command) =>
				command === "npm" ? { exit: 0, stdout: "", stderr: "" } : ScriptedSpawner.notFound(command),
			);
			yield* runCiBuild("npm").pipe(Effect.provide(Layer.merge(loggerLayer, spawner.layer)));

			expect(spawner.spawns.map((s) => [s.command, ...s.args])).toEqual([["npm", "run", "ci:build"]]);
		}),
	);

	it.effect("reports ok: false with the stderr summary when ci:build exits non-zero", () =>
		Effect.gen(function* () {
			vi.spyOn(process.stdout, "write").mockImplementation(() => true);
			vi.spyOn(process.stderr, "write").mockImplementation(() => true);
			const spawner = ScriptedSpawner.make((command) =>
				command === "pnpm" ? { exit: 2, stdout: "", stderr: "TS2345: nope" } : ScriptedSpawner.notFound(command),
			);
			const result = yield* runCiBuild("pnpm").pipe(Effect.provide(Layer.merge(loggerLayer, spawner.layer)));
			vi.restoreAllMocks();

			expect(result.ok).toBe(false);
			expect(result.error).toContain("TS2345");
		}),
	);
});

// ─── runPublishTargets ────────────────────────────────────────────────────────

describe("runPublishTargets", () => {
	describe("first-publish path (version absent from registry)", () => {
		it.effect("packs once, probes the target registry, and publishes the tarball to it", () =>
			Effect.gen(function* () {
				const pub = makePackagePublishLayer();
				const wsPkg = makeWsPkg(PACK_NAME, PACK_VERSION, `/tmp/test/${PACK_NAME}`);
				const target = makeNpmTarget(PACK_NAME, `/tmp/test/${PACK_NAME}`);
				const detected: DetectedRelease[] = [makeDetected(PACK_NAME, PACK_VERSION, wsPkg.path)];

				const result: PublishPackagesResult = yield* runPublishTargets(detected).pipe(
					Effect.provide(makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [target])),
				);

				expect(result.success).toBe(true);
				expect(result.packages).toHaveLength(1);
				expect(pub.packCalls).toHaveLength(1);
				expect(pub.publishTarballCalls).toHaveLength(1);

				// The published-to registry matches the target's registry (not the default).
				expect(pub.publishTarballCalls[0]?.options.registry).toBe(target.registry);

				const targetResult = result.packages[0]?.targets[0];
				expect(targetResult?.status).toBe("published");
				expect(targetResult?.success).toBe(true);
				expect(targetResult?.skipReason).toBeUndefined();
				expect(targetResult?.recovery).toBeUndefined();
			}),
		);

		it.effect("packs and publishes through the pinned npm@12 dlx executor, never the ambient npm", () =>
			Effect.gen(function* () {
				// The pin is what makes OIDC trusted publishing possible at all: Node
				// 22/24 runner images ship npm 10.x, which cannot do it. The line is 12
				// (not 11, not `latest`): `@effected/npm` >= 0.14.2 reads npm 12's
				// name-keyed `pack --json`, and 12.0.2 bundles sigstore again.
				const pub = makePackagePublishLayer();
				const wsPkg = makeWsPkg(PACK_NAME, PACK_VERSION, `/tmp/test/${PACK_NAME}`);
				const target = makeNpmTarget(PACK_NAME, `/tmp/test/${PACK_NAME}`);
				const detected: DetectedRelease[] = [makeDetected(PACK_NAME, PACK_VERSION, wsPkg.path)];

				yield* runPublishTargets(detected).pipe(
					Effect.provide(makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [target])),
				);

				const executor = pub.publishTarballCalls[0]?.options.executor;
				expect(executor).toBeDefined();
				expect(JSON.stringify(executor)).toContain("npm@12");
			}),
		);

		it.effect("publishes with npm's local prefix moved to RUNNER_TEMP, off the repository and its devEngines", () =>
			Effect.gen(function* () {
				// npm 11/12 check the project's `devEngines` before every command, so
				// a pnpm workspace declaring `devEngines.packageManager: pnpm` failed
				// every `npm publish` from the repository root with EBADDEVENGINES
				// (spencerbeggs/effected run 36013476331). `--prefix` moves npm's
				// local prefix somewhere with no package.json to check.
				const pub = makePackagePublishLayer();
				const wsPkg = makeWsPkg(PACK_NAME, PACK_VERSION, `/tmp/test/${PACK_NAME}`);
				const target = makeNpmTarget(PACK_NAME, `/tmp/test/${PACK_NAME}`);
				const detected: DetectedRelease[] = [makeDetected(PACK_NAME, PACK_VERSION, wsPkg.path)];

				yield* runPublishTargets(detected).pipe(
					Effect.provide(
						Layer.merge(
							makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [target]),
							ActionEnvironment.layerTest({ RUNNER_TEMP: "/runner/_temp" }),
						),
					),
				);

				const executor = pub.publishTarballCalls[0]?.options.executor;
				expect(executor?.spec).toBe("npm@12");
				expect(executor?.extraArgs).toEqual(["--prefix", "/runner/_temp/silk-npm-prefix"]);
			}),
		);

		// NOT `it.effect`: this test spies on the real `console.log` to assert on
		// `ActionLogger`'s rendered publish tree. `it.effect` installs
		// `TestConsole`, which intercepts the same `ConsoleRef` the logger writes
		// through, so the spy captures nothing and the render assertions go red.
		it("renders the rich publish tree (icons, registry rows, npm-native provenance) and threads the URL onto the result", async () => {
			const provUrl = "https://search.sigstore.dev/?logIndex=1822519034";
			const pub = makePackagePublishLayer({ provenanceUrl: provUrl });
			const wsPkg = makeWsPkg(PACK_NAME, PACK_VERSION, `/tmp/test/${PACK_NAME}`);
			const target = makeNpmTarget(PACK_NAME, `/tmp/test/${PACK_NAME}`);
			const detected: DetectedRelease[] = [makeDetected(PACK_NAME, PACK_VERSION, wsPkg.path)];

			// The REAL `ActionLogger` renders through core `Console`; the silent
			// double would make the render assertions vacuous.
			const captured: string[] = [];
			const logSpy = vi.spyOn(console, "log").mockImplementation((...parts: unknown[]) => {
				captured.push(parts.map((p) => (typeof p === "string" ? p : String(p))).join(" "));
			});

			let result: PublishPackagesResult;
			try {
				result = await Effect.runPromise(
					runPublishTargets(detected).pipe(
						Effect.provide(
							Layer.mergeAll(
								MemoryFileSystem.layer,
								actionStateLayer,
								configProviderLayer,
								environmentLayer,
								outputsLayer,
								repoLayer,
								pub.layer,
								makeRegistryLayer(),
								makeAttestationLayer().layer,
								oidcUnavailableLayer,
								sigstoreLayer,
								makeWorkspaceDiscoveryLayer([wsPkg]),
								makePublishabilityLayer(new Map([[wsPkg.name, [target]]])),
								ActionLogger.layer.pipe(Layer.provide(environmentLayer)),
							),
						),
						Effect.provide(ActionLogger.layerLogger),
					),
				);
			} finally {
				logSpy.mockRestore();
			}

			const out = captured.join("\n");
			expect(out).toContain("📦 pack:");
			expect(out).toContain("⬆ registry.npmjs.org · published → latest");
			expect(out).toContain(`🔏 provenance: ${provUrl} (npm native)`);
			expect(out).toContain("Publish · @test/pkg@1.0.0");

			// The URL is also threaded onto the structured target result — through
			// `Option.isSome`, not a `!== undefined` check that would always be true.
			expect(result.packages[0]?.targets[0]?.npmProvenanceUrl).toBe(provUrl);
		});
	});

	describe("skipped-identical recovery", () => {
		it.effect(
			"records skipReason: 'already-published-identical' and never publishes when the registry has matching integrity",
			() =>
				Effect.gen(function* () {
					const pub = makePackagePublishLayer();
					const wsPkg = makeWsPkg(PACK_NAME, PACK_VERSION, `/tmp/test/${PACK_NAME}`);
					const target = makeNpmTarget(PACK_NAME, `/tmp/test/${PACK_NAME}`);
					const detected: DetectedRelease[] = [makeDetected(PACK_NAME, PACK_VERSION, wsPkg.path)];

					const result: PublishPackagesResult = yield* runPublishTargets(detected).pipe(
						Effect.provide(
							makeBaseLayers(pub.layer, makeRegistryLayer({ integrity: PACK_INTEGRITY }), wsPkg, [target]),
						),
					);

					expect(result.success).toBe(true);
					expect(pub.packCalls).toHaveLength(1);
					expect(pub.publishTarballCalls).toHaveLength(0);

					const targetResult = result.packages[0]?.targets[0];
					expect(targetResult?.status).toBe("skipped");
					expect(targetResult?.success).toBe(true);
					expect(targetResult?.skipReason).toBe("already-published-identical");
					expect(targetResult?.recovery).toEqual({ localDigest: PACK_INTEGRITY, remoteDigest: PACK_INTEGRITY });
				}),
		);
	});

	describe("failed-mismatch", () => {
		it.effect(
			"records status: 'failed' with a recovery digest pair and a 'mismatch' message when integrity differs",
			() =>
				Effect.gen(function* () {
					const REMOTE_INTEGRITY = "sha512-BBBB";
					const pub = makePackagePublishLayer();
					const wsPkg = makeWsPkg(PACK_NAME, PACK_VERSION, `/tmp/test/${PACK_NAME}`);
					const target = makeNpmTarget(PACK_NAME, `/tmp/test/${PACK_NAME}`);
					const detected: DetectedRelease[] = [makeDetected(PACK_NAME, PACK_VERSION, wsPkg.path)];

					const result: PublishPackagesResult = yield* runPublishTargets(detected).pipe(
						Effect.provide(
							makeBaseLayers(pub.layer, makeRegistryLayer({ integrity: REMOTE_INTEGRITY }), wsPkg, [target]),
						),
					);

					expect(result.success).toBe(false);
					expect(pub.packCalls).toHaveLength(1);
					expect(pub.publishTarballCalls).toHaveLength(0);

					const targetResult = result.packages[0]?.targets[0];
					expect(targetResult?.status).toBe("failed");
					expect(targetResult?.success).toBe(false);
					expect(targetResult?.recovery).toEqual({ localDigest: PACK_INTEGRITY, remoteDigest: REMOTE_INTEGRITY });
					expect(targetResult?.error).toMatch(/mismatch/i);
					expect(targetResult?.error).toContain(PACK_INTEGRITY);
					expect(targetResult?.error).toContain(REMOTE_INTEGRITY);
				}),
		);

		it.effect("fails rather than claiming 'identical' when the registry reports no integrity", () =>
			Effect.gen(function* () {
				// A branch the predecessor could not have: `PublishedVersion.integrity`
				// is an optional key, so "the version is there but we cannot prove the
				// bytes match" is now representable. Calling it identical without proof
				// would be a lie; publishing over it would fail anyway.
				const pub = makePackagePublishLayer();
				const wsPkg = makeWsPkg(PACK_NAME, PACK_VERSION, `/tmp/test/${PACK_NAME}`);
				const target = makeNpmTarget(PACK_NAME, `/tmp/test/${PACK_NAME}`);
				const detected: DetectedRelease[] = [makeDetected(PACK_NAME, PACK_VERSION, wsPkg.path)];

				const result: PublishPackagesResult = yield* runPublishTargets(detected).pipe(
					Effect.provide(makeBaseLayers(pub.layer, makeRegistryLayer({}), wsPkg, [target])),
				);

				expect(result.success).toBe(false);
				expect(pub.publishTarballCalls).toHaveLength(0);
				const targetResult = result.packages[0]?.targets[0];
				expect(targetResult?.status).toBe("failed");
				expect(targetResult?.error).toContain("not reported by the registry");
			}),
		);
	});

	describe("pack-once per directory", () => {
		it.effect("calls pack exactly once when two targets share the same build directory", () =>
			Effect.gen(function* () {
				const SHARED_DIR = `/tmp/test/${PACK_NAME}`;
				const pub = makePackagePublishLayer();
				const wsPkg = makeWsPkg(PACK_NAME, PACK_VERSION, SHARED_DIR);
				const targetA = new PublishTarget({
					name: PACK_NAME,
					registry: "https://registry.npmjs.org/",
					directory: SHARED_DIR,
					access: "public",
					provenance: false,
				});
				const targetB = new PublishTarget({
					name: PACK_NAME,
					registry: "https://npm.pkg.github.com/",
					directory: SHARED_DIR,
					access: "public",
					provenance: false,
				});
				const detected: DetectedRelease[] = [makeDetected(PACK_NAME, PACK_VERSION, wsPkg.path)];

				const result: PublishPackagesResult = yield* runPublishTargets(detected).pipe(
					Effect.provide(makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [targetA, targetB])),
				);

				expect(pub.packCalls).toHaveLength(1);
				expect(pub.publishTarballCalls).toHaveLength(2);
				expect(result.packages[0]?.targets).toHaveLength(2);
			}),
		);

		it.effect("names the missing github-token rather than letting it surface as a 403", () =>
			Effect.gen(function* () {
				// The production failure this guard replaces: savvy-web/systems run
				// 30228332922 emitted four identical "integrity probe failed — status
				// 403" lines, which read as a packages-permission problem rather than a
				// missing input. The App installation token is not a substitute for
				// GitHub Packages, so an absent token can only mean the input is absent.
				const pub = makePackagePublishLayer();
				const wsPkg = makeWsPkg(PACK_NAME, PACK_VERSION, `/tmp/test/${PACK_NAME}`);
				const target = new PublishTarget({
					name: PACK_NAME,
					registry: "https://npm.pkg.github.com/",
					directory: `/tmp/test/${PACK_NAME}`,
					access: "public",
					provenance: false,
				});
				const detected: DetectedRelease[] = [makeDetected(PACK_NAME, PACK_VERSION, wsPkg.path)];

				const noToken = ActionState.layerTest({ getOptional: () => Effect.succeed(Option.none()) });

				const result: PublishPackagesResult = yield* runPublishTargets(detected).pipe(
					Effect.provide(
						Layer.mergeAll(
							makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [target]),
							// Merged last so it wins over the credentialed default.
							noToken,
						),
					),
				);

				expect(result.success).toBe(false);
				expect(result.packages[0]?.targets[0]?.error).toContain("no github-token input");
				// It must not have tried: no auth setup, no publish.
				expect(pub.setupAuthCalls).toHaveLength(0);
				expect(pub.publishTarballCalls).toHaveLength(0);
			}),
		);

		it.effect("writes each registry's token to the resolved npmrc before publishing", () =>
			Effect.gen(function* () {
				// GitHub Packages requires token auth; the npmrc is the file npm reads.
				const pub = makePackagePublishLayer();
				const wsPkg = makeWsPkg(PACK_NAME, PACK_VERSION, `/tmp/test/${PACK_NAME}`);
				const target = new PublishTarget({
					name: PACK_NAME,
					registry: "https://npm.pkg.github.com/",
					directory: `/tmp/test/${PACK_NAME}`,
					access: "public",
					provenance: false,
				});
				const detected: DetectedRelease[] = [makeDetected(PACK_NAME, PACK_VERSION, wsPkg.path)];

				const withToken = ActionState.layerTest({
					getOptional: () => Effect.succeed(Option.some({ token: "ghp-test-token" })) as never,
				});

				yield* runPublishTargets(detected).pipe(
					Effect.provide(
						Layer.mergeAll(
							makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [target]),
							// Merged last so it wins over the empty state above.
							withToken,
						),
					),
				);

				expect(pub.setupAuthCalls).toHaveLength(1);
				expect(pub.setupAuthCalls[0]?.registry).toBe("https://npm.pkg.github.com/");
				expect(pub.setupAuthCalls[0]?.kind).toBe("token");
				expect(pub.setupAuthCalls[0]?.token).toBe("ghp-test-token");
				expect(pub.setupAuthCalls[0]?.npmrcPath).toBe(userNpmrcPath());
			}),
		);
	});

	describe("custom-registry auth (issue #215)", () => {
		// THE regression tests for issue #215. The `custom-registries` input was
		// decoded and consumed by nothing from #90 (v0.2.3) through four minor
		// releases — every structural guard stayed green while the configured
		// token reached no npmrc. These assert the restored behavior END TO END
		// at the seam that matters: the token handed to `runPublishTargets` must
		// come back out of `PackagePublish.setupAuth` for the custom registry.
		// A test at this seam in 2026-05 would have failed the #90 migration.

		it.effect("routes a configured custom-registries token into the custom registry's npmrc auth", () =>
			Effect.gen(function* () {
				const CUSTOM_REGISTRY = "https://registry.example.com/";
				const pub = makePackagePublishLayer();
				const wsPkg = makeWsPkg(PACK_NAME, PACK_VERSION, `/tmp/test/${PACK_NAME}`);
				const target = new PublishTarget({
					name: PACK_NAME,
					registry: CUSTOM_REGISTRY,
					directory: `/tmp/test/${PACK_NAME}`,
					access: "restricted",
					provenance: false,
				});
				const detected: DetectedRelease[] = [makeDetected(PACK_NAME, PACK_VERSION, wsPkg.path)];

				yield* runPublishTargets(detected, new Map(), [
					{ registry: CUSTOM_REGISTRY, token: Redacted.make("custom-registry-token") },
				]).pipe(Effect.provide(makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [target])));

				// The configured token reached the npmrc write for the custom host…
				expect(pub.setupAuthCalls).toHaveLength(1);
				expect(pub.setupAuthCalls[0]?.registry).toBe(CUSTOM_REGISTRY);
				expect(pub.setupAuthCalls[0]?.kind).toBe("token");
				expect(pub.setupAuthCalls[0]?.token).toBe("custom-registry-token");
				expect(pub.setupAuthCalls[0]?.npmrcPath).toBe(userNpmrcPath());
				// …and the publish itself proceeded against that registry.
				expect(pub.publishTarballCalls).toHaveLength(1);
				expect(pub.publishTarballCalls[0]?.options.registry).toBe(CUSTOM_REGISTRY);
			}),
		);

		it.effect("does not send the custom token to other registries, nor other tokens to the custom host", () =>
			Effect.gen(function* () {
				// Credential isolation across a mixed target set: npm keeps its token,
				// the custom host gets exactly its configured one.
				const CUSTOM_REGISTRY = "https://registry.example.com/";
				const SHARED_DIR = `/tmp/test/${PACK_NAME}`;
				const pub = makePackagePublishLayer();
				const wsPkg = makeWsPkg(PACK_NAME, PACK_VERSION, SHARED_DIR);
				const npmTarget = makeNpmTarget(PACK_NAME, SHARED_DIR);
				const customTarget = new PublishTarget({
					name: PACK_NAME,
					registry: CUSTOM_REGISTRY,
					directory: SHARED_DIR,
					access: "restricted",
					provenance: false,
				});
				const detected: DetectedRelease[] = [makeDetected(PACK_NAME, PACK_VERSION, wsPkg.path)];

				yield* runPublishTargets(detected, new Map(), [
					{ registry: CUSTOM_REGISTRY, token: Redacted.make("custom-registry-token") },
				]).pipe(Effect.provide(makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [npmTarget, customTarget])));

				const byRegistry = new Map(pub.setupAuthCalls.map((call) => [call.registry, call.token]));
				expect(byRegistry.get(CUSTOM_REGISTRY)).toBe("custom-registry-token");
				expect(byRegistry.get("https://registry.npmjs.org/")).not.toBe("custom-registry-token");
			}),
		);
	});

	describe("attestation hoisted out of the per-target loop", () => {
		it.effect("fires attestation exactly ONCE per build directory and shares the URL across both targets", () =>
			Effect.gen(function* () {
				const SHARED_DIR = `/tmp/test/${PACK_NAME}`;
				const pub = makePackagePublishLayer();
				const attestation = makeAttestationLayer();

				const wsPkg = makeWsPkg(PACK_NAME, PACK_VERSION, SHARED_DIR);
				const targetA = new PublishTarget({
					name: PACK_NAME,
					registry: "https://registry.npmjs.org/",
					directory: SHARED_DIR,
					access: "public",
					provenance: true,
				});
				const targetB = new PublishTarget({
					name: PACK_NAME,
					registry: "https://npm.pkg.github.com/",
					directory: SHARED_DIR,
					access: "public",
					provenance: true,
				});
				const detected: DetectedRelease[] = [makeDetected(PACK_NAME, PACK_VERSION, wsPkg.path)];

				const result: PublishPackagesResult = yield* runPublishTargets(detected).pipe(
					Effect.provide(makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [targetA, targetB], attestation.layer)),
				);

				// Exactly ONE upload regardless of two targets. The provenance half is
				// skipped because `claims` fails here, so this counts the SBOM
				// attestation — which is the measurement that proves the helper ran
				// once per build rather than once per target.
				expect(attestation.uploads).toHaveLength(1);

				const targets = result.packages[0]?.targets ?? [];
				expect(targets).toHaveLength(2);
				expect(targets[0]?.success).toBe(true);
				expect(targets[1]?.success).toBe(true);
				expect(targets[0]?.sbomAttestationUrl).toBe(targets[1]?.sbomAttestationUrl);
				expect(targets[0]?.sbomAttestationUrl).toBeDefined();
			}),
		);

		it.effect("does NOT attest when every target in the group has provenance: false", () =>
			Effect.gen(function* () {
				const SHARED_DIR = `/tmp/test/${PACK_NAME}`;
				const pub = makePackagePublishLayer();
				const attestation = makeAttestationLayer();

				const wsPkg = makeWsPkg(PACK_NAME, PACK_VERSION, SHARED_DIR);
				const targetA = new PublishTarget({
					name: PACK_NAME,
					registry: "https://registry.npmjs.org/",
					directory: SHARED_DIR,
					access: "public",
					provenance: false,
				});
				const targetB = new PublishTarget({
					name: PACK_NAME,
					registry: "https://npm.pkg.github.com/",
					directory: SHARED_DIR,
					access: "public",
					provenance: false,
				});
				const detected: DetectedRelease[] = [makeDetected(PACK_NAME, PACK_VERSION, wsPkg.path)];

				yield* runPublishTargets(detected).pipe(
					Effect.provide(makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [targetA, targetB], attestation.layer)),
				);

				expect(attestation.uploads).toHaveLength(0);
				expect(attestation.listed).toHaveLength(0);
			}),
		);

		it.effect("stamps the per-package sbomPath onto every successful target's result", () =>
			Effect.gen(function* () {
				const pub = makePackagePublishLayer();
				const wsPkg = makeWsPkg(PACK_NAME, PACK_VERSION, `/tmp/test/${PACK_NAME}`);
				const target = makeNpmTarget(PACK_NAME, `/tmp/test/${PACK_NAME}`);
				const detected: DetectedRelease[] = [makeDetected(PACK_NAME, PACK_VERSION, wsPkg.path)];

				const SBOM_PATH = `/tmp/test/${PACK_NAME}/pkg.sbom.json`;
				const sbomPaths = new Map<string, string>([[PACK_NAME, SBOM_PATH]]);

				const result: PublishPackagesResult = yield* runPublishTargets(detected, sbomPaths).pipe(
					Effect.provide(makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [target])),
				);

				const targetResult = result.packages[0]?.targets[0];
				expect(targetResult?.success).toBe(true);
				expect(targetResult?.sbomPath).toBe(SBOM_PATH);
			}),
		);
	});

	describe("attestation idempotency — skip when already attested", () => {
		const SLSA_PROVENANCE_V1 = "https://slsa.dev/provenance/v1";
		const CYCLONEDX_BOM = "https://cyclonedx.org/bom";

		const provenanceTarget = (directory: string) =>
			new PublishTarget({
				name: PACK_NAME,
				registry: "https://registry.npmjs.org/",
				directory,
				access: "public",
				provenance: true,
			});

		it.effect("reuses existing provenance + SBOM attestations and writes neither", () =>
			Effect.gen(function* () {
				const dir = `/tmp/test/${PACK_NAME}`;
				const pub = makePackagePublishLayer();
				const attestation = makeAttestationLayer([
					{ predicateType: SLSA_PROVENANCE_V1, url: "https://github.com/existing/provenance" },
					{ predicateType: CYCLONEDX_BOM, url: "https://github.com/existing/sbom" },
				]);

				const wsPkg = makeWsPkg(PACK_NAME, PACK_VERSION, dir);
				const detected: DetectedRelease[] = [makeDetected(PACK_NAME, PACK_VERSION, wsPkg.path)];

				const result: PublishPackagesResult = yield* runPublishTargets(detected).pipe(
					Effect.provide(
						makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [provenanceTarget(dir)], attestation.layer),
					),
				);

				// Both probes ran under the tarball's sha256 hex, and nothing was written.
				expect(attestation.listed.map((l) => l.predicateType)).toEqual([SLSA_PROVENANCE_V1, CYCLONEDX_BOM]);
				expect(attestation.listed.every((l) => l.sha256 === SUBJECT_SHA)).toBe(true);
				expect(attestation.uploads).toHaveLength(0);

				const targetResult = result.packages[0]?.targets[0];
				expect(targetResult?.attestationUrl).toBe("https://github.com/existing/provenance");
				expect(targetResult?.sbomAttestationUrl).toBe("https://github.com/existing/sbom");
				expect(targetResult?.recovered).toEqual({ provenance: true, sbom: true });
			}),
		);

		it.effect("writes a fresh SBOM attestation when no existing attestation matches", () =>
			Effect.gen(function* () {
				const dir = `/tmp/test/${PACK_NAME}`;
				const pub = makePackagePublishLayer();
				const attestation = makeAttestationLayer();

				const wsPkg = makeWsPkg(PACK_NAME, PACK_VERSION, dir);
				const detected: DetectedRelease[] = [makeDetected(PACK_NAME, PACK_VERSION, wsPkg.path)];

				const result: PublishPackagesResult = yield* runPublishTargets(detected).pipe(
					Effect.provide(
						makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [provenanceTarget(dir)], attestation.layer),
					),
				);

				expect(attestation.uploads).toHaveLength(1);
				const targetResult = result.packages[0]?.targets[0];
				expect(targetResult?.sbomAttestationUrl).toBe("https://github.com/test-owner/test-repo/attestations/1");
				// Provenance was skipped (no OIDC claims), so it is neither reused nor written.
				expect(targetResult?.attestationUrl).toBeUndefined();
				expect(targetResult?.recovered).toEqual({ provenance: false, sbom: false });
			}),
		);

		it.effect("mixed: SBOM exists, provenance does not — reuses the SBOM and writes nothing", () =>
			Effect.gen(function* () {
				const dir = `/tmp/test/${PACK_NAME}`;
				const pub = makePackagePublishLayer();
				const attestation = makeAttestationLayer([
					{ predicateType: CYCLONEDX_BOM, url: "https://github.com/existing/sbom-only" },
				]);

				const wsPkg = makeWsPkg(PACK_NAME, PACK_VERSION, dir);
				const detected: DetectedRelease[] = [makeDetected(PACK_NAME, PACK_VERSION, wsPkg.path)];

				const result: PublishPackagesResult = yield* runPublishTargets(detected).pipe(
					Effect.provide(
						makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [provenanceTarget(dir)], attestation.layer),
					),
				);

				expect(attestation.uploads).toHaveLength(0);
				const targetResult = result.packages[0]?.targets[0];
				expect(targetResult?.sbomAttestationUrl).toBe("https://github.com/existing/sbom-only");
				expect(targetResult?.recovered).toEqual({ provenance: false, sbom: true });
			}),
		);
	});

	describe("mixed: one published, one skipped-identical", () => {
		it.effect("publishes the missing-registry target and recovers the matching one", () =>
			Effect.gen(function* () {
				const SHARED_DIR = `/tmp/test/${PACK_NAME}`;
				const pub = makePackagePublishLayer();
				const wsPkg = makeWsPkg(PACK_NAME, PACK_VERSION, SHARED_DIR);

				// npmjs already has it with matching integrity; GitHub Packages does not.
				const npmLayer = NpmRegistry.layerSeeded({
					registries: {
						"https://registry.npmjs.org/": {
							[PACK_NAME]: { [PACK_VERSION]: { integrity: PACK_INTEGRITY } },
						},
					},
				});

				const targetA = new PublishTarget({
					name: PACK_NAME,
					registry: "https://registry.npmjs.org/",
					directory: SHARED_DIR,
					access: "public",
					provenance: false,
				});
				const targetB = new PublishTarget({
					name: PACK_NAME,
					registry: "https://npm.pkg.github.com/",
					directory: SHARED_DIR,
					access: "public",
					provenance: false,
				});
				const detected: DetectedRelease[] = [makeDetected(PACK_NAME, PACK_VERSION, wsPkg.path)];

				const result: PublishPackagesResult = yield* runPublishTargets(detected).pipe(
					Effect.provide(makeBaseLayers(pub.layer, npmLayer, wsPkg, [targetA, targetB])),
				);

				expect(result.success).toBe(true);
				expect(pub.packCalls).toHaveLength(1);
				expect(pub.publishTarballCalls).toHaveLength(1);
				expect(pub.publishTarballCalls[0]?.options.registry).toBe("https://npm.pkg.github.com/");

				const targets = result.packages[0]?.targets ?? [];
				expect(targets.filter((t) => t.status === "skipped")).toHaveLength(1);
				expect(targets.filter((t) => t.status === "published")).toHaveLength(1);
				expect(result.successfulTargets).toBe(2);
			}),
		);
	});

	describe("JSR target skipping", () => {
		it.effect("skips JSR targets with a warning and does not call npm publish/pack for them", () =>
			Effect.gen(function* () {
				const pub = makePackagePublishLayer();
				const wsPkg = makeWsPkg("@test/jsr-pkg", "1.0.0", "/tmp/test/jsr-pkg");
				const jsrTarget = new PublishTarget({
					name: "@test/jsr-pkg",
					registry: "https://jsr.io/",
					directory: "/tmp/test/jsr-pkg",
					access: "public",
					provenance: false,
				});
				const detected: DetectedRelease[] = [makeDetected("@test/jsr-pkg", "1.0.0", wsPkg.path)];

				const result: PublishPackagesResult = yield* runPublishTargets(detected).pipe(
					Effect.provide(makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [jsrTarget])),
				);

				// The JSR target is filtered out during target resolution, so the
				// package ends up with no targets at all — and nothing is packed.
				expect(pub.packCalls).toHaveLength(0);
				expect(pub.publishTarballCalls).toHaveLength(0);
				expect(result.packages[0]?.targets).toHaveLength(0);
			}),
		);
	});

	describe("batch error resilience", () => {
		it.effect("does not abort the batch when one package fails to pack", () =>
			Effect.gen(function* () {
				const failingPub = makePackagePublishLayer({ packFails: "simulated pack failure" });

				const pkgA = makeWsPkg("@test/fail-pkg", "2.0.0", "/tmp/test/fail-pkg");
				const pkgB = makeWsPkg("@test/ok-pkg", "1.0.0", "/tmp/test/ok-pkg");
				const targetA = makeNpmTarget("@test/fail-pkg", "/tmp/test/fail-pkg");
				const targetB = makeNpmTarget("@test/ok-pkg", "/tmp/test/ok-pkg");
				const detected: DetectedRelease[] = [
					makeDetected("@test/fail-pkg", "2.0.0", pkgA.path),
					makeDetected("@test/ok-pkg", "1.0.0", pkgB.path),
				];

				const layers = Layer.mergeAll(
					MemoryFileSystem.layer,
					loggerLayer,
					actionStateLayer,
					configProviderLayer,
					environmentLayer,
					outputsLayer,
					repoLayer,
					failingPub.layer,
					makeRegistryLayer(),
					makeAttestationLayer().layer,
					oidcUnavailableLayer,
					sigstoreLayer,
					makeWorkspaceDiscoveryLayer([pkgA, pkgB]),
					makePublishabilityLayer(
						new Map([
							["@test/fail-pkg", [targetA]],
							["@test/ok-pkg", [targetB]],
						]),
					),
				);

				const result: PublishPackagesResult = yield* runPublishTargets(detected).pipe(Effect.provide(layers));

				// Both packages are reported; the pack failure is a per-target `failed`
				// result rather than an aborted batch.
				expect(result.packages).toHaveLength(2);
				expect(result.success).toBe(false);
				const failPkg = result.packages.find((p) => p.name === "@test/fail-pkg");
				expect(failPkg?.targets[0]?.status).toBe("failed");
				expect(failPkg?.targets[0]?.error).toContain("pack");
			}),
		);
	});
});

describe("runPublishTargets — dist-tag and snapshot mode", () => {
	const SNAPSHOT_VERSION = PACK_VERSION; // pack reports PACK_VERSION; keep them equal unless testing drift
	const SNAPSHOT = { tag: "next", dryRun: false } as const;
	/** A registry that already knows the package (an older version), but not this one. */
	const knownPackageRegistry = () =>
		NpmRegistry.layerSeeded({ registries: { "https://registry.npmjs.org/": { [PACK_NAME]: { "0.9.0": {} } } } });
	const setup = (target: PublishTarget = makeNpmTarget(PACK_NAME, `/tmp/test/${PACK_NAME}`)) => {
		const wsPkg = makeWsPkg(PACK_NAME, SNAPSHOT_VERSION, `/tmp/test/${PACK_NAME}`);
		const detected: DetectedRelease[] = [makeDetected(PACK_NAME, SNAPSHOT_VERSION, wsPkg.path)];
		return { wsPkg, detected, target };
	};

	it.effect("passes the target's own dist-tag (latest for a final version) on a normal publish", () =>
		Effect.gen(function* () {
			const pub = makePackagePublishLayer();
			const { wsPkg, detected, target } = setup();
			const result = yield* runPublishTargets(detected).pipe(
				Effect.provide(makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [target])),
			);

			expect(pub.publishTarballCalls[0]?.options.tag).toBe("latest");
			expect(result.packages[0]?.targets[0]?.target.tag).toBe("latest");
		}),
	);

	it.effect("publishes under the snapshot tag and reports that tag on the target", () =>
		Effect.gen(function* () {
			const pub = makePackagePublishLayer();
			const { wsPkg, detected, target } = setup();
			const result = yield* runPublishTargets(detected, new Map(), [], SNAPSHOT).pipe(
				Effect.provide(makeBaseLayers(pub.layer, knownPackageRegistry(), wsPkg, [target])),
			);

			expect(result.success).toBe(true);
			expect(pub.publishTarballCalls).toHaveLength(1);
			expect(pub.publishTarballCalls[0]?.options.tag).toBe("next");
			expect(result.packages[0]?.targets[0]?.target.tag).toBe("next");
			expect(result.packages[0]?.targets[0]?.status).toBe("published");
		}),
	);

	it.effect("skips a package the registry has never seen, as a success, without uploading", () =>
		Effect.gen(function* () {
			const pub = makePackagePublishLayer();
			const { wsPkg, detected, target } = setup();
			const result = yield* runPublishTargets(detected, new Map(), [], SNAPSHOT).pipe(
				Effect.provide(makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [target])),
			);

			const t = result.packages[0]?.targets[0];
			expect(pub.publishTarballCalls).toHaveLength(0);
			expect(t?.status).toBe("skipped");
			expect(t?.skipReason).toBe("never-published");
			expect(t?.success).toBe(true);
			expect(result.success).toBe(true);
		}),
	);

	it.effect("probes never-published WITH the target's credential", () =>
		Effect.gen(function* () {
			const probed: Array<{ name: string; registry: string | undefined; token: string | undefined }> = [];
			const registry = NpmRegistry.layerTest({
				versions: (name, target) =>
					Effect.sync(() => {
						const credential = target?.credential;
						probed.push({
							name,
							registry: target?.registry,
							token: credential?.kind === "token" ? Redacted.value(credential.token) : undefined,
						});
						return Option.some(["0.9.0"]);
					}),
				version: () => Effect.succeed(Option.none()),
			});
			const gpr = new PublishTarget({
				name: PACK_NAME,
				registry: "https://npm.pkg.github.com/",
				directory: `/tmp/test/${PACK_NAME}`,
				access: "restricted",
				provenance: false,
			});
			const pub = makePackagePublishLayer();
			const { wsPkg, detected } = setup(gpr);
			yield* runPublishTargets(detected, new Map(), [], SNAPSHOT).pipe(
				Effect.provide(makeBaseLayers(pub.layer, registry, wsPkg, [gpr])),
			);

			// `actionStateLayer` serves the GitHub Packages token.
			expect(probed).toEqual([
				{ name: PACK_NAME, registry: "https://npm.pkg.github.com/", token: "ghp-fixture-token" },
			]);
		}),
	);

	it.effect("FAILS (never skips) when the never-published probe cannot read the registry", () =>
		Effect.gen(function* () {
			const registry = NpmRegistry.layerTest({
				versions: (name, target) =>
					Effect.fail(new RegistryReadError({ kind: "transport", package: name, registry: target?.registry ?? "" })),
			});
			const pub = makePackagePublishLayer();
			const { wsPkg, detected, target } = setup();
			const result = yield* runPublishTargets(detected, new Map(), [], SNAPSHOT).pipe(
				Effect.provide(makeBaseLayers(pub.layer, registry, wsPkg, [target])),
			);

			const t = result.packages[0]?.targets[0];
			expect(result.success).toBe(false);
			expect(t?.status).toBe("failed");
			expect(t?.skipReason).toBeUndefined();
			expect(t?.error).toMatch(/registry lookup failed/);
			expect(pub.publishTarballCalls).toHaveLength(0);
		}),
	);

	it.effect("fails a restricted package whose anonymous probe reads [] instead of skipping it", () =>
		Effect.gen(function* () {
			const restricted = new PublishTarget({
				name: PACK_NAME,
				registry: "https://registry.npmjs.org/",
				directory: `/tmp/test/${PACK_NAME}`,
				access: "restricted",
				provenance: false,
			});
			const pub = makePackagePublishLayer();
			const { wsPkg, detected } = setup(restricted);
			const result = yield* runPublishTargets(detected, new Map(), [], SNAPSHOT).pipe(
				Effect.provide(makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [restricted])),
			);

			const t = result.packages[0]?.targets[0];
			expect(t?.status).toBe("failed");
			expect(t?.error).toMatch(/npm-token/);
		}),
	);

	it.effect("fails every target when the built version does not match the applied snapshot version", () =>
		Effect.gen(function* () {
			const pub = makePackagePublishLayer(); // pack reports PACK_VERSION (1.0.0)
			const wsPkg = makeWsPkg(PACK_NAME, "1.1.0-next-20260927051500", `/tmp/test/${PACK_NAME}`);
			const detected = [makeDetected(PACK_NAME, "1.1.0-next-20260927051500", wsPkg.path)];
			const target = makeNpmTarget(PACK_NAME, `/tmp/test/${PACK_NAME}`);
			// No registry member is stubbed: a probe here would die, proving the guard ran first.
			const result = yield* runPublishTargets(detected, new Map(), [], SNAPSHOT).pipe(
				Effect.provide(makeBaseLayers(pub.layer, NpmRegistry.layerTest(), wsPkg, [target])),
			);

			expect(result.success).toBe(false);
			expect(result.packages[0]?.targets[0]?.error).toMatch(/does not match the snapshot version/);
			expect(pub.publishTarballCalls).toHaveLength(0);
		}),
	);

	it.effect("writes no GitHub attestation in snapshot mode, even for a provenance target", () =>
		Effect.gen(function* () {
			const attestation = makeAttestationLayer();
			const pub = makePackagePublishLayer();
			const provenanceTarget = new PublishTarget({
				name: PACK_NAME,
				registry: "https://registry.npmjs.org/",
				directory: `/tmp/test/${PACK_NAME}`,
				access: "public",
				provenance: true,
			});
			const { wsPkg, detected } = setup(provenanceTarget);
			yield* runPublishTargets(detected, new Map(), [], SNAPSHOT).pipe(
				Effect.provide(makeBaseLayers(pub.layer, knownPackageRegistry(), wsPkg, [provenanceTarget], attestation.layer)),
			);

			expect(pub.publishTarballCalls[0]?.options.provenance).toBe(true);
			expect(attestation.uploads).toHaveLength(0);
			expect(attestation.listed).toHaveLength(0);
		}),
	);

	it.effect("in dry-run, packs and probes but never uploads", () =>
		Effect.gen(function* () {
			const pub = makePackagePublishLayer();
			const { wsPkg, detected, target } = setup();
			const result = yield* runPublishTargets(detected, new Map(), [], { tag: "next", dryRun: true }).pipe(
				Effect.provide(makeBaseLayers(pub.layer, knownPackageRegistry(), wsPkg, [target])),
			);

			const t = result.packages[0]?.targets[0];
			expect(pub.packCalls).toHaveLength(1);
			expect(pub.publishTarballCalls).toHaveLength(0);
			expect(t?.status).toBe("skipped");
			expect(t?.skipReason).toBe("dry-run");
			expect(result.success).toBe(true);
		}),
	);

	// Issue #459. Phase 3 (no snapshot options) read `dry-run` everywhere except
	// here: the upload ran unconditionally, and because a dry-run result is
	// `skipped`, which counts as success for the group, gating the upload alone
	// would still have signed and uploaded a real attestation.
	it.effect("in a Phase 3 dry-run, packs and probes but neither uploads nor attests", () =>
		Effect.gen(function* () {
			const pub = makePackagePublishLayer();
			const attestation = makeAttestationLayer();
			const { wsPkg, detected } = setup();
			const target = new PublishTarget({
				name: PACK_NAME,
				registry: "https://registry.npmjs.org/",
				directory: `/tmp/test/${PACK_NAME}`,
				access: "public",
				provenance: true,
			});
			const result = yield* runPublishTargets(detected, new Map(), [], undefined, { dryRun: true }).pipe(
				Effect.provide(makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [target], attestation.layer)),
			);

			const t = result.packages[0]?.targets[0];
			expect(pub.packCalls).toHaveLength(1);
			expect(pub.publishTarballCalls).toHaveLength(0);
			expect(attestation.uploads).toHaveLength(0);
			expect(t?.status).toBe("skipped");
			expect(t?.skipReason).toBe("dry-run");
			expect(t?.target.tag).toBe("latest");
			expect(result.success).toBe(true);
		}),
	);

	it.effect("still uploads and attests the same Phase 3 target when dry-run is off", () =>
		Effect.gen(function* () {
			const pub = makePackagePublishLayer();
			const attestation = makeAttestationLayer();
			const { wsPkg, detected } = setup();
			const target = new PublishTarget({
				name: PACK_NAME,
				registry: "https://registry.npmjs.org/",
				directory: `/tmp/test/${PACK_NAME}`,
				access: "public",
				provenance: true,
			});
			yield* runPublishTargets(detected, new Map(), [], undefined, { dryRun: false }).pipe(
				Effect.provide(makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [target], attestation.layer)),
			);

			// Positive control: the dry-run case above is only meaningful if this
			// identical setup does upload and attest.
			expect(pub.publishTarballCalls).toHaveLength(1);
			expect(attestation.uploads).toHaveLength(1);
		}),
	);

	it.effect("carries the snapshot tag through the token-auth retry, so a fallback can never claim latest", () =>
		Effect.gen(function* () {
			const calls: PublishOptions[] = [];
			const pub = PackagePublish.layerTest({
				setupAuth: () => Effect.void,
				pack: () => Effect.succeed(makePackResult()),
				publishTarball: (_path, options) =>
					Effect.suspend(() => {
						calls.push(options);
						return calls.length === 1
							? Effect.fail(new PublishError({ kind: "publish", registry: options.registry, output: "E404" }))
							: Effect.succeed({ auth: "unknown" as const });
					}),
			});
			const { wsPkg, detected, target } = setup();
			yield* runPublishTargets(detected, new Map(), [], SNAPSHOT).pipe(
				Effect.provide(
					Layer.merge(
						makeBaseLayers(pub, knownPackageRegistry(), wsPkg, [target]),
						ActionInput.layer({ "npm-token": "npm-secret" }),
					),
				),
			);

			expect(calls.map((c) => c.tag)).toEqual(["next", "next"]);
			expect(calls[1]?.tokenAuth).toBe(true);
		}),
	);
});

// ─── Per-target release filter ────────────────────────────────────────────────

/**
 * The real silk-engine detector over an in-memory volume, so the join from a
 * detected target to its `publishConfig.targets` declaration is exercised.
 *
 * @remarks
 * `makeBaseLayers` stubs the detector, which can never carry a `releases`
 * channel. These tests need the real one: the `releases` filter lives in
 * `SilkPublishability.resolveReleaseTargets`, not in the detector. Seed the
 * files that function reads (`package.json`, `dist/prod/targets.json`).
 */
const FILTER_ROOT = "/ws";
const PNPR = "https://pnpr.example.com/";

const filterManifest = (name: string, targets: Record<string, unknown>) => ({
	name,
	version: "1.0.0",
	private: true,
	publishConfig: { access: "public", targets },
});

const filterVolume = (files: Record<string, unknown>) =>
	MemoryFileSystem.layerWith(
		Object.fromEntries(
			Object.entries(files).map(([path, content]) => [path, MemoryFileSystem.file(JSON.stringify(content))]),
		),
	);

const makeFilterLayers = (
	pubLayer: Layer.Layer<PackagePublish>,
	npmLayer: Layer.Layer<NpmRegistry>,
	wsPkgs: WorkspacePackage[],
	files: Record<string, unknown>,
	logger: Layer.Layer<ActionLogger> = loggerLayer,
) =>
	Layer.mergeAll(
		logger,
		actionStateLayer,
		configProviderLayer,
		environmentLayer,
		outputsLayer,
		repoLayer,
		pubLayer,
		npmLayer,
		makeAttestationLayer().layer,
		oidcUnavailableLayer,
		sigstoreLayer,
		makeWorkspaceDiscoveryLayer(wsPkgs),
		SilkPublishability.layer,
	).pipe(Layer.provideMerge(filterVolume(files)));

const makeFilterPkg = (name: string, version: string, path = `${FILTER_ROOT}/pkg`): WorkspacePackage =>
	WorkspacePackage.make({
		name,
		version,
		path,
		packageJsonPath: `${path}/package.json`,
		relativePath: "pkg",
		workspaceRoot: FILTER_ROOT,
	});

const packFor = (version: string): PackedTarball =>
	PackedTarball.make({
		tarballPath: "/tmp/test/pkg.tgz",
		name: PACK_NAME,
		version,
		sha256Hex: SUBJECT_SHA,
		packedSize: 1,
		unpackedSize: 1,
		fileCount: 1,
		integrity: PACK_INTEGRITY,
	} as Parameters<typeof PackedTarball.make>[0]);

const npmStablePnprAll = { npm: { releases: "stable" }, pnpr: { registry: PNPR, releases: "all" } };

describe("runPublishTargets — per-target release filter", () => {
	const run = (version: string, snapshot?: { tag: string; dryRun: boolean }, registry?: Layer.Layer<NpmRegistry>) => {
		const pub = makePackagePublishLayer({ packResult: packFor(version) });
		const wsPkg = makeFilterPkg(PACK_NAME, version);
		const effect = runPublishTargets([makeDetected(PACK_NAME, version, wsPkg.path)], new Map(), [], snapshot).pipe(
			Effect.provide(
				makeFilterLayers(pub.layer, registry ?? makeRegistryLayer(), [wsPkg], {
					[`${wsPkg.path}/package.json`]: filterManifest(PACK_NAME, npmStablePnprAll),
				}),
			),
		);
		return { pub, effect };
	};

	it.effect("skips a stable-only target at a prerelease without packing it, and publishes the rest under beta", () =>
		Effect.gen(function* () {
			const { pub, effect } = run("1.2.0-beta.0");
			const result = yield* effect;

			const targets = result.packages[0]?.targets ?? [];
			const filtered = targets.find((t) => t.target.registry === "https://registry.npmjs.org");
			expect(filtered?.status).toBe("skipped");
			expect(filtered?.skipReason).toBe("filtered-by-releases");
			expect(filtered?.success).toBe(true);
			expect(pub.packCalls).toHaveLength(1);
			expect(pub.publishTarballCalls).toHaveLength(1);
			expect(pub.publishTarballCalls[0]?.options.registry).toBe(PNPR);
			expect(pub.publishTarballCalls[0]?.options.tag).toBe("beta");
			expect(targets.find((t) => t.target.registry === PNPR)?.target.tag).toBe("beta");
			expect(result.success).toBe(true);
			// A filtered target is neither attempted nor published: the tally must
			// not read "2/1".
			expect(result.totalTargets).toBe(1);
			expect(result.successfulTargets).toBe(1);
		}),
	);

	it.effect("publishes every target under latest at a stable version", () =>
		Effect.gen(function* () {
			const { pub, effect } = run("1.2.0");
			const result = yield* effect;

			expect(pub.publishTarballCalls.map((c) => c.options.tag)).toEqual(["latest", "latest"]);
			expect(result.packages[0]?.targets.every((t) => t.status === "published")).toBe(true);
		}),
	);

	it.effect("lets the snapshot tag win over the target's own dist-tag", () =>
		Effect.gen(function* () {
			const known = NpmRegistry.layerSeeded({ registries: { [PNPR]: { [PACK_NAME]: { "0.9.0": {} } } } });
			const { pub, effect } = run("1.2.0-beta.0", { tag: "next", dryRun: false }, known);
			const result = yield* effect;

			expect(pub.publishTarballCalls[0]?.options.tag).toBe("next");
			expect(result.packages[0]?.targets.find((t) => t.target.registry === PNPR)?.target.tag).toBe("next");
		}),
	);

	it.effect("fails only the workspace whose targets.json binding is violated; the next workspace still publishes", () =>
		Effect.gen(function* () {
			const pub = makePackagePublishLayer({ packResult: packFor("1.2.0") });
			const bad = makeFilterPkg("@scope/bad", "1.2.0", "/ws/bad");
			const good = makeFilterPkg("@scope/good", "1.2.0", "/ws/good");
			const result = yield* runPublishTargets([
				makeDetected(bad.name, "1.2.0", bad.path),
				makeDetected(good.name, "1.2.0", good.path),
			]).pipe(
				Effect.provide(
					makeFilterLayers(pub.layer, makeRegistryLayer(), [bad, good], {
						[`${bad.path}/package.json`]: filterManifest(bad.name, npmStablePnprAll),
						[`${bad.path}/dist/prod/targets.json`]: {
							groups: [{ id: "npm", name: bad.name, dir: "dist/prod/npm/pkg" }],
							targets: [
								{ id: "npm", group: "npm", name: bad.name, registry: "https://registry.npmjs.org" },
								{ id: "pnpr", group: "ghost", name: bad.name, registry: PNPR },
							],
						},
						[`${good.path}/package.json`]: filterManifest(good.name, { pnpr: { registry: PNPR } }),
					}),
				),
			);

			const badPkg = result.packages.find((p) => p.name === bad.name);
			const goodPkg = result.packages.find((p) => p.name === good.name);
			expect(badPkg?.targets).toHaveLength(2);
			expect(badPkg?.targets.every((t) => t.status === "failed" && t.success === false)).toBe(true);
			// The message is upstream prose, not a contract; its tag and fields are
			// pinned in resolve-target-specs.test.ts. Here: every target carries one.
			expect(badPkg?.targets.every((t) => typeof t.error === "string" && t.error.length > 0)).toBe(true);
			expect(goodPkg?.targets.map((t) => t.status)).toEqual(["published"]);
			expect(pub.packCalls).toHaveLength(1);
			expect(result.success).toBe(false);
		}),
	);

	it.effect(
		"fails only the workspace that declares an unknown releases channel; the next workspace still publishes",
		() =>
			Effect.gen(function* () {
				const pub = makePackagePublishLayer({ packResult: packFor("1.2.0") });
				const bad = makeFilterPkg("@scope/bad", "1.2.0", "/ws/bad");
				const good = makeFilterPkg("@scope/good", "1.2.0", "/ws/good");
				const result = yield* runPublishTargets([
					makeDetected(bad.name, "1.2.0", bad.path),
					makeDetected(good.name, "1.2.0", good.path),
				]).pipe(
					Effect.provide(
						makeFilterLayers(pub.layer, makeRegistryLayer(), [bad, good], {
							[`${bad.path}/package.json`]: filterManifest(bad.name, {
								npm: { releases: "final" },
								pnpr: { registry: PNPR, releases: "all" },
							}),
							[`${good.path}/package.json`]: filterManifest(good.name, { pnpr: { registry: PNPR } }),
						}),
					),
				);

				const badPkg = result.packages.find((p) => p.name === bad.name);
				const goodPkg = result.packages.find((p) => p.name === good.name);
				expect(badPkg?.targets).toHaveLength(2);
				expect(badPkg?.targets.every((t) => t.status === "failed" && t.success === false)).toBe(true);
				expect(badPkg?.targets.every((t) => typeof t.error === "string" && t.error.length > 0)).toBe(true);
				expect(goodPkg?.targets.map((t) => t.status)).toEqual(["published"]);
				expect(pub.packCalls).toHaveLength(1);
				expect(result.success).toBe(false);
			}),
	);

	// The kit produces provenance only for registry.npmjs.org. GitHub Packages
	// defaults provenance to true and has always ignored it silently, so warning
	// there would be noise on every run; a CUSTOM registry that asked for it is
	// the case where the declaration is silently false.
	it.effect("warns once that a custom registry gets no provenance, and stays quiet for GitHub Packages", () =>
		Effect.gen(function* () {
			const warnings: string[] = [];
			const capture = Logger.make<unknown, void>(({ message, logLevel }) => {
				if (logLevel === "Warn") warnings.push(Array.isArray(message) ? message.join(" ") : String(message));
			});
			const pub = makePackagePublishLayer({ packResult: packFor("1.2.0") });
			const wsPkg = makeFilterPkg(PACK_NAME, "1.2.0");
			yield* runPublishTargets([makeDetected(PACK_NAME, "1.2.0", wsPkg.path)]).pipe(
				Effect.provide(
					makeFilterLayers(
						pub.layer,
						makeRegistryLayer(),
						[wsPkg],
						{
							[`${wsPkg.path}/package.json`]: filterManifest(PACK_NAME, {
								pnpr: { registry: PNPR, provenance: true },
								github: true,
							}),
						},
						ActionLogger.layerTest(),
					),
				),
				Effect.provide(Logger.layer([capture])),
			);

			// Other warnings mention provenance (the best-effort attestation has no
			// OIDC here), so select the one this behaviour owns by its wording.
			const provenanceWarnings = warnings.filter((w) => /publishes without it/.test(w));
			// Each warning names its target host first (`[publish] <host>: …`).
			// Comparing that host exactly, rather than searching the line for a
			// hostname, also proves GitHub Packages produced no warning.
			const warnedHosts = provenanceWarnings.map((w) => /^\[publish\] ([^:\s]+):/.exec(w)?.[1]);
			expect(warnedHosts).toEqual(["pnpr.example.com"]);
			expect(provenanceWarnings[0]).toMatch(/registry\.npmjs\.org/);
		}),
	);
});

// ─── Per-target explanation: target key, channel and auth ───────────────────

describe("runPublishTargets — target key and channel", () => {
	it.effect("records each target's publishConfig.targets key and releases channel, filtered or not", () =>
		Effect.gen(function* () {
			const pub = makePackagePublishLayer({ packResult: packFor("1.2.0-beta.0") });
			const wsPkg = makeFilterPkg(PACK_NAME, "1.2.0-beta.0");
			const result = yield* runPublishTargets([makeDetected(PACK_NAME, "1.2.0-beta.0", wsPkg.path)]).pipe(
				Effect.provide(
					makeFilterLayers(pub.layer, makeRegistryLayer(), [wsPkg], {
						[`${wsPkg.path}/package.json`]: filterManifest(PACK_NAME, npmStablePnprAll),
					}),
				),
			);

			const targets = result.packages[0]?.targets ?? [];
			const byRegistry = new Map(targets.map((t) => [t.target.registry, t.targetRef]));
			expect(byRegistry.get("https://registry.npmjs.org")).toEqual({ id: "npm", releases: "stable" });
			expect(byRegistry.get(PNPR)).toEqual({ id: "pnpr", releases: "all" });
		}),
	);

	it.effect("records no target key when the workspace's targets could not be resolved", () =>
		Effect.gen(function* () {
			const pub = makePackagePublishLayer({ packResult: packFor("1.2.0") });
			const bad = makeFilterPkg("@scope/bad", "1.2.0", "/ws/bad");
			const result = yield* runPublishTargets([makeDetected(bad.name, "1.2.0", bad.path)]).pipe(
				Effect.provide(
					makeFilterLayers(pub.layer, makeRegistryLayer(), [bad], {
						[`${bad.path}/package.json`]: filterManifest(bad.name, { npm: { releases: "final" } }),
					}),
				),
			);

			const targets = result.packages[0]?.targets ?? [];
			expect(targets.length).toBeGreaterThan(0);
			expect(targets.every((t) => t.status === "failed" && t.targetRef === undefined)).toBe(true);
		}),
	);
});

describe("runPublishTargets — auth record", () => {
	const OIDC_ENV = ActionEnvironment.layerTest({
		ACTIONS_ID_TOKEN_REQUEST_URL: "https://oidc.example/token",
		ACTIONS_ID_TOKEN_REQUEST_TOKEN: "oidc-request-token",
	});
	const NPM_TOKEN = ActionInput.layer({ "npm-token": "npm-secret" });
	const DIR = `/tmp/test/${PACK_NAME}`;
	const setup = () => {
		const wsPkg = makeWsPkg(PACK_NAME, PACK_VERSION, DIR);
		return { wsPkg, detected: [makeDetected(PACK_NAME, PACK_VERSION, wsPkg.path)] };
	};
	/** A publish double whose first `publishTarball` fails and every later one succeeds. */
	const failingFirst = (failAll = false) => {
		const calls: PublishOptions[] = [];
		const layer = PackagePublish.layerTest({
			setupAuth: () => Effect.void,
			pack: () => Effect.succeed(makePackResult()),
			publishTarball: (_path, options) =>
				Effect.suspend(() => {
					calls.push(options);
					return calls.length === 1 || failAll
						? Effect.fail(new PublishError({ kind: "publish", registry: options.registry, output: "E404 oidc" }))
						: Effect.succeed({ auth: "configured-credential" as const });
				}),
		});
		return { calls, layer };
	};

	it.effect("records token auth from the github-token input for a GitHub Packages publish", () =>
		Effect.gen(function* () {
			const pub = makePackagePublishLayer();
			const { wsPkg, detected } = setup();
			const ghp = new PublishTarget({
				name: PACK_NAME,
				registry: "https://npm.pkg.github.com/",
				directory: DIR,
				access: "restricted",
				provenance: false,
			});
			const result = yield* runPublishTargets(detected).pipe(
				Effect.provide(Layer.merge(makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [ghp]), OIDC_ENV)),
			);

			expect(result.packages[0]?.targets[0]?.auth).toEqual({
				method: "token",
				credential: "github-token",
				fallback: null,
				observed: "unknown",
			});
		}),
	);

	// Trusted publishing exists only on registry.npmjs.org. Offering the OIDC env
	// to a custom registry makes npm attempt an exchange that 404s and then fall
	// back to the npmrc token on its own, so the record would claim an auth
	// method that never authenticated.
	it.effect("publishes a custom registry with token auth from the first attempt, even with the OIDC env present", () =>
		Effect.gen(function* () {
			const pub = makePackagePublishLayer();
			const { wsPkg, detected } = setup();
			const custom = new PublishTarget({
				name: PACK_NAME,
				registry: "https://pnpr.example.com/",
				directory: DIR,
				access: "public",
				provenance: false,
			});
			const result = yield* runPublishTargets(detected, new Map(), [
				{ registry: "https://pnpr.example.com/", token: Redacted.make("pnpr-secret") },
			]).pipe(Effect.provide(Layer.merge(makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [custom]), OIDC_ENV)));

			expect(pub.publishTarballCalls[0]?.options.tokenAuth).toBe(true);
			expect(result.packages[0]?.targets[0]?.auth).toEqual({
				method: "token",
				credential: "custom-registries",
				fallback: null,
				observed: "unknown",
			});
		}),
	);

	it.effect(
		"records trusted publishing, with no token, when the OIDC env reached npm and the first attempt landed",
		() =>
			Effect.gen(function* () {
				const pub = makePackagePublishLayer();
				const { wsPkg, detected } = setup();
				const result = yield* runPublishTargets(detected).pipe(
					Effect.provide(
						Layer.merge(
							makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [makeNpmTarget(PACK_NAME, DIR)]),
							OIDC_ENV,
						),
					),
				);

				expect(pub.publishTarballCalls[0]?.options.tokenAuth).toBe(false);
				expect(result.packages[0]?.targets[0]?.auth).toEqual({
					method: "trusted-publishing",
					credential: null,
					fallback: null,
					observed: "unknown",
				});
			}),
	);

	it.effect("records npm's own answer that the trusted-publishing exchange succeeded", () =>
		Effect.gen(function* () {
			const pub = makePackagePublishLayer({ authPath: "oidc-exchange" });
			const { wsPkg, detected } = setup();
			const result = yield* runPublishTargets(detected).pipe(
				Effect.provide(
					Layer.merge(makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [makeNpmTarget(PACK_NAME, DIR)]), OIDC_ENV),
				),
			);

			expect(result.packages[0]?.targets[0]?.auth).toEqual({
				method: "trusted-publishing",
				credential: null,
				fallback: null,
				observed: "oidc-exchange",
			});
		}),
	);

	it.effect("keeps both sides when trusted publishing was offered and npm used the configured credential", () =>
		Effect.gen(function* () {
			const pub = makePackagePublishLayer({ authPath: "configured-credential" });
			const { wsPkg, detected } = setup();
			const result = yield* runPublishTargets(detected).pipe(
				Effect.provide(
					Layer.merge(makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [makeNpmTarget(PACK_NAME, DIR)]), OIDC_ENV),
				),
			);

			const auth = result.packages[0]?.targets[0]?.auth;
			expect(auth?.method).toBe("trusted-publishing");
			expect(auth?.observed).toBe("configured-credential");
		}),
	);

	it.effect("records token auth when the runner exposes no OIDC env, naming the npm-token input", () =>
		Effect.gen(function* () {
			const pub = makePackagePublishLayer();
			const { wsPkg, detected } = setup();
			const result = yield* runPublishTargets(detected).pipe(
				Effect.provide(
					Layer.merge(
						makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [makeNpmTarget(PACK_NAME, DIR)]),
						NPM_TOKEN,
					),
				),
			);

			expect(result.packages[0]?.targets[0]?.auth).toEqual({
				method: "token",
				credential: "npm-token",
				fallback: null,
				observed: "unknown",
			});
		}),
	);

	it.effect("records the token fallback and why it fired when trusted publishing failed and the retry landed", () =>
		Effect.gen(function* () {
			const pub = failingFirst();
			const { wsPkg, detected } = setup();
			const result = yield* runPublishTargets(detected).pipe(
				Effect.provide(
					Layer.mergeAll(
						makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [makeNpmTarget(PACK_NAME, DIR)]),
						OIDC_ENV,
						NPM_TOKEN,
					),
				),
			);

			const t = result.packages[0]?.targets[0];
			expect(t?.status).toBe("published");
			expect(pub.calls.map((c) => c.tokenAuth)).toEqual([false, true]);
			expect(t?.auth?.method).toBe("token");
			expect(t?.auth?.credential).toBe("npm-token");
			expect(t?.auth?.fallback?.from).toBe("trusted-publishing");
			expect(t?.auth?.fallback?.reason).toContain("E404 oidc");
			expect(t?.auth?.observed).toBe("configured-credential");
		}),
	);

	it.effect("names a token first attempt as the fallback's origin when the runner exposed no OIDC env", () =>
		Effect.gen(function* () {
			const pub = failingFirst();
			const { wsPkg, detected } = setup();
			const result = yield* runPublishTargets(detected).pipe(
				Effect.provide(
					Layer.merge(
						makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [makeNpmTarget(PACK_NAME, DIR)]),
						NPM_TOKEN,
					),
				),
			);

			expect(result.packages[0]?.targets[0]?.auth?.fallback?.from).toBe("token");
		}),
	);

	it.effect("records the auth that was attempted on a target whose upload failed", () =>
		Effect.gen(function* () {
			const pub = failingFirst(true);
			const { wsPkg, detected } = setup();
			const result = yield* runPublishTargets(detected).pipe(
				Effect.provide(
					Layer.merge(makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [makeNpmTarget(PACK_NAME, DIR)]), OIDC_ENV),
				),
			);

			const t = result.packages[0]?.targets[0];
			expect(t?.status).toBe("failed");
			expect(t?.auth).toEqual({ method: "trusted-publishing", credential: null, fallback: null, observed: null });
		}),
	);

	it.effect("records no auth on a recovered target, which never uploaded", () =>
		Effect.gen(function* () {
			const pub = makePackagePublishLayer();
			const { wsPkg, detected } = setup();
			const result = yield* runPublishTargets(detected).pipe(
				Effect.provide(
					makeBaseLayers(pub.layer, makeRegistryLayer({ integrity: PACK_INTEGRITY }), wsPkg, [
						makeNpmTarget(PACK_NAME, DIR),
					]),
				),
			);

			const t = result.packages[0]?.targets[0];
			expect(t?.skipReason).toBe("already-published-identical");
			expect(t?.auth).toBeUndefined();
		}),
	);

	it.effect("names the custom-registries input as the credential for a custom registry", () =>
		Effect.gen(function* () {
			const CUSTOM = "https://registry.example.com/";
			const pub = makePackagePublishLayer();
			const { wsPkg, detected } = setup();
			const custom = new PublishTarget({
				name: PACK_NAME,
				registry: CUSTOM,
				directory: DIR,
				access: "restricted",
				provenance: false,
			});
			const result = yield* runPublishTargets(detected, new Map(), [
				{ registry: CUSTOM, token: Redacted.make("custom-registry-token") },
			]).pipe(Effect.provide(makeBaseLayers(pub.layer, makeRegistryLayer(), wsPkg, [custom])));

			expect(result.packages[0]?.targets[0]?.auth?.credential).toBe("custom-registries");
		}),
	);
});

// ─── The per-target log line and the failure explanations ─────────────────────

describe("runPublishTargets — log lines", () => {
	const DIR = `/tmp/test/${PACK_NAME}`;
	const CUSTOM = "https://registry.example.com/";
	const OIDC_ENV = ActionEnvironment.layerTest({
		ACTIONS_ID_TOKEN_REQUEST_URL: "https://oidc.example/token",
		ACTIONS_ID_TOKEN_REQUEST_TOKEN: "oidc-request-token",
	});
	const NPM_TOKEN = ActionInput.layer({ "npm-token": "npm-secret" });
	/** Every `Effect.log*` line, with its level. `ActionLogger.layerTest()` keeps the capture alive. */
	const capture = () => {
		const lines: Array<{ readonly level: string; readonly text: string }> = [];
		const layer = Logger.layer([
			Logger.make<unknown, void>(({ message, logLevel }) => {
				lines.push({ level: logLevel, text: Array.isArray(message) ? message.join(" ") : String(message) });
			}),
		]);
		return { lines, layer, text: () => lines.map((l) => l.text).join("\n") };
	};
	const customTarget = new PublishTarget({
		name: PACK_NAME,
		registry: CUSTOM,
		directory: DIR,
		access: "restricted",
		provenance: false,
	});
	const setup = () => {
		const wsPkg = makeWsPkg(PACK_NAME, PACK_VERSION, DIR);
		return { wsPkg, detected: [makeDetected(PACK_NAME, PACK_VERSION, wsPkg.path)] };
	};

	it.effect("names the target key, the host once, the dist-tag and the credential on a published line", () =>
		Effect.gen(function* () {
			const logs = capture();
			const pub = makePackagePublishLayer({ packResult: packFor("1.2.0") });
			const wsPkg = makeFilterPkg(PACK_NAME, "1.2.0");
			yield* runPublishTargets([makeDetected(PACK_NAME, "1.2.0", wsPkg.path)], new Map(), [
				{ registry: PNPR, token: Redacted.make("pnpr-token") },
			]).pipe(
				Effect.provide(
					makeFilterLayers(
						pub.layer,
						makeRegistryLayer(),
						[wsPkg],
						{ [`${wsPkg.path}/package.json`]: filterManifest(PACK_NAME, { pnpr: { registry: PNPR } }) },
						ActionLogger.layerTest(),
					),
				),
				Effect.provide(logs.layer),
			);

			const line = logs.lines.find((l) => l.text.includes("⬆"))?.text ?? "";
			expect(line).toContain("⬆ pnpr · pnpr.example.com · published → latest");
			expect(line).toContain("auth: token (custom-registries)");
			expect(line.match(/pnpr\.example\.com/g)).toHaveLength(1);
		}),
	);

	it.effect("explains a trusted-publishing fallback and marks the line with it", () =>
		Effect.gen(function* () {
			const logs = capture();
			let calls = 0;
			const pub = PackagePublish.layerTest({
				setupAuth: () => Effect.void,
				pack: () => Effect.succeed(makePackResult()),
				publishTarball: (_path, options) =>
					Effect.suspend(() =>
						++calls === 1
							? Effect.fail(new PublishError({ kind: "publish", registry: options.registry, output: "E404 oidc" }))
							: Effect.succeed({ auth: "unknown" as const }),
					),
			});
			const { wsPkg, detected } = setup();
			yield* runPublishTargets(detected).pipe(
				Effect.provide(
					Layer.mergeAll(
						makeBaseLayers(
							pub,
							makeRegistryLayer(),
							wsPkg,
							[makeNpmTarget(PACK_NAME, DIR)],
							makeAttestationLayer().layer,
							ActionLogger.layerTest(),
						),
						OIDC_ENV,
						NPM_TOKEN,
					),
				),
				Effect.provide(logs.layer),
			);

			const warning = logs.lines.find((l) => l.level === "Warn" && l.text.includes("retrying"))?.text ?? "";
			expect(warning).toMatch(/no trusted publisher is configured for @test\/pkg/);
			expect(warning).toMatch(/provenance off/);
			expect(logs.text()).toContain("auth: token (npm-token) after trusted publishing failed");
		}),
	);

	it.effect("names the custom-registries line when the npmrc write for a custom registry fails", () =>
		Effect.gen(function* () {
			const logs = capture();
			const pub = PackagePublish.layerTest({
				setupAuth: (input) =>
					Effect.fail(new PublishError({ kind: "auth", registry: input.registry, output: "EACCES" })),
				pack: () => Effect.succeed(makePackResult()),
				publishTarball: () => Effect.succeed({ auth: "unknown" as const }),
			});
			const { wsPkg, detected } = setup();
			yield* runPublishTargets(detected, new Map(), [{ registry: CUSTOM, token: Redacted.make("custom-token") }]).pipe(
				Effect.provide(
					makeBaseLayers(
						pub,
						makeRegistryLayer(),
						wsPkg,
						[customTarget],
						makeAttestationLayer().layer,
						ActionLogger.layerTest(),
					),
				),
				Effect.provide(logs.layer),
			);

			const warning = logs.lines.find((l) => l.text.includes("setupAuth failed"))?.text ?? "";
			expect(warning).toContain("`custom-registries` line for registry.example.com");
		}),
	);

	it.effect("explains a 403 integrity probe on a custom registry as a missing read credential", () =>
		Effect.gen(function* () {
			const logs = capture();
			const pub = makePackagePublishLayer();
			const registry = NpmRegistry.layerTest({
				version: (name, _version, target) =>
					Effect.fail(
						new RegistryReadError({ kind: "status", status: 403, package: name, registry: target?.registry ?? "" }),
					),
			});
			const { wsPkg, detected } = setup();
			const result = yield* runPublishTargets(detected).pipe(
				Effect.provide(
					makeBaseLayers(
						pub.layer,
						registry,
						wsPkg,
						[customTarget],
						makeAttestationLayer().layer,
						ActionLogger.layerTest(),
					),
				),
				Effect.provide(logs.layer),
			);

			const error = logs.lines.find((l) => l.level === "Error" && l.text.includes("integrity probe"))?.text ?? "";
			expect(error).toMatch(/requires a read credential/);
			expect(error).toContain("_authToken");
			expect(result.packages[0]?.targets[0]?.error).toMatch(/requires a read credential/);
			expect(logs.text()).toContain("⬆ registry.example.com · probe-failed");
		}),
	);
});

// ─── OPS-143: keyless publishing to pnpr with a minted workload credential ─────

describe("runPublishTargets — pnpr workload credential (OPS-143)", () => {
	// A `_pnprWorkload` registry publishes with `pnpr_workload_<jwt>`, minted
	// from the job's OIDC token right before the PUT. pnpr accepts it ONLY for
	// the PUT; every read must carry the paired `_authToken` reader.
	const SAVVY = "https://registry.savvyweb.systems/npm/~savvy/";
	const AUDIENCE = "https://registry.savvyweb.systems";
	const READER = "fake-release-reader-token";
	const JWT = "fake-oidc-jwt";
	const WORKLOAD = `pnpr_workload_${JWT}`;
	const SHARED_DIR = `/tmp/test/${PACK_NAME}`;

	/** One ordered log shared by every double, so the sequence is assertable. */
	const harness = (
		options: { readonly mintFails?: boolean; readonly signedUrl?: string; readonly signedError?: PublishError } = {},
	) => {
		const events: string[] = [];
		const audiences: string[] = [];
		const masked: string[] = [];
		const reads: Array<{ op: string; registry: string | undefined; token: string | null }> = [];

		const oidc = OidcTokenIssuer.layerTest({
			token: (audience) =>
				Effect.suspend(() => {
					audiences.push(audience ?? "<none>");
					events.push("mint");
					return options.mintFails === true
						? Effect.fail(new OidcTokenError({ reason: "unavailable" }))
						: Effect.succeed(Redacted.make(JWT));
				}),
			// The best-effort provenance attestation reads `claims`; keep it on
			// the no-OIDC branch so it adds nothing to the event log.
			claims: () => Effect.fail(new OidcTokenError({ reason: "unavailable" })),
		});
		const outputs = ActionOutputs.layerTest({
			setSecret: (value) =>
				Effect.sync(() => {
					masked.push(value);
					events.push(`mask:${value}`);
				}),
		});

		// Credential-aware, like pnpr: a read with anything but the reader
		// token is refused (401 anonymous, 403 otherwise). The npm registry
		// reads anonymously.
		const gate = (op: string, name: string, target: RegistryTarget | undefined): RegistryReadError | null => {
			const registry = target?.registry;
			const credential = target?.credential;
			const token = credential?.kind === "token" ? Redacted.value(credential.token) : null;
			reads.push({ op, registry, token });
			events.push(`read:${op}`);
			if (registry !== SAVVY || token === READER) return null;
			return new RegistryReadError({
				kind: "status",
				status: token === null ? 401 : 403,
				package: name,
				registry: registry ?? "",
			});
		};
		const registry = NpmRegistry.layerTest({
			version: (name, _version, target) =>
				Effect.suspend(() => {
					const denied = gate("version", name, target);
					return denied === null ? Effect.succeed(Option.none()) : Effect.fail(denied);
				}),
			versions: (name, target) =>
				Effect.suspend(() => {
					const denied = gate("versions", name, target);
					return denied === null ? Effect.succeed(Option.some(["0.9.0"])) : Effect.fail(denied);
				}),
		});

		const pub = makePackagePublishLayer({
			events,
			...(options.signedUrl !== undefined ? { signedUrl: options.signedUrl } : {}),
			...(options.signedError !== undefined ? { signedError: options.signedError } : {}),
		});

		return { events, audiences, masked, reads, pub, oidc, outputs, registry };
	};

	const savvyTarget = () =>
		new PublishTarget({
			name: PACK_NAME,
			registry: SAVVY,
			directory: SHARED_DIR,
			access: "restricted",
			provenance: false,
		});

	const paired: ReadonlyArray<CustomRegistryAuth> = [
		{ registry: SAVVY, token: Redacted.make(READER), workload: { audience: AUDIENCE } },
	];

	const runWith = (
		h: ReturnType<typeof harness>,
		targets: PublishTarget[],
		custom: ReadonlyArray<CustomRegistryAuth>,
		snapshot?: { tag: string; dryRun: boolean },
	) =>
		Effect.gen(function* () {
			const lines: string[] = [];
			const capture = Logger.make<unknown, void>(({ message }) => {
				lines.push(Array.isArray(message) ? message.join(" ") : String(message));
			});
			const wsPkg = makeWsPkg(PACK_NAME, PACK_VERSION, SHARED_DIR);
			const result = yield* runPublishTargets(
				[makeDetected(PACK_NAME, PACK_VERSION, wsPkg.path)],
				new Map(),
				custom,
				snapshot,
			).pipe(
				Effect.provide(
					makeBaseLayers(
						h.pub.layer,
						h.registry,
						wsPkg,
						targets,
						makeAttestationLayer().layer,
						ActionLogger.layerTest(),
						{ oidc: h.oidc, outputs: h.outputs },
					),
				),
				Effect.provide(Logger.layer([capture])),
			);
			const results = result.packages.flatMap((p) => p.targets);
			return { result, results, lines };
		});

	it.effect("mints once for the exact audience, after the reads, then writes the npmrc and PUTs", () =>
		Effect.gen(function* () {
			const h = harness();
			const { results } = yield* runWith(h, [savvyTarget()], paired);

			expect(h.audiences).toEqual([AUDIENCE]);
			// The workload credential is the ONLY npmrc write for this registry, and
			// it goes through the kit's publish-only `workload` arm (#534), which no
			// read site accepts — so it cannot leak onto a registry read.
			expect(h.pub.setupAuthCalls).toEqual([
				{ registry: SAVVY, npmrcPath: userNpmrcPath(), kind: "workload", token: WORKLOAD },
			]);
			expect(h.pub.publishTarballCalls).toHaveLength(1);
			expect(h.pub.publishTarballCalls[0]?.options.registry).toBe(SAVVY);
			expect(h.pub.publishTarballCalls[0]?.options.tokenAuth).toBe(true);
			const sequence = h.events.filter((e) => !e.startsWith("mask:"));
			expect(sequence).toEqual(["read:version", "mint", `setupAuth:${SAVVY}`, `publish:${SAVVY}`]);
			expect(results[0]?.status).toBe("published");
		}),
	);

	it.effect("reads with the paired reader token and never the workload credential", () =>
		Effect.gen(function* () {
			const h = harness();
			yield* runWith(h, [savvyTarget()], paired);
			expect(h.reads).toEqual([{ op: "version", registry: SAVVY, token: READER }]);
			for (const r of h.reads) {
				expect(r.token).not.toContain(JWT);
			}
		}),
	);

	it.effect("masks the bare JWT and the full minted credential before either reaches the npmrc", () =>
		Effect.gen(function* () {
			const h = harness();
			yield* runWith(h, [savvyTarget()], paired);
			expect(h.masked).toContain(READER);
			const writeAt = h.events.indexOf(`setupAuth:${SAVVY}`);
			// Both spellings: the runner's log filter matches whole registered
			// values, so masking only the prefixed form leaves the bare JWT
			// printable wherever it appears on its own.
			for (const secret of [JWT, WORKLOAD]) {
				const maskAt = h.events.indexOf(`mask:${secret}`);
				expect(maskAt).toBeGreaterThanOrEqual(0);
				expect(maskAt).toBeLessThan(writeAt);
			}
		}),
	);

	it.effect("records the auth as workload-oidc from custom-registries, and logs it", () =>
		Effect.gen(function* () {
			const h = harness();
			const { results, lines } = yield* runWith(h, [savvyTarget()], paired);
			expect(results[0]?.auth).toEqual({
				method: "workload-oidc",
				credential: "custom-registries",
				fallback: null,
				observed: "unknown",
			});
			expect(lines.some((l) => l.includes("published → latest · auth: workload-oidc (custom-registries)"))).toBe(true);
			expect(lines.join("\n")).not.toContain(JWT);
			expect(lines.join("\n")).not.toContain(READER);
		}),
	);

	// npm retries a 5xx twice with a 10s-then-60s backoff, on its own packument
	// GET and again on the PUT: about 140s per target before a failure surfaces
	// (silk-integration run 40001523546, pnpr "OIDC provider unavailable").
	// A workload publish fails fast instead; other targets keep npm's retries.
	it.effect("publishes a workload target with npm's fetch retries off, and leaves other targets alone", () =>
		Effect.gen(function* () {
			const h = harness();
			const npmTarget = makeNpmTarget(PACK_NAME, SHARED_DIR);
			yield* runWith(h, [npmTarget, savvyTarget()], paired);

			const argsFor = (registry: string) =>
				h.pub.publishTarballCalls.find((c) => c.options.registry === registry)?.options.executor?.extraArgs ?? [];
			const savvyArgs = argsFor(SAVVY);
			expect(savvyArgs).toContain("--fetch-retries=0");
			// The run-wide npm prefix survives on the workload executor.
			expect(savvyArgs).toContain("--prefix");
			expect(argsFor("https://registry.npmjs.org/").some((a) => a.startsWith("--fetch-retries"))).toBe(false);
		}),
	);

	it.effect(
		"fails only the workload target when minting fails, naming id-token: write, with no PUT and no fallback",
		() =>
			Effect.gen(function* () {
				const h = harness({ mintFails: true });
				const npmTarget = makeNpmTarget(PACK_NAME, SHARED_DIR);
				const { results } = yield* runWith(h, [npmTarget, savvyTarget()], paired);

				const savvy = results.find((r) => r.target.registry === SAVVY);
				expect(savvy?.status).toBe("failed");
				expect(savvy?.error).toContain("permissions: id-token: write");
				// The npm target in the same group still published.
				expect(results.find((r) => r.target.registry === "https://registry.npmjs.org/")?.status).toBe("published");
				// Nothing was written or uploaded for the workload registry — the
				// reader token was NOT substituted.
				expect(h.pub.setupAuthCalls.filter((c) => c.registry === SAVVY)).toEqual([]);
				expect(h.pub.publishTarballCalls.map((c) => c.options.registry)).toEqual(["https://registry.npmjs.org/"]);
			}),
	);

	it.effect("fails a workload-only registry with no-read-credential before any read, mint or PUT", () =>
		Effect.gen(function* () {
			const h = harness();
			const { results } = yield* runWith(h, [savvyTarget()], [{ registry: SAVVY, workload: { audience: AUDIENCE } }]);
			expect(results[0]?.status).toBe("failed");
			expect(results[0]?.error).toBe(
				"no-read-credential: pnpr workload credentials cannot read; add " +
					`\`${SAVVY}_authToken=<release-reader>\` to custom-registries`,
			);
			expect(h.reads).toEqual([]);
			expect(h.audiences).toEqual([]);
			expect(h.pub.setupAuthCalls).toEqual([]);
			expect(h.pub.publishTarballCalls).toEqual([]);
		}),
	);

	it.effect("explains a refused reader as the paired _authToken line, before any mint", () =>
		Effect.gen(function* () {
			const h = harness();
			const { results } = yield* runWith(
				h,
				[savvyTarget()],
				[{ registry: SAVVY, token: Redacted.make("fake-wrong-reader"), workload: { audience: AUDIENCE } }],
			);
			expect(results[0]?.status).toBe("failed");
			expect(results[0]?.error).toContain(`\`${SAVVY}_authToken=<release-reader>\``);
			expect(h.audiences).toEqual([]);
			expect(h.pub.publishTarballCalls).toEqual([]);
		}),
	);

	it.effect("probes a snapshot's version history with the reader token too", () =>
		Effect.gen(function* () {
			const h = harness();
			const { results } = yield* runWith(h, [savvyTarget()], paired, { tag: "dev", dryRun: false });
			expect(h.reads).toEqual([
				{ op: "versions", registry: SAVVY, token: READER },
				{ op: "version", registry: SAVVY, token: READER },
			]);
			expect(h.audiences).toEqual([AUDIENCE]);
			expect(h.pub.publishTarballCalls[0]?.options.tag).toBe("dev");
			expect(results[0]?.status).toBe("published");
		}),
	);

	// ── Signed publishing: a workload target that declares provenance ──────────
	// npm cannot sign for pnpr (pnpm/pnpm#19273), so the kit's signed pnpm
	// publish carries these, and nothing ever retries one unsigned.

	const signedTarget = () =>
		new PublishTarget({
			name: PACK_NAME,
			registry: SAVVY,
			directory: SHARED_DIR,
			access: "public",
			provenance: true,
		});
	const NPM = "https://registry.npmjs.org/";
	const LOG_URL = "https://search.sigstore.dev/?logIndex=42";

	it.effect("signs a workload target that declares provenance, through the pinned pnpm", () =>
		Effect.gen(function* () {
			const h = harness({ signedUrl: LOG_URL });
			const { results } = yield* runWith(h, [signedTarget()], paired);

			expect(h.pub.signedCalls).toHaveLength(1);
			const call = h.pub.signedCalls[0];
			expect(call?.tarballPath).toBe("/tmp/test/pkg-1.0.0.tgz");
			const { credential, ...options } = call?.options ?? {};
			expect(options).toEqual({ registry: SAVVY, tag: "latest", access: "public", pnpmSpec: "pnpm@12.30.1" });
			expect(credential?.kind).toBe("workload");
			expect(credential?.kind === "workload" ? Redacted.value(credential.token) : null).toBe(WORKLOAD);
			// The signed publish writes its own private npmrc, so the job's file
			// never holds the minted credential.
			expect(h.pub.setupAuthCalls).toEqual([]);
			expect(h.pub.publishTarballCalls).toEqual([]);
			expect(h.events.filter((e) => !e.startsWith("mask:"))).toEqual(["read:version", "mint", `sign:${SAVVY}`]);
			expect(results[0]?.status).toBe("published");
			expect(results[0]?.npmProvenanceUrl).toBe(LOG_URL);
			expect(results[0]?.auth).toEqual({
				method: "workload-oidc",
				credential: "custom-registries",
				fallback: null,
				observed: null,
			});
		}),
	);

	it.effect("masks both spellings of the minted credential before a signed publish", () =>
		Effect.gen(function* () {
			const h = harness();
			yield* runWith(h, [signedTarget()], paired);
			const signAt = h.events.indexOf(`sign:${SAVVY}`);
			for (const secret of [JWT, WORKLOAD]) {
				const maskAt = h.events.indexOf(`mask:${secret}`);
				expect(maskAt).toBeGreaterThanOrEqual(0);
				expect(maskAt).toBeLessThan(signAt);
			}
		}),
	);

	it("pins a pnpm at or above the kit's floor", () => {
		const [name, version = ""] = PNPM_PUBLISH_SPEC.split("@");
		expect(name).toBe("pnpm");
		expect(version.localeCompare(PackagePublish.provenancePnpmFloor, "en", { numeric: true })).toBeGreaterThanOrEqual(
			0,
		);
	});

	it.effect("publishes a workload target without provenance through npm, as before", () =>
		Effect.gen(function* () {
			const h = harness();
			yield* runWith(h, [savvyTarget()], paired);
			expect(h.pub.signedCalls).toEqual([]);
			expect(h.pub.publishTarballCalls).toHaveLength(1);
		}),
	);

	it.effect("leaves an npm target in the same group on npm", () =>
		Effect.gen(function* () {
			const h = harness();
			yield* runWith(h, [makeNpmTarget(PACK_NAME, SHARED_DIR), signedTarget()], paired);
			expect(h.pub.signedCalls.map((c) => c.options.registry)).toEqual([SAVVY]);
			expect(h.pub.publishTarballCalls.map((c) => [c.options.registry, c.options.tokenAuth])).toEqual([[NPM, false]]);
		}),
	);

	it.effect("fails only the workload target when signing fails, with no unsigned retry", () =>
		Effect.gen(function* () {
			const signedError = new PublishError({
				kind: "registry-override",
				subject: "/tmp/test/pkg-1.0.0.tgz",
				output: "publishConfig.registry",
			});
			const h = harness({ signedError });
			const { results, lines } = yield* runWith(h, [signedTarget(), makeNpmTarget(PACK_NAME, SHARED_DIR)], paired);
			const savvy = results.find((x) => x.target.registry === SAVVY);
			expect(savvy?.status).toBe("failed");
			expect(savvy?.error).toBe(signedError.message);
			expect(savvy?.error).toContain("publishConfig.registry");
			const reported = lines.find((l) => l.includes(signedError.message));
			expect(reported).toContain("signed publish through pnpm failed");
			expect(reported).not.toContain("publishTarball");
			expect(h.pub.signedCalls).toHaveLength(1);
			expect(h.pub.publishTarballCalls.map((c) => c.options.registry)).toEqual([NPM]);
			expect(results.find((x) => x.target.registry === NPM)?.status).toBe("published");
		}),
	);

	it.effect("reports a signed publish as published when pnpm prints no log URL", () =>
		Effect.gen(function* () {
			const h = harness();
			const { results } = yield* runWith(h, [signedTarget()], paired);
			expect(h.pub.signedCalls).toHaveLength(1);
			expect(results[0]?.status).toBe("published");
			expect(results[0]).not.toHaveProperty("npmProvenanceUrl");
		}),
	);

	it.effect("does not sign on a dry run, and signs a snapshot under its own tag", () =>
		Effect.gen(function* () {
			const rehearsal = harness();
			yield* runWith(rehearsal, [signedTarget()], paired, { tag: "dev", dryRun: true });
			expect(rehearsal.pub.signedCalls).toEqual([]);

			const snapshot = harness();
			yield* runWith(snapshot, [signedTarget()], paired, { tag: "dev", dryRun: false });
			expect(snapshot.pub.signedCalls.map((c) => c.options.tag)).toEqual(["dev"]);
		}),
	);

	it.effect("warns that provenance is dropped only for a static-token registry", () =>
		Effect.gen(function* () {
			const dropped = (lines: ReadonlyArray<string>) =>
				lines.filter((l) => l.includes("this target publishes without it"));
			const signed = yield* runWith(harness(), [signedTarget()], paired);
			expect(dropped(signed.lines)).toEqual([]);

			const token = yield* runWith(harness(), [signedTarget()], [{ registry: SAVVY, token: Redacted.make(READER) }]);
			expect(dropped(token.lines)).toHaveLength(1);
		}),
	);

	it.effect("names the registry that holds the provenance, not npm", () =>
		Effect.gen(function* () {
			const { lines } = yield* runWith(harness({ signedUrl: LOG_URL }), [signedTarget()], paired);
			const row = lines.find((l) => l.includes(LOG_URL));
			expect(row).toContain("(registry.savvyweb.systems)");
			expect(row).not.toContain("npm native");
		}),
	);

	it.effect("never mints in a snapshot dry run", () =>
		Effect.gen(function* () {
			const h = harness();
			const { results } = yield* runWith(h, [savvyTarget()], paired, { tag: "dev", dryRun: true });
			expect(h.audiences).toEqual([]);
			expect(h.pub.setupAuthCalls).toEqual([]);
			expect(results[0]?.skipReason).toBe("dry-run");
		}),
	);
});

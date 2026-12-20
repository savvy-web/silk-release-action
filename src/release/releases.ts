// Phase-3 release orchestrator: git tags, GitHub releases, release-asset
// attestation, and artifact-metadata storage records.
//
// Ports the behaviour preserved in `src/utils/create-github-releases.ts`
// (`createGitHubReleases`) and the release-asset attestation logic in
// `src/utils/create-attestation.ts` (`createReleaseAssetAttestation`) plus
// the storage-record call in `src/utils/attest-runner.ts`
// (`runCreateStorageRecord`) to a pure Effect program.
//
// Per-tag failures are collected into the `errors` array without aborting the
// rest of the batch. The overall `success` flag is `true` only when `errors`
// is empty.

import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import type { Attestation, ReleaseInfo as GitHubReleaseInfo } from "@effected/github";
import { ArtifactMetadata, GitHubError, GitHubRelease, GitTag, Repo, StorageRecordInput } from "@effected/github";
import type { OidcTokenIssuer } from "@effected/github-actions";
import { ActionEnvironment, ActionLogger } from "@effected/github-actions";
import { classifyRegistry, registryDisplayName } from "@effected/npm";
import type { SigstoreSigner } from "@effected/sbom";
import { SlsaProvenance } from "@effected/sbom";
import { WorkspaceDiscovery } from "@effected/workspaces";
import { Effect, Option } from "effect";
import type { ChildProcessSpawner } from "effect/process";
import { extractVersionReleaseNotes } from "../utils/extract-release-notes.js";
import { packageArtifactUrl, releaseTagUrl, resolveServerUrl } from "../utils/github-urls.js";
import { getGroupId, insertGroupToken } from "../utils/group-id.js";
import { attestSubject, buildProvenancePredicate } from "./attest-helpers.js";
import { ReleasesError } from "./errors.js";
import { tarMetaFolder } from "./meta-archive.js";
import { getPackagePageUrl } from "./report.js";
import type { AssetInfo, PackagePublishResult, PublishPackagesResult, ReleaseInfo, TagInfo } from "./types.js";

// ─── Public interfaces ────────────────────────────────────────────────────────

/**
 * Input arguments for {@link runReleases}.
 *
 * @public
 */
export interface ReleasesInputArgs {
	/** Tags to create releases for. */
	readonly tags: ReadonlyArray<TagInfo>;
	/** Results from the preceding publish step. */
	readonly publishResult: PublishPackagesResult;
	/** Package manager used (pnpm / npm / bun). */
	readonly packageManager: string;
	/** When true skip all real mutations and return a synthetic report. */
	readonly dryRun: boolean;
}

/**
 * Aggregated result from {@link runReleases}.
 *
 * @public
 */
export interface ReleasesReport {
	/** Whether all tags/releases were created without error. */
	readonly success: boolean;
	/** Per-tag release descriptors. */
	readonly releases: ReadonlyArray<ReleaseInfo>;
	/** Human-readable error strings accumulated over the batch. */
	readonly errors: ReadonlyArray<string>;
	/**
	 * Commit sha each processed tag points at, keyed by `TagInfo.name`. Known
	 * at tag-creation time regardless of whether the GitHub release that
	 * follows succeeds — a release failure must not discard a tag sha the
	 * batch already resolved. `""` on dry-run, when no packages were
	 * associated with the tag, or when both create and resolve failed.
	 */
	readonly tagShas: Readonly<Record<string, string>>;
}

/**
 * Every service {@link runReleases} and its helpers resolve.
 *
 * @remarks
 * Named once rather than spelled out on each helper: the union appeared three
 * times and drifted, carrying a `CommandRunner` requirement no call site had
 * used since `tarMetaFolder` moved onto `@effected/commands`.
 *
 * @public
 */
export type ReleasesServices =
	| ActionEnvironment
	| ActionLogger
	| ArtifactMetadata
	| Attestation
	| ChildProcessSpawner.ChildProcessSpawner
	| GitHubRelease
	| GitTag
	| OidcTokenIssuer
	| Repo
	| SigstoreSigner
	| WorkspaceDiscovery;

// ─── Internal helpers ─────────────────────────────────────────────────────────

/**
 * Return the unscoped package name.
 *
 * @example
 * getUnscopedName("@savvy-web/pkg") // "pkg"
 */
function getUnscopedName(packageName: string): string {
	if (packageName.startsWith("@") && packageName.includes("/")) {
		return packageName.split("/")[1] ?? packageName;
	}
	return packageName;
}

/**
 * Resolve the bundler's `meta/` folder that sits beside a `dist/prod/<group>/pkg`
 * build directory. `…/<group>/pkg` → `…/<group>/meta`.
 *
 * Trailing slashes are tolerated, so `…/<group>/pkg/` maps to `…/<group>/meta`.
 */
export function metaDirFor(buildDirectory: string): string {
	const normalized = buildDirectory.replace(/\/+$/, "");
	return join(dirname(normalized), "meta");
}

/**
 * The `format` label recorded in the meta bundle manifest's sbom pointer. The action generates CycloneDX JSON via `@effected/sbom`
 * (`Sbom.generate` → `bomFormat: "CycloneDX"`), so this is the matching
 * tsdoctor label, not `spdx-json`.
 */
const SBOM_POINTER_FORMAT = "cyclonedx-json";

/**
 * The bundle manifest `effected package build` emits into `meta/`
 * (`BUNDLE_MANIFEST_FILENAME` in `@effected/manifest`).
 */
const BUNDLE_MANIFEST_FILE = "bundle.json";

/**
 * The manifest name the retired `@savvy-web/bundler` emitted. Still honoured
 * when it is the only manifest present, so a package built before the move to
 * `effected package build` keeps its pointer where its reader looks.
 */
const LEGACY_MANIFEST_FILE = "tsdoctor.json";

/**
 * Copy a generated SBOM file into the group's `meta/` folder (beside its `pkg/`
 * build dir) so the `…{group}.meta.tgz` doc bundle includes it, then upsert an
 * `sbom` pointer into the meta bundle manifest. No-op when the meta folder is
 * absent (a non-bundler package) or the source is missing. The copy keeps the
 * SBOM's basename (`<unscoped>.sbom.json`).
 *
 * The pointer is recorded here rather than pre-declared by the bundler, because
 * only this action knows the SBOM's final name — the bundler's
 * `composeBundleManifest` documents that it never writes one. The manifest is
 * `meta/bundle.json`; a legacy `meta/tsdoctor.json` is upserted instead only
 * when it exists and `bundle.json` does not. An existing manifest keeps its
 * other fields; a missing one is created as `bundle.json` `{ spec: 1, sbom }`;
 * a stale `sbom` entry is overwritten.
 */
export function copySbomIntoMeta(sbomPath: string, buildDirectory: string): void {
	const metaDir = metaDirFor(buildDirectory);
	if (!existsSync(sbomPath) || !existsSync(metaDir)) return;
	const sbomName = basename(sbomPath);
	copyFileSync(sbomPath, join(metaDir, sbomName));

	const bundlePath = join(metaDir, BUNDLE_MANIFEST_FILE);
	const legacyPath = join(metaDir, LEGACY_MANIFEST_FILE);
	const manifestPath = !existsSync(bundlePath) && existsSync(legacyPath) ? legacyPath : bundlePath;
	const existing: Record<string, unknown> = existsSync(manifestPath)
		? (JSON.parse(readFileSync(manifestPath, "utf-8")) as Record<string, unknown>)
		: { spec: 1 };
	const next = { ...existing, sbom: { path: sbomName, format: SBOM_POINTER_FORMAT } };
	writeFileSync(manifestPath, `${JSON.stringify(next, null, 2)}\n`, "utf-8");
}

/**
 * Find the API Extractor doc file (`<unscopedName>.api.json`) in the sibling
 * `meta/` folder beside the build directory.
 *
 * The bundler prod layout emits `<unscoped>.api.json` into
 * `dist/prod/<group>/meta/` (not `dist/prod/<group>/pkg/`), so we resolve
 * the sibling folder via `metaDirFor` before searching.
 *
 * @param directory - Build directory (`dist/prod/<group>/pkg`); may be undefined
 * @param packageName - Full package name used to derive the unscoped file name
 * @returns Absolute path to the `.api.json` file, or `undefined` if not found
 */
export function findApiDocFile(directory: string | undefined, packageName: string): string | undefined {
	if (!directory) return undefined;
	const unscopedName = getUnscopedName(packageName);
	const apiFilePath = join(metaDirFor(directory), `${unscopedName}.api.json`);
	return existsSync(apiFilePath) ? apiFilePath : undefined;
}

/**
 * Build the release-notes markdown for a set of packages associated with a tag.
 *
 * Ports the changelog-extraction + publish-summary-table logic from
 * `createGitHubReleases` in `create-github-releases.ts`.
 *
 * Uses `WorkspaceDiscovery.getPackage` to resolve each package's filesystem
 * path so CHANGELOG.md can be located.  Falls back to `process.cwd()` if
 * discovery fails (e.g. a deleted monorepo member).
 */
const buildReleaseNotes = (
	packages: PackagePublishResult[],
	owner: string,
): Effect.Effect<string, never, WorkspaceDiscovery> =>
	Effect.gen(function* () {
		const discovery = yield* WorkspaceDiscovery;
		let notes = "";

		// Changelog sections
		for (const pkg of packages) {
			const wsPkg = yield* discovery.getPackage(pkg.name).pipe(Effect.option);
			const pkgPath = Option.isSome(wsPkg) ? wsPkg.value.path : undefined;
			const changelogPaths: string[] = [];
			if (pkgPath) {
				changelogPaths.push(join(pkgPath, "CHANGELOG.md"));
			} else {
				// The root CHANGELOG is a fallback for a package whose OWN path could
				// not be resolved — not for one that resolved fine but has no
				// changelog yet (a first release, or one changesets wrote no notes
				// for). Appending it unconditionally meant that in a monorepo whose
				// root CHANGELOG happens to carry a heading for the same version
				// string, `extractVersionReleaseNotes` matched it and that package's
				// notes silently became the root's — worse than the generic default
				// below, because it reads authoritative.
				changelogPaths.push(join(process.cwd(), "CHANGELOG.md"));
			}

			let changelog: string | undefined;
			for (const cp of changelogPaths) {
				changelog = extractVersionReleaseNotes(cp, pkg.version);
				if (changelog) break;
			}

			if (packages.length > 1) notes += `## ${pkg.name}\n\n`;
			notes += changelog ?? `Released version ${pkg.version}`;
			notes += "\n\n";
		}

		// Publish summary table
		const publishedTargets: Array<{
			pkg: PackagePublishResult;
			target: PackagePublishResult["targets"][number];
			registryName: string;
			packageUrl: string | undefined;
		}> = [];

		for (const pkg of packages) {
			for (const target of pkg.targets.filter((t) => t.success)) {
				const registryName = registryDisplayName(target.target.registry);
				const packageUrl = getPackagePageUrl(target.target.registry ?? null, pkg.name, pkg.version, owner);
				publishedTargets.push({ pkg, target, registryName, packageUrl });
			}
		}

		if (publishedTargets.length === 0) {
			notes += "> This is a version-only release. No packages were published to a registry.\n\n";
			return notes;
		}

		notes += "---\n\n";
		notes += "### Publish Summary\n\n";
		notes += "| Registry | Package | SBOM | API | Provenance |\n";
		notes += "|----------|---------|------|-----|------------|\n";

		for (const { pkg, target, registryName, packageUrl } of publishedTargets) {
			const packageCell = packageUrl ? `[${pkg.name}@${pkg.version}](${packageUrl})` : `${pkg.name}@${pkg.version}`;
			const sbomCell = target.sbomPath ? "📦" : "—";
			const apiDocExists = findApiDocFile(target.target.directory, pkg.name) !== undefined;
			const apiCell = apiDocExists ? "📄" : "—";
			const provenanceParts: string[] = [];
			// The provenance the publish itself signed (npm, or a pnpr workload registry),
			// then the action's own SLSA provenance + GitHub attestation + SBOM. A
			// given target may carry several distinct anchors over the same artifact.
			if (target.npmProvenanceUrl) {
				const signer = classifyRegistry(target.target.registry ?? "") === "custom" ? "Registry" : "npm";
				provenanceParts.push(`[${signer}](${target.npmProvenanceUrl})`);
			}
			if (target.attestationUrl) provenanceParts.push(`[Sigstore](${target.attestationUrl})`);
			if (pkg.githubAttestationUrl) provenanceParts.push(`[GitHub](${pkg.githubAttestationUrl})`);
			if (target.sbomAttestationUrl) provenanceParts.push(`[SBOM](${target.sbomAttestationUrl})`);
			const provenanceCell = provenanceParts.length > 0 ? provenanceParts.join(", ") : "—";
			notes += `| ${registryName} | ${packageCell} | ${sbomCell} | ${apiCell} | ${provenanceCell} |\n`;
		}

		return notes;
	});

/**
 * Create the artifact-metadata storage record that links an attestation to a
 * GitHub Packages artifact.
 *
 * @remarks
 * Non-fatal — failures are logged as warnings.  Only called for GitHub Packages
 * targets.
 *
 * The body carries exactly the fields the endpoint declares. The predecessor's
 * input shape additionally carried `version`, and spelled the repository field
 * `repo`; neither appears in the endpoint's schema, so both were sent and
 * ignored. `@effected/github` types the body from the generated route, which is
 * why the difference is visible at all.
 */
const createStorageRecord = (
	packageName: string,
	version: string,
	digest: string,
): Effect.Effect<readonly number[] | undefined, never, ActionEnvironment | ArtifactMetadata | Repo> =>
	Effect.gen(function* () {
		const serverUrl = yield* resolveServerUrl();
		const artifactMetadata = yield* ArtifactMetadata;
		const { owner } = yield* Repo;

		const purlName = `pkg:npm/${packageName}@${version}`;
		const unscopedName = getUnscopedName(packageName);

		// One argument now: the service resolves the org from `Repo` itself,
		// matching every other resource method rather than taking it positionally.
		return yield* artifactMetadata.createStorageRecord(
			StorageRecordInput.make({
				name: purlName,
				digest,
				registryUrl: "https://npm.pkg.github.com/",
				artifactUrl: packageArtifactUrl(serverUrl, owner, unscopedName),
				repository: unscopedName,
			}),
		);
	}).pipe(
		Effect.catch((e: GitHubError) =>
			Effect.gen(function* () {
				yield* Effect.logWarning(
					`runReleases: failed to create storage record for ${packageName}@${version}: ${e.message}`,
				);
				return undefined;
			}),
		),
	);

/**
 * Attest a single release asset (tarball) with SLSA provenance.
 *
 * @remarks
 * Non-fatal — on failure returns `undefined` so the batch can continue. Three
 * distinct things can go wrong and each is reported for what it is: no OIDC
 * claims (no `id-token: write`), a digest that is not a SHA-256, or a signing /
 * upload failure.
 */
const attestAsset = (
	artifactPath: string,
	packageName: string,
	version: string,
	tarballDigest: string,
): Effect.Effect<
	string | undefined,
	never,
	ActionEnvironment | Attestation | OidcTokenIssuer | Repo | SigstoreSigner
> =>
	Effect.gen(function* () {
		const predicate = yield* buildProvenancePredicate();

		if (predicate === null) {
			yield* Effect.logWarning(
				`runReleases: skipping attestation for ${basename(artifactPath)}: could not obtain OIDC claims`,
			);
			return undefined;
		}

		return yield* attestSubject({
			name: `pkg:npm/${packageName}@${version}`,
			sha256: tarballDigest,
			predicateType: SlsaProvenance.predicateType,
			predicate,
		}).pipe(
			Effect.catch((e) =>
				Effect.gen(function* () {
					yield* Effect.logWarning(`runReleases: attestation failed for ${basename(artifactPath)}: ${e.message}`);
					return undefined;
				}),
			),
		);
	});

// ─── Per-tag processing ────────────────────────────────────────────────────────

/**
 * Process a single tag: create the git tag, create the GitHub release, upload
 * assets, attest each asset, and write the storage record for GitHub Packages.
 *
 * Returns a triple `[ReleaseInfo | null, string | null, string]` — the
 * release info, an error string (mutually exclusive), and the tag's commit
 * sha. The sha is resolved by the tag-creation step, which cannot itself
 * fail (every recovery branch resolves to a value), so it is reported
 * unconditionally — including when the GitHub release created afterward
 * fails and `releaseInfo` comes back `null`. `""` when no packages were
 * associated with the tag or on dry-run, since no tag is created in either
 * case.
 */
const processOneTag = (
	tag: TagInfo,
	associatedPackages: PackagePublishResult[],
	owner: string,
	repo: string,
	headSha: string,
	dryRun: boolean,
): Effect.Effect<readonly [ReleaseInfo | null, string | null, string], never, ReleasesServices> =>
	Effect.gen(function* () {
		const serverUrl = yield* resolveServerUrl();
		yield* Effect.logDebug(`runReleases: processing ${tag.name}`);

		if (associatedPackages.length === 0) {
			yield* Effect.logWarning(`runReleases: no packages found for tag ${tag.name}`);
			return [null, null, ""] as const;
		}

		// ── Dry-run shortcut ─────────────────────────────────────────────────────
		if (dryRun) {
			yield* Effect.logInfo(`✅ [DRY RUN] would create tag and release for ${tag.name}`);
			return [
				{
					tag: tag.name,
					url: releaseTagUrl(serverUrl, owner, repo, tag.name),
					id: 0,
					assets: [],
					// Nothing was created, so this is the flag the create call WOULD send.
					prerelease: tag.version.includes("-"),
				} satisfies ReleaseInfo,
				null,
				"",
			] as const;
		}

		// ── Step 1: Create git tag ────────────────────────────────────────────────
		// `GitTag.create`, deliberately NOT `GitTag.upsert`. Upsert would force the
		// tag onto the new head, silently retagging a release that already shipped
		// from a different commit. Here a divergence is reported and left alone.
		const gitTagSvc = yield* GitTag;

		const tagSha: string = yield* gitTagSvc.create(tag.name, headSha).pipe(
			Effect.tap(() => Effect.logInfo(`  🏷 ${tag.name} · created at ${headSha}`)),
			Effect.as(headSha),
			Effect.catch((createErr: GitHubError) =>
				// Distinguish the idempotent "tag already exists at the right SHA"
				// case from a true divergence. Resolve the existing tag's SHA and
				// compare against the head we tried to point at: equal → info-level
				// recovery (no GitHub Actions warning annotation), different →
				// warning that names both SHAs so the divergence is forensically
				// auditable, resolve-failure → preserve prior best-effort warning.
				gitTagSvc.resolve(tag.name).pipe(
					Effect.flatMap((existingSha) =>
						existingSha === headSha
							? Effect.gen(function* () {
									yield* Effect.logDebug(
										`runReleases: tag ${tag.name} already at ${headSha} — idempotent recovery, proceeding`,
									);
									yield* Effect.logInfo(`  🏷 ${tag.name} · already at ${headSha} — idempotent recovery`);
									return headSha;
								})
							: Effect.gen(function* () {
									yield* Effect.logWarning(
										`runReleases: tag ${tag.name} create failed (${createErr.kind}); existing tag points at ${existingSha} but head is ${headSha} — proceeding`,
									);
									yield* Effect.logInfo(
										`  🏷 ${tag.name} · diverged — existing ${existingSha} ≠ head ${headSha} (proceeding)`,
									);
									return existingSha;
								}),
					),
					Effect.catch((resolveErr: GitHubError) =>
						Effect.gen(function* () {
							yield* Effect.logWarning(
								`runReleases: tag ${tag.name} create failed (${createErr.kind}) and resolve failed (${resolveErr.kind}) — proceeding`,
							);
							yield* Effect.logInfo(`  🏷 ${tag.name} · create+resolve failed — proceeding`);
							return "";
						}),
					),
				),
			),
		);

		// ── Steps 2–5: build notes, create the release, upload assets, attest ────
		// A separate inner `Effect.gen`/`.pipe(Effect.catch(...))` — not the
		// outer one this used to be part of — so `tagSha`, resolved above, is
		// appended ONCE below, outside the catch boundary: the tag already
		// exists at that sha regardless of whether the GitHub release does.
		const [releaseInfo, error] = yield* Effect.gen(function* () {
			// ── Step 2: Build release notes ─────────────────────────────────────────
			const notes = yield* buildReleaseNotes(associatedPackages, owner);

			// ── Step 3: Create GitHub release ───────────────────────────────────────
			const releaseSvc = yield* GitHubRelease;

			const { release: releaseData, recovered } = yield* releaseSvc
				.create({
					tag: tag.name,
					name: tag.name,
					body: notes.trim(),
					draft: false,
					prerelease: tag.version.includes("-"),
				})
				.pipe(
					Effect.map((release: GitHubReleaseInfo) => ({ release, recovered: false })),
					// On re-run the release may already exist — fall back to getByTag.
					// GitHub answers a duplicate release with a 422 whose `errors[]`
					// entry carries `code: "already_exists"`; the kit classifies that
					// as `alreadyExists`. Any other create failure is reported as-is.
					// A lookup that finds nothing reports the ORIGINAL create failure,
					// not the lookup's own error.
					Effect.catchIf(GitHubError.hasKind("alreadyExists"), (createErr) =>
						releaseSvc.getByTag(tag.name).pipe(
							Effect.map((release) => ({ release, recovered: true })),
							Effect.catch(() => Effect.fail(createErr)),
						),
					),
				);

			yield* Effect.logDebug(`runReleases: release object ready — ${releaseData.id}`);
			if (recovered) {
				yield* Effect.logInfo(`  ♻️ release ${tag.name} already exists — idempotent recovery`);
			}

			// ── Step 4: Upload assets and attest ────────────────────────────────────

			// Pre-fetch existing release assets for idempotency: if a re-run
			// encounters an asset name already attached to this release, skip the
			// upload and reuse the existing URL (ports `uploadAssetIdempotent` +
			// the `existingAssetsByName` pre-fetch from `create-github-releases.ts`).
			const existingAssetsByName = yield* releaseSvc.listAssets(releaseData.id).pipe(
				Effect.map((assets) => new Map(assets.map((a) => [a.name, { url: a.url, size: a.size }] as const))),
				Effect.catch((e: GitHubError) =>
					Effect.gen(function* () {
						yield* Effect.logWarning(`runReleases: failed to list existing assets for ${tag.name}: ${e.message}`);
						return new Map<string, { url: string; size: number }>();
					}),
				),
			);

			const assets: AssetInfo[] = [];
			const releaseInfo: ReleaseInfo = {
				tag: tag.name,
				url: releaseTagUrl(serverUrl, owner, repo, tag.name),
				id: releaseData.id,
				assets,
				// As GitHub recorded it — a recovered release keeps whatever flag it
				// was created with, which may not be the one this run would send.
				prerelease: releaseData.prerelease,
			};

			// Mutable release-notes string; updated after asset uploads to replace
			// placeholder cells (📦 / 📄) with real download URLs, then pushed back
			// to GitHub via `GitHubRelease.update` (same pattern as original).
			let releaseNotes = notes;

			for (const pkg of associatedPackages) {
				const targetsWithTarballs = pkg.targets.filter((t) => t.success && t.tarballPath);

				if (targetsWithTarballs.length === 0) {
					yield* Effect.logWarning(
						`runReleases: no tarball path for ${pkg.name}@${pkg.version} — skipping asset upload`,
					);
					continue;
				}

				const uploadedPaths = new Set<string>();

				// Accumulate SBOM / API-doc URLs so we can replace placeholder cells.
				// Keyed by package name (NOT directory) because the summary table
				// has one row per `(package, registry)` pair, and the placeholder
				// regex anchors on the package name to identify which rows to
				// rewrite. Two targets of the same package share one SBOM upload
				// and one API doc, so a single map entry covers every row for
				// that package.
				const sbomAssetUrls = new Map<string, string>();
				const apiDocAssetUrls = new Map<string, string>();

				for (const targetResult of targetsWithTarballs) {
					const artifactPath = targetResult.tarballPath;
					if (!artifactPath) continue;
					if (uploadedPaths.has(artifactPath)) continue;
					uploadedPaths.add(artifactPath);

					if (!existsSync(artifactPath)) {
						yield* Effect.logWarning(`runReleases: tarball not found at ${artifactPath} — skipping`);
						continue;
					}

					const group = getGroupId(targetResult.target.directory);
					const originalFileName = basename(artifactPath);
					const fileName = insertGroupToken(originalFileName, group);

					// ── Tarball upload (idempotent) ─────────────────────────────────────
					const existing = existingAssetsByName.get(fileName);
					let assetUrl: string;
					let assetSize: number;

					if (existing) {
						yield* Effect.logDebug(`runReleases: asset ${fileName} already attached — reusing`);
						assetUrl = existing.url;
						assetSize = existing.size;
					} else {
						const fileContent = readFileSync(artifactPath);
						yield* Effect.logDebug(`runReleases: uploading asset ${fileName}`);

						const asset = yield* releaseSvc
							.uploadAsset(releaseData, {
								name: fileName,
								data: fileContent,
								contentType: "application/octet-stream",
							})
							.pipe(
								Effect.catch((e: GitHubError) =>
									Effect.gen(function* () {
										yield* Effect.logWarning(`runReleases: upload failed for ${fileName}: ${e.message}`);
										return null;
									}),
								),
							);

						if (asset === null) continue;

						yield* Effect.logDebug(`runReleases: uploaded ${fileName} → ${asset.url}`);
						assetUrl = asset.url;
						assetSize = asset.size;
						existingAssetsByName.set(fileName, { url: asset.url, size: asset.size });
					}

					// Attest the asset. A target with no recorded digest is NOT attested:
					// the predecessor substituted `sha256:<filename>` here, which
					// `InTotoSubject` accepted verbatim and signed, publishing an
					// attestation whose subject digest was a file name. The kit validates
					// the digest, so that path now reports and skips.
					const attestationUrl =
						targetResult.tarballDigest === undefined
							? yield* Effect.logWarning(
									`runReleases: no tarball digest for ${pkg.name}@${pkg.version} — skipping attestation for ${fileName}`,
								).pipe(Effect.as(undefined))
							: yield* attestAsset(artifactPath, pkg.name, pkg.version, targetResult.tarballDigest);

					assets.push({
						name: fileName,
						downloadUrl: assetUrl,
						size: assetSize,
						attestationUrl,
						registry: targetResult.target.registry ?? undefined,
					});

					// Storage record for GitHub Packages
					if (
						classifyRegistry(targetResult.target.registry ?? undefined) === "github-packages" &&
						targetResult.tarballDigest !== undefined
					) {
						const storageIds = yield* createStorageRecord(pkg.name, pkg.version, targetResult.tarballDigest);
						if (storageIds && storageIds.length > 0) {
							yield* Effect.logDebug(
								`runReleases: storage record created for ${pkg.name}@${pkg.version} (IDs: ${storageIds.join(",")})`,
							);
						}
					}

					// ── SBOM meta copy ──────────────────────────────────────────────────
					// Runs after publish succeeded, so it degrades to a warning like the
					// meta tar below: the meta bundle is a best-effort doc-builder asset,
					// and a malformed pre-existing manifest must not abort the release.
					if (targetResult.sbomPath) {
						const sbomPath = targetResult.sbomPath;
						yield* Effect.try({
							try: () => copySbomIntoMeta(sbomPath, targetResult.target.directory),
							catch: (cause) => (cause instanceof Error ? cause.message : String(cause)),
						}).pipe(
							Effect.catch((message) =>
								Effect.logWarning(`runReleases: sbom meta copy failed for ${basename(sbomPath)}: ${message}`),
							),
						);
					}

					// ── Meta bundle (api + tsconfig + sbom) — unattested doc-builder asset ──
					const metaDir = metaDirFor(targetResult.target.directory);
					if (existsSync(metaDir)) {
						const metaName = insertGroupToken(originalFileName, group, ".meta.tgz");
						if (!existingAssetsByName.has(metaName)) {
							const metaOut = join(dirname(metaDir), metaName);
							yield* tarMetaFolder(metaDir, metaOut).pipe(
								Effect.catch((e) => Effect.logWarning(`runReleases: meta tar failed for ${metaName}: ${e.message}`)),
							);
							if (existsSync(metaOut)) {
								const metaAsset = yield* releaseSvc
									.uploadAsset(releaseData, {
										name: metaName,
										data: readFileSync(metaOut),
										contentType: "application/gzip",
									})
									.pipe(Effect.catch(() => Effect.succeed(null)));
								if (metaAsset !== null) {
									existingAssetsByName.set(metaName, { url: metaAsset.url, size: metaAsset.size });
									assets.push({ name: metaName, downloadUrl: metaAsset.url, size: metaAsset.size });
								}
							}
						}
					}

					// ── SBOM upload ─────────────────────────────────────────────────────
					if (targetResult.sbomPath && existsSync(targetResult.sbomPath)) {
						const sbomFileName = insertGroupToken(originalFileName, group, ".sbom.json");
						const sbomExisting = existingAssetsByName.get(sbomFileName);

						if (sbomExisting) {
							yield* Effect.logDebug(`runReleases: SBOM ${sbomFileName} already attached — reusing`);
							sbomAssetUrls.set(pkg.name, sbomExisting.url);
						} else {
							const sbomContent = readFileSync(targetResult.sbomPath);
							yield* Effect.logDebug(`runReleases: uploading SBOM ${sbomFileName}`);

							const sbomAsset = yield* releaseSvc
								.uploadAsset(releaseData, {
									name: sbomFileName,
									data: sbomContent,
									contentType: "application/json",
								})
								.pipe(
									Effect.catch((e: GitHubError) =>
										Effect.gen(function* () {
											yield* Effect.logWarning(`runReleases: SBOM upload failed for ${sbomFileName}: ${e.message}`);
											return null;
										}),
									),
								);

							if (sbomAsset !== null) {
								yield* Effect.logDebug(`runReleases: uploaded SBOM ${sbomFileName} → ${sbomAsset.url}`);
								sbomAssetUrls.set(pkg.name, sbomAsset.url);
								existingAssetsByName.set(sbomFileName, { url: sbomAsset.url, size: sbomAsset.size });
								assets.push({
									name: sbomFileName,
									downloadUrl: sbomAsset.url,
									size: sbomAsset.size,
								});
							}
						}
					}

					// ── API doc upload ──────────────────────────────────────────────────
					const apiDocPath = findApiDocFile(targetResult.target.directory, pkg.name);
					if (apiDocPath) {
						const apiDocFileName = insertGroupToken(originalFileName, group, ".api.json");
						const apiExisting = existingAssetsByName.get(apiDocFileName);

						if (apiExisting) {
							yield* Effect.logDebug(`runReleases: API doc ${apiDocFileName} already attached — reusing`);
							apiDocAssetUrls.set(pkg.name, apiExisting.url);
						} else {
							const apiDocContent = readFileSync(apiDocPath);
							yield* Effect.logDebug(`runReleases: uploading API doc ${apiDocFileName}`);

							const apiDocAsset = yield* releaseSvc
								.uploadAsset(releaseData, {
									name: apiDocFileName,
									data: apiDocContent,
									contentType: "application/json",
								})
								.pipe(
									Effect.catch((e: GitHubError) =>
										Effect.gen(function* () {
											yield* Effect.logWarning(
												`runReleases: API doc upload failed for ${apiDocFileName}: ${e.message}`,
											);
											return null;
										}),
									),
								);

							if (apiDocAsset !== null) {
								yield* Effect.logDebug(`runReleases: uploaded API doc ${apiDocFileName} → ${apiDocAsset.url}`);
								apiDocAssetUrls.set(pkg.name, apiDocAsset.url);
								existingAssetsByName.set(apiDocFileName, { url: apiDocAsset.url, size: apiDocAsset.size });
								assets.push({
									name: apiDocFileName,
									downloadUrl: apiDocAsset.url,
									size: apiDocAsset.size,
								});
							}
						}
					}
				}

				// Replace SBOM and API-doc placeholder cells with real download
				// links. The maps are keyed by package name; the regex anchors
				// on the package's row identifier (`@scope/name@version` in the
				// Package cell) so every row owned by that package — one per
				// registry — gets the link, and rows owned by a DIFFERENT
				// package are left alone. The `g` flag is required because a
				// single package commonly has multiple targets (one row each)
				// sharing the same SBOM/API doc upload.
				const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
				// `$` in a String.replace replacement string is a backreference
				// sigil (`$1`, `$&`, `$$`); a literal `$` must be doubled. Asset
				// URLs do not contain `$` today, but escape defensively in case a
				// future GitHub URL scheme does.
				const escapeRepl = (s: string) => s.replace(/\$/g, "$$$$");

				for (const [pkgName, sbomUrl] of sbomAssetUrls) {
					const escapedPkg = escapeRe(pkgName);
					releaseNotes = releaseNotes.replace(
						new RegExp(`(\\| [^|\\n]+ \\| [^|\\n]*${escapedPkg}@[^|\\n]+ \\|) 📦 \\|`, "g"),
						`$1 [📦](${escapeRepl(sbomUrl)}) |`,
					);
				}

				for (const [pkgName, apiDocUrl] of apiDocAssetUrls) {
					const escapedPkg = escapeRe(pkgName);
					releaseNotes = releaseNotes.replace(
						new RegExp(`(\\| [^|\\n]+ \\| [^|\\n]*${escapedPkg}@[^|\\n]+ \\|(?: [^|\\n]+ \\|)?) 📄 \\|`, "g"),
						`$1 [📄](${escapeRepl(apiDocUrl)}) |`,
					);
				}
			}

			// ── Step 5: Refresh release body with real asset links ────────────────────
			if (releaseInfo.assets.length > 0) {
				yield* releaseSvc
					.update(releaseData.id, { body: releaseNotes.trim() })
					.pipe(
						Effect.catch((e: GitHubError) =>
							Effect.logWarning(`runReleases: failed to update release body for ${tag.name}: ${e.message}`),
						),
					);
				yield* Effect.logDebug(`runReleases: updated release body with asset links for ${tag.name}`);
			}

			const releaseAssetCount = releaseInfo.assets.length;
			yield* Effect.logInfo(
				`  ✅ release ${recovered ? "recovered" : "created"} — ${releaseData.id} (${associatedPackages.length} workspace(s), ${releaseAssetCount} asset(s))`,
			);
			return [releaseInfo, null] as const;
		}).pipe(
			Effect.catch((e: GitHubError) => {
				const msg = `runReleases: failed to create release for ${tag.name}: ${e.message}`;
				return Effect.logWarning(msg).pipe(Effect.as([null, msg] as const));
			}),
		);
		return [releaseInfo, error, tagSha] as const;
	});

// ─── runReleases ───────────────────────────────────────────────────────────────

/**
 * Effect-based Phase-3 release orchestrator.
 *
 * @remarks
 * Creates git tags and GitHub releases for every `TagInfo` entry, uploading
 * release-asset tarballs, attesting them with SLSA provenance, and creating
 * GitHub Packages storage records where applicable.
 *
 * Per-tag failures are accumulated into the returned `errors` array — one
 * failure does not abort the rest of the batch.
 *
 * @public
 */
export const runReleases = (args: ReleasesInputArgs): Effect.Effect<ReleasesReport, ReleasesError, ReleasesServices> =>
	Effect.gen(function* () {
		return yield* (yield* ActionLogger).phase(
			"Create releases",
			Effect.gen(function* () {
				if (args.tags.length === 0) {
					yield* Effect.logDebug("runReleases: no tags to process");
					yield* Effect.logInfo("  ✅ 0 release(s) created — no tags");
					return {
						success: true,
						releases: [],
						errors: [],
						tagShas: {},
					} satisfies ReleasesReport;
				}

				const { owner, repo } = yield* Repo;
				const environment = yield* ActionEnvironment;

				// The commit every tag is created at. `getOptional` rather than the
				// `GitHubContext` projection: absent reads as `""`, preserving the
				// predecessor's tolerance for a runner-less environment instead of
				// failing the whole batch on one missing variable.
				const headSha = Option.getOrElse(yield* environment.getOptional("GITHUB_SHA"), () => "");

				yield* Effect.logDebug(`runReleases: processing ${args.tags.length} tag(s)`);

				const releases: ReleaseInfo[] = [];
				const errors: string[] = [];
				const tagShas: Record<string, string> = {};

				for (const tag of args.tags) {
					// Find packages associated with this tag (mirrors the original logic)
					const associatedPackages = args.publishResult.packages.filter((pkg) => tag.packageNames.includes(pkg.name));

					const [releaseInfo, error, tagSha] = yield* (yield* ActionLogger).step(
						`Release · ${tag.packageName}@${tag.version}`,
						processOneTag(tag, associatedPackages, owner, repo, headSha, args.dryRun),
					);
					tagShas[tag.name] = tagSha;

					if (error !== null) {
						errors.push(error);
					} else if (releaseInfo !== null) {
						releases.push(releaseInfo);
					}
				}

				yield* Effect.logDebug(
					`runReleases: complete — ${releases.length} release(s) created, ${errors.length} error(s)`,
				);
				yield* Effect.logInfo(
					errors.length === 0
						? `  ✅ ${releases.length} release(s) created`
						: `  ⚠ ${releases.length} release(s) created, ${errors.length} error(s)`,
				);

				return {
					success: errors.length === 0,
					releases,
					errors,
					tagShas,
				} satisfies ReleasesReport;
			}),
		);
	}).pipe(
		Effect.catch((e: unknown) =>
			Effect.fail(
				new ReleasesError({
					reason: "release",
					message: `runReleases: fatal error: ${e instanceof Error ? e.message : String(e)}`,
					cause: e,
				}),
			),
		),
	);

/**
 * Bundled silk changelog generator — the action-shipped module the changesets
 * engine `import()`s when Phase 1 versions natively with no consumer
 * `node_modules`. Mapped from the ids `@savvy-web/silk/changelog`,
 * `@savvy-web/changelog`, `@savvy-web/silk/changesets/changelog`, and
 * `@savvy-web/changesets/changelog` (see `src/utils/native-version.ts`).
 *
 * @remarks
 * This module is the changelog engine's **host**. The engine reads no
 * environment: whoever installs the functions must hand it a `ChangelogInfo`
 * source, or every line renders without its pull request link and author
 * credit. 5.12.0 through 5.12.8 shipped exactly that, by re-exporting the
 * zero-config build silk-effects 15 has since removed (savvy-web/systems#947).
 * The client comes from silk-engine's `Changesets.changelogInfoFromEnv`.
 *
 * The token is the App installation token `runNativeVersion` sets as
 * `GITHUB_TOKEN` around `ReleasePlanner.apply`. It is read when the engine
 * first builds its client — inside that window — never when this module
 * loads, so a module loaded early cannot pin a token-less client.
 */

import type { ChangelogFunctions } from "@effected/changesets";
import type { ChangelogInfo } from "@effected/github";
import { ChangelogInfo as ChangelogInfoService, GitHubGraphQLError } from "@effected/github";
import { Changesets } from "@savvy-web/silk-engine";
import { Effect, Layer } from "effect";

/**
 * Options for {@link makeSilkChangelogFunctions}. Both members exist so a
 * test can drive the worker; production takes the defaults.
 *
 * @public
 */
export interface SilkChangelogOptions {
	/** Where `GITHUB_TOKEN` and the API root are read from. Defaults to `process.env`. */
	readonly env?: (() => Readonly<Record<string, string | undefined>>) | undefined;
	/** How lookup warnings are emitted. Defaults to `"github"` under Actions, `"stderr"` otherwise. */
	readonly logMode?: Changesets.ChangesetLogModeValue | undefined;
}

/** Every lookup fails typed, sending nothing: the engine then renders the line without attribution. */
const noToken = (operation: string): GitHubGraphQLError =>
	new GitHubGraphQLError({
		kind: "unauthorized",
		operation,
		reason: "no GITHUB_TOKEN in the environment; changelog lines render without attribution",
		errors: [],
	});

const tokenless: Layer.Layer<ChangelogInfo> = ChangelogInfoService.layerTest({
	commit: () => Effect.fail(noToken("changelogInfo.commit")),
	pullRequest: () => Effect.fail(noToken("changelogInfo.pullRequest")),
});

/**
 * The `ChangelogInfo` the engine builds its commit lookups from:
 * `Changesets.changelogInfoFromEnv` over the environment as it is when the
 * layer builds, or a no-request stand-in when it carries no token.
 *
 * @param options - {@link SilkChangelogOptions}
 * @returns The layer handed to `Changesets.makeChangelogFunctions`.
 *
 * @public
 */
export const changelogInfoAtFirstLookup = (options: SilkChangelogOptions = {}): Layer.Layer<ChangelogInfo> =>
	Layer.unwrap(
		Effect.sync(
			() =>
				Changesets.changelogInfoFromEnv(options.env?.() ?? process.env, { userAgent: "silk-release-action" }) ??
				tokenless,
		),
	);

/**
 * Build the changesets `ChangelogFunctions` this worker ships, with a GitHub
 * client for commit attribution.
 *
 * @param options - {@link SilkChangelogOptions}; omit in production.
 * @returns A changesets `ChangelogFunctions` object.
 *
 * @public
 */
export const makeSilkChangelogFunctions = (options: SilkChangelogOptions = {}): ChangelogFunctions =>
	Changesets.makeChangelogFunctions({
		logMode: options.logMode ?? (process.env.GITHUB_ACTIONS === "true" ? "github" : "stderr"),
		changelogInfo: changelogInfoAtFirstLookup(options),
	});

export default makeSilkChangelogFunctions();
